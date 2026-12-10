/**
 * Fixed-step accumulator. The sim always advances in FIXED_DT steps, so physics and
 * gameplay results never depend on frame rate. Rendering interpolates between the last
 * two steps with `alpha`. A long hitch runs at most MAX_STEPS_PER_FRAME steps and drops
 * the rest, so a slow frame can never trigger a spiral of ever-longer frames.
 */

export const FIXED_HZ = 60;
export const FIXED_DT = 1 / FIXED_HZ;
export const MAX_STEPS_PER_FRAME = 5;

/** Tolerance so 60 frames of exactly 1/60 s give exactly 60 steps despite float rounding. */
const EPSILON = 1e-9;

export type StepCallback = (dt: number, stepIndex: number) => void;

export interface AdvanceResult {
  /** Fixed steps run this frame. */
  readonly steps: number;
  /** Interpolation factor between the previous and the current step, in [0, 1). */
  readonly alpha: number;
  /** Scaled seconds dropped this frame by the step clamp. */
  readonly droppedSeconds: number;
}

export class FixedStepAccumulator {
  private acc = 0;
  private total = 0;
  private dropped = 0;

  constructor(
    readonly dt: number = FIXED_DT,
    readonly maxSteps: number = MAX_STEPS_PER_FRAME,
  ) {}

  get accumulator(): number {
    return this.acc;
  }

  /** Total fixed steps run since creation or the last reset. */
  get totalSteps(): number {
    return this.total;
  }

  /** Total scaled seconds dropped by the clamp. */
  get droppedSeconds(): number {
    return this.dropped;
  }

  get alpha(): number {
    return this.acc / this.dt;
  }

  /** Adds scaled frame time and runs as many whole steps as fit, up to maxSteps. */
  advance(simDtSeconds: number, step: StepCallback): AdvanceResult {
    if (Number.isFinite(simDtSeconds) && simDtSeconds > 0) this.acc += simDtSeconds;
    let steps = 0;
    while (this.acc + EPSILON >= this.dt && steps < this.maxSteps) {
      step(this.dt, this.total);
      this.acc -= this.dt;
      this.total++;
      steps++;
    }
    let droppedNow = 0;
    if (this.acc + EPSILON >= this.dt) {
      const keep = this.acc % this.dt;
      droppedNow = this.acc - keep;
      this.acc = keep;
      this.dropped += droppedNow;
    }
    if (this.acc < 0) this.acc = 0;
    return { steps, alpha: this.alpha, droppedSeconds: droppedNow };
  }

  /** Runs exactly n steps, ignoring the accumulator (test mode and single-stepping). */
  stepManual(n: number, step: StepCallback): number {
    const count = Math.max(0, Math.floor(n));
    for (let i = 0; i < count; i++) {
      step(this.dt, this.total);
      this.total++;
    }
    return count;
  }

  reset(): void {
    this.acc = 0;
    this.total = 0;
    this.dropped = 0;
  }
}
