/**
 * Runtime pack loader (ADR 0005 §8, ADR 0010 §3 and §5). Knows the packs this build ships
 * (the index the build bakes in), picks the texture tier for the preset, turns pack paths
 * into URLs on the static deploy or the optional storage origin, and falls back to the
 * static tiers for the rest of the session the moment a storage-origin request fails.
 *
 * It never writes a cache: requests go through the service worker, which stores pack files
 * in `arc-sw-packs-v1` on first use. The loader only deletes entries whose pack hash is no
 * longer current (`pruneStale`) and, for Settings, every stored pack (`clearDownloaded`).
 */
import {
  assetKey,
  downloadBytes,
  isTierId,
  PACK_CACHE_PREFIX,
  PACK_FORMAT,
  PACK_MANIFEST,
  packBase,
  parsePackPath,
  pickTier,
  tierOfPath,
  validateManifest,
  withTier,
  type PackIndex,
  type PackManifest,
  type PackOrigin,
  type PackSummary,
  type TierId,
} from './pack-format';

declare const __ARC_PACKS__: string;

/** The pack index baked in by the build (vite.config.ts `packs` plugin); null without one. */
export function builtPackIndex(): PackIndex | null {
  if (typeof __ARC_PACKS__ === 'undefined') return null;
  try {
    const index = JSON.parse(__ARC_PACKS__) as PackIndex;
    return index && index.format === PACK_FORMAT && Array.isArray(index.packs) ? index : null;
  } catch {
    return null;
  }
}

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

/** The slice of the Cache API the loader uses (fakeable in tests). */
export interface CacheStorageLike {
  keys(): Promise<string[]>;
  open(name: string): Promise<{
    keys(): Promise<ReadonlyArray<{ url: string }>>;
    delete(request: { url: string } | string): Promise<boolean>;
  }>;
  delete(name: string): Promise<boolean>;
}

export interface PackLoaderDeps {
  index: PackIndex | null;
  fetch?: FetchLike;
  caches?: CacheStorageLike | null;
}

export interface PackLoad {
  pack: string;
  asset: string;
  tier: TierId | null;
  origin: PackOrigin;
  /** The load was retried on the static tiers after a failure. */
  fellBack: boolean;
}

export interface PrefetchProgress {
  loaded: number;
  total: number;
}

export interface PrefetchOptions {
  onProgress?: (p: PrefetchProgress) => void;
  signal?: AbortSignal;
  /** Fetch priority hint; next-mission prefetch uses 'low' (ADR 0005 §8). */
  priority?: 'high' | 'low' | 'auto';
  concurrency?: number;
}

export interface PrefetchResult {
  pack: string;
  tier: TierId | null;
  files: number;
  bytes: number;
  fellBack: boolean;
}

export interface PackLoaderView {
  available: boolean;
  packs: Array<{ id: string; hash: string; kind: string; tiers: string; blobTiers: string }>;
  blobOrigin: string | null;
  /** Why the storage origin was switched off for this session, or null while it is usable. */
  blobDown: string | null;
  loads: PackLoad[];
  failures: number;
  fallbacks: number;
  prefetchedBytes: number;
  pruned: number;
  lastError: string | null;
}

const MAX_LOADS = 32;

export class PackLoader {
  readonly index: PackIndex;
  private readonly fetchFn: FetchLike | null;
  private readonly caches: CacheStorageLike | null;
  private readonly byId = new Map<string, PackSummary>();
  private readonly byKey = new Map<string, PackSummary>();
  private readonly manifests = new Map<string, Promise<PackManifest>>();
  private blobOriginValue: string | null;
  private blobDownReason: string | null = null;
  private readonly loads: PackLoad[] = [];
  private failures = 0;
  private fallbacks = 0;
  private prefetched = 0;
  private prunedCount = 0;
  private lastError: string | null = null;

  constructor(deps: PackLoaderDeps) {
    this.index = deps.index ?? { format: PACK_FORMAT, blobOrigin: null, packs: [] };
    this.fetchFn = deps.fetch ?? null;
    this.caches = deps.caches ?? null;
    this.blobOriginValue = trimOrigin(this.index.blobOrigin);
    // Real packs first, the dev pack last: a packed asset wins over pipeline output.
    const ordered = [...this.index.packs].sort(
      (a, b) => Number(a.kind === 'dev') - Number(b.kind === 'dev'),
    );
    for (const p of ordered) {
      this.byId.set(p.id, p);
      for (const key of p.provides) if (!this.byKey.has(key)) this.byKey.set(key, p);
    }
  }

  /** True when this build ships at least one pack. */
  get available(): boolean {
    return this.byId.size > 0;
  }

  get blobOrigin(): string | null {
    return this.blobOriginValue;
  }

  get blobDown(): string | null {
    return this.blobDownReason;
  }

  pack(id: string): PackSummary | null {
    return this.byId.get(id) ?? null;
  }

  /** The pack holding a file (`characters/hero_m/hero_m.glb`) or an asset key (`characters/hero_m`). */
  packFor(path: string): PackSummary | null {
    return this.byKey.get(path) ?? this.byKey.get(assetKey(path)) ?? null;
  }

  /**
   * Packs whose files nobody may fetch on demand yet, because the pack streamer is downloading
   * the whole pack in the background (the `cast` on a first mission). Readers that can wait
   * (the crowd's dresser) ask `isHeld(path)` and try again later; everything else is unaffected.
   */
  private readonly held = new Set<string>();

  hold(id: string): void {
    this.held.add(id);
  }

  release(id: string): void {
    this.held.delete(id);
  }

  /** True while the pack holding `path` is held. */
  isHeld(path: string): boolean {
    if (this.held.size === 0) return false;
    const pack = this.packFor(path);
    return pack !== null && this.held.has(pack.id);
  }

  /** True when every listed asset (path or asset key) is in some pack. */
  has(...paths: string[]): boolean {
    return paths.every((p) => this.packFor(p) !== null);
  }

  /** Where a tier of a pack is served from. Shared files (tier null) are always static. */
  originOf(pack: PackSummary, tier: TierId | null): PackOrigin {
    return tier !== null && pack.blobTiers.includes(tier) ? 'blob' : 'static';
  }

  /** A tier can be used when it is static, or on a configured storage origin that is up. */
  tierUsable(pack: PackSummary, tier: TierId): boolean {
    if (!pack.tiers.includes(tier)) return false;
    if (this.originOf(pack, tier) === 'static') return true;
    return this.blobOriginValue !== null && this.blobDownReason === null;
  }

  /** Tier for a pack at the wanted (preset) tier: nearest usable at or below it. */
  tierFor(pack: PackSummary, wanted: TierId): TierId | null {
    return pickTier(pack, wanted, (t) => this.tierUsable(pack, t));
  }

  /** URL of a file in a pack. A tier-folder path is moved to `tier` (default: `tierFor`). */
  fileUrl(pack: PackSummary, path: string, tier?: TierId | null): string {
    const fileTier = tierOfPath(path);
    if (fileTier === null) return `${packBase(pack.id, pack.hash)}${path}`;
    const t = tier === undefined ? this.tierFor(pack, fileTier) : tier;
    const moved = t ? withTier(path, t) : path;
    const base = packBase(pack.id, pack.hash);
    return this.originOf(pack, t) === 'blob' && this.blobOriginValue
      ? `${this.blobOriginValue}${base}${moved}`
      : `${base}${moved}`;
  }

  /**
   * URL modifier for three.js loaders: any URL inside a known pack has its tier folder moved
   * to `tier` and its host set to where that tier lives. Other URLs pass through.
   */
  rewrite(url: string, tier: TierId | null): string {
    const at = url.indexOf('/packs/');
    if (at < 0) return url;
    const parsed = parsePackPath(url.slice(at).split(/[?#]/)[0] ?? '');
    if (!parsed) return url;
    let pack = this.byId.get(parsed.packId);
    if (!pack || pack.hash !== parsed.hash) return url;
    // A relative texture path stays un-normalised through three's URL join (`.../hero_m/../../../shared/...`).
    parsed.file = normalizeSegments(parsed.file);
    // ART-26: a glb in one pack can point into another by relative path (the cast pack's fabric
    // textures are in the starter). A file the named pack does not hold is looked up by asset key.
    const key = assetKey(parsed.file);
    if (!this.holds(pack, key)) {
      const owner = this.byKey.get(key);
      if (owner) pack = owner;
    }
    return this.fileUrl(pack, parsed.file, tierOfPath(parsed.file) === null ? undefined : tier);
  }

  private readonly keySets = new Map<string, ReadonlySet<string>>();

  /** Whether a pack holds an asset key (a set per pack, made once). */
  private holds(pack: PackSummary, key: string): boolean {
    let set = this.keySets.get(pack.id);
    if (!set) this.keySets.set(pack.id, (set = new Set(pack.provides)));
    return set.has(key);
  }

  /** True for a URL on the storage origin. */
  isBlobUrl(url: string): boolean {
    return this.blobOriginValue !== null && url.startsWith(`${this.blobOriginValue}/`);
  }

  /** Switches the storage origin off for the rest of the session (ADR 0010 §3). */
  markBlobDown(reason: string): void {
    if (this.blobDownReason !== null) return;
    this.blobDownReason = reason;
    this.lastError = `storage origin off: ${reason}`;
  }

  /** Test and debug override of the storage origin and which tiers live there. */
  overrideBlob(origin: string | null, tiers?: readonly TierId[]): void {
    this.blobOriginValue = trimOrigin(origin);
    this.blobDownReason = null;
    if (tiers) {
      for (const p of this.byId.values()) p.blobTiers = tiers.filter((t) => p.tiers.includes(t));
    }
  }

  noteLoad(load: PackLoad): void {
    this.loads.push(load);
    if (this.loads.length > MAX_LOADS) this.loads.shift();
    if (load.fellBack) this.fallbacks++;
  }

  noteFailure(url: string, reason: string): void {
    this.failures++;
    this.lastError = `${url}: ${reason}`;
  }

  /** The pack's manifest (static deploy, fetched once per session). */
  manifest(id: string): Promise<PackManifest> {
    const pack = this.byId.get(id);
    if (!pack) return Promise.reject(new Error(`unknown pack ${id}`));
    let pending = this.manifests.get(id);
    if (!pending) {
      pending = this.fetchJson(`${packBase(pack.id, pack.hash)}${PACK_MANIFEST}`).then((value) => {
        const problems = validateManifest(value);
        const m = value as PackManifest;
        if (problems.length === 0 && (m.id !== pack.id || m.hash !== pack.hash))
          problems.push(`manifest is ${m.id}/${m.hash}`);
        if (problems.length > 0) throw new Error(`pack ${id}: ${problems.join('; ')}`);
        return m;
      });
      pending.catch(() => this.manifests.delete(id));
      this.manifests.set(id, pending);
    }
    return pending;
  }

  /** Fetches JSON from a pack (manifest files such as `anim/<set>/<set>.manifest.json`). */
  async json<T>(pack: PackSummary, path: string): Promise<T> {
    return (await this.fetchJson(this.fileUrl(pack, path))) as T;
  }

  /**
   * Downloads a pack's shared files and one tier through the service worker, which stores
   * them (the loader never does). Progress counts bytes against the manifest sizes, since
   * compressed responses may not send Content-Length. A storage-origin failure switches to
   * the static tiers and fetches those instead.
   */
  async prefetch(
    id: string,
    wanted: TierId,
    options: PrefetchOptions = {},
  ): Promise<PrefetchResult> {
    const pack = this.byId.get(id);
    if (!pack) throw new Error(`unknown pack ${id}`);
    const manifest = await this.manifest(id);
    const done = new Set<string>();
    let loaded = 0;
    let total = 0;
    let fellBack = false;
    let tier = this.tierFor(pack, wanted);
    for (let attempt = 0; attempt < 2; attempt++) {
      const files = manifest.files.filter((f) => {
        const t = tierOfPath(f.path);
        return f.path !== PACK_MANIFEST && (t === null || t === tier) && !done.has(f.path);
      });
      total += files.reduce((s, f) => s + f.bytes, 0);
      options.onProgress?.({ loaded, total });
      let blobFailed = false;
      const queue = [...files];
      const worker = async (): Promise<void> => {
        for (let f = queue.shift(); f; f = queue.shift()) {
          const url = this.fileUrl(pack, f.path, tierOfPath(f.path) === null ? undefined : tier);
          const blob = this.isBlobUrl(url);
          if (blob && blobFailed) continue;
          try {
            const got = await this.download(url, options, (n) => {
              loaded += n;
              options.onProgress?.({ loaded: Math.min(loaded, total), total });
            });
            this.prefetched += got;
            done.add(f.path);
          } catch (error) {
            if (options.signal?.aborted) throw error;
            const reason = error instanceof Error ? error.message : String(error);
            this.noteFailure(url, reason);
            if (!blob) throw error;
            blobFailed = true;
            this.markBlobDown(reason);
          }
        }
      };
      const n = Math.max(1, Math.min(options.concurrency ?? 4, files.length));
      await Promise.all(Array.from({ length: n }, worker));
      if (!blobFailed) break;
      const next = this.tierFor(pack, wanted);
      fellBack = true;
      if (next === tier) break;
      total -= files.filter((f) => !done.has(f.path)).reduce((s, f) => s + f.bytes, 0);
      tier = next;
    }
    if (fellBack) this.fallbacks++;
    options.onProgress?.({ loaded: total, total });
    return { pack: id, tier, files: done.size, bytes: loaded, fellBack };
  }

  /** Bytes a pack costs at a tier (for loading-screen totals). */
  bytesFor(id: string, wanted: TierId): number {
    const pack = this.byId.get(id);
    if (!pack) return 0;
    const tier = this.tierFor(pack, wanted);
    return tier ? downloadBytes(pack, tier) : pack.baseBytes;
  }

  /**
   * Deletes stored pack files whose hash is not the current one for their pack, or whose pack
   * this build no longer ships (ADR 0010 §5). Does nothing in a build without packs, so a
   * thin build never empties the cache. Returns the number of entries deleted.
   */
  async pruneStale(): Promise<number> {
    if (!this.caches || !this.available) return 0;
    let deleted = 0;
    for (const name of await this.caches.keys()) {
      if (!name.startsWith(PACK_CACHE_PREFIX)) continue;
      const cache = await this.caches.open(name);
      for (const request of await cache.keys()) {
        let path: string;
        try {
          path = new URL(request.url).pathname;
        } catch {
          continue;
        }
        const parsed = parsePackPath(path);
        if (!parsed) continue;
        if (this.byId.get(parsed.packId)?.hash === parsed.hash) continue;
        if (await cache.delete(request)) deleted++;
      }
    }
    this.prunedCount += deleted;
    return deleted;
  }

  /** Settings "Clear downloaded missions": deletes every `arc-sw-packs-*` cache. */
  async clearDownloaded(): Promise<number> {
    if (!this.caches) return 0;
    let n = 0;
    for (const name of await this.caches.keys()) {
      if (name.startsWith(PACK_CACHE_PREFIX) && (await this.caches.delete(name))) n++;
    }
    this.manifests.clear();
    return n;
  }

  view(): PackLoaderView {
    return {
      available: this.available,
      packs: [...this.byId.values()].map((p) => ({
        id: p.id,
        hash: p.hash,
        kind: p.kind,
        tiers: p.tiers.join(' '),
        blobTiers: p.blobTiers.join(' '),
      })),
      blobOrigin: this.blobOriginValue,
      blobDown: this.blobDownReason,
      loads: [...this.loads],
      failures: this.failures,
      fallbacks: this.fallbacks,
      prefetchedBytes: this.prefetched,
      pruned: this.prunedCount,
      lastError: this.lastError,
    };
  }

  private requireFetch(): FetchLike {
    if (!this.fetchFn) throw new Error('no fetch available');
    return this.fetchFn;
  }

  private async fetchJson(url: string): Promise<unknown> {
    const res = await this.requireFetch()(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    return res.json();
  }

  private async download(
    url: string,
    options: PrefetchOptions,
    onBytes: (n: number) => void,
  ): Promise<number> {
    const init: RequestInit & { priority?: string } = { priority: options.priority ?? 'low' };
    if (options.signal) init.signal = options.signal;
    const res = await this.requireFetch()(url, init);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    if (!res.body) {
      const n = (await res.arrayBuffer()).byteLength;
      onBytes(n);
      return n;
    }
    const reader = res.body.getReader();
    let n = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      n += value.byteLength;
      onBytes(value.byteLength);
    }
    return n;
  }
}

/** Resolves `.` and `..` segments of a pack-relative path (never above the pack root). */
export function normalizeSegments(path: string): string {
  if (!path.includes('./')) return path;
  const out: string[] = [];
  for (const seg of path.split('/')) {
    if (seg === '.' || seg === '') continue;
    if (seg === '..') out.pop();
    else out.push(seg);
  }
  return out.join('/');
}

function trimOrigin(origin: string | null | undefined): string | null {
  if (!origin) return null;
  return origin.replace(/\/+$/, '');
}

let shared: PackLoader | null = null;

/** The page's pack loader, made on first use from the build's index. */
export function getPackLoader(): PackLoader {
  if (!shared) {
    shared = new PackLoader({
      index: builtPackIndex(),
      fetch: typeof fetch === 'function' ? (url, init) => fetch(url, init) : undefined,
      caches: typeof caches === 'undefined' ? null : (caches as unknown as CacheStorageLike),
    });
  }
  return shared;
}

/** Tier ids from a comma list (`1k,2k`), unknown entries dropped. */
export function parseTierList(value: string): TierId[] {
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(isTierId);
}
