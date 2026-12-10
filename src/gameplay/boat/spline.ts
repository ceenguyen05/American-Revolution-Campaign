/**
 * Corridor spline for boats (E-14): a centripetal Catmull-Rom curve through a mission
 * path's points on the water plane (x, z only), flattened into a dense polyline with an
 * arc-length table. The boat moves by arc length `s` along it plus a lateral offset to the
 * right of travel. Centripetal parametrisation never loops or cusps on uneven spacing,
 * which mission paths have (a 100 m leg next to a 50 m one).
 *
 * Headings follow ADR 0003: 0 = north (-z), clockwise; forward (sin h, -cos h), right of
 * travel (cos h, sin h).
 */

export interface XZ {
  x: number;
  z: number;
}

export interface SplineSample {
  x: number;
  z: number;
  /** Unit tangent (direction of travel). */
  tx: number;
  tz: number;
  /** Heading of travel, radians. */
  heading: number;
}

export interface SplineProjection {
  /** Arc length of the closest point, m. */
  s: number;
  /** Signed distance from the centre line, + to the right of travel, m. */
  offset: number;
}

/** Polyline vertices per curve segment; about 1 m apart on a 25 m leg is plenty. */
const SEGMENT_SAMPLES = 24;

export function newSample(): SplineSample {
  return { x: 0, z: 0, tx: 0, tz: -1, heading: 0 };
}

export class CorridorSpline {
  /** Total arc length, m. */
  readonly length: number;
  readonly points: readonly XZ[];
  private readonly xs: Float64Array;
  private readonly zs: Float64Array;
  /** Cumulative arc length at each polyline vertex. */
  private readonly cum: Float64Array;
  /** Unit tangents at each vertex (central differences). */
  private readonly txs: Float64Array;
  private readonly tzs: Float64Array;

  constructor(points: readonly XZ[]) {
    const pts = dedupe(points);
    if (pts.length < 2) throw new RangeError('a boat corridor needs at least two distinct points');
    this.points = pts;
    const poly = flatten(pts);
    const n = poly.length;
    this.xs = new Float64Array(n);
    this.zs = new Float64Array(n);
    this.cum = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      this.xs[i] = poly[i]!.x;
      this.zs[i] = poly[i]!.z;
      if (i > 0) {
        this.cum[i] =
          this.cum[i - 1]! +
          Math.hypot(this.xs[i]! - this.xs[i - 1]!, this.zs[i]! - this.zs[i - 1]!);
      }
    }
    this.length = this.cum[n - 1]!;
    this.txs = new Float64Array(n);
    this.tzs = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1);
      const b = Math.min(n - 1, i + 1);
      let dx = this.xs[b]! - this.xs[a]!;
      let dz = this.zs[b]! - this.zs[a]!;
      const len = Math.hypot(dx, dz) || 1;
      dx /= len;
      dz /= len;
      this.txs[i] = dx;
      this.tzs[i] = dz;
    }
  }

  /** Point and tangent at arc length `s` (clamped to the curve). */
  sample(s: number, out: SplineSample = newSample()): SplineSample {
    const i = this.segmentAt(s);
    const s0 = this.cum[i]!;
    const seg = this.cum[i + 1]! - s0;
    const t = seg > 0 ? Math.min(1, Math.max(0, (s - s0) / seg)) : 0;
    out.x = this.xs[i]! + (this.xs[i + 1]! - this.xs[i]!) * t;
    out.z = this.zs[i]! + (this.zs[i + 1]! - this.zs[i]!) * t;
    let tx = this.txs[i]! + (this.txs[i + 1]! - this.txs[i]!) * t;
    let tz = this.tzs[i]! + (this.tzs[i + 1]! - this.tzs[i]!) * t;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    out.tx = tx;
    out.tz = tz;
    out.heading = headingOf(tx, tz);
    return out;
  }

  /** Map position at arc length `s` and lateral `offset` (+ right of travel). */
  at(s: number, offset: number, out: SplineSample = newSample()): SplineSample {
    this.sample(s, out);
    out.x += -out.tz * offset;
    out.z += out.tx * offset;
    return out;
  }

  /** Closest point on the curve to (x, z). */
  project(x: number, z: number): SplineProjection {
    let best = Infinity;
    let bestS = 0;
    let bestOff = 0;
    const n = this.xs.length;
    for (let i = 0; i < n - 1; i++) {
      const ax = this.xs[i]!;
      const az = this.zs[i]!;
      const dx = this.xs[i + 1]! - ax;
      const dz = this.zs[i + 1]! - az;
      const len2 = dx * dx + dz * dz;
      const t = len2 > 0 ? Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / len2)) : 0;
      const px = ax + dx * t;
      const pz = az + dz * t;
      const d2 = (x - px) ** 2 + (z - pz) ** 2;
      if (d2 < best) {
        best = d2;
        bestS = this.cum[i]! + Math.sqrt(len2) * t;
        // Right of travel is (-dz, dx) for direction (dx, dz).
        const l = Math.sqrt(len2) || 1;
        bestOff = ((x - px) * -dz + (z - pz) * dx) / l;
      }
    }
    return { s: bestS, offset: bestOff };
  }

  /** Index of the polyline segment holding arc length `s`. */
  private segmentAt(s: number): number {
    const c = this.cum;
    const last = c.length - 2;
    if (s <= 0) return 0;
    if (s >= this.length) return last;
    let lo = 0;
    let hi = last;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (c[mid]! <= s) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }
}

/** ADR 0003 heading of a direction (x east, z south): 0 = north, clockwise. */
export function headingOf(dx: number, dz: number): number {
  const h = Math.atan2(dx, -dz);
  return h < 0 ? h + Math.PI * 2 : h;
}

function dedupe(points: readonly XZ[]): XZ[] {
  const out: XZ[] = [];
  for (const p of points) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) throw new RangeError('non-finite point');
    const prev = out[out.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.z - prev.z) > 1e-3) out.push({ x: p.x, z: p.z });
  }
  return out;
}

/** Centripetal Catmull-Rom through `pts`, with reflected phantom end points. */
function flatten(pts: readonly XZ[]): XZ[] {
  const n = pts.length;
  const ext: XZ[] = [
    { x: 2 * pts[0]!.x - pts[1]!.x, z: 2 * pts[0]!.z - pts[1]!.z },
    ...pts,
    { x: 2 * pts[n - 1]!.x - pts[n - 2]!.x, z: 2 * pts[n - 1]!.z - pts[n - 2]!.z },
  ];
  const out: XZ[] = [{ ...pts[0]! }];
  for (let i = 1; i < ext.length - 2; i++) {
    const p0 = ext[i - 1]!;
    const p1 = ext[i]!;
    const p2 = ext[i + 1]!;
    const p3 = ext[i + 2]!;
    const t0 = 0;
    const t1 = t0 + knot(p0, p1);
    const t2 = t1 + knot(p1, p2);
    const t3 = t2 + knot(p2, p3);
    for (let k = 1; k <= SEGMENT_SAMPLES; k++) {
      const t = t1 + ((t2 - t1) * k) / SEGMENT_SAMPLES;
      out.push(barry(p0, p1, p2, p3, t0, t1, t2, t3, t));
    }
  }
  return out;
}

/** Centripetal knot spacing: sqrt of the chord length. */
function knot(a: XZ, b: XZ): number {
  return Math.max(1e-4, Math.sqrt(Math.hypot(b.x - a.x, b.z - a.z)));
}

/** Barry-Goldman pyramid for one Catmull-Rom point. */
function barry(
  p0: XZ,
  p1: XZ,
  p2: XZ,
  p3: XZ,
  t0: number,
  t1: number,
  t2: number,
  t3: number,
  t: number,
): XZ {
  const lerp = (a: XZ, b: XZ, ta: number, tb: number): XZ => {
    const w = (t - ta) / (tb - ta);
    return { x: a.x + (b.x - a.x) * w, z: a.z + (b.z - a.z) * w };
  };
  const a1 = lerp(p0, p1, t0, t1);
  const a2 = lerp(p1, p2, t1, t2);
  const a3 = lerp(p2, p3, t2, t3);
  const b1 = lerp(a1, a2, t0, t2);
  const b2 = lerp(a2, a3, t1, t3);
  return lerp(b1, b2, t1, t2);
}
