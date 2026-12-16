/**
 * Kit hulls for boats (E-20 art pass): the Delaware pack's `de_durham_boat` and `de_oar` stand in
 * for the procedural hull and oars of the `durham-m15` profile when the kit is loaded. Lazy
 * (imported by mission-boat.ts only), so none of it reaches the entry chunk.
 *
 * Kit space: bow +Z, starboard +X, origin midships on the waterline, thwart tops at y 0.32.
 * Boat view space: bow -z. The view turns the kit by PI about y, so a kit point (x, y, z) sits
 * at (-x, y, -z). The oar glb has its pivot (thole) at the origin, handle toward -X, blade
 * toward +X, so an oar needs no more than the turn the procedural oars already get.
 */
import { Vector3, type Object3D } from 'three/webgpu';
import { getPackLoader } from '../../core/assets/pack-loader';
import type { TierId } from '../../core/assets/pack-format';
import { log } from '../../core/log';
import { environmentOf } from '../../render/env/attach';
import { KitModels, buildingLod, type KitAsset } from '../../render/env/kits';
import type { RenderSystem } from '../../render/render-system';
import type { BoatProfile } from './boat-profiles';

/** The kit ids that dress a boat profile. Profiles not listed keep the procedural hull. */
export const KIT_BOATS: Readonly<Record<string, { hull: string; oar: string }>> = {
  'durham-m15': { hull: 'de_durham_boat', oar: 'de_oar' },
};

/** Where the oar pivots sit above the waterline when the kit lists no `oarlocks` anchors, m. */
const OARLOCK_Y = 0.66;

export interface BoatKit {
  /** LOD group of the hull, in kit space (the view turns it by PI). */
  hull: Object3D;
  /** Builds one oar (LOD group; pivot at its origin, blade toward +X). */
  makeOar: () => Object3D;
  /** Oar pivots in boat view space, one per oarlock. */
  pivots: Vector3[];
  /** Thwart positions along the boat (boat space z toward the bow; the kit's thwart anchors' z). */
  thwartsZ: number[];
}

/**
 * Oar pivots in boat view space. From the kit's `oarlocks` anchors when it has them (kit to
 * view: negate x and z); otherwise one pair per `profile.oarPairs` entry at the beam.
 */
export function oarPivots(
  profile: Pick<BoatProfile, 'beam' | 'oarPairs'>,
  anchors: ReadonlyArray<readonly [number, number, number]> | undefined,
): Vector3[] {
  if (anchors && anchors.length > 0) return anchors.map(([x, y, z]) => new Vector3(-x, y, -z));
  const out: Vector3[] = [];
  for (const pz of profile.oarPairs)
    for (const side of [1, -1]) out.push(new Vector3((side * profile.beam) / 2, OARLOCK_Y, -pz));
  return out;
}

/**
 * One glb cache per renderer and tier, so a stage swap or restore reuses the loaded boats. A new
 * cache per load would read the glbs again and never dispose the earlier copies.
 */
const caches = new WeakMap<RenderSystem, Map<TierId, KitModels>>();
function boatModels(ctx: { render: RenderSystem; tier: TierId }): KitModels {
  let byTier = caches.get(ctx.render);
  if (!byTier) caches.set(ctx.render, (byTier = new Map()));
  let models = byTier.get(ctx.tier);
  if (!models)
    byTier.set(ctx.tier, (models = new KitModels(ctx.render.gpu, getPackLoader(), ctx.tier)));
  return models;
}

/** The kit hull and oar for a profile, or null (no kit entry, kit not loaded, glb failed). */
export async function loadBoatKit(
  profile: BoatProfile,
  ctx: { render: RenderSystem; tier: TierId },
): Promise<BoatKit | null> {
  const make = await loadBoatKitFactory(profile, ctx);
  return make ? make() : null;
}

/**
 * Loads the glbs once and returns a maker of boat kits that share their geometry and materials
 * (E-34: several NPC boats of one profile cost one load), or null as `loadBoatKit`.
 */
export async function loadBoatKitFactory(
  profile: BoatProfile,
  ctx: { render: RenderSystem; tier: TierId },
): Promise<(() => BoatKit) | null> {
  const ids = KIT_BOATS[profile.id];
  const catalog = environmentOf(ctx.render)?.kits;
  if (!ids || !catalog) return null;
  const hull: KitAsset | undefined = catalog.get(ids.hull);
  const oar: KitAsset | undefined = catalog.get(ids.oar);
  if (!hull || !oar) return null;
  try {
    const models = boatModels(ctx);
    const [hullScene, oarScene] = await Promise.all([
      models.scene(hull.glb),
      models.scene(oar.glb),
    ]);
    return () => ({
      hull: buildingLod(hullScene),
      makeOar: () => buildingLod(oarScene, undefined, false),
      pivots: oarPivots(profile, hull.anchors.oarlocks),
      thwartsZ: (hull.anchors.thwarts ?? []).map((a) => a[2]),
    });
  } catch (error) {
    log.warn(`boat kit ${ids.hull} failed to load`, error);
    return null;
  }
}
