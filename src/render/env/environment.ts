/**
 * The environment clock (E-22): the hour of the mission, the transition to a new one and the
 * look it gives. `setEnvironment { hour, transitionSeconds }` (mission data) lands here; the
 * rig blends the keyframed moods along the clock (sky-data.ts) and hands each look to its
 * targets (sky, light, fog, exposure, grade, tree tint). An hour the keyframes do not cover
 * releases the targets, which return to the analytic sun and sky.
 *
 * No three.js in here, so it is tested with fake targets and a fake clock. Time is sim
 * seconds (`loop.totalSteps / 60`), so transitions follow the choice freeze and test stepping.
 */
import { hourDelta, lookAt, lookOfMood, type Look, type SkiesData } from './sky-data';

export interface EnvTargets {
  /** Hand a look to the sky, lights, fog, exposure and grade. */
  apply(look: Look): void;
  /** The hour is outside the moods: give the sky and light back to the analytic path. */
  release(): void;
}

export interface EnvironmentChange {
  hour?: number;
  /** Mood names are for tests and the debug panel; mission data sets the hour. */
  mood?: string;
  transitionSeconds: number;
}

export interface EnvironmentState {
  mode: 'mood' | 'analytic';
  hour: number;
  /** The folded keyframe-clock hour of the last look, or null while analytic. */
  clockHour: number | null;
  mood: string | null;
  moodB: string | null;
  blend: number;
  body: string | null;
  elevationDeg: number | null;
  exposureEV: number | null;
  transition: { toHour: number; remaining: number } | null;
  pinned: string | null;
  applies: number;
}

export class EnvironmentRig {
  private current: number;
  private lookNow: Look | null = null;
  private pinned: string | null = null;
  private transition: { from: number; to: number; start: number; seconds: number } | null = null;
  private applies = 0;
  private released = true;
  private lastHour = Number.NaN;
  private lastNow = 0;
  /** Re-send the look on the next update even if the hour did not move (the debug panel). */
  private force = true;

  constructor(
    readonly skies: SkiesData,
    private readonly targets: EnvTargets,
    startHour: number,
  ) {
    this.current = startHour;
  }

  get hour(): number {
    return this.current;
  }

  get look(): Look | null {
    return this.lookNow;
  }

  get active(): boolean {
    return this.lookNow !== null;
  }

  /** Sends the look again on the next update (a target setting changed). */
  refresh(): void {
    this.force = true;
  }

  /** Jumps to an hour (clears a pinned mood and any transition). */
  setHour(hour: number): void {
    this.pinned = null;
    this.transition = null;
    this.current = hour;
    this.force = true;
  }

  /** Pins one mood at its own light angles; `null` goes back to the clock. */
  pin(name: string | null): boolean {
    if (name !== null && !this.skies.moods.has(name)) return false;
    this.pinned = name;
    this.transition = null;
    this.force = true;
    return true;
  }

  /** Mission `setEnvironment`: moves to `hour` over `transitionSeconds` (0 jumps). */
  setEnvironment(change: EnvironmentChange, now = this.lastNow): void {
    if (change.mood !== undefined) this.pin(change.mood);
    if (change.hour === undefined) return;
    this.pinned = null;
    // Forward or back by the shorter way round the 24-hour day.
    const to = this.current + hourDelta(this.current, change.hour);
    if (change.transitionSeconds <= 0) {
      this.transition = null;
      this.current = to;
      this.force = true;
      return;
    }
    this.transition = { from: this.current, to, start: now, seconds: change.transitionSeconds };
  }

  /** Per frame (cheap when nothing moves). `now` is sim seconds. */
  update(now: number): void {
    this.lastNow = now;
    const tr = this.transition;
    if (tr) {
      const u = Math.min(1, Math.max(0, (now - tr.start) / tr.seconds));
      this.current = tr.from + (tr.to - tr.from) * u;
      if (u >= 1) this.transition = null;
    }
    if (!this.force && this.current === this.lastHour) return;
    this.force = false;
    this.lastHour = this.current;
    const look = this.pinned
      ? lookOfMood(this.skies, this.pinned)
      : lookAt(this.skies, this.current);
    this.lookNow = look;
    if (look) {
      this.released = false;
      this.applies++;
      this.targets.apply(look);
    } else if (!this.released) {
      this.released = true;
      this.targets.release();
    }
  }

  state(): EnvironmentState {
    const l = this.lookNow;
    const tr = this.transition;
    return {
      mode: l ? 'mood' : 'analytic',
      hour: Math.round(this.current * 1000) / 1000,
      clockHour: l ? Math.round(l.hour * 1000) / 1000 : null,
      mood: l?.mood ?? null,
      moodB: l?.moodB ?? null,
      blend: l ? Math.round(l.blend * 1000) / 1000 : 0,
      body: l?.body ?? null,
      elevationDeg: l ? Math.round(l.elevationDeg * 10) / 10 : null,
      exposureEV: l ? Math.round(l.exposureEV * 100) / 100 : null,
      transition: tr
        ? {
            toHour: Math.round(tr.to * 1000) / 1000,
            remaining: Math.max(0, tr.start + tr.seconds - this.lastNow),
          }
        : null,
      pinned: this.pinned,
      applies: this.applies,
    };
  }
}
