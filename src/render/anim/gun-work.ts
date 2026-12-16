/**
 * Arms at the gun (gun-drill-spec section 4, code only): the crew's locomotion clips only stand and
 * walk, so a man at his work gets his arms from this layer, on top of the clip pose and the body lean
 * the dressed view already gives (`gunLean`). Sponge: both hands on the staff, turning it. Ram: two
 * pumps. Vent: the thumb of the right hand up. Prime: hands at the chest with the horn. Aim: a hand
 * on the trail. Fire: the right arm out with the linstock, the left over the ear once it goes. Push:
 * both hands on the spokes. The pose eases between actions (about a tenth of a second) so a change of
 * action never snaps, and eases out when the work ends.
 *
 * Shoulder out is positive away from the body on both sides (the right bone takes the sign). Model axes (as life.ts): +Z forward, +Y up, +X the character's left; a negative turn about X lifts an
 * arm forward, and bends a forearm forward and up. Runs after the mixer and the life layer, on local
 * bone transforms only; a few quaternion products a man, nothing past LOD2.
 */
import type { Object3D } from 'three/webgpu';
import { turnBoneEuler } from './model-space';

/** Seconds the pose takes to follow a new target (a time constant). */
export const WORK_EASE_S = 0.12;
/** Touch-off moment of a firing man, s (gun-tuning `TOUCH_OFF_AT`; duplicated so render stays free of gameplay). */
const TOUCH_OFF = 0.3;

/** The arm angles of one pose, radians: shoulder lift (negative raises), shoulder out, elbow bend (negative folds forward). */
export interface ArmPose {
  liftL: number;
  outL: number;
  elbowL: number;
  liftR: number;
  outR: number;
  elbowR: number;
}

/** All arms at rest; the starting value of a pose. */
const REST: ArmPose = { liftL: 0, outL: 0, elbowL: 0, liftR: 0, outR: 0, elbowR: 0 };

/** Writes a pose; no object is made (this runs for every man at a gun, every frame). */
function put(
  o: ArmPose,
  liftL: number,
  outL: number,
  elbowL: number,
  liftR: number,
  outR: number,
  elbowR: number,
): void {
  o.liftL = liftL;
  o.outL = outL;
  o.elbowL = elbowL;
  o.liftR = liftR;
  o.outR = outR;
  o.elbowR = elbowR;
}

/**
 * The target arm pose for a crew action `t` seconds into it; false for an action with none (the arms
 * are left to the clip). `out` is written, never allocated.
 */
export function gunArmPose(action: string, t: number, out: ArmPose): boolean {
  switch (action) {
    case 'gun-sponge': {
      const turn = Math.sin(t * 5.2);
      put(out, -0.95, -0.12, -0.55, -0.95 + 0.06 * turn, -0.12 + 0.12 * turn, -0.55 - 0.18 * turn);
      return true;
    }
    case 'gun-ram': {
      const pump = Math.max(0, Math.sin(t * 2.86));
      put(
        out,
        -0.8 - 0.35 * pump,
        -0.1,
        -0.7 + 0.45 * pump,
        -0.8 - 0.35 * pump,
        -0.1,
        -0.7 + 0.45 * pump,
      );
      return true;
    }
    case 'gun-vent':
      put(out, -0.2, 0, -0.2, -1.0, -0.1, -1.25);
      return true;
    case 'gun-prime': {
      const tap = Math.sin(t * 3);
      put(out, -0.75, -0.15, -1.0, -0.8 - 0.05 * tap, -0.15, -1.0);
      return true;
    }
    case 'gun-aim':
      put(out, -0.55, -0.25, -0.6, -0.3, -0.1, -0.5);
      return true;
    case 'gun-fire':
      if (t < TOUCH_OFF + 0.15) put(out, -0.15, 0, 0, -1.3, 0.2, -0.25);
      // After the touch-off: the match arm drops back and the other hand goes to the ear.
      else put(out, -1.15, -0.45, -1.75, -0.5, 0, -0.6);
      return true;
    case 'gun-push':
      put(out, -0.9, -0.1, -0.3, -0.9, -0.1, -0.3);
      return true;
    default:
      return false;
  }
}

export class GunWork {
  /** The pose now (eased). */
  readonly pose: ArmPose = { ...REST };
  private readonly target: ArmPose = { ...REST };
  private bones: {
    armL: Object3D | null;
    armR: Object3D | null;
    foreL: Object3D | null;
    foreR: Object3D | null;
  } | null = null;

  /** True while any part of the pose is off rest (the layer has work to do). */
  get active(): boolean {
    const p = this.pose;
    return Math.abs(p.liftL) + Math.abs(p.liftR) + Math.abs(p.elbowL) + Math.abs(p.elbowR) > 0.004;
  }

  /**
   * Eases toward the action's pose (or rest when `action` is empty) and turns the arm bones by it.
   * `model` is the character's rig root. Call after the mixer and the life layer.
   */
  apply(model: Object3D, dt: number, action: string | null, t: number): void {
    const has = action !== null && gunArmPose(action, t, this.target);
    if (!has) put(this.target, 0, 0, 0, 0, 0, 0);
    const k = dt <= 0 ? 1 : 1 - Math.exp(-dt / WORK_EASE_S);
    const p = this.pose;
    const g = this.target;
    // Named fields, not a keyed loop: a keyed store of a double allocates a number every time.
    p.liftL += (g.liftL - p.liftL) * k;
    p.outL += (g.outL - p.outL) * k;
    p.elbowL += (g.elbowL - p.elbowL) * k;
    p.liftR += (g.liftR - p.liftR) * k;
    p.outR += (g.outR - p.outR) * k;
    p.elbowR += (g.elbowR - p.elbowR) * k;
    if (!this.active) return;
    const b = (this.bones ??= {
      armL: model.getObjectByName('LeftArm') ?? null,
      armR: model.getObjectByName('RightArm') ?? null,
      foreL: model.getObjectByName('LeftForeArm') ?? null,
      foreR: model.getObjectByName('RightForeArm') ?? null,
    });
    if (b.armL) turnBoneEuler(b.armL, model, p.liftL, 0, p.outL, 'ZYX');
    if (b.armR) turnBoneEuler(b.armR, model, p.liftR, 0, -p.outR, 'ZYX');
    if (b.foreL) turnBoneEuler(b.foreL, model, p.elbowL, 0, 0, 'ZYX');
    if (b.foreR) turnBoneEuler(b.foreR, model, p.elbowR, 0, 0, 'ZYX');
  }
}
