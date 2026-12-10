/**
 * One character's face as the speech driver sees it: per mesh a slot map from contract
 * morphs to that mesh's morph influences (only meshes on LODs that carry morphs), and the
 * LeftEye / RightEye bones with their rest pose and forward axis. Writes weights to the
 * meshes of the LOD on show and turns the eyes toward a point, clamped to what eyes do.
 */
import { Quaternion, Vector3, type Mesh, type Object3D } from 'three/webgpu';
import type { AnimatedCharacter } from '../../render/anim';
import type { FaceLayout } from './face-contract';

/** Eye rotation limits (degrees): left/right, up, down. */
export const EYE_LIMITS = { yawDeg: 30, upDeg: 20, downDeg: 25, ignoreBeyondDeg: 70 };
/** Eye turn speed: share of the gap closed per second, as an exponential rate. */
const EYE_RATE = 28;
const DEG = Math.PI / 180;

interface MorphMesh {
  mesh: Mesh;
  lod: number;
  /** Influence index per contract slot, -1 when the mesh lacks the morph. */
  slots: Int16Array;
}

interface Eye {
  bone: Object3D;
  rest: Quaternion;
  /** Forward and up of the eye in its own bone space (from the template's rest pose). */
  fwd: Vector3;
  up: Vector3;
}

const _q = new Quaternion();
const _qi = new Quaternion();
const _d = new Quaternion();
const _v = new Vector3();
const _w = new Vector3();
const _fwd = new Vector3();
const _up = new Vector3();
const _side = new Vector3();
const _dir = new Vector3();
const _pos = new Vector3();

export class FaceRig {
  readonly meshes: MorphMesh[] = [];
  readonly eyes: Eye[] = [];
  /** LODs (of the contract's morph LODs) this character has morph meshes on. */
  readonly morphLods = new Set<number>();
  /** Eye midpoint in world space after the last `aim` (or an estimate). */
  readonly eyePos = new Vector3();
  yawDeg = 0;
  pitchDeg = 0;
  /** Angle between where the eyes point and where they were asked to (degrees, debug). */
  aimErrorDeg = 0;
  /** Where the target sits in the head frame before clamping (degrees, debug). */
  targetYawDeg = 0;
  targetPitchDeg = 0;
  private shownLod = -1;
  private applied = false;
  private eyesMoved = false;

  constructor(
    readonly ch: AnimatedCharacter,
    readonly layout: FaceLayout,
  ) {
    const lods = new Set(layout.lodsWithMorphs);
    for (const p of ch.parts) {
      if (!lods.has(p.lod)) continue;
      const dict = p.mesh.morphTargetDictionary;
      const infl = p.mesh.morphTargetInfluences;
      if (!dict || !infl || infl.length === 0) continue;
      const slots = new Int16Array(layout.count).fill(-1);
      let any = false;
      layout.names.forEach((n, i) => {
        const k = dict[n];
        if (k !== undefined) {
          slots[i] = k;
          any = true;
        }
      });
      if (!any) continue;
      this.meshes.push({ mesh: p.mesh, lod: p.lod, slots });
      this.morphLods.add(p.lod);
    }
    // Eye axes come from the never-animated template: at rest the character faces +Z and
    // looks straight ahead.
    const tpl = ch.asset.template;
    tpl.updateWorldMatrix(true, true);
    const tplRootInv = tpl.getWorldQuaternion(new Quaternion()).invert();
    for (const name of ['LeftEye', 'RightEye']) {
      const bone = ch.model.getObjectByName(name);
      const tb = tpl.getObjectByName(name);
      if (!bone || !tb) continue;
      const q = tplRootInv.clone().multiply(tb.getWorldQuaternion(new Quaternion()));
      const inv = q.clone().invert();
      this.eyes.push({
        bone,
        rest: tb.quaternion.clone(),
        fwd: new Vector3(0, 0, 1).applyQuaternion(inv),
        up: new Vector3(0, 1, 0).applyQuaternion(inv),
      });
    }
  }

  /** Has morphs on at least one LOD (else the driver skips it entirely). */
  get hasFace(): boolean {
    return this.meshes.length > 0;
  }

  /** The head can be seen by the main camera at this LOD (not first person, morphs on it). */
  canShow(): boolean {
    const lod = this.ch.lod;
    if (!this.morphLods.has(lod)) return false;
    for (const m of this.meshes) {
      if (m.lod === lod && m.mesh.visible && m.mesh.layers.isEnabled(0)) return true;
    }
    return false;
  }

  /** Writes contract-slot weights to the meshes of the LOD on show. */
  apply(weights: Float32Array): void {
    const lod = this.ch.lod;
    if (lod !== this.shownLod && this.shownLod >= 0) this.zeroLod(this.shownLod);
    this.shownLod = lod;
    for (const m of this.meshes) {
      if (m.lod !== lod) continue;
      const infl = m.mesh.morphTargetInfluences!;
      const s = m.slots;
      for (let i = 0; i < s.length; i++) {
        const k = s[i]!;
        if (k >= 0) infl[k] = weights[i]!;
      }
    }
    this.applied = true;
  }

  private zeroLod(lod: number): void {
    for (const m of this.meshes) {
      if (m.lod !== lod) continue;
      const infl = m.mesh.morphTargetInfluences!;
      for (let i = 0; i < m.slots.length; i++) {
        const k = m.slots[i]!;
        if (k >= 0) infl[k] = 0;
      }
    }
  }

  /** Neutral face and eyes at rest (out of range, unbound). Cheap when already neutral. */
  rest(): void {
    if (this.applied) {
      for (const m of this.meshes) this.zeroLod(m.lod);
      this.applied = false;
      this.shownLod = -1;
    }
    if (this.eyesMoved) {
      for (const e of this.eyes) e.bone.quaternion.copy(e.rest);
      this.eyesMoved = false;
      this.yawDeg = 0;
      this.pitchDeg = 0;
    }
  }

  /** Updates `eyePos` from the head (call before reading it for other faces). */
  measure(): void {
    const e0 = this.eyes[0];
    if (!e0) {
      this.ch.root.getWorldPosition(this.eyePos).y += 1.6;
      return;
    }
    const parent = e0.bone.parent!;
    parent.updateWorldMatrix(true, false);
    this.eyePos.set(0, 0, 0);
    for (const e of this.eyes)
      this.eyePos.add(_pos.copy(e.bone.position).applyMatrix4(parent.matrixWorld));
    this.eyePos.multiplyScalar(1 / this.eyes.length);
  }

  /**
   * Turns both eyes toward `target` (world; null = straight ahead) plus a saccade offset,
   * clamped, approaching at the eye rate. Call after `measure()` in the same frame.
   */
  aim(target: Vector3 | null, saccadeYaw: number, saccadePitch: number, dt: number): void {
    const e0 = this.eyes[0];
    if (!e0) return;
    const parent = e0.bone.parent!;
    parent.getWorldQuaternion(_q);
    // Head frame from the first eye's rest axes.
    _fwd.copy(e0.fwd).applyQuaternion(e0.rest).applyQuaternion(_q).normalize();
    _up.copy(e0.up).applyQuaternion(e0.rest).applyQuaternion(_q);
    _side.crossVectors(_up, _fwd).normalize();
    _up.crossVectors(_fwd, _side).normalize();
    this.targetYawDeg = 0;
    this.targetPitchDeg = 0;
    let yaw = 0;
    let pitch = 0;
    if (target) {
      _dir.subVectors(target, this.eyePos);
      const len = _dir.length();
      if (len > 0.05) {
        _dir.multiplyScalar(1 / len);
        const y = Math.atan2(_dir.dot(_side), _dir.dot(_fwd)) / DEG;
        const p = Math.asin(Math.max(-1, Math.min(1, _dir.dot(_up)))) / DEG;
        // Far behind or beside the head: eyes do not strain toward it.
        if (Math.abs(y) <= EYE_LIMITS.ignoreBeyondDeg) {
          yaw = y;
          pitch = p;
          this.targetYawDeg = y;
          this.targetPitchDeg = p;
        }
      }
    }
    yaw = clamp(yaw + saccadeYaw, -EYE_LIMITS.yawDeg, EYE_LIMITS.yawDeg);
    pitch = clamp(pitch + saccadePitch, -EYE_LIMITS.downDeg, EYE_LIMITS.upDeg);
    const k = dt > 0 ? 1 - Math.exp(-EYE_RATE * dt) : 0;
    this.yawDeg += (yaw - this.yawDeg) * k;
    this.pitchDeg += (pitch - this.pitchDeg) * k;
    const cy = Math.cos(this.yawDeg * DEG);
    const sy = Math.sin(this.yawDeg * DEG);
    const cp = Math.cos(this.pitchDeg * DEG);
    const sp = Math.sin(this.pitchDeg * DEG);
    _dir
      .copy(_fwd)
      .multiplyScalar(cp * cy)
      .addScaledVector(_side, cp * sy)
      .addScaledVector(_up, sp);
    // Into the parent (head) frame, then the rotation from the rest gaze to it.
    _qi.copy(_q).invert();
    _w.copy(_dir).applyQuaternion(_qi).normalize();
    for (const e of this.eyes) {
      _v.copy(e.fwd).applyQuaternion(e.rest).normalize();
      _d.setFromUnitVectors(_v, _w);
      e.bone.quaternion.copy(_d).multiply(e.rest);
    }
    this.eyesMoved = true;
    if (target) {
      _v.subVectors(target, this.eyePos).normalize();
      this.aimErrorDeg = Math.acos(Math.max(-1, Math.min(1, _v.dot(_dir)))) / DEG;
    } else this.aimErrorDeg = 0;
  }

  /** The applied weights of the head mesh on show, by contract name (tests read meshes). */
  readBack(): Record<string, number> {
    const out: Record<string, number> = {};
    const lod = this.shownLod >= 0 ? this.shownLod : this.ch.lod;
    const m =
      this.meshes.find((x) => x.lod === lod && /_head$/i.test(x.mesh.name)) ??
      this.meshes.find((x) => x.lod === lod);
    if (!m) return out;
    const infl = m.mesh.morphTargetInfluences!;
    this.layout.names.forEach((n, i) => {
      const k = m.slots[i]!;
      if (k >= 0) out[n] = Math.round((infl[k] ?? 0) * 1000) / 1000;
    });
    return out;
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
