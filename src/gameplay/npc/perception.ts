/**
 * NPC perception math (E-11a): pure functions, no engine or renderer. The NPC world calls
 * them at its sense rate; tests call them directly.
 *
 * Headings follow the mission schema: radians, 0 = north (-z), clockwise, so a heading h
 * faces (sin h, -cos h) on the x / z plane.
 */
import { sunPosition } from '../../render/sun';
import type { Weather } from '../../missions/schema';
import {
  DAY_ELEVATION,
  HORSE_FAST,
  LANTERN,
  METER,
  NIGHT_ELEVATION,
  NIGHT_LIGHT,
  NOISE,
  RUN_SPEED,
  STILL_SPEED,
  TOUCH_RANGE,
  WEATHER_LIGHT,
  WEATHER_SIGHT,
} from './npc-tuning';

/** How the player moves, as the senses class it. */
export type Gait = 'still' | 'crouch' | 'walk' | 'run' | 'horse-slow' | 'horse-fast' | 'boat';

/** What the senses read about the player each step. */
export interface PlayerCues {
  /** Feet position, m. */
  x: number;
  y: number;
  z: number;
  /** Horizontal speed, m/s (from the eye's motion, so seats count too). */
  speed: number;
  crouched: boolean;
  /** Seat kind (`horse`, `boat`) or null on foot. */
  seat: string | null;
  /** False while the player cannot act (cutscene, choice card, paused): senses rest. */
  active: boolean;
  /** Facing, ADR 0003 heading (E-08b: a paired partner keeps its side). Default 0. */
  heading?: number;
}

export function gaitOf(c: Pick<PlayerCues, 'speed' | 'crouched' | 'seat'>): Gait {
  if (c.seat === 'boat') return 'boat';
  if (c.seat === 'horse') return c.speed > HORSE_FAST ? 'horse-fast' : 'horse-slow';
  if (c.crouched) return 'crouch';
  if (c.speed < STILL_SPEED) return 'still';
  return c.speed > RUN_SPEED ? 'run' : 'walk';
}

/** Noise radius of a gait, m. A crouching player who stands still makes none. */
export function noiseRadius(gait: Gait, speed: number): number {
  switch (gait) {
    case 'still':
    case 'boat':
      return NOISE.still;
    case 'crouch':
      return speed < STILL_SPEED ? 0 : NOISE.crouch;
    case 'walk':
      return NOISE.walk;
    case 'run':
      return NOISE.run;
    case 'horse-slow':
      return speed < STILL_SPEED ? 0 : NOISE.horseSlow;
    case 'horse-fast':
      return NOISE.horseFast;
  }
}

/** Ambient light from the sun's elevation and the weather, 0..1. */
export function ambientLight(elevationDeg: number, weather: Weather): number {
  const t = Math.min(
    1,
    Math.max(0, (elevationDeg - NIGHT_ELEVATION) / (DAY_ELEVATION - NIGHT_ELEVATION)),
  );
  const base = NIGHT_LIGHT + (1 - NIGHT_LIGHT) * t;
  return Math.max(NIGHT_LIGHT * 0.5, base * WEATHER_LIGHT[weather]);
}

/** Ambient light for a mission date, latitude and local solar hour. */
export function ambientAt(
  isoDate: string,
  latitude: number,
  hour: number,
  weather: Weather,
): number {
  return ambientLight(sunPosition(isoDate, latitude, hour).elevationDeg, weather);
}

/** Light a lantern casts at distance d, 0..1 (smooth from `inner` to `outer`). */
export function lanternLight(
  d: number,
  inner: number = LANTERN.inner,
  outer: number = LANTERN.outer,
): number {
  if (d <= inner) return 1;
  if (d >= outer) return 0;
  const t = (d - inner) / (outer - inner);
  return 1 - t * t * (3 - 2 * t);
}

/**
 * How visible the player is, as a share of the NPC's full sight range. Night walking reads
 * about 0.48 (12 of 25 m), lit or running 1, crouching about half of the light value and
 * standing still 0.8 of it.
 */
export function visibility(light: number, gait: Gait): number {
  let v = 0.42 + 0.58 * Math.min(1, Math.max(0, light));
  if (gait === 'run' || gait === 'horse-fast') v += 0.6;
  if (gait === 'horse-slow') v += 0.25;
  v = Math.min(1, v);
  if (gait === 'crouch') v *= 0.55;
  else if (gait === 'still') v *= 0.8;
  return v;
}

/** Sight range against this player now, m. */
export function sightRange(
  baseSight: number,
  light: number,
  gait: Gait,
  weather: Weather,
  alertness: number,
): number {
  return baseSight * visibility(light, gait) * WEATHER_SIGHT[weather] * (1 + 0.1 * alertness);
}

/** Smallest signed difference a - b of two angles, radians in (-pi, pi]. */
export function angleDiff(a: number, b: number): number {
  let d = (a - b) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d <= -Math.PI) d += 2 * Math.PI;
  return d;
}

/** Heading (0 north, clockwise) from one point to another on the x / z plane. */
export function headingTo(fromX: number, fromZ: number, toX: number, toZ: number): number {
  return Math.atan2(toX - fromX, -(toZ - fromZ));
}

export interface ConeHit {
  /** Inside range and cone (or within touch range). */
  inside: boolean;
  dist: number;
  /** |angle off the facing|, radians. */
  angle: number;
}

/** Is the point inside the vision cone (range `range`, half angle `fov`) of an NPC facing `heading`? */
export function inCone(
  npcX: number,
  npcZ: number,
  heading: number,
  range: number,
  fov: number,
  px: number,
  pz: number,
  out: ConeHit = { inside: false, dist: 0, angle: 0 },
): ConeHit {
  const dx = px - npcX;
  const dz = pz - npcZ;
  const dist = Math.hypot(dx, dz);
  out.dist = dist;
  out.angle = dist < 1e-6 ? 0 : Math.abs(angleDiff(Math.atan2(dx, -dz), heading));
  out.inside = dist <= TOUCH_RANGE || (dist <= range && out.angle <= fov);
  return out;
}

/** Meter fill per second from sight at distance `dist` and angle `angle` off the facing. */
export function sightRate(dist: number, range: number, angle: number, fov: number): number {
  const r = range > 1e-6 ? Math.min(1, dist / range) : 1;
  const a = fov > 1e-6 ? Math.min(1, angle / fov) : 1;
  return METER.sightRate * (1 - METER.rangeFalloff * r) * (1 - METER.edgeFalloff * a);
}

/** Meter fill per second from hearing a noise of radius `radius` at distance `dist` (0 outside). */
export function hearRate(dist: number, radius: number): number {
  if (radius <= 0 || dist >= radius) return 0;
  return METER.hearRate * (1 - dist / radius);
}

/** One meter step. `seen` and `heard` are fill rates (0 = nothing); returns the new meter and grace timer. */
export function stepMeter(
  meter: number,
  since: number,
  seenRate: number,
  heardRate: number,
  alertness: number,
  dt: number,
  cap = 1,
): { meter: number; since: number } {
  const gain = 1 + METER.alertGain * alertness;
  let m = meter;
  let s = since;
  if (seenRate > 0) {
    m += seenRate * gain * dt;
    s = 0;
  }
  if (heardRate > 0) {
    if (m < METER.hearCap) m = Math.min(METER.hearCap, m + heardRate * gain * dt);
    s = 0;
  }
  if (seenRate <= 0 && heardRate <= 0) {
    s += dt;
    if (s > METER.grace) m -= METER.decay * dt;
  }
  return { meter: Math.min(cap, Math.max(0, m)), since: s };
}
