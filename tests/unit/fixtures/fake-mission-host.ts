import { Deferred } from '../../../src/missions/deferred';
import type {
  CardOptions,
  MissionResult,
  MissionUi,
  MissionWorld,
  RoleChange,
  WorldSnapshot,
} from '../../../src/missions/runtime-api';
import type {
  CaptionLine,
  CardDef,
  ChoiceNodeDef,
  ObjectiveState,
  StageDef,
  Weather,
} from '../../../src/missions/schema';

interface Pending {
  kind: 'dialogue' | 'cutscene' | 'stage' | 'role' | 'card';
  id: string;
  d: Deferred<void>;
}

/**
 * Fake world + UI for runtime tests. Every call is logged as a string. Async hooks return
 * synchronous `Deferred`s: with `auto` they complete at once, otherwise the test calls
 * `complete(kind)`. Choices wait for `choose()`.
 */
export class FakeHost {
  readonly calls: string[] = [];
  readonly pending: Pending[] = [];
  auto: boolean;
  choiceOpen: { node: string; timer: number | null; d: Deferred<string | null> } | null = null;
  outcome: MissionResult | null = null;
  freeze = false;
  snapshots = 0;
  readonly world: MissionWorld;
  readonly ui: MissionUi;

  constructor(options: { auto?: boolean } = {}) {
    this.auto = options.auto ?? true;
    const wait = (kind: Pending['kind'], id: string): Deferred<void> => {
      const d = new Deferred<void>();
      if (this.auto) d.resolve();
      else this.pending.push({ kind, id, d });
      return d;
    };
    this.world = {
      spawnGroup: (id) => this.log(`spawnGroup ${id}`),
      despawnGroup: (id) => this.log(`despawnGroup ${id}`),
      setBehavior: (t, b) => this.log(`setBehavior ${t} ${b}`),
      setAlertness: (l) => this.log(`setAlertness ${l}`),
      showMarker: (id) => this.log(`showMarker ${id}`),
      hideMarker: (id) => this.log(`hideMarker ${id}`),
      playDialogue: (lines: readonly CaptionLine[]) => {
        const id = lines.map((l) => l.text.slice(0, 12)).join('|');
        this.log(`playDialogue ${lines.length}`);
        return wait('dialogue', id);
      },
      playCutscene: (id) => {
        this.log(`playCutscene ${id}`);
        return wait('cutscene', id);
      },
      setChoiceFreeze: (active) => {
        this.freeze = active;
        this.log(`setChoiceFreeze ${String(active)}`);
      },
      setEnvironment: (c: { weather?: Weather; hour?: number; transitionSeconds: number }) =>
        this.log(`setEnvironment ${JSON.stringify(c)}`),
      loadStage: (stage: StageDef) => {
        this.log(`loadStage ${stage.id}`);
        return wait('stage', stage.id);
      },
      switchRole: (change: RoleChange) => {
        this.log(
          `switchRole ${change.segment} ${change.role.title}${change.spawn ? ' spawn' : ''}`,
        );
        return wait('role', change.segment);
      },
      playSound: (...args: [string, string?]) =>
        this.log(`playSound ${args[0]}${args.length > 1 ? ` at ${String(args[1])}` : ''}`),
      casualty: (t, s, n, horse) =>
        this.log(`casualty ${t} ${s} ${n}${horse ? ` horse ${horse}` : ''}`),
      setPlayerRounds: (n) => this.log(`setPlayerRounds ${n}`),
      captureWorld: (): WorldSnapshot => {
        this.snapshots++;
        this.log('captureWorld');
        return {
          player: { position: { x: 1, y: 2, z: 3 }, health: 80, mounted: false },
          systems: { fake: { n: this.snapshots } },
        };
      },
      restoreWorld: (s: WorldSnapshot) => this.log(`restoreWorld ${JSON.stringify(s.systems)}`),
    };
    this.ui = {
      setObjective: (id, _text, state: ObjectiveState, optional) =>
        this.log(`setObjective ${id} ${state}${optional ? ' optional' : ''}`),
      presentChoice: (node: ChoiceNodeDef, timer: number | null) => {
        this.log(`presentChoice ${node.id} ${String(timer)}`);
        const d = new Deferred<string | null>();
        this.choiceOpen = { node: node.id, timer, d };
        return d;
      },
      closeChoice: () => {
        this.log('closeChoice');
        this.choiceOpen = null;
      },
      notifyCheckpoint: (label) => this.log(`notifyCheckpoint ${label}`),
      showCard: (card: CardDef, kind, options?: CardOptions) => {
        this.log(
          `showCard ${kind} ${card.place.name}${options ? ` ${JSON.stringify(options)}` : ''}`,
        );
        return wait('card', card.place.name);
      },
      showOutcome: (r) => {
        this.outcome = r;
        this.log(`showOutcome ${r.outcome}`);
      },
    };
  }

  log(line: string): void {
    this.calls.push(line);
  }

  /** Answers the open choice (null = hesitate). */
  choose(option: string | null): void {
    const c = this.choiceOpen;
    if (!c) throw new Error('no choice open');
    this.choiceOpen = null;
    c.d.resolve(option);
  }

  /** Completes the oldest pending async hook of a kind. */
  complete(kind: Pending['kind']): void {
    const i = this.pending.findIndex((p) => p.kind === kind);
    if (i < 0) throw new Error(`nothing pending of kind ${kind}`);
    const [p] = this.pending.splice(i, 1);
    p?.d.resolve();
  }

  /** Calls logged since `from` (an index into `calls`). */
  since(from: number): string[] {
    return this.calls.slice(from);
  }
}
