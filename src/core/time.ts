/**
 * Time channels. Real time drives the UI, menus and the choice countdown. Sim time
 * (real time x simScale) drives physics, NPC behaviour, animation, effects and mission timers.
 * simScale never jumps: it follows ramps that advance in real time, so the choice
 * freeze eases in and out the same way regardless of how slow the sim currently is.
 */

export type Easing = (t: number) => number;

export const linear: Easing = (t) => t;
export const easeOutCubic: Easing = (t) => 1 - (1 - t) ** 3;
export const easeInOutCubic: Easing = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/** Sim speed while choice cards are open (BRIEF §5b, ADR 0005 §7). */
export const CHOICE_FREEZE_SCALE = 0.05;
export const CHOICE_FREEZE_IN_SECONDS = 0.35;
export const CHOICE_FREEZE_OUT_SECONDS = 0.25;
/** Longest real frame we accept; a hidden tab or a debugger pause must not explode the sim. */
export const MAX_FRAME_SECONDS = 0.1;

const clamp01 = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t);

/** A value that eases from its current value to a target over a duration. */
export class Ramp {
  private from: number;
  private to: number;
  private duration = 0;
  private elapsed = 0;
  private easing: Easing = linear;

  constructor(initial: number) {
    this.from = initial;
    this.to = initial;
  }

  get value(): number {
    // Land exactly on the target (1 + (0.05 - 1) * 1 is not exactly 0.05 in floating point).
    if (this.duration <= 0 || this.elapsed >= this.duration) return this.to;
    return this.from + (this.to - this.from) * this.easing(clamp01(this.elapsed / this.duration));
  }

  get target(): number {
    return this.to;
  }

  get done(): boolean {
    return this.duration <= 0 || this.elapsed >= this.duration;
  }

  /** Starts a new ramp from the current value, so retargeting mid-ramp never jumps. */
  start(to: number, durationSeconds: number, easing: Easing = linear): void {
    this.from = this.value;
    this.to = to;
    this.duration = Math.max(0, durationSeconds);
    this.elapsed = 0;
    this.easing = easing;
  }

  /** Jumps straight to a value (setup and resets only). */
  set(value: number): void {
    this.from = value;
    this.to = value;
    this.duration = 0;
    this.elapsed = 0;
  }

  advance(dtSeconds: number): number {
    if (this.duration > 0 && dtSeconds > 0) {
      const next = this.elapsed + dtSeconds;
      // Snap within a nanosecond so 21 frames of 1/60 s finish a 0.35 s ramp.
      this.elapsed = next >= this.duration - 1e-9 ? this.duration : next;
    }
    return this.value;
  }
}

export interface FrameTime {
  /** Clamped real seconds since the previous frame. */
  readonly realDt: number;
  /** Scaled seconds fed to the fixed-step accumulator this frame. */
  readonly simDt: number;
  /** simScale at the end of the frame. */
  readonly simScale: number;
  readonly realElapsed: number;
  readonly simElapsed: number;
  readonly frame: number;
}

export class TimeChannels {
  /** Multiplier from the choice freeze (1 normally, CHOICE_FREEZE_SCALE while frozen). */
  readonly freeze = new Ramp(1);
  private frozen = false;
  private paused = false;
  private override: number | null = null;
  private last: FrameTime = {
    realDt: 0,
    simDt: 0,
    simScale: 1,
    realElapsed: 0,
    simElapsed: 0,
    frame: 0,
  };

  get simScale(): number {
    if (this.paused) return 0;
    return (this.override ?? 1) * this.freeze.value;
  }

  get isPaused(): boolean {
    return this.paused;
  }

  get choiceFrozen(): boolean {
    return this.frozen;
  }

  get current(): FrameTime {
    return this.last;
  }

  /** Advances one rendered frame. Sim time uses the mean scale over the frame (trapezoid). */
  advance(realDtSeconds: number): FrameTime {
    const realDt = Number.isFinite(realDtSeconds)
      ? Math.min(Math.max(realDtSeconds, 0), MAX_FRAME_SECONDS)
      : 0;
    const s0 = this.simScale;
    this.freeze.advance(realDt);
    const s1 = this.simScale;
    const simDt = (realDt * (s0 + s1)) / 2;
    this.last = {
      realDt,
      simDt,
      simScale: s1,
      realElapsed: this.last.realElapsed + realDt,
      simElapsed: this.last.simElapsed + simDt,
      frame: this.last.frame + 1,
    };
    return this.last;
  }

  /** Choice bullet-time (mission runtime -> MissionWorld.setChoiceFreeze). Idempotent. */
  setChoiceFreeze(active: boolean): void {
    if (active === this.frozen) return;
    this.frozen = active;
    if (active) this.freeze.start(CHOICE_FREEZE_SCALE, CHOICE_FREEZE_IN_SECONDS, easeOutCubic);
    else this.freeze.start(1, CHOICE_FREEZE_OUT_SECONDS, easeInOutCubic);
  }

  /** Pause menu: the sim stops at once; real time, UI and ramps keep running. */
  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  /** Debug-only speed override (null restores normal speed). */
  setScaleOverride(scale: number | null): void {
    this.override = scale === null ? null : Math.max(0, scale);
  }

  get scaleOverride(): number | null {
    return this.override;
  }
}
