/**
 * Ground for the horse (E-10): heights from the heightmap, raised by a short Rapier ray onto
 * static colliders (buildings, banks, course blocks), obstacles from two horizontal rays at knee
 * and chest height against static colliders, and bad ground from zones laid on top (mud,
 * clay, plough; `withBadGround`, applied by the horse system). Mission zones with `footing`
 * become bad ground through `footingPatches` (ADR 0018). Scenes build the ground; the horse
 * sim only sees `HorseGround`.
 */
import type { ZoneDef } from '../../missions/schema';
import { Group, interactionGroups } from '../../physics/groups';
import type { Rapier } from '../../physics/rapier';
import type { PhysicsWorld } from '../../physics/world';
import type { HorseGround } from './horse-sim';

/**
 * A patch of bad ground: full `badness` inside, fading to 0 over the last `edge` metres
 * before the rim. A circle by default; with `points` an outline (box and polygon zones),
 * and then `x`, `z`, `radius` are its bounding circle (a cheap reject).
 */
export interface BadGround {
  id: string;
  x: number;
  z: number;
  radius: number;
  /** 0 firm .. 1 deep mud or clay. */
  badness: number;
  /** Fade width at the rim, m (default 2). */
  edge?: number;
  /** Outline on the ground, any winding; omitted = the circle. */
  points?: ReadonlyArray<{ x: number; z: number }>;
}

/** Knee and chest heights for the obstacle rays, m above the ground (autostep is below the knee). */
export const KNEE_RAY = 0.6;
export const CHEST_RAY = 1.1;
const PROBE_HEIGHTS = [KNEE_RAY, CHEST_RAY] as const;
/** Height rays start this far above the horse (or the terrain), m. */
const RAY_UP = 1.5;

/** Badness at (x, z) from a zone list (the worst zone wins). */
export function zoneBadness(zones: readonly BadGround[], x: number, z: number): number {
  let worst = 0;
  for (const g of zones) {
    const d = Math.hypot(x - g.x, z - g.z);
    if (d >= g.radius) continue;
    const inside = g.points ? depthInside(g.points, x, z) : g.radius - d;
    if (inside <= 0) continue;
    const edge = Math.max(1e-3, g.edge ?? 2);
    const k = Math.min(1, inside / edge);
    worst = Math.max(worst, g.badness * k);
  }
  return worst;
}

/** Distance from (x, z) to the outline when inside it, else 0. No allocation. */
function depthInside(pts: ReadonlyArray<{ x: number; z: number }>, x: number, z: number): number {
  let inside = false;
  let best = Infinity;
  const n = pts.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const a = pts[i] as { x: number; z: number };
    const b = pts[j] as { x: number; z: number };
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
    const ex = b.x - a.x;
    const ez = b.z - a.z;
    const len2 = ex * ex + ez * ez;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((x - a.x) * ex + (z - a.z) * ez) / len2)) : 0;
    best = Math.min(best, Math.hypot(x - (a.x + ex * t), z - (a.z + ez * t)));
  }
  return inside ? best : 0;
}

/** Rim fade of a mission footing patch, m. */
export const FOOTING_EDGE = 2;

/**
 * Bad-ground patches from mission zones with `footing` (ADR 0018). Circles stay circles;
 * a box becomes its four corners turned by `headingDeg` (0 = north, clockwise); a polygon
 * keeps its points. Zones without footing, or with footing 0, are skipped.
 */
export function footingPatches(zones: readonly ZoneDef[]): BadGround[] {
  const out: BadGround[] = [];
  for (const zone of zones) {
    const badness = zone.footing;
    if (badness === undefined || !(badness > 0)) continue;
    const b = Math.min(1, badness);
    if (zone.shape === 'circle') {
      out.push({
        id: zone.id,
        x: zone.center.x,
        z: zone.center.z,
        radius: zone.radius,
        badness: b,
        edge: FOOTING_EDGE,
      });
      continue;
    }
    let points: Array<{ x: number; z: number }>;
    if (zone.shape === 'box') {
      const h = ((zone.headingDeg ?? 0) * Math.PI) / 180;
      const c = Math.cos(h);
      const s = Math.sin(h);
      const hx = zone.size.x / 2;
      const hz = zone.size.z / 2;
      points = [
        [-hx, -hz],
        [hx, -hz],
        [hx, hz],
        [-hx, hz],
      ].map(([lx, lz]) => ({
        x: zone.center.x + (lx as number) * c - (lz as number) * s,
        z: zone.center.z + (lx as number) * s + (lz as number) * c,
      }));
    } else points = zone.points.map((p) => ({ x: p.x, z: p.z }));
    if (points.length < 3) continue;
    let cx = 0;
    let cz = 0;
    for (const p of points) {
      cx += p.x;
      cz += p.z;
    }
    cx /= points.length;
    cz /= points.length;
    let radius = 0;
    for (const p of points) radius = Math.max(radius, Math.hypot(p.x - cx, p.z - cz));
    out.push({
      id: zone.id,
      x: cx,
      z: cz,
      radius: radius + 1e-3,
      badness: b,
      edge: FOOTING_EDGE,
      points,
    });
  }
  return out;
}

/** Ground from a height function only (headless hosts, unit tests). */
export function heightOnlyGround(groundAt: (x: number, z: number) => number): HorseGround {
  return { height: (x, z) => groundAt(x, z) };
}

/** `ground` with bad-ground zones laid on top (the worse of the two wins). */
export function withBadGround(ground: HorseGround, zones: () => readonly BadGround[]): HorseGround {
  const out: HorseGround = {
    height: (x, z, y) => ground.height(x, z, y),
    badness: (x, z) => Math.max(ground.badness?.(x, z) ?? 0, zoneBadness(zones(), x, z)),
  };
  const obstacle = ground.obstacle;
  if (obstacle) out.obstacle = (x, y, z, dx, dz, d) => obstacle.call(ground, x, y, z, dx, dz, d);
  return out;
}

/** Rapier-backed ground with the heightmap as fallback. */
export function physicsGround(
  rapier: Rapier,
  physics: PhysicsWorld,
  groundAt: (x: number, z: number) => number,
): HorseGround {
  const down = new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
  const ahead = new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 });
  // The terrain comes from the heightmap (a heightfield ray costs about four times a ray
  // that only meets static colliders); rays look for buildings, banks and course blocks.
  const floor = interactionGroups(Group.HORSE, Group.STATIC);
  // A ridden horse is the player: it meets the player-only blocks too (E-29).
  const walls = interactionGroups(Group.HORSE, Group.STATIC | Group.PLAYER_BLOCK);
  const flags = rapier.QueryFilterFlags.EXCLUDE_SENSORS;
  const cast = (ray: InstanceType<Rapier['Ray']>, len: number, groups: number): number | null => {
    const hit = physics.world.castRay(ray, len, true, flags, groups);
    return hit ? hit.timeOfImpact : null;
  };
  return {
    height(x, z, yHint) {
      const terrain = groundAt(x, z);
      const top = Math.max(yHint, terrain) + RAY_UP;
      // Mutate the ray in place: no allocation per query.
      down.origin.x = x;
      down.origin.y = top;
      down.origin.z = z;
      const toi = cast(down, top - terrain + 0.05, floor);
      return toi !== null ? Math.max(terrain, top - toi) : terrain;
    },
    obstacle(x, groundY, z, dx, dz, maxDist) {
      ahead.dir.x = dx;
      ahead.dir.y = 0;
      ahead.dir.z = dz;
      let best: number | null = null;
      for (const h of PROBE_HEIGHTS) {
        ahead.origin.x = x;
        ahead.origin.y = groundY + h;
        ahead.origin.z = z;
        const toi = cast(ahead, maxDist, walls);
        if (toi !== null && (best === null || toi < best)) best = toi;
      }
      return best;
    },
  };
}
