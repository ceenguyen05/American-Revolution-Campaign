/**
 * Zones and routes for NPCs (E-11a): pure helpers over mission map data.
 *
 * Zones are tested on the ground plane (x / z): mission data leaves heights at 0 under the
 * spawn height rule, so a circle or box holds whatever stands over it. A polygon's `minY` /
 * `maxY`, when given, also bound the height.
 */
import type { PathDef, ZoneDef } from '../../missions/schema';

const DEG = Math.PI / 180;

/** True when (x, y, z) is inside the zone. */
export function inZoneShape(zone: ZoneDef, x: number, y: number, z: number): boolean {
  switch (zone.shape) {
    case 'circle': {
      const dx = x - zone.center.x;
      const dz = z - zone.center.z;
      return dx * dx + dz * dz <= zone.radius * zone.radius;
    }
    case 'box': {
      const h = (zone.headingDeg ?? 0) * DEG;
      const dx = x - zone.center.x;
      const dz = z - zone.center.z;
      // Into the box's frame: its local -z is its heading.
      const c = Math.cos(h);
      const s = Math.sin(h);
      const lx = dx * c + dz * s;
      const lz = -dx * s + dz * c;
      return Math.abs(lx) <= zone.size.x / 2 && Math.abs(lz) <= zone.size.z / 2;
    }
    case 'polygon': {
      if (zone.minY !== undefined && y < zone.minY) return false;
      if (zone.maxY !== undefined && y > zone.maxY) return false;
      let inside = false;
      const pts = zone.points;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const a = pts[i]!;
        const b = pts[j]!;
        if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x)
          inside = !inside;
      }
      return inside;
    }
  }
}

/** Distance from (x, z) to the zone's edge on the ground; 0 inside. */
export function distanceToZone(zone: ZoneDef, x: number, z: number): number {
  if (inZoneShape(zone, x, 0, z)) return 0;
  switch (zone.shape) {
    case 'circle':
      return Math.hypot(x - zone.center.x, z - zone.center.z) - zone.radius;
    case 'box': {
      const r = Math.hypot(zone.size.x, zone.size.z) / 2;
      return Math.max(0, Math.hypot(x - zone.center.x, z - zone.center.z) - r);
    }
    case 'polygon': {
      let best = Infinity;
      const pts = zone.points;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        best = Math.min(best, segmentDistance(x, z, pts[j]!.x, pts[j]!.z, pts[i]!.x, pts[i]!.z));
      }
      return best;
    }
  }
}

/** The zone's centre on the ground (a polygon's vertex mean). */
export function zoneCenter(zone: ZoneDef): { x: number; z: number } {
  if (zone.shape !== 'polygon') return { x: zone.center.x, z: zone.center.z };
  let x = 0;
  let z = 0;
  for (const p of zone.points) {
    x += p.x;
    z += p.z;
  }
  const n = Math.max(1, zone.points.length);
  return { x: x / n, z: z / n };
}

function segmentDistance(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const vx = bx - ax;
  const vz = bz - az;
  const len2 = vx * vx + vz * vz;
  const t = len2 > 0 ? Math.min(1, Math.max(0, ((px - ax) * vx + (pz - az) * vz) / len2)) : 0;
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}

/** A path as a polyline with arc lengths (a loop includes the closing leg). */
export interface Route {
  id: string;
  xs: number[];
  zs: number[];
  /** Arc length at each point; for a loop one more entry, the closing point (= total). */
  cum: number[];
  total: number;
  loop: boolean;
}

export function makeRoute(path: PathDef): Route {
  const xs = path.points.map((p) => p.x);
  const zs = path.points.map((p) => p.z);
  const loop = path.loop === true && xs.length > 2;
  if (loop) {
    xs.push(xs[0]!);
    zs.push(zs[0]!);
  }
  const cum = [0];
  for (let i = 1; i < xs.length; i++)
    cum.push(cum[i - 1]! + Math.hypot(xs[i]! - xs[i - 1]!, zs[i]! - zs[i - 1]!));
  return { id: path.id, xs, zs, cum, total: cum[cum.length - 1]!, loop };
}

/** Wraps (loop) or clamps an arc length onto the route. */
export function normalizeS(route: Route, s: number): number {
  if (route.total <= 0) return 0;
  if (route.loop) return ((s % route.total) + route.total) % route.total;
  return Math.min(route.total, Math.max(0, s));
}

/** Segment index holding arc length s (0 .. points - 2). */
export function segmentAt(route: Route, s: number): number {
  const cum = route.cum;
  let lo = 0;
  let hi = cum.length - 2;
  if (hi <= 0) return 0;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (cum[mid]! <= s) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export interface RoutePoint {
  x: number;
  z: number;
  /** Heading of travel in the +s direction. */
  heading: number;
}

/** Position and heading at arc length s. */
export function pointAt(
  route: Route,
  s: number,
  out: RoutePoint = { x: 0, z: 0, heading: 0 },
): RoutePoint {
  const n = route.xs.length;
  if (n === 1 || route.total <= 0) {
    out.x = route.xs[0] ?? 0;
    out.z = route.zs[0] ?? 0;
    out.heading = 0;
    return out;
  }
  const ss = normalizeS(route, s);
  const i = segmentAt(route, ss);
  const len = route.cum[i + 1]! - route.cum[i]!;
  const t = len > 0 ? (ss - route.cum[i]!) / len : 0;
  const ax = route.xs[i]!;
  const az = route.zs[i]!;
  const bx = route.xs[i + 1]!;
  const bz = route.zs[i + 1]!;
  out.x = ax + (bx - ax) * t;
  out.z = az + (bz - az) * t;
  out.heading = Math.atan2(bx - ax, -(bz - az));
  return out;
}

/** Arc length of the route point closest to (x, z). */
export function closestS(route: Route, x: number, z: number): number {
  let best = Infinity;
  let bestS = 0;
  for (let i = 0; i < route.xs.length - 1; i++) {
    const ax = route.xs[i]!;
    const az = route.zs[i]!;
    const vx = route.xs[i + 1]! - ax;
    const vz = route.zs[i + 1]! - az;
    const len2 = vx * vx + vz * vz;
    const t = len2 > 0 ? Math.min(1, Math.max(0, ((x - ax) * vx + (z - az) * vz) / len2)) : 0;
    const d = Math.hypot(x - (ax + vx * t), z - (az + vz * t));
    if (d < best) {
      best = d;
      bestS = route.cum[i]! + t * Math.sqrt(len2);
    }
  }
  return normalizeS(route, bestS);
}

/**
 * Arc length of the next route point ahead of s when moving in `dir` (+1 / -1). Moving
 * forward on a loop the closing point is `total` (it wraps to 0). Off the end of an open
 * route it returns the end itself.
 */
export function nextPointS(route: Route, s: number, dir: 1 | -1): number {
  const cum = route.cum;
  const eps = 1e-9;
  if (dir > 0) {
    for (let i = 0; i < cum.length; i++) if (cum[i]! > s + eps) return cum[i]!;
    return route.total;
  }
  for (let i = cum.length - 1; i >= 0; i--) if (cum[i]! < s - eps) return cum[i]!;
  return 0;
}
