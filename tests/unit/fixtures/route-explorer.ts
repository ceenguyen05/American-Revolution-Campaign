import { MissionRuntime } from '../../../src/missions/runtime';
import { evaluateCondition, type ConditionFacts } from '../../../src/missions/runtime-conditions';
import type {
  MissionEvent,
  MissionResult,
  MissionRuntimeState,
} from '../../../src/missions/runtime-api';
import type { Condition, MissionDef } from '../../../src/missions/schema';
import { FakeHost } from './fake-mission-host';

/**
 * Route explorer (L-44): plays a mission through the real MissionRuntime with a fake world and a
 * patient, perfect player. Every `gapS` seconds it reports the world events that one waiting
 * trigger or objective needs (a zone entered, a thing used), once that item's other conditions
 * (flags, choices, timers, dialogue, objectives) hold, so the script's own timers run between the
 * player's steps. Each open choice is answered from a pick list. The search over the picks is
 * either `coverage` (every option of every choice that can be reached, and the hesitation, is taken
 * on at least one route) or `all` (every route, up to `maxRoutes`).
 *
 * It does not simulate combat, wounds or meters: routes that need them (a fail by death, heat or a
 * swamped boat) are not reached, and a trigger that only a shot or a wound can fire stays unfired.
 */
const DT = 1 / 60;
/** Mission seconds a route may run before it counts as stuck. */
const LIMIT_S = 2400;
/** Seconds without a new trigger, objective change or choice before a route counts as stuck. */
const IDLE_S = 600;

export interface Route {
  /** Option ids picked at each choice, in order (null = hesitated). */
  picks: Array<string | null>;
  /** The choice nodes met, in order. */
  nodes: string[];
  outcome: string | null;
  kind: MissionResult['kind'] | null;
  result: MissionResult | null;
  seconds: number;
  stuck: string | null;
  fired: string[];
}

export interface Exploration {
  routes: Route[];
  /** The search stopped at `maxRoutes` with routes left. */
  capped: boolean;
  /** Outcome ids reached by at least one route. */
  outcomes: Set<string>;
  /** Triggers fired by at least one route. */
  fired: Set<string>;
  /** `node:option` (`node:hesitate`) pairs taken by at least one route. */
  taken: Set<string>;
}

export interface ExploreOptions {
  mode?: 'coverage' | 'all';
  maxRoutes?: number;
  gapS?: number;
  /** Event types the player never causes (see `reportUnits`). */
  avoid?: readonly string[];
}

type Truth = true | false | 'event';

export function factsOf(s: MissionRuntimeState, stats: unknown): ConditionFacts {
  const f = s.facts;
  return {
    flag: (id) => s.flags[id],
    objective: (id) => s.objectives[id] ?? 'hidden',
    choice: (n) => (n in s.choices ? s.choices[n] : undefined),
    inZone: (z, who) => (f.zones[z] ?? []).includes(who),
    actorDead: (a) => f.deadActors.includes(a),
    groupStrength: (g) => f.groupStrength[g],
    timer: (t) => s.timers[t],
    dialogueDone: (d) => f.dialoguesDone.includes(d),
    interacted: (t) => f.interacted.includes(t),
    playerDead: () => f.playerDead,
    playerMounted: () => f.mounted,
    detections: () => s.stats.detections,
    shotsFired: () => s.stats.shotsFired,
    rounds: () => f.rounds,
    boatLow: () => f.boat?.low ?? false,
    boatSwamped: () => f.boat?.swamped ?? false,
    boatLoad: () => f.boat?.load ?? 0,
    lanternLit: () => f.boat?.lantern ?? false,
    stat: (n) => (stats as unknown as Record<string, number>)[n] ?? 0,
    spotted: (by) => (f.spotted ?? []).some((x) => by === undefined || x === by),
    meter: (id) => s.meters?.[id]?.value ?? 0,
  };
}

export type Boat = { low: boolean; gear: 'rest'; load?: number; lantern?: boolean };

export function boatOf(s: MissionRuntimeState): Boat {
  const b = s.facts.boat;
  return {
    low: b?.low ?? false,
    gear: (b?.gear ?? 'rest') as 'rest',
    ...(b?.load ? { load: b.load } : {}),
    ...(b?.lantern ? { lantern: true } : {}),
  };
}

/** The world event that would make a leaf condition true, or null when only the script can. */
function eventFor(c: Condition, boat: Boat): MissionEvent | null {
  switch (c.kind) {
    case 'inZone':
      return { type: 'enterZone', zone: c.zone, who: c.who ?? 'player' };
    case 'interact':
      return { type: 'interact', target: c.target };
    case 'actorDead':
      return { type: 'actorDied', actor: c.actor };
    case 'groupDefeated':
      return { type: 'groupStrength', group: c.group, fractionRemaining: 1 - (c.fraction ?? 1) };
    case 'playerMounted':
      return { type: 'playerMounted', mounted: c.mounted };
    case 'playerDead':
      return { type: 'playerDied' };
    case 'detected':
      return { type: 'detected' };
    case 'playerFired':
      return { type: 'shotFired' };
    case 'spotted':
      return { type: 'spotted', by: c.by ?? 'any', on: true };
    case 'boatLow':
      return { type: 'boatState', ...boat, aboard: true, low: true };
    case 'boatLoadAtLeast':
      return { type: 'boatState', ...boat, aboard: true, load: c.load };
    case 'lanternLit':
      return { type: 'boatState', ...boat, aboard: true, lantern: true };
    default:
      return null;
  }
}

const EVENT_LEAVES = new Set([
  'inZone',
  'interact',
  'actorDead',
  'groupDefeated',
  'playerMounted',
  'playerDead',
  'detected',
  'playerFired',
  'spotted',
  'boatLow',
  'boatLoadAtLeast',
  'lanternLit',
]);

/** Ternary truth: `event` means "true once the world reports the event leaves". */
function truth(c: Condition, f: ConditionFacts): Truth {
  if (c.kind === 'all') {
    let ev = false;
    for (const s of c.of) {
      const t = truth(s, f);
      if (t === false) return false;
      if (t === 'event') ev = true;
    }
    return ev ? 'event' : true;
  }
  if (c.kind === 'any') {
    let ev = false;
    for (const s of c.of) {
      const t = truth(s, f);
      if (t === true) return true;
      if (t === 'event') ev = true;
    }
    return ev ? 'event' : false;
  }
  if (c.kind === 'not') return truth(c.of, f) === true ? false : true;
  if (EVENT_LEAVES.has(c.kind)) return evaluateCondition(c, f) ? true : 'event';
  return evaluateCondition(c, f);
}

function needs(c: Condition, f: ConditionFacts, boat: Boat, out: MissionEvent[]): void {
  if (c.kind === 'all') {
    for (const s of c.of) if (truth(s, f) === 'event') needs(s, f, boat, out);
  } else if (c.kind === 'any') {
    const s = c.of.find((x) => truth(x, f) === 'event');
    if (s) needs(s, f, boat, out);
  } else if (c.kind !== 'not') {
    const e = eventFor(c, boat);
    if (e) out.push(e);
  }
}

/**
 * The reports a patient player could make now: for each trigger or active objective that waits on
 * world events (and whose other conditions hold), the events that would satisfy it. Event types in
 * `avoid` are never reported (a player who keeps out of sight is never spotted).
 */
export function reportUnits(
  def: MissionDef,
  s: MissionRuntimeState,
  f: ConditionFacts,
  avoid: ReadonlySet<string> = new Set(),
): Array<{ id: string; ev: MissionEvent[] }> {
  const boat = boatOf(s);
  const units: Array<{ id: string; ev: MissionEvent[] }> = [];
  const add = (id: string, when: Condition): void => {
    if (truth(when, f) !== 'event') return;
    const ev: MissionEvent[] = [];
    needs(when, f, boat, ev);
    if (ev.length > 0 && !ev.some((e) => avoid.has(e.type))) units.push({ id, ev });
  };
  for (const t of def.triggers) {
    if (s.firedTriggers.includes(t.id) && !t.repeat) continue;
    add(`t:${t.id}`, t.when);
  }
  for (const o of def.objectives) {
    if (!o.completeWhen || s.objectives[o.id] !== 'active') continue;
    add(`o:${o.id}`, o.completeWhen);
  }
  return units;
}

interface Run {
  route: Route;
  /** Per choice met beyond the forced picks: its node, position and the options it offered. */
  open: Array<{ at: number; node: string; options: Array<string | null> }>;
}

function play(
  def: MissionDef,
  forced: ReadonlyArray<string | null>,
  gapS: number,
  focus?: Condition,
  avoid: ReadonlySet<string> = new Set(),
): Run {
  const host = new FakeHost({ auto: true });
  const rt = new MissionRuntime(def, { world: host.world, ui: host.ui });
  rt.start();
  const route: Route = {
    picks: [],
    nodes: [],
    outcome: null,
    kind: null,
    result: null,
    seconds: 0,
    stuck: null,
    fired: [],
  };
  const open: Run['open'] = [];
  let idle = 0;
  let sig = '';
  let lastPush = -999;
  const attempts = new Map<string, number>();
  for (let sec = 0; sec < LIMIT_S && !rt.result; sec++) {
    for (let i = 0; i < 60 && !rt.result; i++) {
      rt.tick(DT);
      while (host.choiceOpen && !rt.result) {
        const node = def.choices.find((n) => n.id === host.choiceOpen!.node)!;
        const idx = route.picks.length;
        const options: Array<string | null> = [...node.options.map((o) => o.id), null];
        let pick: string | null;
        if (idx < forced.length) pick = forced[idx]!;
        else {
          pick = options[0]!;
          open.push({ at: idx, node: node.id, options });
        }
        route.picks.push(pick);
        route.nodes.push(node.id);
        host.choose(pick);
        rt.tick(DT);
      }
    }
    if (rt.result) break;
    const s = rt.state();
    const f = factsOf(s, rt.missionStats());
    const boat = boatOf(s);
    // A fail probe: from 20 s on, report what the fail condition itself waits on, every second.
    if (focus && sec >= 20 && truth(focus, f) === 'event') {
      const ev: MissionEvent[] = [];
      needs(focus, f, boat, ev);
      for (const e of ev) rt.push(e);
    }
    if (sec - lastPush >= gapS) {
      const units = reportUnits(def, s, f, avoid);
      // A unit three reports did not satisfy is skipped (a role switch can clear the zones, so a
      // report is repeated while its leaf stays false).
      const unit = units.find((u) => (attempts.get(u.id) ?? 0) < 3);
      if (unit) {
        attempts.set(unit.id, (attempts.get(unit.id) ?? 0) + 1);
        for (const e of unit.ev) rt.push(e);
        lastPush = sec;
      }
    }
    const next = `${s.firedTriggers.length}|${Object.values(s.objectives).join('')}|${route.picks.length}|${s.stage}|${s.segment}`;
    idle = next === sig ? idle + 1 : 0;
    sig = next;
    if (idle > IDLE_S) {
      route.stuck = `idle ${IDLE_S}s at ${Math.round(s.elapsedSeconds)}s, stage ${s.stage}`;
      break;
    }
  }
  const state = rt.state();
  route.fired = state.firedTriggers;
  route.seconds = Math.round(state.elapsedSeconds);
  const result = rt.result;
  if (result) {
    route.outcome = result.outcome;
    route.kind = result.kind;
    route.result = result;
  } else if (!route.stuck) route.stuck = `no ending in ${LIMIT_S}s`;
  return { route, open };
}

/**
 * Plays the default route (first option at every choice) and, from 20 s on, reports the events a
 * fail condition waits on, at a quick and then at slower paces (a fail timer needs a slow player).
 * Returns the last route; its outcome is the fail's own when the fail was reached.
 */
export function probeFail(def: MissionDef, failId: string): Route {
  const fail = def.failConditions.find((f) => f.id === failId);
  if (!fail) throw new Error(`no fail condition ${failId}`);
  // A slower player gives a fail timer the time to run out before the script's own steps.
  let last!: Route;
  for (const gapS of [12, 60, 150]) {
    last = play(def, [], gapS, fail.when).route;
    if (last.outcome === fail.outcome) break;
  }
  return last;
}

const pairOf = (node: string, option: string | null): string =>
  `${node}:${option === null ? 'hesitate' : option}`;

export function explore(def: MissionDef, options: ExploreOptions = {}): Exploration {
  const mode = options.mode ?? 'coverage';
  const maxRoutes = options.maxRoutes ?? (mode === 'all' ? 600 : 200);
  const gapS = options.gapS ?? 12;
  const routes: Route[] = [];
  const queue: Array<Array<string | null>> = [[]];
  const queued = new Set<string>();
  const taken = new Set<string>();
  let capped = false;
  while (queue.length > 0) {
    if (routes.length >= maxRoutes) {
      capped = true;
      break;
    }
    // Breadth first: the early choices vary first, so a cap still covers the opening nodes.
    const forced = queue.shift()!;
    const { route, open } = play(def, forced, gapS, undefined, new Set(options.avoid ?? []));
    routes.push(route);
    route.nodes.forEach((n, i) => taken.add(pairOf(n, route.picks[i]!)));
    for (const o of open) {
      const base = route.picks.slice(0, o.at);
      for (let k = 1; k < o.options.length; k++) {
        const pair = pairOf(o.node, o.options[k]!);
        if (mode === 'coverage') {
          if (queued.has(pair)) continue;
          queued.add(pair);
        }
        queue.push([...base, o.options[k]!]);
      }
    }
  }
  const outcomes = new Set<string>();
  const fired = new Set<string>();
  for (const r of routes) {
    if (r.outcome) outcomes.add(r.outcome);
    for (const t of r.fired) fired.add(t);
  }
  return { routes, capped, outcomes, fired, taken };
}
