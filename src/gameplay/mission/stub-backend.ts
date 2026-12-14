/**
 * Stand-in world and UI for the mission host until real NPCs, cutscenes, cards and choice
 * cards exist (Q-00 and level-ui replace them piece by piece). Every call is logged.
 * Timed hooks (dialogue, cutscene, card, stage load, role swap) complete after a fixed
 * amount of sim time, counted in `advance()` from the fixed step, so test runs are
 * step-exact. Choices wait for `choose()`; with `autoHesitate` the timer runs in real time.
 */
import { captionDurationMs } from '../../missions/captions';
import { Deferred } from '../../missions/deferred';
import type {
  CardOptions,
  MissionResult,
  MissionUi,
  MissionWorld,
  RoleChange,
  WorldSnapshot,
} from '../../missions/runtime-api';
import type {
  CaptionLine,
  CardDef,
  ChoiceNodeDef,
  MissionDef,
  StageDef,
} from '../../missions/schema';

export const STUB_CARD_SECONDS = 3;
export const STUB_STAGE_LOAD_SECONDS = 0.5;
export const STUB_ROLE_SWAP_SECONDS = 0.25;
const CALL_LOG_SIZE = 200;

interface Job {
  left: number;
  label: string;
  d: Deferred<void>;
}

export interface StubChoice {
  node: string;
  options: string[];
  timer: number | null;
  /** Real seconds left (autoHesitate only). */
  left: number | null;
}

export interface StubBackendOptions {
  /** Step counter for the call log. */
  now?: () => number;
  /** Let the choice timer run out in real time (normal play). Off in `?test=1`. */
  autoHesitate?: boolean;
  /** Engine bullet-time; called by `world.setChoiceFreeze`. */
  setChoiceFreeze?: (active: boolean) => void;
}

export class StubMissionBackend {
  readonly world: MissionWorld;
  readonly ui: MissionUi;
  private readonly callLog: string[] = [];
  private readonly jobs: Job[] = [];
  private pendingChoice: (StubChoice & { d: Deferred<string | null> }) | null = null;
  private readonly spawned = new Set<string>();
  private readonly behaviors = new Map<string, string>();
  private readonly objectives = new Map<string, string>();
  private outcome: MissionResult | null = null;
  /** Last cartridge count the runtime set (the stub has no musket to spend them). */
  rounds = 0;

  constructor(
    private readonly def: MissionDef,
    private readonly options: StubBackendOptions = {},
  ) {
    for (const g of def.groups) if (g.initial !== false && !g.stage) this.spawned.add(g.id);
    for (const a of def.actors) this.behaviors.set(a.id, a.behavior);
    for (const g of def.groups) this.behaviors.set(g.id, g.behavior);
    this.world = {
      spawnGroup: (id) => {
        this.spawned.add(id);
        this.log(`spawnGroup ${id}`);
      },
      despawnGroup: (id) => {
        this.spawned.delete(id);
        this.log(`despawnGroup ${id}`);
      },
      setBehavior: (target, behavior) => {
        this.behaviors.set(target, behavior);
        this.log(`setBehavior ${target} ${behavior}`);
      },
      setAlertness: (level) => this.log(`setAlertness ${level}`),
      showMarker: (id) => this.log(`showMarker ${id}`),
      hideMarker: (id) => this.log(`hideMarker ${id}`),
      playDialogue: (lines: readonly CaptionLine[]) => {
        const seconds = lines.reduce((s, l) => s + captionDurationMs(l) / 1000, 0);
        return this.job(`playDialogue ${lines.length} lines`, seconds);
      },
      playCutscene: (id) => {
        const cut = this.def.cutscenes.find((c) => c.id === id);
        const seconds = cut ? cut.shots.reduce((s, shot) => s + shot.seconds, 0) : 1;
        // S-52 cues: logged only; the audio system (AU-01) plays them later.
        for (const cue of cut?.cues ?? []) this.log(`cutscene cue ${cue.sound} at ${cue.at}`);
        return this.job(`playCutscene ${id}`, seconds);
      },
      setChoiceFreeze: (active) => {
        this.log(`setChoiceFreeze ${String(active)}`);
        this.options.setChoiceFreeze?.(active);
      },
      setEnvironment: (c) => this.log(`setEnvironment ${JSON.stringify(c)}`),
      loadStage: (stage: StageDef) => {
        this.spawned.clear();
        for (const g of this.def.groups) {
          if (g.initial !== false && (g.stage ?? 'start') === stage.id) this.spawned.add(g.id);
        }
        return this.job(`loadStage ${stage.id}`, STUB_STAGE_LOAD_SECONDS);
      },
      switchRole: (change: RoleChange) => {
        return this.job(`switchRole ${change.segment}`, STUB_ROLE_SWAP_SECONDS);
      },
      playSound: (sound, at, loop) =>
        this.log(`playSound ${sound}${at ? ` at ${at}` : ''}${loop ? ' loop' : ''}`),
      stopSound: (sound) => this.log(`stopSound ${sound}`),
      casualty: (target, state, count, horse) =>
        this.log(`casualty ${target} ${state} ${count}${horse ? ` horse ${horse}` : ''}`),
      boat: (order) => this.log(`boat ${JSON.stringify(order)}`),
      horse: (order) => this.log(`horse ${JSON.stringify(order)}`),
      pair: (order) => this.log(`pair ${JSON.stringify(order)}`),
      unpair: (actor) => this.log(`unpair ${actor}`),
      setWeaponLock: (lock) => this.log(`setWeaponLock ${JSON.stringify(lock)}`),
      setPlayerLoaded: (loaded) => this.log(`setPlayerLoaded ${String(loaded)}`),
      setPlayerRounds: (rounds) => {
        this.rounds = rounds;
        this.log(`setPlayerRounds ${rounds}`);
      },
      captureWorld: (): WorldSnapshot => {
        this.log('captureWorld');
        return {
          player: { position: { x: 0, y: 0, z: 0 }, health: 100, mounted: false },
          systems: {
            stub: { spawned: [...this.spawned], behaviors: Object.fromEntries(this.behaviors) },
          },
        };
      },
      restoreWorld: (snapshot: WorldSnapshot) => {
        this.log('restoreWorld');
        const s = snapshot.systems['stub'] as
          { spawned: string[]; behaviors: Record<string, string> } | undefined;
        if (!s) return;
        this.spawned.clear();
        for (const g of s.spawned) this.spawned.add(g);
        this.behaviors.clear();
        for (const [k, v] of Object.entries(s.behaviors)) this.behaviors.set(k, v);
      },
    };
    this.ui = {
      setObjective: (id, _text, state) => {
        this.objectives.set(id, state);
        this.log(`setObjective ${id} ${state}`);
      },
      presentChoice: (node: ChoiceNodeDef, timer: number | null) => {
        this.log(`presentChoice ${node.id} ${timer === null ? 'no timer' : `${timer}s`}`);
        const d = new Deferred<string | null>();
        this.pendingChoice = {
          node: node.id,
          options: node.options.map((o) => o.id),
          timer,
          left: this.options.autoHesitate && timer !== null ? timer : null,
          d,
        };
        return d;
      },
      closeChoice: () => {
        this.log('closeChoice');
        this.pendingChoice = null;
      },
      notifyCheckpoint: (label) => this.log(`notifyCheckpoint ${label}`),
      showCard: (card: CardDef, kind, options?: CardOptions) =>
        this.job(
          `showCard ${kind} ${card.place.name}, ${card.date.label}${options?.text ? `: ${options.text}` : ''}`,
          options?.seconds ?? STUB_CARD_SECONDS,
        ),
      showOutcome: (result) => {
        this.outcome = result;
        this.log(`showOutcome ${result.outcome}${result.grade ? ` ${result.grade}` : ''}`);
      },
    };
  }

  /** Fixed step: timed hooks count down in sim seconds and complete in this step. */
  advance(dt: number): void {
    if (this.jobs.length === 0) return;
    for (let i = 0; i < this.jobs.length;) {
      const job = this.jobs[i] as Job;
      job.left -= dt;
      if (job.left <= 1e-9) {
        this.jobs.splice(i, 1);
        this.log(`done ${job.label}`);
        job.d.resolve();
      } else i++;
    }
  }

  /** Rendered frame: the choice timer (autoHesitate only) runs in real time. */
  frame(realDt: number): void {
    const c = this.pendingChoice;
    if (!c || c.left === null) return;
    c.left -= realDt;
    if (c.left <= 0) {
      this.log(`choice ${c.node} timed out`);
      this.choose(null);
    }
  }

  /** Answers the open choice; null = hesitate. Returns false if none is open. */
  choose(option: string | null): boolean {
    const c = this.pendingChoice;
    if (!c) return false;
    this.pendingChoice = null;
    c.d.resolve(option);
    return true;
  }

  get choice(): StubChoice | null {
    const c = this.pendingChoice;
    return c ? { node: c.node, options: c.options, timer: c.timer, left: c.left } : null;
  }

  get result(): MissionResult | null {
    return this.outcome;
  }

  get pendingJobs(): string[] {
    return this.jobs.map((j) => `${j.label} (${j.left.toFixed(2)}s)`);
  }

  calls(): readonly string[] {
    return this.callLog;
  }

  private job(label: string, seconds: number): Deferred<void> {
    this.log(label);
    const d = new Deferred<void>();
    this.jobs.push({ left: Math.max(0, seconds), label, d });
    return d;
  }

  private log(text: string): void {
    const step = this.options.now?.();
    this.callLog.push(step === undefined ? text : `${step} ${text}`);
    if (this.callLog.length > CALL_LOG_SIZE) this.callLog.shift();
  }
}
