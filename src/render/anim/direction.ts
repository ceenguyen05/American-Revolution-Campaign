/**
 * Directional clip choice (pure, unit-tested): which `loco_dir` loop (backpedal, strafe
 * left, strafe right) or the forward ladder plays, from the travel direction relative to
 * the facing the character wants (`rootVelocity` gives each loop's direction).
 *
 * Each available direction owns the sector around it, up to halfway to its neighbours.
 * Inside a sector one direction plays alone and the body turns by the leftover angle
 * (the "warp"), so the feet travel exactly where the clip steps. Across a boundary the
 * two neighbours cross-fade over `bandDeg` either side, and the warp is the weighted mix
 * of both leftovers, so the body never jumps (at the exact boundary it faces the view and
 * the two clips mix into a diagonal step). Weights follow their targets over
 * `smoothSeconds`, so a tapped strafe key does not pop.
 *
 * Angles are ADR 0003 headings in radians (clockwise: +pi/2 right, -pi/2 left).
 */
import { wrapAngle } from './turn';

export interface DirTuning {
  /** Cross-fade half-width either side of a sector boundary, degrees. */
  bandDeg: number;
  /** Seconds for a weight to follow its target (exponential, ~63 %). */
  smoothSeconds: number;
  /** Largest body turn off the view while moving, degrees. */
  maxWarpDeg: number;
  /** Below this ground speed the choice eases back to forward, m/s. */
  minSpeed: number;
}

export const DEFAULT_DIR_TUNING: Readonly<DirTuning> = {
  bandDeg: 20,
  smoothSeconds: 0.12,
  maxWarpDeg: 60,
  minSpeed: 0.05,
};

const DEG = Math.PI / 180;
const smooth = (t: number): number => t * t * (3 - 2 * t);

/**
 * Target weights for travel direction `rel` over the sorted direction `angles` (one of
 * them 0). Writes `out` (one weight per angle, summing to 1).
 */
export function sectorWeights(
  angles: readonly number[],
  rel: number,
  bandRad: number,
  out: number[],
): void {
  const n = angles.length;
  for (let i = 0; i < n; i++) out[i] = 0;
  if (n === 0) return;
  if (n === 1) {
    out[0] = 1;
    return;
  }
  const r = wrapAngle(rel);
  // The neighbour pair (i, j) with angles[i] <= r < angles[j] going clockwise.
  let i = n - 1;
  for (let k = 0; k < n; k++) if (angles[k]! <= r) i = k;
  if (r < angles[0]!) i = n - 1;
  const j = (i + 1) % n;
  const a = angles[i]!;
  const span = wrapAngle(angles[j]! - a) || Math.PI * 2;
  const pos = ((r - a + Math.PI * 4) % (Math.PI * 2)) / span; // 0 at a, 1 at b
  const half = Math.min(bandRad, span / 2) / span;
  const t = half > 0 ? smooth(Math.min(1, Math.max(0, (pos - (0.5 - half)) / (2 * half)))) : 0;
  out[i] = 1 - t;
  out[j] = (out[j] ?? 0) + t;
}

export class DirBlend {
  readonly tuning: DirTuning;
  /** Sorted direction angles; index `fwd` is 0. */
  readonly angles: readonly number[];
  readonly fwd: number;
  /** Smoothed weight per angle (sums to 1). */
  readonly weights: number[];
  /** Body turn off the view the weights call for, radians. */
  warp = 0;
  /** Last travel direction relative to the view, radians (NaN when still). */
  rel = Number.NaN;
  private readonly target: number[];

  constructor(angles: readonly number[], tuning: Partial<DirTuning> = {}) {
    this.tuning = { ...DEFAULT_DIR_TUNING, ...tuning };
    const set = [0, ...angles.map(wrapAngle)].sort((x, y) => x - y);
    const uniq: number[] = [];
    for (const v of set) if (!uniq.some((u) => Math.abs(wrapAngle(u - v)) < 1e-3)) uniq.push(v);
    this.angles = uniq;
    this.fwd = uniq.findIndex((v) => Math.abs(v) < 1e-3);
    this.weights = uniq.map((_, k) => (k === this.fwd ? 1 : 0));
    this.target = uniq.map(() => 0);
  }

  /** Index of the direction nearest `angle`, or -1. */
  indexOf(angle: number): number {
    return this.angles.findIndex((v) => Math.abs(wrapAngle(v - angle)) < 1e-3);
  }

  /** Back to forward at once (spawn, teleport). */
  snap(): void {
    for (let k = 0; k < this.weights.length; k++) this.weights[k] = k === this.fwd ? 1 : 0;
    this.warp = 0;
    this.rel = Number.NaN;
  }

  /**
   * `viewHeading` is the facing the character wants; (vx, vz) its velocity (map axes).
   * Pass `hold` while the feet turn in place: the choice eases back to forward.
   */
  update(dt: number, viewHeading: number, vx: number, vz: number, hold = false): void {
    const t = this.tuning;
    const speed = Math.hypot(vx, vz);
    const tgt = this.target;
    if (hold || speed < t.minSpeed) {
      this.rel = Number.NaN;
      for (let k = 0; k < tgt.length; k++) tgt[k] = k === this.fwd ? 1 : 0;
    } else {
      this.rel = wrapAngle(Math.atan2(vx, -vz) - viewHeading);
      sectorWeights(this.angles, this.rel, t.bandDeg * DEG, tgt);
    }
    const k = t.smoothSeconds > 0 ? 1 - Math.exp(-dt / t.smoothSeconds) : 1;
    let sum = 0;
    for (let i = 0; i < tgt.length; i++) {
      this.weights[i] = this.weights[i]! + (tgt[i]! - this.weights[i]!) * k;
      sum += this.weights[i]!;
    }
    if (sum > 0) for (let i = 0; i < tgt.length; i++) this.weights[i] = this.weights[i]! / sum;
    // Warp: the weighted leftover between the travel and each direction.
    let w = 0;
    if (!Number.isNaN(this.rel))
      for (let i = 0; i < tgt.length; i++)
        w += this.weights[i]! * wrapAngle(this.rel - this.angles[i]!);
    const lim = t.maxWarpDeg * DEG;
    this.warp = Math.max(-lim, Math.min(lim, w));
  }

  /** Name-keyed weights for debug (`fwd`, `right`, `bwd`, `left` or degrees). */
  view(): Record<string, number> {
    const out: Record<string, number> = {};
    this.angles.forEach((a, k) => {
      const d = Math.round(a / DEG);
      const name =
        d === 0
          ? 'fwd'
          : d === 90
            ? 'right'
            : d === -90
              ? 'left'
              : Math.abs(d) === 180
                ? 'bwd'
                : `${d}`;
      out[name] = Math.round(this.weights[k]! * 1000) / 1000;
    });
    return out;
  }
}
