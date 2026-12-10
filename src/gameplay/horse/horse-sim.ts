/**
 * Horse simulation (E-10), pure and fixed-step: a kinematic horse driven by an authored
 * gait model (ADR 0005 §6), not a dynamic body. No three.js and no engine: the horse system
 * feeds it intent and a ground query and reads its state; tests drive it directly.
 *
 * - Gaits: back, halt, walk, trot, canter, gallop. Pace up / down step the standing order;
 *   spur (held) asks for the gallop from any gait; rein (held) pulls up hard.
 * - Acceleration by the gait being reached, braking and pulling up as rates; the turn rate
 *   is capped by the gait and by a sideways-acceleration limit, so the turn radius grows
 *   with speed. The yaw rate follows the reins with a short lag (weight).
 * - Stamina: the gallop drains it, the canter a little; walk, halt and trot refill it. Out
 *   of stamina the horse is blown and will not gallop until it has recovered a share.
 * - Terrain: the horse follows `ground.height`; the grade along the line of travel caps
 *   the climb, refuses faces steeper than `slope.refuse`, and makes descents risky.
 * - Stumbles and falls: bad ground (`ground.badness`, 0 firm .. 1 deep mud or clay) and
 *   steep descents at speed raise a per-second stumble risk, rolled on a seeded generator
 *   kept in the state, so a run is deterministic and checkpoints restore exactly. Some
 *   stumbles become falls; a second stumble soon after, faster than a trot, is a fall; a
 *   drop, a descent past `slope.descentFall` at speed, or a wall at speed is a fall. A face
 *   steeper than `slope.refuse` is refused (a sheer bank counts: the hoof probes see it). After a
 *   fall the horse is down for `downSeconds`, then the rider is back up.
 * - Hits (E-10b): `hit(zone, damage)` rolls a ball's wound on the same seeded generator
 *   (horse-hit-tuning.ts); wounds slow the horse and add up, and at 1 (or on a fatal roll)
 *   the horse dies: `dead`, it slides to a stop, lies still and never rises. A death is not
 *   a fall (`falls` is unchanged), so a shot-down horse counts once.
 *
 * Heading convention (ADR 0003): radians, 0 = north (-z), clockwise; forward is
 * (sin yaw, -cos yaw), right is (cos yaw, sin yaw).
 */
import { HORSE_HIT, type HorseHitTuning, type HorseZone } from './horse-hit-tuning';
import { HORSE_GAITS, type HorseGait, type HorseProfile, type MovingGait } from './horse-profiles';

/** What the rider (or a script) asks of the horse this step. */
export interface HorseIntent {
  /** -1 (left) .. 1 (right). */
  steer: number;
  /** Edges: step the standing gait up or down. */
  paceUp: boolean;
  paceDown: boolean;
  /** Held: gallop. */
  spur: boolean;
  /** Held: pull up hard. */
  rein: boolean;
}

export const NO_HORSE_INTENT: Readonly<HorseIntent> = {
  steer: 0,
  paceUp: false,
  paceDown: false,
  spur: false,
  rein: false,
};

/** The ground under and around the horse. Only `height` is required. */
export interface HorseGround {
  /** Ground height at (x, z), m; `yHint` is the horse's current height (for ray starts). */
  height(x: number, z: number, yHint: number): number;
  /** 0 firm .. 1 deep mud or clay. */
  badness?(x: number, z: number): number;
  /**
   * Distance from (x, groundY, z) along the unit direction (dx, dz) to the first obstacle
   * the horse cannot step over, within `maxDist`; null when clear.
   */
  obstacle?(
    x: number,
    groundY: number,
    z: number,
    dx: number,
    dz: number,
    maxDist: number,
  ): number | null;
}

export type FallCause = 'stumble' | 'descent' | 'drop' | 'collision';

/** Serializable horse state (checkpoints). */
export interface HorseSimState {
  x: number;
  /** Body height (ground, smoothed), m. */
  y: number;
  z: number;
  /** Raw ground height under the horse last step, m. */
  groundY: number;
  yaw: number;
  /** Forward speed, m/s (negative reining back). */
  speed: number;
  /** Turn rate, rad/s (clockwise +). */
  yawRate: number;
  /** Standing order. */
  gait: HorseGait;
  /** Gait asked for this step (spur, blown and rein applied). */
  effective: HorseGait;
  /** 0..1 of a full gallop's worth. */
  stamina: number;
  blown: boolean;
  /** Stride cycles (fractional part = phase in the stride). */
  phase: number;
  /** Body pitch (nose up +) and roll (right side down +), radians, smoothed. */
  pitch: number;
  roll: number;
  /** Grade along the line of travel, degrees (uphill +), last step. */
  grade: number;
  /** Ground badness under the horse last step. */
  badness: number;
  /** Refusing a face steeper than the limit. */
  refusing: boolean;
  /** Stumble lurch, 1 at a stumble or fall, decaying. */
  lurch: number;
  /** Seconds left down after a fall (0 when up). */
  downLeft: number;
  /** Seconds left without new stumbles. */
  grace: number;
  /** Sim time of the last stumble (-1e9 = none). */
  lastStumble: number;
  stumbles: number;
  falls: number;
  lastFall: FallCause | null;
  /** Sim seconds since placing. */
  time: number;
  /** Seeded generator state (uint32). */
  rng: number;
  /** E-10b: wound taken from balls, 0 .. 1 (1 = dead). Absent in saves made before E-10b. */
  wounds?: number;
  /** E-10b: balls that struck the horse. */
  hits?: number;
  /** E-10b: zone of the last ball. */
  lastHit?: HorseZone | null;
  /** E-10b: shot down; lies still for the rest of the mission. */
  dead?: boolean;
  /** E-10b: seconds since the horse died. */
  deadFor?: number;
}

/** World pose for the view and the seat. */
export interface HorsePose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
}

/** Rider motion on the saddle from the gait (before comfort scaling), plus fall and lurch offsets. */
export interface RiderMotion {
  /** Seat heave, m. */
  heave: number;
  /** Extra pitch (nose up +) and roll (right down +), radians. */
  pitch: number;
  roll: number;
  /** Fall and lurch offsets (not scaled by comfort): drop (m) and angles (radians). */
  drop: number;
  throwPitch: number;
  throwRoll: number;
}

/** Edges of one step. */
export interface HorseStepEvents {
  gaitChanged: boolean;
  /** A hoof beat this step (audio). */
  beat: boolean;
  stumbled: boolean;
  /** Set on the step of a fall. */
  fell: FallCause | null;
  /** The horse got up after a fall. */
  rose: boolean;
  blown: boolean;
  recovered: boolean;
  /** Started refusing a slope. */
  refused: boolean;
  /** Ran into an obstacle. */
  collided: boolean;
}

/** What one ball did to the horse (`HorseSim.hit`). */
export interface HorseHitResult {
  zone: HorseZone;
  /** The ball's own wound (after range and spread). */
  wound: number;
  /** Total wound after it. */
  wounds: number;
  /** The fatal roll came up. */
  fatal: boolean;
  /** The horse died of this ball. */
  killed: boolean;
  /** A leg hit at speed stumbled it. */
  stumbled: boolean;
}

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
const G = 9.81;
/** Body height follows the ground with this time constant, s. */
const Y_TAU = 0.05;
/** Body pitch and roll follow their targets with this time constant, s. */
const TILT_TAU = 0.15;
/** Lurch decay time constant, s. */
const LURCH_TAU = 0.35;
/** Turn lean: share of the full banking angle atan(v w / g). */
const LEAN_SHARE = 0.5;
/** Clearance kept from an obstacle, m. */
const OBSTACLE_GAP = 0.15;

export function newHorseState(
  _profile: HorseProfile,
  x = 0,
  z = 0,
  yaw = 0,
  groundY = 0,
  seed = 1,
): HorseSimState {
  return {
    x,
    y: groundY,
    z,
    groundY,
    yaw,
    speed: 0,
    yawRate: 0,
    gait: 'halt',
    effective: 'halt',
    stamina: 1,
    blown: false,
    phase: 0,
    pitch: 0,
    roll: 0,
    grade: 0,
    badness: 0,
    refusing: false,
    lurch: 0,
    downLeft: 0,
    grace: 0,
    lastStumble: -1e9,
    stumbles: 0,
    falls: 0,
    lastFall: null,
    time: 0,
    rng: seed >>> 0 || 1,
    wounds: 0,
    hits: 0,
    lastHit: null,
    dead: false,
    deadFor: 0,
  };
}

/** Target speed of a gait, m/s. */
export function gaitSpeed(profile: HorseProfile, gait: HorseGait): number {
  if (gait === 'halt') return 0;
  return gait === 'back' ? -profile.speed.back : profile.speed[gait];
}

/** The gait a speed looks like (animation, bob, audio, stamina). */
export function gaitAtSpeed(profile: HorseProfile, speed: number): HorseGait {
  const s = profile.speed;
  if (speed < -0.15) return 'back';
  if (speed < 0.15) return 'halt';
  if (speed < (s.walk + s.trot) / 2) return 'walk';
  if (speed < (s.trot + s.canter) / 2) return 'trot';
  if (speed < (s.canter + s.gallop) / 2) return 'canter';
  return 'gallop';
}

/** Hoof beats per stride by gait (walk 4, trot 2, canter 3, gallop 4). */
const BEATS: Record<HorseGait, number> = {
  back: 2,
  halt: 0,
  walk: 4,
  trot: 2,
  canter: 3,
  gallop: 4,
};

/**
 * Gait tables keyed at the profile's speeds [0, walk, trot, canter, gallop]: stride rate
 * (strides/s), seat heave at twice the stride rate (the trot's bounce) and at the stride
 * rate (the canter's rock), pitch and roll at the stride rate. Engine G, tuned by feel.
 */
const STRIDE_HZ = [0, 0.95, 1.35, 1.6, 2.1];
const HEAVE2 = [0, 0.012, 0.045, 0.012, 0.01];
const HEAVE1 = [0, 0, 0.004, 0.06, 0.04];
const PITCH1_DEG = [0, 0.8, 0.5, 3.0, 2.0];
const ROLL1_DEG = [0, 0.6, 0.3, 0.4, 0.3];

function table(profile: HorseProfile, values: readonly number[], speed: number): number {
  const v = Math.abs(speed);
  const s = profile.speed;
  const keys = [0, s.walk, s.trot, s.canter, s.gallop];
  if (v >= keys[4]!) return values[4]!;
  for (let i = 1; i < keys.length; i++) {
    if (v <= keys[i]!) {
      const k0 = keys[i - 1]!;
      const t = (v - k0) / Math.max(1e-6, keys[i]! - k0);
      return values[i - 1]! + (values[i]! - values[i - 1]!) * t;
    }
  }
  return values[4]!;
}

/** Stride rate at a speed, strides per second. */
export function strideRate(profile: HorseProfile, speed: number): number {
  const v = Math.abs(speed);
  const top = profile.speed.gallop;
  if (v > top) return STRIDE_HZ[4]! * (v / top) ** 0.3;
  return table(profile, STRIDE_HZ, v);
}

export class HorseSim {
  state: HorseSimState;
  readonly events: HorseStepEvents = {
    gaitChanged: false,
    beat: false,
    stumbled: false,
    fell: null,
    rose: false,
    blown: false,
    recovered: false,
    refused: false,
    collided: false,
  };

  /**
   * Fore and aft hoof heights from the last settle, keyed by the pose they were taken at;
   * the next step's grade reuses them (two fewer ground queries a step). Not state: a
   * restored sim queries again and gets the same heights.
   */
  private readonly hooves = { x: NaN, z: NaN, yaw: NaN, y: NaN, front: 0, back: 0 };

  /** E-10b: hit numbers (the Horse panel edits them live). */
  hitTuning: HorseHitTuning = HORSE_HIT;

  constructor(
    public profile: HorseProfile,
    state?: HorseSimState,
  ) {
    this.state = state ?? newHorseState(profile);
  }

  /** Shot down (E-10b). */
  get dead(): boolean {
    return this.state.dead === true;
  }

  /**
   * E-10b: a ball struck `zone`; `damage` is the row 29 range multiplier (1 at point
   * blank). Rolls the fatal chance and the wound on the state's generator, so a replay
   * and a restored checkpoint agree. A dead horse takes no more hits (null).
   */
  hit(zone: HorseZone, damage: number): HorseHitResult | null {
    const st = this.state;
    if (st.dead) return null;
    const t = this.hitTuning;
    const z = t.zones[zone];
    const dmg = Math.max(0, Math.min(1, damage));
    const fatal = this.random() < z.fatal * Math.max(t.fatalFloor, dmg);
    const wound = z.wound * dmg * (t.spreadMin + (t.spreadMax - t.spreadMin) * this.random());
    st.wounds = Math.min(1, (st.wounds ?? 0) + wound);
    st.hits = (st.hits ?? 0) + 1;
    st.lastHit = zone;
    st.lurch = 1;
    let stumbled = false;
    const killed = fatal || st.wounds >= 1;
    if (killed) this.kill();
    else if (zone === 'legs' && Math.abs(st.speed) > t.legStumbleSpeed && st.downLeft === 0) {
      this.stumble(Math.abs(st.speed));
      stumbled = true;
    }
    return { zone, wound, wounds: st.wounds, fatal, killed, stumbled };
  }

  /** E-10b: the horse dies now (a fall in progress ends; it never rises). */
  kill(): boolean {
    const st = this.state;
    if (st.dead) return false;
    st.dead = true;
    st.deadFor = 0;
    st.wounds = 1;
    st.downLeft = 0;
    st.gait = 'halt';
    st.effective = 'halt';
    st.yawRate = 0;
    st.lurch = 1;
    st.refusing = false;
    return true;
  }

  /** Sets the standing gait directly (script, debug). */
  setGait(gait: HorseGait): void {
    this.state.gait = gait;
  }

  /** Down after a fall, or dead. */
  get down(): boolean {
    return this.state.downLeft > 0 || this.state.dead === true;
  }

  step(intent: HorseIntent, dt: number, ground: HorseGround): HorseStepEvents {
    const st = this.state;
    const p = this.profile;
    const ev = this.events;
    ev.gaitChanged = ev.beat = ev.stumbled = ev.rose = false;
    ev.blown = ev.recovered = ev.refused = ev.collided = false;
    ev.fell = null;
    if (!(dt > 0)) return ev;
    st.time += dt;
    st.grace = Math.max(0, st.grace - dt);
    st.lurch *= Math.exp(-dt / LURCH_TAU);
    const fx = Math.sin(st.yaw);
    const fz = -Math.cos(st.yaw);

    // Dead (E-10b): no control; slide to a stop and lie there.
    if (st.dead) {
      st.deadFor = (st.deadFor ?? 0) + dt;
      st.speed = approach(st.speed, 0, this.hitTuning.deathBrake * dt);
      st.yawRate = 0;
      if (this.move(st.speed * dt, fx, fz, ground, true)) st.speed = 0;
      this.settle(dt, ground, fx, fz);
      return ev;
    }

    // Down after a fall: no control; slide to a stop, then get up.
    if (st.downLeft > 0) {
      st.downLeft -= dt;
      st.speed = approach(st.speed, 0, p.pullUp * 1.5 * dt);
      st.yawRate = 0;
      if (st.downLeft <= 0) {
        st.downLeft = 0;
        st.grace = p.graceSeconds;
        st.speed = 0;
        ev.rose = true;
      }
      this.move(st.speed * dt, fx, fz, ground, false);
      this.settle(dt, ground, fx, fz);
      this.recoverStamina(dt);
      return ev;
    }

    // Orders.
    if (intent.paceUp !== intent.paceDown) {
      const i = HORSE_GAITS.indexOf(st.gait) + (intent.paceUp ? 1 : -1);
      st.gait = HORSE_GAITS[clamp(i, 0, HORSE_GAITS.length - 1)]!;
    }
    let eff: HorseGait = intent.spur ? 'gallop' : st.gait;
    if (eff === 'gallop' && st.blown) eff = 'canter';
    if (intent.rein) eff = 'halt';
    if (eff !== st.effective) {
      st.effective = eff;
      ev.gaitChanged = true;
    }

    // Grade along the line of travel (uphill +), from the fore and aft hooves.
    const target0 = gaitSpeed(p, eff);
    const dir = st.speed > 0.05 ? 1 : st.speed < -0.05 ? -1 : target0 < 0 ? -1 : 1;
    const L = p.halfLength;
    const hv = this.hooves;
    const cached = hv.x === st.x && hv.z === st.z && hv.yaw === st.yaw && hv.y === st.y;
    const hFront = cached ? hv.front : ground.height(st.x + fx * L, st.z + fz * L, st.y);
    const hBack = cached ? hv.back : ground.height(st.x - fx * L, st.z - fz * L, st.y);
    const grade = (Math.atan2(hFront - hBack, 2 * L) / DEG) * dir;
    st.grade = grade;
    const refusing = Math.abs(grade) > p.slope.refuse;
    if (refusing && !st.refusing) {
      ev.refused = true;
      // Pulled up short from faster than a canter: the horse stumbles (a steep drop at
      // speed is still a fall, below).
      if (Math.abs(st.speed) > p.speed.canter && grade > 0) this.stumble(Math.abs(st.speed));
    }
    st.refusing = refusing;
    const badness = clamp(ground.badness?.(st.x, st.z) ?? 0, 0, 1);
    st.badness = badness;

    // Target speed under the caps: climb, bad ground, refusal.
    let target = target0;
    if (target > 0) {
      // Bad ground and wounds (E-10b) slow the top speed.
      let cap =
        p.speed.gallop *
        (1 - p.groundSlow * badness) *
        (1 - this.hitTuning.woundSlow * (st.wounds ?? 0));
      if (grade > p.slope.climbEase) {
        const t = clamp(
          (grade - p.slope.climbEase) / Math.max(1e-3, p.slope.climbWalk - p.slope.climbEase),
          0,
          1,
        );
        cap = Math.min(cap, p.speed.gallop + (p.speed.walk - p.speed.gallop) * t);
      }
      target = Math.min(target, Math.max(p.speed.walk, cap));
    }
    if (refusing) target = 0;
    const speeding = Math.abs(target) > Math.abs(st.speed) && target * st.speed >= 0;
    let rate: number;
    if (speeding) rate = p.accel[(eff === 'halt' ? 'walk' : eff) as MovingGait];
    else if (refusing) rate = p.pullUp * 1.5;
    else if (intent.rein) rate = p.pullUp;
    else rate = p.brake;
    st.speed = approach(st.speed, target, rate * dt);

    // Turning: capped by gait and by sideways acceleration; the yaw rate lags the reins.
    const look = gaitAtSpeed(p, st.speed);
    let maxTurn = p.turnDeg[look] * DEG;
    const v = Math.abs(st.speed);
    if (v > 0.5) maxTurn = Math.min(maxTurn, p.lateralAccel / v);
    const want = clamp(intent.steer, -1, 1) * maxTurn;
    st.yawRate += (want - st.yawRate) * (1 - Math.exp(-dt / Math.max(1e-3, p.turnTau)));
    st.yaw = wrap(st.yaw + st.yawRate * dt);

    // Move (refusal blocks the steep direction), then follow the ground.
    let dist = st.speed * dt;
    if (refusing && Math.sign(dist) === dir) dist = 0;
    const nx = Math.sin(st.yaw);
    const nz = -Math.cos(st.yaw);
    const speedBefore = Math.abs(st.speed);
    if (this.move(dist, nx, nz, ground, true)) {
      ev.collided = true;
      st.speed = 0;
      if (speedBefore >= p.collideFallSpeed) this.fall('collision');
      else if (speedBefore > p.speed.walk + 0.5) this.stumble(speedBefore);
    }
    const prevGround = st.groundY;
    this.settle(dt, ground, nx, nz);
    if (st.downLeft === 0) {
      const fast = Math.abs(st.speed) > p.speed.walk + 0.3;
      if (fast && prevGround - st.groundY > p.dropFall) this.fall('drop');
      else if (-grade > p.slope.descentFall && Math.abs(st.speed) >= p.steepFallSpeed)
        this.fall('descent');
    }

    // Stumble risk: bad ground and steep descents, growing with the square of speed.
    if (st.downLeft === 0 && st.grace === 0) {
      const s = clamp((Math.abs(st.speed) - p.speed.walk) / (p.speed.gallop - p.speed.walk), 0, 1);
      const descent = -grade;
      // A refused face is not being ridden down, so it adds no risk.
      const dK =
        descent > p.slope.descentRisk && !st.refusing ? (descent - p.slope.descentRisk) / 10 : 0;
      const risk = (badness * p.groundRisk + dK * p.descentRisk) * s * s;
      if (risk > 0 && this.random() < 1 - Math.exp(-risk * dt)) {
        const chain =
          st.time - st.lastStumble < p.stumbleChainSeconds && Math.abs(st.speed) > p.speed.trot;
        const share = p.fallShare * s * s * Math.min(1.5, badness + dK);
        if (chain || this.random() < share) this.fall('stumble');
        else this.stumble(Math.abs(st.speed));
      }
    }

    // Stamina.
    const moving = gaitAtSpeed(p, st.speed);
    if (moving === 'gallop') st.stamina -= dt / p.gallopSeconds;
    else if (moving === 'canter') st.stamina -= (dt * p.canterDrain) / p.gallopSeconds;
    else this.recoverStamina(dt);
    if (st.stamina <= 0) {
      st.stamina = 0;
      if (!st.blown) {
        st.blown = true;
        ev.blown = true;
      }
    }

    // Stride phase and hoof beats.
    const beats = BEATS[moving];
    const before = Math.floor(st.phase * Math.max(1, beats));
    st.phase += strideRate(p, st.speed) * dt;
    if (st.phase > 1e6) st.phase %= 1;
    if (beats > 0 && Math.floor(st.phase * beats) !== before) ev.beat = true;
    return ev;
  }

  /** World pose now. */
  pose(out: HorsePose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 }): HorsePose {
    const st = this.state;
    out.x = st.x;
    out.y = st.y;
    out.z = st.z;
    out.yaw = st.yaw;
    out.pitch = st.pitch;
    out.roll = st.roll;
    return out;
  }

  /** Rider motion from the gait now, plus the fall and lurch offsets. */
  rider(
    out: RiderMotion = { heave: 0, pitch: 0, roll: 0, drop: 0, throwPitch: 0, throwRoll: 0 },
  ): RiderMotion {
    const st = this.state;
    const p = this.profile;
    const a = TAU * st.phase;
    out.heave =
      table(p, HEAVE2, st.speed) * Math.sin(2 * a) + table(p, HEAVE1, st.speed) * Math.sin(a);
    out.pitch = table(p, PITCH1_DEG, st.speed) * DEG * Math.sin(a + Math.PI / 2);
    out.roll = table(p, ROLL1_DEG, st.speed) * DEG * Math.sin(a);
    // Thrown: down fast in the first 0.4 s, held, back up over the last 0.8 s. Dead
    // (E-10b): down over the collapse and held.
    let k = 0;
    if (st.dead)
      k = Math.min(1, (st.deadFor ?? 0) / Math.max(0.05, this.hitTuning.collapseSeconds));
    else if (st.downLeft > 0) {
      const gone = p.downSeconds - st.downLeft;
      k = Math.min(1, gone / 0.4, st.downLeft / 0.8);
    }
    out.drop = -(p.saddleHeight - 0.35) * k - 0.08 * st.lurch;
    out.throwPitch = -8 * DEG * st.lurch - 20 * DEG * k;
    out.throwRoll = 55 * DEG * k;
    return out;
  }

  /** Seeded uniform [0, 1) (mulberry32 on the state's uint32). */
  random(): number {
    const st = this.state;
    st.rng = (st.rng + 0x6d2b79f5) >>> 0;
    let t = st.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // --- internals -----------------------------------------------------------------

  /** Moves `dist` along (dx, dz); returns true when an obstacle stopped the move. */
  private move(dist: number, dx: number, dz: number, ground: HorseGround, probe: boolean): boolean {
    if (dist === 0) return false;
    const st = this.state;
    const sgn = dist > 0 ? 1 : -1;
    const ux = dx * sgn;
    const uz = dz * sgn;
    let d = Math.abs(dist);
    let hit = false;
    if (probe && ground.obstacle) {
      const L = this.profile.halfLength;
      const o = ground.obstacle(st.x + ux * L, st.groundY, st.z + uz * L, ux, uz, d + OBSTACLE_GAP);
      if (o !== null) {
        d = Math.max(0, Math.min(d, o - OBSTACLE_GAP));
        hit = true;
      }
    }
    st.x += ux * d;
    st.z += uz * d;
    return hit;
  }

  /** Body height, pitch and roll from the ground at the new position. */
  private settle(dt: number, ground: HorseGround, fx: number, fz: number): void {
    const st = this.state;
    const p = this.profile;
    const gy = ground.height(st.x, st.z, st.y);
    st.groundY = gy;
    st.y += (gy - st.y) * (1 - Math.exp(-dt / Y_TAU));
    const L = p.halfLength;
    const hf = ground.height(st.x + fx * L, st.z + fz * L, st.y);
    const hb = ground.height(st.x - fx * L, st.z - fz * L, st.y);
    const hv = this.hooves;
    hv.x = st.x;
    hv.z = st.z;
    hv.yaw = st.yaw;
    hv.y = st.y;
    hv.front = hf;
    hv.back = hb;
    const pitchT = Math.atan2(hf - hb, 2 * L);
    const lean = Math.atan((st.speed * st.yawRate) / G) * LEAN_SHARE;
    const k = 1 - Math.exp(-dt / TILT_TAU);
    st.pitch += (pitchT - st.pitch) * k;
    st.roll += (lean - st.roll) * k;
  }

  private recoverStamina(dt: number): void {
    const st = this.state;
    const p = this.profile;
    const moving = gaitAtSpeed(p, st.speed);
    const r = moving === 'trot' ? 0.5 : moving === 'canter' || moving === 'gallop' ? 0 : 1;
    st.stamina = Math.min(1, st.stamina + (dt * r) / p.recoverSeconds);
    if (st.blown && st.stamina >= p.blownResume) {
      st.blown = false;
      this.events.recovered = true;
    }
  }

  private stumble(speed: number): void {
    const st = this.state;
    const p = this.profile;
    st.stumbles++;
    st.lastStumble = st.time;
    st.speed *= 0.55;
    st.lurch = 1;
    st.grace = p.graceSeconds;
    // The rider checks the horse: the standing order drops one gait above a trot.
    if (speed > p.speed.trot && (st.gait === 'canter' || st.gait === 'gallop')) {
      st.gait = HORSE_GAITS[HORSE_GAITS.indexOf(st.gait) - 1]!;
    }
    this.events.stumbled = true;
  }

  private fall(cause: FallCause): void {
    const st = this.state;
    if (st.downLeft > 0) return;
    st.falls++;
    st.lastFall = cause;
    st.downLeft = this.profile.downSeconds;
    st.gait = 'halt';
    st.effective = 'halt';
    st.speed *= 0.3;
    st.yawRate = 0;
    st.lurch = 1;
    this.events.fell = cause;
  }
}

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

function approach(v: number, target: number, maxStep: number): number {
  const d = target - v;
  return Math.abs(d) <= maxStep ? target : v + Math.sign(d) * maxStep;
}

function wrap(a: number): number {
  return ((a % TAU) + TAU) % TAU;
}

/** Shortest signed angle from b to a, radians. */
export function horseAngleDiff(a: number, b: number): number {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  else if (d < -Math.PI) d += TAU;
  return d;
}
