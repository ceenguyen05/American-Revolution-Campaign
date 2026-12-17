/**
 * Mission runtime (E-06): plays a `MissionDef` as a deterministic state machine.
 *
 * It owns mission state (`MissionRuntimeState`), evaluates every `Condition`, runs every
 * `Action`, and talks to the world only through `MissionWorld` / `MissionUi`. World facts
 * come back as `MissionEvent`s via `push()`. It never imports render, physics or gameplay.
 *
 * One `tick(dt)` per fixed step, in this order:
 *   1. the mission clock and timers advance by dt if the clock was running when the step
 *      began (no cutscene, card, stage or role change in progress, no choice open; the
 *      host skips ticks while paused), so `elapsedSeconds` is gameplay sim time only
 *      (ADR 0012 S-5);
 *   2. completions queued since the last tick (cutscene / dialogue / card / stage / role
 *      done, choice resolved), in the order they arrived;
 *   3. queued world events, in push order;
 *   4. unless the world is on hold (cutscene, card, stage or role change): fail
 *      conditions, then active objectives (failWhen before completeWhen), then triggers,
 *      each in data order, in a single pass. Triggers are live from the first tick
 *      (ADR 0012 S-26); the intro cutscene is a hold, so they start once it ends;
 *   5. queued choices open if nothing blocks them.
 *
 * Action lists run synchronously in order. `cutscene`, `showCard`, `enterStage` and
 * `switchRole` are holds: they suspend the rest of their list until the world or UI
 * completes them, and a hold handed straight to the next one (enterStage then switchRole)
 * never leaves a tick without a hold in between. Everything else
 * (including `playDialogue` and `startChoice`) runs and moves on. Nothing here reads a
 * clock or a random number, so the same events in the same ticks give the same run.
 */
import { gradeMission, type MissionStats } from './grading';
import { evaluateCondition, type ConditionFacts } from './runtime-conditions';
import type {
  BoatFacts,
  CardOptions,
  CheckpointData,
  MissionEvent,
  MissionResult,
  MissionRuntimeState,
  MissionUi,
  MissionWorld,
  RoleChange,
  ScriptThreadState,
  WeaponLockState,
  WeaponLocks,
  WorldSnapshot,
} from './runtime-api';
import {
  MAIN_ROLE,
  START_STAGE,
  type Action,
  type ActorDef,
  type BoatOrder,
  type CardDef,
  type Condition,
  type ChoiceNodeDef,
  type FlagValue,
  type GroupDef,
  type HorseOrder,
  type MeterDef,
  type MeterOrder,
  type MissionDef,
  type ObjectiveDef,
  type ObjectiveState,
  type OutcomeDef,
  type PairOrder,
  type RoleDef,
  type SegmentDef,
  type StageDef,
} from './schema';

/** Choice timer when Settings has not been read (LOCKED default, ADR 0003 item 3). */
export const DEFAULT_CHOICE_TIMER_SECONDS = 15;
/**
 * Cartridges at role start when `RoleDef.rounds` is omitted and the host passes no
 * `defaultRounds`. The game's host passes the main role's musket value (E-07,
 * src/gameplay/weapons/musket-tuning.ts `defaultRoundsFor`: militia 20, British 36).
 */
export const DEFAULT_ROLE_ROUNDS = 36;
/** Boat facts before any `boatState` (ashore). */
const NO_BOAT: Readonly<BoatFacts> = { aboard: false, low: false, gear: 'rest' };
/** Scripted `showCard` length when the action gives none (ADR 0012 S-32). */
export const DEFAULT_SCRIPTED_CARD_SECONDS = 4;

export interface MissionRuntimeOptions {
  world: MissionWorld;
  ui: MissionUi;
  /** Settings value in seconds; null = no timer. A node's `timerSeconds` overrides it. */
  choiceTimerSeconds?: number | null;
  /** Stage the world has loaded when the runtime starts (default `START_STAGE`). */
  loadedStage?: string;
  /** Called with every checkpoint taken (the host saves it through SaveStore). */
  onCheckpoint?: (data: CheckpointData) => void;
  /** Called once when the mission ends (after `MissionUi.showOutcome`). */
  onEnd?: (result: MissionResult) => void;
  /** Log entries kept for the debug panel (default 64). */
  logSize?: number;
  /** Cartridges for a role without `rounds` (default DEFAULT_ROLE_ROUNDS). */
  defaultRounds?: number;
}

export type MissionPhase = 'idle' | 'play' | 'ended';

export interface MissionLogEntry {
  /** Tick count when it happened. */
  readonly tick: number;
  /** Mission clock (s), rounded to 0.01. */
  readonly t: number;
  readonly kind:
    | 'event'
    | 'action'
    | 'trigger'
    | 'objective'
    | 'choice'
    | 'checkpoint'
    | 'stage'
    | 'role'
    | 'restore'
    | 'end'
    | 'warn';
  readonly text: string;
}

/** Cheap per-frame view for the state section and the debug panel. */
export interface MissionSummary {
  missionId: string;
  phase: MissionPhase;
  stage: string;
  segment: string;
  elapsedSeconds: number;
  clockRunning: boolean;
  /** Why the clock is stopped now (E-21a): a hold, an open choice card, or not playing. */
  clockStoppedBy: 'hold' | 'choice' | 'phase' | null;
  holds: number;
  choice: string | null;
  queuedChoices: number;
  threads: number;
  outcome: string | null;
  /** E-21b: mission meters by id (0 to 1); present only when the mission has meters. */
  meters?: Record<string, number>;
}

interface Thread {
  source: string;
  actions: Action[];
  pc: number;
  waiting: boolean;
  epoch: number;
}

interface Completion {
  epoch: number;
  run: () => void;
}

const EPS = 1e-9;
/** E-21b: a meter reaches the HUD at most this often (mission seconds) and only when it moved this much. */
const METER_NOTIFY_EVERY = 0.25;
const METER_NOTIFY_STEP = 0.01;

/** Flags that satisfy a condition on their own (a flag, alone or inside an `any`). */
function loneFlags(c: Condition): string[] {
  if (c.kind === 'flag') return c.equals === undefined ? [c.flag] : [];
  return c.kind === 'any' ? c.of.flatMap(loneFlags) : [];
}

/**
 * The lines and flags that end a mission by themselves: a trigger on `dialogueDone` that ends it,
 * or that raises a flag some fail condition tests alone.
 */
function endingCues(def: MissionDef): { dialogues: Set<string>; flags: Set<string> } {
  const flags = new Set(def.failConditions.flatMap((f) => loneFlags(f.when)));
  const dialogues = new Set<string>();
  for (const t of def.triggers) {
    if (t.when.kind !== 'dialogueDone') continue;
    const ends = t.do.some(
      (a) => a.do === 'endMission' || (a.do === 'setFlag' && flags.has(a.flag)),
    );
    if (ends) dialogues.add(t.when.dialogue);
  }
  return { dialogues, flags };
}

export class MissionRuntime {
  readonly def: MissionDef;
  private readonly world: MissionWorld;
  private readonly ui: MissionUi;
  private readonly options: MissionRuntimeOptions;
  private readonly timerSetting: number | null;
  private readonly logSize: number;
  private readonly defaultRounds: number;

  private phaseValue: MissionPhase = 'idle';
  private elapsed = 0;
  private ticks = 0;
  private flags = new Map<string, FlagValue>();
  private objectives = new Map<string, ObjectiveState>();
  private choices = new Map<string, string | null>();
  private timers = new Map<string, number>();
  private fired = new Set<string>();
  private latched = new Set<string>();
  private markers = new Set<string>();
  private alertness: 0 | 1 | 2 | 3 = 0;
  /** E-21a: `weaponLock` settings, and what the world was last told. */
  private weaponLock: WeaponLockState = { reload: false, fire: false, fireBelow: 0 };
  private lockSent: WeaponLocks = { reload: false, fire: false };
  /** E-21a: the current role started with an empty musket (`RoleDef.loaded: false`). */
  private emptyStart = false;
  /** E-21b: mission meters, value 0 to 1 and rate per mission second (saved). */
  private meters = new Map<string, { value: number; rate: number }>();
  /** E-21b: what the HUD was last told of each meter (value, mission time). Not saved. */
  private meterSent = new Map<string, { value: number; at: number }>();
  private readonly meterDefs = new Map<string, MeterDef>();
  private stats = { shotsFired: 0, shotsHit: 0, detections: 0, losses: 0 };
  private stage: string = START_STAGE;
  private segment: string = MAIN_ROLE;
  private zones = new Map<string, Set<string>>();
  private deadActors = new Set<string>();
  private groupStrength = new Map<string, number>();
  private playerDead = false;
  private mounted = false;
  private rounds = 0;
  private boat: BoatFacts = { ...NO_BOAT };
  /** E-11a: actor and group ids spotting the player now (`spotted` events). */
  private spotted = new Set<string>();
  private interacted = new Set<string>();
  private dialoguesDone = new Set<string>();
  private threads: Thread[] = [];
  private choice: string | null = null;
  private choiceQueue: string[] = [];
  private dialogues: string[] = [];

  private holds = 0;
  private epoch = 0;
  private completions: Completion[] = [];
  private events: MissionEvent[] = [];
  private loadedStage: string;
  private worldSegment: string = MAIN_ROLE;
  private resultValue: MissionResult | null = null;
  private lastCheckpointValue: CheckpointData | null = null;
  private readonly logEntries: MissionLogEntry[] = [];

  private readonly objectiveDefs = new Map<string, ObjectiveDef>();
  private readonly choiceDefs = new Map<string, ChoiceNodeDef>();
  private readonly actorDefs = new Map<string, ActorDef>();
  private readonly groupDefs = new Map<string, GroupDef>();
  private readonly stageDefs = new Map<string, StageDef>();
  private readonly segmentDefs = new Map<string, SegmentDef>();
  private readonly outcomeDefs = new Map<string, OutcomeDef>();
  private readonly checkpointLabels = new Map<string, string>();
  private readonly allMarkers: string[] = [];
  private readonly facts: ConditionFacts;
  private readonly endings: { dialogues: Set<string>; flags: Set<string> };

  constructor(def: MissionDef, options: MissionRuntimeOptions) {
    this.def = def;
    this.endings = endingCues(def);
    this.world = options.world;
    this.ui = options.ui;
    this.options = options;
    this.timerSetting =
      options.choiceTimerSeconds === undefined
        ? DEFAULT_CHOICE_TIMER_SECONDS
        : options.choiceTimerSeconds;
    this.logSize = Math.max(1, options.logSize ?? 64);
    this.loadedStage = options.loadedStage ?? START_STAGE;
    this.defaultRounds = Math.max(0, Math.floor(options.defaultRounds ?? DEFAULT_ROLE_ROUNDS));
    this.rounds = this.roleRounds(def.role);

    for (const o of def.objectives) this.objectiveDefs.set(o.id, o);
    for (const c of def.choices) this.choiceDefs.set(c.id, c);
    for (const a of def.actors) this.actorDefs.set(a.id, a);
    for (const g of def.groups) this.groupDefs.set(g.id, g);
    for (const s of def.stages ?? []) this.stageDefs.set(s.id, s);
    for (const s of def.segments ?? []) this.segmentDefs.set(s.id, s);
    for (const o of def.outcomes) this.outcomeDefs.set(o.id, o);
    for (const md of def.meters ?? []) this.meterDefs.set(md.id, md);
    this.resetMeters();
    for (const c of def.checkpoints) this.checkpointLabels.set(c.id, c.label);
    for (const m of def.map.markers) this.allMarkers.push(m.id);
    for (const s of def.stages ?? []) for (const m of s.map.markers) this.allMarkers.push(m.id);

    this.facts = {
      flag: (id) => this.flags.get(id),
      objective: (id) => this.objectives.get(id) ?? 'hidden',
      choice: (node) => this.choices.get(node),
      inZone: (zone, who) => this.zones.get(zone)?.has(who) ?? false,
      actorDead: (actor) => this.deadActors.has(actor),
      groupStrength: (group) => this.groupStrength.get(group),
      timer: (id) => this.timers.get(id),
      dialogueDone: (id) => this.dialoguesDone.has(id),
      interacted: (target) => this.interacted.has(target),
      playerDead: () => this.playerDead,
      playerMounted: () => this.mounted,
      detections: () => this.stats.detections,
      shotsFired: () => this.stats.shotsFired,
      rounds: () => this.rounds,
      boatLow: () => this.boat.aboard && this.boat.low,
      boatSwamped: () => this.boat.swamped === true,
      boatLoad: () => (this.boat.aboard ? (this.boat.load ?? 0) : 0),
      lanternLit: () => this.boat.lantern === true,
      stat: (name) => this.stats[name],
      spotted: (by) => (by === undefined ? this.spotted.size > 0 : this.spotted.has(by)),
      meter: (id) => this.meters.get(id)?.value ?? 0,
    };
  }

  // -------------------------------------------------------------------------
  // Public API
  // -------------------------------------------------------------------------

  /**
   * Starts the mission: initially active objectives go active, then the intro cutscene
   * plays (a hold) unless `skipIntro` (replays, ADR 0012 S-22). The host loads the first
   * stage before calling this.
   */
  start(options: { skipIntro?: boolean } = {}): void {
    if (this.phaseValue !== 'idle') {
      this.note('warn', 'start() called twice');
      return;
    }
    this.phaseValue = 'play';
    this.rounds = this.roleRounds(this.def.role);
    this.world.setPlayerRounds(this.rounds);
    this.emptyStart = this.def.role.loaded === false;
    if (this.emptyStart) this.world.setPlayerLoaded?.(false);
    this.notifyMeters(true);
    for (const o of this.def.objectives) {
      if (o.initiallyActive) this.setObjectiveState(o.id, 'active');
    }
    if (!options.skipIntro && this.def.intro.cutscene) {
      this.spawn([{ do: 'cutscene', cutscene: this.def.intro.cutscene }], 'intro');
    }
  }

  /** Queues a world event; it is applied at the start of the next tick. */
  push(event: MissionEvent): void {
    if (this.phaseValue === 'ended') return;
    this.events.push(event);
  }

  /** One fixed step of sim time. The host skips it while the game is paused. */
  tick(dt: number): void {
    if (this.phaseValue !== 'play') return;
    this.ticks++;
    // The clock uses the state the step started in, so a timer started anywhere in this
    // tick (a resumed list or a trigger) starts counting on the next one.
    if (this.clockRunning && dt > 0) {
      this.elapsed += dt;
      for (const [id, left] of this.timers) {
        if (left > 0) {
          const next = left - dt;
          this.timers.set(id, next <= EPS ? 0 : next);
        }
      }
      if (this.meters.size > 0) {
        for (const m of this.meters.values())
          if (m.rate !== 0) m.value = Math.min(1, Math.max(0, m.value + m.rate * dt));
        this.notifyMeters(false);
      }
    }
    this.processCompletions();
    if (this.phaseValue !== 'play') return;
    this.processEvents();
    if (this.holds === 0) this.evaluate();
    this.drainChoices();
  }

  /**
   * Applies completions without advancing time or evaluating conditions. The host calls
   * it every rendered frame in normal play, so a choice resolved during bullet-time (where
   * fixed steps come ~3 times a second) releases the freeze at once.
   */
  pump(): void {
    if (this.phaseValue !== 'play' || this.completions.length === 0) return;
    this.processCompletions();
    this.drainChoices();
  }

  /** Restores a checkpoint (retry, or a saved run). Clears any open choice and holds. */
  restore(cp: CheckpointData): void {
    const s = structuredClone(cp.runtime);
    if (s.missionId !== this.def.id) {
      throw new Error(`checkpoint is for ${s.missionId}, not ${this.def.id}`);
    }
    this.epoch++;
    if (this.choice !== null) {
      this.ui.closeChoice();
      this.world.setChoiceFreeze(false);
    }
    this.phaseValue = 'play';
    this.resultValue = null;
    this.holds = 0;
    this.completions = [];
    this.events = [];
    this.threads = [];
    this.choice = null;
    this.dialogues = [];
    this.lastCheckpointValue = structuredClone(cp);

    this.elapsed = s.elapsedSeconds;
    this.flags = new Map(Object.entries(s.flags));
    this.objectives = new Map(Object.entries(s.objectives));
    this.choices = new Map(Object.entries(s.choices));
    this.timers = new Map(Object.entries(s.timers));
    this.fired = new Set(s.firedTriggers);
    this.latched = new Set(s.repeatLatched);
    this.markers = new Set(s.markers);
    this.alertness = s.alertness;
    this.weaponLock = { reload: false, fire: false, fireBelow: 0, ...s.weaponLock };
    this.emptyStart = this.roleChange(s.segment)?.change.role.loaded === false;
    this.resetMeters();
    for (const [id, m] of Object.entries(s.meters ?? {}))
      if (this.meters.has(id)) this.meters.set(id, { value: m.value, rate: m.rate });
    this.stats = { ...s.stats };
    this.stage = s.stage;
    this.segment = s.segment;
    this.zones = new Map(Object.entries(s.facts.zones).map(([z, who]) => [z, new Set(who)]));
    this.deadActors = new Set(s.facts.deadActors);
    this.groupStrength = new Map(Object.entries(s.facts.groupStrength));
    this.playerDead = s.facts.playerDead;
    this.mounted = s.facts.mounted;
    this.rounds = s.facts.rounds;
    this.boat = { ...(s.facts.boat ?? NO_BOAT) };
    this.spotted = new Set(s.facts.spotted ?? []);
    this.interacted = new Set(s.facts.interacted);
    this.dialoguesDone = new Set(s.facts.dialoguesDone);
    this.choiceQueue = [...s.script.choiceQueue];
    this.note('restore', `checkpoint ${cp.checkpointId}`);

    const steps: Array<() => PromiseLike<void>> = [];
    if (s.stage !== this.loadedStage) {
      const stage = this.stageDef(s.stage);
      if (stage) {
        steps.push(() =>
          this.world.loadStage(stage).then(() => {
            this.loadedStage = stage.id;
          }),
        );
      }
    }
    if (s.segment !== this.worldSegment) {
      const change = this.roleChange(s.segment);
      if (change) {
        steps.push(() =>
          this.world.switchRole(change.change).then(() => {
            this.worldSegment = s.segment;
          }),
        );
      }
    }
    const finish = (): void =>
      this.resumeFromCheckpoint(cp.world, s.script.threads, s.script.choice, s.script.dialogues);
    if (steps.length === 0) {
      finish();
      return;
    }
    this.holds++;
    const runStep = (i: number): void => {
      const step = steps[i];
      if (!step) {
        this.holds--;
        finish();
        return;
      }
      this.awaitThen(step(), 'restore', () => runStep(i + 1));
    };
    runStep(0);
  }

  /** A mission flag's value now (engine systems poll flags such as `at-wall`; E-11c). */
  flag(id: string): FlagValue | undefined {
    return this.flags.get(id);
  }

  get phase(): MissionPhase {
    return this.phaseValue;
  }

  /** Holds in force: cutscene, card, stage load, role switch, restore (S-41 input lock). */
  get holdCount(): number {
    return this.holds;
  }

  /** True while the mission clock and timers advance. */
  get clockRunning(): boolean {
    return this.phaseValue === 'play' && this.holds === 0 && this.choice === null;
  }

  /**
   * Why the mission clock and timers are stopped (E-21a): `hold` (cutscene, card, stage or
   * role change), `choice` (a choice card is open: timers wait for the answer, so a capture
   * timer never runs down behind a card), `phase` (not playing), or null while running.
   */
  get clockStoppedBy(): 'hold' | 'choice' | 'phase' | null {
    if (this.phaseValue !== 'play') return 'phase';
    if (this.holds > 0) return 'hold';
    return this.choice !== null ? 'choice' : null;
  }

  /** The weapon locks the world was last told (E-21a; debug and tests). */
  get weaponLocks(): Readonly<WeaponLocks> {
    return this.lockSent;
  }

  get elapsedSeconds(): number {
    return this.elapsed;
  }

  get result(): MissionResult | null {
    return this.resultValue;
  }

  get lastCheckpoint(): CheckpointData | null {
    return this.lastCheckpointValue;
  }

  get openChoice(): string | null {
    return this.choice;
  }

  get tickCount(): number {
    return this.ticks;
  }

  /** Most recent log entries, oldest first. */
  recentLog(): readonly MissionLogEntry[] {
    return this.logEntries;
  }

  summary(): MissionSummary {
    return {
      missionId: this.def.id,
      phase: this.phaseValue,
      stage: this.stage,
      segment: this.segment,
      elapsedSeconds: Math.round(this.elapsed * 1000) / 1000,
      clockRunning: this.clockRunning,
      clockStoppedBy: this.clockStoppedBy,
      holds: this.holds,
      choice: this.choice,
      queuedChoices: this.choiceQueue.length,
      threads: this.threads.length,
      outcome: this.resultValue?.outcome ?? null,
      // E-21b: only for a mission with meters, so other summaries compare equal.
      ...(this.meters.size > 0 ? { meters: this.meterValues() } : {}),
    };
  }

  /** Meter values by id, rounded to 0.001 (state section, debug panel, tests). */
  meterValues(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [id, m] of this.meters) out[id] = Math.round(m.value * 1000) / 1000;
    return out;
  }

  /** Full serializable state (a fresh copy). */
  state(): MissionRuntimeState {
    const zones: Record<string, string[]> = {};
    for (const [z, who] of this.zones) if (who.size > 0) zones[z] = [...who];
    return {
      missionId: this.def.id,
      elapsedSeconds: this.elapsed,
      flags: Object.fromEntries(this.flags),
      objectives: Object.fromEntries(this.objectives),
      choices: Object.fromEntries(this.choices),
      timers: Object.fromEntries(this.timers),
      firedTriggers: [...this.fired],
      alertness: this.alertness,
      // E-21a: only when a lock is set, so older snapshots compare equal.
      ...(this.weaponLock.reload || this.weaponLock.fire || this.weaponLock.fireBelow > 0
        ? { weaponLock: { ...this.weaponLock } }
        : {}),
      // E-21b: only for a mission with meters, so older snapshots compare equal.
      ...(this.meters.size > 0
        ? {
            meters: Object.fromEntries(
              [...this.meters].map(([id, m]) => [id, { value: m.value, rate: m.rate }]),
            ),
          }
        : {}),
      stats: { ...this.stats },
      stage: this.stage,
      segment: this.segment,
      markers: [...this.markers],
      repeatLatched: [...this.latched],
      facts: {
        zones,
        deadActors: [...this.deadActors],
        groupStrength: Object.fromEntries(this.groupStrength),
        playerDead: this.playerDead,
        mounted: this.mounted,
        rounds: this.rounds,
        boat: { ...this.boat },
        // E-11a: only when someone is spotting, so older snapshots compare equal.
        ...(this.spotted.size > 0 ? { spotted: [...this.spotted] } : {}),
        interacted: [...this.interacted],
        dialoguesDone: [...this.dialoguesDone],
      },
      script: {
        threads: this.threads.map((t): ScriptThreadState => ({
          source: t.source,
          actions: structuredClone(t.actions),
          pc: t.waiting ? t.pc - 1 : t.pc,
        })),
        choice: this.choice,
        choiceQueue: [...this.choiceQueue],
        dialogues: [...this.dialogues],
      },
    };
  }

  /** Grading inputs for the run so far (objectives never activated are not counted). */
  missionStats(): MissionStats {
    let primaryTotal = 0;
    let primaryDone = 0;
    let optionalTotal = 0;
    let optionalDone = 0;
    for (const o of this.def.objectives) {
      const st = this.objectives.get(o.id) ?? 'hidden';
      if (st === 'hidden') continue;
      if (o.kind === 'primary') {
        primaryTotal++;
        if (st === 'complete') primaryDone++;
      } else {
        optionalTotal++;
        if (st === 'complete') optionalDone++;
      }
    }
    const choiceWeights: number[] = [];
    for (const [node, option] of this.choices) {
      const def = this.choiceDefs.get(node);
      if (!def) continue;
      const opt = option === null ? undefined : def.options.find((o) => o.id === option);
      choiceWeights.push(opt ? opt.gradeWeight : def.hesitate.gradeWeight);
    }
    return {
      primaryTotal,
      primaryDone,
      optionalTotal,
      optionalDone,
      elapsedSeconds: this.elapsed,
      ...this.stats,
      choiceWeights,
    };
  }

  // -------------------------------------------------------------------------
  // Tick phases
  // -------------------------------------------------------------------------

  private processCompletions(): void {
    if (this.completions.length === 0) return;
    const list = this.completions;
    this.completions = [];
    for (const c of list) {
      if (this.phaseValue !== 'play') return;
      if (c.epoch === this.epoch) c.run();
    }
  }

  private processEvents(): void {
    if (this.events.length === 0) return;
    const list = this.events;
    this.events = [];
    for (const e of list) this.apply(e);
  }

  private apply(e: MissionEvent): void {
    this.note('event', describeEvent(e));
    switch (e.type) {
      case 'enterZone': {
        let set = this.zones.get(e.zone);
        if (!set) this.zones.set(e.zone, (set = new Set()));
        set.add(e.who);
        break;
      }
      case 'exitZone':
        this.zones.get(e.zone)?.delete(e.who);
        break;
      case 'actorDied': {
        if (this.deadActors.has(e.actor)) break;
        this.deadActors.add(e.actor);
        if (this.actorDefs.get(e.actor)?.countsAsLoss && !e.scripted) this.stats.losses++;
        break;
      }
      case 'memberDied':
        if (this.groupDefs.get(e.group)?.countsAsLoss && !e.scripted) this.stats.losses++;
        break;
      case 'groupStrength':
        this.groupStrength.set(e.group, Math.min(1, Math.max(0, e.fractionRemaining)));
        break;
      case 'interact':
        this.interacted.add(e.target);
        break;
      case 'playerDied':
        this.playerDead = true;
        break;
      case 'playerMounted':
        this.mounted = e.mounted;
        break;
      case 'detected':
        this.stats.detections++;
        break;
      case 'shotFired':
        this.stats.shotsFired++;
        if (e.hit === true) this.stats.shotsHit++;
        break;
      case 'shotHit':
        // S-40: hits that resolve after ball flight; never more hits than shots.
        if (this.stats.shotsHit < this.stats.shotsFired) this.stats.shotsHit++;
        break;
      case 'friendlyLoss':
        this.stats.losses++;
        break;
      case 'rounds':
        this.rounds = Math.max(0, Math.floor(e.rounds));
        break;
      case 'boatState':
        this.boat = {
          aboard: e.aboard,
          low: e.aboard && e.low,
          gear: e.gear,
          ...(e.load ? { load: e.load } : {}),
          ...(e.swamped ? { swamped: true } : {}),
          ...(e.lantern ? { lantern: true } : {}),
        };
        break;
      case 'spotted':
        if (e.on) this.spotted.add(e.by);
        else this.spotted.delete(e.by);
        break;
    }
  }

  private evaluate(): void {
    const f = this.facts;
    for (const fc of this.def.failConditions) {
      if (evaluateCondition(fc.when, f)) {
        this.end(fc.outcome, `fail condition ${fc.id}`, fc.message);
        return;
      }
    }
    for (const o of this.def.objectives) {
      if (this.holds > 0 || this.phaseValue !== 'play') return;
      if (this.objectives.get(o.id) !== 'active') continue;
      if (o.failWhen && evaluateCondition(o.failWhen, f)) this.setObjectiveState(o.id, 'failed');
      else if (o.completeWhen && evaluateCondition(o.completeWhen, f)) {
        this.setObjectiveState(o.id, 'complete');
      }
    }
    for (const t of this.def.triggers) {
      if (this.holds > 0 || this.phaseValue !== 'play') return;
      if (!t.repeat) {
        if (this.fired.has(t.id) || !evaluateCondition(t.when, f)) continue;
        this.fired.add(t.id);
        this.note('trigger', t.id);
        this.spawn(t.do, `trigger:${t.id}`);
      } else if (evaluateCondition(t.when, f)) {
        if (this.latched.has(t.id)) continue;
        this.latched.add(t.id);
        this.fired.add(t.id);
        this.note('trigger', `${t.id} (repeat)`);
        this.spawn(t.do, `trigger:${t.id}`);
      } else this.latched.delete(t.id);
    }
  }

  /**
   * True while the mission is about to end: the line that ends it is still playing, or the flag
   * that fails it is up. A card asked for now would flash over the ending and be recorded as
   * hesitated, so it waits (and is dropped with the queue when the mission ends).
   */
  private endingSoon(): boolean {
    return (
      this.dialogues.some((d) => this.endings.dialogues.has(d)) ||
      [...this.endings.flags].some((f) => Boolean(this.flags.get(f)))
    );
  }

  private drainChoices(): void {
    while (
      this.phaseValue === 'play' &&
      this.choice === null &&
      this.holds === 0 &&
      !this.endingSoon() &&
      this.choiceQueue.length > 0
    ) {
      this.presentChoice(this.choiceQueue.shift() as string);
    }
  }

  // -------------------------------------------------------------------------
  // Script execution
  // -------------------------------------------------------------------------

  private spawn(actions: readonly Action[], source: string): void {
    if (actions.length === 0) return;
    const thread: Thread = {
      source,
      actions: actions as Action[],
      pc: 0,
      waiting: false,
      epoch: this.epoch,
    };
    this.threads.push(thread);
    this.run(thread);
  }

  private run(thread: Thread): void {
    thread.waiting = false;
    while (thread.pc < thread.actions.length) {
      if (this.phaseValue !== 'play' || thread.epoch !== this.epoch) break;
      const action = thread.actions[thread.pc] as Action;
      thread.pc++;
      if (this.exec(action, thread)) {
        thread.waiting = true;
        return;
      }
    }
    const i = this.threads.indexOf(thread);
    if (i >= 0) this.threads.splice(i, 1);
  }

  /** Runs one action. Returns true if the thread must wait for a completion. */
  private exec(a: Action, thread: Thread): boolean {
    switch (a.do) {
      case 'setFlag':
        this.flags.set(a.flag, a.value);
        this.note('action', `flag ${a.flag} = ${String(a.value)}`);
        return false;
      case 'addFlag': {
        const old = this.flags.get(a.flag);
        const next = (typeof old === 'number' ? old : 0) + a.by;
        this.flags.set(a.flag, next);
        this.note('action', `flag ${a.flag} = ${String(next)}`);
        return false;
      }
      case 'addDetection':
        this.stats.detections++;
        this.note('action', 'detection +1');
        return false;
      case 'setObjective':
        this.setObjectiveState(a.objective, a.state);
        return false;
      case 'startChoice':
        this.requestChoice(a.node);
        return false;
      case 'playDialogue':
        this.playDialogue(a.dialogue);
        return false;
      case 'spawnGroup':
        this.note('action', `spawn ${a.group}`);
        this.world.spawnGroup(a.group);
        return false;
      case 'despawnGroup':
        this.note('action', `despawn ${a.group}`);
        this.world.despawnGroup(a.group);
        return false;
      case 'setBehavior':
        this.note('action', `behavior ${a.target} ${a.behavior}`);
        this.world.setBehavior(a.target, a.behavior);
        return false;
      case 'setAlertness':
        this.alertness = a.level;
        this.note('action', `alertness ${a.level}`);
        this.world.setAlertness(a.level);
        this.syncWeaponLock(false);
        return false;
      case 'weaponLock': {
        const w = this.weaponLock;
        if (a.reload !== undefined) w.reload = a.reload;
        if (a.fire !== undefined) w.fire = a.fire;
        if (a.fireBelowAlertness !== undefined) w.fireBelow = a.fireBelowAlertness;
        this.note(
          'action',
          `weaponLock reload ${String(w.reload)} fire ${String(w.fire)} below ${w.fireBelow}`,
        );
        this.syncWeaponLock(false);
        return false;
      }
      case 'spawnActor':
        this.note('action', `spawn actor ${a.actor}`);
        if (this.world.spawnActor) this.world.spawnActor(a.actor);
        else this.note('warn', 'spawnActor: this world has no NPCs');
        return false;
      case 'despawnActor':
        this.note('action', `despawn actor ${a.actor}`);
        if (this.world.despawnActor) this.world.despawnActor(a.actor);
        else this.note('warn', 'despawnActor: this world has no NPCs');
        return false;
      case 'holdFire': {
        const on = a.on !== false;
        this.note('action', `holdFire ${a.target} ${on ? 'on' : 'off'}`);
        if (this.world.holdFire) this.world.holdFire(a.target, on);
        else this.note('warn', 'holdFire: this world has no NPCs');
        return false;
      }
      case 'meter':
        this.applyMeter(a);
        return false;
      case 'showMarker':
        this.showMarker(a.marker);
        return false;
      case 'hideMarker':
        this.hideMarker(a.marker);
        return false;
      case 'startTimer':
        this.timers.set(a.timer, Math.max(0, a.seconds));
        this.note('action', `timer ${a.timer} ${a.seconds}s`);
        return false;
      case 'cancelTimer':
        this.timers.delete(a.timer);
        this.note('action', `cancel timer ${a.timer}`);
        return false;
      case 'checkpoint':
        this.takeCheckpoint(a.checkpoint);
        return false;
      case 'cutscene': {
        this.note('action', `cutscene ${a.cutscene}`);
        this.holds++;
        this.awaitThen(this.world.playCutscene(a.cutscene), `cutscene ${a.cutscene}`, () => {
          this.holds--;
          // A cutscene's own dialogue counts as done when the cutscene ends (ADR 0012 S-54).
          const line = this.def.cutscenes.find((c) => c.id === a.cutscene)?.dialogue;
          if (line !== undefined) this.dialoguesDone.add(line);
          this.run(thread);
        });
        return true;
      }
      case 'endMission':
        this.end(a.outcome, thread.source);
        return false;
      case 'setEnvironment': {
        const change: { weather?: typeof a.weather; hour?: number; transitionSeconds: number } = {
          transitionSeconds: a.transitionSeconds,
        };
        if (a.weather !== undefined) change.weather = a.weather;
        if (a.hour !== undefined) change.hour = a.hour;
        this.note('action', `environment ${a.weather ?? ''} ${a.hour ?? ''}`.trim());
        this.world.setEnvironment(change);
        return false;
      }
      case 'setWater':
        this.note('action', `water ${a.level} over ${a.transitionSeconds}s`);
        if (a.body !== undefined) this.world.setWater?.(a.level, a.transitionSeconds, a.body);
        else this.world.setWater?.(a.level, a.transitionSeconds);
        return false;
      case 'powderDry':
        this.note('action', `powder ${a.dry ? 'dry' : 'exposed'}`);
        this.world.setPowderDry?.(a.dry);
        return false;
      case 'enterStage':
        return this.enterStage(a.stage, thread);
      case 'switchRole':
        return this.switchRole(a.segment, thread, a.freeze === true);
      case 'playSound':
        this.note('action', `sound ${a.sound}${a.at ? ` at ${a.at}` : ''}${a.loop ? ' loop' : ''}`);
        if (a.loop === true) this.world.playSound(a.sound, a.at, true);
        else if (a.at !== undefined) this.world.playSound(a.sound, a.at);
        else this.world.playSound(a.sound);
        return false;
      case 'stopSound':
        this.note('action', `stop sound ${a.sound}`);
        this.world.stopSound?.(a.sound);
        return false;
      case 'showCard': {
        const seconds = a.seconds ?? DEFAULT_SCRIPTED_CARD_SECONDS;
        this.note('action', `card ${a.card.place.name}, ${a.card.date.label}`);
        this.holds++;
        const options: CardOptions = { seconds };
        if (a.text !== undefined) options.text = a.text;
        this.awaitThen(this.ui.showCard(a.card, 'scripted', options), 'card', () => {
          this.holds--;
          this.run(thread);
        });
        return true;
      }
      case 'boat': {
        const order: BoatOrder = {};
        if (a.route !== undefined) order.route = a.route;
        if (a.profile !== undefined) order.profile = a.profile;
        if (a.gear !== undefined) order.gear = a.gear;
        if (a.leave !== undefined) order.leave = a.leave;
        if (a.crew !== undefined) order.crew = [...a.crew];
        if (a.passengers !== undefined) order.passengers = [...a.passengers];
        if (a.load !== undefined) order.load = a.load;
        if (a.limit !== undefined) order.limit = a.limit;
        if (a.lantern !== undefined) order.lantern = a.lantern;
        this.note(
          'action',
          `boat${a.route ? ` board ${a.route}` : ''}${a.gear ? ` gear ${a.gear}` : ''}${a.leave ? ' leave' : ''}${a.load !== undefined ? ` load ${a.load}` : ''}${a.limit ? ` limit ${a.limit}` : ''}${a.lantern !== undefined ? ` lantern ${a.lantern ? 'lit' : 'out'}` : ''}`,
        );
        if (this.world.boat) this.world.boat(order);
        else this.note('warn', 'boat action: this world has no boats');
        return false;
      }
      case 'horse': {
        const order: HorseOrder =
          a.dismount === true
            ? { dismount: true }
            : {
                mount: a.mount,
                ...(a.at !== undefined ? { at: a.at } : {}),
                ...(a.ride !== undefined ? { ride: a.ride } : {}),
              };
        this.note(
          'action',
          order.dismount
            ? 'horse dismount'
            : `horse ${order.mount}${order.at ? ` at ${order.at}` : ''}${order.ride ? ' ride' : ''}`,
        );
        if (this.world.horse) this.world.horse(order);
        else this.note('warn', 'horse action: this world has no horses');
        return false;
      }
      case 'pair': {
        const order: PairOrder = { kind: a.kind, actor: a.actor, with: [...a.with] };
        this.note('action', `pair ${a.kind} ${a.actor} with ${a.with.join(', ')}`);
        if (this.world.pair) this.world.pair(order);
        else this.note('warn', 'pair action: this world has no pairs');
        return false;
      }
      case 'unpair':
        this.note('action', `unpair ${a.actor}`);
        if (this.world.unpair) this.world.unpair(a.actor);
        else this.note('warn', 'unpair action: this world has no pairs');
        return false;
      case 'casualty': {
        const count = Math.max(1, Math.floor(a.count ?? 1));
        this.note('action', `casualty ${a.target} ${a.state} x${count}`);
        // An actor who already died in play was counted then, if at all (ADR 0012 S-53).
        const alreadyDead = this.actorDefs.has(a.target) && this.deadActors.has(a.target);
        this.world.casualty(a.target, a.state, count, a.horse);
        // Scripted deaths add to losses only with asLoss (ADR 0012 S-16, S-49); a later
        // scripted actorDied or memberDied is a repeat and never counts again.
        if (a.state === 'dead' && this.actorDefs.has(a.target)) this.deadActors.add(a.target);
        if (a.state === 'dead' && a.asLoss && !alreadyDead) this.stats.losses += count;
        return false;
      }
    }
  }

  private awaitThen(p: PromiseLike<unknown>, what: string, then: () => void): void {
    const epoch = this.epoch;
    const queue = (): void => {
      this.completions.push({ epoch, run: then });
    };
    p.then(queue, (error: unknown) => {
      this.note('warn', `${what} failed: ${String(error)}`);
      queue();
    });
  }

  private awaitAll(list: Array<PromiseLike<unknown>>, what: string, then: () => void): void {
    let left = list.length;
    const epoch = this.epoch;
    if (left === 0) {
      this.completions.push({ epoch, run: then });
      return;
    }
    const one = (): void => {
      if (--left === 0) this.completions.push({ epoch, run: then });
    };
    for (const p of list) {
      p.then(one, (error: unknown) => {
        this.note('warn', `${what} failed: ${String(error)}`);
        one();
      });
    }
  }

  private setObjectiveState(id: string, state: ObjectiveState): void {
    const def = this.objectiveDefs.get(id);
    if (!def) {
      this.note('warn', `unknown objective ${id}`);
      return;
    }
    const prev = this.objectives.get(id) ?? 'hidden';
    if (prev === state) return;
    this.objectives.set(id, state);
    this.note('objective', `${id} ${state}`);
    this.ui.setObjective(id, def.text, state, def.kind === 'optional');
    if (def.marker) {
      if (state === 'active') this.showMarker(def.marker);
      else if (prev === 'active') this.hideMarker(def.marker);
    }
    if (state === 'complete' && def.onComplete) this.spawn(def.onComplete, `objective:${id}`);
    if (state === 'failed' && def.onFail) this.spawn(def.onFail, `objective:${id}:fail`);
  }

  /** Meters back at the data's opening values (constructor, restore). */
  private resetMeters(): void {
    this.meters.clear();
    this.meterSent.clear();
    for (const md of this.meterDefs.values())
      this.meters.set(md.id, {
        value: Math.min(1, Math.max(0, md.start ?? 0)),
        rate: md.rate ?? 0,
      });
  }

  private applyMeter(a: MeterOrder): void {
    const m = this.meters.get(a.meter);
    if (!m) {
      this.note('warn', `unknown meter ${a.meter}`);
      return;
    }
    if (a.set !== undefined) m.value = Math.min(1, Math.max(0, a.set));
    if (a.add !== undefined) m.value = Math.min(1, Math.max(0, m.value + a.add));
    if (a.rate !== undefined) m.rate = a.rate;
    this.note('action', `meter ${a.meter} ${m.value.toFixed(3)} rate ${m.rate}`);
    this.notifyMeters(true);
  }

  /** Tells the HUD about meters that moved (all of them with `force`). */
  private notifyMeters(force: boolean): void {
    if (!this.ui.setMeter) return;
    for (const [id, m] of this.meters) {
      const sent = this.meterSent.get(id);
      if (
        !force &&
        sent &&
        (this.elapsed - sent.at < METER_NOTIFY_EVERY ||
          Math.abs(m.value - sent.value) < METER_NOTIFY_STEP)
      )
        continue;
      this.meterSent.set(id, { value: m.value, at: this.elapsed });
      this.ui.setMeter(id, this.meterDefs.get(id)?.label ?? id, m.value);
    }
  }

  private showMarker(id: string): void {
    if (this.markers.has(id)) return;
    this.markers.add(id);
    this.world.showMarker(id);
  }

  private hideMarker(id: string): void {
    if (!this.markers.delete(id)) return;
    this.world.hideMarker(id);
  }

  private playDialogue(id: string): void {
    const lines = this.def.dialogue[id];
    if (!lines) {
      this.note('warn', `unknown dialogue ${id}`);
      return;
    }
    this.note('action', `dialogue ${id}`);
    this.dialogues.push(id);
    this.awaitThen(this.world.playDialogue(lines), `dialogue ${id}`, () => {
      const i = this.dialogues.indexOf(id);
      if (i >= 0) this.dialogues.splice(i, 1);
      this.dialoguesDone.add(id);
    });
  }

  private requestChoice(node: string): void {
    if (!this.choiceDefs.has(node)) {
      this.note('warn', `unknown choice ${node}`);
      return;
    }
    if (this.choice !== null || this.holds > 0 || this.endingSoon()) {
      this.choiceQueue.push(node);
      this.note('choice', `${node} queued`);
      return;
    }
    this.presentChoice(node);
  }

  private presentChoice(node: string): void {
    const def = this.choiceDefs.get(node);
    if (!def) return;
    this.choice = node;
    this.note('choice', `${node} open`);
    this.world.setChoiceFreeze(true);
    const timer = def.timerSeconds ?? this.timerSetting;
    const epoch = this.epoch;
    this.ui.presentChoice(def, timer).then(
      (option) => this.completions.push({ epoch, run: () => this.resolveChoice(node, option) }),
      (error: unknown) => {
        this.note('warn', `choice ${node} failed: ${String(error)}`);
        this.completions.push({ epoch, run: () => this.resolveChoice(node, null) });
      },
    );
  }

  private resolveChoice(node: string, option: string | null): void {
    if (this.choice !== node) return;
    const def = this.choiceDefs.get(node);
    if (!def) return;
    const opt = option === null ? undefined : def.options.find((o) => o.id === option);
    if (option !== null && !opt) this.note('warn', `unknown option ${option} in ${node}; hesitate`);
    this.choice = null;
    this.world.setChoiceFreeze(false);
    this.choices.delete(node);
    this.choices.set(node, opt ? opt.id : null);
    this.note('choice', `${node} -> ${opt ? opt.id : 'hesitate'}`);
    this.spawn(opt ? opt.do : def.hesitate.do, `choice:${node}:${opt ? opt.id : 'hesitate'}`);
  }

  private roleRounds(role: RoleDef): number {
    return role.rounds !== undefined ? Math.max(0, Math.floor(role.rounds)) : this.defaultRounds;
  }

  private stageDef(id: string): StageDef | undefined {
    if (id === START_STAGE) return { id: START_STAGE, map: this.def.map };
    return this.stageDefs.get(id);
  }

  private roleChange(segment: string): { change: RoleChange; card?: CardDef } | undefined {
    if (segment === MAIN_ROLE) return { change: { segment: MAIN_ROLE, role: this.def.role } };
    const s = this.segmentDefs.get(segment);
    if (!s) return undefined;
    return { change: { segment: s.id, role: s.role, spawn: s.spawn }, card: s.card };
  }

  private enterStage(id: string, thread: Thread): boolean {
    if (id === this.stage) return false;
    const stage = this.stageDef(id);
    if (!stage) {
      this.note('warn', `unknown stage ${id}`);
      return false;
    }
    this.note('stage', `${this.stage} -> ${id}`);
    this.holds++;
    this.stage = id;
    // The player and everyone else move to another map; the world reports zones afresh.
    this.zones.clear();
    const ops: Array<PromiseLike<void>> = [];
    if (stage.card) ops.push(this.ui.showCard(stage.card, 'stage'));
    ops.push(this.world.loadStage(stage));
    this.awaitAll(ops, `stage ${id}`, () => {
      this.loadedStage = id;
      this.holds--;
      this.run(thread);
    });
    return true;
  }

  private switchRole(segment: string, thread: Thread, freeze = false): boolean {
    if (segment === this.segment) return false;
    const rc = this.roleChange(segment);
    if (!rc) {
      this.note('warn', `unknown segment ${segment}`);
      return false;
    }
    if (freeze) rc.change.freeze = true;
    this.note('role', `${this.segment} -> ${segment}`);
    this.holds++;
    this.segment = segment;
    for (const who of this.zones.values()) who.delete('player');
    const ops: Array<PromiseLike<void>> = [];
    if (rc.card) ops.push(this.ui.showCard(rc.card, 'segment'));
    ops.push(this.world.switchRole(rc.change));
    this.awaitAll(ops, `role ${segment}`, () => {
      this.worldSegment = segment;
      // Each role starts with its own cartridges (ADR 0012 S-27), main role included.
      this.rounds = this.roleRounds(rc.change.role);
      this.world.setPlayerRounds(this.rounds);
      // Only a change of state is sent, so a mission with no empty start sends nothing.
      const empty = rc.change.role.loaded === false;
      if (empty !== this.emptyStart) {
        this.emptyStart = empty;
        this.world.setPlayerLoaded?.(!empty);
      }
      this.holds--;
      this.run(thread);
    });
    return true;
  }

  /**
   * Tells the world the combined weapon locks when they changed (`force`: always, after a
   * restore). Fire is refused by a hard lock or while alertness is under `fireBelow`.
   */
  private syncWeaponLock(force: boolean): void {
    const w = this.weaponLock;
    const next: WeaponLocks = { reload: w.reload, fire: w.fire || this.alertness < w.fireBelow };
    if (!force && next.reload === this.lockSent.reload && next.fire === this.lockSent.fire) return;
    this.lockSent = next;
    this.world.setWeaponLock?.({ ...next });
  }

  private takeCheckpoint(id: string): void {
    const data: CheckpointData = {
      checkpointId: id,
      runtime: this.state(),
      world: structuredClone(this.world.captureWorld()),
    };
    this.lastCheckpointValue = data;
    this.note('checkpoint', id);
    this.ui.notifyCheckpoint(this.checkpointLabels.get(id) ?? id);
    this.options.onCheckpoint?.(data);
  }

  private resumeFromCheckpoint(
    snapshot: WorldSnapshot,
    threads: ScriptThreadState[],
    choice: string | null,
    dialogues: string[],
  ): void {
    this.world.restoreWorld(structuredClone(snapshot));
    this.world.setAlertness(this.alertness);
    this.world.setPlayerRounds(this.rounds);
    this.syncWeaponLock(true);
    this.notifyMeters(true);
    for (const m of this.allMarkers) {
      if (this.markers.has(m)) this.world.showMarker(m);
      else this.world.hideMarker(m);
    }
    for (const o of this.def.objectives) {
      this.ui.setObjective(
        o.id,
        o.text,
        this.objectives.get(o.id) ?? 'hidden',
        o.kind === 'optional',
      );
    }
    for (const d of dialogues) this.playDialogue(d);
    if (choice !== null) this.choiceQueue.unshift(choice);
    this.drainChoices();
    // A nested list (an objective's onComplete inside a trigger's list) was saved after
    // its parent; run innermost first, as it ran originally, but keep the saved order.
    for (let i = threads.length - 1; i >= 0; i--) {
      const t = threads[i] as ScriptThreadState;
      const thread: Thread = {
        source: t.source,
        actions: t.actions,
        pc: t.pc,
        waiting: false,
        epoch: this.epoch,
      };
      this.threads.unshift(thread);
      this.run(thread);
    }
  }

  private end(outcomeId: string, source: string, failMessage?: string): void {
    if (this.phaseValue !== 'play') return;
    const outcome = this.outcomeDefs.get(outcomeId);
    if (!outcome) this.note('warn', `unknown outcome ${outcomeId}`);
    if (this.choice !== null) {
      this.ui.closeChoice();
      this.world.setChoiceFreeze(false);
      this.choice = null;
    }
    this.choiceQueue = [];
    this.phaseValue = 'ended';
    this.threads = [];
    this.completions = [];
    this.events = [];

    const stats = this.missionStats();
    const kind = outcome?.kind ?? 'fail';
    const result: MissionResult = {
      missionId: this.def.id,
      outcome: outcomeId,
      kind,
      title: outcome?.title ?? outcomeId,
      summary: outcome?.summary ?? '',
      elapsedSeconds: this.elapsed,
      stats,
      choices: [],
      choicesDiscovered: [],
    };
    if (failMessage !== undefined) result.failMessage = failMessage;
    if (outcome && kind === 'pass') {
      const g = gradeMission(this.def.grading, stats, outcome.gradeCap);
      result.score = g.score;
      result.grade = g.grade;
    }
    for (const [node, option] of this.choices) {
      const def = this.choiceDefs.get(node);
      if (!def) continue;
      const opt = option === null ? undefined : def.options.find((o) => o.id === option);
      result.choices.push({
        node,
        option: opt ? opt.id : null,
        summary: opt ? opt.summary : def.hesitate.summary,
      });
      result.choicesDiscovered.push(`${node}:${opt ? opt.id : 'hesitate'}`);
    }
    this.resultValue = result;
    this.note(
      'end',
      `${outcomeId} (${kind}) via ${source}${result.grade ? ` grade ${result.grade}` : ''}`,
    );
    this.ui.showOutcome(result);
    this.options.onEnd?.(result);
  }

  private note(kind: MissionLogEntry['kind'], text: string): void {
    this.logEntries.push({ tick: this.ticks, t: Math.round(this.elapsed * 100) / 100, kind, text });
    if (this.logEntries.length > this.logSize) this.logEntries.shift();
  }
}

function describeEvent(e: MissionEvent): string {
  switch (e.type) {
    case 'enterZone':
    case 'exitZone':
      return `${e.type} ${e.zone} ${e.who}`;
    case 'actorDied':
      return `actorDied ${e.actor}${e.scripted ? ' (scripted)' : ''}`;
    case 'memberDied':
      return `memberDied ${e.group}${e.scripted ? ' (scripted)' : ''}`;
    case 'groupStrength':
      return `groupStrength ${e.group} ${e.fractionRemaining}`;
    case 'interact':
      return `interact ${e.target}`;
    case 'playerMounted':
      return `playerMounted ${String(e.mounted)}`;
    case 'shotFired':
      return `shotFired${e.hit === undefined ? '' : e.hit ? ' hit' : ' miss'}`;
    case 'shotHit':
      return `shotHit${e.target ? ` ${e.target}` : ''}`;
    case 'boatState':
      return `boatState ${e.aboard ? `aboard ${e.gear}${e.low ? ' low' : ''}` : 'ashore'}${e.load ? ` load ${e.load}` : ''}${e.swamped ? ' swamped' : ''}${e.lantern ? ' lantern' : ''}`;
    case 'spotted':
      return `spotted ${e.by} ${e.on ? 'on' : 'off'}`;
    default:
      return e.type;
  }
}
