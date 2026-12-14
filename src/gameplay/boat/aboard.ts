/**
 * Who is in the boat and how deep it sits (E-20). Pure functions, no three.js and no engine:
 * the seats a profile has for its crew and its passengers, where a seat is in the world for a
 * boat pose, the gunwale height for a load, and the swamping clock.
 *
 * Boat space (as `BoatProfile.seat`): x starboard, y up from the waterline, z toward the bow.
 * Crew sit at the oar thwarts facing the stern, as rowers do; passengers sit in rows on the
 * floor between them facing the bow. A seat's `heading` is the turn from the bow, radians.
 */
import type { Weather } from '../../missions/schema';
import { WAVE_AMPLITUDE, type BoatProfile } from './boat-profiles';
import type { BoatPose } from './boat-sim';

export type RiderKind = 'crew' | 'passenger';

export interface Seat {
  x: number;
  y: number;
  z: number;
  /** Turn from the bow, radians (0 faces the bow, PI the stern). */
  heading: number;
  /** A rower: his seat works the oars. */
  rowing: boolean;
}

export interface SeatWorld {
  x: number;
  y: number;
  z: number;
  heading: number;
  rowing: boolean;
}

/** The player's own thwart: no crew or passenger sits on it. */
const PLAYER_CLEAR_X = 0.35;
const PLAYER_CLEAR_Z = 0.55;
/** Passengers keep this far from a rower, m. */
const ROWER_CLEAR = 0.5;
/** Row spacing and the margins kept clear at the stern and the bow, m. */
const ROW_STEP = 0.45;
const STERN_MARGIN = 0.8;
const BOW_MARGIN = 1.2;
/**
 * Feet height of a man on the floor, m above the waterline. A rower's feet are on the thwart top
 * (`BoatProfile.thwartY`): he sits on the plank, so a seated body is at thwart height.
 */
const PASSENGER_FEET_Y = -0.05;
/** How far a rower leans fore and aft over a stroke, m (the catch reaches aft, the finish leans back). */
export const CREW_SWAY = 0.2;
/** Fully shipping water for this long without a crest to spare, seconds to recover. */
export const SWAMP_RECOVER_SECONDS = 60;

/**
 * Oar seats, port and starboard of each pair, leaving the player's own (`withPlayer` keeps it:
 * a boat with no player aboard, the NPC boats, seats a man at every oar).
 */
export function crewSeats(p: BoatProfile, withPlayer = false): Seat[] {
  const seats: Seat[] = [];
  const x = p.beam * 0.28;
  for (const z of p.oarPairs) {
    for (const side of [1, -1]) {
      const sx = side * x;
      if (
        !withPlayer &&
        Math.abs(sx - p.seat.x) < PLAYER_CLEAR_X &&
        Math.abs(z - p.seat.z) < PLAYER_CLEAR_Z
      )
        continue;
      seats.push({ x: sx, y: p.thwartY, z, heading: Math.PI, rowing: true });
    }
  }
  return seats;
}

/** Floor seats for passengers, five across, middle of the boat first (a few men show amidships). */
export function passengerSeats(p: BoatProfile, withPlayer = false): Seat[] {
  const crew = crewSeats(p, withPlayer);
  const half = p.length / 2;
  const inner = p.beam * 0.2;
  const outer = p.beam * 0.36;
  const out: Seat[] = [];
  for (let z = -(half - STERN_MARGIN); z <= half - BOW_MARGIN + 1e-9; z += ROW_STEP) {
    for (const x of [0, -inner, inner, -outer, outer]) {
      if (
        !withPlayer &&
        Math.abs(x - p.seat.x) < PLAYER_CLEAR_X &&
        Math.abs(z - p.seat.z) < PLAYER_CLEAR_Z
      )
        continue;
      if (crew.some((c) => Math.abs(c.x - x) < ROWER_CLEAR && Math.abs(c.z - z) < ROWER_CLEAR))
        continue;
      out.push({ x, y: PASSENGER_FEET_Y, z, heading: 0, rowing: false });
    }
  }
  return out.sort((a, b) => Math.abs(a.z) - Math.abs(b.z) || Math.abs(a.x) - Math.abs(b.x));
}

/**
 * A rower's lean along the boat (m, + toward the bow) at a stroke phase: aft at the catch,
 * toward the bow at the finish. Zero when the oars are not working.
 */
export function crewSway(stroke: number, rowing: boolean): number {
  if (!rowing) return 0;
  return -CREW_SWAY * Math.cos((stroke % 1) * Math.PI * 2);
}

/** How far a rower's stroke may run ahead of or behind the crew's, as a share of a stroke. */
export const CREW_RAGGED = 0.035;
/** A rower drops this far at the catch (he sets his weight on the oar), m. */
export const CREW_DIP = 0.03;
/** A passenger is jostled this far (rad) by the stroke, against it. */
export const PASSENGER_HEAVE = 0.035;

export interface CrewMotion {
  /** Shift along the boat, m (+ toward the bow). */
  dz: number;
  /** Shift in height, m. */
  dy: number;
  /** Pitch of the body about the boat's beam axis, in units of the rower's lean (-1..1). */
  lean: number;
}

/**
 * How man number `index` moves at a stroke phase (E-15 depth over `crewSway`): a rower's stroke is
 * a little out of step with his neighbours (the same man is always early or late by the same
 * amount, so a crew looks like men, not a machine), he sinks at the catch and rises through the
 * drive, and a passenger is rocked by the crew's stroke. Pure; `crewSway` stays the crew's own
 * clock (the player's mates use it).
 */
export function crewMotion(
  index: number,
  stroke: number,
  rower: boolean,
  rowing: boolean,
  out: CrewMotion,
): CrewMotion {
  out.dz = 0;
  out.dy = 0;
  out.lean = 0;
  if (!rowing) return out;
  if (!rower) {
    // A passenger leans against the stroke: forward as the rowers drive aft, and back again.
    out.lean =
      -PASSENGER_HEAVE *
      Math.cos((stroke % 1) * Math.PI * 2) *
      (0.6 + (0.4 * ((index * 7) % 3)) / 2);
    return out;
  }
  // A stable early or late of up to CREW_RAGGED of a stroke, from the seat number.
  const off = (((index * 2654435761) >>> 0) % 1000) / 1000;
  const phase = (stroke % 1) + (off - 0.5) * 2 * CREW_RAGGED;
  out.dz = crewSway(phase, true);
  out.lean = out.dz / CREW_SWAY;
  // The catch is at phase 0: the dip is deepest there and gone by the finish.
  out.dy = -CREW_DIP * Math.max(0, Math.cos(phase * Math.PI * 2));
  return out;
}

/**
 * Where a seat is in the world for a boat pose (the seat offset turned by yaw, lifted by pitch
 * and roll). `dz` shifts the man along the boat (a rower's lean), m toward the bow.
 */
export function seatWorld(pose: BoatPose, seat: Seat, out: SeatWorld, dz = 0): SeatWorld {
  const sz = seat.z + dz;
  const fx = Math.sin(pose.yaw);
  const fz = -Math.cos(pose.yaw);
  out.x = pose.x + fx * sz - fz * seat.x;
  out.z = pose.z + fz * sz + fx * seat.x;
  out.y = pose.y + seat.y + sz * Math.sin(pose.pitch) - seat.x * Math.sin(pose.roll);
  out.heading = pose.yaw + seat.heading;
  out.rowing = seat.rowing;
  return out;
}

/** Gunwale height above the water for `load` men aboard, m (see `BoatProfile.freeboard`). */
export function freeboardAt(p: BoatProfile, load: number): number {
  const f = p.freeboard;
  if (!(load > 0)) return f.empty;
  const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
  if (load <= p.capacity) return lerp(f.empty, f.capacity, load / Math.max(1, p.capacity));
  const span = Math.max(1, p.maxLoad - p.capacity);
  const slope = (f.capacity - f.max) / span;
  if (load <= p.maxLoad) return lerp(f.capacity, f.max, (load - p.capacity) / span);
  return Math.max(0.01, f.max - (load - p.maxLoad) * slope);
}

/** How far the hull sits lower in the water than empty, m. */
export function sinkAt(p: BoatProfile, load: number): number {
  return Math.max(0, p.freeboard.empty - freeboardAt(p, load));
}

export interface SwampState {
  /** 0 dry .. 1 swamped. */
  meter: number;
  swamped: boolean;
}

/**
 * One step of the swamping clock. Water comes over when the wave crest of the weather is
 * higher than the gunwale; the meter fills at (crest - gunwale) / crest per `swampSeconds`
 * and drains slowly (bailing) when the gunwale is clear. Returns true on the step it swamps.
 * A swamped boat stays swamped until it boards again.
 */
export function stepSwamp(
  s: SwampState,
  p: BoatProfile,
  load: number,
  weather: Weather,
  dt: number,
): boolean {
  if (s.swamped || !(dt > 0)) return false;
  const crest = WAVE_AMPLITUDE[weather];
  const fb = freeboardAt(p, load);
  if (crest > 0 && fb < crest)
    s.meter = Math.min(1, s.meter + ((crest - fb) / crest) * (dt / p.swampSeconds));
  else s.meter = Math.max(0, s.meter - dt / SWAMP_RECOVER_SECONDS);
  if (s.meter >= 1) {
    s.swamped = true;
    return true;
  }
  return false;
}
