/**
 * Seated riders (E-08b, ADR 0012 S-19: `ActorDef.mount`): a character is parented to a
 * seat socket (the horse's saddle) and holds a seated pose. No riding clip exists yet, so
 * the pose is procedural on top of the standing idle (breathing and head stay alive):
 * thighs forward and round the barrel, shins down to the stirrups, forearms forward to
 * the reins. A riding clip appended to the contract replaces the hold later.
 *
 * Socket convention: origin on the seat surface, +Y up, +Z the horse's forward. The rider's
 * hip joints sit `hipLift` above the surface.
 */
import { Vector3, type Object3D } from 'three/webgpu';
import type { AnimatedCharacter, AnimOverride } from './character';
import { applyHold, armSegments, legSegments, type LimbHold, type LimbSet } from './pose';
import { RiderMotion } from './rider-motion';

/** Seated hold, model space, left side (the right mirrors x). */
export const RIDE_HOLD: { legs: LimbHold; arms: LimbHold } = {
  legs: { upper: [0.36, -0.55, 0.75], lower: [0.1, -0.97, -0.15] },
  arms: { upper: [0.12, -0.92, 0.36], lower: [-0.15, -0.32, 0.93] },
};

const FADE_SECONDS = 0.25;
const tmp = new Vector3();

export class SeatedPose implements AnimOverride {
  readonly kind = 'seat';
  readonly suspendsLocomotion = false;
  readonly suspendsFootIk = true;
  weight = 0;
  /** The trunk's lean with the horse (E-15); drive it with `motion.drive`. */
  readonly motion = new RiderMotion();
  private legs: LimbSet | null = null;
  private arms: LimbSet | null = null;

  constructor(readonly hold = RIDE_HOLD) {}

  bindTo(ch: AnimatedCharacter): void {
    this.legs = legSegments(ch.model);
    this.arms = armSegments(ch.model);
  }

  update(ch: AnimatedCharacter, dt: number): void {
    this.weight = Math.min(1, this.weight + dt / FADE_SECONDS);
    // A seated man idles: locomotion stays on its idle rung.
    ch.params.speed = 0;
    ch.params.vx = 0;
    ch.params.vz = 0;
    this.motion.step(dt);
  }

  dispose(ch: AnimatedCharacter): void {
    this.motion.release(ch.model);
  }

  afterPose(ch: AnimatedCharacter): void {
    ch.root.updateWorldMatrix(true, true);
    this.motion.apply(ch.model, this.weight);
    ch.root.updateWorldMatrix(true, true);
    if (this.legs) applyHold(this.legs, this.hold.legs, ch.model, this.weight);
    if (this.arms) applyHold(this.arms, this.hold.arms, ch.model, this.weight);
  }
}

/** Height of the rig's hip joint over its feet in the bind pose, m. */
export function hipHeight(ch: AnimatedCharacter): number {
  const hips = ch.asset.template.getObjectByName('Hips');
  if (!hips) return 0.95;
  ch.asset.template.updateMatrixWorld(true);
  return hips.getWorldPosition(tmp).y;
}

export interface SeatOptions {
  /** Hip joints above the seat surface, m. */
  hipLift?: number;
  /** Rider yaw in the socket, radians (0 = facing the socket's +Z). */
  yaw?: number;
}

/**
 * Seats `ch` on `socket` with the seated hold. Returns the stand-down: the character goes
 * back under its old parent with locomotion, at its last world position.
 */
export function seatCharacter(
  ch: AnimatedCharacter,
  socket: Object3D,
  options: SeatOptions = {},
): () => void {
  const parent = ch.root.parent;
  const pose = new SeatedPose();
  pose.bindTo(ch);
  ch.setOverride(pose);
  ch.footIk?.reset();
  ch.seat = {
    parent: socket,
    offset: { x: 0, y: (options.hipLift ?? 0.1) - hipHeight(ch), z: 0 },
    yaw: options.yaw ?? 0,
  };
  return () => {
    if (ch.activeOverride === pose) ch.setOverride(null);
    ch.seat = null;
    if (parent) parent.attach(ch.root);
    else ch.root.removeFromParent();
  };
}
