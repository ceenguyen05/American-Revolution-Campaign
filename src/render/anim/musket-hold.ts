/**
 * A musket in a man's hands, posed by two-bone IK on both arms (no new clips): carried at the
 * side, presented at the shoulder, kicked back by a shot, and held across the body while he
 * loads (hand to the cartridge box, to the muzzle, ramming). Runs after the life layer, on the
 * local transforms only. The gun is one merged mesh with vertex colours (one draw), its
 * geometry and material shared by every man.
 *
 * Model axes: +Z forward, +Y up, +X the character's left. Gun frame: +Z toward the muzzle,
 * origin at the lock.
 */
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  Euler,
  Mesh,
  MeshStandardNodeMaterial,
  Quaternion,
  Vector3,
  type Object3D,
} from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { modelPosition, reach } from './model-space';

export type HoldMode = 'carry' | 'present' | 'reload';

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const smooth = (v: number): number => {
  const t = clamp(v, 0, 1);
  return t * t * (3 - 2 * t);
};

/** Gun-frame grip points, m. */
const GRIP = {
  balance: new Vector3(0, -0.03, 0.02),
  wrist: new Vector3(0, -0.05, -0.1),
  forend: new Vector3(0, -0.04, 0.24),
};
const MUZZLE_Z = 1.0;
/** Seconds one load cycle takes in the reload pose. */
const LOAD_CYCLE = 4;
/** Seconds the shoulder pose is kept after a shot (the recovery). */
const RECOVER = 0.55;

let shared: { geo: BufferGeometry; mat: MeshStandardNodeMaterial; users: number } | null = null;

function paint(g: BufferGeometry, r: number, gr: number, b: number): BufferGeometry {
  const n = g.getAttribute('position').count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    c[i * 3] = r;
    c[i * 3 + 1] = gr;
    c[i * 3 + 2] = b;
  }
  g.setAttribute('color', new BufferAttribute(c, 3));
  return g;
}

function acquire(): NonNullable<typeof shared> {
  if (!shared) {
    const wood: [number, number, number] = [0.32, 0.2, 0.11];
    const iron: [number, number, number] = [0.16, 0.16, 0.17];
    const stock = new BoxGeometry(0.04, 0.06, 0.62).translate(0, -0.03, 0.21);
    const butt = new BoxGeometry(0.045, 0.12, 0.3).rotateX(0.12).translate(0, -0.06, -0.25);
    const barrel = new CylinderGeometry(0.012, 0.014, 1.05, 8, 1)
      .rotateX(Math.PI / 2)
      .translate(0, 0.012, 0.47);
    const lock = new BoxGeometry(0.03, 0.045, 0.1).translate(0.02, 0.0, -0.02);
    const parts = [paint(stock, ...wood), paint(butt, ...wood), paint(barrel, ...iron)];
    parts.push(paint(lock, ...iron));
    const geo = mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
    const mat = new MeshStandardNodeMaterial({ roughness: 0.7, metalness: 0.2 });
    mat.vertexColors = true;
    shared = { geo, mat, users: 0 };
  }
  shared.users++;
  return shared;
}

function release(): void {
  if (!shared || --shared.users > 0) return;
  shared.geo.dispose();
  shared.mat.dispose();
  shared = null;
}

const eul = new Euler();
const gp = new Vector3();
const sr = new Vector3();
const sl = new Vector3();
const c = new Vector3();
const tr = new Vector3();
const tl = new Vector3();
const goalP = new Vector3();
const goalQ = new Quaternion();
const poleR = new Vector3();
const poleL = new Vector3();
const hip = new Vector3();
const muz = new Vector3();
const fwd = new Vector3();
const hand = new Vector3();

export class MusketHold {
  readonly mesh: Mesh;
  /** Set by the driver every frame. */
  mode: HoldMode | null = null;
  /** The man's shot counter; a change kicks the gun. */
  shots = 0;
  private lastShots = 0;
  private kickT = 9;
  private recoverT = 9;
  private time: number;
  private readonly P = new Vector3();
  private readonly Q = new Quaternion();
  private wR = 0;
  private wL = 0;
  private shown = false;
  private readonly bones: {
    upR: Object3D;
    loR: Object3D;
    haR: Object3D;
    upL: Object3D;
    loL: Object3D;
    haL: Object3D;
  } | null;

  constructor(
    private readonly model: Object3D,
    seed: number,
  ) {
    const g = (n: string): Object3D | null => model.getObjectByName(n) ?? null;
    const [upR, loR, haR, upL, loL, haL] = [
      g('RightArm'),
      g('RightForeArm'),
      g('RightHand'),
      g('LeftArm'),
      g('LeftForeArm'),
      g('LeftHand'),
    ];
    this.bones = upR && loR && haR && upL && loL && haL ? { upR, loR, haR, upL, loL, haL } : null;
    const s = acquire();
    this.mesh = new Mesh(s.geo, s.mat);
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.name = 'musket-hold';
    this.mesh.matrixAutoUpdate = true;
    model.add(this.mesh);
    this.time = (seed * 7.31) % LOAD_CYCLE;
  }

  /** The gun is showing (debug, draw counts). */
  get visible(): boolean {
    return this.mesh.visible;
  }

  /** Goal pose of the gun and the hand targets for the current mode. */
  private plan(mode: HoldMode): void {
    const b = this.bones!;
    modelPosition(b.upR, this.model, sr);
    modelPosition(b.upL, this.model, sl);
    c.addVectors(sr, sl).multiplyScalar(0.5);
    const t = this.time;
    const kick = Math.exp(-this.kickT / 0.1);
    if (mode === 'carry') {
      // Held at the balance by the right hand, muzzle up and a little forward.
      eul.set(-1.3, 0.1, 0, 'YXZ');
      goalQ.setFromEuler(eul);
      tr.set(sr.x - 0.1, sr.y - 0.5, sr.z + 0.1);
      gp.copy(GRIP.balance).applyQuaternion(goalQ);
      goalP.copy(tr).sub(gp);
      poleR.set(-0.4, -1, -0.4);
      this.goalR = 1;
      this.goalL = 0;
    } else if (mode === 'present') {
      // Butt at the right shoulder, the muzzle level, the left hand under the forend.
      eul.set(-0.03 - 0.1 * kick, -0.03, 0, 'YXZ');
      goalQ.setFromEuler(eul);
      goalP.set(sr.x * 0.9, sr.y - 0.09, c.z + 0.37 - 0.07 * kick);
      gp.copy(GRIP.wrist).applyQuaternion(goalQ);
      tr.copy(goalP).add(gp);
      gp.copy(GRIP.forend).applyQuaternion(goalQ);
      tl.copy(goalP).add(gp);
      poleR.set(-1, -0.45, -0.2);
      poleL.set(0.45, -1, 0);
      this.goalR = 1;
      this.goalL = 1;
    } else {
      // Loading: the piece across the body, muzzle up and to the left; the right hand runs hip,
      // muzzle, then rams.
      eul.set(-1.05, -0.12, 0, 'YXZ');
      goalQ.setFromEuler(eul);
      goalP.set(c.x + 0.03, sr.y - 0.5, c.z + 0.22);
      gp.copy(GRIP.forend).applyQuaternion(goalQ);
      tl.copy(goalP).add(gp);
      fwd.set(0, 0, 1).applyQuaternion(goalQ);
      muz.copy(goalP).addScaledVector(fwd, MUZZLE_Z);
      hip.set(sr.x - 0.06, sr.y - 0.62, sr.z + 0.12);
      const u = (t / LOAD_CYCLE) % 1;
      if (u < 0.2) hand.copy(hip);
      else if (u < 0.42) hand.lerpVectors(hip, muz, smooth((u - 0.2) / 0.22));
      else if (u < 0.9) {
        const ram = 0.5 - 0.5 * Math.cos(((u - 0.42) / 0.48) * Math.PI * 4);
        hand.copy(muz).addScaledVector(fwd, -0.06 - 0.3 * ram);
      } else hand.lerpVectors(muz, hip, smooth((u - 0.9) / 0.1));
      tr.copy(hand);
      poleR.set(-1, -0.6, -0.3);
      poleL.set(0.5, -1, -0.1);
      this.goalR = 1;
      this.goalL = 1;
    }
  }

  private goalR = 0;
  private goalL = 0;

  /**
   * Poses the gun and arms. Call after the life layer. `show` is false when the man is far,
   * down or has no piece out.
   */
  apply(dt: number, show: boolean, flinching: boolean): void {
    const b = this.bones;
    const mode = this.mode;
    if (this.shots !== this.lastShots) {
      this.lastShots = this.shots;
      this.kickT = 0;
      this.recoverT = 0;
    }
    if (!b || mode === null || !show) {
      if (this.shown) {
        this.mesh.visible = false;
        this.shown = false;
        this.wR = this.wL = 0;
      }
      return;
    }
    this.time += dt;
    this.kickT += dt;
    this.recoverT += dt;
    const eff: HoldMode = mode !== 'carry' && this.recoverT < RECOVER ? 'present' : mode;
    this.plan(eff);
    if (!this.shown) {
      this.P.copy(goalP);
      this.Q.copy(goalQ);
      this.wR = this.wL = 0;
      this.shown = true;
      this.mesh.visible = true;
    } else {
      const k = dt > 0 ? 1 - Math.exp(-dt / 0.1) : 1;
      this.P.lerp(goalP, k);
      this.Q.slerp(goalQ, k);
    }
    this.mesh.position.copy(this.P);
    this.mesh.quaternion.copy(this.Q);
    // Arm weights ease toward the goal (a flinch lets go of the piece for a moment).
    const kw = dt > 0 ? 1 - Math.exp(-dt / 0.12) : 1;
    const gl = flinching ? 0.25 : 1;
    this.wR += (this.goalR * gl - this.wR) * kw;
    this.wL += (this.goalL * gl - this.wL) * kw;
    // Hand targets ride the eased gun (the kick shows in the hands).
    if (eff === 'carry') {
      gp.copy(GRIP.balance).applyQuaternion(this.Q);
      tr.copy(this.P).add(gp);
    } else if (eff === 'present') {
      gp.copy(GRIP.wrist).applyQuaternion(this.Q);
      tr.copy(this.P).add(gp);
    }
    if (this.wR > 0.001) reach(b.upR, b.loR, b.haR, this.model, tr, poleR, this.wR);
    if (this.wL > 0.001) {
      gp.copy(GRIP.forend).applyQuaternion(this.Q);
      tl.copy(this.P).add(gp);
      reach(b.upL, b.loL, b.haL, this.model, tl, poleL, this.wL);
    }
  }

  dispose(): void {
    this.mesh.removeFromParent();
    release();
  }
}
