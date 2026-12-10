/**
 * Musket ball flight and the aim cone (E-07), pure math shared by the player musket and
 * NPC fire (E-11). A smoothbore ball loses speed fast while supersonic and slower below
 * the speed of sound (weapons-and-tactics.md 1.2, row 21): dv/ds = -k(v) v, so in time the
 * drag acceleration is -k(v) |v| v. Gravity is real (9.81 m/s²).
 *
 * The aim cone is an isotropic Gaussian angular error, 1 sigma in milliradians (row 22).
 * Hits are decided by flying an actual ball, never by rolling a hit chance (6.2 note 4),
 * so a miss can still strike the man behind the target.
 */
import type { Rng } from '../../core/rng';
import { MUSKET_TUNING, type MusketTuning } from './musket-tuning';

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface BallState {
  pos: Vec3Like;
  vel: Vec3Like;
  /** Seconds in flight. */
  age: number;
  /** Path length flown, m. */
  travelled: number;
}

export type BallisticsTuning = Pick<
  MusketTuning,
  | 'dragSupersonic'
  | 'dragSubsonic'
  | 'dragBlendLow'
  | 'dragBlendHigh'
  | 'gravity'
  | 'damageFullRange'
  | 'damageAt100'
>;

/** Largest integration step, s (400 m/s -> under 2 m per substep). */
export const BALL_SUBSTEP = 1 / 240;

/** Speed-loss coefficient per metre at speed v (smooth blend around Mach 1). */
export function dragPerMetre(v: number, t: BallisticsTuning = MUSKET_TUNING): number {
  const span = Math.max(1e-6, t.dragBlendHigh - t.dragBlendLow);
  const x = Math.min(1, Math.max(0, (v - t.dragBlendLow) / span));
  const s = x * x * (3 - 2 * x);
  return t.dragSubsonic + (t.dragSupersonic - t.dragSubsonic) * s;
}

/**
 * Advances a ball by `dt` (internally in substeps of at most BALL_SUBSTEP). Writes the
 * new state in place and returns it.
 */
export function stepBall(b: BallState, dt: number, t: BallisticsTuning = MUSKET_TUNING): BallState {
  let left = dt;
  while (left > 1e-9) {
    const h = Math.min(BALL_SUBSTEP, left);
    left -= h;
    const v = b.vel;
    const speed = Math.hypot(v.x, v.y, v.z);
    const k = dragPerMetre(speed, t) * speed;
    // Semi-implicit: drag as an exact exponential over the substep (stable at any k).
    const f = Math.exp(-k * h);
    v.x *= f;
    v.y = v.y * f - t.gravity * h;
    v.z *= f;
    const dx = v.x * h;
    const dy = v.y * h;
    const dz = v.z * h;
    b.pos.x += dx;
    b.pos.y += dy;
    b.pos.z += dz;
    b.travelled += Math.hypot(dx, dy, dz);
    b.age += h;
  }
  return b;
}

/** Ball speed, m/s. */
export function ballSpeed(b: BallState): number {
  return Math.hypot(b.vel.x, b.vel.y, b.vel.z);
}

/**
 * Flies a level shot to horizontal distance `range` and reports time, speed and drop
 * (tests, the debug panel and the zeroing note in the report).
 */
export function levelShot(
  range: number,
  muzzleSpeed = MUSKET_TUNING.muzzleSpeed,
  t: BallisticsTuning = MUSKET_TUNING,
): { seconds: number; speed: number; drop: number } {
  const b: BallState = {
    pos: { x: 0, y: 0, z: 0 },
    vel: { x: muzzleSpeed, y: 0, z: 0 },
    age: 0,
    travelled: 0,
  };
  const h = 1 / 2000;
  let prevX = 0;
  let prevY = 0;
  let prevAge = 0;
  while (b.pos.x < range && b.age < 10) {
    prevX = b.pos.x;
    prevY = b.pos.y;
    prevAge = b.age;
    stepBall(b, h, t);
  }
  const f = (range - prevX) / Math.max(1e-9, b.pos.x - prevX);
  return {
    seconds: prevAge + (b.age - prevAge) * f,
    speed: ballSpeed(b),
    drop: -(prevY + (b.pos.y - prevY) * f),
  };
}

/** Damage multiplier by range (row 29): 1.0 up to 10 m, 0.42 at 100 m, exponential. */
export function damageScale(range: number, t: BallisticsTuning = MUSKET_TUNING): number {
  if (range <= t.damageFullRange) return 1;
  const k = Math.log(1 / t.damageAt100) / (100 - t.damageFullRange);
  return Math.exp(-k * (range - t.damageFullRange));
}

/**
 * A unit direction scattered around `dir` (unit) by a Gaussian angular error of
 * `sigmaRad` on each of two perpendicular axes. Writes into `out` and returns it.
 */
export function coneDirection(
  rng: Rng,
  dir: Vec3Like,
  sigmaRad: number,
  out: Vec3Like = { x: 0, y: 0, z: 0 },
): Vec3Like {
  // Basis perpendicular to dir: u = normalize(dir x up) (or x axis when looking straight up).
  let ux = -dir.z;
  const uy = 0;
  let uz = dir.x;
  let ul = Math.hypot(ux, uz);
  if (ul < 1e-6) {
    ux = 1;
    uz = 0;
    ul = 1;
  }
  ux /= ul;
  uz /= ul;
  // w = u x dir
  const wx = uy * dir.z - uz * dir.y;
  const wy = uz * dir.x - ux * dir.z;
  const wz = ux * dir.y - uy * dir.x;
  const a = Math.tan(rng.normal(0, sigmaRad));
  const b = Math.tan(rng.normal(0, sigmaRad));
  const x = dir.x + ux * a + wx * b;
  const y = dir.y + uy * a + wy * b;
  const z = dir.z + uz * a + wz * b;
  const l = Math.hypot(x, y, z);
  out.x = x / l;
  out.y = y / l;
  out.z = z / l;
  return out;
}

/** Error function (Abramowitz and Stegun 7.1.26, |error| < 1.5e-7). */
export function erf(x: number): number {
  const s = x < 0 ? -1 : 1;
  const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-a * a);
  return s * y;
}

/**
 * Chance that a cone of `sigmaRad` aimed at the centre of a `width` x `height` target at
 * `range` hits it (the model behind rows 23 to 26: 0.5 m by 1.7 m man).
 */
export function hitChance(sigmaRad: number, range: number, width = 0.5, height = 1.7): number {
  const s = Math.max(1e-9, sigmaRad * range) * Math.SQRT2;
  return erf(width / 2 / s) * erf(height / 2 / s);
}
