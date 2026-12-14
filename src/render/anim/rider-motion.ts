/**
 * Secondary motion for a seated rider (E-15): the clip or the hold gives the seat, this layer
 * leans the trunk with the horse. Forward in a two-point lean as the pace rises (a canter or
 * gallop), into the turn (the trunk rolls toward the inside, an upright seat over a banking
 * horse reads as stiff), and a small rock at the stride when the horse is going. Smoothed, so a
 * halt or a change of gait eases in and out. Pure over an injected bone set and applied in
 * model space, so it works whatever the rig's local axes are.
 */
import { Quaternion, Vector3, type Object3D } from 'three/webgpu';

/** Peak trunk pitch forward at a gallop, rad. */
export const LEAN_FORWARD = 0.2;
/** Trunk roll per rad/s of turn rate, rad, and its cap. */
export const LEAN_ROLL_PER_TURN = 0.18;
export const LEAN_ROLL_MAX = 0.2;
/** The stride rock's peak, rad, at full pace. */
export const ROCK = 0.025;
/** The lean eases toward its target with this time constant, s. */
const EASE_SECONDS = 0.35;

const Z_FORWARD = new Vector3(0, 0, 1);
const X_RIGHT = new Vector3(1, 0, 0);
const parentQ = new Quaternion();
const modelQ = new Quaternion();
const rot = new Quaternion();
const axis = new Vector3();

/** Rotates `bone` by `angle` about a model-space `about` axis (unit), whatever its local axes are. */
export function rotateBoneModel(
  bone: Object3D,
  about: Vector3,
  angle: number,
  model: Object3D,
): void {
  const parent = bone.parent;
  if (!parent || angle === 0) return;
  model.getWorldQuaternion(modelQ);
  axis.copy(about).applyQuaternion(modelQ);
  rot.setFromAxisAngle(axis, angle);
  parent.getWorldQuaternion(parentQ);
  bone.quaternion.premultiply(parentQ).premultiply(rot).premultiply(parentQ.invert());
  bone.updateMatrixWorld(true);
}

/**
 * What this layer last did to a bone. The animation mixer only writes a property when the clip's
 * value changed since its last write, so a held pose leaves the bone as it was after our turn: the
 * next frame must start from the bone as the clip left it, not stack another lean on the last.
 */
interface Applied {
  base: Quaternion;
  applied: Quaternion;
}

export class RiderMotion {
  private readonly applied = new WeakMap<Object3D, Applied>();
  /** Smoothed trunk pitch (+ forward), roll (+ toward the rider's left) and stride rock, rad. */
  pitch = 0;
  roll = 0;
  rock = 0;
  private pacing = 0;
  private turn = 0;
  private phase = 0;
  private strides = 0;

  /**
   * The horse's state this frame: `pace` 0 (halt) to 1 (gallop), `turnRate` rad/s (+ turning
   * left), `strideRate` strides a second.
   */
  drive(pace: number, turnRate: number, strideRate: number): void {
    this.pacing = Math.min(1, Math.max(0, pace));
    this.turn = turnRate;
    this.strides = Math.max(0, strideRate);
  }

  /** Eases the lean toward the driven state. */
  step(dt: number): void {
    const k = 1 - Math.exp(-dt / EASE_SECONDS);
    const roll = Math.max(-LEAN_ROLL_MAX, Math.min(LEAN_ROLL_MAX, this.turn * LEAN_ROLL_PER_TURN));
    this.pitch += (LEAN_FORWARD * this.pacing - this.pitch) * k;
    this.roll += (roll * Math.min(1, this.pacing * 2) - this.roll) * k;
    this.phase = (this.phase + dt * this.strides * Math.PI * 2) % (Math.PI * 2);
    this.rock += (ROCK * this.pacing * Math.sin(this.phase) - this.rock) * Math.min(1, k * 4);
  }

  /** Leans the trunk bones (the hips' chain, named per rig) by the smoothed state, weight 0..1. */
  apply(model: Object3D, weight: number): void {
    if (weight <= 0) return;
    const spine = model.getObjectByName('Spine');
    const upper = model.getObjectByName('Spine1');
    model.updateWorldMatrix(true, true);
    // The lean is shared between the two lower trunk bones; the head stays level via the neck.
    const bones = [spine, upper].filter((b): b is Object3D => !!b);
    if (bones.length === 0) return;
    const share = 1 / bones.length;
    for (const bone of bones) {
      this.restore(bone);
      const state = this.applied.get(bone) ?? { base: new Quaternion(), applied: new Quaternion() };
      state.base.copy(bone.quaternion);
      rotateBoneModel(bone, X_RIGHT, (this.pitch + this.rock) * share * weight, model);
      rotateBoneModel(bone, Z_FORWARD, -this.roll * share * weight, model);
      state.applied.copy(bone.quaternion);
      this.applied.set(bone, state);
    }
  }

  /** Puts a bone back as the clip left it when our last turn is still on it. */
  private restore(bone: Object3D): void {
    const state = this.applied.get(bone);
    if (state && bone.quaternion.equals(state.applied)) bone.quaternion.copy(state.base);
  }

  /** Takes the lean off the trunk (the rider steps down or the pose ends). */
  release(model: Object3D): void {
    for (const name of ['Spine', 'Spine1']) {
      const bone = model.getObjectByName(name);
      if (bone) this.restore(bone);
    }
  }
}
