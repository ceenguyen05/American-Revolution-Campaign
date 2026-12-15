/**
 * Bone maths in a character's model space (+Z forward, +Y up, +X the character's left), worked
 * from the local transforms alone: no matrix is refreshed, so a procedural layer costs a few
 * quaternion products per bone (the renderer updates the matrices anyway before it draws).
 */
import { Euler, Quaternion, Vector3, type EulerOrder, type Object3D } from 'three/webgpu';

const P = new Quaternion();
const Pinv = new Quaternion();
const turn = new Quaternion();
const axis = new Vector3();
const a = new Vector3();
const b = new Vector3();
const c = new Vector3();
const mid = new Vector3();
const end = new Vector3();
const dir = new Vector3();
const bend = new Vector3();
const from = new Vector3();
const to = new Vector3();
const delta = new Quaternion();
const ident = new Quaternion();

/** `bone`'s position in the space of `model`. */
export function modelPosition(bone: Object3D, model: Object3D, out: Vector3): Vector3 {
  out.copy(bone.position);
  for (let o = bone.parent; o && o !== model; o = o.parent)
    out.multiply(o.scale).applyQuaternion(o.quaternion).add(o.position);
  return out;
}

/** The orientation of `bone`'s parent in the space of `model`. */
function parentOrientation(bone: Object3D, model: Object3D, out: Quaternion): Quaternion {
  out.identity();
  for (let o = bone.parent; o && o !== model; o = o.parent) out.premultiply(o.quaternion);
  return out;
}

/** Applies a rotation given in model space to one bone (its children follow). */
export function rotateInModel(bone: Object3D, model: Object3D, q: Quaternion): void {
  parentOrientation(bone, model, P);
  Pinv.copy(P).invert();
  // One write (each `premultiply` on the bone's own quaternion fires its change callback).
  R.copy(bone.quaternion).premultiply(P).premultiply(q).premultiply(Pinv);
  bone.quaternion.copy(R);
}

const R = new Quaternion();
const eul = new Euler();
const eq = new Quaternion();

/**
 * Turns a bone by up to three model-axis angles in one go. `order` 'XYZ' applies Y first then X
 * (R = Rx * Ry * Rz), 'ZYX' applies X first then Z, as the order names the product left to right.
 */
export function turnBoneEuler(
  bone: Object3D,
  model: Object3D,
  x: number,
  y: number,
  z: number,
  order: EulerOrder = 'XYZ',
): void {
  if (x === 0 && y === 0 && z === 0) return;
  rotateInModel(bone, model, eq.setFromEuler(eul.set(x, y, z, order)));
}

/** Turns a bone by `angle` radians about a model axis. */
export function turnBone(
  bone: Object3D,
  model: Object3D,
  x: number,
  y: number,
  z: number,
  angle: number,
): void {
  if (angle === 0) return;
  rotateInModel(bone, model, turn.setFromAxisAngle(axis.set(x, y, z), angle));
}

/**
 * Two-bone IK with a chosen elbow side: moves `hand` toward `target` (model space), the elbow
 * bending toward `pole` (a direction), blended by `weight`. Out of reach targets are clamped.
 */
export function reach(
  upper: Object3D,
  lower: Object3D,
  hand: Object3D,
  model: Object3D,
  target: Vector3,
  pole: Vector3,
  weight: number,
): void {
  if (weight <= 0.001) return;
  modelPosition(upper, model, a);
  modelPosition(lower, model, b);
  modelPosition(hand, model, c);
  const l1 = a.distanceTo(b);
  const l2 = b.distanceTo(c);
  dir.subVectors(target, a);
  const raw = dir.length();
  if (raw < 1e-4 || l1 < 1e-4 || l2 < 1e-4) return;
  dir.divideScalar(raw);
  const d = Math.min(l1 + l2 - 1e-3, Math.max(Math.abs(l1 - l2) + 1e-3, raw));
  bend.copy(pole).addScaledVector(dir, -pole.dot(dir));
  if (bend.lengthSq() < 1e-6) bend.set(0, -1, 0).addScaledVector(dir, dir.y);
  bend.normalize();
  const cosA = Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  mid
    .copy(a)
    .addScaledVector(dir, l1 * cosA)
    .addScaledVector(bend, l1 * Math.sqrt(1 - cosA * cosA));
  end.copy(a).addScaledVector(dir, d);
  delta.setFromUnitVectors(from.subVectors(b, a).normalize(), to.subVectors(mid, a).normalize());
  if (weight < 1) delta.slerp(ident, 1 - weight);
  rotateInModel(upper, model, delta);
  modelPosition(lower, model, b);
  modelPosition(hand, model, c);
  // The forearm aims at the blended end point, from wherever the elbow now is.
  end.lerp(c, 1 - weight);
  delta.setFromUnitVectors(from.subVectors(c, b).normalize(), to.subVectors(end, b).normalize());
  rotateInModel(lower, model, delta);
}
