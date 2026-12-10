/**
 * Route ends meet the shore (E-34). A mission writes a route as points on the water, a few
 * metres from each bank; but the boat's pose is its midships, so an 18 m Durham boat whose
 * route ends 5 m off the bank has its bow 4 m up the field, and one that starts 3 m off has its
 * stern in the bank. `fitRouteToShore` slides each end along the route's own tangent until the
 * bow touches the beach at the end and the stern touches it at the start. Pure: the ground comes
 * in as a function, no three.js.
 */
import type { BoatProfile } from './boat-profiles';
import type { XZ } from './spline';

/** The hull floats where the ground lies this far below the surface, m (a little under the draft). */
export const BEACH_DRAFT = 0.25;
/** How far the bow or stern tip rests up on the beach, m. */
export const BEACH_TOUCH = 0.4;
/** Search step and the farthest the shore is looked for, m. */
const STEP = 0.5;
const MAX_REACH = 40;
/** Slides smaller than this are left alone, m; trims keep a segment at least this long. */
const MIN_SLIDE = 0.25;
const MIN_SEGMENT = 1;

export type GroundFn = (x: number, z: number) => number;

/**
 * Signed distance along (dx, dz) from (x, z) to the water's edge: positive when the point floats
 * and the shore lies ahead, negative when the point is on the beach or the land and open water
 * lies behind it, null when neither is found within `max`.
 */
export function waterReach(
  x: number,
  z: number,
  dx: number,
  dz: number,
  ground: GroundFn,
  waterY: number,
  max = MAX_REACH,
): number | null {
  const afloat = (d: number): boolean => ground(x + dx * d, z + dz * d) < waterY - BEACH_DRAFT;
  if (afloat(0)) {
    for (let d = STEP; d <= max; d += STEP) if (!afloat(d)) return d - STEP / 2;
    return null;
  }
  for (let d = STEP; d <= max; d += STEP) if (afloat(-d)) return -(d - STEP / 2);
  return null;
}

/** Slides the last point along its own tangent by `delta` m (negative trims back along the route). */
function slideEnd(points: XZ[], delta: number): void {
  const n = points.length;
  const last = points[n - 1]!;
  const prev = points[n - 2]!;
  const len = Math.hypot(last.x - prev.x, last.z - prev.z);
  if (!(len > 1e-6)) return;
  const tx = (last.x - prev.x) / len;
  const tz = (last.z - prev.z) / len;
  if (delta >= 0) {
    points[n - 1] = { x: last.x + tx * delta, z: last.z + tz * delta };
    return;
  }
  let back = -delta;
  while (points.length > 2) {
    const a = points[points.length - 1]!;
    const b = points[points.length - 2]!;
    const seg = Math.hypot(a.x - b.x, a.z - b.z);
    if (seg - back >= MIN_SEGMENT) break;
    back -= seg;
    points.pop();
  }
  const a = points[points.length - 1]!;
  const b = points[points.length - 2]!;
  const seg = Math.hypot(a.x - b.x, a.z - b.z);
  const keep = Math.max(MIN_SEGMENT, seg - back);
  const k = seg > 1e-6 ? keep / seg : 0;
  points[points.length - 1] = { x: b.x + (a.x - b.x) * k, z: b.z + (a.z - b.z) * k };
}

/**
 * Slides the end of `points` so the hull tip (`half` m ahead of the last point) rests on the
 * beach. With `allowTrim` false a tip already up the bank is left where it is.
 */
function fitEnd(
  points: XZ[],
  half: number,
  ground: GroundFn,
  waterY: number,
  allowTrim: boolean,
): number {
  const n = points.length;
  if (n < 2) return 0;
  const last = points[n - 1]!;
  const prev = points[n - 2]!;
  const len = Math.hypot(last.x - prev.x, last.z - prev.z);
  if (!(len > 1e-6)) return 0;
  const reach = waterReach(
    last.x,
    last.z,
    (last.x - prev.x) / len,
    (last.z - prev.z) / len,
    ground,
    waterY,
  );
  if (reach === null) return 0;
  const delta = reach - (half - BEACH_TOUCH);
  if (Math.abs(delta) < MIN_SLIDE || (delta < 0 && !allowTrim)) return 0;
  slideEnd(points, delta);
  return delta;
}

export interface ShoreFit {
  points: XZ[];
  /** How far the start and the end slid along their tangents, m (+ outward, - trimmed). */
  startSlide: number;
  endSlide: number;
}

/**
 * The route with the stern resting on the beach at the start and the bow at the end. The start
 * slides either way (nothing in the data hangs on where a boat begins). The end only grows: a
 * bow already up the bank stays, because arrival zones in the missions are written around the
 * route's end point and the player's seat is the hull's midships. An end whose shore is not
 * found within 40 m is left as written. `trimEnd` lets the end slide back too (the NPC boats,
 * which no zone waits for).
 */
export function fitRouteToShore(
  route: readonly XZ[],
  profile: Pick<BoatProfile, 'length'>,
  ground: GroundFn,
  waterY: number,
  trimEnd = false,
): ShoreFit {
  const half = profile.length / 2;
  const fwd = route.map((p) => ({ x: p.x, z: p.z }));
  const endSlide = fitEnd(fwd, half, ground, waterY, trimEnd);
  const rev = fwd.slice().reverse();
  const startSlide = fitEnd(rev, half, ground, waterY, true);
  return { points: rev.reverse(), startSlide, endSlide };
}

/** How far past the route's end the player steps ashore: just beyond the bow of a beached hull, m. */
export function shoreStep(profile: Pick<BoatProfile, 'length' | 'beachEnds'>): number {
  return profile.beachEnds ? profile.length / 2 + 1.2 : 1.5;
}
