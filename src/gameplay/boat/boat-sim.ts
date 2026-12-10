/**
 * Boat simulation (E-14), pure and fixed-step: a boat that runs along a corridor spline at
 * arc length `s` with a lateral offset, under rowing orders (gears), the hard-pace
 * endurance timer, hold-low, steering, the stroke cycle and a simple bob, pitch and roll
 * from waves. No three.js and no engine: the boat system feeds it intent and reads its
 * state; tests drive it directly.
 *
 * Gears (rowing orders): back, rest, slow, steady, hard. Pace up / down step through
 * them; holding the hard key pulls hard from any gear. Hard lasts `hardSeconds`, then the
 * rowers are held at steady for `recoverSeconds`; unused endurance refills at
 * hardSeconds / recoverSeconds per second. Hold-low ships the oars: the boat drifts at
 * `holdLowDrift`, cannot steer, and is quiet and harder to see.
 */
import type { Weather } from '../../missions/schema';
import {
  GEARS,
  SIGHT_RADIUS,
  WAVE_AMPLITUDE,
  audibleWeatherFactor,
  type BoatGear,
  type BoatNoise,
  type BoatProfile,
} from './boat-profiles';
import { CorridorSpline, newSample, type SplineSample } from './spline';

/** What the player (or a script) asks of the boat this step. */
export interface BoatIntent {
  /** -1 (port) .. 1 (starboard). */
  steer: number;
  /** Edges: step the rowing order up or down one gear. */
  paceUp: boolean;
  paceDown: boolean;
  /** Held: pull hard. */
  hard: boolean;
  /** Held: hold low, oars shipped. */
  low: boolean;
}

export const NO_INTENT: Readonly<BoatIntent> = {
  steer: 0,
  paceUp: false,
  paceDown: false,
  hard: false,
  low: false,
};

/** Serializable boat state (checkpoints). */
export interface BoatSimState {
  /** Arc length along the corridor, m. */
  s: number;
  /** Lateral offset, + right of travel, m. */
  offset: number;
  /** Along-track speed without the stroke surge, m/s (negative backing water). */
  speed: number;
  /** Sideways speed, m/s. */
  lateral: number;
  /** Standing rowing order. */
  gear: BoatGear;
  /** Gear actually rowed this step (hard held, endurance applied). */
  effective: BoatGear;
  holdLow: boolean;
  /** Hard pace left, s. */
  hardLeft: number;
  /** Recovery left (held at steady), s; 0 when not recovering. */
  recoverLeft: number;
  /** Stroke cycles rowed (fractional part = phase in the stroke). */
  stroke: number;
  /** Boat heading (path heading plus crab), radians. */
  yaw: number;
  /** Sim seconds since boarding (wave clock). */
  time: number;
  /** Bob: heave (m), pitch (bow up +) and roll (starboard down +), radians, with rates. */
  heave: number;
  heaveV: number;
  pitch: number;
  pitchV: number;
  roll: number;
  rollV: number;
  arrived: boolean;
  /** Hard pulls started (for stats). */
  hardStarts: number;
}

/** World pose of the boat for the view and the seat. */
export interface BoatPose {
  x: number;
  /** Waterline height plus heave. */
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
}

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
/** Sideways acceleration, m/s². */
const LATERAL_ACCEL = 1.5;
/** Yaw follows the crab angle with this time constant, s. */
const YAW_TAU = 0.6;
/** Bob spring stiffness (1/s²) and damping ratio. */
const BOB_K = 18;
const BOB_ZETA = 0.55;
/** Within this distance of the corridor's end the boat has arrived, m. */
export const ARRIVE_MARGIN = 1.5;

/** Three wave trains: direction (radians, map heading), wavelength (m), share of amplitude. */
const WAVES: ReadonlyArray<readonly [number, number, number]> = [
  [0.7, 14, 0.55],
  [1.9, 8.5, 0.3],
  [5.4, 5, 0.15],
];

export function newBoatState(profile: BoatProfile, s = 0, offset = 0): BoatSimState {
  return {
    s,
    offset,
    speed: 0,
    lateral: 0,
    gear: 'rest',
    effective: 'rest',
    holdLow: false,
    hardLeft: profile.hardSeconds,
    recoverLeft: 0,
    stroke: 0,
    yaw: 0,
    time: 0,
    heave: 0,
    heaveV: 0,
    pitch: 0,
    pitchV: 0,
    roll: 0,
    rollV: 0,
    arrived: false,
    hardStarts: 0,
  };
}

/** Results of one step that are edges, not state. */
export interface BoatStepEvents {
  /** A stroke began this step (oar catch: splash and clunk audio). */
  stroke: boolean;
  /** The rowed gear changed this step. */
  gearChanged: boolean;
  /** The boat reached the end of the corridor this step. */
  arrived: boolean;
  /** Hard endurance ran out this step. */
  exhausted: boolean;
}

export class BoatSim {
  state: BoatSimState;
  weather: Weather = 'clear';
  /**
   * E-20: the fastest gear the boat may be rowed in (ice, a swamped hull); null = none. The
   * player's own orders and the hard key are cut to it. Not saved here: the boat system holds it.
   */
  cap: BoatGear | null = null;
  readonly events: BoatStepEvents = {
    stroke: false,
    gearChanged: false,
    arrived: false,
    exhausted: false,
  };
  private readonly pt: SplineSample = newSample();

  constructor(
    readonly spline: CorridorSpline,
    public profile: BoatProfile,
    state?: BoatSimState,
  ) {
    this.state = state ?? newBoatState(profile);
    this.state.s = clamp(this.state.s, 0, spline.length);
    if (!state) this.state.yaw = spline.sample(this.state.s, this.pt).heading;
  }

  /** Target speed of a gear, m/s (negative astern). */
  paceOf(gear: BoatGear): number {
    const p = this.profile;
    switch (gear) {
      case 'back':
        return -p.back;
      case 'rest':
        return 0;
      case 'slow':
        return p.slow;
      case 'steady':
        return p.steady;
      case 'hard':
        return p.hard;
    }
  }

  /** Sets the standing order directly (mission action, debug). */
  setGear(gear: BoatGear): void {
    this.state.gear = gear;
  }

  step(intent: BoatIntent, dt: number): BoatStepEvents {
    const st = this.state;
    const p = this.profile;
    const ev = this.events;
    ev.stroke = ev.gearChanged = ev.arrived = ev.exhausted = false;
    if (!(dt > 0)) return ev;
    st.time += dt;

    // Orders.
    if (intent.paceUp !== intent.paceDown) {
      const i = GEARS.indexOf(st.gear) + (intent.paceUp ? 1 : -1);
      st.gear = GEARS[clamp(i, 0, GEARS.length - 1)]!;
    }
    st.holdLow = intent.low;
    let eff: BoatGear = intent.hard ? 'hard' : st.gear;
    if (eff === 'hard' && st.recoverLeft > 0) eff = 'steady';
    // E-20: an ice or swamp cap on the pace (backing water is never capped).
    if (this.cap !== null && eff !== 'back' && GEARS.indexOf(eff) > GEARS.indexOf(this.cap))
      eff = this.cap;
    if (eff !== st.effective) {
      ev.gearChanged = true;
      if (eff === 'hard') st.hardStarts++;
      st.effective = eff;
    }

    // Endurance (only while actually pulling hard, oars in the water).
    const rowingHard = eff === 'hard' && !st.holdLow;
    if (rowingHard) {
      st.hardLeft -= dt;
      if (st.hardLeft <= 0) {
        st.hardLeft = 0;
        st.recoverLeft = p.recoverSeconds;
        ev.exhausted = true;
      }
    } else if (st.recoverLeft > 0) {
      st.recoverLeft -= dt;
      if (st.recoverLeft <= 0) {
        st.recoverLeft = 0;
        st.hardLeft = p.hardSeconds;
      }
    } else if (st.hardLeft < p.hardSeconds) {
      st.hardLeft = Math.min(p.hardSeconds, st.hardLeft + (dt * p.hardSeconds) / p.recoverSeconds);
    }

    // Along-track speed: accelerate at steady / accelSeconds, slow at steady / stopSeconds.
    const target = st.holdLow ? p.holdLowDrift : this.paceOf(eff);
    const speeding = Math.abs(target) > Math.abs(st.speed) && target * st.speed >= 0;
    const rate = p.steady / (speeding ? p.accelSeconds : p.stopSeconds);
    st.speed = approach(st.speed, target, rate * dt);

    // Stroke cycle: oars work in every gear but rest; shipped while holding low.
    const rowing = !st.holdLow && eff !== 'rest';
    let surge = 1;
    if (rowing) {
      const spm = p.strokeRate[eff as Exclude<BoatGear, 'rest'>];
      const before = Math.floor(st.stroke);
      st.stroke += (spm / 60) * dt;
      if (Math.floor(st.stroke) !== before) ev.stroke = true;
      surge = 1 + p.surge * Math.sin(TAU * st.stroke);
    }

    // Steering: a crab angle under way, a little sideways at rest, none with oars shipped.
    const maxLat = st.holdLow
      ? 0
      : Math.max(p.restLateral, Math.abs(st.speed) * Math.tan(p.maxCrabDeg * DEG));
    const latTarget = clamp(intent.steer, -1, 1) * maxLat;
    st.lateral = approach(st.lateral, latTarget, LATERAL_ACCEL * dt);
    st.offset += st.lateral * dt;
    if (Math.abs(st.offset) >= p.maxOffset) {
      st.offset = Math.sign(st.offset) * p.maxOffset;
      if (st.lateral * st.offset > 0) st.lateral = 0;
    }

    st.s += st.speed * surge * dt;
    const len = this.spline.length;
    if (st.s <= 0) {
      st.s = 0;
      if (st.speed < 0) st.speed = 0;
    } else if (st.s >= len) {
      st.s = len;
      if (st.speed > 0) st.speed = 0;
    }
    if (!st.arrived && st.s >= len - ARRIVE_MARGIN) {
      st.arrived = true;
      ev.arrived = true;
    }

    // Heading: the path's, turned by the crab angle, with some inertia.
    const path = this.spline.sample(st.s, this.pt).heading;
    const crab = Math.atan2(st.lateral, Math.max(0.5, Math.abs(st.speed)));
    const want = path + (st.speed >= 0 ? crab : -crab);
    st.yaw = wrap(st.yaw + angleDiff(want, st.yaw) * (1 - Math.exp(-dt / YAW_TAU)));

    this.stepBob(dt, rowing);
    return ev;
  }

  /** Map pose at the current state; `waterY` is the waterline height. */
  pose(waterY: number, out: BoatPose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 }): BoatPose {
    const st = this.state;
    const q = this.spline.at(st.s, st.offset, this.pt);
    out.x = q.x;
    out.z = q.z;
    out.y = waterY + st.heave;
    out.yaw = st.yaw;
    out.pitch = st.pitch;
    out.roll = st.roll;
    return out;
  }

  /** What the boat sounds like right now. */
  get noise(): BoatNoise {
    return this.state.holdLow ? 'low' : this.state.effective;
  }

  /** Audible radius now, m (rain cuts it to 0.3). */
  audibleRadius(): number {
    return this.profile.audible[this.noise] * audibleWeatherFactor(this.weather);
  }

  /** Sight radius now, m (halved holding low). */
  sightRadius(): number {
    return SIGHT_RADIUS[this.weather] * (this.state.holdLow ? this.profile.holdLowSight : 1);
  }

  /** Waves, a nod with each stroke and a lean into steering, through a damped spring. */
  private stepBob(dt: number, rowing: boolean): void {
    const st = this.state;
    const p = this.profile;
    const amp = WAVE_AMPLITUDE[this.weather];
    const pose = this.pose(0);
    const fx = Math.sin(pose.yaw);
    const fz = -Math.cos(pose.yaw);
    const hl = p.length / 2;
    const hb = p.beam / 2;
    const bow = waveHeight(pose.x + fx * hl, pose.z + fz * hl, st.time, amp);
    const stern = waveHeight(pose.x - fx * hl, pose.z - fz * hl, st.time, amp);
    // Starboard is the right of the heading: (cos h, sin h).
    const stbd = waveHeight(pose.x - fz * hb, pose.z + fx * hb, st.time, amp);
    const port = waveHeight(pose.x + fz * hb, pose.z - fx * hb, st.time, amp);
    const nod = rowing ? 0.6 * DEG * Math.sin(TAU * st.stroke) * (1 + p.surge) : 0;
    const lean = -st.lateral * 0.025;
    const heaveT = (bow + stern + port + stbd) / 4;
    const pitchT = Math.atan2(bow - stern, p.length) + nod;
    const rollT = Math.atan2(port - stbd, p.beam) + lean;
    const w = Math.sqrt(BOB_K);
    const c = 2 * BOB_ZETA * w;
    st.heaveV += (BOB_K * (heaveT - st.heave) - c * st.heaveV) * dt;
    st.heave += st.heaveV * dt;
    st.pitchV += (BOB_K * (pitchT - st.pitch) - c * st.pitchV) * dt;
    st.pitch += st.pitchV * dt;
    st.rollV += (BOB_K * (rollT - st.roll) - c * st.rollV) * dt;
    st.roll += st.rollV * dt;
  }
}

/** Sea surface height at (x, z) and time t, m, for a wave amplitude (crest to mean). */
export function waveHeight(x: number, z: number, t: number, amp: number): number {
  if (amp <= 0) return 0;
  let h = 0;
  for (const [dir, lambda, share] of WAVES) {
    const k = TAU / lambda;
    // Deep-water dispersion: omega = sqrt(g k).
    const omega = Math.sqrt(9.81 * k);
    const d = x * Math.sin(dir) - z * Math.cos(dir);
    h += share * Math.sin(k * d - omega * t);
  }
  return h * amp;
}

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

function approach(v: number, target: number, maxStep: number): number {
  const d = target - v;
  return Math.abs(d) <= maxStep ? target : v + Math.sign(d) * maxStep;
}

function wrap(a: number): number {
  return ((a % TAU) + TAU) % TAU;
}

/** Shortest signed angle from b to a. */
export function angleDiff(a: number, b: number): number {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  else if (d < -Math.PI) d += TAU;
  return d;
}
