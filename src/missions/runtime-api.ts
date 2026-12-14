import type { MissionStats } from './grading';
import type {
  Action,
  BoatGear,
  BoatOrder,
  CaptionLine,
  CardDef,
  ChoiceNodeDef,
  FlagValue,
  Grade,
  HorseOrder,
  ObjectiveState,
  OutcomeKind,
  PairOrder,
  RoleDef,
  StageDef,
  Transform,
  Weather,
} from './schema';

/**
 * Contract between the data-driven mission runtime (src/missions) and the engine
 * (render / physics / gameplay / ui). The runtime owns mission state (flags, objectives,
 * choices, timers, outcome) and calls these hooks; the engine reports world events back
 * through `MissionEvent`. Neither side imports the other's internals.
 *
 * Async hooks return `PromiseLike` (E-06): a real Promise works, and so does a thenable
 * that completes synchronously (`Deferred` in ./deferred.ts). The runtime never awaits; it
 * queues each completion and applies it at the start of its next tick, so a world that
 * completes inside a fixed step gives step-exact, chunking-independent results.
 */
export interface MissionWorld {
  spawnGroup(id: string): void;
  despawnGroup(id: string): void;
  setBehavior(target: string, behavior: string): void;
  /** 0 calm, 1 suspicious, 2 searching, 3 combat. */
  setAlertness(level: 0 | 1 | 2 | 3): void;
  showMarker(id: string): void;
  hideMarker(id: string): void;
  /**
   * Fire and forget for the script: the next action runs at once. Completes when the last
   * caption has finished (captions + lip sync, no audio); that sets `dialogueDone`. Two
   * dialogues started back to back should queue in the caption system, not overlap.
   */
  playDialogue(lines: readonly CaptionLine[]): PromiseLike<void>;
  /**
   * Blocking for the script: the rest of the action list waits until it completes. The
   * mission clock stops and conditions are not evaluated while a cutscene plays.
   */
  playCutscene(id: string): PromiseLike<void>;
  /**
   * Bullet-time for choice cards: the runtime calls this with true just before
   * `MissionUi.presentChoice` and with false once it resolves (or is closed). The engine
   * ramps sim time down (UI and the choice timer stay real-time).
   */
  setChoiceFreeze(active: boolean): void;
  /** Weather and/or time-of-day change blended over `transitionSeconds` (sim time). */
  setEnvironment(change: { weather?: Weather; hour?: number; transitionSeconds: number }): void;
  /** The water surface moves to `level` m over `transitionSeconds` (a trench filling). */
  setWater?(level: number, transitionSeconds: number, body?: string): void;
  /** The player's powder and lock are covered (true) or exposed. */
  setPowderDry?(dry: boolean): void;
  /**
   * v3 (E-06): unload the current stage's map, actors and groups; load `stage.map`, spawn
   * its actors and initial groups, put the player at its spawn and apply
   * `stage.environment` (omitted fields carry over). Completes when the stage is playable.
   * For a return to the first stage, `stage.id` is `START_STAGE` with `MissionDef.map`.
   */
  loadStage(stage: StageDef): PromiseLike<void>;
  /**
   * v3 (E-06): swap the player's character, outfit, loadout and mount for `change.role`.
   * `spawn` places the player (in the current stage); it is omitted for `MAIN_ROLE`, where
   * the engine returns the main character to where it was left.
   */
  switchRole(change: RoleChange): PromiseLike<void>;
  /** ADR 0012 S-15: cue from the audio registry; `at` (marker or zone id) = positional. */
  playSound(sound: string, at?: string, loop?: boolean): void;
  /** Ends a looping bed started by `playSound(..., true)`. */
  stopSound?(sound: string): void;
  /**
   * ADR 0012 S-16: scripted wound or death of an actor, or of `count` members of a group.
   * Deaths caused here must be reported back with `scripted: true` (`actorDied`,
   * `memberDied`), so they never count toward `losses`.
   */
  casualty(
    target: string,
    state: 'wounded' | 'dead',
    count: number,
    /** E-27: the fate of a mounted man's horse (default `runs`). */
    horse?: 'runs' | 'stays' | 'killed',
  ): void;
  /**
   * ADR 0012 S-27 (E-06): set the player's cartridge count. Called at mission start and
   * when a role switch completes, with `role.rounds` or the runtime's `defaultRounds`, and
   * after `restoreWorld` with the saved count. The engine reports every later change back
   * with a `rounds` event.
   */
  setPlayerRounds(rounds: number): void;
  /**
   * ADR 0015 (E-14b): a script `boat` action. Boards the player on `order.route` (a path
   * id) in `order.profile`, changes the rowing order (`gear`), or puts the player ashore at
   * the route's end (`leave`). Fire and forget; the engine reports the result with
   * `boatState` events. Optional: a world without boats ignores the action.
   */
  boat?(order: BoatOrder): void;
  /**
   * ADR 0018 (E-10a): a script `horse` action. Places a riderless `order.mount` horse at
   * the marker or zone `order.at`, seats the player on one where they stand (`ride`), leaves
   * one beside the player (`mount` alone), or steps the player down (`dismount`). Fire and
   * forget; the engine reports the seat with `playerMounted` events. Optional: a world
   * without horses ignores the action.
   */
  horse?(order: HorseOrder): void;
  /**
   * ADR 0020 D11 (E-08c): a script `pair` action. Pairs `order.actor` (the wounded man or
   * the body) with `order.with` (actor ids or `'player'`); a pair with the player caps the
   * player's pace. Fire and forget; the NPC world keeps the pair in its checkpoint.
   * Optional: a world without NPCs ignores the action.
   */
  pair?(order: PairOrder): void;
  /** ADR 0020 D11 (E-08c): a script `unpair` action; ends the pair `actor` is in. */
  unpair?(actor: string): void;
  /**
   * E-21a: the player's weapon locks as they stand now. The runtime sends it when a
   * `weaponLock` action or an alertness change alters the combined result, and again after a
   * checkpoint restore; `fire` already includes `fireBelowAlertness`. Optional: a world with
   * no player weapon ignores it.
   */
  setWeaponLock?(lock: WeaponLocks): void;
  /**
   * E-21a: put the player's musket in the loaded (true) or empty (false) state at a role
   * start (`RoleDef.loaded`): mission start (only when `false`) and every role switch.
   * Not called after a restore; the musket comes back exactly as captured.
   */
  setPlayerLoaded?(loaded: boolean): void;
  /**
   * E-21b: a script `spawnActor` (an actor with `initial: false` joins the world) and
   * `despawnActor`. Fire and forget; the NPC world keeps the set in its checkpoint. Optional:
   * a world without NPCs ignores the actions.
   */
  spawnActor?(id: string): void;
  despawnActor?(id: string): void;
  /**
   * E-21b: a script `holdFire`: `target` (actor, group, or `group#n` / `group#a-b`) stops
   * firing (`on`) or may fire again. Kept in the NPC world's checkpoint. Optional.
   */
  holdFire?(target: string, on: boolean): void;
  /**
   * Snapshot for checkpoint restore: player, actors, groups (spawned, behaviors, members
   * alive), environment and anything else the world owns. Markers and alertness are
   * re-applied by the runtime after `restoreWorld`.
   */
  captureWorld(): WorldSnapshot;
  restoreWorld(snapshot: WorldSnapshot): void;
}

/** E-21a: what the world is told of the player's weapon locks (see `weaponLock`). */
export interface WeaponLocks {
  /** Loading a cartridge is refused. */
  reload: boolean;
  /** Pulling the trigger is refused (a hard lock, or alertness under the lock's level). */
  fire: boolean;
}

/** E-21a: the mission's `weaponLock` settings as the runtime keeps and saves them. */
export interface WeaponLockState {
  reload: boolean;
  fire: boolean;
  /** Fire is refused while alertness is under this level (0 = off). */
  fireBelow: 0 | 1 | 2 | 3;
}

/** v3 (E-06): what `MissionWorld.switchRole` receives. */
export interface RoleChange {
  /** Segment id, or `MAIN_ROLE`. */
  segment: string;
  role: RoleDef;
  /** Segment spawn; omitted when returning to `MAIN_ROLE`. */
  spawn?: Transform;
  /** E-20: set the standing world aside while this segment plays (`switchRole` `freeze: true`). */
  freeze?: boolean;
}

export interface MissionUi {
  setObjective(id: string, text: string, state: ObjectiveState, optional: boolean): void;
  /**
   * Shows choice cards. The runtime wraps this in `MissionWorld.setChoiceFreeze`.
   * Resolves with the chosen option id, or null when the timer runs out (hesitate).
   * `timerSeconds` null = no timer (Settings can turn it off).
   */
  presentChoice(node: ChoiceNodeDef, timerSeconds: number | null): PromiseLike<string | null>;
  /**
   * E-06: dismiss open choice cards without a result (the mission ended or a checkpoint
   * was restored while they were open). A later resolution of that card is ignored.
   */
  closeChoice(): void;
  notifyCheckpoint(label: string): void;
  /**
   * v3 (E-06): date and place title card for a stage handoff, a role segment, or a
   * scripted `showCard` action (`kind: 'scripted'`, with an optional extra line and its
   * length, default 4 s; ADR 0012 S-32). Completes when the card has gone. The mission
   * clock is stopped and conditions are not evaluated while it shows. `options.seconds`
   * is set only for scripted cards; stage and segment cards use the UI's own length.
   */
  showCard(card: CardDef, kind: CardKind, options?: CardOptions): PromiseLike<void>;
  /** E-06: the mission ended; show the outcome screen (grade, choice summaries). */
  showOutcome(result: MissionResult): void;
  /**
   * E-21b: a mission meter changed (`MissionDef.meters`): its id, player-visible label and
   * value 0 to 1. Sent at mission start, after a restore, and while a meter moves at most
   * four times a second of mission clock (and only for a change of 0.01 or more), so a HUD
   * vignette can follow it without per-step work. Optional.
   */
  setMeter?(id: string, label: string, value: number): void;
}

export type CardKind = 'stage' | 'segment' | 'scripted';

export interface CardOptions {
  /** Extra line under the date and place (scripted cards). */
  text?: string;
  /** How long the card shows, seconds (scripted cards; default 4). */
  seconds?: number;
}

export interface WorldSnapshot {
  player: Transform & { health: number; mounted: boolean };
  /** Opaque per-system state, serialisable to JSON. */
  systems: Record<string, unknown>;
}

/** World events the engine pushes into the runtime. */
export type MissionEvent =
  | { type: 'enterZone'; zone: string; who: string }
  | { type: 'exitZone'; zone: string; who: string }
  /**
   * `scripted`: the death came from `MissionWorld.casualty` (never a loss). An actor's
   * first death report is the one that counts; repeats are ignored.
   */
  | { type: 'actorDied'; actor: string; scripted?: boolean }
  /** E-06: one member of a group died. Adds to `losses` if the group has `countsAsLoss`. */
  | { type: 'memberDied'; group: string; scripted?: boolean }
  | { type: 'groupStrength'; group: string; fractionRemaining: number }
  | { type: 'interact'; target: string }
  | { type: 'playerDied' }
  | { type: 'playerMounted'; mounted: boolean }
  | { type: 'detected' }
  /**
   * The player fired (counts shots, sets `playerFired`). `hit: true` counts a hit at once
   * for weapons that resolve instantly; a musket ball resolves after its flight and reports
   * `shotHit` instead (ADR 0012 S-40, E-07). Report each hit one way only.
   */
  | { type: 'shotFired'; hit?: boolean }
  /**
   * E-07 (S-40): a player ball that was fired earlier struck a target. Counts toward
   * `shotsHit` (never above `shotsFired`).
   */
  | { type: 'shotHit'; target?: string }
  /** A loss the engine counts itself, e.g. E-10's horse falls (ADR 0012 S-3). */
  | { type: 'friendlyLoss' }
  /** E-06: the player's cartridge count changed (fired, picked up); feeds `ammoAtMost`. */
  | { type: 'rounds'; rounds: number }
  /**
   * ADR 0015 (E-14b): the player's boat changed: boarded or left (`aboard`), the standing
   * rowing order (`gear`), or hold-low (`low`). Feeds the `boatLow` condition.
   */
  | {
      type: 'boatState';
      low: boolean;
      gear: BoatGear;
      aboard: boolean;
      /** E-20: men aboard, swamped, lantern lit; each omitted when 0 or false. */
      load?: number;
      swamped?: boolean;
      lantern?: boolean;
    }
  /**
   * E-11a: an NPC (an actor id, or a group id for any member) started (`on: true`) or
   * stopped spotting the player. Feeds the `spotted` condition; never counts a detection.
   */
  | { type: 'spotted'; by: string; on: boolean };

/** ADR 0015: the boat facts conditions read (last `boatState`). */
export interface BoatFacts {
  aboard: boolean;
  low: boolean;
  gear: BoatGear;
  /** E-20: present only when non-zero or true (so older checkpoints compare equal). */
  load?: number;
  swamped?: boolean;
  lantern?: boolean;
}

/** E-06: a pending action list (a trigger's, an objective's or a choice option's). */
export interface ScriptThreadState {
  /** Where the list came from, e.g. `trigger:tr-start` (debug only). */
  source: string;
  actions: Action[];
  /** Next action to run on resume (a list waiting on a cutscene, stage or role re-runs it). */
  pc: number;
}

/** Serializable runtime state stored in a checkpoint. */
export interface MissionRuntimeState {
  missionId: string;
  /** Gameplay sim seconds only: stops for pause, cutscenes, cards and the choice freeze. */
  elapsedSeconds: number;
  flags: Record<string, FlagValue>;
  objectives: Record<string, ObjectiveState>;
  /** node id -> option id, or null for hesitate. */
  choices: Record<string, string | null>;
  /** Seconds left on the mission clock; 0 = elapsed. Absent = not running. */
  timers: Record<string, number>;
  firedTriggers: string[];
  alertness: 0 | 1 | 2 | 3;
  /** E-21a: weapon lock settings; absent in checkpoints made before E-21a (no locks). */
  weaponLock?: WeaponLockState;
  /** E-21b: meter values and rates by id; absent when the mission has no meters. */
  meters?: Record<string, { value: number; rate: number }>;
  stats: {
    shotsFired: number;
    shotsHit: number;
    detections: number;
    losses: number;
  };
  /** v3 (E-06): current stage id (`START_STAGE` first). */
  stage: string;
  /** v3 (E-06): current role segment (`MAIN_ROLE` normally). */
  segment: string;
  /** E-06: markers currently shown. */
  markers: string[];
  /** E-06: repeat triggers whose condition was true at the last evaluation. */
  repeatLatched: string[];
  /** E-06: world facts the conditions read, as last reported by the engine. */
  facts: {
    /** zone id -> who is inside ('player', actor ids, group ids). */
    zones: Record<string, string[]>;
    deadActors: string[];
    groupStrength: Record<string, number>;
    playerDead: boolean;
    mounted: boolean;
    /** Player's cartridge count for the current role (ADR 0012 S-27). */
    rounds: number;
    /** ADR 0015: the player's boat as last reported. Absent in checkpoints made before E-14b. */
    boat?: BoatFacts;
    /** E-11a: actor and group ids spotting the player now. Absent in older checkpoints. */
    spotted?: string[];
    interacted: string[];
    dialoguesDone: string[];
  };
  /** E-06: script continuations, the open choice and its queue, dialogues still playing. */
  script: {
    threads: ScriptThreadState[];
    choice: string | null;
    choiceQueue: string[];
    dialogues: string[];
  };
}

export interface CheckpointData {
  checkpointId: string;
  runtime: MissionRuntimeState;
  world: WorldSnapshot;
}

/** E-06: what the outcome screen and the save (MissionProgress) need. */
export interface MissionResult {
  missionId: string;
  outcome: string;
  kind: OutcomeKind;
  title: string;
  summary: string;
  /** Set when a fail condition ended the mission. */
  failMessage?: string;
  /** Pass outcomes only (fail and what-if runs get no grade). */
  score?: number;
  grade?: Grade;
  elapsedSeconds: number;
  stats: MissionStats;
  /** Every resolved choice in the order taken, with its end-card summary. */
  choices: Array<{ node: string; option: string | null; summary: string }>;
  /** "nodeId:optionId" / "nodeId:hesitate" pairs for `MissionProgress.choicesDiscovered`. */
  choicesDiscovered: string[];
}
