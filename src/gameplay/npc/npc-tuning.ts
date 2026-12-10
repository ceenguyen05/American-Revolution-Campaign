/**
 * NPC numbers (E-11a). Sources: docs/research/weapons-and-tactics.md §6.1 rows 36 (march
 * steps) and §5 (sight in smoke), the M10 cast table (foot patrols: a 25 m cone with a 40
 * degree half angle; the player is seen at night within 12 m, within 25 m when lit or
 * running; the watch boat's lantern 30 m) and the horse profiles for mounted paces. Values
 * marked G are design values, tuned in the NPC debug panel.
 */
import type { NpcPace, Side, Weather } from '../../missions/schema';

/** Route paces, m/s. Foot: Steuben's slow and quick step (row 36), a run (G). Mounted: horse-bay gaits. */
export const PACE_SPEED: Readonly<Record<NpcPace, number>> = {
  slow: 0.76,
  quick: 1.2,
  run: 3.0,
  walk: 1.8,
  trot: 3.8,
  canter: 6.0,
  gallop: 11.5,
};

/** Behaviors this build runs. Every other registry name stands idle (logged once in dev). */
export type NpcMode =
  | 'idle'
  | 'scripted'
  | 'patrol'
  | 'ride'
  | 'goto'
  | 'guard'
  | 'stop'
  // E-11b
  | 'follow'
  | 'escort'
  | 'flee'
  | 'crowd'
  | 'panic'
  | 'line'
  | 'advance'
  | 'column'
  | 'retreat'
  | 'skirmish'
  | 'volley'
  | 'charge'
  | 'open-order'
  | 'ambush'
  // E-21a
  | 'surrender'
  // E-21b
  | 'present'
  | 'none';

/** Registry name to the mode that runs it. */
/**
 * The M20 heat collapse behavior. A man given it lies out of the fight: his piece is down and
 * he is nobody's target, fires at nobody and spots nobody (the same state as `surrender`
 * without the raised hands), so no shot, blow or alarm can find him.
 */
export const COLLAPSE_HEAT = 'collapse-heat';

export const MODE_OF: Readonly<Record<string, NpcMode>> = {
  idle: 'idle',
  scripted: 'scripted',
  patrol: 'patrol',
  ride: 'ride',
  goto: 'goto',
  guard: 'guard',
  'stop-travellers': 'stop',
  follow: 'follow',
  escort: 'escort',
  flee: 'flee',
  crowd: 'crowd',
  panic: 'panic',
  'line-hold': 'line',
  'line-advance': 'advance',
  'column-march': 'column',
  retreat: 'retreat',
  skirmish: 'skirmish',
  'volley-by-subdivision': 'volley',
  'charge-bayonet': 'charge',
  'open-order-advance': 'open-order',
  'ambush-from-cover': 'ambush',
  surrender: 'surrender',
  'present-arms': 'present',
  // E-31: stands where he is (idle); the dressed view plays the collapse pose. The world
  // treats him as out of the fight (see `COLLAPSE_HEAT`).
  [COLLAPSE_HEAT]: 'idle',
};

/** Modes that move as a formation around a unit anchor (E-11b). */
export const ANCHOR_MODES: ReadonlySet<NpcMode> = new Set<NpcMode>([
  'advance',
  'charge',
  'open-order',
]);

/** Modes that walk a route in column behind a lead (E-11b). */
export const COLUMN_MODES: ReadonlySet<NpcMode> = new Set<NpcMode>(['column', 'retreat']);

/** Modes whose armed men fire at will at combat alertness (E-11b). Volleys are separate. */
export const FIRE_MODES: ReadonlySet<NpcMode> = new Set<NpcMode>([
  'line',
  'advance',
  'column',
  'retreat',
  'skirmish',
  'open-order',
  'ambush',
  'guard',
  'stop',
  'patrol',
]);

/** Modes in which a man keeps walking while he presents and fires (E-11b). */
export const MARCH_FIRE_MODES: ReadonlySet<NpcMode> = new Set<NpcMode>([
  'column',
  'retreat',
  'open-order',
]);

/**
 * E-21b: mounted men keep this many times the foot spacing (a horse is 2 m long and 0.55 m
 * wide, so the foot file of 0.8 m would stand them inside each other).
 */
export const MOUNT_SPREAD = 2;
/** E-21b: ring formation (M16 circle): metres of circle per man, and the smallest ring radius, m (G). */
export const RING_SPACING = 1.3;
export const RING_MIN_RADIUS = 3;

/** Column of twos: gap between pairs and between the two files, m (G). */
export const COLUMN_GAP = 1.2;
export const COLUMN_WIDTH = 0.9;
/** Close order file width (G; 1764: four inches between files, 0.8 m a man with kit). */
export const LINE_FILE = 0.8;
/** Two ranks: gap between them, m (G); one rank up to this many men. */
export const RANK_GAP = 1.0;
export const ONE_RANK_MAX = 12;
/** Open order (4.2: four-foot files in two ranks, opened out), m (G). */
export const OPEN_FILE = 1.6;
/** Skirmish spacing, m (G, as E-11a's spawn slots). */
export const SKIRMISH_GAP = 4;
/** Follow and escort distances, m (G). */
export const FOLLOW_GAP = 2.5;
export const ESCORT_SIDE = 1.5;
/**
 * E-08b paired walks with the player (ADR 0012 S-20 assisted walk, S-33 body carry): where
 * the partner stands in the player's frame (right, forward, m) and the player's pace cap
 * while the pair is locked, m/s. The offsets mirror the animation contract's pair blocks
 * (render/anim/pair.ts; a unit test keeps them equal); the caps are the pair clip speed
 * times its cap rate (assisted walk 0.665 x 1.1; the carry walks at 1.0).
 */
export const PAIR_WITH_PLAYER = {
  assist: { right: 0.45, forward: 0, cap: 0.73 },
  carry: { right: 0, forward: 1.7, cap: 1.0 },
} as const;
/**
 * E-08c: a carried body rides at the pair's load socket, 0.85 m over the bearers' feet
 * (render/anim/pair.ts `loadHeight`). The placeholder body lies with its centre one capsule
 * radius (0.25 m) over its feet point, so the point is raised by the difference.
 */
export const CARRY_LOAD_HEIGHT = 0.85;
export const CARRIED_BODY_LIFT = CARRY_LOAD_HEIGHT - 0.25;
export type NpcPairKind = keyof typeof PAIR_WITH_PLAYER;
export const NPC_PAIR_KINDS = Object.keys(PAIR_WITH_PLAYER) as NpcPairKind[];
/** A paired partner locks to its slot within this, and lets go past `PAIR_RELEASE`, m. */
export const PAIR_LOCK = 0.35;
export const PAIR_RELEASE = 1.5;
/** Follow or escort: run (or canter) to catch up beyond this, m (G). */
export const CATCH_UP = 8;
/** Panic: run from the threat until this far, m (G). */
export const PANIC_DISTANCE = 60;
/** Crowd: seconds a man stands at each spot (G). */
export const CROWD_PAUSE: readonly [number, number] = [2, 7];
/** Skirmish: chance a man moves to a new spot after a shot (leap-frog, 4.3 note 1, G). */
export const LEAP_CHANCE = 0.35;

/** Modes that watch and listen for the player (and can challenge). */
export const SENTRY_MODES: ReadonlySet<NpcMode> = new Set<NpcMode>(['patrol', 'guard', 'stop']);

export interface SenseTuning {
  /** Sight range in full light, standing player walking, m. */
  sight: number;
  /** Half angle of the vision cone, radians. */
  fov: number;
}

/** M10 cast table: foot patrols 25 m, 40 degrees each side. */
export const DEFAULT_SENSES: Readonly<SenseTuning> = { sight: 25, fov: (40 * Math.PI) / 180 };

/** Default pace for a mode, on foot and mounted. */
export function defaultPace(mode: NpcMode, mounted: boolean): NpcPace {
  if (mode === 'ride') return mounted ? 'canter' : 'run';
  if (mode === 'goto') return mounted ? 'trot' : 'quick';
  if (mode === 'flee' || mode === 'panic' || mode === 'skirmish') return mounted ? 'canter' : 'run';
  if (mode === 'crowd' || mode === 'surrender') return mounted ? 'walk' : 'slow';
  return mounted ? 'walk' : 'quick';
}

/** Seconds a patrol stands at each route point (G). Riders and goto never pause. */
export const DEFAULT_PATROL_PAUSE = 2;

/** Gap between members of a patrol in file, m (G). */
export const FILE_SPACING = 1.6;

/** Turn rate, rad/s (G): a man about 170 degrees a second, a horse about 85. */
export const TURN_RATE_FOOT = 3;
export const TURN_RATE_MOUNTED = 1.5;

/** Detection meter (G). 0 calm; SUSPICIOUS stops and looks; 1 spots and challenges. */
export const METER = {
  /** Fill rate at point-blank in the middle of the cone, per second. */
  sightRate: 1.8,
  /** Share of that rate lost at the range edge (linear in distance / range). */
  rangeFalloff: 0.75,
  /** Share lost at the edge of the cone (linear in angle / half angle). */
  edgeFalloff: 0.5,
  /** Hearing fill rate at the noise source, per second; hearing alone stops at hearCap. */
  hearRate: 0.5,
  hearCap: 0.6,
  /** At or above this the NPC stops and looks toward what it noticed. */
  suspicious: 0.35,
  /** Below this a suspicious NPC goes back to its work. */
  calm: 0.15,
  /** Seconds with nothing noticed before the meter drains. */
  grace: 1.5,
  /** Drain per second. */
  decay: 0.2,
  /** Each mission alertness level (0 to 3) adds this share to fill rates and 10% to sight. */
  alertGain: 0.25,
} as const;

/** Inside this distance an NPC notices the player at any angle, m (G). */
export const TOUCH_RANGE = 1.5;

/** Challenge (ADR 0012 S-4: a caption line and a delay). Seconds the NPC holds the player (G). */
export const CHALLENGE_SECONDS = 6;
/** After a challenge, seconds the same NPC cannot spot the player again (G). */
export const COOLDOWN_SECONDS = 30;
/** A `stop-travellers` NPC walks up to this distance from the player it challenges, m (G). */
export const STOP_DISTANCE = 3;
/** ... while the player is inside its zone or within this margin of it, m (G). */
export const STOP_ZONE_MARGIN = 10;

/** Noise radius of the player by gait, m (G). The boat has its own detection model. */
export const NOISE = {
  still: 0,
  crouch: 2,
  walk: 6,
  run: 16,
  horseSlow: 12,
  horseFast: 35,
  /** A musket shot: NPCs inside turn and grow suspicious; inside `shotClose` nearly spot. */
  shot: 200,
  shotClose: 40,
} as const;

/** Player speed above which they count as running (walk 2.0, run 4.4 m/s), m/s. */
export const RUN_SPEED = 3.0;
/** Player speed below which they count as still, m/s. */
export const STILL_SPEED = 0.3;
/** Horse speed above which it is loud (trot and faster), m/s. */
export const HORSE_FAST = 2.5;

/** Ambient light at full night (moon and stars), 0..1 (G). Lit places reach 1. */
export const NIGHT_LIGHT = 0.1;
/** Sun elevations of full night and full day for the ambient blend, degrees (G). */
export const NIGHT_ELEVATION = -12;
export const DAY_ELEVATION = 6;

/** Ambient light multiplier by weather (G). */
export const WEATHER_LIGHT: Readonly<Record<Weather, number>> = {
  clear: 1,
  overcast: 0.75,
  fog: 0.7,
  rain: 0.6,
  storm: 0.45,
  snow: 0.85,
};

/** Sight range multiplier by weather (G, §5: fog masks distance). */
export const WEATHER_SIGHT: Readonly<Record<Weather, number>> = {
  clear: 1,
  overcast: 1,
  fog: 0.6,
  rain: 0.8,
  storm: 0.6,
  snow: 0.8,
};

/** Lantern light around its carrier: full inside `inner`, none past `outer`, m (G). */
export const LANTERN = { inner: 2, outer: 7 } as const;

/** Sides that challenge a player of the given side. Civilians and neutrals never do. */
export function hostile(npc: Side, player: Side): boolean {
  const crown: readonly Side[] = ['british', 'loyalist', 'hessian'];
  const rebel: readonly Side[] = ['patriot', 'french', 'spanish'];
  if (crown.includes(npc)) return rebel.includes(player) || player === 'civilian';
  if (rebel.includes(npc)) return crown.includes(player);
  return false;
}

/** Placeholder body colours by side (until ART-06 outfits). */
export const SIDE_COLOR: Readonly<Record<Side, number>> = {
  british: 0xa3302a,
  loyalist: 0x55663a,
  hessian: 0x2f3d6b,
  patriot: 0x6b5638,
  french: 0xd9d6c8,
  spanish: 0xcbbf9a,
  native: 0x7a5232,
  civilian: 0x8a7a62,
  neutral: 0x808080,
};
