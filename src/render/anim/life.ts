/**
 * Procedural life on top of the clip pose (no new clips needed): breathing, an idle head that
 * glances about and leads the body's turn, and the collapse of a man who is hit (knees buckle,
 * arms fling out then go limp, the body bounces once as it lands). Runs after the mixer has
 * posed the skeleton and before foot IK, on the bones' local transforms only, so a character
 * costs a handful of quaternion products (a few microseconds), and nothing at all past
 * `lifeDistance` unless he is falling.
 *
 * Model axes: +Z forward, +Y up, +X the character's left.
 */
import { type Object3D } from 'three/webgpu';
import { turnBone, turnBoneEuler } from './model-space';

const TAU = Math.PI * 2;
const frac = (v: number): number => v - Math.floor(v);
const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export interface LifeInput {
  dt: number;
  /** 1 standing still .. 0 moving fast (scales breathing and head wander). */
  still: number;
  /** View heading minus body yaw, radians (clockwise positive); the head leads the turn. */
  lookGap: number;
  /** 0..1 how far the body has tipped over (the collapse). */
  fall: number;
}

export interface LifeTuning {
  /** Chest rise, radians at the spine. */
  breathRad: number;
  /** Head wander, radians. */
  glanceYaw: number;
  glancePitch: number;
  /** How much of the view gap the head takes (the rest is the body's). */
  leadShare: number;
  leadMax: number;
  /** Knee buckle: thigh and knee radians, pelvis drop in metres. */
  buckleThigh: number;
  buckleKnee: number;
  buckleDrop: number;
  /** Arm fling (forward and out) and limp spread, radians. */
  flingRad: number;
  limpSpread: number;
  /** Landing bounce height, m. */
  bounce: number;
  /** Flinch (a hit taken on his feet): trunk recoil, twist, head snap (radians), knee dip (m), seconds. */
  flinchBack: number;
  flinchTwist: number;
  flinchHead: number;
  flinchDip: number;
  flinchSeconds: number;
}

export const DEFAULT_LIFE_TUNING: Readonly<LifeTuning> = {
  breathRad: 0.016,
  glanceYaw: 0.32,
  glancePitch: 0.05,
  leadShare: 0.75,
  leadMax: 1.0,
  buckleThigh: 0.55,
  buckleKnee: 1.0,
  buckleDrop: 0.2,
  flingRad: 1.25,
  limpSpread: 0.4,
  bounce: 0.05,
  flinchBack: 0.3,
  flinchTwist: 0.42,
  flinchHead: 0.4,
  flinchDip: 0.07,
  flinchSeconds: 0.9,
};

interface Bones {
  hips: Object3D | null;
  spine1: Object3D | null;
  spine2: Object3D | null;
  neck: Object3D | null;
  head: Object3D | null;
  armL: Object3D | null;
  armR: Object3D | null;
  thighL: Object3D | null;
  thighR: Object3D | null;
  kneeL: Object3D | null;
  kneeR: Object3D | null;
}

export class Life {
  enabled = true;
  readonly tuning: LifeTuning;
  /** Seconds of life clock (advances only while updated). */
  time = 0;
  /** Head yaw now, radians (debug, tests). */
  headYaw = 0;
  /** Seconds since the body started to fall; -1 while upright. */
  fallTime = -1;
  /** Height the landing bounce adds to the model, m. */
  bounceY = 0;
  /** How far the buckling knees sink the pelvis, m (the caller lowers the model by it). */
  dropY = 0;

  private readonly bones: Bones;
  private readonly s: [number, number, number, number];
  private readonly side: number;
  private impact = -1;
  /** Seconds since the last hit he took on his feet; -1 when none is playing. */
  private flinchT = -1;
  private flinchSide = 1;
  private lastFall = 0;

  constructor(
    private readonly model: Object3D,
    seed: number,
    tuning: Partial<LifeTuning> = {},
  ) {
    this.tuning = { ...DEFAULT_LIFE_TUNING, ...tuning };
    const b = (n: string): Object3D | null => model.getObjectByName(n) ?? null;
    this.bones = {
      hips: b('Hips'),
      spine1: b('Spine1'),
      spine2: b('Spine2'),
      neck: b('Neck'),
      head: b('Head'),
      armL: b('LeftArm'),
      armR: b('RightArm'),
      thighL: b('LeftUpLeg'),
      thighR: b('RightUpLeg'),
      kneeL: b('LeftLeg'),
      kneeR: b('RightLeg'),
    };
    this.s = [
      frac(seed * 5.31 + 0.2),
      frac(seed * 9.17 + 0.6),
      frac(seed * 3.77 + 0.4),
      frac(seed * 13.3),
    ];
    this.side = this.s[3] < 0.5 ? 1 : -1;
    this.time = this.s[2] * 40;
  }

  /** Back to upright, no memory (spawn, pool reuse). */
  reset(): void {
    this.fallTime = -1;
    this.impact = -1;
    this.lastFall = 0;
    this.flinchT = -1;
    this.bounceY = this.dropY = 0;
    this.headYaw = 0;
  }

  /** A hit on a man who stays standing: recoil, twist away from `side` (+1 / -1), head snap. */
  flinch(side = 0): void {
    this.flinchT = 0;
    this.flinchSide = side !== 0 ? (side > 0 ? 1 : -1) : this.side;
  }

  /** Is a flinch playing (debug, tests). */
  get flinching(): boolean {
    return this.flinchT >= 0;
  }

  private applyFlinch(dt: number): void {
    const t = this.tuning;
    const bn = this.bones;
    const m = this.model;
    this.flinchT += dt;
    const e = this.flinchT;
    if (e > t.flinchSeconds) {
      this.flinchT = -1;
      return;
    }
    // A sharp snap in (40 ms), a slower recovery.
    const k = (1 - Math.exp(-e / 0.04)) * Math.exp(-e / (t.flinchSeconds * 0.3));
    const sd = this.flinchSide;
    if (bn.spine1) turnBone(bn.spine1, m, 1, 0, 0, -t.flinchBack * 0.5 * k);
    if (bn.spine2) {
      turnBoneEuler(bn.spine2, m, -t.flinchBack * 0.6 * k, t.flinchTwist * sd * k, 0);
    }
    if (bn.neck) turnBone(bn.neck, m, 1, 0, 0, -t.flinchHead * 0.4 * k);
    if (bn.head) turnBoneEuler(bn.head, m, -t.flinchHead * 0.6 * k, -t.flinchHead * sd * k, 0);
    // Both arms jerk up and out, the near one more.
    const jerk = 0.9 * k;
    if (bn.armL) turnBoneEuler(bn.armL, m, -jerk * (sd > 0 ? 0.6 : 1), 0, jerk * 0.6, 'ZYX');
    if (bn.armR) turnBoneEuler(bn.armR, m, -jerk * (sd > 0 ? 1 : 0.6), 0, -jerk * 0.6, 'ZYX');
    // The knees give a little.
    const dip = k * (0.5 + 0.5 * Math.sin(e * 9));
    if (bn.thighL) turnBone(bn.thighL, m, 1, 0, 0, -0.3 * dip);
    if (bn.thighR) turnBone(bn.thighR, m, 1, 0, 0, -0.3 * dip);
    if (bn.kneeL) turnBone(bn.kneeL, m, 1, 0, 0, 0.6 * dip);
    if (bn.kneeR) turnBone(bn.kneeR, m, 1, 0, 0, 0.6 * dip);
    this.dropY = t.flinchDip * dip;
  }

  /**
   * Adds the layer to the pose the mixer just wrote. `detail` is false past the life distance:
   * only a fall still applies there.
   */
  apply(inp: LifeInput, detail: boolean): void {
    const t = this.tuning;
    const bn = this.bones;
    const m = this.model;
    const falling = inp.fall > 0.02;
    if (!this.enabled || (!detail && !falling && this.fallTime < 0)) {
      this.bounceY = this.dropY = 0;
      return;
    }
    this.time += inp.dt;
    const time = this.time;
    const [s0, s1, s2] = this.s;

    // --- breathing and the head, while upright -----------------------------------
    if (!falling) {
      const rest = 0.45 + 0.55 * inp.still;
      const f = 0.21 + s0 * 0.07;
      const breath = Math.sin(TAU * f * time + s1 * TAU);
      if (bn.spine2) turnBone(bn.spine2, m, 1, 0, 0, t.breathRad * 1.3 * rest * breath);
      // The head wanders (two slow sines, the product gives the odd longer look), and leads
      // the body into a turn: the eyes get there before the shoulders.
      const wander =
        t.glanceYaw *
        inp.still *
        (Math.sin((TAU * time) / (6.3 + 4 * s0) + s1 * TAU) *
          (0.55 + 0.45 * Math.sin((TAU * time) / (19 + 9 * s2) + s0 * TAU)));
      const lead = clamp(inp.lookGap * t.leadShare, -t.leadMax, t.leadMax);
      const target = -(lead + wander);
      const k = inp.dt > 0 ? 1 - Math.exp(-inp.dt / 0.16) : 1;
      this.headYaw += (target - this.headYaw) * k;
      const pitch = t.glancePitch * inp.still * Math.sin((TAU * time) / (4.9 + 3 * s1) + s2 * TAU);
      if (bn.head) {
        turnBoneEuler(bn.head, m, pitch, this.headYaw, 0);
      }
      this.fallTime = -1;
      this.impact = -1;
      this.lastFall = 0;
      this.bounceY = 0;
      this.dropY = 0;
      if (this.flinchT >= 0) this.applyFlinch(inp.dt);
      return;
    }

    // --- the collapse -----------------------------------------------------------
    if (this.fallTime < 0) {
      this.fallTime = 0;
    }
    this.fallTime += inp.dt;
    const p = clamp(inp.fall, 0, 1);
    const buckle = smooth(0, 0.45, p) * (1 - 0.3 * smooth(0.75, 1, p));
    const fling = Math.sin(Math.PI * clamp(p / 0.9, 0, 1));
    const limp = smooth(0.65, 1, p);
    const lag = this.side * (0.55 + 0.45 * this.s[1]);
    if (bn.thighL) turnBone(bn.thighL, m, 1, 0, 0, -t.buckleThigh * buckle);
    if (bn.thighR) turnBone(bn.thighR, m, 1, 0, 0, -t.buckleThigh * buckle * (0.6 + 0.2 * lag));
    if (bn.kneeL) turnBone(bn.kneeL, m, 1, 0, 0, t.buckleKnee * buckle);
    if (bn.kneeR) turnBone(bn.kneeR, m, 1, 0, 0, t.buckleKnee * buckle * (0.6 + 0.2 * lag));
    // The pelvis sinks as the knees go: the whole model drops (written to `dropY`).
    // It fades out as the body lays down (a lying body must not sink into the ground).
    this.dropY = t.buckleDrop * buckle * (1 - smooth(0.35, 0.8, p));
    const reach = -t.flingRad * fling + 0.3 * limp;
    const out = 0.5 * fling + t.limpSpread * limp;
    if (bn.armL) {
      turnBoneEuler(bn.armL, m, reach, 0, out, 'ZYX');
    }
    if (bn.armR) {
      turnBoneEuler(bn.armR, m, reach * (0.8 + 0.2 * lag), 0, -out, 'ZYX');
    }
    if (bn.head) turnBone(bn.head, m, 0, 0, 1, 0.35 * limp * this.side);
    if (bn.neck) turnBone(bn.neck, m, 1, 0, 0, 0.25 * limp);
    // One bounce as the body meets the ground.
    if (this.impact < 0 && p >= 0.92 && this.lastFall < 0.92) this.impact = 0;
    this.lastFall = p;
    if (this.impact >= 0) {
      this.impact += inp.dt;
      const e = this.impact;
      this.bounceY = t.bounce * Math.exp(-8 * e) * Math.abs(Math.sin(24 * e));
    } else this.bounceY = 0;
  }
}
