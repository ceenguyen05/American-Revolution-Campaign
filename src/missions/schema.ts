/**
 * Mission schema v3. Missions, objectives and choice graphs are data, never engine code.
 * See docs/decisions/0003-mission-schema.md for the rationale and conventions.
 *
 * Coordinates: map-local meters, origin at the map centre, +x east, +y up, -z north
 * (three.js convention: the default camera looks down -z).
 */

export const MISSION_SCHEMA_VERSION = 3 as const;

/** Stage id of the mission's first map (`MissionDef.map`). */
export const START_STAGE = 'start' as const;
/** Segment id that returns the player to the mission's main role. */
export const MAIN_ROLE = 'main' as const;

export type Act = 1 | 2 | 3 | 4 | 5 | 6;
export type Grade = 'S' | 'A' | 'B' | 'C' | 'D';
export type Side =
  | 'patriot'
  | 'british'
  | 'loyalist'
  | 'hessian'
  | 'french'
  | 'spanish'
  | 'native'
  | 'civilian'
  | 'neutral';
/**
 * E-18 (ADR 0020 decision 10): which camp a Native actor, group or role fights in. The engine
 * has two camps: the Crown (`british`, `loyalist`, `hessian`) and those fighting it
 * (`patriot`, `french`, `spanish`). `crown` fights beside the Crown; `against-crown` fights
 * the Crown, beside the French or the Americans or on its own account (Edge Hill, 1763);
 * `neutral` stands apart and is nobody's target.
 * Without a camp a Native NPC is nobody's target and targets nobody (as before E-18).
 */
export type NativeCamp = 'crown' | 'against-crown' | 'neutral';
export const NATIVE_CAMPS: readonly NativeCamp[] = ['crown', 'against-crown', 'neutral'];
export type Weather = 'clear' | 'overcast' | 'fog' | 'rain' | 'storm' | 'snow';
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
/**
 * Emotion tag on a caption line; drives facial animation (no audio).
 * Names match the face presets in assets-src/pipelines/specs/morph-contract.json (ADR 0012).
 */
export type Tone =
  | 'neutral'
  | 'warm'
  | 'happy'
  | 'sad'
  | 'angry'
  | 'afraid'
  | 'surprised'
  | 'determined'
  | 'contempt'
  | 'pain'
  | 'exhausted';
/** How a line is delivered: changes caption styling and mouth size, not the emotion. */
export type Delivery = 'normal' | 'whisper' | 'shout';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}
/**
 * Spawn height rule (v2): positions snap down to the first walkable surface below them
 * (terrain or static mesh, ray from 500 m), so designers can leave y at 0. Set `absoluteY`
 * for interiors, ships and roofs, where y is used as written.
 */
export interface Transform {
  position: Vec3;
  /** Heading in degrees, 0 = north (-z), clockwise. */
  headingDeg?: number;
  absoluteY?: boolean;
}

export interface SourceRef {
  title: string;
  url: string;
}

// ---------------------------------------------------------------------------
// Conditions and actions (the scripting vocabulary)
// ---------------------------------------------------------------------------

export type ObjectiveState = 'hidden' | 'active' | 'complete' | 'failed';
export type FlagValue = boolean | number | string;

export type Condition =
  | { kind: 'flag'; flag: string; equals?: FlagValue }
  | { kind: 'objective'; objective: string; state: ObjectiveState }
  | { kind: 'choice'; node: string; option: string }
  /** `who`: 'player' (default), an actor id, or a group id (true while any member is inside). */
  | { kind: 'inZone'; zone: string; who?: string }
  | { kind: 'actorDead'; actor: string }
  | { kind: 'groupDefeated'; group: string; fraction?: number }
  | { kind: 'timerElapsed'; timer: string }
  | { kind: 'dialogueDone'; dialogue: string }
  | { kind: 'interact'; target: string }
  | { kind: 'playerDead' }
  | { kind: 'playerMounted'; mounted: boolean }
  | { kind: 'detected' }
  /** True once the player has fired a weapon in this mission (ADR 0012 S-15). */
  | { kind: 'playerFired' }
  /** True while the player's cartridge count (current role) is at most `rounds` (ADR 0012 S-27). */
  | { kind: 'ammoAtMost'; rounds: number }
  /** True when a numeric flag is at least `value`; an unset or non-numeric flag counts as 0 (ADR 0012 S-37). */
  | { kind: 'flagAtLeast'; flag: string; value: number }
  /** True while the player is aboard a boat and holding low (ADR 0015). */
  | { kind: 'boatLow' }
  /** E-20: true once the boat has shipped enough water to swamp (until the next boarding). */
  | { kind: 'boatSwamped' }
  /** E-20: true while at least `load` men are aboard the boat (a whole number, 1 or more). */
  | { kind: 'boatLoadAtLeast'; load: number }
  /** E-20: true while the player's lantern is lit (aboard a boat or ashore). */
  | { kind: 'lanternLit' }
  /**
   * True once a mission stat has reached `atLeast` (a whole number, 1 or more), e.g. two
   * horse falls as `{ kind: 'stat', stat: 'losses', atLeast: 2 }` (ADR 0018).
   */
  | { kind: 'stat'; stat: MissionStatName; atLeast: number }
  /**
   * E-11a: true while an NPC has the player spotted (its detection meter is full and it is
   * challenging). `by` is an actor id or a group id (any member); omitted = any NPC. Live,
   * like `inZone`: it goes false when the challenge ends. A spot does not add to the
   * `detections` stat on its own; data that counts it adds `addDetection` (ADR 0012 S-37).
   */
  | { kind: 'spotted'; by?: string }
  /**
   * E-21b: a mission meter (`MissionDef.meters`) is at or above `atLeast` and/or at or below
   * `atMost` (both when both are given). Meters run 0 to 1 and are live, like `inZone`.
   */
  | { kind: 'meter'; meter: string; atLeast?: number; atMost?: number }
  | { kind: 'all'; of: Condition[] }
  | { kind: 'any'; of: Condition[] }
  | { kind: 'not'; of: Condition };

export type Action =
  | { do: 'setFlag'; flag: string; value: FlagValue }
  | { do: 'setObjective'; objective: string; state: ObjectiveState }
  | { do: 'startChoice'; node: string }
  | { do: 'playDialogue'; dialogue: string }
  | { do: 'spawnGroup'; group: string }
  | { do: 'despawnGroup'; group: string }
  /** `behavior` is `name` or `name:arg` (see BehaviorRef and src/missions/registries.ts). */
  | { do: 'setBehavior'; target: string; behavior: string }
  | { do: 'setAlertness'; level: 0 | 1 | 2 | 3 }
  | { do: 'showMarker'; marker: string }
  | { do: 'hideMarker'; marker: string }
  | { do: 'startTimer'; timer: string; seconds: number }
  | { do: 'cancelTimer'; timer: string }
  | { do: 'checkpoint'; checkpoint: string }
  | { do: 'cutscene'; cutscene: string }
  | { do: 'endMission'; outcome: string }
  /** Mid-mission weather or time-of-day change, blended over `transitionSeconds`. */
  | { do: 'setEnvironment'; weather?: Weather; hour?: number; transitionSeconds: number }
  /** The water surface rises or falls to `level` (metres) over `transitionSeconds`: a trench filling in the rain. */
  | { do: 'setWater'; level: number; transitionSeconds: number; body?: string }
  /** The player's powder and lock are kept dry (`true`: under the coat) or not; it eases wet-powder misfires. */
  | { do: 'powderDry'; dry: boolean }
  /** v3: hand off to another stage (its map loads; shows its card if it has one). */
  | { do: 'enterStage'; stage: string }
  /**
   * v3: switch to a role segment, or back to the main role with `MAIN_ROLE`. Shows the segment card.
   * E-20: with `freeze: true` every man in the world now, except the cast the script spawned in
   * the same list before it, is set aside exactly as he stands while the segment plays (he is
   * out of the world: no body, no fire, no zone report). The next `switchRole` without
   * `freeze` (the return to `MAIN_ROLE`, or a later segment) brings them back where they were.
   */
  | { do: 'switchRole'; segment: string; freeze?: boolean }
  /** Sound cue from the audio registry; `at` is a marker or zone id (positional), else non-positional (ADR 0012 S-15). */
  | { do: 'playSound'; sound: string; at?: string; loop?: boolean }
  /** Ends a `playSound` with `loop: true` (an ambient bed: fire, ford, crowd, ship timbers). */
  | { do: 'stopSound'; sound: string }
  /**
   * Scripted wound or death of an actor, or `count` members of a group (default 1).
   * Scripted casualties do not count toward `losses` (ADR 0012 S-16), unless `asLoss` is set:
   * a death the player's own choice caused (a hesitation, say) adds 1, or `count`, to `losses`
   * (ADR 0012 S-49). `asLoss` needs `state: 'dead'`.
   */
  | {
      do: 'casualty';
      target: string;
      state: 'wounded' | 'dead';
      count?: number;
      asLoss?: boolean;
      /**
       * E-27: what becomes of the horse when the casualty is mounted (an actor or group
       * with a `mount`): `runs` (default) the rider falls and the horse gallops off
       * riderless, `stays` it stands where it was, `killed` it falls with him. Ignored for
       * a man on foot.
       */
      horse?: 'runs' | 'stays' | 'killed';
    }
  /**
   * A date and place card mid-mission, with an optional short line under it (ADR 0012 S-32).
   * It holds like a stage card: the mission clock stops and the rest of the list waits.
   */
  | { do: 'showCard'; card: CardDef; text?: string; seconds?: number }
  /** Adds `by` to a numeric flag (a counter); an unset or non-numeric flag counts as 0 (ADR 0012 S-37). */
  | { do: 'addFlag'; flag: string; by: number }
  /** A scripted detection (a hail, a challenge): adds 1 to the `detections` stat (ADR 0012 S-37). */
  | { do: 'addDetection' }
  /**
   * The player's boat (ADR 0015). With `route` (a path id) the player boards at the route's
   * start, in `profile` (default `skiff-m10`), rowing `gear` if given (default rest). With
   * only `gear` the rowing order changes while the player is aboard. With `leave: true` the
   * player goes ashore at the route's end. `leave` never goes with `route`, and `profile`
   * only with `route`. E-20: `crew` and `passengers` (boarding only) put NPCs in the moving
   * boat, `load` and `limit` change what it carries and how fast it may go, and `lantern`
   * lights or puts out the player's lantern.
   */
  | ({ do: 'boat' } & BoatOrder)
  /**
   * The player's horse (ADR 0018). `{ mount, at }` places a riderless `mount` horse at a
   * marker or zone (E mounts it); `{ mount, ride: true }` seats the player on one where
   * they stand; `{ mount }` alone leaves one waiting beside the player. `{ dismount: true }`
   * steps the player down (the horse stays). `at` and `ride` never go together.
   */
  | ({ do: 'horse' } & HorseOrder)
  /**
   * A paired walk (ADR 0020 decisions 11 to 13). `assist`: `actor` is the wounded man and
   * `with` his one helper. `carry`: `actor` is the body and `with` the two bearers, the man at
   * the shoulders first, then the man at the feet. Members of `with` are actor ids or
   * `'player'`. While the player is in a pair the pair caps the player's pace. A new pair
   * that names a member of an older one ends the older one. An explicit pair wins over the
   * S-20 rule (a wounded actor told `follow:player` walks assisted beside the player).
   */
  | ({ do: 'pair' } & PairOrder)
  /** Ends the pair `actor` is in (any member: the wounded man, the body, a bearer, or `'player'`). */
  | { do: 'unpair'; actor: string }
  /**
   * The player's weapon locks (E-21a; ADR 0003 and ADR 0026 item 2). Each field is optional
   * and changes only itself; the locks stay in force until another `weaponLock` changes them
   * (a role switch does not clear them). `reload: true` refuses any press that would load a
   * cartridge (a piece with nothing in the barrel stays empty; re-priming a misfire is still
   * allowed). `fire: true` refuses every trigger pull. `fireBelowAlertness: n` refuses
   * trigger pulls while the mission's alertness is under `n` (0 clears it): at night the
   * march keeps its fire until the army is ordered to open it. A refused press shows as
   * `weapon.blocked` and no `shotFired` is sent, so a locked shot never counts.
   */
  | ({ do: 'weaponLock' } & WeaponLockOrder)
  /**
   * E-21b: brings in an actor that starts hidden (`ActorDef.initial: false`): Old Smoke and
   * Cornplanter in cover until the ambush (M16), Washington and his suite (M24). Nothing of
   * a hidden actor exists in the world: no body, no sight lines, no target, no zone facts.
   */
  | { do: 'spawnActor'; actor: string }
  /** E-21b: takes an actor out of the world again (no death, no loss, no event but zone exits). */
  | { do: 'despawnActor'; actor: string }
  /**
   * E-21b: per-group hold fire (M16 coat ruse, M23 columns). `target` is an actor, a group or
   * a part of a group (`g-id#2`, `g-id#0-3`). While held, those men never present or fire a
   * musket (whatever the alertness or their behaviour); they still march, charge and thrust.
   * `on` defaults to true; `on: false` lifts it.
   */
  | { do: 'holdFire'; target: string; on?: boolean }
  /** E-21b: sets, nudges or re-rates a mission meter (see `MeterOrder`). */
  | ({ do: 'meter' } & MeterOrder);

/** What a `meter` action asks for (the action without `do`); give at least one field. */
export interface MeterOrder {
  meter: string;
  /** Sets the value now (0 to 1). */
  set?: number;
  /** Adds to the value now (clamped to 0 to 1). */
  add?: number;
  /** New rate, per second of mission clock, until another `rate` (negative = recovering). */
  rate?: number;
}

/**
 * E-21b: a 0 to 1 gauge the mission clock moves (heat, thirst, fatigue; M19). It rises at
 * `rate` per second while the mission clock runs (it stands still behind a choice card, a
 * cutscene or a pause); `meter` actions set or re-rate it (a spring: `set 0`; shade:
 * `rate -0.01`), and `meter` conditions read it. It is saved in checkpoints and shown on the
 * HUD through `MissionUi.setMeter`. It never enters the grade and never fails the mission by
 * itself: a trigger or fail condition on a `meter` condition does that.
 */
export interface MeterDef {
  id: string;
  /** Player-visible name ("Thirst"). */
  label: string;
  /** Value at mission start (default 0). */
  start?: number;
  /** Rate at mission start, per second (default 0). */
  rate?: number;
}

/** What a `weaponLock` action asks for (the action without `do`). */
export interface WeaponLockOrder {
  reload?: boolean;
  fire?: boolean;
  fireBelowAlertness?: 0 | 1 | 2 | 3;
}

/** Pair kinds a `pair` action can make (ADR 0020 decision 11). */
export type PairKind = 'assist' | 'carry';
export const PAIR_KINDS: readonly PairKind[] = ['assist', 'carry'];
/** How many members `with` holds for each kind: one helper, or two bearers. */
export const PAIR_WITH_COUNT: Readonly<Record<PairKind, number>> = { assist: 1, carry: 2 };

/** What a `pair` action asks for (the action without `do`). */
export interface PairOrder {
  kind: PairKind;
  /** The wounded man (assist) or the body (carry): an actor id. */
  actor: string;
  /** The helper (assist) or the bearers, shoulders then feet (carry): actor ids or `'player'`. */
  with: readonly string[];
}

/** Mission stats a `stat` condition can read (ADR 0018; the runtime's `MissionStats`). */
export type MissionStatName = 'losses' | 'detections' | 'shotsFired' | 'shotsHit';
export const MISSION_STAT_NAMES: readonly MissionStatName[] = [
  'losses',
  'detections',
  'shotsFired',
  'shotsHit',
];

/** A `horse` action that places a horse or seats the player (ADR 0018). */
export interface HorsePlaceOrder {
  /** Mount id (mounts registry, default `HORSE_PROFILE_IDS`). */
  mount: string;
  /** Marker or zone id the riderless horse stands at. */
  at?: string;
  /** Seat the player on it where they stand. */
  ride?: boolean;
  dismount?: never;
}

/** A `horse` action that steps the player down (ADR 0018). */
export interface HorseDismountOrder {
  dismount: true;
  mount?: never;
  at?: never;
  ride?: never;
}

/** What a `horse` action asks for (the action without `do`). */
export type HorseOrder = HorsePlaceOrder | HorseDismountOrder;

/** Rowing orders, slowest astern to fastest (ADR 0015). */
export type BoatGear = 'back' | 'rest' | 'slow' | 'steady' | 'hard';
export const BOAT_GEARS: readonly BoatGear[] = ['back', 'rest', 'slow', 'steady', 'hard'];

/** What a `boat` action asks for (the action without `do`). */
export interface BoatOrder {
  route?: string;
  profile?: string;
  gear?: BoatGear;
  leave?: boolean;
  /**
   * E-20 (boarding only, with `route`): actor ids that row. Each takes an oar seat and rides
   * the moving hull until `leave`, when he steps ashore beside the player.
   */
  crew?: string[];
  /**
   * E-20 (boarding only): actor ids or group ids that ride as passengers, seated on the floor.
   * Members that spawn after the boarding join as they appear.
   */
  passengers?: string[];
  /**
   * E-20: men aboard besides crew and player, for freeboard and swamping. With a boarding it
   * sets the load; alone it changes it while aboard. Omitted: the passengers actually seated.
   */
  load?: number;
  /**
   * E-20: the fastest gear the boat may be rowed in (ice, shallows): the order and the hard key
   * are cut to it. With a boarding or alone while aboard; `hard` lifts the limit.
   */
  limit?: BoatGear;
  /** E-20: light (true) or put out (false) the player's lantern; needs no boarding. */
  lantern?: boolean;
}

export interface TriggerDef {
  id: string;
  when: Condition;
  /** Fire once (default) or every time the condition becomes true. */
  repeat?: boolean;
  do: Action[];
}

// ---------------------------------------------------------------------------
// Cast, world, dialogue
// ---------------------------------------------------------------------------

export interface RoleDef {
  /** Display title, e.g. "Paul Revere, silversmith and express rider". */
  title: string;
  /** Key into docs/research/people.md when the role is a real person. */
  historicalFigure?: string;
  /** Historical figures keep their real sex; generic roles offer a choice. */
  sex: 'male' | 'female' | 'choice';
  side: Side;
  /** E-18: the camp a Native role fights in (`side: 'native'` only; ADR 0020 decision 10). */
  camp?: NativeCamp;
  /**
   * The side enemies take this role to be on. Omitted: `side` (a `civilian` is nobody's target, as in
   * M7 to M9). M6's wagon driver sets `'british'`: a civilian riding with the convoy, shot at like
   * the soldiers beside him.
   */
  fights?: Side;
  outfit: string;
  loadout: string[];
  /** Cartridges carried at role start; omitted = the musket's default from the item registry (ADR 0012 S-27). */
  rounds?: number;
  /**
   * E-21a: start the role with the musket empty (the cartridges stay in the box and
   * `rounds` is unchanged); `false` is the only value that does anything, omitted or `true`
   * is the usual loaded piece. Applies at mission start and at every role switch. A
   * `weaponLock` with `reload: true` keeps it empty, e.g. Hamilton's "unloaded arms" (M23).
   */
  loaded?: boolean;
  mount?: string;
}

/** E-11a: walking or riding pace of an NPC on a route (m/s in src/gameplay/npc). */
export type NpcPace = 'slow' | 'quick' | 'run' | 'walk' | 'trot' | 'canter' | 'gallop';
export const NPC_PACES: readonly NpcPace[] = [
  'slow',
  'quick',
  'run',
  'walk',
  'trot',
  'canter',
  'gallop',
];

/**
 * E-11a: per-actor or per-group NPC tuning; every field is optional and the engine has a
 * default for each behavior (a foot patrol sees 25 m in a 40 degree half angle).
 */
export interface NpcTuningDef {
  /** Sight range in full light, m (1 to 200). Night, crouching and stillness shorten it. */
  sight?: number;
  /** Half angle of the vision cone, degrees (5 to 180). */
  fovDeg?: number;
  /** Pace on a route: foot `slow` / `quick` / `run`, mounted `walk` / `trot` / `canter` / `gallop`. */
  pace?: NpcPace;
  /** Seconds a patrol stands at each route point (0 to 120). */
  pause?: number;
  /** Carries a lit lantern: lights the ground around it (the player is easier to see there). */
  lantern?: boolean;
  /**
   * E-11b: troop class for fire rate, aim, misfires, fire range and morale (engine default
   * from side and kit: Crown and French regulars `regular`, others `militia`, no firearm
   * `unarmed`). Setting a class on an unarmed actor arms him.
   */
  troop?: NpcTroop;
  /** E-11b: opens fire at this range, m (5 to 300); e.g. a held fire to 30 m (WT row 34). */
  fireAt?: number;
  /** E-11b: share of the group lost at which it breaks (0.05 to 1; WT row 39). */
  breakAt?: number;
}

/** E-11b: NPC troop classes (weapons-and-tactics.md section 6.1). */
export type NpcTroop = 'regular' | 'continental' | 'militia' | 'rifle' | 'unarmed';
export const NPC_TROOPS: readonly NpcTroop[] = [
  'regular',
  'continental',
  'militia',
  'rifle',
  'unarmed',
];

export interface ActorDef {
  id: string;
  name: string;
  /** Character asset or archetype id (art pipeline). */
  character: string;
  side: Side;
  /** E-18: the camp a Native actor fights in (`side: 'native'` only; ADR 0020 decision 10). */
  camp?: NativeCamp;
  spawn: Transform;
  /** `name` or `name:arg`. */
  behavior: string;
  /** If true, the engine keeps this actor alive in play; only a scripted `casualty` can kill it (ADR 0012 S-38). */
  essential?: boolean;
  historicalFigure?: string;
  /** Mount id (mounts registry) for a mounted NPC; the engine seats the actor on it (ADR 0012 S-19). */
  mount?: string;
  /** If true, this actor's death in play adds 1 to `losses` (default false, ADR 0012 S-17). */
  countsAsLoss?: boolean;
  /** v3: stage this actor lives in (default `START_STAGE`). */
  stage?: string;
  /** E-11a: sight, pace, pauses and lantern for this actor (engine defaults otherwise). */
  npc?: NpcTuningDef;
  /**
   * E-21b: spawned at mission start (default true). `false` keeps the actor out of the world
   * until a `spawnActor` action (nothing of it can be seen, heard or shot before that).
   */
  initial?: boolean;
}

export interface GroupDef {
  id: string;
  side: Side;
  /**
   * E-18: the camp a Native group fights in (`side: 'native'` only; ADR 0020 decision 10),
   * e.g. at Oriskany the Oneida `against-crown`, the Seneca and Mohawk `crown`.
   */
  camp?: NativeCamp;
  /** Unit or crowd description, e.g. "10th Foot, light company". */
  unit: string;
  /** Character archetype id every member spawns as (art pipeline registry). */
  character: string;
  /** Item ids each member carries (engine registry). */
  loadout?: string[];
  count: number;
  /**
   * `ring` (E-21b, M16 circle): the members stand evenly on a circle around the spawn point,
   * each facing outward; `line-hold` keeps them there and they fight every way at once.
   */
  formation: GroupFormation;
  /** If true, each member killed in play adds 1 to `losses` (default false, ADR 0012 S-17). */
  countsAsLoss?: boolean;
  spawn: Transform;
  /** `name` or `name:arg`. */
  behavior: string;
  /** Spawned at mission start (default true) or later via spawnGroup. */
  initial?: boolean;
  /** v3: stage this group lives in (default `START_STAGE`). */
  stage?: string;
  /** E-11a: sight, pace, pauses and lantern for every member (engine defaults otherwise). */
  npc?: NpcTuningDef;
  /**
   * E-21b: every member rides this mount (mounts registry; M20 dragoons, Armand's horsemen).
   * Mounted men keep wider spacing and use mounted paces; the horse mesh is the NPC horse.
   */
  mount?: string;
  /**
   * E-21b: character ids the members are drawn from instead of the one `character` (mixed
   * ages and families in a queue or crowd, M24). Each member takes one id by a seeded draw
   * from the group id, so the mix is the same every run; repeat an id to weight it. The
   * first id should also be `character`, the group's fallback look.
   */
  characters?: string[];
}

export type GroupFormation = 'line' | 'column' | 'skirmish' | 'crowd' | 'patrol' | 'ring';
export const GROUP_FORMATIONS: readonly GroupFormation[] = [
  'line',
  'column',
  'skirmish',
  'crowd',
  'patrol',
  'ring',
];

/** `g-id#n` or `g-id#a-b`: one man or a run of men of a group, in member order (E-21b). */
export interface MemberSelector {
  group: string;
  from: number;
  to: number;
}

/** Parses `g-id#n` / `g-id#a-b` (inclusive), or null for any other target string. */
export function parseMemberSelector(target: string): MemberSelector | null {
  const m = /^(.+)#(\d+)(?:-(\d+))?$/.exec(target);
  if (!m) return null;
  const from = Number(m[2]);
  return { group: m[1] as string, from, to: m[3] === undefined ? from : Number(m[3]) };
}

export type ZoneShape =
  | { shape: 'circle'; center: Vec3; radius: number }
  | { shape: 'box'; center: Vec3; size: Vec3; headingDeg?: number }
  | { shape: 'polygon'; points: Array<{ x: number; z: number }>; minY?: number; maxY?: number };

export type ZoneDef = {
  id: string;
  label?: string;
  /**
   * Ground under a horse, 0 firm to 1 deep mud or clay (ADR 0018). The engine lays it as a
   * bad-ground patch (horses slow, stumble and can fall); omitted = the terrain's own.
   */
  footing?: number;
} & ZoneShape;

export interface MarkerDef {
  id: string;
  label: string;
  /** A zone id or a fixed position. */
  at: string | Vec3;
  /** Show on the compass (default true). */
  compass?: boolean;
  /** Use `at.y` as written instead of snapping to the ground (fixed positions only). */
  absoluteY?: boolean;
  /** Set on markers that are people: the compass draws a circle (friend) or a triangle (foe). */
  side?: 'friend' | 'foe';
}

/** Lateral corridor half-width of a boat route when `PathDef.corridor` is omitted, m (ADR 0015). */
export const DEFAULT_CORRIDOR = 20;

/** A route for patrols, riders, columns and boats. Points follow the spawn height rule. */
export interface PathDef {
  id: string;
  points: Vec3[];
  /** Patrol back to the first point after the last (default false). */
  loop?: boolean;
  absoluteY?: boolean;
  /**
   * Boat routes: how far the boat may steer either side of the line, m (default
   * `DEFAULT_CORRIDOR`, ADR 0015). Ignored by walkers and riders.
   */
  corridor?: number;
}

export interface MapDef {
  /**
   * Location set pack id, `set-NN-<place>` (ADR 0012 S-50). The mission's own unique pack has the
   * mission id and is always loaded with it, so it is not named here.
   */
  pack: string;
  /** Terrain crop id, `<set pack id>-m<N>` (ADR 0012 S-50), e.g. `set-05-lexington-m2`. */
  terrain: string;
  /** Playable extent in meters [east-west, north-south]. 0.5–1 km² core per ADR 0007. */
  sizeMeters: [number, number];
  spawn: Transform;
  zones: ZoneDef[];
  markers: MarkerDef[];
  paths: PathDef[];
  /**
   * v3: a bounded space (ship deck, interior, cutscene stage). Exempt from the 0.25 km²
   * lower size warning (ADR 0011 R-C); the 1.5 km² upper warning still applies.
   */
  bounded?: boolean;
}

export interface EnvironmentDef {
  /** Local solar time at mission start, 0–24. */
  startHour: number;
  weather: Weather;
  season: Season;
  /** Game-time multiplier (compressed travel). 1 = real time. */
  timeScale?: number;
}

export interface CaptionLine {
  /** Actor id, 'player', or 'narrator'. */
  speaker: string;
  text: string;
  tone?: Tone;
  /** Default 'normal'. */
  delivery?: Delivery;
  /** Optional fixed duration; otherwise derived from text length and caption speed. */
  durationMs?: number;
  /** Set when the wording is attested in a source. */
  attested?: SourceRef;
  /**
   * E-18 (ADR 0023 decision 2): whom the line is spoken to, an actor id or 'player'. The
   * speaker's eyes go to the listener; without it, the last other speaker of the past 10 s.
   */
  to?: string;
}

export interface CameraShot {
  /** Marker/zone id or position the camera starts at. */
  from: string | Vec3;
  lookAt: string | Vec3;
  seconds: number;
  to?: string | Vec3;
}

/** A sound played during a cutscene, `at` seconds after it starts (ADR 0012 S-52). */
export interface CutsceneCue {
  at: number;
  /** Id from the audio registry; non-positional. */
  sound: string;
}

export interface CutsceneDef {
  id: string;
  shots: CameraShot[];
  dialogue?: string;
  /** v3: sounds timed from the cutscene start (alarm guns, bells, distant shots). */
  cues?: CutsceneCue[];
}

// ---------------------------------------------------------------------------
// Objectives, choices, outcomes, grading
// ---------------------------------------------------------------------------

export interface ObjectiveDef {
  id: string;
  text: string;
  kind: 'primary' | 'optional';
  /** Active at mission start (default false: activated by an action). */
  initiallyActive?: boolean;
  marker?: string;
  completeWhen?: Condition;
  failWhen?: Condition;
  onComplete?: Action[];
  onFail?: Action[];
}

export type ChoiceTone = 'heroic' | 'neutral' | 'dark';

export interface ChoiceOptionDef {
  id: string;
  /** Card label, short and active: "Ride hard for the Medford road". */
  label: string;
  detail?: string;
  tone: ChoiceTone;
  /** True if this is what actually happened. */
  historical?: boolean;
  /** Contribution to the choices grade metric, -1 (worst) … +1 (best). */
  gradeWeight: number;
  /** End-of-mission summary of what this choice led to. */
  summary: string;
  do: Action[];
}

export interface ChoiceNodeDef {
  id: string;
  prompt: string;
  speaker?: string;
  /** Per-node override of the player's timer setting (seconds). */
  timerSeconds?: number;
  options: ChoiceOptionDef[];
  /** Fires when the timer runs out. */
  hesitate: {
    summary: string;
    gradeWeight: number;
    do: Action[];
  };
}

/** pass = mission complete; fail = ordinary failure; whatif = a failed alternate-history ending that still counts as a discovered branch. */
export type OutcomeKind = 'pass' | 'fail' | 'whatif';

export interface OutcomeDef {
  id: string;
  kind: OutcomeKind;
  title: string;
  summary: string;
  /** Optional ceiling on the grade for this ending (pass only). */
  gradeCap?: Grade;
}

export interface FailConditionDef {
  id: string;
  when: Condition;
  outcome: string;
  /** Shown on the fail screen. */
  message: string;
}

export interface CheckpointDef {
  id: string;
  label: string;
}

export type GradeMetric =
  | { metric: 'objectives'; weight: number }
  | { metric: 'optional'; weight: number }
  | { metric: 'choices'; weight: number }
  | { metric: 'time'; weight: number; parSeconds: number; maxSeconds: number }
  | { metric: 'accuracy'; weight: number }
  | { metric: 'stealth'; weight: number; maxDetections: number }
  | { metric: 'casualties'; weight: number; maxLosses: number };

export interface GradingDef {
  metrics: GradeMetric[];
  /** Minimum score (0–100) for each grade; anything lower is D. */
  thresholds: { S: number; A: number; B: number; C: number };
}

export interface HistoryNotesDef {
  whatHappened: string;
  dramatized: string[];
  /**
   * Optional "honest limits": what the sources cannot settle or what the mission leaves out
   * (contested counts, unknown names, inferences). Shown under its own heading when present.
   */
  limits?: string[];
  sources: SourceRef[];
}

export interface DateDef {
  /** ISO date, yyyy-mm-dd. */
  start: string;
  end?: string;
  /** Title-card text, e.g. "April 18, 1775". */
  label: string;
}

export interface PlaceDef {
  name: string;
  region: string;
  lat?: number;
  lon?: number;
}

/** v3: date and place shown on a title card when a stage or segment begins (ADR 0011 R-D). */
export interface CardDef {
  date: DateDef;
  place: PlaceDef;
}

/**
 * v3: a later stage with its own map (ADR 0011 R-A). Zone, marker and path ids share one
 * namespace across all stages so scripts can name them without a stage prefix.
 */
export interface StageDef {
  id: string;
  map: MapDef;
  card?: CardDef;
  /** Environment at stage entry; omitted fields carry over. */
  environment?: Partial<EnvironmentDef>;
}

/** v3: a playable role segment inside a mission (ADR 0008 D-08), entered with `switchRole`. */
export interface SegmentDef {
  id: string;
  role: RoleDef;
  card: CardDef;
  /** Where the player appears when the segment starts (in the current stage). */
  spawn: Transform;
}

export interface MissionDef {
  schemaVersion: typeof MISSION_SCHEMA_VERSION;
  /** kebab-case, prefixed with the act: "a4-midnight-ride". */
  id: string;
  act: Act;
  /** Campaign order, 1-based. Finishing N unlocks N+1. */
  order: number;
  title: string;
  date: DateDef;
  place: PlaceDef;
  role: RoleDef;
  targetMinutes: [number, number];
  /** The first stage's map (stage id `START_STAGE`). */
  map: MapDef;
  /** v3: later stages; at most one (two maps per mission). */
  stages?: StageDef[];
  /** v3: role segments (another person's view inside this mission). */
  segments?: SegmentDef[];
  environment: EnvironmentDef;
  /** In-engine intro, 15–60 s, with captions. */
  intro: { cutscene: string; seconds: number };
  actors: ActorDef[];
  groups: GroupDef[];
  /** E-21b: mission meters (heat, thirst); see `MeterDef`. */
  meters?: MeterDef[];
  dialogue: Record<string, CaptionLine[]>;
  cutscenes: CutsceneDef[];
  objectives: ObjectiveDef[];
  choices: ChoiceNodeDef[];
  triggers: TriggerDef[];
  failConditions: FailConditionDef[];
  checkpoints: CheckpointDef[];
  outcomes: OutcomeDef[];
  grading: GradingDef;
  historyNotes: HistoryNotesDef;
}

/** A behavior string split into its name and optional argument ("patrol:p-road"). */
export interface BehaviorRef {
  name: string;
  arg?: string;
}

export function parseBehavior(behavior: string): BehaviorRef {
  const i = behavior.indexOf(':');
  return i < 0 ? { name: behavior } : { name: behavior.slice(0, i), arg: behavior.slice(i + 1) };
}

/** What the mission-select screen needs without loading the full mission. */
export interface MissionCatalogEntry {
  id: string;
  act: Act;
  order: number;
  title: string;
  dateLabel: string;
  place: string;
  roleTitle: string;
  sexChoice: boolean;
  outcomeCount: number;
  load: () => Promise<MissionDef>;
}

export function toCatalogEntry(
  m: MissionDef,
  load: () => Promise<MissionDef>,
): MissionCatalogEntry {
  return {
    id: m.id,
    act: m.act,
    order: m.order,
    title: m.title,
    dateLabel: m.date.label,
    place: m.place.name,
    roleTitle: m.role.title,
    sexChoice: m.role.sex === 'choice',
    outcomeCount: m.outcomes.length,
    load,
  };
}
