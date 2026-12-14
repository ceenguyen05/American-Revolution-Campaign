/**
 * The pose clip set (ART-10b `anim/loco_pose`): seated riders, rowers, boat passengers and the
 * heat collapse. These clips are not on any speed ladder; they are played by name through an
 * `AnimOverride` that takes the body from locomotion (it fades locomotion out and foot IK off)
 * and cross-fades between its own clips.
 *
 * Placement (clip frames are authored for these roots, see the contract's `does` text):
 * - `ride_seat_*`: root at the horse's saddle seat, facing the horse nose. The horse view's seat
 *   socket is already turned to the horse, so the rider's yaw in it is 0.
 * - `row_stroke` / `sit_boat_idle`: root at the thwart seat, facing aft.
 * - `collapse_heat` / `lie_heat`: root on the ground under the pelvis.
 *
 * Rates: riding clips run at `clipDuration * strideRate` (the horse sim's strides per second;
 * one cycle is one stride), `row_stroke` at `2.4 / strokeSeconds`.
 */
import {
  LoopOnce,
  LoopRepeat,
  type AnimationAction,
  type Object3D,
  type WebGPURenderer,
} from 'three/webgpu';
import { getPackLoader, type PackLoader } from '../../core/assets/pack-loader';
import { log } from '../../core/log';
import { loadAnimSet, type AnimSet } from './assets';
import type { AnimatedCharacter, AnimOverride } from './character';
import { RiderMotion } from './rider-motion';

export const POSE_SET = 'loco_pose';

/** The clips of the set, by name (mission data and drivers use these names). */
export const POSE_CLIPS = [
  'ride_seat_idle',
  'ride_seat_gait',
  'ride_seat_gallop',
  'row_stroke',
  'sit_boat_idle',
  'collapse_heat',
  'lie_heat',
] as const;
export type PoseClipName = (typeof POSE_CLIPS)[number];

/** Clips that play once and hold their last frame; every other pose clip loops. */
const ONE_SHOT: ReadonlySet<string> = new Set(['collapse_heat']);

/** Length of one `row_stroke` at its authored 25 strokes a minute, s. */
export const ROW_STROKE_SECONDS = 2.4;

/** Cross-fade between pose clips, s. */
const FADE_SECONDS = 0.25;

/** The behavior name mission data uses to put a man down with the heat (M20). */
export const COLLAPSE_BEHAVIOR = 'collapse-heat';

/** True when this build's packs hold the pose set (synchronous, request-free). */
export function poseSetAvailable(packs: PackLoader = getPackLoader()): boolean {
  return packs.has(`anim/${POSE_SET}`);
}

const loads = new WeakMap<PackLoader, Promise<AnimSet | null>>();

/**
 * Loads the pose set once per pack loader. Resolves null (logged) when the build has no such
 * set or it fails, so a missing file costs only the poses.
 */
export function loadPoseSet(
  renderer: WebGPURenderer,
  packs: PackLoader = getPackLoader(),
): Promise<AnimSet | null> {
  let p = loads.get(packs);
  if (!p) {
    p = poseSetAvailable(packs)
      ? loadAnimSet(renderer, POSE_SET, packs).catch((error: unknown) => {
          log.warn('pose clips unavailable', error);
          return null;
        })
      : Promise.resolve(null);
    loads.set(packs, p);
  }
  return p;
}

/** `row_stroke` rate for a stroke of `strokeSeconds`. */
export function rowTimeScale(strokeSeconds: number): number {
  return strokeSeconds > 0 ? ROW_STROKE_SECONDS / strokeSeconds : 1;
}

/** Riding clip rate: one cycle per stride, `strideRate` strides a second. */
export function rideTimeScale(clipDuration: number, strideRate: number): number {
  return clipDuration * Math.max(0, strideRate);
}

export interface PlayOptions {
  /** Playback rate multiplier (default 1). */
  timeScale?: number;
  /** Clip to cross-fade into when a one-shot ends (`collapse_heat` -> `lie_heat`). */
  then?: string;
  /** Skip the cross-fade (spawn, tests). */
  snap?: boolean;
}

interface Layer {
  action: AnimationAction;
  time: number;
  weight: number;
  rate: number;
  once: boolean;
  then: string | null;
}

/**
 * Plays pose clips by name on one character. Suspends locomotion and foot IK while it is the
 * active override (`ch.setOverride`), so a stance clip never blends with a pose.
 */
export class PoseClips implements AnimOverride {
  readonly kind: string = 'pose';
  readonly suspendsLocomotion = true;
  readonly suspendsFootIk = true;
  /** Clip the character is playing now (target of the fade), or null. */
  current: string | null = null;
  private readonly layers = new Map<string, Layer>();

  constructor(readonly set: AnimSet) {}

  /** The clip's length in seconds, 0 for an unknown name. */
  duration(name: string): number {
    return this.set.clips.get(name)?.duration ?? 0;
  }

  /**
   * Plays `name`. Calling it again with the clip already current only updates its rate, so a
   * driver may call it every frame. An unknown name is ignored (returns false).
   */
  play(ch: AnimatedCharacter, name: string, options: PlayOptions = {}): boolean {
    ch.addClips(this.set.clips);
    let layer = this.layers.get(name);
    if (!layer) {
      const action = ch.action(name);
      if (!action) return false;
      action.setLoop(ONE_SHOT.has(name) ? LoopOnce : LoopRepeat, Infinity);
      action.clampWhenFinished = true;
      action.timeScale = 0; // time is set by update()
      action.setEffectiveWeight(0);
      action.play();
      layer = { action, time: 0, weight: 0, rate: 1, once: ONE_SHOT.has(name), then: null };
      this.layers.set(name, layer);
    }
    layer.rate = options.timeScale ?? 1;
    layer.then = options.then ?? null;
    if (this.current !== name) {
      if (this.current && options.snap) this.layers.get(this.current)!.weight = 0;
      layer.time = 0;
      this.current = name;
      if (options.snap) layer.weight = 1;
    }
    return true;
  }

  update(ch: AnimatedCharacter, dt: number): void {
    const step = dt / FADE_SECONDS;
    for (const [name, l] of this.layers) {
      const target = name === this.current ? 1 : 0;
      // `>=`: the current clip at full weight stays there (a strict `>` made it dip by one step
      // every other frame).
      l.weight =
        target >= l.weight ? Math.min(target, l.weight + step) : Math.max(0, l.weight - step);
      if (l.weight > 0) {
        const dur = l.action.getClip().duration;
        l.time += dt * l.rate;
        if (l.once) l.time = Math.min(l.time, dur);
        else if (dur > 0) l.time %= dur;
        l.action.time = l.time;
      }
      l.action.setEffectiveWeight(l.weight);
    }
    const cur = this.current ? this.layers.get(this.current) : undefined;
    if (cur?.once && cur.then && cur.time >= cur.action.getClip().duration) {
      this.play(ch, cur.then);
    }
    // A man in a pose idles: locomotion stays on its idle rung and the turn stays put.
    ch.params.speed = 0;
    ch.params.vx = 0;
    ch.params.vz = 0;
  }

  /** Seconds into the current clip (tests, debug). */
  get time(): number {
    return this.current ? (this.layers.get(this.current)?.time ?? 0) : 0;
  }

  /** True when the current clip is a one-shot that has reached its last frame. */
  get finished(): boolean {
    const cur = this.current ? this.layers.get(this.current) : undefined;
    return !!cur && cur.once && cur.time >= cur.action.getClip().duration;
  }

  dispose(): void {
    for (const l of this.layers.values()) {
      l.action.setEffectiveWeight(0);
      l.action.stop();
    }
    this.layers.clear();
    this.current = null;
  }
}

/** Mounted rider: idle at a halt, `ride_seat_gait` through the walk, trot and canter, `ride_seat_gallop` at the gallop. */
export class RidePose extends PoseClips {
  override readonly kind = 'ride';
  /** The trunk's lean with the horse (E-15). */
  readonly motion = new RiderMotion();

  override update(ch: AnimatedCharacter, dt: number): void {
    super.update(ch, dt);
    this.motion.step(dt);
  }

  afterPose(ch: AnimatedCharacter): void {
    this.motion.apply(ch.model, 1);
  }

  override dispose(ch?: AnimatedCharacter): void {
    super.dispose();
    if (ch) this.motion.release(ch.model);
  }

  /**
   * Picks the clip for the horse's state and sets its rate. `strideRate` is the horse sim's
   * strides per second; `gallop` is true in the gallop gait; `halted` below walking pace.
   */
  drive(
    ch: AnimatedCharacter,
    strideRate: number,
    gallop: boolean,
    halted: boolean,
    turnRate = 0,
  ): void {
    this.motion.drive(halted ? 0 : gallop ? 1 : 0.45, turnRate, halted ? 0 : strideRate);
    if (halted) {
      this.play(ch, 'ride_seat_idle');
      return;
    }
    const name = gallop ? 'ride_seat_gallop' : 'ride_seat_gait';
    this.play(ch, name, { timeScale: rideTimeScale(this.duration(name), strideRate) });
  }
}

export interface RiderHandle {
  ride: RidePose;
  /** Takes the rider off: back under his old parent with locomotion. */
  stand(): void;
}

/**
 * Seats `ch` on a horse's saddle socket with the authored riding clips (root at the seat,
 * yaw 0 in a socket that already faces the horse). Drive it each frame with `ride.drive`.
 */
export function seatRider(ch: AnimatedCharacter, socket: Object3D, set: AnimSet): RiderHandle {
  const parent = ch.root.parent;
  const ride = new RidePose(set);
  ride.play(ch, 'ride_seat_idle', { snap: true });
  ch.setOverride(ride);
  ch.footIk?.reset();
  ch.seat = { parent: socket, offset: { x: 0, y: 0, z: 0 }, yaw: 0 };
  return {
    ride,
    stand() {
      if (ch.activeOverride === ride) ch.setOverride(null);
      ch.seat = null;
      if (parent) parent.attach(ch.root);
      else ch.root.removeFromParent();
    },
  };
}

/**
 * Plays the M20 heat collapse on `ch`: `collapse_heat` once, then `lie_heat` on a loop. The
 * clips are one plain unit-agnostic pose with no costume or group cue. Returns the override
 * (clear it with `ch.setOverride(null)` to stand the man up again).
 */
export function collapseHeat(
  ch: AnimatedCharacter,
  set: AnimSet,
  snap = false,
  lying = false,
): PoseClips {
  const pose = new PoseClips(set);
  // `lying`: a man who starts the mission down skips the fall and lies at once.
  if (lying) pose.play(ch, 'lie_heat', { snap: true });
  else pose.play(ch, 'collapse_heat', { then: 'lie_heat', snap });
  ch.setOverride(pose);
  return pose;
}
