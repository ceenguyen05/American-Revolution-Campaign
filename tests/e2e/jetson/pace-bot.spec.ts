/**
 * J-6: walking pace bot. Measures how long a mission really takes when the player is WALKED
 * through it in the real build (opt-in: PACE=1).
 *
 * The bot runs inside the page. Each frame it steps the sim a few fixed steps (a real-time
 * multiplier, PACE_K), reads the runtime state, picks the marker of the active primary objective
 * (plus the optional ones the route lists), turns and walks to it through scripted input
 * (`__game.input`), answers choice cards after a human-like gap, presses the use key when a
 * target is offered, and watches for stalls. It never fires and never leaves a route to the
 * runtime: zone entries and uses are the level's own, from the player's real position.
 *
 * Env: PACE=1 (required), PACE_ONLY=<mission id>, PACE_OUT=<jsonl path>, PACE_GAIT=walk|run
 * (default walk: 2.0 m/s; run is 4.4 m/s), PACE_K (default 4: sim runs K times faster than the
 * wall clock, and captions with it), PACE_URL (default http://localhost:4281), PACE_PICKS (JSON
 * of choice picks that override the route), PACE_MAXMIN (mission-clock cap, default 30).
 * Local only; labelled MODE_30W_ALL, Chrome 159 headless, WebGL2, Low in the report.
 */
import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { test } from '@playwright/test';
import type {} from '../../../src/app/mission-boot';
import type {} from '../../../src/core/test-hook';
import * as data from '../../../src/missions/data';
import type { MissionDef, ZoneDef } from '../../../src/missions/schema';

// ---------------------------------------------------------------------------------------------
// Route table: one sensible main route per mission.
// ---------------------------------------------------------------------------------------------

interface Route {
  /** Short name of the route in the report. */
  name: string;
  /** Choice node to option id. A node not listed takes the option marked `historical`, else the first. */
  picks: Record<string, string>;
  /** Optional objectives the route goes for (their markers are walked to). */
  optional: string[];
  /** Objective ids to go for first, in this order, when several are active (else the nearest primary). */
  prefer?: string[];
  /** Go for the optional objectives before the primary marker (default: after). */
  optionalFirst?: boolean;
  /** Objective id (or any id) to marker id or [x, z] when the objective has no marker of its own. */
  hints: Record<string, string | [number, number]>;
  /** Also walk to the other shown markers when parked at an objective's marker with nothing changing (objectives whose marker lists only the first of several places). */
  wander?: boolean;
  /** Where to walk when nothing is active and no marker is shown (the script gives the player no pointer). */
  idleGoto?: [number, number];
  /** Named fail timers whose margin is reported. */
  timers: string[];
}

const ROUTES: Record<string, Route[]> = {
  'a5-trenton': [
    {
      name: 'main (historical picks)',
      picks: {},
      optional: [],
      hints: {},
      idleGoto: [-20, -330],
      timers: [],
    },
  ],
  'a1-the-walk': [
    {
      name: 'ford first, then home',
      picks: {},
      optional: [],
      prefer: ['o-ford', 'o-home'],
      hints: {},
      timers: ['t-wait', 't-dusk'],
    },
  ],
  'a2-monongahela': [
    {
      name: 'main (historical picks)',
      picks: {},
      optional: [],
      hints: {},
      idleGoto: [110, 0],
      wander: true,
      timers: [],
    },
  ],
  'a4-north-bridge': [
    {
      name: 'main (hint: volley line, the marker lies 40 m past it)',
      picks: {},
      optional: [],
      hints: { 'o-march': [75, 55], 'o-column': [75, 55] },
      timers: [],
    },
  ],
  'a5-oriskany': [
    {
      name: 'main (historical picks)',
      picks: {},
      optional: [],
      hints: {},
      wander: true,
      timers: [],
    },
  ],
  'a4-night-crossing': [
    {
      name: 'main (historical picks)',
      picks: {},
      optional: [],
      hints: {},
      idleGoto: [343, 3],
      timers: ['t-last'],
    },
  ],
  'a3-distributor': [
    {
      name: 'stay in (no optionals)',
      picks: { 'n-night': 'speak' },
      optional: [],
      hints: {},
      timers: [],
    },
    {
      name: 'to the elm, hear the Sheriff',
      picks: { 'n-night': 'speak' },
      optional: ['o-elm', 'o-sheriff'],
      hints: {},
      timers: [],
    },
  ],
  'a6-cowpens': [
    {
      name: 'hold, left, reform (no optionals)',
      picks: { 'n-line': 'hold', 'n-fall': 'left', 'n-turn': 'reform' },
      optional: [],
      hints: {},
      timers: ['t-dragoons'],
    },
    {
      name: 'hold, left, reform, runner and wounded man',
      picks: { 'n-line': 'hold', 'n-fall': 'left', 'n-turn': 'reform' },
      optional: ['o-wounded', 'o-runner'],
      optionalFirst: true,
      hints: {},
      timers: ['t-dragoons'],
    },
  ],
  'a6-camden': [
    {
      name: 'fall back, join, stay (no optionals)',
      picks: { 'n-line': 'fall', 'n-road': 'join', 'n-retreat': 'stay' },
      optional: [],
      hints: { 'o-road': [-145, -60] },
      timers: ['t-cut'],
    },
    {
      name: 'fall back, join, carry the lieutenant',
      picks: { 'n-line': 'fall', 'n-road': 'join', 'n-retreat': 'carry' },
      optional: ['o-wounded'],
      hints: { 'o-road': [-145, -60] },
      timers: ['t-cut'],
    },
  ],
  'a6-redoubts': [
    {
      name: 'silent, over, spare, hold',
      picks: { 'n-approach': 'silent', 'n-abatis': 'over', 'n-inside': 'spare', 'n-fr': 'hold' },
      optional: [],
      hints: { 'o-r9': [-206, -64] },
      timers: ['t-ten', 't-fr-ten'],
    },
    {
      name: 'silent, over, spare, hold, wounded man to the ambulance',
      picks: { 'n-approach': 'silent', 'n-abatis': 'over', 'n-inside': 'spare', 'n-fr': 'hold' },
      optional: ['o-carry'],
      optionalFirst: true,
      hints: { 'o-r9': [-206, -64] },
      timers: ['t-ten', 't-fr-ten'],
    },
  ],
  'a4-lexington-green': [
    {
      name: 'fall-in, to-wall, carry',
      picks: { 'n-drum': 'fall-in', 'n-disperse': 'to-wall', 'n-after': 'carry' },
      optional: ['o-wounded', 'o-roll'],
      hints: {},
      timers: ['t-muster-limit'],
    },
  ],
};

// ---------------------------------------------------------------------------------------------
// Node side: build the plan the bot reads in the page.
// ---------------------------------------------------------------------------------------------

interface Plan {
  id: string;
  route: Route;
  /** Marker id to [x, z, stage, tolerance, isZone]. */
  markers: Record<string, { x: number; z: number; stage: string; tol: number; zone: boolean }>;
  objectives: Array<{ id: string; kind: 'primary' | 'optional'; marker: string | null }>;
  interact: string[];
  actorIds: string[];
  /** Zone id to [x, z, r] for the fail and stall notes. */
  zones: Record<string, { x: number; z: number; r: number; stage: string }>;
  failTimers: string[];
  /** Actors the script sends somewhere (goto, ride, follow, march...): their motion is sampled. */
  watch: string[];
  /** Choice node to the option the history took (else the first): the default pick. */
  historical: Record<string, string>;
  /** Triggers that wait on someone other than the player to enter a zone. */
  assist: Array<{ trigger: string; zone: string; who: string }>;
}

// Every mission the data index exports (all 24 since the release; `unreleased.ts` is empty).
const ALL: MissionDef[] = Object.values(data).filter(
  (m): m is MissionDef =>
    typeof m === 'object' && m !== null && 'objectives' in m && 'triggers' in m,
);

function zoneCentre(z: ZoneDef): { x: number; z: number; r: number } {
  if (z.shape === 'polygon') {
    const n = z.points.length || 1;
    const x = z.points.reduce((s, p) => s + p.x, 0) / n;
    const zz = z.points.reduce((s, p) => s + p.z, 0) / n;
    const r = Math.max(...z.points.map((p) => Math.hypot(p.x - x, p.z - zz)));
    return { x, z: zz, r };
  }
  if (z.shape === 'box')
    return { x: z.center.x, z: z.center.z, r: Math.min(z.size.x, z.size.z) / 2 };
  return { x: z.center.x, z: z.center.z, r: z.radius };
}

function collectInteract(node: unknown, out: Set<string>): void {
  if (Array.isArray(node)) {
    for (const n of node) collectInteract(n, out);
  } else if (node && typeof node === 'object') {
    const o = node as Record<string, unknown>;
    if (o['kind'] === 'interact' && typeof o['target'] === 'string') out.add(o['target']);
    for (const k of Object.keys(o)) collectInteract(o[k], out);
  }
}

const MOVING =
  /^(goto|follow|ride|patrol|flee|column-march|walk|run|charge|retreat|approach|panic|open-order|skirmish|line-advance)/;

/** Actor ids that spawn with, or are later given, a behavior that moves them. */
function movers(def: MissionDef): string[] {
  const found = new Set<string>();
  const ids = new Set(def.actors.map((a) => a.id));
  for (const a of def.actors) if (MOVING.test(a.behavior)) found.add(a.id);
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const n of node) walk(n);
    } else if (node && typeof node === 'object') {
      const o = node as Record<string, unknown>;
      if (
        o['do'] === 'setBehavior' &&
        typeof o['target'] === 'string' &&
        typeof o['behavior'] === 'string'
      ) {
        if (ids.has(o['target']) && MOVING.test(o['behavior'])) found.add(o['target']);
      }
      for (const k of Object.keys(o)) walk(o[k]);
    }
  };
  walk([def.triggers, def.choices, def.objectives]);
  return [...found];
}

/** Timer ids a fail condition reads. */
function failTimerIds(def: MissionDef): string[] {
  const found = new Set<string>();
  const walk = (c: unknown): void => {
    if (Array.isArray(c)) c.forEach(walk);
    else if (c && typeof c === 'object') {
      const o = c as Record<string, unknown>;
      if (o['kind'] === 'timerElapsed' && typeof o['timer'] === 'string') found.add(o['timer']);
      for (const k of Object.keys(o)) walk(o[k]);
    }
  };
  walk(def.failConditions);
  return [...found];
}

/** Triggers whose condition needs a named actor or group in a zone (the world's job, not the player's). */
function assists(def: MissionDef): Array<{ trigger: string; zone: string; who: string }> {
  const out: Array<{ trigger: string; zone: string; who: string }> = [];
  for (const t of def.triggers) {
    if (t.repeat) continue;
    const walk = (c: unknown): void => {
      if (!c || typeof c !== 'object') return;
      const o = c as Record<string, unknown>;
      if (o['kind'] === 'inZone' && typeof o['who'] === 'string' && o['who'] !== 'player')
        out.push({ trigger: t.id, zone: String(o['zone']), who: o['who'] });
      else if (o['kind'] === 'not') return;
      else if (Array.isArray(o['of'])) o['of'].forEach(walk);
    };
    walk(t.when);
  }
  return out;
}

function buildPlan(def: MissionDef, route: Route): Plan {
  const stages: Array<[string, MissionDef['map']]> = [
    ['start', def.map],
    ...(def.stages ?? []).map((s): [string, MissionDef['map']] => [s.id, s.map]),
  ];
  const markers: Plan['markers'] = {};
  const zones: Plan['zones'] = {};
  for (const [stage, map] of stages) {
    for (const z of map.zones) zones[z.id] = { ...zoneCentre(z), stage };
    for (const k of map.markers) {
      const z = typeof k.at === 'string' ? map.zones.find((q) => q.id === k.at) : undefined;
      if (typeof k.at === 'string' && !z) continue;
      const c = z
        ? zoneCentre(z)
        : { x: (k.at as { x: number }).x, z: (k.at as { z: number }).z, r: 0 };
      markers[k.id] = {
        x: c.x,
        z: c.z,
        stage,
        zone: z !== undefined,
        // Inside a zone is enough: half its radius, at most 6 m. A bare marker is reached at 1.6 m.
        tol: z ? Math.max(1.5, Math.min(6, c.r * 0.5)) : 1.6,
      };
    }
  }
  const use = new Set<string>();
  collectInteract(
    [def.objectives, def.triggers, def.failConditions, def.segments, def.stages],
    use,
  );
  return {
    id: def.id,
    route,
    markers,
    objectives: def.objectives.map((o) => ({ id: o.id, kind: o.kind, marker: o.marker ?? null })),
    interact: [...use],
    actorIds: def.actors.map((a) => a.id),
    zones,
    failTimers: [...new Set([...route.timers, ...failTimerIds(def)])],
    watch: movers(def),
    assist: assists(def),
    historical: Object.fromEntries(
      def.choices.map((c) => [c.id, (c.options.find((o) => o.historical) ?? c.options[0])!.id]),
    ),
  };
}

// ---------------------------------------------------------------------------------------------
// Page side: the bot. Self-contained (serialised by page.evaluate); no outer references.
// ---------------------------------------------------------------------------------------------

interface BotOpts {
  gait: 'walk' | 'run';
  k: number;
  maxMin: number;
  choiceGapMs: number;
  picks: Record<string, string>;
  /** Player takes no damage (PACE_GOD=1): a passive walker would otherwise be shot in the battles. */
  god: boolean;
}

interface BotResult {
  outcome: string | null;
  kind: string | null;
  grade: string | null;
  missionSeconds: number;
  wallSeconds: number;
  heldWallSeconds: number;
  choiceWallSeconds: number;
  frames: number;
  avgFps: number;
  walkedMetres: number;
  objectives: Array<{ t: number; id: string; state: string }>;
  choices: Array<{
    t: number;
    node: string;
    pick: string | null;
    options: string[];
    at: number[];
    target: string | null;
    distance: number | null;
    walking: boolean;
  }>;
  stages: Array<{ t: number; stage: string; segment: string; at: number[] }>;
  timers: Record<
    string,
    { first: number; startedAt: number; minLeft: number; goneAt: number | null; hitZero: boolean }
  >;
  stalls: Array<Record<string, unknown>>;
  /** Waits of 60 s or more on the mission clock with nothing to do and no change in the script. */
  dead: Array<Record<string, unknown>>;
  /** World events the bot reported itself to get past a stall (an NPC group that never reached its zone). */
  assists: Array<Record<string, unknown>>;
  /** Mission seconds spent waiting before each assist (subtract for the net length). */
  wastedSeconds: number;
  /** Markers walked to for lack of an objective (30 s of nothing to do). */
  fallbacks: Array<Record<string, unknown>>;
  /** Single legs of 90 s or more spent walking to one marker. */
  longWalks: Array<Record<string, unknown>>;
  /** Per watched actor: samples, longest standstill (mission seconds) and furthest distance from where first seen. */
  /** Mission seconds spent aboard the player's boat (rowed at a steady stroke). */
  boatSeconds: number;
  /** Script flags set when the run ended (shows which optional steps really happened). */
  finalFlags: string[];
  actors: Record<string, { samples: number; stillMax: number; spread: number; moved: number }>;
  nudges: number;
  teleportNudges: number;
  detections: number;
  spottedSeen: string[];
  gaveUp: string | null;
  trail: Array<[number, number, number, string]>;
  stats: unknown;
}

async function runBot(arg: { plan: Plan; opt: BotOpts }): Promise<BotResult> {
  const { plan, opt } = arg;
  type Pose = { x: number; y: number; z: number; headingDeg: number; pitchDeg?: number };
  type Rt = {
    elapsedSeconds: number;
    flags: Record<string, unknown>;
    objectives: Record<string, string>;
    choices: Record<string, string | null>;
    timers: Record<string, number>;
    alertness: number;
    stage: string;
    segment: string;
    markers: string[];
    firedTriggers: string[];
    stats: { detections: number };
    facts: { mounted: boolean; spotted?: string[]; zones: Record<string, string[]> };
  };
  const w = window as unknown as {
    __game: {
      step(n: number): { simScale: number; sections: Record<string, unknown> };
      input(f: unknown[]): number;
      clearInput(): void;
      teleport(x: number, z: number, y?: number): void;
      command(name: string, ...a: unknown[]): unknown;
      mission: { state(): Rt | null; inject(event: unknown): void };
      state(): { simScale: number; sections: Record<string, unknown> };
    };
    __mission: {
      choice(): { node?: string; options?: Array<{ id: string } | string> } | null;
      choose(o: string | null): void;
      result(): { outcome: string; kind: string; grade?: string; stats: unknown } | null;
    };
    __pace?: Record<string, unknown>;
  };
  const g = w.__game;
  const DEG = Math.PI / 180;
  const raf = (): Promise<number> => new Promise((r) => requestAnimationFrame(r));
  const wrap = (a: number): number => ((((a + 180) % 360) + 360) % 360) - 180;
  const pose = (): Pose => g.command('player.pose') as Pose;
  const bearing = (p: Pose, x: number, z: number): number => Math.atan2(x - p.x, -(z - p.z)) / DEG;
  const round = (v: number, d = 1): number => Math.round(v * 10 ** d) / 10 ** d;

  const out: BotResult = {
    outcome: null,
    kind: null,
    grade: null,
    missionSeconds: 0,
    wallSeconds: 0,
    heldWallSeconds: 0,
    choiceWallSeconds: 0,
    frames: 0,
    avgFps: 0,
    walkedMetres: 0,
    objectives: [],
    choices: [],
    stages: [],
    timers: {},
    stalls: [],
    dead: [],
    longWalks: [],
    fallbacks: [],
    assists: [],
    wastedSeconds: 0,
    actors: {},
    boatSeconds: 0,
    finalFlags: [],
    nudges: 0,
    teleportNudges: 0,
    detections: 0,
    spottedSeen: [],
    gaveUp: null,
    trail: [],
    stats: null,
  };
  if (opt.god) g.command('npc', 'god', true);
  const wall0 = performance.now();
  let last = wall0;
  let carry = 0;
  let prevElapsed = 0;
  let prevObj: Record<string, string> = {};
  let prevChoices = 0;
  let prevStage = '';
  let prevSegment = '';
  let prevSig = '';
  let lastChangeAt = 0;
  let quietFrom: number | null = null;
  let legKey = '';
  let legT = 0;
  let legD0 = 0;
  let legClosed = false;
  let lastActorSample = -99;
  let lastGearPress = -99;
  let waitStalls = 0;
  const assisted = new Set<string>();
  const actorTrack: Record<
    string,
    { first: [number, number]; last: [number, number]; stillFrom: number }
  > = {};
  let choiceCtx: {
    at: number[];
    target: string | null;
    distance: number | null;
    walking: boolean;
  } | null = null;
  let lastProgressAt = 0;
  let bestDist = Infinity;
  let bestTarget = '';
  let choiceSince: number | null = null;
  let hist: Pose | null = null;
  let histT = 0;
  let tries = 0;
  let detour = 0;
  let detourDir = 1;
  let hop = false;
  let lastPress = -99;
  let lastTrail = -99;
  let lastPose: Pose | null = null;
  let stallCount = 0;
  let fpsSamples = 0;
  const maxSeconds = opt.maxMin * 60;
  const spotted = new Set<string>();
  const visited = new Set<string>();
  const strayDone = new Set<string>();
  let sticky: {
    id: string;
    x: number;
    z: number;
    tol: number;
    zone: boolean;
    objective: string;
    dwell?: number;
  } | null = null;
  let idleDone = false;
  const strayLogged = new Set<string>();

  // Targets: the active primary objectives' markers (nearest first), then the route's optional
  // ones, then a hint. A marker in another stage is skipped; an actor id is read live.
  const where = (
    id: string,
    stage: string,
  ): { x: number; z: number; tol: number; zone: boolean } | null => {
    const m = plan.markers[id];
    if (m) return m.stage === stage ? m : null;
    if (plan.actorIds.includes(id)) {
      const p = g.command('npc.where', id) as { x: number; z: number } | null;
      return p ? { x: p.x, z: p.z, tol: 1.6, zone: false } : null;
    }
    return null;
  };
  const pickTarget = (
    rt: Rt,
    p: Pose,
  ): { id: string; x: number; z: number; tol: number; zone: boolean; objective: string } | null => {
    const cands: Array<{
      id: string;
      x: number;
      z: number;
      tol: number;
      zone: boolean;
      objective: string;
    }> = [];
    for (const o of plan.objectives) {
      if (rt.objectives[o.id] !== 'active' || visited.has(o.id)) continue;
      if (o.kind === 'optional' && !plan.route.optional.includes(o.id)) continue;
      const hint = plan.route.hints[o.id];
      let at: { x: number; z: number; tol: number; zone: boolean } | null = null;
      let id = o.marker ?? o.id;
      if (Array.isArray(hint)) {
        at = { x: hint[0], z: hint[1], tol: 3, zone: true };
        id = `${o.id}@hint`;
      } else if (typeof hint === 'string') {
        at = where(hint, rt.stage);
        id = hint;
      } else if (o.marker) {
        at = where(o.marker, rt.stage);
      }
      if (at) cands.push({ id, ...at, objective: o.id });
    }
    const first = plan.route.optionalFirst === true;
    cands.sort((a, b) => {
      const ka = plan.objectives.find((q) => q.id === a.objective)?.kind === 'primary' ? 0 : 1;
      const kb = plan.objectives.find((q) => q.id === b.objective)?.kind === 'primary' ? 0 : 1;
      const pref = plan.route.prefer ?? [];
      const ia = pref.indexOf(a.objective);
      const ib = pref.indexOf(b.objective);
      if (ia !== ib) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      if (ka !== kb) return first ? kb - ka : ka - kb;
      if (first && ka === 1)
        return plan.route.optional.indexOf(a.objective) - plan.route.optional.indexOf(b.objective);
      return Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z);
    });
    return cands[0] ?? null;
  };

  const progress = (rt: Rt): void => {
    w.__pace = {
      t: round(rt.elapsedSeconds),
      wall: round((performance.now() - wall0) / 1000),
      stage: rt.stage,
      objectives: Object.entries(rt.objectives)
        .filter(([, v]) => v === 'active')
        .map(([k]) => k),
      stalls: out.stalls.length,
      nudges: out.nudges,
    };
  };

  while (true) {
    const now = await raf();
    out.frames++;
    const dtms = Math.min(250, now - last);
    last = now;
    const res = w.__mission.result();
    const rt = g.mission.state();
    if (!rt) {
      out.gaveUp = 'no mission loaded';
      break;
    }
    if (res) {
      out.outcome = res.outcome;
      out.kind = res.kind;
      out.grade = res.grade ?? null;
      out.stats = res.stats;
      out.missionSeconds = rt.elapsedSeconds;
      break;
    }
    out.missionSeconds = rt.elapsedSeconds;
    if (rt.elapsedSeconds > maxSeconds) {
      out.gaveUp = `mission clock passed ${opt.maxMin} min`;
      break;
    }

    // --- bookkeeping -------------------------------------------------------------------------
    const t = rt.elapsedSeconds;
    for (const [id, st] of Object.entries(rt.objectives)) {
      if (prevObj[id] !== st && st !== 'hidden')
        out.objectives.push({ t: round(t), id, state: st });
    }
    prevObj = { ...rt.objectives };
    if (rt.stage !== prevStage || rt.segment !== prevSegment) {
      const sp = pose();
      out.stages.push({
        t: round(t),
        stage: rt.stage,
        segment: rt.segment,
        at: [round(sp.x), round(sp.z)],
      });
      prevStage = rt.stage;
      prevSegment = rt.segment;
    }
    for (const [id, left] of Object.entries(rt.timers)) {
      const rec = out.timers[id];
      if (!rec) {
        out.timers[id] = {
          first: round(left),
          startedAt: round(t),
          minLeft: round(left),
          goneAt: null,
          hitZero: left <= 0,
        };
      } else {
        rec.goneAt = null;
        if (left < rec.minLeft) rec.minLeft = round(left);
        if (left <= 0) rec.hitZero = true;
      }
    }
    for (const [id, rec] of Object.entries(out.timers))
      if (rec.goneAt === null && !(id in rt.timers)) rec.goneAt = round(t);
    for (const s of rt.facts.spotted ?? []) spotted.add(s);

    // --- choice card: hold still, answer after a gap ------------------------------------------
    const ch = w.__mission.choice();
    if (ch) {
      g.clearInput();
      out.choiceWallSeconds += dtms / 1000;
      if (choiceSince === null) {
        choiceSince = now;
        const cp = pose();
        const ct = pickTarget(rt, cp);
        const cd = ct ? Math.hypot(ct.x - cp.x, ct.z - cp.z) : null;
        choiceCtx = {
          at: [round(cp.x), round(cp.z)],
          target: ct ? ct.id : null,
          distance: cd === null ? null : round(cd),
          walking: ct !== null && cd !== null && cd > ct.tol,
        };
      }
      if (now - choiceSince >= opt.choiceGapMs) {
        const ids = (ch.options ?? []).map((o) => (typeof o === 'string' ? o : o.id));
        const node = ch.node ?? '?';
        let pick: string | null =
          opt.picks[node] ?? plan.route.picks[node] ?? plan.historical[node] ?? null;
        if (pick === null || !ids.includes(pick)) pick = ids[0] ?? null;
        out.choices.push({
          t: round(t),
          node,
          pick,
          options: ids,
          ...(choiceCtx ?? { at: [], target: null, distance: null, walking: false }),
        });
        w.__mission.choose(pick);
        g.step(2);
        choiceSince = null;
        prevChoices++;
      }
      continue;
    }
    choiceSince = null;

    // --- steps for this frame -----------------------------------------------------------------
    carry += dtms * 0.06 * opt.k;
    const n = Math.min(Math.floor(carry), 48);
    if (n <= 0) continue;
    carry -= n;
    fpsSamples++;

    const p = pose();
    const gs = g.state();
    if (lastPose) out.walkedMetres += Math.hypot(p.x - lastPose.x, p.z - lastPose.z);
    lastPose = p;
    if (t - lastTrail >= 10) {
      lastTrail = t;
      out.trail.push([round(t), round(p.x), round(p.z), ''] as [number, number, number, string]);
    }

    if (t - lastActorSample >= 15) {
      lastActorSample = t;
      for (const id of plan.watch) {
        const q = g.command('npc.where', id) as { x: number; z: number } | null;
        if (!q) continue;
        const rec =
          out.actors[id] ?? (out.actors[id] = { samples: 0, stillMax: 0, spread: 0, moved: 0 });
        const tr =
          actorTrack[id] ??
          (actorTrack[id] = { first: [q.x, q.z], last: [q.x, q.z], stillFrom: t });
        rec.samples++;
        const step = Math.hypot(q.x - tr.last[0], q.z - tr.last[1]);
        rec.moved += step;
        if (step > 1.5) tr.stillFrom = t;
        rec.stillMax = Math.max(rec.stillMax, t - tr.stillFrom);
        rec.spread = Math.max(rec.spread, Math.hypot(q.x - tr.first[0], q.z - tr.first[1]));
        tr.last = [q.x, q.z];
      }
    }

    // Progress and stall bookkeeping (mission clock).
    const sig = JSON.stringify([
      rt.objectives,
      rt.flags,
      rt.stage,
      rt.segment,
      rt.markers,
      rt.alertness,
      Object.keys(rt.timers),
      rt.choices,
    ]);
    const sigChanged = sig !== prevSig;
    if (sigChanged) {
      prevSig = sig;
      lastChangeAt = t;
      lastProgressAt = t;
    }
    let targetL = pickTarget(rt, p);
    // Nothing to do for 30 s: a player walks to a marker the compass still shows. Logged, because the
    // script then has no objective pointing the player on.
    if (sticky && sigChanged) sticky = null;
    if (sticky) {
      if (Math.hypot(sticky.x - p.x, sticky.z - p.z) <= sticky.tol) {
        // A thing to use: stay long enough to face it and press the use key.
        if (sticky.dwell === undefined && plan.interact.includes(sticky.id)) sticky.dwell = t + 4;
        if (sticky.dwell !== undefined && t < sticky.dwell) {
          targetL = sticky;
        } else {
          strayDone.add(`${rt.stage}:${sticky.id}`);
          if (sticky.id === 'idle-goto') idleDone = true;
          sticky = null;
        }
      } else {
        targetL = sticky;
      }
    }
    const distL = targetL ? Math.hypot(targetL.x - p.x, targetL.z - p.z) : 0;
    const arrivedL = targetL !== null && distL <= targetL.tol;
    if (!sticky && (!targetL || arrivedL) && t - lastChangeAt > (targetL ? 45 : 30)) {
      let best: { id: string; x: number; z: number; d: number } | null = null;
      for (const id of targetL && plan.route.wander !== true ? [] : rt.markers) {
        if (targetL && id === targetL.id) continue;
        const m = plan.markers[id];
        if (!m || m.stage !== rt.stage || strayDone.has(`${rt.stage}:${id}`)) continue;
        const d = Math.hypot(m.x - p.x, m.z - p.z);
        if (!best || d < best.d) best = { id, x: m.x, z: m.z, d };
      }
      if (!best && plan.route.idleGoto && !idleDone) {
        const [ix, iz] = plan.route.idleGoto;
        const d = Math.hypot(ix - p.x, iz - p.z);
        if (d > 5) {
          targetL = { id: 'idle-goto', x: ix, z: iz, tol: 4, zone: true, objective: '@marker' };
          if (!strayLogged.has('idle-goto')) {
            strayLogged.add('idle-goto');
            out.fallbacks.push({
              t: round(t),
              marker: 'idle-goto (route hint, no pointer in the mission)',
              distance: round(d),
              objectives: [],
            });
          }
        }
      }
      if (targetL && targetL.id === 'idle-goto') sticky = targetL;
      if (best) {
        const m = plan.markers[best.id]!;
        targetL = { id: best.id, x: m.x, z: m.z, tol: m.tol, zone: m.zone, objective: '@marker' };
        sticky = targetL;
        if (!strayLogged.has(best.id)) {
          strayLogged.add(best.id);
          out.fallbacks.push({
            t: round(t),
            marker: best.id,
            distance: round(best.d),
            objectives: Object.entries(rt.objectives)
              .filter(([, v]) => v === 'active')
              .map(([k]) => k),
          });
        }
      }
    }
    const target = targetL;
    const tkey = target ? `${rt.stage}:${target.id}` : '';
    const dist = target ? Math.hypot(target.x - p.x, target.z - p.z) : 0;
    if (tkey !== bestTarget) {
      bestTarget = tkey;
      bestDist = dist;
      lastProgressAt = t;
    } else if (dist < bestDist - 3) {
      bestDist = dist;
      lastProgressAt = t;
    }
    const arrived = target !== null && dist <= target.tol;
    if (target && arrived && target.objective === '@marker')
      strayDone.add(`${rt.stage}:${target.id}`);
    const waiting = target === null || arrived;
    // Dead stretch: standing with nothing to walk to and no change in the script for 60 s or more.
    {
      const closeDead = (): void => {
        if (quietFrom !== null && t - quietFrom >= 60) {
          out.dead.push({
            from: round(quietFrom),
            to: round(t),
            at: [round(p.x), round(p.z)],
            objectives: Object.entries(rt.objectives)
              .filter(([, v]) => v === 'active')
              .map(([k]) => k),
            target: target ? target.id : null,
          });
        }
      };
      if (sigChanged || !waiting) {
        closeDead();
        quietFrom = waiting ? t : null;
      } else if (quietFrom === null) {
        quietFrom = t;
      }
    }
    // Long legs: one marker, 90 s or more of walking.
    const closeLeg = (): void => {
      if (!legClosed && legKey !== '' && t - legT >= 90)
        out.longWalks.push({ target: legKey, seconds: round(t - legT), metres: round(legD0) });
      legClosed = true;
    };
    if (tkey !== legKey) {
      closeLeg();
      legKey = tkey;
      legT = t;
      legD0 = dist;
      legClosed = false;
    } else if (arrived) {
      closeLeg();
    }
    const stallLimit = waiting ? 150 : 60;
    const stallRef = waiting ? lastChangeAt : lastProgressAt;
    if (t - stallRef > stallLimit && rt.elapsedSeconds > 0 && gs.simScale > 0.5) {
      stallCount++;
      const sec = gs.sections as Record<
        string,
        | {
            offered?: string | null;
            prompt?: string | null;
            markersShown?: string[];
            cutscene?: unknown;
          }
        | undefined
      >;
      out.stalls.push({
        n: stallCount,
        t: round(t),
        at: [round(p.x), round(p.z), round(p.y)],
        target: target ? target.id : null,
        distance: round(dist),
        objectives: Object.entries(rt.objectives)
          .filter(([, v]) => v === 'active')
          .map(([k]) => k),
        markers: rt.markers,
        offered: sec['level']?.offered ?? null,
        flags: Object.keys(rt.flags).slice(-12),
        timers: rt.timers,
        tries,
        npcs: (
          (g.command('npc', 'agents') as Array<{
            id: string;
            behavior: string;
            pos: number[];
            dead: boolean;
          }> | null) ?? []
        )
          .filter((a) => !a.dead && a.behavior.includes(':'))
          .map((a) => ({
            id: a.id,
            b: a.behavior,
            at: [Math.round(a.pos[0] ?? 0), Math.round(a.pos[2] ?? 0)],
            d: Math.round(Math.hypot((a.pos[0] ?? 0) - p.x, (a.pos[2] ?? 0) - p.z)),
          }))
          .sort((a, b) => a.d - b.d)
          .slice(0, 14),
      });
      lastProgressAt = t;
      lastChangeAt = t;
      if (waiting) {
        // Nothing to walk to: wait stall. Try once more, then give up.
        // Assist: a trigger waiting on an NPC (or a group) to enter a zone is told it did, once.
        const fired = new Set(rt.firedTriggers);
        const cand = plan.assist.find((a) => !fired.has(a.trigger) && !assisted.has(a.trigger));
        if (cand) {
          assisted.add(cand.trigger);
          g.mission.inject({ type: 'enterZone', zone: cand.zone, who: cand.who });
          out.assists.push({ t: round(t), trigger: cand.trigger, zone: cand.zone, who: cand.who });
          out.wastedSeconds += stallLimit;
        } else if (++waitStalls >= 2) {
          out.gaveUp = `waiting with nothing changing for ${stallLimit} s, twice, nothing to assist`;
          break;
        }
      } else if (stallCount === 1) {
        out.nudges++;
        const b = bearing(p, target.x, target.z) * DEG;
        g.teleport(p.x + Math.sin(b) * 8, p.z - Math.cos(b) * 8);
        out.teleportNudges++;
      } else if (stallCount === 2) {
        out.nudges++;
        const b = bearing(p, target.x, target.z) * DEG;
        g.teleport(p.x + Math.sin(b) * 20, p.z - Math.cos(b) * 20);
        out.teleportNudges++;
      } else {
        out.gaveUp = `stalled at ${target.id} (${stallCount} stalls)`;
        break;
      }
    }

    // --- steering -----------------------------------------------------------------------------
    g.clearInput();
    const boat = gs.sections['boat'] as { aboard?: boolean; gear?: string } | undefined;
    if (boat?.aboard) {
      // In the boat the route steers itself inside its corridor: bring the oars up to a steady stroke.
      const gears = ['back', 'rest', 'slow', 'steady', 'hard'];
      const have = gears.indexOf(boat.gear ?? 'rest');
      if (have >= 0 && have < 3 && t - lastGearPress > 0.6) {
        lastGearPress = t;
        g.input([{ steps: 2, move: [0, 1] }, ...(n > 2 ? [{ steps: n - 2 }] : [])]);
      }
      out.boatSeconds += n / 60;
      g.step(n);
      continue;
    }
    const runHold = opt.gait === 'run' ? ['run'] : [];
    let usePress = false;
    if (target && dist > target.tol) {
      histT += n / 60;
      if (!hist) hist = p;
      if (histT >= 2) {
        const moved = Math.hypot(p.x - hist.x, p.z - hist.z);
        const locked = (gs.sections['player'] as { moveLocked?: boolean } | undefined)?.moveLocked;
        if (moved < 0.7 && !locked && gs.simScale > 0.5) {
          tries++;
          out.nudges++;
          detourDir = tries % 2 ? 1 : -1;
          detour = tries > 1 ? 1.5 + tries * 0.8 : 0;
          hop = true;
        } else if (moved > 3) {
          tries = 0;
        }
        hist = p;
        histT = 0;
      }
      let want = bearing(p, target.x, target.z);
      let jump = false;
      if (hop) {
        hop = false;
        jump = true;
      }
      if (detour > 0 && tries > 1) {
        detour -= n / 60;
        want += 90 * detourDir;
      }
      const turn = wrap(want - p.headingDeg);
      const frames: unknown[] = [
        { steps: 1, look: [turn, -(p.pitchDeg ?? 0)], move: [0, 1], hold: runHold },
      ];
      if (n > 1)
        frames.push({ steps: n - 1, move: [0, 1], hold: jump ? [...runHold, 'jump'] : runHold });
      g.input(frames);
    } else if (target) {
      // Arrived: face it, and use it when the level offers it.
      hist = null;
      histT = 0;
      tries = 0;
      const turn = wrap(bearing(p, target.x, target.z) - p.headingDeg);
      const sec = gs.sections as Record<string, { offered?: string | null } | undefined>;
      const offered = sec['level']?.offered ?? null;
      if (offered !== null && plan.interact.includes(offered) && t - lastPress > 1.5) {
        usePress = true;
        lastPress = t;
        visited.add(target.objective);
      } else if (!plan.interact.includes(target.id) && !plan.actorIds.includes(target.id)) {
        // A plain place: being there is the visit (the objective's own state decides the rest).
        if (plan.objectives.find((q) => q.id === target.objective)?.kind === 'optional')
          visited.add(target.objective);
      }
      g.input([
        { steps: 1, look: [turn, -(p.pitchDeg ?? 0)], hold: usePress ? ['interact'] : [] },
        ...(n > 1 ? [{ steps: n - 1 }] : []),
      ]);
    } else {
      // No target: stand and let the script run. Press use if something relevant is offered.
      const sec = gs.sections as Record<string, { offered?: string | null } | undefined>;
      const offered = sec['level']?.offered ?? null;
      if (offered !== null && plan.interact.includes(offered) && t - lastPress > 3) {
        usePress = true;
        lastPress = t;
      }
      g.input([
        { steps: 1, hold: usePress ? ['interact'] : [] },
        ...(n > 1 ? [{ steps: n - 1 }] : []),
      ]);
    }
    g.step(n);

    // Held time: the mission clock did not move (a cutscene, a card, a stage load).
    const after = g.mission.state();
    if (after && after.elapsedSeconds - prevElapsed < (n / 60) * 0.25)
      out.heldWallSeconds += dtms / 1000;
    prevElapsed = after ? after.elapsedSeconds : prevElapsed;
    if (out.frames % 20 === 0) progress(rt);
  }
  g.clearInput();
  out.wallSeconds = round((performance.now() - wall0) / 1000);
  out.heldWallSeconds = round(out.heldWallSeconds);
  out.choiceWallSeconds = round(out.choiceWallSeconds);
  out.missionSeconds = round(out.missionSeconds);
  out.walkedMetres = Math.round(out.walkedMetres);
  out.avgFps = round(out.frames / Math.max(1, (performance.now() - wall0) / 1000));
  out.detections = (g.mission.state()?.stats.detections as number | undefined) ?? 0;
  out.spottedSeen = [...spotted];
  out.finalFlags = Object.entries(g.mission.state()?.flags ?? {}).map(([k, v]) =>
    v === true ? k : `${k}=${String(v)}`,
  );
  for (const a of Object.values(out.actors)) {
    a.stillMax = round(a.stillMax);
    a.spread = round(a.spread);
    a.moved = round(a.moved);
  }
  void prevChoices;
  void lastChangeAt;
  void fpsSamples;
  return out;
}

// ---------------------------------------------------------------------------------------------
// Spec
// ---------------------------------------------------------------------------------------------

const ONLY = process.env['PACE_ONLY'];
const OUT = process.env['PACE_OUT'] ?? '/mnt/nvme/tmp/pace.jsonl';
const GAIT: 'walk' | 'run' = process.env['PACE_GAIT'] === 'run' ? 'run' : 'walk';
const K = Number(process.env['PACE_K'] ?? 4);
const MAXMIN = Number(process.env['PACE_MAXMIN'] ?? 30);
const URL = process.env['PACE_URL'] ?? 'http://localhost:4281';
const PICKS = JSON.parse(process.env['PACE_PICKS'] ?? '{}') as Record<string, string>;

const ids = ONLY ? ONLY.split(',') : [...ALL].sort((a, b) => a.order - b.order).map((m) => m.id);

for (const id of ids) {
  const def = ALL.find((m) => m.id === id);
  const routes: Route[] = ROUTES[id] ?? [
    {
      name: 'main (historical picks)',
      picks: {},
      optional: [],
      hints: {},
      wander: true,
      timers: [],
    },
  ];
  for (const route of routes) {
    test(`pace ${id} ${route.name} (${GAIT})`, async ({ page }) => {
      test.skip(process.env['PACE'] !== '1' || !def, 'opt-in: PACE=1 and a known mission id');
      test.setTimeout(3 * 3600 * 1000);
      const errors: string[] = [];
      page.on('console', (m) => {
        if (
          m.type() === 'error' &&
          !/GL Driver|adapter|ReadPixels|powerPreference|favicon/i.test(m.text())
        )
          errors.push(m.text().slice(0, 200));
      });
      page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
      const plan = buildPlan(def!, route);
      const t0 = Date.now();
      await page.goto(
        `${URL}/?mission=${id}&test=1&seed=7&preset=low&renderer=webgl2&notice=0&audio=0&skipIntro=1&captionSpeed=${K}`,
      );
      await page.waitForFunction(
        () => window.__mission !== undefined && !document.querySelector('[data-testid="loading"]'),
        null,
        { timeout: 420_000, polling: 500 },
      );
      const loadS = Math.round((Date.now() - t0) / 1000);
      await page.waitForTimeout(1500);
      const run = page.evaluate(runBot, {
        plan,
        opt: {
          gait: GAIT,
          k: K,
          maxMin: MAXMIN,
          choiceGapMs: 1500,
          picks: PICKS,
          god: process.env['PACE_GOD'] === '1',
        },
      });
      let done = false;
      void run.finally(() => {
        done = true;
      });
      while (!done) {
        await Promise.race([run.catch(() => undefined), page.waitForTimeout(60_000)]);
        if (done) break;
        const prog = await page
          .evaluate(() => (window as unknown as { __pace?: unknown }).__pace)
          .catch(() => null);
        console.log(`[pace ${id}] ${JSON.stringify(prog)}`);
      }
      const result = (await run) as BotResult;
      const record = {
        label: 'MODE_30W_ALL, Chrome 159 headless, WebGL2, Low',
        mission: id,
        route: route.name,
        gait: GAIT,
        god: process.env['PACE_GOD'] === '1',
        k: K,
        loadSeconds: loadS,
        errors,
        ...result,
      };
      mkdirSync(dirname(OUT), { recursive: true });
      appendFileSync(OUT, `${JSON.stringify(record)}\n`);
      console.log(
        `[pace ${id}] DONE outcome=${result.outcome} mission=${result.missionSeconds}s wall=${result.wallSeconds}s stalls=${result.stalls.length} gaveUp=${result.gaveUp}`,
      );
    });
  }
}
