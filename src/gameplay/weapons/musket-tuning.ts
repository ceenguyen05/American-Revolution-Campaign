/**
 * Musket v1 numbers (E-07). Every value cites docs/research/weapons-and-tactics.md: "row n"
 * is the section 6.1 game-numbers table, "2.2" the reload stage table, "5.2" the smoke and
 * VFX table. Values marked G there are design estimates; tune them here, not in code.
 *
 * Pure data, no three.js or Rapier, so unit tests and the NPC firing code (E-11) share it.
 */
import type { Weather } from '../../missions/schema';

export type Difficulty = 'story' | 'standard' | 'veteran';

/** One step of the loading drill (2.2: game base column, real 15 s scaled x0.8). */
export interface ReloadStageDef {
  id: ReloadStageId;
  /** Seconds at Standard difficulty, before fouling or cold. */
  seconds: number;
  /**
   * Its result survives an interrupt (cock at half, cartridge in hand, pan shut, powder
   * down, ball seated). Stages without it are redone; a primed pan not yet shut spills.
   * The stage in progress when the interrupt comes is always lost.
   */
  keep: boolean;
}

export type ReloadStageId =
  | 'half-cock'
  | 'handle-cartridge'
  | 'prime'
  | 'shut-pan'
  | 'cast-about'
  | 'charge'
  | 'draw-rammer'
  | 'ram'
  | 'return-rammer'
  // Misfire remedies and lock care (1.4, 2.5, rows 15 and 16).
  | 'check-flint'
  | 'pick-vent'
  | 'change-flint'
  | 'draw-charge';

/**
 * Prime and load, R1 to R9 of 2.2 (9.8 s). R10 "make ready" (cock to full, 0.9 s) runs
 * when the player raises the piece or pulls the trigger at half cock, and R11 "aim and
 * fire" (1.3 s) is the player's own time: 9.8 + 0.9 + 1.3 = the 12.0 s game base (row 1).
 */
export const LOAD_STAGES: readonly ReloadStageDef[] = [
  { id: 'half-cock', seconds: 1.0, keep: true },
  { id: 'handle-cartridge', seconds: 1.4, keep: true },
  { id: 'prime', seconds: 1.0, keep: false },
  { id: 'shut-pan', seconds: 0.6, keep: true },
  { id: 'cast-about', seconds: 0.7, keep: false },
  { id: 'charge', seconds: 1.4, keep: true },
  { id: 'draw-rammer', seconds: 0.9, keep: false },
  { id: 'ram', seconds: 1.9, keep: false },
  { id: 'return-rammer', seconds: 0.9, keep: true },
];

export interface MusketTuning {
  // --- Reload (rows 1, 15; 2.2) -------------------------------------------------
  /** R10 make ready: piece to the shoulder, cock to full (2.2). */
  makeReadySeconds: number;
  /** Seconds added to "ram" once the barrel is fouled (2.2 R8: 1 to 3 s after about 10 shots). */
  ramFoulMin: number;
  ramFoulMax: number;
  /** Extra ram seconds per fouled shot past the threshold. */
  ramFoulPerShot: number;
  /** Reload multipliers by difficulty (row 1 / ADR 0005 s11: x0.85, x1.0, x1.2). */
  reloadScale: Record<Difficulty, number>;
  /**
   * E-21b: multiplier on the loading drill stages (`LOAD_STAGES`) only, not on make ready or
   * the lock remedies. 1 for a musket; the rifle's patched ball takes 3.17 (row 5).
   */
  drillScale: number;
  /** Remedies: half-cock and look at the flint after a failure to spark (G, 1.4). */
  checkFlintSeconds: number;
  /** Pick the vent (row 15: 4 s, resets fouling). */
  pickVentSeconds: number;
  /** Change the flint (row 16: 20 s). */
  changeFlintSeconds: number;
  /** Draw a charge that failed three times (1.4: "unloaded another way"; G 15 s). */
  drawChargeSeconds: number;
  /** Consecutive misfires on one charge before it must be drawn (1.4: three). */
  misfiresBeforeDraw: number;

  // --- Ignition (rows 11, 15 to 19; 5.2) ---------------------------------------
  /** Dry misfire per shot, clean piece, good flint (row 11 / ADR 0005: 2, 5, 8 percent). */
  misfireBase: Record<Difficulty, number>;
  /** Fouling: +1 point per shot after the tenth since cleaning, capped at +8 (row 15). */
  foulingFreeShots: number;
  foulingPerShot: number;
  foulingCap: number;
  /** Flint wear: after 30 shots +10 points until changed (row 16). */
  flintLifeShots: number;
  flintWornPenalty: number;
  /** Weather multipliers on the misfire chance (row 17). */
  weatherMultiplier: Record<Weather, number>;
  /** Wind multiplier (row 17: x1.2). */
  windMultiplier: number;
  /**
   * Wet powder (M4's trench; G): standing in water over the ankle soaks the cartridges. The damp
   * level (0 to 1) fills in `dampSeconds` of standing in it and dries in `drySeconds` on dry ground;
   * at full damp the weather multiplier grows by `dampMax` (a covered lock keeps `dampCovered` of
   * that). Deeper water fills it faster: `dampPerMetre` extra rate per metre of depth.
   */
  dampSeconds: number;
  drySeconds: number;
  dampMax: number;
  dampCovered: number;
  dampPerMetre: number;
  /** Cap on the total chance (row 17: 50 percent). */
  misfireCap: number;
  /** Misfire kinds (row 19): 55 flash in the pan, 35 failure to spark, 10 hangfire. */
  flashInPanShare: number;
  failToSparkShare: number;
  /** Hangfire delay range, s (G; 2.5, 5.2 "a pause before the shot"). */
  hangfireMin: number;
  hangfireMax: number;
  /** Pan flash to main charge, s (5.2: 0.05 to 0.1). */
  lockTime: number;

  // --- Ballistics (row 21; 1.2) ------------------------------------------------
  /** Muzzle speed, m/s (row 21: 400). */
  muzzleSpeed: number;
  /**
   * Speed-loss coefficients per metre (dv/ds = -k v): supersonic fitted to "2.5 m/s lost
   * per metre over the first 24 m" scaled to a 400 m/s start (400 -> about 340 at 24 m),
   * subsonic fitted so the ball is at 285 m/s at 100 m (row 21; 1.2 Graz MT).
   */
  dragSupersonic: number;
  dragSubsonic: number;
  /** Speeds the drag blends between, m/s (around the speed of sound, 343). */
  dragBlendLow: number;
  dragBlendHigh: number;
  /** Gravity on the ball, m/s² (real; the character uses its own game value). */
  gravity: number;
  /** Ball lifetime and range limits. */
  maxFlightSeconds: number;
  maxRange: number;
  /** Damage multiplier: 1.0 to 10 m, 0.42 at 100 m, exponential (row 29). */
  damageFullRange: number;
  damageAt100: number;

  // --- Aim cone, 1 sigma, milliradians (row 22) --------------------------------
  /** Player aimed, standing (row 22: 6 mrad at Standard). */
  coneAimedMrad: number;
  /** Difficulty multipliers (row 22: Story x0.6, Veteran x1.3). */
  coneScale: Record<Difficulty, number>;
  /** Braced or kneeling (row 22: x0.75); the player's crouch counts. */
  coneCrouch: number;
  /** Moving (row 22: x2). */
  coneMoving: number;
  /** Firing from inside a smoke bank (row 22: x1.5). */
  coneSmoke: number;
  /** Not raised to the shoulder (hip): not in the table (G, engine choice). */
  coneHip: number;
  /** In the air (G, engine choice). */
  coneAirborne: number;
  /** Speed above which the shooter counts as moving, m/s. */
  movingSpeed: number;

  // --- Feel --------------------------------------------------------------------
  /** Camera kick per shot, degrees (visual), and the aim climb that stays. */
  kickPitchDeg: number;
  kickRollDeg: number;
  climbPitchDeg: number;
  /** Seconds to raise the piece to the shoulder (aim pose blend). */
  raiseSeconds: number;
}

export const MUSKET_TUNING: Readonly<MusketTuning> = {
  makeReadySeconds: 0.9,
  ramFoulMin: 1,
  ramFoulMax: 3,
  ramFoulPerShot: 0.2,
  reloadScale: { story: 0.85, standard: 1, veteran: 1.2 },
  drillScale: 1,
  checkFlintSeconds: 1.0,
  pickVentSeconds: 4,
  changeFlintSeconds: 20,
  drawChargeSeconds: 15,
  misfiresBeforeDraw: 3,

  misfireBase: { story: 0.02, standard: 0.05, veteran: 0.08 },
  foulingFreeShots: 10,
  foulingPerShot: 0.01,
  foulingCap: 0.08,
  flintLifeShots: 30,
  flintWornPenalty: 0.1,
  weatherMultiplier: { clear: 1, overcast: 1, fog: 1.5, rain: 2, storm: 3, snow: 2.5 },
  windMultiplier: 1.2,
  dampSeconds: 240,
  drySeconds: 900,
  dampMax: 2.5,
  dampCovered: 0.4,
  dampPerMetre: 2,
  misfireCap: 0.5,
  flashInPanShare: 0.55,
  failToSparkShare: 0.35,
  hangfireMin: 0.3,
  hangfireMax: 1.0,
  lockTime: 0.07,

  muzzleSpeed: 400,
  dragSupersonic: 0.0066,
  dragSubsonic: 0.0023,
  dragBlendLow: 330,
  dragBlendHigh: 355,
  gravity: 9.81,
  maxFlightSeconds: 3,
  maxRange: 600,
  damageFullRange: 10,
  damageAt100: 0.42,

  coneAimedMrad: 6,
  coneScale: { story: 0.6, standard: 1, veteran: 1.3 },
  coneCrouch: 0.75,
  coneMoving: 2,
  coneSmoke: 1.5,
  coneHip: 2.5,
  coneAirborne: 3,
  movingSpeed: 0.5,

  kickPitchDeg: 4.5,
  kickRollDeg: 1.2,
  climbPitchDeg: 1.0,
  raiseSeconds: 0.25,
};

/** Firearm items the player can carry (ids from src/missions/data/registries.ts). */
export interface FirearmItem {
  id: string;
  label: string;
  /**
   * Cartridges at role start when `RoleDef.rounds` is omitted (row 40): militia 20 by law
   * (the box block holds 17 to 19, M12 sets 17), British 36 issued on 19 April.
   */
  defaultRounds: number;
  /** Barrel length, m, for the placeholder view model (1.1: Long Land 46 in, Short 42 in). */
  barrel: number;
  /** E-21b: `rifle` (a patched ball in a grooved barrel: slow to load, tight cone); default `musket`. */
  kind?: 'musket' | 'rifle';
  /** E-21b: bayonet fitting; a rifle has none (no thrust, no fixed-bayonet stance). Default true. */
  bayonet?: boolean;
  /**
   * E-21b: tuning the player's piece takes when it carries this item (over `MUSKET_TUNING`).
   * NPCs ignore it: their cones, misfires and cycles come from their troop class.
   */
  tuning?: Partial<MusketTuning>;
}

/**
 * The long rifle of Morgan's corps (M17; weapons-and-tactics.md 6.1 rows 5, 13, 22, 26): about
 * 32 s from empty to ready (the 9.8 s drill x 3.17, plus 0.9 s to cock; Standard), a 3 mrad
 * aimed cone (militia 6, regular 8 for NPCs), the usual 5 percent misfires, no bayonet. Accuracy
 * "to about 180 m" is the cone: 3 mrad is 0.54 m (1 sigma) at 180 m, so a standing aimed shot
 * still lands on a man there; at 100 m the ball is as fast as a musket's.
 */
export const LONG_RIFLE_TUNING: Readonly<Partial<MusketTuning>> = {
  drillScale: 3.17,
  coneAimedMrad: 3,
};

export const FIREARMS: Readonly<Record<string, FirearmItem>> = {
  'militia-musket': {
    id: 'militia-musket',
    label: 'Militia musket',
    defaultRounds: 20,
    barrel: 1.12,
  },
  'brown-bess-long': {
    id: 'brown-bess-long',
    label: 'Long Land Pattern musket',
    defaultRounds: 36,
    barrel: 1.17,
  },
  'brown-bess-short': {
    id: 'brown-bess-short',
    label: 'Short Land Pattern musket',
    defaultRounds: 36,
    barrel: 1.07,
  },
  // E-23: the Continental musket (French Charleville, imported from 1777; weapons-and-tactics.md
  // 1.6). Same drill as the British piece; the first-person gun is the `charleville` glb.
  'continental-musket': {
    id: 'continental-musket',
    label: 'Continental musket (Charleville)',
    defaultRounds: 36,
    barrel: 1.13,
  },
  // The trade gun of the Native fighters (M4, M5, M6, M16): a light smoothbore fusil of about .60,
  // a barrel near 1.05 m (42 in), no bayonet lug. A smoothbore like the musket, so it takes the
  // musket's drill and cone (an NPC's come from his troop class anyway); a shot pouch of about 18
  // balls for the playable Oneida scout. The first-person gun falls back to the militia piece.
  'trade-gun': {
    id: 'trade-gun',
    label: 'Trade gun',
    defaultRounds: 18,
    barrel: 1.05,
    bayonet: false,
  },
  'long-rifle': {
    id: 'long-rifle',
    label: 'Long rifle',
    defaultRounds: 24,
    barrel: 1.07,
    kind: 'rifle',
    bayonet: false,
    tuning: LONG_RIFLE_TUNING,
  },
};

/** The player's musket when a loadout names none (the slice's main roles are militia). */
export const DEFAULT_FIREARM = 'militia-musket';

/** E-30: data ids for a piece the table names differently (M23's French-pattern musket). */
const FIREARM_ALIASES: Readonly<Record<string, string>> = {
  'charleville-musket': 'continental-musket',
};

/** First firearm in a loadout, or null. */
export function firearmInLoadout(loadout: readonly string[]): FirearmItem | null {
  for (const id of loadout) {
    const item = FIREARMS[FIREARM_ALIASES[id] ?? id];
    if (item) return item;
  }
  return null;
}

/**
 * E-20: a role with no weapon: no firearm in the loadout and `rounds: 0` (a boatman with a
 * lantern, a woman with a bucket). An empty loadout is empty hands whatever `rounds` says (the
 * civilian roles of M7 to M9 list nothing and set no rounds). A role that lists items but no
 * known firearm id keeps the default piece unless its rounds are 0.
 */
export function roleIsArmed(role: { loadout: readonly string[]; rounds?: number }): boolean {
  if (role.loadout.length === 0) return false;
  return !(firearmInLoadout(role.loadout) === null && role.rounds === 0);
}

/** `MissionRuntime` default for roles without `rounds`: the main role's musket value. */
export function defaultRoundsFor(loadout: readonly string[]): number {
  return (firearmInLoadout(loadout) ?? (FIREARMS[DEFAULT_FIREARM] as FirearmItem)).defaultRounds;
}
