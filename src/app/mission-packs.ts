/**
 * Which packs a mission needs and when they are fetched (ART-26). A lazy chunk: the entry only
 * `import()`s it. The streamer itself is `src/core/assets/pack-stream.ts`.
 *
 *  - `warmStarter()` at the title: the starter pack (`common`) at low priority, so Play is fast.
 *  - `prepareMissionPacks(def)` behind the loading screen: the starter, the mission's location
 *    sets, its props and mission packs. The first mission of a browser does not wait for the cast
 *    pack (25 MB target): it starts at once, the cast streams in behind it, and the men are dressed
 *    as their files arrive. Later missions wait for the cast (a cache read) and fail with Retry if it
 *    is missing.
 *  - `startBackgroundPacks()` once the mission is revealed: everything else, one pack at a time.
 */
import { effectivePreset } from '../core/capabilities/graphics';
import type { GraphicsChoice } from '../core/capabilities/graphics';
import { getPackLoader } from '../core/assets/pack-loader';
import { PackStreamer, type EnsureResult } from '../core/assets/pack-stream';
import { tierForSize, type TierId } from '../core/assets/pack-format';
import { poolManifestPaths } from '../gameplay/npc/looks';
import { layoutFor } from '../level/layouts';
import { DRESSED_FROM_START } from './muster';
import type { MissionDef } from '../missions/schema';
import { START_STAGE } from '../missions/schema';

const tierOf = (g: GraphicsChoice): TierId => tierForSize(effectivePreset(g).textureTier);

/** The slice of the pack loader the mission checks use (a test passes a table). */
export type PackQuery = Pick<ReturnType<typeof getPackLoader>, 'pack' | 'packFor' | 'has'>;

let streamer: PackStreamer | null = null;

/** The page's streamer, made on first use. */
export function getStreamer(): PackStreamer {
  if (!streamer) {
    const nav =
      typeof navigator === 'undefined'
        ? null
        : (navigator as Navigator & { connection?: { saveData?: boolean } });
    streamer = new PackStreamer(getPackLoader(), {
      saveData: () => nav?.connection?.saveData === true,
      // A short breath between packs so background work never competes with a frame.
      gap: () => new Promise<void>((r) => setTimeout(r, 400)),
    });
  }
  return streamer;
}

/**
 * Pack ids a mission needs: the starter, the location set of every map, the packs its layouts
 * list (props), a pack named for the mission if the build has one, and the pack of every
 * character pool it uses that is not in the starter.
 */
export function missionPackIds(def: MissionDef, loader: PackQuery = getPackLoader()): string[] {
  const ids = new Set<string>(['common']);
  const maps = [
    { stage: START_STAGE, map: def.map },
    ...(def.stages ?? []).map((s) => ({ stage: s.id, map: s.map })),
  ];
  for (const { stage, map } of maps) {
    ids.add(map.pack);
    const layout = layoutFor(map.terrain, def.id, stage === START_STAGE ? undefined : stage);
    for (const p of layout?.packs ?? []) ids.add(p);
  }
  if (loader.pack(def.id)) ids.add(def.id);
  for (const path of poolManifestPaths(def, (p) => loader.has(p)).values()) {
    const pack = loader.packFor(path);
    if (pack) ids.add(pack.id);
  }
  return [...ids].filter((id) => loader.pack(id) !== null);
}

/** What a mission needs from the packs: everything, and the part beyond the starter. */
export interface MissionNeeds {
  packs: string[];
  /** Packs other than the starter that hold something this mission cannot start without (its cast or places). */
  beyondStarter: string[];
}

/** The longest a mission waits for packs it cannot start without, ms (the player sees the progress). */
export const REQUIRED_WAIT_MS = 240_000;
/** The shorter wait when the starter alone covers the mission's cast. */
export const STARTER_WAIT_MS = 45_000;

/**
 * The per-mission check: derived from the layouts' pack lists and the pools the mission's men are
 * drawn from. A mission whose men are not in the starter (M1 to M9, every later one) lists the
 * packs that hold them in `beyondStarter`; the start waits for those, it does not dress stand-ins.
 */
export function missionNeeds(def: MissionDef, loader: PackQuery = getPackLoader()): MissionNeeds {
  const packs = missionPackIds(def, loader);
  const common = loader.pack('common');
  const cast = new Set<string>(common ? [common.id, ...(common.requires ?? [])] : []);
  return { packs, beyondStarter: packs.filter((id) => !cast.has(id) && isCastPack(id, loader)) };
}

function isCastPack(id: string, loader: PackQuery): boolean {
  return loader.pack(id)?.kind === 'cast';
}

export interface PrepareOptions {
  graphics: GraphicsChoice;
  /** The loading screen's status line. */
  setStatus?: (text: string) => void;
  timeoutMs?: number;
  log?: (message: string, detail?: unknown) => void;
  /** Test seams: the pack loader, the streamer and the "cast already downloaded" flag. */
  loader?: Pick<
    ReturnType<typeof getPackLoader>,
    'pack' | 'packFor' | 'has' | 'bytesFor' | 'hold' | 'release'
  >;
  streamer?: Pick<PackStreamer, 'ensure' | 'state'>;
  castSeen?: boolean;
}

/** The packs a start waits for and the ones it only begins fetching. */
export interface PackPlan {
  blocking: string[];
  deferred: string[];
}

/** The longest a first start waits for the cast of a mission that shows dressed men at once, ms. */
export const FIRST_DRESS_WAIT_MS = 75_000;

/**
 * Missions in `DRESSED_FROM_START` (M10) fetch their own slice of the cast (`cast-m10`) before the
 * start, on a first run too: about 33 to 35 MB the first time, the user's decision (E-16). The rest of
 * the cast (`cast`, which requires the slice) streams in behind the reveal like every other pack, and
 * `castSeen` still means that whole cast is in. Every other mission keeps the 25 MB rule: it waits
 * for the starter and its places only, begins the cast packs at once in the background, and
 * dresses the men as their files arrive.
 *
 * The first mission of a browser downloads 25 MB or less (the user's target): it waits for the
 * starter and its location sets only, begins the cast packs at once in the background, and dresses
 * the men as their files arrive (placeholders until then, upgraded in place). Once the cast has
 * been fully downloaded here (`castSeen`) a later mission waits for it, which is a cache read.
 */
export function planPacks(
  def: MissionDef,
  castSeen: boolean,
  loader: PackQuery = getPackLoader(),
): PackPlan {
  const needs = missionNeeds(def, loader);
  if (castSeen || DRESSED_FROM_START.has(def.id)) return { blocking: needs.packs, deferred: [] };
  const later = new Set(needs.beyondStarter);
  return {
    blocking: needs.packs.filter((id) => !later.has(id)),
    deferred: needs.beyondStarter,
  };
}

const CAST_SEEN_KEY = 'arc-cast-downloaded';

/** True once the cast packs have been downloaded completely in this browser. */
export function castSeen(): boolean {
  try {
    return localStorage.getItem(CAST_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function noteCast(from: Pick<PackStreamer, 'state'> = getStreamer()): void {
  try {
    if (from.state('cast') === 'ready') localStorage.setItem(CAST_SEEN_KEY, '1');
  } catch {
    // Storage off: the next start counts as a first one again.
  }
}

/**
 * Fetches what the mission needs behind the loading screen. The blocking packs are bounded; the
 * deferred cast starts downloading at once and the start does not wait for it. A later mission
 * whose cast is not in after the wait fails with the notice and Retry.
 */
export async function prepareMissionPacks(
  def: MissionDef,
  o: PrepareOptions,
): Promise<EnsureResult> {
  const loader = o.loader ?? getPackLoader();
  const tier = tierOf(o.graphics);
  const plan = planPacks(def, o.castSeen ?? castSeen(), loader);
  if (plan.blocking.length === 0 && plan.deferred.length === 0)
    return { ready: [], late: [], failed: [], unknown: [] };
  const mb = (n: number): string => `${Math.max(1, Math.round(n / 1e6))} MB`;
  const total = plan.blocking.reduce((sum, id) => sum + loader.bytesFor(id, tier), 0);
  o.setStatus?.(`Fetching the map and the cast, ${mb(total)}`);
  const streamer = o.streamer ?? getStreamer();
  // The crowd does not fetch the deferred cast file by file while the packs stream in whole.
  for (const id of plan.deferred) loader.hold(id);
  // A first run of a dressed-from-the-start mission waits for its cast too, but only so long: past
  // the cap it starts with capsules and dresses the men in place when the cast is in.
  const seen = o.castSeen ?? castSeen();
  const soft = DRESSED_FROM_START.has(def.id) && !seen;
  const needsCast = missionNeeds(def, loader).beyondStarter.filter((id) =>
    plan.blocking.includes(id),
  );
  const required = soft ? [] : needsCast;
  const result = await streamer.ensure(plan.blocking, tier, {
    timeoutMs:
      o.timeoutMs ??
      (soft ? FIRST_DRESS_WAIT_MS : required.length > 0 ? REQUIRED_WAIT_MS : STARTER_WAIT_MS),
    onProgress: (p) =>
      o.setStatus?.(`Fetching the map and the cast, ${mb(p.loaded)} of ${mb(p.total)}`),
  });
  // The cast of the first mission streams in behind the mission, low priority; men are dressed as
  // their files arrive.
  if (plan.deferred.length > 0)
    void streamer
      .ensure(plan.deferred, tier, { priority: 'low', timeoutMs: 24 * 3600_000 })
      .then(() => {
        // In, or given up on: either way the men may now read their files (the cache, or the network).
        for (const id of plan.deferred) loader.release(id);
        noteCast(streamer);
      });
  // The wait ran out with the cast still coming: the crowd must not fetch it file by file now, so
  // hold it and let the streamer finish it (the men are dressed in place when it is released).
  const lateCast = soft ? needsCast.filter((id) => result.late.includes(id)) : [];
  if (lateCast.length > 0) {
    for (const id of lateCast) loader.hold(id);
    void streamer.ensure(lateCast, tier, { priority: 'low', timeoutMs: 24 * 3600_000 }).then(() => {
      for (const id of lateCast) loader.release(id);
      noteCast(streamer);
    });
  }
  if (result.failed.length > 0 || result.late.length > 0)
    o.log?.('Some packs are not in yet; the mission starts with stand-ins where needed.', result);
  // A later mission's own cast is not in: no stand-ins for it. A failed start, with Retry.
  const missing = required.filter((id) => !result.ready.includes(id));
  if (missing.length > 0) {
    const error = new Error(
      `The mission's characters are not downloaded yet (${missing.join(', ')}).`,
    );
    (error as Error & { fatal?: boolean }).fatal = true;
    throw error;
  }
  noteCast(streamer);
  return result;
}

/** At the title: the starter pack at low priority. */
export async function warmStarter(graphics: GraphicsChoice): Promise<void> {
  const tier = tierOf(graphics);
  await getStreamer().ensure(['common'], tier, { priority: 'low', timeoutMs: 1 });
}

/** After the reveal: everything else in the background, starter first. */
export function startBackgroundPacks(graphics: GraphicsChoice, def: MissionDef): void {
  const tier = tierOf(graphics);
  void getStreamer()
    .background(tier, missionPackIds(def))
    .then(() => noteCast());
}
