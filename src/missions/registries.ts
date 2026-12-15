/**
 * Name registries the validator checks mission data against (ADR 0006 ruling 1).
 * The behavior list is the contract between mission data and the engine's NPC behaviour: the engine
 * implements every name here, and names stay stable once shipped. Character, outfit and item
 * registries are filled by the art and engine pipelines as assets land; mounts and boats
 * default to the engine's profile id lists.
 */

/**
 * What a behavior's argument must name.
 * - `none`: no argument allowed
 * - `path`: a map path id
 * - `place`: a marker or zone id
 * - `zone` / `zone?`: a zone id, required / optional
 * - `place?`: a marker or zone id, optional (`surrender`)
 * - `target`: an actor id, a group id, or `player`
 */
export type BehaviorArg = 'none' | 'path' | 'place' | 'place?' | 'zone' | 'zone?' | 'target';

/** Engine behavior registry v1 (ADR 0005 §11), for the vertical slice; the last four added in A-05 from R-09. */
export const BEHAVIORS_V1: Readonly<Record<string, BehaviorArg>> = {
  idle: 'none',
  goto: 'place',
  patrol: 'path',
  ride: 'path',
  guard: 'zone',
  'stop-travellers': 'zone',
  follow: 'target',
  escort: 'target',
  flee: 'place',
  crowd: 'zone',
  panic: 'none',
  'line-hold': 'none',
  'line-advance': 'place',
  'column-march': 'path',
  retreat: 'path',
  skirmish: 'zone?',
  scripted: 'none',
  /** Platoon or subdivision firing in turn (1764 drill). */
  'volley-by-subdivision': 'none',
  /** Close with the bayonet toward a place. */
  'charge-bayonet': 'place',
  /** British open-order advance used in America (1775 onward). */
  'open-order-advance': 'place',
  /** Hold concealed in a zone and fire on contact (woodland fighting). */
  'ambush-from-cover': 'zone',
  /**
   * E-21a (M15, M17): put the arms down and give up. The men stop firing, drop the piece,
   * stand with hands raised and are nobody's target (S-34); with a place they march there
   * first. Counts as leaving the unit's strength, never as a kill or a loss.
   */
  surrender: 'place?',
  /**
   * E-21b (M24): stand in formation with the arms presented, a salute held until another
   * order. The men fire at nobody and keep their places (a unit re-forms into a line where
   * it stands, as `line-hold` does); dressed rigs show the present-arms clip when art has it.
   */
  'present-arms': 'none',
  /**
   * E-31 (M20): a man goes down with the heat and lies on the ground. He stands still and
   * never fires; dressed rigs play the collapse clip once and then the lying loop. A later behavior stands him up again. No costume or group cue: it is one plain pose.
   */
  'collapse-heat': 'none',
  /**
   * E-19 (M15, M19): serve the nearest field gun: sponge, load and ram, prime and point, fire,
   * run up, about every 25 s, until another order. A group takes the gun within 14 m of its men
   * (and one more per further full crew); it fires blank of ball: sound, smoke and recoil only.
   */
  'gun-drill': 'none',
};

/**
 * Boat profile ids the engine ships (ADR 0015), the ids of `BOAT_PROFILES` in
 * src/gameplay/boat/boat-profiles.ts. That table is typed over this list, so the two cannot
 * drift apart: adding a profile there without its id here fails the typecheck.
 */
export const BOAT_PROFILE_IDS = ['skiff-m10', 'troop-boat-m14', 'durham-m15'] as const;
export type BoatProfileId = (typeof BOAT_PROFILE_IDS)[number];
/** The profile a `boat` action boards without `profile` (ADR 0015). */
export const DEFAULT_BOAT_PROFILE_ID: BoatProfileId = 'skiff-m10';

/**
 * Horse profile ids the engine ships (ADR 0018), the ids of `HORSE_PROFILES` in
 * src/gameplay/horse/horse-profiles.ts. That table is typed over this list, so the two cannot
 * drift apart. The default for `MissionRegistries.mounts`.
 */
export const HORSE_PROFILE_IDS = ['horse-bay', 'horse-saddle', 'horse-officer'] as const;
export type HorseProfileId = (typeof HORSE_PROFILE_IDS)[number];
/** The horse a placement falls back to for an unknown id (logged). */
export const DEFAULT_HORSE_PROFILE_ID: HorseProfileId = 'horse-bay';

export interface MissionRegistries {
  /** Defaults to BEHAVIORS_V1. */
  behaviors?: Readonly<Record<string, BehaviorArg>>;
  /** When a list is given, every id of that kind must be in it. Omitted = not checked yet. */
  characters?: readonly string[];
  outfits?: readonly string[];
  items?: readonly string[];
  /** Mount ids for roles, actors and `horse` actions; defaults to HORSE_PROFILE_IDS (always checked). */
  mounts?: readonly string[];
  sounds?: readonly string[];
  /** Boat profile ids for `boat` actions; defaults to BOAT_PROFILE_IDS (always checked). */
  boats?: readonly string[];
}
