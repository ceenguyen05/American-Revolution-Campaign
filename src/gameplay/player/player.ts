/**
 * The player: input -> character controller every fixed step, controller -> camera rig
 * every rendered frame. Registers the Player debug panel, a `player` section in
 * `state()`, bus events for audio and HUD, and the `teleport` command for the test hook.
 *
 * Input order each step: a queued script (`__game.input`, replays) wins; otherwise the
 * keyboard and mouse. Mouse look is applied per rendered frame in real time.
 *
 * Seats (E-14): `sit(seat)` puts the player in a seat (a boat thwart) that another system
 * moves. While seated the controller does not walk; the movement keys become
 * `seatIntent` (steer, pace up / down, hard, low) for that system, the camera rides the
 * seat's interpolated pose (its pitch and roll included), the view turns with the seat's
 * yaw and the controller is kept at the seat so positions read elsewhere stay true.
 * A horse (E-10) uses the same seat: A/D turn, W / S step the gait, Shift gallops, C pulls
 * up, and interact (E) mounts and dismounts through `onInteract`.
 */
import type { DebugControls } from '../../core/debug/registry';
import type { Engine } from '../../core/engine';
import type { ScriptedStep } from '../../core/input-script';
import {
  CharacterController,
  type CharacterInput,
  type CharacterTuning,
  type Vec3,
} from '../../physics/character';
import type { PhysicsWorld } from '../../physics/world';
import { FirstPersonCameraRig, type CameraPose, type CameraRigSettings } from './camera-rig';
import type { InputDevice } from './input';
import { MAX_PUSH_SPEED, personalSpacePush, type PlayerBodies, type Push } from './personal-space';

declare module '../../core/game-events' {
  interface GameEvents {
    /** The player landed; `speed` is the fall speed in m/s (footstep / thud audio, HUD). */
    'player.landed': { speed: number };
    'player.jumped': { x: number; y: number; z: number };
    'player.mantled': { height: number };
    /** The interact key was pressed while interact is not locked (S-41). */
    'player.interact': { x: number; y: number; z: number; heading: number };
  }
}

/** Pose of a seat in map space for one fixed step. */
export interface SeatPose {
  /** Seat surface position, m. */
  x: number;
  y: number;
  z: number;
  /** Radians: heading of the seat (ADR 0003), pitch bow up +, roll starboard down +. */
  yaw: number;
  pitch: number;
  roll: number;
  /** Eye height above the seat, m. */
  eye: number;
}

/** A seat the player rides in. The owner updates both poses every fixed step. */
export interface PlayerSeat {
  readonly kind: string;
  readonly pose: SeatPose;
  readonly prevPose: SeatPose;
}

/** Movement input while seated (keys: A/D steer, W/S pace up/down, Shift hard, C low). */
export interface SeatIntent {
  steer: number;
  paceUp: boolean;
  paceDown: boolean;
  hard: boolean;
  low: boolean;
}

export interface PlayerSettings extends CameraRigSettings {
  /** Degrees of turn per pixel of mouse movement. */
  mouseSensitivity: number;
  invertY: boolean;
  /** Crouch key toggles instead of hold. */
  crouchToggle: boolean;
}

export const DEFAULT_PLAYER_SETTINGS: Readonly<PlayerSettings> = {
  fov: 70,
  headBob: true,
  bobScale: 1,
  mouseSensitivity: 0.08,
  invertY: false,
  crouchToggle: false,
};

export interface PlayerOptions {
  /** Feet position. */
  spawn: Vec3;
  /** Radians, 0 = north, clockwise. */
  heading?: number;
  input?: InputDevice | null;
  settings?: Partial<PlayerSettings>;
  tuning?: Partial<CharacterTuning>;
  /** Ground height lookup, for teleports without a y. */
  groundAt?: (x: number, z: number) => number;
}

/** JSON view for `state().sections.player` and the debug panel. */
export interface PlayerStateView {
  pos: [number, number, number];
  velocity: [number, number, number];
  speed: number;
  /** E-08c: the pace cap a pair holds the player to, m/s (null: none). */
  speedLimit: number | null;
  grounded: boolean;
  stance: string;
  crouched: boolean;
  standBlocked: boolean;
  mantle: { progress: number; height: number; duration: number } | null;
  heading: number;
  pitch: number;
  eyeHeight: number;
  fov: number;
  headBob: boolean;
  steps: number;
  scriptedPending: number;
  pointerLocked: boolean;
  /** Control locks in force (ADR 0012 S-41). */
  locks: {
    move: boolean;
    fire: boolean;
    interact: boolean;
    look: boolean;
    pointer: boolean;
    sources: string[];
  };
  /** Interact presses that got through (not locked). */
  interacts: number;
  /** Seat kind while seated (E-14), else null. */
  seat: string | null;
}

const DEG = Math.PI / 180;

/** Where the player stands and faces (`player.pose`, `player.place`). */
export interface PlayerPose {
  x: number;
  y: number;
  z: number;
  headingDeg: number;
  pitchDeg?: number;
}
/** Shortest signed angle from b to a, radians. */
const angleDelta = (a: number, b: number): number => {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  else if (d < -Math.PI) d += Math.PI * 2;
  return d;
};
const SEAT_PRESSES = ['forward', 'back', 'crouch', 'jump'] as const;
const r3 = (v: number): number => Math.round(v * 1000) / 1000;

export class Player {
  readonly controller: CharacterController;
  readonly rig: FirstPersonCameraRig;
  readonly settings: PlayerSettings;
  /** View angles, radians. */
  heading: number;
  pitch = 0;

  private crouchWanted = false;
  /** Seat the player rides in (E-14), or null on foot. */
  seat: PlayerSeat | null = null;
  /** Seated movement input gathered this step. */
  readonly seatIntent: SeatIntent = {
    steer: 0,
    paceUp: false,
    paceDown: false,
    hard: false,
    low: false,
  };
  private seatYaw = 0;
  private lowToggled = false;
  private prevScriptMoveY = 0;
  private pendingLanding = 0;
  private interactHeld = false;
  private interacts = 0;
  private readonly interactListeners = new Set<() => void>();
  /** Keyboard and mouse (null in tests); the weapon reads its actions from it too. */
  readonly input: InputDevice | null;
  private readonly groundAt: ((x: number, z: number) => number) | null;
  private readonly charInput: CharacterInput = {
    moveX: 0,
    moveY: 0,
    heading: 0,
    run: false,
    jump: false,
    crouch: false,
  };

  constructor(
    private readonly engine: Engine,
    readonly physics: PhysicsWorld,
    options: PlayerOptions,
  ) {
    this.settings = { ...DEFAULT_PLAYER_SETTINGS, ...options.settings };
    this.controller = new CharacterController(physics, options.spawn, options.tuning);
    this.rig = new FirstPersonCameraRig(this.settings);
    this.heading = options.heading ?? 0;
    this.input = options.input ?? null;
    this.groundAt = options.groundAt ?? null;
  }

  get pose(): CameraPose {
    return this.rig.pose;
  }

  /** Hooks into physics (pre-step), the frame loop, state, debug and the test hook. */
  attach(): () => void {
    const e = this.engine;
    const disposers = [
      this.physics.addPrePhysics('player', (dt) => this.step(dt)),
      e.addFrameSystem('player-camera', (alpha, t) => this.frame(alpha, t.simDt)),
      e.addStateSection('player', () => this.view()),
      e.addCommand('teleport', (x, z, y) => this.teleport(Number(x), Number(z), y)),
      // Checkpoints (E-35): where the player stands and faces, and putting them back there.
      e.addCommand('player.pose', () => this.poseNow()),
      e.addCommand('player.place', (pose) => this.place(pose as PlayerPose)),
      // E-15: being shot at is felt: a flinch for a ball going by, a knock for one that hits.
      e.bus.on('npc.nearMiss', (at) => this.rig.nearMiss(this.sideOf(at.x, at.z))),
      e.bus.on('npc.playerHit', (at) => this.rig.struck(this.sideOf(at.x, at.z))),
      e.debug.register('Player', (ui) => this.buildPanel(ui)),
    ];
    // Show the spawn pose before the first frame.
    this.frame(1, 0);
    return () => {
      for (const d of disposers) d();
    };
  }

  /** E-15: which side of the view a place lies on: 1 right, -1 left. */
  private sideOf(x: number, z: number): 1 | -1 {
    const f = this.controller.state.feet;
    const h = this.rig.pose.heading;
    return (x - f.x) * Math.cos(h) + (z - f.z) * Math.sin(h) >= 0 ? 1 : -1;
  }

  /**
   * Calls `fn` inside the fixed step on every interact press that is not locked, before the
   * bus event (E-10: mounting and dismounting a horse are step-exact).
   */
  onInteract(fn: () => void): () => void {
    this.interactListeners.add(fn);
    return () => this.interactListeners.delete(fn);
  }

  /** One fixed step: gather intent, run the controller, publish events. */
  step(dt: number): void {
    if (this.seat) {
      this.gatherSeatInput();
      this.emitInteract();
      return;
    }
    const intent = this.gatherInput();
    this.emitInteract();
    this.controller.step(intent, dt);
    this.keepApart(dt);
    const s = this.controller.state;
    if (s.landedThisStep) {
      this.pendingLanding = Math.max(this.pendingLanding, s.landingSpeed);
      this.engine.bus.emit('player.landed', { speed: r3(s.landingSpeed) });
    }
    if (s.jumpedThisStep) {
      this.engine.bus.emit('player.jumped', { x: s.feet.x, y: s.feet.y, z: s.feet.z });
    }
    if (s.mantledThisStep && s.mantle) {
      this.engine.bus.emit('player.mantled', { height: r3(s.mantle.height) });
    }
  }

  /** Men the player may not walk through (the NPC system sets it); null: none. */
  bodies: PlayerBodies | null = null;
  private readonly push: Push = { x: 0, z: 0 };

  /** Pushes the player out of any man's personal space (see personal-space.ts). */
  private keepApart(dt: number): void {
    const b = this.bodies;
    if (!b) return;
    const f = this.controller.state.feet;
    const p = personalSpacePush(f.x, f.z, b, MAX_PUSH_SPEED * dt, this.push);
    if (p.x !== 0 || p.z !== 0) this.controller.nudge(p.x, p.z);
  }

  /**
   * Sits the player in `seat`. Presses made on foot are dropped so none changes the pace
   * on the first seated step.
   */
  sit(seat: PlayerSeat): void {
    this.seat = seat;
    this.seatYaw = seat.pose.yaw;
    this.lowToggled = false;
    this.prevScriptMoveY = 0;
    if (this.input) for (const a of SEAT_PRESSES) this.input.consumePressed(a);
    this.syncSeat();
    this.rig.reset(false);
  }

  /** Leaves the seat; the feet go to `at` (ground under it when y is omitted) or stay put. */
  stand(at?: { x: number; z: number; y?: number }): void {
    const seat = this.seat;
    if (!seat) return;
    const p = seat.pose;
    if (at) this.teleport(at.x, at.z, at.y);
    else this.teleport(p.x, p.z, p.y + 0.05);
  }

  /**
   * The seat owner calls this after moving the seat each step: the view turns with the
   * seat's yaw and the controller follows the seat.
   */
  syncSeat(): void {
    const seat = this.seat;
    if (!seat) return;
    const p = seat.pose;
    const dyaw = angleDelta(p.yaw, this.seatYaw);
    this.seatYaw = p.yaw;
    if (dyaw !== 0) {
      const twoPi = Math.PI * 2;
      this.heading = (((this.heading + dyaw) % twoPi) + twoPi) % twoPi;
    }
    this.controller.teleport({ x: p.x, y: p.y, z: p.z });
  }

  /** One rendered frame: mouse look (real time), then the camera pose (sim time). */
  frame(alpha: number, simDt: number): CameraPose {
    if (this.input && !this.engine.scriptedInput.active) {
      const { dx, dy } = this.input.consumeLook();
      if ((dx !== 0 || dy !== 0) && !this.engine.controls.lookLocked)
        this.look(
          dx * this.settings.mouseSensitivity,
          -dy * this.settings.mouseSensitivity * (this.settings.invertY ? -1 : 1),
        );
    }
    const a = Math.min(Math.max(alpha, 0), 1);
    if (this.seat) return this.seatedFrame(this.seat, a, simDt);
    const s = this.controller.state;
    const m = s.mantle;
    const pose = this.rig.update(
      {
        feetX: s.prevFeet.x + (s.feet.x - s.prevFeet.x) * a,
        feetY: s.prevFeet.y + (s.feet.y - s.prevFeet.y) * a,
        feetZ: s.prevFeet.z + (s.feet.z - s.prevFeet.z) * a,
        heading: this.heading,
        pitch: this.pitch,
        crouched: s.crouched,
        grounded: s.grounded,
        speed: s.speed,
        mantleProgress: m ? m.elapsed / m.duration : null,
        landingSpeed: this.pendingLanding,
      },
      simDt,
    );
    this.pendingLanding = 0;
    return pose;
  }

  private seatedFrame(seat: PlayerSeat, a: number, simDt: number): CameraPose {
    const c = seat.pose;
    const q = seat.prevPose;
    const lerp = (x: number, y: number): number => x + (y - x) * a;
    const yaw = q.yaw + angleDelta(c.yaw, q.yaw) * a;
    const pitch = lerp(q.pitch, c.pitch);
    const roll = lerp(q.roll, c.roll);
    // The seat's pitch and roll as seen along the view direction.
    const rel = this.heading - yaw;
    const cr = Math.cos(rel);
    const sr = Math.sin(rel);
    const pose = this.rig.update(
      {
        feetX: lerp(q.x, c.x),
        feetY: lerp(q.y, c.y),
        feetZ: lerp(q.z, c.z),
        heading: this.heading,
        pitch: this.pitch,
        crouched: false,
        grounded: false,
        speed: 0,
        mantleProgress: null,
        landingSpeed: 0,
        seatEye: lerp(q.eye, c.eye),
        tiltPitch: pitch * cr - roll * sr,
        tiltRoll: roll * cr + pitch * sr,
      },
      simDt,
    );
    this.pendingLanding = 0;
    return pose;
  }

  /** Turns the view by degrees (yaw right +, pitch up +). */
  look(yawDeg: number, pitchDeg: number): void {
    const twoPi = Math.PI * 2;
    this.heading = (((this.heading + yawDeg * DEG) % twoPi) + twoPi) % twoPi;
    const lim = this.rig.tuning.pitchLimitDeg * DEG;
    this.pitch = Math.min(lim, Math.max(-lim, this.pitch + pitchDeg * DEG));
  }

  /** Feet, heading (degrees, 0 north, clockwise) and pitch, for a checkpoint. */
  poseNow(): PlayerPose {
    const f = this.controller.state.feet;
    return {
      x: r3(f.x),
      y: r3(f.y),
      z: r3(f.z),
      headingDeg: r3(this.heading / DEG),
      pitchDeg: r3(this.pitch / DEG),
    };
  }

  /** Puts the player back at a saved pose (a checkpoint restore); takes them out of any seat. */
  place(pose: PlayerPose): void {
    this.teleport(pose.x, pose.z, pose.y);
    const twoPi = Math.PI * 2;
    this.heading = (((pose.headingDeg * DEG) % twoPi) + twoPi) % twoPi;
    const lim = this.rig.tuning.pitchLimitDeg * DEG;
    this.pitch = Math.min(lim, Math.max(-lim, (pose.pitchDeg ?? 0) * DEG));
  }

  /** Feet to (x, z) on the ground, or to y if given. */
  teleport(x: number, z: number, y?: unknown): void {
    if (!Number.isFinite(x) || !Number.isFinite(z))
      throw new RangeError('teleport needs finite x and z');
    // A teleport takes the player out of any seat.
    if (this.seat) {
      this.seat = null;
      const si = this.seatIntent;
      si.steer = 0;
      si.paceUp = si.paceDown = si.hard = si.low = false;
    }
    const yy =
      typeof y === 'number' && Number.isFinite(y)
        ? y
        : this.groundAt
          ? this.groundAt(x, z) + 0.05
          : this.controller.state.feet.y;
    this.controller.teleport({ x, y: yy, z });
    this.rig.reset(this.controller.state.crouched);
  }

  view(): PlayerStateView {
    const s = this.controller.state;
    const m = s.mantle;
    return {
      pos: [r3(s.feet.x), r3(s.feet.y), r3(s.feet.z)],
      velocity: [r3(s.velocity.x), r3(s.velocity.y), r3(s.velocity.z)],
      speed: r3(s.speed),
      speedLimit: Number.isFinite(this.controller.speedLimit)
        ? r3(this.controller.speedLimit)
        : null,
      grounded: s.grounded,
      stance: this.controller.stance,
      crouched: s.crouched,
      standBlocked: s.standBlocked,
      mantle: m
        ? { progress: r3(m.elapsed / m.duration), height: r3(m.height), duration: r3(m.duration) }
        : null,
      heading: r3(this.heading / DEG),
      pitch: r3(this.pitch / DEG),
      eyeHeight: r3(this.rig.pose.eyeHeight),
      fov: this.rig.pose.fov,
      headBob: this.settings.headBob,
      steps: s.steps,
      scriptedPending: this.engine.scriptedInput.pendingSteps,
      pointerLocked: this.input?.pointerLocked ?? false,
      locks: this.engine.controls.view(),
      interacts: this.interacts,
      seat: this.seat?.kind ?? null,
    };
  }

  /** Applies changed settings (Settings screen, debug panel). */
  applySettings(patch: Partial<PlayerSettings>): void {
    Object.assign(this.settings, patch);
    this.rig.settings = {
      fov: this.settings.fov,
      headBob: this.settings.headBob,
      bobScale: this.settings.bobScale,
    };
  }

  // --- internals -----------------------------------------------------------------

  /** The scripted step taken this step (the weapon reads its held actions from it). */
  scriptedStep: ScriptedStep | null = null;

  private gatherInput(): CharacterInput {
    const ci = this.charInput;
    const scripted = this.engine.scriptedInput.next();
    this.scriptedStep = scripted;
    if (this.engine.controls.moveLocked) {
      // S-41: no movement while the mission holds; the script/keys are still consumed so
      // nothing fires late when the hold ends. Look stays free unless locked too.
      if (scripted && !this.engine.controls.lookLocked) {
        if (scripted.lookYawDeg !== 0 || scripted.lookPitchDeg !== 0)
          this.look(scripted.lookYawDeg, scripted.lookPitchDeg);
      }
      if (this.input) {
        this.input.consumePressed('jump');
        this.input.consumePressed('crouch');
      }
      ci.moveX = ci.moveY = 0;
      ci.run = ci.jump = false;
      ci.crouch = this.crouchWanted;
      ci.heading = this.heading;
      return ci;
    }
    if (scripted) {
      this.applyScripted(scripted);
      return ci;
    }
    const dev = this.input;
    if (!dev) {
      ci.moveX = ci.moveY = 0;
      ci.run = ci.jump = false;
      ci.crouch = this.crouchWanted;
      ci.heading = this.heading;
      return ci;
    }
    ci.moveX = (dev.held('right') ? 1 : 0) - (dev.held('left') ? 1 : 0);
    ci.moveY = (dev.held('forward') ? 1 : 0) - (dev.held('back') ? 1 : 0);
    ci.run = dev.held('run');
    // A tap shorter than one step still counts as a press.
    ci.jump = dev.consumePressed('jump') || dev.held('jump');
    if (this.settings.crouchToggle) {
      if (dev.consumePressed('crouch')) this.crouchWanted = !this.crouchWanted;
    } else {
      dev.consumePressed('crouch');
      this.crouchWanted = dev.held('crouch');
    }
    ci.crouch = this.crouchWanted;
    ci.heading = this.heading;
    return ci;
  }

  private emitInteract(): void {
    if (this.consumeInteract() && !this.engine.controls.interactLocked) {
      this.interacts++;
      for (const fn of this.interactListeners) fn();
      const f = this.controller.state.feet;
      // Delivered at once, not queued: the level layer may claim the key (a man spoken to from the
      // saddle) before the horse's own step reads it as a dismount.
      this.engine.bus.emitNow('player.interact', {
        x: f.x,
        y: f.y,
        z: f.z,
        heading: this.heading,
      });
    }
  }

  /**
   * Seated input: A/D steer, a W / S press steps the pace up / down, Shift held pulls hard,
   * C holds low (a toggle when crouch toggles). Scripts: moveX steers, moveY crossing
   * zero is a pace press, `run` and `crouch` are holds. Nothing gets through while move is
   * locked (cards, cutscenes); the seat owner keeps its standing orders.
   */
  private gatherSeatInput(): void {
    const si = this.seatIntent;
    si.steer = 0;
    si.paceUp = si.paceDown = si.hard = si.low = false;
    const scripted = this.engine.scriptedInput.next();
    this.scriptedStep = scripted;
    const dev = this.input;
    if (scripted && (scripted.lookYawDeg !== 0 || scripted.lookPitchDeg !== 0)) {
      if (!this.engine.controls.lookLocked) this.look(scripted.lookYawDeg, scripted.lookPitchDeg);
    }
    const prevY = this.prevScriptMoveY;
    this.prevScriptMoveY = scripted ? scripted.moveY : 0;
    if (this.engine.controls.moveLocked) {
      if (dev) for (const a of SEAT_PRESSES) dev.consumePressed(a);
      return;
    }
    if (scripted) {
      si.steer = scripted.moveX;
      si.paceUp = scripted.moveY > 0 && prevY <= 0;
      si.paceDown = scripted.moveY < 0 && prevY >= 0;
      si.hard = scripted.hold.has('run');
      si.low = scripted.hold.has('crouch');
      return;
    }
    if (!dev) return;
    si.steer = (dev.held('right') ? 1 : 0) - (dev.held('left') ? 1 : 0);
    si.paceUp = dev.consumePressed('forward');
    si.paceDown = dev.consumePressed('back');
    si.hard = dev.held('run');
    dev.consumePressed('jump');
    if (this.settings.crouchToggle) {
      if (dev.consumePressed('crouch')) this.lowToggled = !this.lowToggled;
      si.low = this.lowToggled;
    } else {
      dev.consumePressed('crouch');
      si.low = dev.held('crouch');
    }
  }

  /** Interact edge from the script (held set) or the keyboard. */
  private consumeInteract(): boolean {
    const s = this.scriptedStep;
    if (s) {
      const held = s.hold.has('interact');
      const edge = held && !this.interactHeld;
      this.interactHeld = held;
      return edge;
    }
    this.interactHeld = false;
    return this.input?.consumePressed('interact') ?? false;
  }

  private applyScripted(f: ScriptedStep): void {
    if ((f.lookYawDeg !== 0 || f.lookPitchDeg !== 0) && !this.engine.controls.lookLocked)
      this.look(f.lookYawDeg, f.lookPitchDeg);
    const ci = this.charInput;
    ci.moveX = f.moveX;
    ci.moveY = f.moveY;
    ci.run = f.hold.has('run');
    ci.jump = f.hold.has('jump');
    this.crouchWanted = f.hold.has('crouch');
    ci.crouch = this.crouchWanted;
    ci.heading = this.heading;
  }

  private buildPanel(ui: DebugControls): void {
    const c = this.controller;
    const t = c.tuning;
    ui.text('position', () => this.view().pos.join(', '));
    ui.number('speed m/s', () => r3(c.state.speed));
    ui.text('stance', () => `${c.stance}${c.state.standBlocked ? ' (no headroom)' : ''}`);
    ui.text('grounded', () => (c.state.grounded ? 'yes' : `no (${c.state.airTime.toFixed(2)} s)`));
    ui.text('mantle', () => {
      const m = c.state.mantle;
      return m ? `${Math.round((m.elapsed / m.duration) * 100)}% of ${m.height.toFixed(2)} m` : '-';
    });
    ui.text(
      'view',
      () => `${(this.heading / DEG).toFixed(1)} / ${(this.pitch / DEG).toFixed(1)} deg`,
    );
    ui.text('pointer', () => (this.input?.pointerLocked ? 'locked' : 'click the game to look'));

    const cam = ui.folder('Camera');
    cam.number(
      'fov',
      () => this.settings.fov,
      (v) => this.applySettings({ fov: v }),
      { min: 50, max: 100, step: 1 },
    );
    cam.toggle(
      'head bob',
      () => this.settings.headBob,
      (v) => this.applySettings({ headBob: v }),
    );
    cam.number(
      'bob scale',
      () => this.settings.bobScale,
      (v) => this.applySettings({ bobScale: v }),
      { min: 0, max: 1.5, step: 0.05 },
    );
    cam.number(
      'mouse deg/px',
      () => this.settings.mouseSensitivity,
      (v) => this.applySettings({ mouseSensitivity: v }),
      { min: 0.01, max: 0.5, step: 0.01 },
    );
    cam.toggle(
      'crouch toggles',
      () => this.settings.crouchToggle,
      (v) => this.applySettings({ crouchToggle: v }),
    );

    const move = ui.folder('Movement');
    const num = (
      label: string,
      key: keyof CharacterTuning,
      min: number,
      max: number,
      step: number,
      kcc = false,
    ): void =>
      move.number(
        label,
        () => t[key],
        (v) => {
          t[key] = v;
          if (kcc) c.applyKccTuning();
        },
        { min, max, step },
      );
    num('walk m/s', 'walkSpeed', 0.5, 4, 0.05);
    num('run m/s', 'runSpeed', 2, 8, 0.05);
    num('crouch m/s', 'crouchSpeed', 0.3, 3, 0.05);
    num('accel m/s2', 'accel', 1, 40, 0.5);
    num('decel m/s2', 'decel', 1, 40, 0.5);
    num('air control', 'airControl', 0, 1, 0.05);
    num('gravity', 'gravity', 5, 30, 0.1);
    num('jump m/s', 'jumpSpeed', 0, 8, 0.05);
    num('step m', 'stepHeight', 0, 0.6, 0.01, true);
    num('max slope deg', 'maxSlopeDeg', 10, 70, 1, true);
    num('mantle max m', 'mantleMax', 0.5, 2, 0.05);
    move.button('copy tuning', () => {
      const snippet = `export const PLAYER_TUNING: Partial<CharacterTuning> = ${JSON.stringify(t, null, 2)};\n`;
      void navigator.clipboard?.writeText(snippet).catch(() => {});
    });
  }
}
