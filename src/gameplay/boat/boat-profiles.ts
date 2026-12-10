/**
 * Boat profiles (E-14): the numbers a boat runs on, as data. Values come from
 * docs/research/naval-war.md §1 at game pace = real pace x 1.4 (ADR 0012 S-59). Rows marked
 * G there are design guesses; rows marked "engine G" here are the engine's own guesses for
 * things §1 leaves open (stroke rates, steering, the overcast / storm / snow sight radii).
 *
 * Missions pick a profile by id (`boat.board { profile }`); a profile can be overridden
 * field by field for one boarding, so M14's shortened corridor or a calm-water phase needs
 * no new profile.
 */
import {
  BOAT_PROFILE_IDS,
  DEFAULT_BOAT_PROFILE_ID,
  type BoatProfileId,
} from '../../missions/registries';
import { BOAT_GEARS, type BoatGear, type Weather } from '../../missions/schema';

/** Rowing orders (schema `BoatGear`). `back` backs water (turning back); `rest` lets the boat run on. */
export type { BoatGear };
/** What the boat is doing for noise: a gear, or `low` (hold-low, oars shipped). */
export type BoatNoise = BoatGear | 'low';

export const GEARS: readonly BoatGear[] = BOAT_GEARS;

export interface BoatProfile {
  id: string;
  label: string;
  /** Game paces, m/s (§1 rows 2 and 4). */
  slow: number;
  steady: number;
  hard: number;
  /** Backing water, m/s astern (engine G). */
  back: number;
  /** Rest to steady, s (§1 row 5). Acceleration = steady / accelSeconds. */
  accelSeconds: number;
  /** Steady to a stop, s (§1 row 5). Deceleration = steady / stopSeconds. */
  stopSeconds: number;
  /** Hard pace endurance, s, then `recoverSeconds` held at steady (§1 row 6). */
  hardSeconds: number;
  recoverSeconds: number;
  /** Lateral offset limit either side of the spline, m (§1 row 7, ADR 0012 S-3). */
  maxOffset: number;
  /** Steering: largest crab angle under way, degrees, and sideways speed at rest, m/s (engine G). */
  maxCrabDeg: number;
  restLateral: number;
  /** Hold-low: drift speed (m/s) and the factor on sight radii (§1 row 8). */
  holdLowDrift: number;
  holdLowSight: number;
  /** Audible radius by what the boat is doing, m (§1 rows 11 to 14; rest = drifting). */
  audible: Record<BoatNoise, number>;
  /** Strokes per minute by gear (engine G; drives oars, surge and the stroke sound). */
  strokeRate: { back: number; slow: number; steady: number; hard: number };
  /** Speed surge within a stroke, fraction of pace (engine G). */
  surge: number;
  /** Hull length and beam, m (§1 row 10; art sizes the real mesh). */
  length: number;
  beam: number;
  /** Player seat in boat space (x starboard, y up from the waterline, z toward the bow), m. */
  seat: { x: number; y: number; z: number };
  /** Eye above the seat sitting up / holding low, m. */
  eye: number;
  eyeLow: number;
  /** Oar pairs (placeholder visuals) and rower thwarts, boat-space z of each pair. */
  oarPairs: number[];
  /** Height of the thwart tops above the waterline, m: where a rower's feet and seat are. */
  thwartY: number;
  /**
   * E-34: the hull is run up to the shore at the ends of a mission route (the bow touches the
   * beach at the end, the stern at the start). Off for the skiff, whose route ends are authored.
   */
  beachEnds: boolean;
  /**
   * E-20: men a boat carries comfortably (`capacity`) and at the most (`maxLoad`), besides the
   * crew and the player, and the gunwale height above the water at those loads (m): empty, at
   * capacity, at the most. Between the points it is linear; past `maxLoad` it keeps falling to
   * a floor of 0.01 m. M14: Johnston has the boats "loaded to within three inches of the
   * water" (0.076 m at 40). Engine G for the other numbers.
   */
  capacity: number;
  maxLoad: number;
  freeboard: { empty: number; capacity: number; max: number };
  /** E-20: seconds of full shipping (a wave crest well over the gunwale) that swamp the boat. */
  swampSeconds: number;
}

const M10_SKIFF: BoatProfile = {
  id: 'skiff-m10',
  label: "Revere's skiff (two rowers, M10)",
  slow: 1.0,
  steady: 2.0,
  hard: 3.0,
  back: 0.6,
  accelSeconds: 4,
  stopSeconds: 3,
  hardSeconds: 60,
  recoverSeconds: 20,
  maxOffset: 20,
  maxCrabDeg: 25,
  restLateral: 0.25,
  holdLowDrift: 0.3,
  holdLowSight: 0.5,
  audible: { low: 10, rest: 10, back: 30, slow: 30, steady: 70, hard: 150 },
  strokeRate: { back: 16, slow: 18, steady: 26, hard: 34 },
  surge: 0.12,
  length: 4.8,
  beam: 1.5,
  seat: { x: 0, y: 0.35, z: -1.6 },
  eye: 0.8,
  eyeLow: 0.42,
  oarPairs: [0.2, 1.1],
  thwartY: 0.325,
  beachEnds: false,
  capacity: 3,
  maxLoad: 5,
  freeboard: { empty: 0.42, capacity: 0.25, max: 0.12 },
  swampSeconds: 20,
};

/** M14 loaded flat-boat or whale-boat, 6 to 8 oars (§1 rows 3, 4, 9, 10). */
const M14_TROOP_BOAT: BoatProfile = {
  ...M10_SKIFF,
  id: 'troop-boat-m14',
  label: 'Loaded troop boat (M14)',
  slow: 0.7,
  steady: 1.3,
  hard: 2.0,
  back: 0.4,
  maxCrabDeg: 18,
  restLateral: 0.15,
  strokeRate: { back: 14, slow: 16, steady: 22, hard: 28 },
  surge: 0.06,
  length: 8,
  beam: 2.2,
  seat: { x: 0, y: 0.325, z: -3.2 },
  oarPairs: [-1.5, -0.3, 0.9, 2.1],
  beachEnds: true,
  capacity: 30,
  maxLoad: 40,
  freeboard: { empty: 0.42, capacity: 0.2, max: 0.076 },
  swampSeconds: 20,
};

/**
 * E-20 (M15): a Durham boat on the Delaware, about 18 m by 2.4 m, five to seven crew and 30 to
 * 35 men aboard, heavier and slower than the M14 boat. The player takes the starboard oar of
 * the middle pair. Paces are engine G (the sheet asks only for slower than `troop-boat-m14`).
 */
const M15_DURHAM: BoatProfile = {
  ...M10_SKIFF,
  id: 'durham-m15',
  label: 'Durham boat (M15)',
  slow: 0.6,
  steady: 1.1,
  hard: 1.6,
  back: 0.35,
  accelSeconds: 6,
  stopSeconds: 5,
  hardSeconds: 45,
  recoverSeconds: 25,
  maxCrabDeg: 14,
  restLateral: 0.1,
  strokeRate: { back: 12, slow: 14, steady: 18, hard: 24 },
  surge: 0.04,
  length: 18,
  beam: 2.4,
  // Feet on the thwart top: the kit hull's thwarts are at y 0.32.
  seat: { x: 0.67, y: 0.32, z: -0.6 },
  oarPairs: [-1.8, -0.6, 0.6],
  thwartY: 0.32,
  beachEnds: true,
  capacity: 35,
  maxLoad: 40,
  freeboard: { empty: 0.5, capacity: 0.22, max: 0.1 },
  swampSeconds: 25,
};

/** Keyed by the mission registry's id list, so mission data and the engine agree (ADR 0015). */
const PROFILE_TABLE: Readonly<Record<BoatProfileId, BoatProfile>> = {
  'skiff-m10': M10_SKIFF,
  'troop-boat-m14': M14_TROOP_BOAT,
  'durham-m15': M15_DURHAM,
};
export const BOAT_PROFILES: Readonly<Record<string, BoatProfile>> = PROFILE_TABLE;
/** Every profile id, for `MissionRegistries.boats`. */
export const BOAT_PROFILE_LIST: readonly string[] = BOAT_PROFILE_IDS;

export const DEFAULT_BOAT_PROFILE: string = DEFAULT_BOAT_PROFILE_ID;

/** Profile by id with optional per-boarding overrides. Throws on an unknown id. */
export function boatProfile(id: string, patch: Partial<BoatProfile> = {}): BoatProfile {
  const base = BOAT_PROFILES[id];
  if (!base) throw new RangeError(`unknown boat profile ${id}`);
  return { ...base, ...patch, audible: { ...base.audible, ...patch.audible } };
}

/**
 * How far a small boat can be seen, m, by weather (§1 rows 19 to 21: clear night 150,
 * rain 40, fog 5). Overcast, storm and snow are engine G.
 */
export const SIGHT_RADIUS: Readonly<Record<Weather, number>> = {
  clear: 150,
  overcast: 100,
  rain: 40,
  storm: 30,
  fog: 5,
  snow: 40,
};

/**
 * E-20: how far a lit lantern on a boat can be seen, m, by weather (engine G; a hand lantern
 * on dark water carries much farther than a hull, and a fog swallows it past a few lengths).
 * A watcher sees the boat out to the larger of this and `SIGHT_RADIUS`.
 */
export const LANTERN_SIGHT: Readonly<Record<Weather, number>> = {
  clear: 500,
  overcast: 400,
  rain: 150,
  storm: 100,
  fog: 25,
  snow: 200,
};

/** Rain noise multiplies every audible radius (§1, sound note; storm treated as rain). */
export function audibleWeatherFactor(weather: Weather): number {
  return weather === 'rain' || weather === 'storm' ? 0.3 : 1;
}

/** Speed of sound in air, m/s (§1 row 18: 331.3 + 0.606 T). */
export function speedOfSound(celsius: number): number {
  return 331.3 + 0.606 * celsius;
}

/** Wave height (crest to mean, m) for the bob and roll, by weather (engine G). */
export const WAVE_AMPLITUDE: Readonly<Record<Weather, number>> = {
  clear: 0.05,
  overcast: 0.07,
  rain: 0.12,
  storm: 0.28,
  fog: 0.02,
  snow: 0.08,
};
