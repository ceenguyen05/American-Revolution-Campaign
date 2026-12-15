/**
 * Pack streaming (ART-26): the shared characters are split into a small starter (`common`, the
 * slice cast) and later packs (`cast` and the rest), so the first mission downloads little. This
 * is the loader side of that split.
 *
 *  - `ensure(ids)` makes packs present before a mission starts: it expands `requires`, shares an
 *    in-flight download between callers, reports one progress number across all of them, and
 *    waits at most `timeoutMs`. It never rejects: a pack that fails is `failed`, one that is
 *    slow is `late` and keeps downloading in the background. Whatever is late is not a hole:
 *    assets still resolve by key and stream on demand through the service worker, and the crowd
 *    keeps its stand-ins until a man's files are in.
 *  - `background(tier)` fetches every other pack one at a time at low priority, starter first,
 *    pausing while a foreground `ensure` runs and skipping when the player asked to save data.
 *
 * Pure over a slice of `PackLoader`, so it is tested without a network. Static and storage-origin
 * tiers, and the fall back to the static tiers, stay `PackLoader.prefetch`'s business.
 */
import type { TierId } from './pack-format';
import type { PackLoader, PrefetchOptions, PrefetchResult } from './pack-loader';

export type PackState = 'idle' | 'loading' | 'ready' | 'failed';

/** The part of `PackLoader` the streamer uses. */
export type StreamLoader = Pick<PackLoader, 'index' | 'pack' | 'bytesFor'> & {
  prefetch(id: string, wanted: TierId, options?: PrefetchOptions): Promise<PrefetchResult>;
};

export interface EnsureOptions {
  /** Aggregate progress over every pack asked for (bytes). */
  onProgress?: (p: { loaded: number; total: number }) => void;
  /** Longest wait before the caller carries on with `late` packs, ms (default 45 s). */
  timeoutMs?: number;
  signal?: AbortSignal;
  /** Fetch priority hint (default 'high': a mission is waiting). */
  priority?: 'high' | 'low' | 'auto';
}

export interface EnsureResult {
  ready: string[];
  /** Still downloading when the wait ended (the download goes on). */
  late: string[];
  failed: string[];
  /** Ids the build does not ship (a thin build): nothing to fetch. */
  unknown: string[];
}

/** Background order: the starter, then the second cast, the places, the missions, the title. */
export const BACKGROUND_ORDER: readonly string[] = [
  'common',
  'cast',
  'location',
  'mission',
  'title',
];

export const ENSURE_TIMEOUT_MS = 45_000;

interface Entry {
  state: PackState;
  promise: Promise<boolean> | null;
  loaded: number;
  total: number;
  /** Tier the entry was fetched at; a lower-tier fetch does not satisfy a higher-tier ask. */
  tier: TierId | null;
  /** Tier of the download in flight. */
  asked: TierId | null;
}

export class PackStreamer {
  private readonly entries = new Map<string, Entry>();
  private foreground = 0;
  private resume: Array<() => void> = [];
  private bg: { stop: boolean } | null = null;
  fetchedBackground = 0;

  constructor(
    private readonly loader: StreamLoader,
    private readonly options: { saveData?: () => boolean; gap?: () => Promise<void> } = {},
  ) {}

  state(id: string): PackState {
    return this.entries.get(id)?.state ?? 'idle';
  }

  /** Ids with `requires` pulled in ahead of their dependants, no duplicates, unknown ids dropped. */
  expand(ids: readonly string[]): string[] {
    const out: string[] = [];
    const seen = new Set<string>();
    const visit = (id: string): void => {
      if (seen.has(id)) return;
      seen.add(id);
      const p = this.loader.pack(id);
      if (!p) return;
      for (const r of p.requires) visit(r);
      out.push(id);
    };
    ids.forEach(visit);
    return out;
  }

  private entry(id: string): Entry {
    let e = this.entries.get(id);
    if (!e)
      this.entries.set(
        id,
        (e = { state: 'idle', promise: null, loaded: 0, total: 0, tier: null, asked: null }),
      );
    return e;
  }

  /** Starts (or joins) the download of one pack. Resolves true when it is complete. */
  private fetchOne(
    id: string,
    tier: TierId,
    o: EnsureOptions,
    onBytes: () => void,
  ): Promise<boolean> {
    const e = this.entry(id);
    if (e.state === 'ready' && e.tier !== null && rank(e.tier) >= rank(tier))
      return Promise.resolve(true);
    if (e.state === 'loading' && e.promise) {
      if (e.asked !== null && rank(e.asked) >= rank(tier)) return e.promise;
      // A lower tier is in flight: let it finish, then fetch the one asked for.
      return e.promise.then(() => this.fetchOne(id, tier, o, onBytes));
    }
    e.state = 'loading';
    e.asked = tier;
    e.loaded = 0;
    e.total = this.loader.bytesFor(id, tier);
    const options: PrefetchOptions = {
      priority: o.priority ?? 'high',
      onProgress: (p) => {
        e.loaded = p.loaded;
        e.total = Math.max(e.total, p.total);
        onBytes();
      },
    };
    if (o.signal) options.signal = o.signal;
    const promise = this.loader
      .prefetch(id, tier, options)
      .then(
        (r) => {
          e.state = 'ready';
          e.tier = r.tier ?? tier;
          e.loaded = e.total;
          return true;
        },
        () => {
          e.state = 'failed';
          return false;
        },
      )
      .finally(() => {
        e.promise = null;
        onBytes();
      });
    e.promise = promise;
    return promise;
  }

  /** Makes the packs (and what they require) present; see the file comment. Never rejects. */
  async ensure(ids: readonly string[], tier: TierId, o: EnsureOptions = {}): Promise<EnsureResult> {
    const wanted = this.expand(ids);
    const unknown = ids.filter((id) => !this.loader.pack(id));
    const result: EnsureResult = { ready: [], late: [], failed: [], unknown };
    if (wanted.length === 0) return result;
    this.foreground++;
    const report = (): void => {
      if (!o.onProgress) return;
      let loaded = 0;
      let total = 0;
      for (const id of wanted) {
        const e = this.entries.get(id);
        if (!e) continue;
        loaded += e.loaded;
        total += e.total;
      }
      o.onProgress({ loaded: Math.min(loaded, total), total });
    };
    try {
      // `requires` first: a pack is started only once the ones it points into are in.
      const done = new Map<string, Promise<boolean>>();
      const start = (id: string): Promise<boolean> => {
        let p = done.get(id);
        if (!p) {
          const needs = (this.loader.pack(id)?.requires ?? []).filter((r) => wanted.includes(r));
          p = Promise.all(needs.map(start)).then((oks) =>
            oks.every(Boolean) ? this.fetchOne(id, tier, o, report) : false,
          );
          done.set(id, p);
        }
        return p;
      };
      const all = Promise.all(wanted.map((id) => start(id)));
      const timeoutMs = o.timeoutMs ?? ENSURE_TIMEOUT_MS;
      let timer: ReturnType<typeof setTimeout> | null = null;
      const timeout = new Promise<'late'>((resolve) => {
        timer = setTimeout(() => resolve('late'), Math.max(0, timeoutMs));
      });
      try {
        await Promise.race([all, timeout]);
      } finally {
        if (timer) clearTimeout(timer);
      }
      for (const id of wanted) {
        const s = this.state(id);
        const have = this.entries.get(id)?.tier ?? null;
        // Ready for this caller even while a later one is upgrading the tier.
        if (s === 'ready' || (have !== null && rank(have) >= rank(tier))) result.ready.push(id);
        else if (s === 'failed') result.failed.push(id);
        else result.late.push(id);
      }
      report();
      return result;
    } finally {
      this.foreground--;
      if (this.foreground === 0) {
        const waiting = this.resume;
        this.resume = [];
        for (const w of waiting) w();
      }
    }
  }

  /** Pack ids in background order (starter first), minus `exclude`, dev packs left out. */
  backgroundList(exclude: readonly string[] = []): string[] {
    const skip = new Set(exclude);
    const rankOf = (kind: string): number => {
      const i = BACKGROUND_ORDER.indexOf(kind);
      return i < 0 ? BACKGROUND_ORDER.length : i;
    };
    return this.loader.index.packs
      .filter((p) => p.kind !== 'dev' && !skip.has(p.id))
      .sort((a, b) => rankOf(a.kind) - rankOf(b.kind) || (a.id < b.id ? -1 : 1))
      .map((p) => p.id);
  }

  /** Starts fetching the rest, one pack at a time at low priority; returns when done or stopped. */
  async background(tier: TierId, exclude: readonly string[] = []): Promise<number> {
    if (this.bg) return 0;
    if (this.options.saveData?.()) return 0;
    const job = { stop: false };
    this.bg = job;
    let fetched = 0;
    try {
      for (const id of this.expand(this.backgroundList(exclude))) {
        if (job.stop) break;
        if (this.state(id) === 'ready') continue;
        // A mission start in progress has the line to itself.
        while (this.foreground > 0 && !job.stop)
          await new Promise<void>((r) => this.resume.push(r));
        if (job.stop) break;
        await this.options.gap?.();
        if (job.stop) break;
        if (await this.fetchOne(id, tier, { priority: 'low' }, () => undefined)) {
          fetched++;
          this.fetchedBackground++;
        }
      }
    } finally {
      this.bg = null;
    }
    return fetched;
  }

  stopBackground(): void {
    if (this.bg) this.bg.stop = true;
    for (const w of this.resume.splice(0)) w();
  }

  get backgroundRunning(): boolean {
    return this.bg !== null;
  }

  view(): Array<{ id: string; state: PackState; loaded: number; total: number }> {
    return [...this.entries].map(([id, e]) => ({
      id,
      state: e.state,
      loaded: e.loaded,
      total: e.total,
    }));
  }
}

const TIER_RANK: Record<TierId, number> = { '512': 0, '1k': 1, '2k': 2 };
const rank = (t: TierId): number => TIER_RANK[t];
