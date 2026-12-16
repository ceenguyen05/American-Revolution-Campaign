/**
 * Horse profiles (E-10): the numbers a horse runs on, as data. Missions pick a profile by
 * the mount id of the role or actor (`RoleDef.mount`, `ActorDef.mount`: the mounts
 * registry, which defaults to `HORSE_PROFILE_IDS`, ADR 0018), and a profile can be
 * overridden field by field for one placement.
 *
 * Sources. The research docs give no gait speeds, so the speeds are standard equine
 * figures (engine G): walk about 6.5 km/h, trot about 14, canter about 21, a sustained
 * gallop about 40. Two checks from docs/research/battles/midnight-ride.md hold them up:
 * - Dawes's "pack-horse pace of about 5 mph" (Beck [13]), 2.2 m/s, sits between our walk
 *   and trot, as a mixed walk-and-trot road pace should;
 * - Revere's 12.5 miles (Beck [13]) from about 23:00 to between 23:30 and 00:30 at
 *   Lexington, with stops at Medford and "almost every house", averages 4.5 to 9 m/s:
 *   long stretches at canter and gallop on "a very good horse" (Revere 1798 [1]).
 * The research asks that handling "reward line choice, not speed alone" (midnight-ride.md
 * Game use notes): turn rates fall and stumble risk rises with speed, so a straight line
 * at the gallop loses to a held canter through a bend or over bad ground.
 *
 * Heights: a horse of about 15 hands (1.52 m at the withers) carries the saddle seat near
 * 1.5 m; a seated rider's eye is about 0.85 m above the seat (engine G).
 */

import {
  DEFAULT_HORSE_PROFILE_ID,
  HORSE_PROFILE_IDS,
  type HorseProfileId,
} from '../../missions/registries';

/** Gait orders, slowest first. `back` reins back; `halt` stands. */
export const HORSE_GAITS = ['back', 'halt', 'walk', 'trot', 'canter', 'gallop'] as const;
export type HorseGait = (typeof HORSE_GAITS)[number];
/** The moving gaits, for per-gait tables. */
export type MovingGait = Exclude<HorseGait, 'halt'>;

export interface HorseProfile {
  id: string;
  label: string;
  /** Target speeds, m/s (`back` is astern). */
  speed: Record<MovingGait, number>;
  /** Acceleration toward a faster gait, m/s², by the gait being reached. */
  accel: Record<MovingGait, number>;
  /** Slowing to a slower gait, m/s². */
  brake: number;
  /** Pulling up hard (rein held), m/s². */
  pullUp: number;
  /** Largest turn rate by gait, degrees per second (halt turns on the haunches). */
  turnDeg: Record<HorseGait, number>;
  /** Sideways acceleration limit, m/s²: caps the turn rate at speed (turn radius = v² / a). */
  lateralAccel: number;
  /** Yaw rate follows the reins with this time constant, s. */
  turnTau: number;
  /** Seconds of full gallop on full stamina. Canter drains at `canterDrain` of that rate. */
  gallopSeconds: number;
  canterDrain: number;
  /** Seconds to refill from empty at a halt or walk; a trot refills at half that rate. */
  recoverSeconds: number;
  /** A blown horse (stamina out) will not gallop until stamina is back to this share. */
  blownResume: number;
  /** Slope limits along the line of travel, degrees. */
  slope: {
    /** Uphill: above this the speed cap falls ... */
    climbEase: number;
    /** ... to a walk at this grade. */
    climbWalk: number;
    /** Steeper than this (up or down) the horse refuses. */
    refuse: number;
    /** Downhill: stumble risk starts above this grade at more than a walk. */
    descentRisk: number;
    /** Downhill steeper than this at `steepFallSpeed` or more is a fall. */
    descentFall: number;
  };
  /** Speed for a certain fall on a descent steeper than `slope.descentFall`, m/s. */
  steepFallSpeed: number;
  /** Stumble risk per second at full gallop on the worst ground (badness 1). */
  groundRisk: number;
  /** Extra stumble risk per second at full gallop per 10 degrees of descent past `descentRisk`. */
  descentRisk: number;
  /** Share of a stumble that becomes a fall at full gallop on the worst ground. */
  fallShare: number;
  /** A second stumble within this many seconds, faster than a trot, is a fall. */
  stumbleChainSeconds: number;
  /** Bad ground caps speed: cap = gallop * (1 - groundSlow * badness). */
  groundSlow: number;
  /** Running into a wall at this speed or more is a fall, m/s; slower is a stop (a stumble above a walk). */
  collideFallSpeed: number;
  /** A drop of this much in one step at more than a walk is a fall, m. */
  dropFall: number;
  /** Down after a fall (the horse rises and the rider is back up), s. */
  downSeconds: number;
  /** No new stumble for this long after a stumble or getting up, s. */
  graceSeconds: number;
  /** Body: half length (fore and aft hoof probes, m) and half width (m). */
  halfLength: number;
  halfWidth: number;
  /** Saddle seat above the ground, m, and its offset forward of the body centre, m. */
  saddleHeight: number;
  saddleForward: number;
  /** Rider's eye above the seat, m. */
  eye: number;
  /** Mount reach from the rider's feet to the saddle point, m. */
  mountReach: number;
  /** Fastest speed the rider can step off at, m/s. */
  dismountSpeed: number;
  /** Placeholder coat colour (sRGB hex); the glb's vertex-colour coat is turned to it. */
  coat: number;
  /** A coat variant of the horse glb (`horse.kit.json` `coatMaps` id); absent or unknown: the glb's own coat. */
  coatMap?: string;
  /** Multiplier on the coat (sRGB hex), e.g. a grey makes a textured coat greyer; absent: none. */
  coatTint?: number;
}

const BASE: Omit<HorseProfile, 'id' | 'label' | 'coat'> = {
  speed: { back: 0.9, walk: 1.8, trot: 3.8, canter: 6.0, gallop: 11.0 },
  // 0 to a gallop in about 5 s; walk and trot pick up quickly.
  accel: { back: 1.2, walk: 1.6, trot: 2.2, canter: 2.6, gallop: 2.2 },
  brake: 3.5,
  pullUp: 6.0,
  turnDeg: { back: 40, halt: 70, walk: 75, trot: 55, canter: 40, gallop: 28 },
  lateralAccel: 6.0,
  turnTau: 0.2,
  gallopSeconds: 45,
  canterDrain: 0.2,
  recoverSeconds: 25,
  blownResume: 0.35,
  slope: { climbEase: 15, climbWalk: 30, refuse: 38, descentRisk: 16, descentFall: 28 },
  steepFallSpeed: 7.0,
  groundRisk: 1.4,
  descentRisk: 1.6,
  fallShare: 0.35,
  stumbleChainSeconds: 3,
  groundSlow: 0.35,
  collideFallSpeed: 6.0,
  dropFall: 1.0,
  downSeconds: 3.0,
  graceSeconds: 1.5,
  halfLength: 1.1,
  halfWidth: 0.35,
  saddleHeight: 1.5,
  saddleForward: 0.15,
  eye: 0.85,
  mountReach: 2.4,
  dismountSpeed: 1.0,
};

/**
 * Profiles by mount id. Keyed by the mission registry's id list (ADR 0018), so mission data
 * and the engine agree: a profile here without its id in `HORSE_PROFILE_IDS` (or the other
 * way round) fails the typecheck.
 */
const PROFILE_TABLE: Readonly<Record<HorseProfileId, HorseProfile>> = {
  /** Deacon Larkin's horse: "a very good horse" (Revere 1798), a dark bay or brown, unnamed. */
  'horse-bay': {
    ...BASE,
    id: 'horse-bay',
    label: "Larkin's horse (bay)",
    speed: { ...BASE.speed, gallop: 11.5 },
    gallopSeconds: 50,
    coat: 0x4a2f1e,
    coatMap: 'bay',
  },
  /** An ordinary saddle horse (Dawes, Prescott, the countrymen). */
  'horse-saddle': {
    ...BASE,
    id: 'horse-saddle',
    label: 'Saddle horse',
    speed: { ...BASE.speed, canter: 5.6, gallop: 10.4 },
    gallopSeconds: 40,
    coat: 0x6b4a2e,
    coatMap: 'chestnut',
  },
  /** A British officer's horse (the Neck officers, Mitchell's patrol). */
  'horse-officer': {
    ...BASE,
    id: 'horse-officer',
    label: "Officer's horse",
    gallopSeconds: 42,
    coat: 0x2a211c,
    coatMap: 'black',
  },
};

export const HORSE_PROFILES: Readonly<Record<string, HorseProfile>> = PROFILE_TABLE;
/** Every profile id, for `MissionRegistries.mounts`. */
export const HORSE_PROFILE_LIST: readonly string[] = HORSE_PROFILE_IDS;

export const DEFAULT_HORSE_PROFILE: string = DEFAULT_HORSE_PROFILE_ID;

/** A profile by id with optional overrides; unknown ids fall back to the default (logged by callers). */
export function horseProfile(id: string, overrides: Partial<HorseProfile> = {}): HorseProfile {
  const base = HORSE_PROFILES[id] ?? HORSE_PROFILES[DEFAULT_HORSE_PROFILE]!;
  return {
    ...base,
    ...overrides,
    speed: { ...base.speed, ...overrides.speed },
    accel: { ...base.accel, ...overrides.accel },
    turnDeg: { ...base.turnDeg, ...overrides.turnDeg },
    slope: { ...base.slope, ...overrides.slope },
  };
}

export function isHorseProfile(id: string): boolean {
  return Object.prototype.hasOwnProperty.call(HORSE_PROFILES, id);
}
