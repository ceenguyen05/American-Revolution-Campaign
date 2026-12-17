/**
 * First-person camera rig: turns the controller's interpolated state into a camera pose.
 * Eye height eases between standing and crouched, a mild head bob follows stride distance
 * (off with the comfort setting), a damped spring dips the view on landings, and mantles
 * dip and lower the view briefly. Pure math, no three.js: the scene glue copies the pose
 * onto the render camera.
 *
 * Time channels (ADR 0005 §7): bob, landing and eye-height springs follow sim time (they
 * slow in the choice freeze); look angles come from the input layer in real time.
 */

export interface CameraRigSettings {
  /** Vertical field of view, degrees (Settings > Display). */
  fov: number;
  /** Comfort: off removes bob, sway and roll. Landing dips stay but halve. */
  headBob: boolean;
  /** 0..1.5 bob strength when on. */
  bobScale: number;
}

export const DEFAULT_CAMERA_SETTINGS: Readonly<CameraRigSettings> = {
  fov: 70,
  headBob: true,
  bobScale: 1,
};

export interface CameraRigTuning {
  /** Eye height above the feet, standing / crouched, m. */
  standEye: number;
  crouchEye: number;
  /** Seconds for the eye to move between stance heights. */
  eyeEaseSeconds: number;
  /** Metres of travel per footfall (one vertical bob cycle) at walk / run speed. */
  strideWalk: number;
  strideRun: number;
  /** Speeds the strides belong to (bob amplitude scales between them), m/s. */
  walkSpeed: number;
  runSpeed: number;
  /** Peak vertical / lateral bob at walk speed, m; run multiplies by `runBobGain`. */
  bobY: number;
  bobX: number;
  runBobGain: number;
  /** Peak roll at walk, degrees. */
  bobRollDeg: number;
  /** Landing: metres of dip per m/s of fall speed, capped. */
  landDipPerMps: number;
  landDipMax: number;
  /** Landing spring stiffness (1/s²) and damping ratio. */
  springK: number;
  springZeta: number;
  /** Mantle: peak pitch dip (degrees) and lowering (m). */
  mantlePitchDeg: number;
  mantleDrop: number;
  pitchLimitDeg: number;
  /** Recoil kick spring (visual pitch/roll offset): stiffness (1/s²) and damping ratio. */
  kickK: number;
  kickZeta: number;
  /** E-23: how fast the loading-stage view dip eases in and out, 1/s. */
  dipRate: number;
  /** E-15: view jolt for a ball going by, pitch up and roll, degrees. */
  nearMissPitchDeg: number;
  nearMissRollDeg: number;
  /** E-15: view knock when struck: pitch down and roll, degrees, and the body's drop, m/s. */
  hitPitchDeg: number;
  hitRollDeg: number;
  hitDropMps: number;
}

export const DEFAULT_CAMERA_TUNING: Readonly<CameraRigTuning> = {
  standEye: 1.62,
  crouchEye: 0.95,
  eyeEaseSeconds: 0.2,
  strideWalk: 0.75,
  strideRun: 1.1,
  walkSpeed: 2.0,
  runSpeed: 4.4,
  bobY: 0.028,
  bobX: 0.018,
  runBobGain: 1.8,
  bobRollDeg: 0.35,
  landDipPerMps: 0.025,
  landDipMax: 0.14,
  springK: 140,
  springZeta: 0.75,
  mantlePitchDeg: 7,
  mantleDrop: 0.08,
  pitchLimitDeg: 85,
  kickK: 110,
  kickZeta: 0.55,
  dipRate: 9,
  nearMissPitchDeg: 0.6,
  nearMissRollDeg: 0.8,
  hitPitchDeg: 3.5,
  hitRollDeg: 4.5,
  hitDropMps: 0.9,
};

/** What the rig reads each frame. */
export interface RigInput {
  /** Interpolated feet position. */
  feetX: number;
  feetY: number;
  feetZ: number;
  /** View angles, radians (heading 0 = north, clockwise; pitch up +). */
  heading: number;
  pitch: number;
  crouched: boolean;
  grounded: boolean;
  /** Horizontal speed, m/s. */
  speed: number;
  /** 0..1 while mantling, else null. */
  mantleProgress: number | null;
  /** Fall speed if the controller landed since the last frame, else 0. */
  landingSpeed: number;
  /** Seated (E-14): eye height above the seat, eased like a stance change. */
  seatEye?: number;
  /** Seated: the seat's pitch and roll as seen along the view, radians (added to the view). */
  tiltPitch?: number;
  tiltRoll?: number;
}

export interface CameraPose {
  x: number;
  y: number;
  z: number;
  /** Radians, ADR 0003 heading (the render camera uses rotation.y = -heading). */
  heading: number;
  pitch: number;
  roll: number;
  fov: number;
  /** Current eye height above the feet (without bob), m. */
  eyeHeight: number;
  /** Bob offset this frame, m (debug). */
  bob: number;
}

const DEG = Math.PI / 180;
const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

export class FirstPersonCameraRig {
  readonly tuning: CameraRigTuning;
  settings: CameraRigSettings;
  private eye: number;
  private phase = 0;
  private amp = 0;
  private dip = 0;
  private dipVel = 0;
  private kickP = 0;
  private kickPVel = 0;
  private kickR = 0;
  private kickRVel = 0;
  private dipTarget = 0;
  private dipNow = 0;
  readonly pose: CameraPose;

  constructor(settings: Partial<CameraRigSettings> = {}, tuning: Partial<CameraRigTuning> = {}) {
    this.settings = { ...DEFAULT_CAMERA_SETTINGS, ...settings };
    this.tuning = { ...DEFAULT_CAMERA_TUNING, ...tuning };
    this.eye = this.tuning.standEye;
    this.pose = {
      x: 0,
      y: 0,
      z: 0,
      heading: 0,
      pitch: 0,
      roll: 0,
      fov: this.settings.fov,
      eyeHeight: this.eye,
      bob: 0,
    };
  }

  /** Snaps springs and eye height (after a teleport or a checkpoint load). */
  reset(crouched = false): void {
    this.eye = crouched ? this.tuning.crouchEye : this.tuning.standEye;
    this.phase = 0;
    this.amp = 0;
    this.dip = 0;
    this.dipVel = 0;
    this.kickP = this.kickPVel = this.kickR = this.kickRVel = 0;
    this.dipTarget = this.dipNow = 0;
  }

  /**
   * E-23: dips the view by `deg` degrees (0 = level), eased. Visual only (aim is the player's
   * own pitch): the loading stages use it so the hands, low in the frame, come into view.
   * Halved with head bob off, like the recoil kick.
   */
  setViewDip(deg: number): void {
    this.dipTarget = Math.max(0, Math.min(30, deg)) * DEG * (this.settings.headBob ? 1 : 0.5);
  }

  /** The view dip in effect this frame, radians (the first-person arms counter it). */
  get viewDip(): number {
    return this.dipNow;
  }

  /**
   * Recoil impulse (E-07): the view jumps up by about `pitchDeg` and rolls by `rollDeg`,
   * then springs back. Visual only; aim is the player's own pitch. Halved with head bob off.
   */
  kick(pitchDeg: number, rollDeg = 0): void {
    const gain = this.settings.headBob ? 1 : 0.5;
    const w = Math.sqrt(this.tuning.kickK);
    // Velocity that peaks near the requested offset for this spring.
    this.kickPVel += pitchDeg * DEG * w * 1.6 * gain;
    this.kickRVel += rollDeg * DEG * w * 1.6 * gain;
  }

  /**
   * E-15: a ball went by on `side` (1 right, -1 left): a small flinch of the head away from
   * it. Visual only, halved with head bob off (like the recoil kick).
   */
  nearMiss(side: 1 | -1): void {
    this.kick(this.tuning.nearMissPitchDeg, -side * this.tuning.nearMissRollDeg);
  }

  /** E-15: struck from `side`: the view is knocked down and over, and the body gives. */
  struck(side: 1 | -1): void {
    this.kick(-this.tuning.hitPitchDeg, -side * this.tuning.hitRollDeg);
    this.dipVel -= this.tuning.hitDropMps * (this.settings.headBob ? 1 : 0.5);
  }

  /** `simDt` is this frame's sim seconds (0 while paused). */
  update(input: RigInput, simDt: number): CameraPose {
    const t = this.tuning;
    const s = this.settings;
    const dt = Math.max(0, Math.min(simDt, 0.1));

    // Eye height: constant-rate ease so a full stance change takes eyeEaseSeconds.
    const targetEye = input.seatEye ?? (input.crouched ? t.crouchEye : t.standEye);
    const rate = (t.standEye - t.crouchEye) / Math.max(t.eyeEaseSeconds, 1e-3);
    const de = targetEye - this.eye;
    this.eye += clamp(de, -rate * dt, rate * dt);

    // Head bob from stride distance; amplitude eases in and out (no pop on stop or jump).
    const speedK = clamp((input.speed - 0.2) / Math.max(t.walkSpeed - 0.2, 1e-3), 0, 1);
    const runK = clamp(
      (input.speed - t.walkSpeed) / Math.max(t.runSpeed - t.walkSpeed, 1e-3),
      0,
      1,
    );
    const targetAmp =
      s.headBob && input.grounded && input.mantleProgress === null
        ? speedK * (1 + (t.runBobGain - 1) * runK) * s.bobScale
        : 0;
    this.amp += (targetAmp - this.amp) * (1 - Math.exp(-dt * 10));
    const stride = t.strideWalk + (t.strideRun - t.strideWalk) * runK;
    if (input.grounded) this.phase += (input.speed * dt * Math.PI) / stride;
    if (this.phase > 1e6) this.phase %= Math.PI * 2;
    // Vertical: down at each footfall (twice per stride cycle); lateral: once per cycle.
    const bobY = -Math.abs(Math.sin(this.phase)) * t.bobY * this.amp + t.bobY * this.amp * 0.5;
    const bobX = Math.sin(this.phase * 0.5) * t.bobX * this.amp;
    const roll = Math.sin(this.phase * 0.5) * t.bobRollDeg * DEG * this.amp;

    // Landing spring.
    if (input.landingSpeed > 0) {
      const gain = s.headBob ? 1 : 0.5;
      this.dipVel -= Math.min(input.landingSpeed * t.landDipPerMps, t.landDipMax) * 9 * gain;
    }
    // The springs are stiff: a slow frame is cut into 60 Hz pieces, or they ring up without bound.
    const pieces = Math.ceil(dt * 60 - 1e-6);
    const h = pieces > 0 ? dt / pieces : 0;
    for (let i = 0; i < pieces; i++) {
      const w = Math.sqrt(t.springK);
      const acc = -t.springK * this.dip - 2 * t.springZeta * w * this.dipVel;
      this.dipVel += acc * h;
      this.dip += this.dipVel * h;
    }
    if (Math.abs(this.dip) < 1e-5 && Math.abs(this.dipVel) < 1e-4) this.dip = this.dipVel = 0;

    // Loading-stage view dip: an exponential ease (frozen with the sim, like the springs).
    if (dt > 0) this.dipNow += (this.dipTarget - this.dipNow) * (1 - Math.exp(-t.dipRate * dt));
    else if (this.dipTarget === 0 && Math.abs(this.dipNow) < 1e-6) this.dipNow = 0;

    // Recoil kick springs (the same 60 Hz pieces).
    for (let i = 0; i < pieces; i++) {
      const k = t.kickK;
      const c = 2 * t.kickZeta * Math.sqrt(k);
      this.kickPVel += (-k * this.kickP - c * this.kickPVel) * h;
      this.kickP += this.kickPVel * h;
      this.kickRVel += (-k * this.kickR - c * this.kickRVel) * h;
      this.kickR += this.kickRVel * h;
    }

    // Mantle: a short dip of the view as the body pulls up.
    let mantlePitch = 0;
    let mantleY = 0;
    if (input.mantleProgress !== null) {
      const k = Math.sin(Math.PI * clamp(input.mantleProgress, 0, 1));
      mantlePitch = -t.mantlePitchDeg * DEG * k;
      mantleY = -t.mantleDrop * k;
    }

    const sinH = Math.sin(input.heading);
    const cosH = Math.cos(input.heading);
    const p = this.pose;
    // Lateral bob moves along the camera's right vector (cos h, 0, sin h).
    p.x = input.feetX + cosH * bobX;
    p.z = input.feetZ + sinH * bobX;
    p.y = input.feetY + this.eye + bobY + this.dip + mantleY;
    p.heading = input.heading;
    p.pitch = clamp(
      input.pitch + mantlePitch + this.kickP + (input.tiltPitch ?? 0) - this.dipNow,
      -t.pitchLimitDeg * DEG,
      t.pitchLimitDeg * DEG,
    );
    p.roll = roll + this.kickR + (input.tiltRoll ?? 0);
    p.fov = clamp(s.fov, 50, 100);
    p.eyeHeight = this.eye;
    p.bob = bobY;
    return p;
  }
}
