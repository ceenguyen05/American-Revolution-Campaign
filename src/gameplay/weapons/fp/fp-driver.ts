/**
 * First-person view-model driver (E-23): the musket's state in, "which clip, how fast, at
 * what time" out. Pure and deterministic (no three.js, no clock of its own): the three.js
 * view (`fp-view.ts`) turns the playback into mixer actions, tests step it with fake input.
 *
 * What plays when, first match wins:
 *   1. swap       `fp_stow`, then the gun parts change variant, then `fp_draw` (Continental
 *                 musket = the `charleville` glb; any item change takes the same road).
 *   2. butt       `fp_butt_strike`, scrubbed to the stroke's own progress.
 *   3. fire       `fp_fire`: the lock falls at 0.03 s of the clip, so the clip runs 0 to 0.03 s
 *                 over the lock time, waits there for the shot (a hangfire waits longest), and
 *                 plays on from the shot at 1x. A pull that never fires (flash in the pan)
 *                 shows the lock falling and stops.
 *   4. reload     the stage's clip at `timeScale = clip duration / stage seconds` (so
 *                 difficulty, fouling, cold and the piece's drill scale all just work), the
 *                 `clip@variant` form where the manifest lists one. Work stages (pick the
 *                 vent, change the flint, draw the charge) repeat at 1x.
 *   5. make-ready `fp_make_ready` over the make-ready seconds.
 *   6. one-shots  `fp_raise`, `fp_lower`, `fp_bayonet_enter`, `fp_bayonet_thrust`.
 *   7. posture    the loops: `fp_idle` (carry), `fp_aim`, `fp_bayonet_guard`.
 *
 * Loading stages put the hands low in the frame: `viewDipDeg` is how far the view should dip
 * (FP_STAGE_DIP_DEG) so the hands come into view.
 */
import type { ReloadStageId } from '../musket-tuning';
import {
  FP_ACTION_CLIPS,
  FP_CLIP_SECONDS,
  FP_FIRE_EVENT_S,
  FP_STAGE_CLIPS,
  FP_STAGE_DIP_DEG,
  FP_VARIANT_CLIPS,
  FP_WORK_STAGES,
  FP_BAYONET_VARIANTS,
  FP_CROSSFADE_S,
  type FpAction,
} from './fp-contract';

export type FpMusketPhase = 'idle' | 'make-ready' | 'lock' | 'hangfire' | 'reload';
export type FpPosture = 'carry' | 'aim' | 'bayonet';

/** What the driver reads each frame (all from the player's musket). */
export interface FpFrameInput {
  phase: FpMusketPhase;
  stage: ReloadStageId | null;
  /** Seconds the stage in progress takes now (difficulty, fouling, cold, drill scale). */
  stageSeconds: number;
  /** 0..1 through the stage. */
  stageFraction: number;
  /** 0 lowered .. 1 at the shoulder. */
  aim: number;
  makeReadySeconds: number;
  /** 0..1 through make ready when the piece says so (else the driver counts the time). */
  makeReadyFraction?: number;
  /** Seconds the piece takes to rise (`raiseSeconds`). */
  raiseSeconds: number;
  /** Trigger to shot, seconds (`lockTime`). */
  lockSeconds: number;
  /** Butt stroke 0..1 (0 = none) and its length (wind-up plus recovery), seconds. */
  meleeProgress: number;
  meleeSeconds: number;
  /** E-24: which weapon the swing is (default the butt): the bayonet plays the thrust clip. */
  meleeWeapon?: 'butt' | 'bayonet';
  /**
   * E-24: the bayonet is on the muzzle (fixed, or being unfixed). When given it decides the
   * guard posture and the steel showing; left out, the driver keeps its own flag (`setBayonet`).
   */
  bayonet?: boolean;
  /** Laid down while seated: nothing plays. */
  stowed: boolean;
}

/** What the view should be playing. A reused object: copy what you keep. */
export interface FpPlayback {
  /** Clip name as in the glb (the `@variant` form when it applies). */
  clip: string;
  /** The same clip without the variant. */
  base: string;
  loop: boolean;
  timeScale: number;
  /** Clip time the playback should be at (seconds), or null to just free-run. */
  time: number | null;
  /** True: `time` is exact every frame (fire, butt stroke); false: free-run with drift fixes. */
  scrub: boolean;
  /** Crossfade into this clip when it starts, seconds. */
  fade: number;
  /** Bumps whenever a new run of a clip starts (the view crossfades on a change). */
  serial: number;
  /** What the driver is doing, for the panel and tests. */
  mode: string;
}

export type FpEvent = { type: 'swap'; variant: string };

export interface FpDriverOptions {
  variant: string;
  /** Clip durations (seconds); default the authored table. */
  seconds?: Readonly<Record<string, number>>;
  /** Clip names the loaded drill glb has; default the manifest's `@variant` table. */
  names?: ReadonlySet<string> | null;
}

/** Clip time after which a reload may cut the fire clip short (the recoil has settled). */
export const FP_FIRE_YIELD_S = 0.25;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

export class FpDriver {
  readonly playback: FpPlayback = {
    clip: FP_ACTION_CLIPS.idle,
    base: FP_ACTION_CLIPS.idle,
    loop: true,
    timeScale: 1,
    time: null,
    scrub: false,
    fade: 0,
    serial: 0,
    mode: 'carry',
  };
  /** Events of the last `update` (the array is reused). */
  readonly events: FpEvent[] = [];
  /** How far the view should dip now, degrees (0 outside the loading stages). */
  viewDipDeg = 0;
  /** The gun variant shown, and the one wanted (they differ during a swap). */
  variant: string;
  wanted: string;
  posture: FpPosture = 'carry';
  bayonetFixed = false;

  private seconds: Readonly<Record<string, number>>;
  private names: ReadonlySet<string> | null;
  private key = '';
  private prevAim = 0;
  private aimIntent = false;
  private runs = 0;
  private lastPhase: FpMusketPhase = 'idle';
  private makeReadyElapsed = 0;
  private meleeOn = false;
  private oneShot: { action: FpAction; elapsed: number; seconds: number; scale: number } | null =
    null;
  private fire: {
    n: number;
    elapsed: number;
    t: number;
    shot: boolean;
    dud: boolean;
    first: boolean;
  } | null = null;
  private swap: { stage: 'stow' | 'draw'; elapsed: number } | null = null;

  constructor(options: FpDriverOptions) {
    this.variant = this.wanted = options.variant;
    this.seconds = options.seconds ?? FP_CLIP_SECONDS;
    this.names = options.names ?? null;
  }

  /** Replaces the clip table (the loaded glb's real durations). */
  setClips(seconds: Readonly<Record<string, number>>, names: ReadonlySet<string> | null): void {
    this.seconds = seconds;
    this.names = names;
  }

  /** Seconds the clip takes as authored (1 for an unknown name). */
  clipSeconds(name: string): number {
    return this.seconds[name] ?? FP_CLIP_SECONDS[name] ?? 1;
  }

  /** The piece changed (a role with another firearm): stow, swap the parts, draw. */
  setVariant(variant: string): void {
    this.wanted = variant;
  }

  /** Bayonet fixed or removed. False when the piece has none. */
  setBayonet(on: boolean): boolean {
    if (on && !FP_BAYONET_VARIANTS.has(this.wanted)) return false;
    this.bayonetFixed = on;
    return true;
  }

  get bayonetAllowed(): boolean {
    return FP_BAYONET_VARIANTS.has(this.variant);
  }

  /** A thrust with the fixed bayonet. False when none is fixed or the hands are busy. */
  thrust(): boolean {
    if (!this.bayonetFixed || this.swap || this.fire || this.meleeOn) return false;
    if (this.oneShot?.action === 'bayonet-thrust') return false;
    this.startOneShot('bayonet-thrust', 1);
    return true;
  }

  /** The trigger fell (pan-flash event). */
  onTrigger(): void {
    this.fire = { n: ++this.runs, elapsed: 0, t: 0, shot: false, dud: false, first: true };
    this.oneShot = null;
  }

  /** The ball left the barrel (the muzzle event): the clip is at 0.03 s here. */
  onShot(): void {
    if (!this.fire)
      this.fire = { n: ++this.runs, elapsed: 0, t: 0, shot: false, dud: false, first: false };
    const f = this.fire;
    f.shot = true;
    f.dud = false;
    f.t = Math.max(f.t, FP_FIRE_EVENT_S);
    f.first = false;
  }

  /** The clip time `fp_fire` is at, or null when it is not playing (tests and the panel). */
  get fireClipTime(): number | null {
    return this.fire ? this.fire.t : null;
  }

  update(inp: FpFrameInput, simDt: number): void {
    this.events.length = 0;
    const dt = simDt > 0 ? simDt : 0;
    if (inp.aim > this.prevAim + 1e-4) this.aimIntent = true;
    else if (inp.aim < this.prevAim - 1e-4) this.aimIntent = false;
    if (inp.aim <= 0) this.aimIntent = false;
    else if (inp.aim >= 1) this.aimIntent = true;
    this.prevAim = inp.aim;
    this.viewDipDeg = 0;
    if (inp.bayonet !== undefined) {
      this.bayonetFixed = inp.bayonet && FP_BAYONET_VARIANTS.has(this.variant);
    }
    const phase = inp.phase;
    const entered = phase !== this.lastPhase;
    this.lastPhase = phase;
    if (inp.stowed) return;

    // 1. swap
    if (this.wanted !== this.variant && !this.swap) {
      this.swap = { stage: 'stow', elapsed: 0 };
      this.fire = null;
      this.oneShot = null;
    }
    if (this.swap) {
      this.stepSwap(dt);
      return;
    }

    // 2. butt stroke
    if (inp.meleeProgress > 0) {
      if (!this.meleeOn) this.runs++;
      this.meleeOn = true;
      this.fire = null;
      this.oneShot = null;
      // E-24: the same scrubbed swing, with the thrust clip when the bayonet makes the blow.
      const swing: FpAction = inp.meleeWeapon === 'bayonet' ? 'bayonet-thrust' : 'butt-strike';
      const dur = this.clipSeconds(FP_ACTION_CLIPS[swing]);
      this.play(swing, `butt:${this.runs}`, 'butt', {
        loop: false,
        timeScale: dur / Math.max(1e-3, inp.meleeSeconds),
        time: clamp01(inp.meleeProgress) * dur,
        scrub: true,
        fade: 0.08,
      });
      this.posture = this.bayonetFixed ? 'bayonet' : 'carry';
      return;
    }
    this.meleeOn = false;

    // 3. fire
    if (this.fire && this.stepFire(inp, dt)) return;

    // 4. reload
    if (phase === 'reload' && inp.stage) {
      this.oneShot = null;
      this.posture = 'carry';
      this.playStage(inp);
      return;
    }

    // 5. make ready
    if (phase === 'make-ready') {
      if (entered) {
        this.makeReadyElapsed = 0;
        this.runs++;
      }
      this.makeReadyElapsed += dt;
      this.oneShot = null;
      this.posture = 'aim';
      const dur = this.clipSeconds(FP_ACTION_CLIPS['make-ready']);
      this.play('make-ready', `mr:${this.runs}`, 'make-ready', {
        loop: false,
        timeScale: dur / Math.max(1e-3, inp.makeReadySeconds),
        time:
          inp.makeReadyFraction !== undefined
            ? clamp01(inp.makeReadyFraction) * dur
            : Math.min(dur, (this.makeReadyElapsed / Math.max(1e-3, inp.makeReadySeconds)) * dur),
        scrub: false,
        fade: FP_CROSSFADE_S,
      });
      return;
    }

    // 6. one-shots (raise, lower, bayonet)
    const os = this.oneShot;
    if (os) {
      os.elapsed += dt;
      if (os.elapsed >= os.seconds) {
        this.oneShot = null;
      } else {
        this.playOneShot(os);
        return;
      }
    }

    // 7. posture
    // E-24: the shouldered piece wins over the guard (a bayonet fixed does not stop aiming).
    const want: FpPosture = this.aimIntent ? 'aim' : this.bayonetFixed ? 'bayonet' : 'carry';
    if (want !== this.posture) {
      this.posture = want;
      const rise = this.rate(FP_ACTION_CLIPS.raise, inp.raiseSeconds);
      if (want === 'bayonet') this.startOneShot('bayonet-enter', 1);
      else if (want === 'aim') this.startOneShot('raise', rise);
      else this.startOneShot('lower', rise);
      if (this.oneShot) {
        this.playOneShot(this.oneShot);
        return;
      }
    }
    const loop: FpAction = want === 'bayonet' ? 'bayonet-guard' : want === 'aim' ? 'aim' : 'idle';
    this.play(loop, loop, want, {
      loop: true,
      timeScale: 1,
      time: null,
      scrub: false,
      fade: FP_CROSSFADE_S,
    });
  }

  /** Debug and tests. */
  state(): Record<string, unknown> {
    const p = this.playback;
    return {
      mode: p.mode,
      clip: p.clip,
      loop: p.loop,
      timeScale: Math.round(p.timeScale * 1000) / 1000,
      time: p.time === null ? null : Math.round(p.time * 1000) / 1000,
      scrub: p.scrub,
      serial: p.serial,
      posture: this.posture,
      variant: this.variant,
      wanted: this.wanted,
      bayonet: this.bayonetFixed,
      dipDeg: this.viewDipDeg,
      swap: this.swap ? this.swap.stage : null,
      fire: this.fire
        ? { t: Math.round(this.fire.t * 1000) / 1000, shot: this.fire.shot, dud: this.fire.dud }
        : null,
    };
  }

  // --- internals ----------------------------------------------------------------

  private rate(clip: string, seconds: number): number {
    return this.clipSeconds(clip) / Math.max(1e-3, seconds);
  }

  private startOneShot(action: FpAction, scale: number): void {
    const dur = this.clipSeconds(FP_ACTION_CLIPS[action]);
    this.oneShot = { action, elapsed: 0, seconds: dur / Math.max(1e-3, scale), scale };
    this.runs++;
  }

  private playOneShot(os: NonNullable<FpDriver['oneShot']>): void {
    this.play(os.action, `os:${os.action}:${this.runs}`, os.action, {
      loop: false,
      timeScale: os.scale,
      time: null,
      scrub: false,
      fade: FP_CROSSFADE_S,
    });
  }

  private stepSwap(dt: number): void {
    const s = this.swap;
    if (!s) return;
    s.elapsed += dt;
    const action: FpAction = s.stage === 'stow' ? 'stow' : 'draw';
    const dur = this.clipSeconds(FP_ACTION_CLIPS[action]);
    if (s.stage === 'stow' && s.elapsed >= dur) {
      this.variant = this.wanted;
      this.events.push({ type: 'swap', variant: this.variant });
      this.swap = { stage: 'draw', elapsed: 0 };
      this.posture = 'carry';
      this.runs++;
      this.playSwap('draw');
      return;
    }
    if (s.stage === 'draw' && s.elapsed >= dur) {
      this.swap = null;
      return;
    }
    this.playSwap(action);
  }

  private playSwap(action: 'stow' | 'draw'): void {
    this.play(action, `swap:${action}:${this.runs}`, `swap-${action}`, {
      loop: false,
      timeScale: 1,
      time: null,
      scrub: false,
      fade: FP_CROSSFADE_S,
    });
  }

  /** Returns true while the fire clip owns the frame. */
  private stepFire(inp: FpFrameInput, dt: number): boolean {
    const f = this.fire;
    if (!f) return false;
    f.elapsed += dt;
    const coming = inp.phase === 'lock' || inp.phase === 'hangfire';
    if (!f.shot) {
      if (f.first) {
        f.first = false;
        if (!coming) f.dud = true;
      }
      if (f.dud) {
        f.t = Math.min(f.t + dt, FP_FIRE_EVENT_S + 0.01);
        if (f.elapsed >= 0.25) {
          this.fire = null;
          return false;
        }
      } else if (coming) {
        f.t = Math.min(
          FP_FIRE_EVENT_S,
          (f.elapsed * FP_FIRE_EVENT_S) / Math.max(1e-3, inp.lockSeconds),
        );
      } else {
        // No lock phase and no shot event: nobody told us (no visuals hook); play on.
        f.shot = true;
        f.t = Math.max(f.t, FP_FIRE_EVENT_S);
      }
    } else {
      f.t += dt;
    }
    const dur = this.clipSeconds(FP_ACTION_CLIPS.fire);
    // A reload started after the recoil has peaked and settled does not wait for the tail.
    if (f.shot && inp.phase === 'reload' && f.t >= FP_FIRE_YIELD_S) {
      this.fire = null;
      return false;
    }
    if (f.t >= dur) {
      this.fire = null;
      this.posture = 'aim';
      return false;
    }
    this.oneShot = null;
    this.posture = 'aim';
    this.play('fire', `fire:${f.n}`, f.dud ? 'misfire' : 'fire', {
      loop: false,
      timeScale: 1,
      time: f.t,
      scrub: true,
      fade: 0.06,
    });
    return true;
  }

  private playStage(inp: FpFrameInput): void {
    const stage = inp.stage as ReloadStageId;
    const base = FP_STAGE_CLIPS[stage];
    const dur = this.clipSeconds(base);
    this.viewDipDeg = FP_STAGE_DIP_DEG[stage] ?? 0;
    const work = FP_WORK_STAGES.has(stage);
    this.playClip(base, `stage:${stage}`, `reload:${stage}`, {
      loop: work,
      timeScale: work ? 1 : dur / Math.max(1e-3, inp.stageSeconds),
      time: work ? null : clamp01(inp.stageFraction) * dur,
      scrub: false,
      fade: FP_CROSSFADE_S,
    });
  }

  private resolve(base: string): string {
    const variants = FP_VARIANT_CLIPS[base];
    if (!variants || !variants.includes(this.variant)) return base;
    const name = `${base}@${this.variant}`;
    return !this.names || this.names.has(name) ? name : base;
  }

  private play(
    action: FpAction,
    key: string,
    mode: string,
    p: Pick<FpPlayback, 'loop' | 'timeScale' | 'time' | 'scrub' | 'fade'>,
  ): void {
    this.playClip(FP_ACTION_CLIPS[action], key, mode, p);
  }

  private playClip(
    base: string,
    key: string,
    mode: string,
    p: Pick<FpPlayback, 'loop' | 'timeScale' | 'time' | 'scrub' | 'fade'>,
  ): void {
    const out = this.playback;
    if (key !== this.key) {
      this.key = key;
      out.serial++;
    }
    out.base = base;
    out.clip = this.resolve(base);
    out.loop = p.loop;
    out.timeScale = p.timeScale;
    out.time = p.time;
    out.scrub = p.scrub;
    out.fade = p.fade;
    out.mode = mode;
  }
}
