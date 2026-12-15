/**
 * First-person character controller (ADR 0005 §6): Rapier's KinematicCharacterController
 * on a capsule in the PLAYER group, with our own movement model on top.
 *
 * - Walk / run / crouch speeds with acceleration and friction tuned for a person carrying
 *   18th-century kit: no instant stops, no air acceleration past the ground target (so no
 *   strafe-jumping or bunny-hopping), slower backwards and sideways.
 * - Gravity, a modest jump with coyote time, a jump buffer and a landing cooldown.
 * - Slope limit, autostep and snap-to-ground from the KCC.
 * - Crouch swaps the capsule height with the feet fixed; standing up checks headroom first.
 * - Mantle onto low obstacles: shape-cast forward for a wall, ray down for the top, capsule
 *   overlap checks for headroom, then a short scripted curve with the KCC off.
 *
 * Positions are feet positions (the bottom of the capsule), in metres, map-local. Headings
 * follow ADR 0003 §7: 0 = north (-z), clockwise; forward = (sin h, 0, -cos h).
 * Pure sim code: no three.js, no wall time, no randomness.
 */
import type {
  CharacterCollision,
  Collider,
  KinematicCharacterController,
  RigidBody,
  Vector,
} from '@dimforge/rapier3d-simd-compat';
import { CollisionGroups, Group, interactionGroups } from './groups';
import type { PhysicsWorld } from './world';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface CharacterTuning {
  /** Capsule radius, m. */
  radius: number;
  /** Capsule cylinder half-height standing (total height = 2 x (half + radius)). */
  standHalfHeight: number;
  /** Capsule cylinder half-height crouched. */
  crouchHalfHeight: number;
  /** KCC skin offset, m. */
  skin: number;
  stepHeight: number;
  stepMinWidth: number;
  maxSlopeDeg: number;
  slideSlopeDeg: number;
  snapDistance: number;
  /** m/s */
  walkSpeed: number;
  runSpeed: number;
  crouchSpeed: number;
  /** Speed multiplier moving straight sideways / straight back (blends with direction). */
  strafeFactor: number;
  backFactor: number;
  /** Run only counts when forward input is at least this share of the move input. */
  runForwardMin: number;
  /** Ground acceleration towards the target velocity, m/s². */
  accel: number;
  /** Ground deceleration when stopping or reversing, m/s². */
  decel: number;
  /** Share of `accel` available in the air. */
  airControl: number;
  /** m/s² (a little above 9.81 so jumps feel weighty, not floaty). */
  gravity: number;
  maxFallSpeed: number;
  /** Take-off speed, m/s. 3.5 m/s at 12 m/s² clears ~0.5 m. */
  jumpSpeed: number;
  /** Seconds after landing before the next jump. */
  jumpCooldown: number;
  /** Seconds after walking off an edge in which a jump still counts. */
  coyoteTime: number;
  /** Seconds a jump press is remembered before landing. */
  jumpBuffer: number;
  /** Landing faster than this (m/s down) costs horizontal speed. */
  hardLandingSpeed: number;
  /** Share of horizontal speed kept after a hard landing. */
  hardLandingKeep: number;
  /** Mantle height range above the feet, m. */
  mantleMin: number;
  mantleMax: number;
  /** How far ahead of the capsule surface a wall can be, m. */
  mantleReach: number;
  /** Mantle duration at the lowest and highest ledge, s. */
  mantleTimeMin: number;
  mantleTimeMax: number;
  /** Seconds of pushing forward against a ledge before the mantle starts without jump. */
  mantlePushTime: number;
  /** Kg, for pushing light dynamic props. */
  mass: number;
}

export const DEFAULT_CHARACTER_TUNING: Readonly<CharacterTuning> = {
  radius: 0.3,
  standHalfHeight: 0.6,
  crouchHalfHeight: 0.25,
  skin: 0.02,
  stepHeight: 0.35,
  stepMinWidth: 0.2,
  maxSlopeDeg: 45,
  slideSlopeDeg: 50,
  snapDistance: 0.3,
  walkSpeed: 2.0,
  runSpeed: 4.4,
  crouchSpeed: 1.1,
  strafeFactor: 0.8,
  backFactor: 0.6,
  runForwardMin: 0.5,
  accel: 9,
  decel: 11,
  airControl: 0.2,
  gravity: 12,
  maxFallSpeed: 40,
  jumpSpeed: 3.5,
  jumpCooldown: 0.3,
  coyoteTime: 0.1,
  jumpBuffer: 0.12,
  hardLandingSpeed: 5,
  hardLandingKeep: 0.6,
  mantleMin: 0.45,
  mantleMax: 1.25,
  mantleReach: 0.6,
  mantleTimeMin: 0.45,
  mantleTimeMax: 0.7,
  mantlePushTime: 0.15,
  mass: 80,
};

/** One fixed step of intent. */
export interface CharacterInput {
  /** -1..1 right. */
  moveX: number;
  /** -1..1 forward. */
  moveY: number;
  /** Radians, 0 = north, clockwise. */
  heading: number;
  run: boolean;
  /** Held; the controller acts on the press edge. */
  jump: boolean;
  /** Held = wants to be crouched (toggle logic lives in the input layer). */
  crouch: boolean;
}

export const NO_INPUT: Readonly<CharacterInput> = {
  moveX: 0,
  moveY: 0,
  heading: 0,
  run: false,
  jump: false,
  crouch: false,
};

export interface Ledge {
  /** Feet position on top of the obstacle. */
  top: Vec3;
  /** Ledge height above the current feet, m. */
  height: number;
  /** Gap from the capsule surface to the wall, m. */
  wallDistance: number;
}

export interface MantleState {
  from: Vec3;
  to: Vec3;
  height: number;
  elapsed: number;
  duration: number;
}

export type Stance = 'stand' | 'crouch' | 'mantle';

/** Plain-data controller state; JSON-safe. */
export interface CharacterState {
  feet: Vec3;
  /** Feet at the previous step (render interpolation). */
  prevFeet: Vec3;
  velocity: Vec3;
  grounded: boolean;
  crouched: boolean;
  /** Wants to stand but there is no headroom. */
  standBlocked: boolean;
  mantle: MantleState | null;
  /** Horizontal speed actually moved last step, m/s. */
  speed: number;
  /** Fall speed at the last landing (m/s, positive); set on the landing step. */
  landingSpeed: number;
  landedThisStep: boolean;
  jumpedThisStep: boolean;
  /** Mantle started this step. */
  mantledThisStep: boolean;
  airTime: number;
  steps: number;
}

const DEG = Math.PI / 180;
/** Small downward push while grounded so the KCC keeps reporting ground contact. */
const GROUND_STICK = 0.5;
/** Steps a resting character may skip the KCC before one full re-check. */
const REST_RECHECK = 30;

/** Ledge probes only climb onto built things, never terrain. */
const LEDGE_WALL_QUERY = interactionGroups(Group.PLAYER, Group.STATIC);
const LEDGE_TOP_QUERY = interactionGroups(Group.PLAYER, Group.STATIC | Group.TERRAIN);

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3;
const smoothstep = (t: number): number => t * t * (3 - 2 * t);

export class CharacterController {
  readonly tuning: CharacterTuning;
  readonly body: RigidBody;
  readonly collider: Collider;
  readonly kcc: KinematicCharacterController;
  readonly state: CharacterState;
  /**
   * Ground speed ceiling on top of walk / run / crouch, m/s (E-08b: a paired walk caps the
   * pace at its clip's speed). Infinity = no cap. Not saved: its owner sets it every step.
   */
  speedLimit = Number.POSITIVE_INFINITY;
  /** Run speed multiplier (E-33: a strained player, thirst or heat). Not saved. */
  runScale = 1;
  /** Pace multiplier for wading (src/gameplay/player/wading.ts); every gait. Not saved. */
  wadeScale = 1;
  /** Water over the feet, m (wading.ts sets it every step); the musket reads it for wet powder. */
  waterDepth = 0;

  private jumpHeld = false;
  private coyote = 0;
  private buffer = 0;
  private cooldown = 0;
  private push = 0;
  private mantleCooldown = 0;
  private readonly center: Vec3 = { x: 0, y: 0, z: 0 };
  private hit: CharacterCollision | undefined;
  private restSteps = 0;

  constructor(
    private readonly physics: PhysicsWorld,
    spawnFeet: Vec3,
    tuning: Partial<CharacterTuning> = {},
  ) {
    const t = { ...DEFAULT_CHARACTER_TUNING, ...tuning };
    this.tuning = t;
    const r = physics.rapier;
    const world = physics.world;
    this.center.x = spawnFeet.x;
    this.center.y = spawnFeet.y + t.radius + t.standHalfHeight;
    this.center.z = spawnFeet.z;
    this.body = world.createRigidBody(
      r.RigidBodyDesc.kinematicPositionBased().setTranslation(
        this.center.x,
        this.center.y,
        this.center.z,
      ),
    );
    this.collider = physics.addCollider(
      r.ColliderDesc.capsule(t.standHalfHeight, t.radius).setCollisionGroups(
        CollisionGroups.player,
      ),
      this.body,
    );
    this.kcc = world.createCharacterController(t.skin);
    this.applyKccTuning();
    this.state = {
      feet: { ...spawnFeet },
      prevFeet: { ...spawnFeet },
      velocity: { x: 0, y: 0, z: 0 },
      grounded: false,
      crouched: false,
      standBlocked: false,
      mantle: null,
      speed: 0,
      landingSpeed: 0,
      landedThisStep: false,
      jumpedThisStep: false,
      mantledThisStep: false,
      airTime: 0,
      steps: 0,
    };
  }

  /** Re-applies KCC settings after the tuning object was edited (debug panel). */
  applyKccTuning(): void {
    const t = this.tuning;
    const k = this.kcc;
    k.setOffset(t.skin);
    k.setUp({ x: 0, y: 1, z: 0 });
    k.enableAutostep(t.stepHeight, t.stepMinWidth, false);
    k.setMaxSlopeClimbAngle(t.maxSlopeDeg * DEG);
    k.setMinSlopeSlideAngle(t.slideSlopeDeg * DEG);
    k.enableSnapToGround(t.snapDistance);
    k.setSlideEnabled(true);
    k.setApplyImpulsesToDynamicBodies(true);
    k.setCharacterMass(t.mass);
  }

  get stance(): Stance {
    if (this.state.mantle) return 'mantle';
    return this.state.crouched ? 'crouch' : 'stand';
  }

  /** Current capsule cylinder half-height. */
  get halfHeight(): number {
    return this.state.crouched ? this.tuning.crouchHalfHeight : this.tuning.standHalfHeight;
  }

  /** Capsule total height for the current stance. */
  get height(): number {
    return 2 * (this.halfHeight + this.tuning.radius);
  }

  /** One fixed step. `dt` is the physics timestep. */
  step(input: CharacterInput, dt: number): void {
    const s = this.state;
    const t = this.tuning;
    s.prevFeet.x = s.feet.x;
    s.prevFeet.y = s.feet.y;
    s.prevFeet.z = s.feet.z;
    s.landedThisStep = false;
    s.jumpedThisStep = false;
    s.mantledThisStep = false;
    s.steps++;

    const jumpPressed = input.jump && !this.jumpHeld;
    this.jumpHeld = input.jump;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.mantleCooldown = Math.max(0, this.mantleCooldown - dt);
    this.buffer = jumpPressed ? t.jumpBuffer : Math.max(0, this.buffer - dt);

    if (s.mantle) {
      this.advanceMantle(dt);
      return;
    }

    // Stance. Standing up waits for headroom.
    const wasCrouched = s.crouched;
    s.standBlocked = false;
    if (input.crouch && !s.crouched) this.setCrouched(true);
    else if (!input.crouch && s.crouched) {
      if (this.canStand()) this.setCrouched(false);
      else s.standBlocked = true;
    }

    // Horizontal intent.
    const sinH = Math.sin(input.heading);
    const cosH = Math.cos(input.heading);
    let mx = clamp(input.moveX, -1, 1);
    let my = clamp(input.moveY, -1, 1);
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
    const amount = Math.min(len, 1);
    let tx = 0;
    let tz = 0;
    if (amount > 1e-4) {
      const fwdness = my / Math.max(len, 1e-9);
      const factor =
        fwdness >= 0
          ? t.strafeFactor + (1 - t.strafeFactor) * fwdness
          : t.strafeFactor + (t.backFactor - t.strafeFactor) * -fwdness;
      const running = input.run && !s.crouched && fwdness >= t.runForwardMin;
      const maxSpeed = s.crouched
        ? t.crouchSpeed
        : running
          ? t.runSpeed * this.runScale
          : t.walkSpeed;
      const speed = Math.min(maxSpeed * factor * this.wadeScale, this.speedLimit);
      // right = (cos h, 0, sin h), forward = (sin h, 0, -cos h)
      tx = (mx * cosH + my * sinH) * speed;
      tz = (mx * sinH - my * cosH) * speed;
    }

    const v = s.velocity;
    if (s.grounded) this.coyote = t.coyoteTime;
    else this.coyote = Math.max(0, this.coyote - dt);

    // Accelerate towards the target. Stopping and reversing use the (stronger) friction.
    const targetLen = Math.hypot(tx, tz);
    let rate: number;
    if (s.grounded) rate = targetLen < 1e-3 || v.x * tx + v.z * tz < 0 ? t.decel : t.accel;
    else rate = t.accel * t.airControl;
    let dvx = tx - v.x;
    let dvz = tz - v.z;
    const dvLen = Math.hypot(dvx, dvz);
    const maxDv = rate * dt;
    if (dvLen > maxDv) {
      dvx *= maxDv / dvLen;
      dvz *= maxDv / dvLen;
    }
    v.x += dvx;
    v.z += dvz;

    // At rest on the ground with nothing to do: skip the KCC (its ground queries are most of
    // the cost). Re-checked every REST_RECHECK steps in case the ground changed.
    if (
      s.grounded &&
      targetLen === 0 &&
      v.x === 0 &&
      v.z === 0 &&
      this.buffer === 0 &&
      wasCrouched === s.crouched &&
      this.restSteps < REST_RECHECK
    ) {
      this.restSteps++;
      s.speed = 0;
      this.push = 0;
      return;
    }
    this.restSteps = 0;

    // Mantle: jump pressed near a ledge, or a short push against it (probed at 10 Hz).
    const canLeave = s.grounded || this.coyote > 0;
    if (
      canLeave &&
      !s.crouched &&
      my > 0.5 &&
      this.mantleCooldown === 0 &&
      (this.buffer > 0 || (this.push >= t.mantlePushTime && s.steps % 6 === 0))
    ) {
      const ledge = this.findLedge(input.heading);
      if (ledge) {
        this.startMantle(ledge, input.heading);
        this.advanceMantle(dt);
        return;
      }
    }

    // Jump.
    if (this.buffer > 0 && canLeave && this.cooldown === 0 && !s.crouched) {
      v.y = t.jumpSpeed;
      this.buffer = 0;
      this.coyote = 0;
      s.grounded = false;
      s.jumpedThisStep = true;
    } else if (s.grounded) {
      v.y = -GROUND_STICK;
    } else {
      v.y = Math.max(v.y - t.gravity * dt, -t.maxFallSpeed);
    }

    const desired = { x: v.x * dt, y: v.y * dt, z: v.z * dt };
    this.kcc.computeColliderMovement(
      this.collider,
      desired,
      this.physics.rapier.QueryFilterFlags.EXCLUDE_SENSORS,
      CollisionGroups.player,
    );
    const m = this.kcc.computedMovement();
    const wasGrounded = s.grounded;
    const fallSpeed = -v.y;
    s.grounded = this.kcc.computedGrounded() && v.y <= 0;

    // Bumping a ceiling ends the rise.
    if (v.y > 0 && m.y < desired.y * 0.5) v.y = 0;

    // Walls: when the move was cut short, drop the velocity going into the walls hit
    // (floors and slopes are left alone), so the character slides along a wall instead of
    // keeping speed pressed against it. Contacts low enough to step onto are skipped, so
    // autostep (which can take a step or two of contact) keeps its speed.
    const desiredH = Math.hypot(desired.x, desired.z);
    const movedH = Math.hypot(m.x, m.z);
    if (desiredH > 1e-6 && movedH < desiredH * 0.9) {
      const n = this.kcc.numComputedCollisions();
      for (let i = 0; i < n; i++) {
        const hit = this.kcc.computedCollision(i, this.hit);
        if (!hit) continue;
        this.hit = hit;
        const nrm = hit.normal1;
        if (Math.abs(nrm.y) > 0.7) continue;
        if (hit.witness1.y - s.feet.y < t.stepHeight) continue;
        const nh = Math.hypot(nrm.x, nrm.z);
        if (nh < 1e-6) continue;
        const into = (v.x * nrm.x + v.z * nrm.z) / nh;
        if (into < 0) {
          v.x -= (nrm.x / nh) * into;
          v.z -= (nrm.z / nh) * into;
        }
      }
    }
    const pushing = my > 0.5 && desiredH > 1e-5 && movedH < desiredH * 0.5;
    this.push = pushing ? this.push + dt : 0;

    if (s.grounded) {
      if (!wasGrounded) {
        s.landedThisStep = true;
        s.landingSpeed = Math.max(0, fallSpeed);
        this.cooldown = t.jumpCooldown;
        if (s.landingSpeed > t.hardLandingSpeed) {
          v.x *= t.hardLandingKeep;
          v.z *= t.hardLandingKeep;
        }
      }
      v.y = 0;
      s.airTime = 0;
    } else {
      s.airTime += dt;
    }

    s.speed = movedH / dt;
    this.moveBy(m);
  }

  /** Moves the feet to a point at once (spawns, checkpoints, the test hook). */
  teleport(feet: Vec3): void {
    const s = this.state;
    s.mantle = null;
    s.feet.x = s.prevFeet.x = feet.x;
    s.feet.y = s.prevFeet.y = feet.y;
    s.feet.z = s.prevFeet.z = feet.z;
    s.velocity.x = s.velocity.y = s.velocity.z = 0;
    s.grounded = false;
    s.speed = 0;
    this.push = 0;
    this.restSteps = 0;
    this.placeBody(true);
  }

  /**
   * Moves the feet sideways by (dx, dz) outside the walking step: a soft push from something
   * that has no collider (another man's personal space). A move into a wall or other solid is
   * cut to the part that is clear (the whole, then each axis alone, then none), so it can never
   * put the capsule inside geometry. Returns the distance moved.
   */
  nudge(dx: number, dz: number): number {
    const s = this.state;
    if (s.mantle || (dx === 0 && dz === 0)) return 0;
    const f = s.feet;
    const hh = this.halfHeight;
    let mx = dx;
    let mz = dz;
    if (!this.capsuleClear(f.x + mx, f.y, f.z + mz, hh)) {
      if (dx !== 0 && this.capsuleClear(f.x + dx, f.y, f.z, hh)) mz = 0;
      else if (dz !== 0 && this.capsuleClear(f.x, f.y, f.z + dz, hh)) mx = 0;
      else return 0;
    }
    f.x += mx;
    f.z += mz;
    this.restSteps = 0;
    this.placeBody(false);
    return Math.hypot(mx, mz);
  }

  /** True when the standing capsule fits where the character is. */
  canStand(): boolean {
    const t = this.tuning;
    const f = this.state.feet;
    return this.capsuleClear(f.x, f.y, f.z, t.standHalfHeight);
  }

  /**
   * Looks for a ledge ahead to mantle onto: (1) cast a thin box forward just above the
   * mantle minimum to find a wall, (2) ray down past the wall face for the top,
   * (3) check the standing capsule fits both while rising and on the top.
   */
  findLedge(heading: number): Ledge | null {
    const t = this.tuning;
    const r = this.physics.rapier;
    const world = this.physics.world;
    const f = this.state.feet;
    const fx = Math.sin(heading);
    const fz = -Math.cos(heading);
    const half = 0.05;

    // 1. Wall.
    const probeY = f.y + t.mantleMin + half;
    const rot = yawQuat(-heading);
    const box = new r.Cuboid(t.radius * 0.8, half, half);
    const wall = world.castShape(
      { x: f.x, y: probeY, z: f.z },
      rot,
      { x: fx, y: 0, z: fz },
      box,
      0,
      t.radius + t.mantleReach,
      true,
      r.QueryFilterFlags.EXCLUDE_SENSORS,
      LEDGE_WALL_QUERY,
      this.collider,
    );
    if (!wall || wall.time_of_impact <= 0) return null;
    const faceDist = wall.time_of_impact + half;

    // 2. Top, a capsule radius (plus a margin) past the face.
    const inset = faceDist + t.radius + 0.08;
    const tx = f.x + fx * inset;
    const tz = f.z + fz * inset;
    const rayTop = f.y + t.mantleMax + 0.4;
    const reach = rayTop - (f.y + t.mantleMin - 0.05);
    const hit = world.castRayAndGetNormal(
      new r.Ray({ x: tx, y: rayTop, z: tz }, { x: 0, y: -1, z: 0 }),
      reach,
      true,
      r.QueryFilterFlags.EXCLUDE_SENSORS,
      LEDGE_TOP_QUERY,
      this.collider,
    );
    if (!hit || hit.timeOfImpact <= 1e-4) return null;
    if (hit.normal.y < Math.cos(t.maxSlopeDeg * DEG)) return null;
    const topY = rayTop - hit.timeOfImpact;
    const height = topY - f.y;
    if (height < t.mantleMin || height > t.mantleMax) return null;

    // 3. Headroom while rising in place and standing on top.
    const feetTop = topY + t.skin;
    if (!this.capsuleClear(f.x, feetTop, f.z, t.standHalfHeight)) return null;
    if (!this.capsuleClear(tx, feetTop, tz, t.standHalfHeight)) return null;
    return {
      top: { x: tx, y: feetTop, z: tz },
      height,
      wallDistance: Math.max(0, faceDist - t.radius),
    };
  }

  // --- internals -----------------------------------------------------------------

  private startMantle(ledge: Ledge, heading: number): void {
    const t = this.tuning;
    const s = this.state;
    const k = clamp((ledge.height - t.mantleMin) / (t.mantleMax - t.mantleMin), 0, 1);
    s.mantle = {
      from: { ...s.feet },
      to: { ...ledge.top },
      height: ledge.height,
      elapsed: 0,
      duration: t.mantleTimeMin + (t.mantleTimeMax - t.mantleTimeMin) * k,
    };
    s.mantledThisStep = true;
    s.grounded = false;
    s.velocity.x = Math.sin(heading) * 0.8;
    s.velocity.z = -Math.cos(heading) * 0.8;
    s.velocity.y = 0;
    this.buffer = 0;
    this.push = 0;
  }

  /** Rise first (ease-out), then move over the edge (smoothstep). KCC is off. */
  private advanceMantle(dt: number): void {
    const s = this.state;
    const m = s.mantle!;
    m.elapsed = Math.min(m.duration, m.elapsed + dt);
    const u = m.elapsed / m.duration;
    const rise = easeOutCubic(clamp(u / 0.6, 0, 1));
    const over = smoothstep(clamp((u - 0.3) / 0.7, 0, 1));
    const nx = m.from.x + (m.to.x - m.from.x) * over;
    const ny = m.from.y + (m.to.y - m.from.y) * rise;
    const nz = m.from.z + (m.to.z - m.from.z) * over;
    s.speed = Math.hypot(nx - s.feet.x, nz - s.feet.z) / dt;
    s.feet.x = nx;
    s.feet.y = ny;
    s.feet.z = nz;
    this.placeBody(false);
    if (u >= 1) {
      s.mantle = null;
      s.grounded = true;
      s.airTime = 0;
      this.coyote = this.tuning.coyoteTime;
      this.cooldown = this.tuning.jumpCooldown;
      this.mantleCooldown = 0.25;
    }
  }

  private setCrouched(crouched: boolean): void {
    if (crouched === this.state.crouched) return;
    this.state.crouched = crouched;
    this.collider.setHalfHeight(this.halfHeight);
    this.placeBody(true);
  }

  private moveBy(m: Vector): void {
    const f = this.state.feet;
    f.x += m.x;
    f.y += m.y;
    f.z += m.z;
    this.placeBody(false);
  }

  /** Syncs the kinematic body to the feet. `now` also moves the collider for queries this step. */
  private placeBody(now: boolean): void {
    const f = this.state.feet;
    const c = this.center;
    c.x = f.x;
    c.y = f.y + this.tuning.radius + this.halfHeight;
    c.z = f.z;
    if (now) {
      this.body.setTranslation(c, true);
      this.physics.world.propagateModifiedBodyPositionsToColliders();
    }
    this.body.setNextKinematicTranslation(c);
  }

  /**
   * True when a capsule of the given half-height, feet at (x, y, z), overlaps nothing
   * solid. The test capsule is 2 cm thinner and raised 2 cm, so touching the floor or a
   * wall the character already rests against doesn't count.
   */
  private capsuleClear(x: number, y: number, z: number, halfHeight: number): boolean {
    const t = this.tuning;
    const r = this.physics.rapier;
    const radius = t.radius - 0.02;
    const shape = new r.Capsule(halfHeight, radius);
    const hit = this.physics.world.intersectionWithShape(
      { x, y: y + 0.04 + radius + halfHeight, z },
      { x: 0, y: 0, z: 0, w: 1 },
      shape,
      r.QueryFilterFlags.EXCLUDE_SENSORS,
      CollisionGroups.player,
      this.collider,
    );
    return hit === null;
  }
}

/** Quaternion for a rotation of `angle` radians about +y. */
function yawQuat(angle: number): { x: number; y: number; z: number; w: number } {
  return { x: 0, y: Math.sin(angle / 2), z: 0, w: Math.cos(angle / 2) };
}
