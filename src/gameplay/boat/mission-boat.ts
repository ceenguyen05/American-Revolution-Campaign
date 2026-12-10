/**
 * The boat for mission scripts (E-14b, ADR 0015). Lazy: the mission host imports this file
 * only when the mission's data has a `boat` action, so the boat code stays out of every
 * other mission and out of the main chunk.
 *
 * - `attachMissionBoat` makes the one BoatSystem of a scene (player seat, placeholder hull,
 *   oars and a water plane under the route) and attaches it after the systems already in
 *   the step (physics and the player), so the boat reads the seated input of the same step.
 * - `MissionBoat.order` runs one script order on it: board on a mission path (resolved
 *   through `mission.path`), set the rowing order, or go ashore at the route's end.
 *
 * A scene that owns the player registers the `boat.mission` command (returning a promise of
 * a `MissionBoat`), so the host gets the seated boat; without it the host makes a boat with
 * no player or visuals (headless tests).
 */
import type { Material, Mesh, Scene } from 'three/webgpu';
import type { Engine } from '../../core/engine';
import { log } from '../../core/log';
import { DEFAULT_CORRIDOR, type BoatOrder, type PathDef } from '../../missions/schema';
import type { TierId } from '../../core/assets/pack-format';
import type { RenderSystem } from '../../render/render-system';
import type { Player } from '../player/player';
import { DEFAULT_BOAT_PROFILE } from './boat-profiles';
import type { BoatPose } from './boat-sim';
import { BoatSystem } from './boat-system';
import { BoatVisual, lerpPose, waterPlane } from './boat-view';

export interface MissionBoatOptions {
  /** The player who sits in the boat; none in headless tests. */
  player?: Player | null;
  /** Scene for the placeholder hull and water; none = no visuals. */
  scene?: Scene | null;
  /** Ground height, for the placeholder water level of routes without `absoluteY`. */
  groundAt?: (x: number, z: number) => number;
  /**
   * Render system and texture tier for the kit hull (the Delaware pack's Durham boat). Without
   * it, or when the kit is not loaded, the boat keeps its procedural hull.
   */
  kit?: { render: RenderSystem; tier: TierId };
}

/** Water above the highest ground along the route, m (placeholder until real water, E-12). */
const WATER_ABOVE_BED = 0.4;
/** Water plane margin around the route, m. */
const WATER_MARGIN = 60;

/** The boat a mission host drives (`boat.mission` command result). */
export interface MissionBoat {
  readonly system: BoatSystem;
  /** Runs one script `boat` order. */
  order(order: BoatOrder): void;
}

/** E-34: the level's own water surface height (command `level.water`), or null (no level water). */
export function levelWaterY(engine: Engine): number | null {
  if (!engine.hasCommand('level.water')) return null;
  const y = engine.command('level.water');
  return typeof y === 'number' && Number.isFinite(y) ? y : null;
}

/** Wraps a boat system that already exists (the `?boat=` test corridor's) for missions. */
export function missionBoatFor(
  engine: Engine,
  system: BoatSystem,
  groundAt?: (x: number, z: number) => number,
): MissionBoat {
  return { system, order: (o) => runBoatOrder(engine, system, o, groundAt) };
}

/** Creates and attaches the scene's mission boat. */
export function attachMissionBoat(engine: Engine, options: MissionBoatOptions = {}): MissionBoat {
  const boat = new BoatSystem(engine, { player: options.player ?? null, celsius: 8 });
  boat.attach();
  const handle = missionBoatFor(engine, boat, options.groundAt);
  const scene = options.scene;
  if (!scene) return handle;

  let visual: BoatVisual | null = null;
  let water: Mesh | null = null;
  const lerped: BoatPose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
  boat.onChange((sys) => {
    visual?.dispose();
    visual = null;
    if (water) {
      scene.remove(water);
      water.geometry.dispose();
      (water.material as Material).dispose();
    }
    water = null;
    const prof = sys.profile;
    const sim = sys.sim;
    if (!prof || !sim) return;
    const made = new BoatVisual(prof);
    visual = made;
    scene.add(made.root);
    if (options.kit) {
      const ctx = options.kit;
      void import('./boat-kit')
        .then((m) => m.loadBoatKit(prof, ctx))
        .then((k) => {
          if (k && visual === made) made.useKit(k);
        })
        .catch((error: unknown) => log.warn('boat kit unavailable', error));
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const p of sim.spline.points) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z);
      maxZ = Math.max(maxZ, p.z);
    }
    // E-34: a level with real water (L-0x layouts) has its own surface; the flat plane is only for
    // test scenes, and sat 0.2 to 0.4 m above the river where it did draw.
    if (levelWaterY(engine) !== null) return;
    water = waterPlane(
      maxX - minX + WATER_MARGIN * 2,
      maxZ - minZ + WATER_MARGIN * 2,
      sys.waterY,
      (minX + maxX) / 2,
      (minZ + maxZ) / 2,
    );
    scene.add(water);
  });
  engine.addFrameSystem('mission-boat-view', () => {
    const a = engine.flags.test ? 1 : Math.min(1, Math.max(0, engine.loop.alpha));
    if (visual && boat.sim) {
      visual.update(lerpPose(boat.prevPose, boat.pose, a, lerped), boat.sim.state);
      visual.setLantern(boat.lantern);
    }
  });
  return handle;
}

/** Waterline for a route: as written with `absoluteY`, else just above the highest bed. */
export function routeWaterY(path: PathDef, groundAt?: (x: number, z: number) => number): number {
  if (path.absoluteY) {
    let sum = 0;
    for (const p of path.points) sum += p.y;
    return path.points.length > 0 ? sum / path.points.length : 0;
  }
  if (!groundAt) return 0;
  let bed = -Infinity;
  for (let i = 1; i < path.points.length; i++) {
    const a = path.points[i - 1]!;
    const b = path.points[i]!;
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 5));
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      bed = Math.max(bed, groundAt(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t));
    }
  }
  return Number.isFinite(bed) ? bed + WATER_ABOVE_BED : 0;
}

/**
 * Runs one script order (ADR 0015). Boarding resolves the path through the `mission.path`
 * command, so it works on any stage of the loaded mission; the path's `corridor` (default
 * 20 m) becomes the boat's offset limit. A gear change or a leave while ashore is logged
 * and ignored.
 */
export function runBoatOrder(
  engine: Engine,
  boat: BoatSystem,
  order: BoatOrder,
  groundAt?: (x: number, z: number) => number,
): void {
  // E-20: the lantern is the player's own, lit aboard or ashore.
  if (order.lantern !== undefined) boat.setLantern(order.lantern);
  // E-20: `hard` is the top gear, so a limit of hard is no limit.
  const limit = order.limit === undefined || order.limit === 'hard' ? null : order.limit;
  if (order.route !== undefined) {
    const path = engine.hasCommand('mission.path')
      ? (engine.command('mission.path', order.route) as PathDef | null)
      : null;
    if (!path) {
      log.warn(`boat: no path ${order.route} in the mission`);
      return;
    }
    boat.board({
      route: order.route,
      profile: order.profile ?? DEFAULT_BOAT_PROFILE,
      overrides: { maxOffset: path.corridor ?? DEFAULT_CORRIDOR },
      waterY: levelWaterY(engine) ?? routeWaterY(path, groundAt),
      ...(groundAt ? { shore: groundAt } : {}),
      ...(order.gear ? { gear: order.gear } : {}),
      ...(order.load !== undefined ? { load: order.load } : {}),
      ...(limit ? { limit } : {}),
      ...(order.crew ? { crew: order.crew } : {}),
      ...(order.passengers ? { passengers: order.passengers } : {}),
    });
    return;
  }
  const lanternOnly =
    order.lantern !== undefined &&
    !order.leave &&
    order.gear === undefined &&
    order.load === undefined &&
    order.limit === undefined;
  if (lanternOnly) return;
  if (!boat.aboard) {
    log.warn(`boat: ${order.leave ? 'leave' : `gear ${order.gear ?? ''}`} while ashore`);
    return;
  }
  if (order.leave) {
    boat.leaveAtEnd();
    return;
  }
  const patch: Record<string, unknown> = {};
  if (order.gear) patch.gear = order.gear;
  if (order.load !== undefined) patch.load = order.load;
  if (order.limit !== undefined) patch.limit = limit;
  if (Object.keys(patch).length > 0) boat.set(patch);
}
