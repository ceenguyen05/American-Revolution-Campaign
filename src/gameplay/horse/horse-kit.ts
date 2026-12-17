/**
 * The art horse (E-28): `horse/horse.glb` and `horse/horse.kit.json` from the common pack
 * (ART-10). The glb is articulated rigid parts, not a skinned rig: a body, a tail pivot and
 * four legs, each a hip pivot (`leg_FL`) over a knee or hock pivot (`knee_FL`, `hock_HL`),
 * every part in three LOD nodes (`horse_body_LOD0..2`). The kit json carries the saddle and
 * bit anchors and the gait tables (footfall phase per leg, swing and flex in degrees, bob
 * in metres) at the engine's profile speeds.
 *
 * Loading is lazy and tolerant: `requestHorseKit()` starts one load for the session and
 * `horseKit()` answers null until it lands (or for good when the build has no common pack,
 * or the glb is not in it); `HorseVisual` then keeps its placeholder figure.
 *
 * Coat: the shipped glb is one white-base material with the bay in COLOR_0 (no textures). A glb with
 * coat maps loads them through the real KTX2 reader of the running renderer (`setPackRenderer`,
 * registered by the render system; tier capped at 1K), and `horse.kit.json` may list coat variants
 * (`coatMaps`: variant id to a texture path in the same pack). In a page the load waits for the renderer
 * (the test scene builds its horse before the render system starts); without a page (unit tests) the
 * loader runs with a stub reader: any texture fails and the horse still draws.
 */
import type { Object3D, Texture } from 'three/webgpu';
import { getPackLoader, type PackLoader } from '../../core/assets/pack-loader';
import { log } from '../../core/log';
import {
  loadPackGltf,
  loadPackTextures,
  packRenderer,
  whenPackRenderer,
  type KtxLike,
} from '../../render/pack-gltf';

export const HORSE_GLB = 'horse/horse.glb';
export const HORSE_KIT_JSON = 'horse/horse.kit.json';

/** The four gaits the kit tables cover. */
export type KitGait = 'walk' | 'trot' | 'canter' | 'gallop';
export const KIT_GAITS: readonly KitGait[] = ['walk', 'trot', 'canter', 'gallop'];
export type LegId = 'FL' | 'FR' | 'HL' | 'HR';
export const LEG_IDS: readonly LegId[] = ['FL', 'FR', 'HL', 'HR'];

export interface GaitTable {
  /** Metres per second the table was authored for (the engine's profile speeds). */
  speed: number;
  /** Metres per stride cycle. */
  stride: number;
  /** Footfall time as a share of the stride, per leg. */
  phase: Record<LegId, number>;
  /** Peak hip or shoulder swing, radians (positive = foot toward the nose). */
  swingFront: number;
  swingHind: number;
  /** Peak knee or hock bend, radians. */
  flexFront: number;
  flexHind: number;
  /** Peak body bob, metres. */
  bob: number;
  /** Peak tail swing, radians. */
  tail: number;
}

export interface HorseKitData {
  gaits: Record<KitGait, GaitTable>;
  /** Anchors in glTF space (`saddleSeat`, `withers`, `bit`, stirrups). */
  anchors: Record<string, readonly [number, number, number]>;
  /** Distances (m) at which LOD0, LOD1, LOD2 start. */
  lodDistances: readonly number[];
  /** Coat variants: variant id to a texture path in the horse's pack (optional; none in the first glb). */
  coatMaps: Readonly<Record<string, string>>;
}

export interface HorseKit {
  /** The loaded glb scene (shared: clone it per horse). */
  scene: Object3D;
  data: HorseKitData;
  /** Loaded coat variant textures by variant id (empty without a renderer, a variant list or on a failed load). */
  coatMaps?: Readonly<Record<string, Texture>>;
}

const DEG = Math.PI / 180;

function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

/** Reads `horse.kit.json`; null when it carries no usable gait table. */
export function parseHorseKit(raw: unknown): HorseKitData | null {
  const r = raw as Record<string, unknown> | null;
  const g = r?.gaits as Record<string, unknown> | undefined;
  if (!g || typeof g !== 'object') return null;
  const tail = (r?.tailSwing ?? {}) as Record<string, unknown>;
  const gaits = {} as Record<KitGait, GaitTable>;
  for (const id of KIT_GAITS) {
    const t = g[id] as Record<string, unknown> | undefined;
    const ph = t?.phase as Record<string, unknown> | undefined;
    if (!t || !ph) return null;
    const phase = {} as Record<LegId, number>;
    for (const leg of LEG_IDS) {
      if (typeof ph[leg] !== 'number') return null;
      phase[leg] = ph[leg] as number;
    }
    gaits[id] = {
      speed: num(t.speed, 0),
      stride: num(t.stride, 1),
      phase,
      swingFront: num(t.swingFront, 0) * DEG,
      swingHind: num(t.swingHind, 0) * DEG,
      flexFront: num(t.flexFront, 0) * DEG,
      flexHind: num(t.flexHind, 0) * DEG,
      bob: num(t.bob, 0),
      tail: num(tail[id], 0) * DEG,
    };
  }
  const anchors: Record<string, readonly [number, number, number]> = {};
  const a = r?.anchors as Record<string, unknown> | undefined;
  if (a)
    for (const [k, v] of Object.entries(a))
      if (Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number'))
        anchors[k] = v as [number, number, number];
  const lods = Array.isArray(r?.lodDistances) ? (r!.lodDistances as unknown[]).map(Number) : [];
  const coatMaps: Record<string, string> = {};
  const cm = r?.coatMaps as Record<string, unknown> | undefined;
  if (cm && typeof cm === 'object')
    for (const [k, v] of Object.entries(cm))
      if (typeof v === 'string' && v.length > 0) coatMaps[k] = v;
  return { gaits, anchors, lodDistances: lods.length > 0 ? lods : [0, 18, 45], coatMaps };
}

/** The LOD level (0..2) for a distance in metres, given the kit's switch distances. */
export function horseLodFor(distance: number, distances: readonly number[]): number {
  let lod = 0;
  for (let i = 1; i < distances.length; i++) if (distance >= distances[i]!) lod = i;
  return lod;
}

const NO_TEXTURES: KtxLike = {
  load(_url, _onLoad, _onProgress, onError) {
    onError?.(new Error('the horse glb has no textures'));
  },
};

let loaded: HorseKit | null = null;
let pending: Promise<HorseKit | null> | null = null;
let failure: string | null = null;

/** The kit once it has loaded, else null. */
export function horseKit(): HorseKit | null {
  return loaded;
}

/** Why the kit is not there (no pack, load failure), or null. */
export function horseKitStatus(): { ready: boolean; failure: string | null } {
  return { ready: loaded !== null, failure };
}

/**
 * Starts (once) loading the horse glb and kit json. Resolves to the kit, or null when this
 * build has no pack holding them; never rejects.
 */
export function requestHorseKit(packs: PackLoader = getPackLoader()): Promise<HorseKit | null> {
  if (pending) return pending;
  pending = (async () => {
    try {
      if (!packs.has(HORSE_GLB, HORSE_KIT_JSON)) {
        failure = 'no pack holds horse/horse.glb';
        return null;
      }
      const pack = packs.packFor(HORSE_KIT_JSON)!;
      // Loading without the renderer would lose the coat for the whole session.
      const reg =
        packRenderer() ?? (typeof document === 'undefined' ? null : await whenPackRenderer());
      const [json, gltf] = await Promise.all([
        packs.json<unknown>(pack, HORSE_KIT_JSON),
        loadPackGltf(
          null,
          packs,
          HORSE_GLB,
          reg ? reg.tier : '512',
          reg ? {} : { ktx2: NO_TEXTURES },
        ),
      ]);
      const data = parseHorseKit(json);
      if (!data) {
        failure = 'horse.kit.json has no gait tables';
        return null;
      }
      gltf.gltf.scene.updateMatrixWorld(true);
      const coatMaps = reg ? await loadCoatMaps(packs, data, reg.tier) : {};
      loaded = { scene: gltf.gltf.scene, data, coatMaps };
      failure = null;
      return loaded;
    } catch (error) {
      failure = error instanceof Error ? error.message : 'horse load failed';
      log.warn('horse glb failed to load; the placeholder horse stays', error);
      return null;
    }
  })();
  return pending;
}

/** Loads the kit's coat variant textures; a failure drops them all (the vertex colours or the base map stay). */
async function loadCoatMaps(
  packs: PackLoader,
  data: HorseKitData,
  tier: '512' | '1k' | '2k',
): Promise<Record<string, Texture>> {
  const ids = Object.keys(data.coatMaps);
  if (ids.length === 0) return {};
  try {
    const got = await loadPackTextures(
      null,
      packs,
      ids.map((id) => data.coatMaps[id]!),
      tier,
    );
    const out: Record<string, Texture> = {};
    ids.forEach((id, i) => {
      const t = got.textures[i]!;
      t.name = `coat_${id}`; // shows in `render diag meshes` and `watch report`
      out[id] = t;
    });
    return out;
  } catch (error) {
    log.warn('horse coat maps failed to load; the base coat stays', error);
    return {};
  }
}

/**
 * Frees the GPU copies of the coat maps when the horse leaves the stage. The kit stays loaded:
 * three.js uploads a disposed map again the next time a horse wearing it is drawn.
 */
export function releaseHorseCoats(): void {
  for (const t of Object.values(loaded?.coatMaps ?? {})) t.dispose();
}

/** Test hook: forget the cached kit. */
export function resetHorseKit(): void {
  loaded = null;
  pending = null;
  failure = null;
}

/** Test hook: install a kit without loading (used by unit tests with a fake scene). */
export function installHorseKit(kit: HorseKit | null): void {
  loaded = kit;
  pending = kit ? Promise.resolve(kit) : null;
  failure = null;
}
