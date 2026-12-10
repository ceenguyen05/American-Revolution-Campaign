/**
 * Dynamic resolution controller (ADR 0005 §4). Feeds on frame time, keeps a 0.5 s moving
 * average, and moves the resolution scale by one step at most every 0.5 s: down when the
 * average is above 105% of the target, up when it is below 85%. The gap between the two
 * thresholds stops it from flickering between two scales. Pure logic, no rendering.
 */

export interface DynamicResolutionOptions {
  /** Frame-time target in ms (Low: 22 ms, about 45 fps). */
  targetMs: number;
  min: number;
  max: number;
  initial?: number;
  step?: number;
  intervalSeconds?: number;
  averageSeconds?: number;
  downAt?: number;
  upAt?: number;
}

/** Round to two decimals so repeated steps never drift (0.75 - 3 x 0.05 is exactly 0.6). */
const quantize = (v: number): number => Math.round(v * 100) / 100;

export class DynamicResolution {
  enabled = true;
  private value: number;
  private average: number | null = null;
  private sinceChange = 0;
  private opts: Required<Omit<DynamicResolutionOptions, 'initial'>>;

  constructor(options: DynamicResolutionOptions) {
    this.opts = {
      step: 0.05,
      intervalSeconds: 0.5,
      averageSeconds: 0.5,
      downAt: 1.05,
      upAt: 0.85,
      ...options,
    };
    this.value = this.clamp(options.initial ?? options.max);
  }

  get scale(): number {
    return this.value;
  }

  /** Moving average of frame time in ms, or null right after a change. */
  get averageMs(): number | null {
    return this.average;
  }

  get targetMs(): number {
    return this.opts.targetMs;
  }

  /**
   * Feeds one frame. Returns true when the scale changed. A single long frame (a shader
   * compile, a tab switch) can't drag the resolution down: each sample is capped at twice
   * the target and counts for at most 50 ms of the average, however long it really took.
   */
  update(frameMs: number, dtSeconds: number): boolean {
    if (!this.enabled || !(frameMs > 0) || !(dtSeconds > 0) || !Number.isFinite(frameMs))
      return false;
    const o = this.opts;
    const sample = Math.min(frameMs, o.targetMs * 2);
    const k = 1 - Math.exp(-Math.min(dtSeconds, 0.05) / o.averageSeconds);
    this.average = this.average === null ? sample : this.average + (sample - this.average) * k;
    this.sinceChange += dtSeconds;
    if (this.sinceChange < o.intervalSeconds) return false;

    let next = this.value;
    if (this.average > o.targetMs * o.downAt) next = this.clamp(quantize(this.value - o.step));
    else if (this.average < o.targetMs * o.upAt) next = this.clamp(quantize(this.value + o.step));
    if (next === this.value) return false;
    this.value = next;
    this.sinceChange = 0;
    this.average = null; // measure the new scale fresh
    return true;
  }

  configure(options: Partial<Pick<DynamicResolutionOptions, 'targetMs' | 'min' | 'max'>>): void {
    this.opts = { ...this.opts, ...options };
    this.value = this.clamp(this.value);
  }

  /** Jumps to a scale (preset change, manual override). */
  reset(scale: number): void {
    this.value = this.clamp(quantize(scale));
    this.average = null;
    this.sinceChange = 0;
  }

  private clamp(v: number): number {
    return Math.min(this.opts.max, Math.max(this.opts.min, v));
  }
}
