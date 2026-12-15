/**
 * Weight for the first-person view-model (pure maths, no three.js): the arms and gun hang on the
 * camera, so with nothing else they are glued to the view. This layer reads how the camera
 * moves and gives the piece inertia: it lags behind a turn, trails a step or a landing, rides
 * its own walking bob (out of step with the head's), breathes, and takes a shove on every shot.
 * Everything is a damped spring on top of the clips, in the camera's frame (x right, y up,
 * z toward the camera is +). Offsets are small (centimetres, a degree or two).
 */

/** A camera sample: world position, yaw and pitch (radians, three.js Euler: rotation.y / .x). */
export interface FpCameraSample {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}

/** The offset to put on the view-model (metres, radians). */
export interface FpSway {
  x: number;
  y: number;
  z: number;
  pitch: number;
  yaw: number;
  roll: number;
}

export interface FpMotionTuning {
  /** Seconds of trailing per m/s of camera velocity (position lag). */
  lagSeconds: number;
  lagMax: number;
  /** Radians of rotation lag per rad/s of turn rate; and the cap. */
  turnLag: number;
  turnLagMax: number;
  /** Walking bob (m) at a walk, stride length (m) for one bob cycle. */
  bobY: number;
  bobX: number;
  bobRoll: number;
  stride: number;
  walkSpeed: number;
  /** Breathing, m and radians. */
  breathY: number;
  breathPitch: number;
  breathHz: number;
  /** Shot: shove toward the camera (m), muzzle climb (rad), roll (rad). */
  recoilBack: number;
  recoilClimb: number;
  recoilRoll: number;
  /** Landing: dip (m) per m/s of fall speed, capped. */
  landDip: number;
  landMax: number;
  /** Spring stiffness (1/s^2) and damping ratio. */
  k: number;
  zeta: number;
  /** How much of all this stays while aiming down the piece. */
  aimKeep: number;
}

export const DEFAULT_FP_MOTION: Readonly<FpMotionTuning> = {
  lagSeconds: 0.012,
  lagMax: 0.035,
  turnLag: 0.022,
  turnLagMax: 0.07,
  bobY: 0.007,
  bobX: 0.005,
  bobRoll: 0.012,
  stride: 0.75,
  walkSpeed: 2,
  breathY: 0.0016,
  breathPitch: 0.0014,
  breathHz: 0.24,
  recoilBack: 0.03,
  recoilClimb: 0.03,
  recoilRoll: 0.012,
  landDip: 0.012,
  landMax: 0.07,
  k: 260,
  zeta: 0.62,
  aimKeep: 0.35,
};

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const wrap = (a: number): number =>
  ((((a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;

/** One damped spring (unit mass). */
class Spring {
  x = 0;
  v = 0;
  step(target: number, k: number, c: number, h: number): void {
    this.v += (k * (target - this.x) - c * this.v) * h;
    this.x += this.v * h;
  }
}

export class FpMotion {
  readonly tuning: FpMotionTuning;
  /** 0 turns the layer off (comfort: reduced motion); 1 full. */
  scale = 1;
  /** Extra weight read each frame (the head-bob setting: 0.4 when it is off); null = 1. */
  gainOf: (() => number) | null = null;
  private get weight(): number {
    return this.scale * (this.gainOf ? this.gainOf() : 1);
  }
  readonly out: FpSway = { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0 };
  private readonly sx = new Spring();
  private readonly sy = new Spring();
  private readonly sz = new Spring();
  private readonly sp = new Spring();
  private readonly sw = new Spring();
  private readonly sr = new Spring();
  private last: FpCameraSample | null = null;
  private lastVy = 0;
  private vr = 0;
  private vf = 0;
  private vy = 0;
  private phase = 0;
  private time = 0;
  private walkAmp = 0;
  /** Camera speed (m/s) and landings felt, for tests and the panel. */
  speed = 0;
  landings = 0;

  constructor(tuning: Partial<FpMotionTuning> = {}) {
    this.tuning = { ...DEFAULT_FP_MOTION, ...tuning };
  }

  reset(): void {
    this.last = null;
    this.lastVy = this.vr = this.vf = this.vy = 0;
    for (const s of [this.sx, this.sy, this.sz, this.sp, this.sw, this.sr]) s.x = s.v = 0;
    const o = this.out;
    o.x = o.y = o.z = o.pitch = o.yaw = o.roll = 0;
    this.walkAmp = 0;
  }

  /** A shot: shove, climb and a little roll (`kick` scales it, 1 = a musket). */
  recoil(kick = 1, rollSign = 1): void {
    const t = this.tuning;
    const g = kick * Math.sqrt(t.k) * 1.4 * this.weight;
    this.sz.v += t.recoilBack * g;
    this.sp.v += t.recoilClimb * g;
    this.sr.v += t.recoilRoll * g * rollSign;
  }

  /**
   * Advances by `dt` sim seconds from the camera's pose this frame. `aim` 0..1 shoulders the
   * piece (the motion stays at `aimKeep` of itself); `grounded` false drops the walking bob.
   */
  update(dt: number, cam: FpCameraSample, aim: number, grounded = true): FpSway {
    const t = this.tuning;
    const prev = this.last;
    this.last = { x: cam.x, y: cam.y, z: cam.z, yaw: cam.yaw, pitch: cam.pitch };
    const o = this.out;
    if (!(dt > 0) || !prev) return o;
    const h0 = Math.min(dt, 0.1);
    // Velocity in the camera's frame. A jump of more than 2 m is a teleport, not motion.
    const dx = cam.x - prev.x;
    const dy = cam.y - prev.y;
    const dz = cam.z - prev.z;
    if (Math.hypot(dx, dy, dz) > 2) {
      this.reset();
      this.last = { x: cam.x, y: cam.y, z: cam.z, yaw: cam.yaw, pitch: cam.pitch };
      return o;
    }
    // three.js camera yaw about +Y: forward is (-sin y, 0, -cos y), right is (cos y, 0, -sin y).
    const sy = Math.sin(cam.yaw);
    const cy = Math.cos(cam.yaw);
    // Raw velocity from frame deltas jitters with the frame time; a short low-pass steadies it.
    const ks = 1 - Math.exp(-h0 / 0.035);
    const rawY = dy / h0;
    this.vr += ((dx * cy - dz * sy) / h0 - this.vr) * ks;
    this.vf += ((-dx * sy - dz * cy) / h0 - this.vf) * ks;
    this.vy += (rawY - this.vy) * ks;
    const vr = this.vr;
    const vf = this.vf;
    const vy = this.vy;
    const turnYaw = wrap(cam.yaw - prev.yaw) / h0;
    const turnPitch = (cam.pitch - prev.pitch) / h0;
    this.speed = Math.hypot(vr, vf);
    const walk = grounded ? clamp(this.speed / t.walkSpeed, 0, 1.6) : 0;
    this.walkAmp += (walk - this.walkAmp) * (1 - Math.exp(-h0 * 8));
    if (grounded) this.phase += (this.speed * h0 * Math.PI) / t.stride;
    this.phase %= Math.PI * 2 * 1000;
    this.time += h0;

    // A landing: the fall stops. The camera's own dip spring carries on; the piece is heavier.
    if (this.lastVy < -2.5 && rawY > this.lastVy + 2) {
      this.landings++;
      this.sy.v -= Math.min(-this.lastVy * t.landDip, t.landMax) * Math.sqrt(t.k) * 1.5;
    }
    this.lastVy = rawY;

    const keep = (1 - aim * (1 - t.aimKeep)) * this.weight;
    const bobY = (-Math.abs(Math.sin(this.phase)) + 0.5) * t.bobY * this.walkAmp;
    const bobX = Math.sin(this.phase * 0.5 + 0.9) * t.bobX * this.walkAmp;
    const bobRoll = Math.sin(this.phase * 0.5) * t.bobRoll * this.walkAmp;
    const breathe = Math.sin(this.time * Math.PI * 2 * t.breathHz);
    const rest = 1 - 0.6 * this.walkAmp;

    const lag = (v: number): number => clamp(-v * t.lagSeconds, -t.lagMax, t.lagMax);
    const tx = lag(vr) + bobX;
    const ty = lag(vy) + bobY + breathe * t.breathY * rest;
    const tz = -lag(vf) * 0.8;
    const tp =
      clamp(-turnPitch * t.turnLag, -t.turnLagMax, t.turnLagMax) + breathe * t.breathPitch * rest;
    // The piece trails a turn: turning right leaves it a little to the left.
    const tw = clamp(turnYaw * t.turnLag, -t.turnLagMax, t.turnLagMax);
    const txs = tx - clamp(turnYaw * t.turnLag * 0.25, -0.02, 0.02);

    // Springs, cut into 120 Hz pieces so a slow frame cannot ring up.
    const pieces = Math.max(1, Math.ceil(h0 * 120 - 1e-6));
    const h = h0 / pieces;
    const c = 2 * t.zeta * Math.sqrt(t.k);
    for (let i = 0; i < pieces; i++) {
      this.sx.step(txs * keep, t.k, c, h);
      this.sy.step(ty * keep, t.k, c, h);
      this.sz.step(tz * keep, t.k, c, h);
      this.sp.step(tp * keep, t.k, c, h);
      this.sw.step(tw * keep, t.k, c, h);
      this.sr.step(bobRoll * keep, t.k, c, h);
    }
    o.x = this.sx.x;
    o.y = this.sy.x;
    o.z = this.sz.x;
    o.pitch = this.sp.x;
    o.yaw = this.sw.x;
    o.roll = this.sr.x;
    return o;
  }
}
