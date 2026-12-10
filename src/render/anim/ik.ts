/**
 * Two-bone analytic IK (ADR 0005 §9) and the foot-placement pass built on it. The solve
 * keeps both bone lengths, bends in the plane of the animated pose (so knees bend the way
 * the clip bent them) and clamps targets that are out of reach. The foot pass drops the
 * pelvis to the lower foot and lifts each foot onto the ground under it, keeping the
 * foot's animated world rotation.
 */
import { Quaternion, Vector3, type Object3D } from 'three/webgpu';

const EPS = 1e-5;

/**
 * Solves a chain a-b-c (root, mid joint, end) toward `target`. Writes the new mid joint
 * and end positions; returns false when the target was out of reach (clamped).
 */
export function solveTwoBone(
  a: Vector3,
  b: Vector3,
  c: Vector3,
  target: Vector3,
  outMid: Vector3,
  outEnd: Vector3,
): boolean {
  const l1 = a.distanceTo(b);
  const l2 = b.distanceTo(c);
  const dir = _v0.subVectors(target, a);
  const rawD = dir.length();
  const minD = Math.abs(l1 - l2) + 1e-4;
  const maxD = l1 + l2 - 1e-4;
  const d = Math.min(maxD, Math.max(minD, rawD));
  const n = rawD > EPS ? dir.multiplyScalar(1 / rawD) : _v0.subVectors(b, a).normalize();
  // Bend direction: the current mid joint's offset from the root-target line.
  const ab = _v1.subVectors(b, a);
  const pole = _v2.copy(ab).addScaledVector(n, -ab.dot(n));
  if (pole.lengthSq() < EPS * EPS) {
    pole.set(0, 0, 1).addScaledVector(n, -n.z);
    if (pole.lengthSq() < EPS * EPS) pole.set(1, 0, 0).addScaledVector(n, -n.x);
  }
  pole.normalize();
  const cosA = Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  const sinA = Math.sqrt(1 - cosA * cosA);
  outMid
    .copy(a)
    .addScaledVector(n, l1 * cosA)
    .addScaledVector(pole, l1 * sinA);
  outEnd.copy(a).addScaledVector(n, d);
  return rawD >= minD && rawD <= maxD;
}

const _v0 = new Vector3();
const _v1 = new Vector3();
const _v2 = new Vector3();
const _a = new Vector3();
const _b = new Vector3();
const _c = new Vector3();
const _mid = new Vector3();
const _end = new Vector3();
const _q = new Quaternion();
const _qw = new Quaternion();
const _qp = new Quaternion();
const _qFoot = new Quaternion();
const _u = new Vector3();
const _w = new Vector3();
const _p = new Vector3();
const _s = new Vector3();

// World transforms read straight from matrixWorld (callers keep the chain current), so no
// call walks up the parent chain the way getWorldPosition() does.
const wpos = (o: Object3D, out: Vector3): Vector3 => out.setFromMatrixPosition(o.matrixWorld);
const wquat = (o: Object3D, out: Quaternion): Quaternion => {
  o.matrixWorld.decompose(_p, out, _s);
  return out;
};

/** Rotates `bone` in world space by `delta` (keeps its parent), then refreshes its subtree. */
function rotateWorld(bone: Object3D, delta: Quaternion): void {
  wquat(bone, _qw).premultiply(delta);
  if (bone.parent) _qw.premultiply(wquat(bone.parent, _qp).invert());
  bone.quaternion.copy(_qw);
  bone.updateMatrixWorld(true);
}

/**
 * Poses a three-bone hierarchy (upper -> lower -> end) so `end` reaches `target`
 * (world space), blended by `weight`. Keeps the end bone's world rotation. Matrices must
 * be current. Returns the remaining distance to the target, m.
 */
export function applyTwoBone(
  upper: Object3D,
  lower: Object3D,
  end: Object3D,
  target: Vector3,
  weight = 1,
): number {
  wpos(upper, _a);
  wpos(lower, _b);
  wpos(end, _c);
  wquat(end, _qFoot);
  solveTwoBone(_a, _b, _c, target, _mid, _end);
  _q.setFromUnitVectors(_u.subVectors(_b, _a).normalize(), _w.subVectors(_mid, _a).normalize());
  if (weight < 1) _q.slerp(_qp.identity(), 1 - weight);
  rotateWorld(upper, _q);
  wpos(lower, _b);
  wpos(end, _c);
  _end.lerpVectors(_c, _end, weight);
  _q.setFromUnitVectors(_u.subVectors(_c, _b).normalize(), _w.subVectors(_end, _b).normalize());
  rotateWorld(lower, _q);
  // Keep the foot's animated world orientation.
  if (end.parent) {
    end.quaternion.copy(_qFoot).premultiply(wquat(end.parent, _qp).invert());
    end.updateMatrixWorld(true);
  }
  return wpos(end, _c).distanceTo(target);
}

export interface LegBones {
  hips: Object3D;
  upper: [Object3D, Object3D];
  lower: [Object3D, Object3D];
  foot: [Object3D, Object3D];
}

/** Ground height under a world point (terrain sampler or physics ray). */
export type GroundQuery = (x: number, z: number, yHint: number) => number;

export interface FootIkStats {
  /** How far the feet were off the ground before IK (max of both), cm. */
  errorCm: number;
  /** Distance left after IK (max of both), cm. */
  residualCm: number;
  pelvisCm: number;
}

/** Foot placement for one character: pelvis drop + two-bone legs onto the ground. */
export class FootIk {
  /** Largest foot correction, m (steeper steps are left to the controller). */
  maxOffset = 0.35;
  /** Smoothing rate for offsets, 1/s. */
  rate = 14;
  readonly stats: FootIkStats = { errorCm: 0, residualCm: 0, pelvisCm: 0 };
  private readonly off = [0, 0];
  private pelvis = 0;
  private readonly target = new Vector3();
  private readonly tmp = new Vector3();

  constructor(private readonly bones: LegBones) {}

  reset(): void {
    this.off[0] = this.off[1] = 0;
    this.pelvis = 0;
  }

  /**
   * Run after the mixer has posed the skeleton. Refreshes only the world matrices it
   * needs (hips and legs); the renderer refreshes the rest before drawing.
   * `rootY` is the height the clip's ground plane sits at (the character's feet).
   */
  update(dt: number, ground: GroundQuery, rootY: number, weight = 1): void {
    const b = this.bones;
    b.hips.updateWorldMatrix(true, false);
    for (const u of b.upper) u.updateMatrixWorld(true);
    const k = dt > 0 ? 1 - Math.exp(-this.rate * dt) : 1;
    let err = 0;
    for (let i = 0; i < 2; i++) {
      wpos(b.foot[i]!, this.tmp);
      const g = ground(this.tmp.x, this.tmp.z, rootY);
      const want = Math.max(-this.maxOffset, Math.min(this.maxOffset, g - rootY)) * weight;
      err = Math.max(err, Math.abs(g - rootY));
      this.off[i]! += (want - this.off[i]!) * k;
    }
    const pelvisWant = Math.min(0, this.off[0]!, this.off[1]!);
    this.pelvis += (pelvisWant - this.pelvis) * k;
    // Pelvis drop in world space, written back into the hips' parent space.
    if (this.pelvis !== 0) {
      wpos(b.hips, this.tmp);
      this.tmp.y += this.pelvis;
      if (b.hips.parent) b.hips.parent.worldToLocal(this.tmp);
      b.hips.position.copy(this.tmp);
      // Hips and legs only; spine and arms are refreshed by the renderer.
      b.hips.updateMatrix();
      if (b.hips.parent)
        b.hips.matrixWorld.multiplyMatrices(b.hips.parent.matrixWorld, b.hips.matrix);
      else b.hips.matrixWorld.copy(b.hips.matrix);
      for (const u of b.upper) u.updateMatrixWorld(true);
    }
    let residual = 0;
    for (let i = 0; i < 2; i++) {
      wpos(b.foot[i]!, this.target);
      this.target.y += this.off[i]! - this.pelvis;
      residual = Math.max(
        residual,
        applyTwoBone(b.upper[i]!, b.lower[i]!, b.foot[i]!, this.target, 1),
      );
    }
    this.stats.errorCm = Math.round(err * 1000) / 10;
    this.stats.residualCm = Math.round(residual * 1000) / 10;
    this.stats.pelvisCm = Math.round(this.pelvis * 1000) / 10;
  }
}
