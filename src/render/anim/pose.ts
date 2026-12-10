/**
 * Procedural pose helpers for holds without clips (placeholder carry grip, seated rider):
 * a bone is turned so the segment to its child points along a model-space direction. Works
 * whatever the bones' local axes are, so it needs no per-rig tables.
 */
import { Quaternion, Vector3, type Object3D } from 'three/webgpu';

const cur = new Vector3();
const want = new Vector3();
const a = new Vector3();
const b = new Vector3();
const delta = new Quaternion();
const parentQ = new Quaternion();
const modelQ = new Quaternion();
const ident = new Quaternion();

/** A limb segment: the bone that turns and the child joint it points at. */
export interface Segment {
  bone: Object3D;
  child: Object3D;
}

/** The segment from `bone` to `child` by name, or null when the rig lacks either. */
export function segment(root: Object3D, bone: string, child: string): Segment | null {
  const s = root.getObjectByName(bone);
  const c = root.getObjectByName(child);
  return s && c ? { bone: s, child: c } : null;
}

/**
 * Turns `seg.bone` so the segment points along `dir` (model space of `model`, unit
 * length), blended by `weight` (0 = the clip's pose, 1 = fully aimed). World matrices of
 * the model must be current; the bone's subtree is refreshed afterwards.
 */
export function aimSegment(seg: Segment, dir: Vector3, model: Object3D, weight: number): void {
  if (weight <= 0) return;
  const bone = seg.bone;
  const parent = bone.parent;
  if (!parent) return;
  a.setFromMatrixPosition(bone.matrixWorld);
  b.setFromMatrixPosition(seg.child.matrixWorld);
  cur.subVectors(b, a);
  if (cur.lengthSq() < 1e-10) return;
  cur.normalize();
  model.getWorldQuaternion(modelQ);
  want.copy(dir).applyQuaternion(modelQ).normalize();
  delta.setFromUnitVectors(cur, want);
  if (weight < 1) delta.slerpQuaternions(ident, delta, weight);
  // new local = parentWorld^-1 * delta * parentWorld * local
  parent.getWorldQuaternion(parentQ);
  bone.quaternion.premultiply(parentQ).premultiply(delta).premultiply(parentQ.invert());
  bone.updateMatrixWorld(true);
}

/** Angle between the segment and `dir` (model space), degrees (tests, debug). */
export function segmentError(seg: Segment, dir: Vector3, model: Object3D): number {
  a.setFromMatrixPosition(seg.bone.matrixWorld);
  b.setFromMatrixPosition(seg.child.matrixWorld);
  cur.subVectors(b, a).normalize();
  model.getWorldQuaternion(modelQ);
  want.copy(dir).applyQuaternion(modelQ).normalize();
  return (Math.acos(Math.min(1, Math.max(-1, cur.dot(want)))) * 180) / Math.PI;
}

/** Left and right arm or leg segments of a Mixamo-named rig. */
export interface LimbSet {
  upper: [Segment, Segment];
  lower: [Segment, Segment];
}

export function armSegments(root: Object3D): LimbSet | null {
  const lu = segment(root, 'LeftArm', 'LeftForeArm');
  const ru = segment(root, 'RightArm', 'RightForeArm');
  const ll = segment(root, 'LeftForeArm', 'LeftHand');
  const rl = segment(root, 'RightForeArm', 'RightHand');
  return lu && ru && ll && rl ? { upper: [lu, ru], lower: [ll, rl] } : null;
}

export function legSegments(root: Object3D): LimbSet | null {
  const lu = segment(root, 'LeftUpLeg', 'LeftLeg');
  const ru = segment(root, 'RightUpLeg', 'RightLeg');
  const ll = segment(root, 'LeftLeg', 'LeftFoot');
  const rl = segment(root, 'RightLeg', 'RightFoot');
  return lu && ru && ll && rl ? { upper: [lu, ru], lower: [ll, rl] } : null;
}

/** Model-space limb directions for the left side; the right side mirrors x. */
export interface LimbHold {
  upper: readonly [number, number, number];
  lower: readonly [number, number, number];
}

const dirTmp = new Vector3();

/** Aims both sides of a limb set at a hold (left as given, right mirrored). */
export function applyHold(limbs: LimbSet, hold: LimbHold, model: Object3D, weight: number): void {
  for (let side = 0; side < 2; side++) {
    const m = side === 0 ? 1 : -1;
    dirTmp.set(hold.upper[0] * m, hold.upper[1], hold.upper[2]).normalize();
    aimSegment(limbs.upper[side as 0 | 1], dirTmp, model, weight);
    dirTmp.set(hold.lower[0] * m, hold.lower[1], hold.lower[2]).normalize();
    aimSegment(limbs.lower[side as 0 | 1], dirTmp, model, weight);
  }
}
