/**
 * NPC combat numbers (E-11b). Sources: docs/research/weapons-and-tactics.md section 6.1
 * ("row n") and section 4 (behaviour notes), the exposure targets in docs/missions
 * m11-the-green.md section 12 and m12-bridge-and-road.md section 7.5. Values marked G are
 * design values, tuned in the NPC debug panel; data overrides a few per actor or group
 * through `NpcTuningDef` (`troop`, `fireAt`, `breakAt`).
 */
import type { NativeCamp, NpcTroop, Side } from '../../missions/schema';
import { FIREARMS, LOAD_STAGES, MUSKET_TUNING, type FirearmItem } from '../weapons/musket-tuning';
import { BUTT_TUNING } from '../weapons/butt-stroke';

export type Troop = NpcTroop;

export interface TroopTuning {
  /** Full fire cycle: present, fire, load and make ready, s (rows 2 to 6). */
  cycle: number;
  /** 1-sigma aim cone, mrad (row 22: trained 8, militia 12, rifle 3). */
  coneMrad: number;
  /** Dry misfire chance per pull (rows 11 to 13). */
  misfire: number;
  /** Opens fire at, m (rows 30 to 32). */
  openRange: number;
  /** Never fires beyond, m (row 33). */
  maxRange: number;
  /** Share of the unit lost at which it breaks (row 39). */
  breakAt: number;
  /** Stands to a bayonet charge (row 38: untried militia break at 30 to 50 m). */
  standsCharge: boolean;
}

/** Rows 2 to 6, 11 to 13, 22, 30 to 33, 38, 39. */
export const TROOP: Readonly<Record<Troop, TroopTuning>> = {
  regular: {
    cycle: 15,
    coneMrad: 8,
    misfire: 0.05,
    openRange: 75,
    maxRange: 180,
    breakAt: 0.375,
    standsCharge: true,
  },
  continental: {
    cycle: 16,
    coneMrad: 8,
    misfire: 0.05,
    openRange: 75,
    maxRange: 180,
    breakAt: 0.375,
    standsCharge: true,
  },
  militia: {
    cycle: 20,
    coneMrad: 12,
    misfire: 0.08,
    openRange: 55,
    maxRange: 180,
    breakAt: 0.2,
    standsCharge: false,
  },
  rifle: {
    cycle: 45,
    coneMrad: 3,
    misfire: 0.05,
    openRange: 120,
    maxRange: 300,
    breakAt: 0.2,
    standsCharge: false,
  },
  unarmed: {
    cycle: 0,
    coneMrad: 0,
    misfire: 0,
    openRange: 0,
    maxRange: 0,
    breakAt: 0.15,
    standsCharge: false,
  },
};

/**
 * Aim cone multipliers on top of the troop cone (G, from M11 section 12 and M12 section
 * 7.5): the opening volley of a volley order or an ambush is aimed; later volleys and fire
 * at will are scattered (smoke, haste, men picking their own marks: x2.5 as M11 and M12
 * state), and doubled again at a mark on the move; a wavering unit's
 * fire is wilder; a rest on a wall or rail steadies it (row 22: x0.6). Kneeling (x0.75)
 * and moving (x2) come from the musket itself.
 */
export const FIRE_SPREAD = {
  aimed: 1,
  volley: 1.6,
  atWill: 2.5,
  wavering: 1.5,
  rest: 0.6,
  /**
   * A mark on the move (over 0.5 m/s) is hard to follow. The sheets say x2 (WT 6.1 row 24), but
   * M11 section 12 is the acceptance figure (S-18) and x2 measured 22 % hit within 8 s of
   * walking off against its 10 to 15 %, and 48 % dead after 20 s standing against its "more
   * likely than not". E-11c scan (N = 200 per row; 36 light infantry skirmishing at 58 m):
   * x2 22.5 / 0.5 / 48 %, x2.5 13.5 / 0.5 / 48 %, x3 14.5 / 0.5 / 54 %, x3.5 10.5 / 1 / 54 %
   * (hit within 8 s walking / dead within 8 s / dead after 20 s standing). x3 meets all three.
   */
  movingMark: 3,
} as const;

/** Drill timings (G unless noted). */
export const DRILL = {
  /** Present: the piece levelled before the word to fire (R11 is 1.3 s with the cock). */
  presentSeconds: 1.0,
  /** Fire at will: a man waits up to this long before presenting (so a line is ragged). */
  hesitateMax: 2.5,
  /** Rolling fire: seconds between sub-divisions (4.1 note 2: 1 to 2 s). */
  volleyInterval: 1.5,
  /** Longest a sub-division waits for its slowest man to cock before firing. */
  volleyWaitMax: 2.0,
  /** Men per sub-division: a third of the unit, clamped. */
  subMin: 3,
  subMax: 8,
  /** Seconds between target checks for a loaded man with no target. */
  acquireEvery: 0.5,
  /**
   * A man picks his mark at random among every enemy he can reach (fire at dispersing men
   * is spread over them, M11 section 12), trying at most this many for a clear line.
   */
  sightTries: 3,
  /** A salute (a volley ordered below combat alertness) is fired this far above level, degrees. */
  saluteDeg: 35,
  /** Arc either side of the facing a standing man fires into without turning, degrees. */
  fireArcDeg: 70,
} as const;

/** "Recommended" seconds a full load takes in the musket's drill (R1 to R9 plus R10). */
const LOAD_SECONDS =
  LOAD_STAGES.reduce((s, x) => s + x.seconds, 0) + MUSKET_TUNING.makeReadySeconds;
/** R11, aim and fire (2.2): the part of the cycle that is not loading. */
const AIM_SECONDS = 1.3;

/** Reload scale that makes the musket drill take a troop's cycle (row 2: 15 s regular). */
export function reloadScaleFor(t: TroopTuning): number {
  if (t.cycle <= 0) return 1;
  return Math.max(0.3, (t.cycle - AIM_SECONDS) / LOAD_SECONDS);
}

/** Bayonet and the charge (rows 8, 36, 37, 38; G where marked). */
export const CHARGE = {
  /** Charge pace in the last stretch, m/s (row 36: up to 1.8 in the last 20 m). */
  speed: 1.8,
  /** Quicken to the charge pace inside this distance of the place or an enemy, m (G). */
  quickenAt: 40,
  /** A charging man inside this distance of an enemy goes for him, m (G). */
  closeAt: 6,
  /** Bayonet reach, m (row 37: about 2). */
  reach: 2,
  /** Thrust and recovery, s (row 37). */
  thrust: 0.8,
  recover: 1.2,
  /** Chance a thrust lands on a standing man (G: most charges end in a break, not a melee). */
  thrustHit: 0.45,
  /** A charge shakes enemy units inside this distance, m (row 38: 30 to 50). */
  shockRange: 50,
  /** Stress a charge adds to a unit that stands to it (G). */
  shockSteady: 0.35,
} as const;

/**
 * E-33: mounted men cut with the sabre (G; no source gives a cut rate). A rider on a `ride`
 * or `charge` order with a foe inside `closeAt` turns on him and cuts when he is inside
 * `reach` (sabre and arm, from the saddle); the horse does not stop.
 */
export const SABRE = {
  /** A rider on a charge or ride order turns on a foe inside this distance, m. */
  closeAt: 12,
  /** Reach from the rider's axis to the foe's body surface, m, and the arc either side, degrees. */
  reach: 2.2,
  arcDeg: 70,
  /** Height difference allowed between rider and foe (ground to ground), m. */
  height: 1.6,
  /** Wind-up before the cut lands, recovery after it, and the wait before the next, s. */
  windup: 0.4,
  recover: 0.7,
  cooldown: 0.8,
  /** Chance a cut lands on a standing man or the player (G). */
  hit: 0.55,
  /** Player health one landed cut costs (WOUND.playerBayonet is 60). */
  playerDamage: 45,
} as const;

/**
 * E-33: a ring that holds its circle (M16, M18). The sheets only say men fight in pairs and
 * stand back to back, so these are defaults, tuned in the NPC panel (G).
 * - `stress`: share of a loss that reaches the unit's morale (nobody comes round a flank);
 * - `reload`: reload time scale (a partner loads while one fires);
 * - `playerCover`: damage to a player standing inside a friendly ring.
 */
export const RING = {
  stress: 0.75,
  reload: 0.9,
  playerCover: 0.8,
} as const;

/** E-19: what a man of a troop does about the butt stroke this moment. */
export type MeleeChoice = 'strike' | 'close' | 'none';

/** Drill states in which a man keeps to what he is doing (firing, a thrust, a blow, reeling). */
const MELEE_BUSY = new Set(['present', 'fire', 'thrust', 'butt', 'sabre', 'stagger']);

/**
 * E-19 (ADR 0019, M13): militia have few bayonets, so they club with the butt. A militiaman
 * whose nearest enemy is in contact (`BUTT_TUNING.contact`, 2 m) strikes, loaded or not, a
 * reload broken off; one out of rounds steps in on an enemy inside `closeAt` (4 m). Never
 * while presenting or firing, mid-thrust, mid-blow or reeling. Every other troop: 'none'
 * (regulars keep the bayonet of the charge, unchanged). `foeD`: the nearest enemy's
 * distance, Infinity for none.
 */
export function militiaMelee(troop: Troop, drill: string, foeD: number): MeleeChoice {
  if (troop !== 'militia' || MELEE_BUSY.has(drill)) return 'none';
  if (foeD <= BUTT_TUNING.contact) return 'strike';
  if (drill === 'out' && foeD <= BUTT_TUNING.closeAt) return 'close';
  return 'none';
}

/** Morale (row 39 and 4.1 to 4.9; G where marked). */
export const MORALE = {
  /** Stress at which a unit wavers, breaks, and comes back from broken (G). */
  waver: 0.6,
  break: 1.0,
  rally: 0.45,
  /** A wavering unit is steady again under `waver - hysteresis`. */
  hysteresis: 0.15,
  /** Seconds without a loss before stress starts to fall, and the fall per second (G). */
  quiet: 10,
  decay: 0.03,
  /** A broken unit rallies only with no enemy inside this distance, m (G). */
  clearRange: 60,
  /** ... and this many quiet seconds (G). */
  rallyQuiet: 15,
  /** An officer of the same side falling inside this distance shakes the unit, m (G). */
  officerRange: 40,
  /** Row 39: an officer's loss moves the break point 10 points. */
  officerShare: 0.1,
  /** A broken man runs this far from the nearest enemy before he stops, m (G). */
  fleeDistance: 60,
  /** A new order from the script steadies a unit to at most this stress (G). */
  orderReset: 0.5,
} as const;

/** Wounds (rows 28, 29; player values G, fitted to the exposure targets). */
export const WOUND = {
  /** Row 28: share of NPC hits that kill (the rest wound and put the man down). */
  fatalShare: 0.25,
  /** Player: health, ball damage at point blank (times the row 29 range scale), spread. */
  playerHealth: 100,
  playerBall: 100,
  playerSpreadMin: 0.5,
  playerSpreadMax: 1.1,
  playerBayonet: 60,
  /** Player health comes back after this long without a hit, at this rate per second. */
  regenDelay: 8,
  regenRate: 2.5,
} as const;

/** Bodies for the ball test (G): a vertical capsule on the feet. */
export const BODY = {
  radius: 0.28,
  height: 1.75,
  crouched: 1.15,
  /** Chest heights the shooter aims at. */
  chest: 1.25,
  chestCrouched: 0.75,
  /** Muzzle: forward of the body and over the feet, standing and kneeling. */
  muzzleForward: 0.9,
  muzzleUp: 1.45,
  muzzleUpCrouched: 0.95,
  /** A seated player's capsule hangs this far under the seat pose, m. */
  seatDrop: 1.1,
} as const;

/** NPC balls: flight capped to what matters past the farthest target (row 33). */
export const NPC_BALLS = { maxBalls: 128, maxRange: 320, maxFlightSeconds: 1.4 } as const;

/** E-15: a ball passing close to the player (the flinch and the crack of it). */
export const NEAR_MISS = {
  /** Closest approach to the player's head that counts, m. */
  radius: 2,
  /** A ball must have flown this far first (a friend's muzzle beside you is not a miss), m. */
  minFlight: 5,
  /** At most one in this many seconds, so a volley is one flinch and not twenty. */
  cooldown: 0.25,
} as const;

/** E-15: a comrade struck this close makes a man flinch, m. */
export const FLINCH_RADIUS = 3;

/** E-20: a man ducks when an enemy ball cracks past him: he crouches and stops what he is doing. */
export const DUCK = {
  /** Closest approach to his head that counts, m. */
  radius: 1.2,
  /** A ball must have flown this far first, m. */
  minFlight: 5,
  /** He stays down this long, plus up to `jitter`, s. */
  seconds: 0.6,
  jitter: 0.5,
  /** After one ball has gone by he heeds no other for this long, s. */
  rest: 6,
  /** Chance he goes down: the drilled stand up to it better. */
  chance: {
    regular: 0.35,
    continental: 0.45,
    militia: 0.65,
    rifle: 0.55,
    unarmed: 0.9,
  } as Readonly<Record<Troop, number>>,
} as const;

/** E-15: skirmishers and men lying in wait look for a spot they can fire over. */
export const COVER = {
  /** Spots tried before the first one is taken as it is. */
  tries: 6,
  /** Only against an enemy inside this distance, m. */
  maxThreat: 150,
  /** With none in sight, fire is expected from this far ahead of the way the unit faces, m. */
  expected: 60,
  /** Men ordered together pick their spots over this many steps (the rays are spread). */
  stagger: 8,
  /** Eye height of the threat, and the kneeling man's muzzle and chest, over the ground, m. */
  threatEye: 1.5,
  muzzle: 0.95,
  chest: 0.75,
} as const;

/** E-15: how broken men scatter instead of running in ranks. */
export const ROUT = {
  /** Most a man's line of flight leans off straight away from the enemy, radians. */
  scatter: 0.5,
  /** The fastest man outruns the running pace by this share (none is slower). */
  pace: 0.25,
} as const;

/**
 * Arms by character when the data gives no loadout (actors have none). Officers, drummers,
 * sergeants with halberds and civilians are unarmed unless `npc.troop` says otherwise.
 */
const CHARACTER_ARMS: Readonly<Record<string, string>> = {
  'militia-man': 'militia-musket',
  'redcoat-light-infantry': 'brown-bess-short',
  'redcoat-grenadier': 'brown-bess-long',
  'redcoat-line-infantry': 'brown-bess-long',
};

/** The firearm an NPC carries, or null. */
export function npcFirearm(
  character: string,
  loadout: readonly string[] | undefined,
): FirearmItem | null {
  if (loadout) {
    for (const id of loadout) {
      const f = FIREARMS[id];
      if (f) return f;
    }
    return null;
  }
  const id = CHARACTER_ARMS[character];
  return id ? (FIREARMS[id] ?? null) : null;
}

/** Troop class: the data's `npc.troop`, else from side and kit. */
export function troopOf(
  side: Side,
  character: string,
  armed: boolean,
  troop: Troop | undefined,
): Troop {
  if (troop) return troop;
  if (!armed) return 'unarmed';
  if (character.includes('rifle')) return 'rifle';
  if (character.includes('continental')) return 'continental';
  if (side === 'british' || side === 'hessian' || side === 'french' || side === 'spanish')
    return 'regular';
  return 'militia';
}

/**
 * The side an NPC (or the player) counts as in a fight (ADR 0020 decision 10): its own side,
 * or for a Native actor, group or role with a `camp` the side that stands for that camp
 * (`crown` -> `british`, `against-crown` -> `patriot`, `neutral` -> `neutral`). A Native
 * without a camp stays `native`, which `enemies` and `hostile` leave out. Only the friend and
 * foe tests use it; colour, troop class and an officer's fall still read the data's side.
 */
/** The side enemies take the player's role to be on (`RoleDef.fights` over `side` and `camp`). */
export function roleFightingSide(role: {
  side: Side;
  camp?: NativeCamp | undefined;
  fights?: Side | undefined;
}): Side {
  return role.fights ?? fightingSide(role.side, role.camp);
}

export function fightingSide(side: Side, camp: NativeCamp | undefined): Side {
  if (side !== 'native' || camp === undefined) return side;
  if (camp === 'crown') return 'british';
  if (camp === 'against-crown') return 'patriot';
  return 'neutral';
}

/**
 * Sides that fight each other (pass fighting sides, `fightingSide`). Crown forces against the
 * rebels and their allies; civilians, neutrals and Native nations with no camp in the data
 * are nobody's target.
 */
export function enemies(a: Side, b: Side): boolean {
  const crown = a === 'british' || a === 'loyalist' || a === 'hessian';
  const rebel = a === 'patriot' || a === 'french' || a === 'spanish';
  if (crown) return b === 'patriot' || b === 'french' || b === 'spanish';
  if (rebel) return b === 'british' || b === 'loyalist' || b === 'hessian';
  return false;
}

/** Is this character an officer (row 39: his loss shakes the men near him)? */
export function isOfficer(character: string): boolean {
  return character.includes('officer');
}
