/**
 * Dynamic resolution controller (ADR 0005 §4). Feeds on frame time, keeps a 0.5 s moving
 * average and moves the resolution scale to hold the frame-time target (16.7 ms: 60 fps).
 *
 * Down: when the average is above `downAt` times the target. The step follows the overshoot
 * (pixel cost goes with the square of the scale, so `1 - sqrt(target / average)` of the scale
 * is about what must go), at least `step` and at most `maxStep`, and the next look is only
 * `intervalSeconds` later, so a view that is 2x too slow is fixed in about a second.
 *
 * Up: a display locked to 60 Hz never shows a frame under 16.7 ms, so "faster than the target"
 * cannot be the signal. The signal is "no frame missed the target for `holdSeconds`". That
 * earns one probe step up. A probe that is undone within `PROBE_WINDOW_S` doubles the wait
 * before the next one (up to `MAX_HOLD_S`), so a scene that sits on the edge settles at the
 * larger scale it can hold instead of flipping between two every few seconds. Stable seconds
 * at the new scale bring the wait back.
 *
 * Pure logic, no rendering.
 */

export interface DynamicResolutionOptions {
  /** Frame-time target in ms (all presets: 16.7, i.e. 60 fps). */
  targetMs: number;
  min: number;
  max: number;
  initial?: number;
  step?: number;
  maxStep?: number;
  intervalSeconds?: number;
  averageSeconds?: number;
  /** Scale down when the average exceeds this multiple of the target. */
  downAt?: number;
  /** A frame average at or under this multiple of the target counts as "on target". */
  upAt?: number;
  /** On-target seconds before a probe step up. */
  holdSeconds?: number;
  /** CPU time above this multiple of the target means resolution cannot help. */
  cpuBound?: number;
}

/** A probe undone within this many seconds counts as failed. */
const PROBE_WINDOW_S = 4;
const MAX_HOLD_S = 30;
/** Seconds at the probed scale without a step down that forgive earlier failures. */
const FORGIVE_S = 12;

/** Round to two decimals so repeated steps never drift (0.75 - 3 x 0.05 is exactly 0.6). */
const quantize = (v: number): number => Math.round(v * 100) / 100;

export class DynamicResolution {
  enabled = true;
  private value: number;
  private average: number | null = null;
  private sinceChange = 0;
  private onTarget = 0;
  private hold: number;
  private sinceUp = Number.POSITIVE_INFINITY;
  private opts: Required<Omit<DynamicResolutionOptions, 'initial'>>;

  constructor(options: DynamicResolutionOptions) {
    this.opts = {
      step: 0.05,
      maxStep: 0.2,
      intervalSeconds: 0.4,
      averageSeconds: 0.4,
      downAt: 1.1,
      upAt: 1.04,
      holdSeconds: 2,
      cpuBound: 0.95,
      ...options,
    };
    this.hold = this.opts.holdSeconds;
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

  /** Seconds of on-target frames needed before the next probe up (debug panel). */
  get probeWaitSeconds(): number {
    return this.hold;
  }

  /**
   * Feeds one frame. Returns true when the scale changed. A single long frame (a shader
   * compile, a tab switch) can't drag the resolution down: each sample is capped at 1.5x
   * the target and counts for at most 50 ms of the average, however long it really took.
   *
   * `cpuMs` is the main-thread time of the frame (moving average, 0 = unknown). When the CPU
   * alone needs more than `cpuBound` of the target, fewer pixels cannot bring the frame
   * back under it, so the scale is not cut (it would only blur the picture).
   */
  update(frameMs: number, dtSeconds: number, cpuMs = 0): boolean {
    if (!this.enabled || !(frameMs > 0) || !(dtSeconds > 0) || !Number.isFinite(frameMs))
      return false;
    const o = this.opts;
    const dt = Math.min(dtSeconds, 0.05);
    const sample = Math.min(frameMs, o.targetMs * 1.5);
    const k = 1 - Math.exp(-dt / o.averageSeconds);
    this.average = this.average === null ? sample : this.average + (sample - this.average) * k;
    this.sinceChange += dtSeconds;
    this.sinceUp += dtSeconds;
    this.onTarget = this.average <= o.targetMs * o.upAt ? this.onTarget + dt : 0;
    if (this.sinceUp > FORGIVE_S) this.hold = o.holdSeconds;
    if (this.sinceChange < o.intervalSeconds) return false;

    let next = this.value;
    const cpuBound = cpuMs > o.targetMs * o.cpuBound;
    if (this.average > o.targetMs * o.downAt && !cpuBound) {
      const cut = this.value * (1 - Math.sqrt(o.targetMs / this.average));
      const step = Math.min(o.maxStep, Math.max(o.step, Math.ceil(cut / o.step) * o.step));
      next = this.clamp(quantize(this.value - step));
      if (next !== this.value && this.sinceUp < PROBE_WINDOW_S)
        this.hold = Math.min(MAX_HOLD_S, this.hold * 2);
    } else if (this.onTarget >= this.hold && this.value < o.max) {
      next = this.clamp(quantize(this.value + o.step));
      this.sinceUp = 0;
    }
    if (next === this.value) return false;
    this.value = next;
    this.sinceChange = 0;
    this.onTarget = 0;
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
    this.onTarget = 0;
    this.hold = this.opts.holdSeconds;
  }

  private clamp(v: number): number {
    return Math.min(this.opts.max, Math.max(this.opts.min, v));
  }
}
