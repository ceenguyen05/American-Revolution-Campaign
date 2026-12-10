/**
 * Procedural body yaw (pure, unit-tested), per the contract's `turning` rule: there are
 * no turn-in-place clips, so the engine yaws the body. Standing still, the body keeps its
 * facing while the view turns, until the gap passes the rule's threshold (~45 degrees);
 * then it turns to the view and the feet step (the caller plays the rule's stepping clip
 * at a low rate through `stepSpeed`). Moving, the body faces the travel direction within
 * a limit of the view, and backwards travel plays the cycle in reverse.
 *
 * Angles are ADR 0003 headings in radians (0 = north, clockwise).
 */

export interface TurnTuning {
  /** Idle gap that starts a turn, degrees (from the contract). */
  thresholdDeg: number;
  /** A turn ends when the gap is below this, degrees. */
  settleDeg: number;
  /** Body yaw rate while turning in place, degrees/s. */
  turnRateDeg: number;
  /** Seconds to ramp the stepping weight up or down. */
  stepRampSeconds: number;
  /** Speed above which the body follows the travel direction, m/s. */
  moveSpeed: number;
  /** Largest body offset from the view while moving, degrees. */
  maxMoveOffsetDeg: number;
  /** Travel more than this from the view counts as backwards, degrees. */
  backwardsDeg: number;
  /** Exponential follow rate while moving, 1/s. */
  followRate: number;
}

export const DEFAULT_TURN_TUNING: Readonly<TurnTuning> = {
  thresholdDeg: 45,
  settleDeg: 3,
  turnRateDeg: 220,
  stepRampSeconds: 0.12,
  moveSpeed: 0.3,
  maxMoveOffsetDeg: 70,
  backwardsDeg: 110,
  followRate: 10,
};

const DEG = Math.PI / 180;
const TWO_PI = Math.PI * 2;

/** Wraps an angle to (-pi, pi]. */
export function wrapAngle(a: number): number {
  const w = ((((a + Math.PI) % TWO_PI) + TWO_PI) % TWO_PI) - Math.PI;
  return w === -Math.PI ? Math.PI : w;
}

export interface TurnInput {
  /** Where the character looks / wants to face. */
  viewHeading: number;
  /** Horizontal velocity, m/s (x east, z south: ADR 0003 map axes). */
  vx: number;
  vz: number;
  /**
   * E-08b: body offset from the view while moving, radians, chosen by the directional
   * clip blend (`DirBlend.warp`). When given, the body follows view + offset and the cycle
   * never reverses (a backpedal clip plays instead).
   */
  moveOffset?: number;
}

export class TurnInPlace {
  readonly tuning: TurnTuning;
  /** Body facing, radians. */
  bodyYaw: number;
  turning = false;
  /** 0..1 how much the feet are stepping for a turn. */
  stepWeight = 0;
  /** Play the moving cycle backwards this frame. */
  reverse = false;
  /** Turns started (debug, tests). */
  turns = 0;

  constructor(heading = 0, tuning: Partial<TurnTuning> = {}) {
    this.tuning = { ...DEFAULT_TURN_TUNING, ...tuning };
    this.bodyYaw = heading;
  }

  /** Body yaw minus view, radians. */
  gap(viewHeading: number): number {
    return wrapAngle(this.bodyYaw - viewHeading);
  }

  snap(heading: number): void {
    this.bodyYaw = heading;
    this.turning = false;
    this.stepWeight = 0;
  }

  step(dt: number, input: TurnInput): void {
    const t = this.tuning;
    const speed = Math.hypot(input.vx, input.vz);
    this.reverse = false;
    if (speed > t.moveSpeed) {
      this.turning = false;
      let target: number;
      if (input.moveOffset !== undefined) target = input.viewHeading + input.moveOffset;
      else {
        const travel = Math.atan2(input.vx, -input.vz);
        let rel = wrapAngle(travel - input.viewHeading);
        if (Math.abs(rel) > t.backwardsDeg * DEG) {
          this.reverse = true;
          rel = wrapAngle(rel + Math.PI);
        }
        const lim = t.maxMoveOffsetDeg * DEG;
        target = input.viewHeading + Math.max(-lim, Math.min(lim, rel));
      }
      const k = 1 - Math.exp(-t.followRate * dt);
      this.bodyYaw = wrapAngle(this.bodyYaw + wrapAngle(target - this.bodyYaw) * k);
    } else {
      const gap = wrapAngle(input.viewHeading - this.bodyYaw);
      if (!this.turning && Math.abs(gap) > t.thresholdDeg * DEG) {
        this.turning = true;
        this.turns++;
      }
      if (this.turning) {
        const maxStep = t.turnRateDeg * DEG * dt;
        const stepYaw = Math.max(-maxStep, Math.min(maxStep, gap));
        this.bodyYaw = wrapAngle(this.bodyYaw + stepYaw);
        if (Math.abs(gap - stepYaw) < t.settleDeg * DEG) this.turning = false;
      }
    }
    const ramp = t.stepRampSeconds > 0 ? dt / t.stepRampSeconds : 1;
    this.stepWeight = this.turning
      ? Math.min(1, this.stepWeight + ramp)
      : Math.max(0, this.stepWeight - ramp);
  }
}
