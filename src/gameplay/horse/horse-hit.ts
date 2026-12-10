/**
 * Horse hit zones (E-10b), pure: capsules in horse space and a ray test against them. The
 * shapes follow the placeholder figure (horse-view.ts) and a horse of about 15 hands:
 * - body: chest, barrel and quarters as one capsule along the spine;
 * - neck: from the withers up and forward to the poll;
 * - head: from the poll down to the muzzle;
 * - legs: four thin uprights under the shoulders and hips.
 * A dead horse lies on its near side: one low capsule (cover, no zone) takes its place.
 *
 * Horse space: f forward along the heading, y up from the horse's ground (pose.y), r to the
 * right. Heading convention (ADR 0003): forward (sin yaw, -cos yaw), right (cos yaw, sin yaw).
 * Pitch and roll are left out: a few degrees move a zone by a few centimetres.
 */
import type { HorseZone } from './horse-hit-tuning';
import type { HorsePose } from './horse-sim';

export interface HorseShape {
  /** Zone; null for the carcass (it stops balls and nothing more). */
  zone: HorseZone | null;
  /** End points [f, y, r], m. */
  a: readonly [number, number, number];
  b: readonly [number, number, number];
  radius: number;
}

/** Live horse: the part index a ball reports is the index here. */
export const HORSE_SHAPES: readonly HorseShape[] = [
  { zone: 'head', a: [1.22, 2.1, 0], b: [1.62, 1.84, 0], radius: 0.13 },
  { zone: 'neck', a: [0.85, 1.36, 0], b: [1.24, 2.0, 0], radius: 0.17 },
  { zone: 'body', a: [-0.72, 1.18, 0], b: [0.75, 1.18, 0], radius: 0.31 },
  { zone: 'legs', a: [0.75, 0.05, -0.2], b: [0.75, 0.86, -0.2], radius: 0.07 },
  { zone: 'legs', a: [0.75, 0.05, 0.2], b: [0.75, 0.86, 0.2], radius: 0.07 },
  { zone: 'legs', a: [-0.72, 0.05, -0.2], b: [-0.72, 0.86, -0.2], radius: 0.07 },
  { zone: 'legs', a: [-0.72, 0.05, 0.2], b: [-0.72, 0.86, 0.2], radius: 0.07 },
];

/** Dead horse (part index CARCASS_PART). */
export const CARCASS_SHAPE: HorseShape = {
  zone: null,
  a: [-0.9, 0.32, -0.55],
  b: [0.9, 0.32, -0.55],
  radius: 0.32,
};
export const CARCASS_PART = 99;

/** Bounding sphere of the live shapes in horse space: centre (f, y) and radius. */
const BOUND_F = 0.45;
const BOUND_Y = 1.1;
const BOUND_R = 1.75;

export function zoneOfPart(part: number): HorseZone | null {
  return part === CARCASS_PART ? null : (HORSE_SHAPES[part]?.zone ?? null);
}

const lo = { x: 0, y: 0, z: 0 };
const ld = { x: 0, y: 0, z: 0 };

/**
 * Where a ray from `o` along unit `d` first enters the horse at `pose`, within `max`:
 * distance and part index, or null. `dead` tests the carcass instead of the zones.
 */
export function castHorse(
  pose: HorsePose,
  dead: boolean,
  o: { x: number; y: number; z: number },
  d: { x: number; y: number; z: number },
  max: number,
): { distance: number; part: number } | null {
  // Into horse space: x = f, y = up, z = r.
  const fx = Math.sin(pose.yaw);
  const fz = -Math.cos(pose.yaw);
  const px = o.x - pose.x;
  const pz = o.z - pose.z;
  lo.x = px * fx + pz * fz;
  lo.y = o.y - pose.y;
  lo.z = px * -fz + pz * fx;
  ld.x = d.x * fx + d.z * fz;
  ld.y = d.y;
  ld.z = d.x * -fz + d.z * fx;
  // Bounding sphere reject (most balls pass far away).
  const cx = lo.x - BOUND_F;
  const cy = lo.y - BOUND_Y;
  const cz = lo.z;
  const b = cx * ld.x + cy * ld.y + cz * ld.z;
  const c = cx * cx + cy * cy + cz * cz - BOUND_R * BOUND_R;
  if (c > 0 && (b > 0 || b * b - c < 0)) return null;
  if (c > 0 && -b - Math.sqrt(b * b - c) > max) return null;
  if (dead) {
    const t = capsuleRay(lo, ld, CARCASS_SHAPE);
    return t !== null && t <= max ? { distance: t, part: CARCASS_PART } : null;
  }
  let best = max;
  let part = -1;
  for (let i = 0; i < HORSE_SHAPES.length; i++) {
    const t = capsuleRay(lo, ld, HORSE_SHAPES[i]!);
    if (t !== null && t <= best) {
      best = t;
      part = i;
    }
  }
  return part < 0 ? null : { distance: best, part };
}

/**
 * Entry distance of a ray (origin `ro`, unit direction `rd`, in horse space with x = f,
 * y = up, z = r) into a capsule, or null when it misses or starts inside.
 */
export function capsuleRay(
  ro: { x: number; y: number; z: number },
  rd: { x: number; y: number; z: number },
  s: HorseShape,
): number | null {
  const [ax, ay, az] = s.a;
  const bax = s.b[0] - ax;
  const bay = s.b[1] - ay;
  const baz = s.b[2] - az;
  const oax = ro.x - ax;
  const oay = ro.y - ay;
  const oaz = ro.z - az;
  const r = s.radius;
  const baba = bax * bax + bay * bay + baz * baz;
  const bard = bax * rd.x + bay * rd.y + baz * rd.z;
  const baoa = bax * oax + bay * oay + baz * oaz;
  const rdoa = rd.x * oax + rd.y * oay + rd.z * oaz;
  const oaoa = oax * oax + oay * oay + oaz * oaz;
  const a = baba - bard * bard;
  let b = baba * rdoa - baoa * bard;
  let c = baba * oaoa - baoa * baoa - r * r * baba;
  let h = b * b - a * c;
  if (h >= 0 && a > 1e-12) {
    const t = (-b - Math.sqrt(h)) / a;
    const y = baoa + t * bard;
    // The cylinder between the caps.
    if (y > 0 && y < baba) return t >= 0 ? t : null;
  }
  // The caps: the outer half of the sphere at each end; the nearer entry wins.
  let best: number | null = null;
  for (let end = 0; end < 2; end++) {
    const ex = end ? ro.x - s.b[0] : oax;
    const ey = end ? ro.y - s.b[1] : oay;
    const ez = end ? ro.z - s.b[2] : oaz;
    b = rd.x * ex + rd.y * ey + rd.z * ez;
    c = ex * ex + ey * ey + ez * ez - r * r;
    h = b * b - c;
    if (h < 0) continue;
    const t = -b - Math.sqrt(h);
    if (t < 0 || (best !== null && t >= best)) continue;
    const y = baoa + t * bard;
    if ((end === 0 && y <= 0) || (end === 1 && y >= baba)) best = t;
  }
  return best;
}
