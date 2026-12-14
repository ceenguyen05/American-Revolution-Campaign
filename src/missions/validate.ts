import {
  BOAT_GEARS,
  GROUP_FORMATIONS,
  MAIN_ROLE,
  MISSION_STAT_NAMES,
  MISSION_SCHEMA_VERSION,
  NATIVE_CAMPS,
  NPC_PACES,
  NPC_TROOPS,
  PAIR_KINDS,
  PAIR_WITH_COUNT,
  START_STAGE,
  parseBehavior,
  parseMemberSelector,
} from './schema';
import type {
  Action,
  Condition,
  MapDef,
  MissionDef,
  NativeCamp,
  NpcTuningDef,
  Side,
  Vec3,
} from './schema';
import {
  BEHAVIORS_V1,
  BOAT_PROFILE_IDS,
  HORSE_PROFILE_IDS,
  type MissionRegistries,
} from './registries';

export interface Issue {
  path: string;
  message: string;
}
export interface ValidationResult {
  ok: boolean;
  errors: Issue[];
  warnings: Issue[];
}

/**
 * Phrases that read as machine-written. Checked case-insensitively. Tool and vendor names are
 * not listed here, because this module ships in the mission chunk: that check lives in
 * tests/unit/mission-no-tool-names.test.ts and runs over every mission's visible text.
 */
const BANNED_PHRASES = [
  'delve',
  'tapestry',
  'testament to',
  'in the realm of',
  'embark on',
  'a symphony of',
  'bustling',
];
const EMOJI = /\p{Extended_Pictographic}/u;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const SPEAKER_KEYWORDS = new Set(['player', 'narrator']);

/**
 * Behaviours in which an NPC fights. A Native actor or group given one with no `camp` is a
 * warning: it fires at nobody and nobody fires at it (ADR 0020 decision 10).
 */
const FIGHTING_BEHAVIORS = new Set([
  'line-hold',
  'line-advance',
  'skirmish',
  'volley-by-subdivision',
  'charge-bayonet',
  'open-order-advance',
  'ambush-from-cover',
]);

/** Every action and condition in a mission (nested conditions included), with its path. */
export function collectScript(m: MissionDef): {
  actions: Array<[Action, string]>;
  conditions: Array<[Condition, string]>;
} {
  const actions: Array<[Action, string]> = [];
  const conditions: Array<[Condition, string]> = [];
  const addActions = (list: Action[] | undefined, path: string) =>
    list?.forEach((a, i) => actions.push([a, `${path}[${i}]`]));
  const addCondition = (c: Condition | undefined, path: string) => {
    if (!c) return;
    conditions.push([c, path]);
    if (c.kind === 'all' || c.kind === 'any')
      c.of.forEach((sub, i) => addCondition(sub, `${path}.of[${i}]`));
    if (c.kind === 'not') addCondition(c.of, `${path}.of`);
  };

  m.triggers.forEach((t, i) => {
    addCondition(t.when, `triggers[${i}].when`);
    addActions(t.do, `triggers[${i}].do`);
  });
  m.objectives.forEach((o, i) => {
    addCondition(o.completeWhen, `objectives[${i}].completeWhen`);
    addCondition(o.failWhen, `objectives[${i}].failWhen`);
    addActions(o.onComplete, `objectives[${i}].onComplete`);
    addActions(o.onFail, `objectives[${i}].onFail`);
  });
  m.choices.forEach((c, i) => {
    c.options.forEach((o, j) => addActions(o.do, `choices[${i}].options[${j}].do`));
    addActions(c.hesitate.do, `choices[${i}].hesitate.do`);
  });
  m.failConditions.forEach((f, i) => addCondition(f.when, `failConditions[${i}].when`));
  return { actions, conditions };
}

/**
 * Which entities the engine must test against each zone: zone id -> set of 'player',
 * actor ids and group ids. Built once at mission load from every `inZone` condition.
 */
export function zoneWatchList(m: MissionDef): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const [c] of collectScript(m).conditions) {
    if (c.kind !== 'inZone') continue;
    let set = out.get(c.zone);
    if (!set) out.set(c.zone, (set = new Set()));
    set.add(c.who ?? 'player');
  }
  return out;
}

/** True when any script in the mission uses a `boat` action (the engine then loads the boat). */
export function missionUsesBoat(m: MissionDef): boolean {
  return collectScript(m).actions.some(([a]) => a.do === 'boat');
}

/**
 * True when the mission rides: a role (main or segment) has a `mount`, or any script uses a
 * `horse` action (ADR 0018). The engine then loads the horse.
 */
export function missionUsesHorse(m: MissionDef): boolean {
  if (m.role.mount !== undefined) return true;
  if ((m.segments ?? []).some((s) => s.role.mount !== undefined)) return true;
  return collectScript(m).actions.some(([a]) => a.do === 'horse');
}

export function validateMission(
  m: MissionDef,
  registries: MissionRegistries = {},
): ValidationResult {
  const errors: Issue[] = [];
  const warnings: Issue[] = [];
  const err = (path: string, message: string) => errors.push({ path, message });
  const warn = (path: string, message: string) => warnings.push({ path, message });

  // --- identity -------------------------------------------------------------
  if (m.schemaVersion !== MISSION_SCHEMA_VERSION)
    err('schemaVersion', `expected ${MISSION_SCHEMA_VERSION}`);
  if (!new RegExp(`^a${m.act}-[a-z0-9]+(-[a-z0-9]+)*$`).test(m.id))
    err('id', `"${m.id}" must be kebab-case and start with "a${m.act}-"`);
  if (!Number.isInteger(m.order) || m.order < 1) err('order', 'must be a positive integer');
  checkDate(m.date.start, 'date.start');
  if (m.date.end !== undefined) checkDate(m.date.end, 'date.end');
  const [lo, hi] = m.targetMinutes;
  if (lo > hi || lo < 8 || hi > 15)
    err('targetMinutes', 'must be within 8–15 minutes, low ≤ high (ADR 0007)');

  // --- stages (v3) -----------------------------------------------------------
  const stageList = m.stages ?? [];
  if (stageList.length > 1) err('stages', 'at most one extra stage (two maps per mission)');
  const maps = new Map<string, MapDef>([[START_STAGE, m.map]]);
  stageList.forEach((s, i) => {
    if (!s.id || s.id === START_STAGE)
      err(`stages[${i}].id`, `must be set and not "${START_STAGE}"`);
    else if (maps.has(s.id)) err(`stages[${i}].id`, `duplicate stage "${s.id}"`);
    else maps.set(s.id, s.map);
  });
  const mapPath = (stage: string) =>
    stage === START_STAGE ? 'map' : `stages[${stageList.findIndex((s) => s.id === stage)}].map`;
  const allMaps = [...maps.values()];
  const segmentIds = new Set<string>();
  (m.segments ?? []).forEach((s, i) => {
    if (!s.id || s.id === MAIN_ROLE) err(`segments[${i}].id`, `must be set and not "${MAIN_ROLE}"`);
    else if (segmentIds.has(s.id)) err(`segments[${i}].id`, `duplicate segment "${s.id}"`);
    segmentIds.add(s.id);
  });

  // --- id namespaces ----------------------------------------------------------
  const ns = {
    objective: collect(
      m.objectives.map((o) => o.id),
      'objectives',
    ),
    choice: collect(
      m.choices.map((c) => c.id),
      'choices',
    ),
    outcome: collect(
      m.outcomes.map((o) => o.id),
      'outcomes',
    ),
    zone: collectMaps('zones'),
    marker: collectMaps('markers'),
    actor: collect(
      m.actors.map((a) => a.id),
      'actors',
    ),
    group: collect(
      m.groups.map((g) => g.id),
      'groups',
    ),
    cutscene: collect(
      m.cutscenes.map((c) => c.id),
      'cutscenes',
    ),
    checkpoint: collect(
      m.checkpoints.map((c) => c.id),
      'checkpoints',
    ),
    trigger: collect(
      m.triggers.map((t) => t.id),
      'triggers',
    ),
    failCondition: collect(
      m.failConditions.map((f) => f.id),
      'failConditions',
    ),
    path: collectMaps('paths'),
    dialogue: new Set(Object.keys(m.dialogue)),
  };
  const options = new Map<string, Set<string>>();
  m.choices.forEach((c, i) =>
    options.set(
      c.id,
      collect(
        c.options.map((o) => o.id),
        `choices[${i}].options`,
      ),
    ),
  );

  // --- gather every action and condition with its path ------------------------
  const { actions, conditions } = collectScript(m);

  const timersStarted = new Set(actions.flatMap(([a]) => (a.do === 'startTimer' ? [a.timer] : [])));
  const isTarget = (id: string) => ns.actor.has(id) || ns.group.has(id);
  const groupCounts = new Map(m.groups.map((g) => [g.id, g.count]));
  /**
   * E-21b: an actor, a group, or a part of a group (`g-id#n`, `g-id#a-b`, inside the group's
   * count). Returns an error message or null.
   */
  const targetProblem = (id: string): string | null => {
    if (isTarget(id)) return null;
    const sel = parseMemberSelector(id);
    if (sel && ns.group.has(sel.group)) {
      const count = groupCounts.get(sel.group) ?? 0;
      if (sel.to < sel.from) return `member range "${id}" runs backwards`;
      if (sel.to >= count) return `"${id}" is past the ${count} members of "${sel.group}"`;
      return null;
    }
    return `unknown actor or group "${id}"`;
  };
  const ref = (set: Set<string>, id: string, what: string, path: string) => {
    if (!set.has(id)) err(path, `unknown ${what} "${id}"`);
  };
  const behaviors = registries.behaviors ?? BEHAVIORS_V1;
  const checkBehavior = (behavior: string, path: string) => {
    const { name, arg } = parseBehavior(behavior);
    const kind = behaviors[name];
    if (kind === undefined) {
      err(path, `unknown behavior "${name}"`);
      return;
    }
    if (arg === undefined || arg === '') {
      if (!kind.endsWith('?') && kind !== 'none')
        err(path, `behavior "${name}" needs an argument (${kind})`);
      return;
    }
    if (kind === 'none') {
      err(path, `behavior "${name}" takes no argument`);
      return;
    }
    const ok =
      kind === 'path'
        ? ns.path.has(arg)
        : kind === 'place' || kind === 'place?'
          ? ns.marker.has(arg) || ns.zone.has(arg)
          : kind === 'target'
            ? arg === 'player' || isTarget(arg)
            : ns.zone.has(arg);
    if (!ok) err(path, `behavior "${name}": unknown ${kind.replace('?', '')} "${arg}"`);
  };
  const inRegistry = (
    list: readonly string[] | undefined,
    id: string,
    what: string,
    path: string,
  ) => {
    if (list && !list.includes(id)) err(path, `unknown ${what} "${id}"`);
  };

  // --- boat (ADR 0015) ---------------------------------------------------------
  const boatProfiles: readonly string[] = registries.boats ?? BOAT_PROFILE_IDS;
  const boardings = actions.filter(([a]) => a.do === 'boat' && a.route !== undefined);
  const checkBoat = (a: Extract<Action, { do: 'boat' }>, path: string) => {
    const e20 =
      a.load !== undefined ||
      a.limit !== undefined ||
      a.lantern !== undefined ||
      a.crew !== undefined ||
      a.passengers !== undefined;
    if (a.route === undefined && a.gear === undefined && a.leave !== true && !e20)
      err(path, 'boat needs route, gear or leave: true');
    // E-20: crew and passengers ride a boarding; load, limit and lantern change a boat in use.
    if ((a.crew !== undefined || a.passengers !== undefined) && a.route === undefined)
      err(path, 'boat: crew and passengers apply only when boarding (with route)');
    if (a.leave === true && (a.load !== undefined || a.limit !== undefined))
      err(path, 'boat: leave cannot go with load or limit');
    a.crew?.forEach((id, i) => {
      if (!ns.actor.has(id)) err(`${path}.crew[${i}]`, `unknown actor "${id}"`);
    });
    a.passengers?.forEach((id, i) => {
      if (!isTarget(id)) err(`${path}.passengers[${i}]`, `unknown actor or group "${id}"`);
    });
    if (a.load !== undefined && !(Number.isFinite(a.load) && a.load >= 0))
      err(`${path}.load`, 'boat load must be a number of men, 0 or more');
    if (a.limit !== undefined && (!BOAT_GEARS.includes(a.limit) || a.limit === 'back'))
      err(`${path}.limit`, `unknown limit gear "${String(a.limit)}"`);
    if (a.lantern !== undefined && typeof a.lantern !== 'boolean')
      err(`${path}.lantern`, 'boat lantern must be true or false');
    if (a.leave === true && a.route !== undefined) err(path, 'boat: leave cannot go with route');
    if (a.leave === true && a.gear !== undefined) err(path, 'boat: leave cannot go with gear');
    if (a.profile !== undefined && a.route === undefined)
      err(path, 'boat: profile applies only when boarding (with route)');
    if (a.route !== undefined) {
      if (!ns.path.has(a.route)) err(`${path}.route`, `unknown path "${a.route}"`);
      else {
        const p = allMaps.flatMap((mp) => mp.paths).find((q) => q.id === a.route);
        if (p?.loop) warn(`${path}.route`, `path "${a.route}" loops; a boat rows it once`);
      }
    }
    if (a.profile !== undefined && !boatProfiles.includes(a.profile))
      err(`${path}.profile`, `unknown boat profile "${a.profile}"`);
    if (a.gear !== undefined && !BOAT_GEARS.includes(a.gear))
      err(`${path}.gear`, `unknown gear "${String(a.gear)}"`);
  };
  /**
   * Best-effort flow check: a gear change or a leave needs a boarding somewhere in the
   * mission (error), and one that comes before the only boardings in its own action list
   * is flagged (warning). Exact order across triggers and choices is not analysed.
   */
  const checkBoatFlow = () => {
    for (const [a, path] of actions) {
      if (a.do !== 'boat' || a.route !== undefined) continue;
      // E-20: the lantern is the player's own and needs no boat.
      if (a.lantern !== undefined && a.gear === undefined && a.leave !== true) {
        if (a.load === undefined && a.limit === undefined) continue;
      }
      const what = a.leave === true ? 'leave' : a.gear !== undefined ? 'gear' : 'load or limit';
      if (boardings.length === 0) {
        err(path, `boat ${what} with no boarding (boat with route) in the mission`);
        continue;
      }
      const list = path.slice(0, path.lastIndexOf('['));
      const index = Number(path.slice(path.lastIndexOf('[') + 1, -1));
      const sameList = boardings.filter(([, p]) => p.slice(0, p.lastIndexOf('[')) === list);
      if (
        sameList.length > 0 &&
        sameList.length === boardings.length &&
        sameList.every(([, p]) => Number(p.slice(p.lastIndexOf('[') + 1, -1)) > index)
      )
        warn(path, `boat ${what} runs before the boarding in the same list`);
    }
  };

  // --- horse (ADR 0018) --------------------------------------------------------
  const mounts: readonly string[] = registries.mounts ?? HORSE_PROFILE_IDS;
  const checkHorse = (a: Extract<Action, { do: 'horse' }>, path: string) => {
    if (a.dismount === true) {
      if (a.mount !== undefined || a.at !== undefined || a.ride !== undefined)
        err(path, 'horse: dismount cannot go with mount, at or ride');
      return;
    }
    if (a.dismount !== undefined) err(path, 'horse: dismount must be true or left out');
    if (typeof a.mount !== 'string' || a.mount === '') {
      err(path, 'horse needs mount or dismount: true');
      return;
    }
    if (!mounts.includes(a.mount)) err(`${path}.mount`, `unknown mount "${a.mount}"`);
    if (a.at !== undefined && a.ride !== undefined) err(path, 'horse: at cannot go with ride');
    if (a.at !== undefined && !ns.marker.has(a.at) && !ns.zone.has(a.at))
      err(`${path}.at`, `unknown marker or zone "${a.at}"`);
  };
  // --- pairs (ADR 0020 decisions 11 to 13) --------------------------------------
  const actorStage = new Map(m.actors.map((d) => [d.id, d.stage ?? START_STAGE]));
  const paired = new Set<string>();
  const checkPair = (a: Extract<Action, { do: 'pair' }>, path: string) => {
    if (!(PAIR_KINDS as readonly string[]).includes(a.kind)) {
      err(`${path}.kind`, `unknown pair kind "${String(a.kind)}"`);
      return;
    }
    if (a.actor === 'player') err(`${path}.actor`, 'pair: the player cannot be the actor');
    else if (!ns.actor.has(a.actor)) err(`${path}.actor`, `unknown actor "${a.actor}"`);
    const members: readonly unknown[] = Array.isArray(a.with) ? a.with : [];
    const want = PAIR_WITH_COUNT[a.kind];
    if (members.length !== want)
      err(
        `${path}.with`,
        a.kind === 'assist'
          ? `assist takes one helper, got ${members.length}`
          : `carry takes two bearers, got ${members.length}`,
      );
    const seen = new Set<string>([a.actor]);
    members.forEach((w, i) => {
      if (typeof w !== 'string' || (w !== 'player' && !ns.actor.has(w)))
        err(`${path}.with[${i}]`, `unknown actor "${String(w)}" (an actor id or 'player')`);
      else if (seen.has(w)) err(`${path}.with[${i}]`, `"${w}" is in the pair twice`);
      if (typeof w === 'string') seen.add(w);
    });
    const stages = new Set(
      [...seen].flatMap((id) => (actorStage.has(id) ? [actorStage.get(id)!] : [])),
    );
    if (stages.size > 1) err(path, 'pair: its actors belong to different stages');
  };
  // --- weapon locks (E-21a) ------------------------------------------------------
  const checkWeaponLock = (a: Extract<Action, { do: 'weaponLock' }>, path: string) => {
    if (a.reload === undefined && a.fire === undefined && a.fireBelowAlertness === undefined)
      err(path, 'weaponLock sets nothing (give reload, fire or fireBelowAlertness)');
    if (a.reload !== undefined && typeof a.reload !== 'boolean')
      err(`${path}.reload`, 'must be true or false');
    if (a.fire !== undefined && typeof a.fire !== 'boolean')
      err(`${path}.fire`, 'must be true or false');
    if (a.fireBelowAlertness !== undefined && ![0, 1, 2, 3].includes(a.fireBelowAlertness))
      err(`${path}.fireBelowAlertness`, 'must be 0, 1, 2 or 3');
    else if (
      a.fireBelowAlertness !== undefined &&
      a.fireBelowAlertness > 0 &&
      !actions.some(([x]) => x.do === 'setAlertness' && x.level >= a.fireBelowAlertness!)
    )
      warn(
        `${path}.fireBelowAlertness`,
        `no setAlertness reaches ${a.fireBelowAlertness}, so the player could never fire`,
      );
  };
  // --- meters (E-21b) -------------------------------------------------------------
  const meterIds = new Set<string>();
  (m.meters ?? []).forEach((md, i) => {
    const path = `meters[${i}]`;
    if (!md.id) err(`${path}.id`, 'empty id');
    else if (meterIds.has(md.id)) err(`${path}.id`, `duplicate meter "${md.id}"`);
    meterIds.add(md.id);
    if (!md.label || md.label.trim() === '') err(`${path}.label`, 'empty label');
    if (md.start !== undefined && !(Number.isFinite(md.start) && md.start >= 0 && md.start <= 1))
      err(`${path}.start`, 'must be 0 to 1');
    if (md.rate !== undefined && !(Number.isFinite(md.rate) && Math.abs(md.rate) <= 1))
      err(`${path}.rate`, 'must be a number of -1 to 1 per second');
  });
  const checkMeterOrder = (a: Extract<Action, { do: 'meter' }>, path: string) => {
    if (!meterIds.has(a.meter)) err(`${path}.meter`, `unknown meter "${a.meter}"`);
    if (a.set === undefined && a.add === undefined && a.rate === undefined)
      err(path, 'meter sets nothing (give set, add or rate)');
    if (a.set !== undefined && !(Number.isFinite(a.set) && a.set >= 0 && a.set <= 1))
      err(`${path}.set`, 'must be 0 to 1');
    if (a.add !== undefined && !(Number.isFinite(a.add) && a.add >= -1 && a.add <= 1))
      err(`${path}.add`, 'must be -1 to 1');
    if (a.rate !== undefined && !(Number.isFinite(a.rate) && Math.abs(a.rate) <= 1))
      err(`${path}.rate`, 'must be -1 to 1 per second');
  };
  for (const [a] of actions)
    if (a.do === 'pair' && typeof a.actor === 'string') paired.add(a.actor);
  for (const [a] of actions)
    if (a.do === 'pair' && Array.isArray(a.with))
      for (const w of a.with) if (typeof w === 'string') paired.add(w);

  const ridesSomewhere =
    m.role.mount !== undefined ||
    (m.segments ?? []).some((s) => s.role.mount !== undefined) ||
    actions.some(([a]) => a.do === 'horse' && a.dismount !== true);

  for (const [a, path] of actions) {
    switch (a.do) {
      case 'setObjective':
        ref(ns.objective, a.objective, 'objective', path);
        break;
      case 'startChoice':
        ref(ns.choice, a.node, 'choice node', path);
        break;
      case 'playDialogue':
        ref(ns.dialogue, a.dialogue, 'dialogue', path);
        break;
      case 'spawnGroup':
      case 'despawnGroup':
        ref(ns.group, a.group, 'group', path);
        break;
      case 'setBehavior': {
        const problem = targetProblem(a.target);
        if (problem) err(path, problem);
        checkBehavior(a.behavior, `${path}.behavior`);
        break;
      }
      case 'spawnActor':
      case 'despawnActor':
        ref(ns.actor, a.actor, 'actor', path);
        break;
      case 'holdFire': {
        const problem = targetProblem(a.target);
        if (problem) err(path, problem);
        if (a.on !== undefined && typeof a.on !== 'boolean')
          err(`${path}.on`, 'must be true or false');
        break;
      }
      case 'meter':
        checkMeterOrder(a, path);
        break;
      case 'setEnvironment':
        if (a.weather === undefined && a.hour === undefined)
          err(path, 'setEnvironment needs weather or hour');
        if (a.hour !== undefined && !(a.hour >= 0 && a.hour < 24)) err(path, 'hour must be 0–24');
        if (!(a.transitionSeconds >= 0)) err(path, 'transitionSeconds must be ≥ 0');
        break;
      case 'setWater':
        if (!Number.isFinite(a.level)) err(path, 'setWater level must be a number');
        if (!(a.transitionSeconds >= 0)) err(path, 'transitionSeconds must be ≥ 0');
        break;
      case 'powderDry':
        if (typeof a.dry !== 'boolean') err(path, 'powderDry dry must be true or false');
        break;
      case 'showMarker':
      case 'hideMarker':
        ref(ns.marker, a.marker, 'marker', path);
        break;
      case 'startTimer':
        if (!(a.seconds > 0)) err(path, 'timer seconds must be > 0');
        break;
      case 'cancelTimer':
        if (!timersStarted.has(a.timer)) err(path, `timer "${a.timer}" is never started`);
        break;
      case 'checkpoint':
        ref(ns.checkpoint, a.checkpoint, 'checkpoint', path);
        break;
      case 'cutscene':
        ref(ns.cutscene, a.cutscene, 'cutscene', path);
        break;
      case 'endMission':
        ref(ns.outcome, a.outcome, 'outcome', path);
        break;
      case 'enterStage':
        if (a.stage === START_STAGE || !maps.has(a.stage)) err(path, `unknown stage "${a.stage}"`);
        break;
      case 'switchRole':
        if (a.segment !== MAIN_ROLE && !segmentIds.has(a.segment))
          err(path, `unknown segment "${a.segment}"`);
        if (a.freeze !== undefined && typeof a.freeze !== 'boolean')
          err(`${path}.freeze`, 'switchRole freeze must be true or false');
        break;
      case 'playSound':
        if (!a.sound) err(path, 'empty sound id');
        else inRegistry(registries.sounds, a.sound, 'sound', `${path}.sound`);
        if (a.at !== undefined && !ns.marker.has(a.at) && !ns.zone.has(a.at))
          err(path, `unknown marker or zone "${a.at}"`);
        if (a.loop !== undefined && typeof a.loop !== 'boolean')
          err(`${path}.loop`, 'loop must be true or false');
        break;
      case 'stopSound':
        if (!a.sound) err(path, 'empty sound id');
        else inRegistry(registries.sounds, a.sound, 'sound', `${path}.sound`);
        break;
      case 'casualty':
        if (ns.actor.has(a.target)) {
          if (a.count !== undefined) err(path, 'count applies to groups only');
        } else if (ns.group.has(a.target)) {
          if (a.count !== undefined && !(Number.isInteger(a.count) && a.count > 0))
            err(path, 'count must be a positive integer');
        } else err(path, `unknown actor or group "${a.target}"`);
        if (a.asLoss && a.state !== 'dead') err(path, "asLoss needs state 'dead'");
        if (a.horse !== undefined && !['runs', 'stays', 'killed'].includes(a.horse))
          err(path, `horse must be runs, stays or killed, not "${String(a.horse)}"`);
        break;
      case 'showCard':
        checkDate(a.card.date.start, `${path}.card.date.start`);
        if (a.seconds !== undefined && !(a.seconds > 0 && a.seconds <= 10))
          err(path, 'card seconds must be > 0 and ≤ 10');
        if (a.text !== undefined && a.text.length > 160) err(path, 'card text over 160 characters');
        break;
      case 'addFlag':
        if (!a.flag) err(path, 'empty flag id');
        if (!(Number.isFinite(a.by) && a.by !== 0)) err(path, 'by must be a non-zero number');
        break;
      case 'boat':
        checkBoat(a, path);
        break;
      case 'horse':
        checkHorse(a, path);
        if (a.dismount === true && !ridesSomewhere)
          warn(path, 'horse dismount in a mission where no one rides');
        break;
      case 'pair':
        checkPair(a, path);
        break;
      case 'unpair':
        if (a.actor !== 'player' && !ns.actor.has(a.actor))
          err(`${path}.actor`, `unknown actor "${a.actor}" (an actor id or 'player')`);
        else if (!paired.has(a.actor)) warn(path, `unpair: no pair action names "${a.actor}"`);
        break;
      case 'weaponLock':
        checkWeaponLock(a, path);
        break;
      case 'setFlag':
      case 'setAlertness':
      case 'addDetection':
        break;
    }
  }
  checkBoatFlow();
  const entered = new Set(actions.flatMap(([a]) => (a.do === 'enterStage' ? [a.stage] : [])));
  stageList.forEach((s, i) => {
    if (s.id && !entered.has(s.id)) err(`stages[${i}]`, `stage "${s.id}" is never entered`);
    if (s.card) checkDate(s.card.date.start, `stages[${i}].card.date.start`);
  });
  const switched = new Set(actions.flatMap(([a]) => (a.do === 'switchRole' ? [a.segment] : [])));
  (m.segments ?? []).forEach((s, i) => {
    if (s.id && !switched.has(s.id)) err(`segments[${i}]`, `segment "${s.id}" is never started`);
    checkDate(s.card.date.start, `segments[${i}].card.date.start`);
    inRegistry(registries.outfits, s.role.outfit, 'outfit', `segments[${i}].role.outfit`);
    if (s.role.mount !== undefined)
      inRegistry(mounts, s.role.mount, 'mount', `segments[${i}].role.mount`);
    s.role.loadout.forEach((it, j) =>
      inRegistry(registries.items, it, 'item', `segments[${i}].role.loadout[${j}]`),
    );
  });

  for (const [c, path] of conditions) {
    switch (c.kind) {
      case 'boatLow':
        if (boardings.length === 0) warn(path, 'boatLow in a mission that never boards a boat');
        break;
      case 'boatSwamped':
        if (boardings.length === 0) warn(path, 'boatSwamped in a mission that never boards a boat');
        break;
      case 'boatLoadAtLeast':
        if (!(Number.isInteger(c.load) && c.load >= 1))
          err(path, 'load must be a whole number, 1 or more');
        if (boardings.length === 0)
          warn(path, 'boatLoadAtLeast in a mission that never boards a boat');
        break;
      case 'lanternLit':
        break;
      case 'objective':
        ref(ns.objective, c.objective, 'objective', path);
        break;
      case 'choice': {
        const opts = options.get(c.node);
        if (!opts) err(path, `unknown choice node "${c.node}"`);
        else if (!opts.has(c.option)) err(path, `unknown option "${c.option}" in "${c.node}"`);
        break;
      }
      case 'inZone':
        ref(ns.zone, c.zone, 'zone', path);
        if (c.who !== undefined && c.who !== 'player' && !isTarget(c.who))
          err(path, `unknown actor or group "${c.who}"`);
        break;
      case 'actorDead':
        ref(ns.actor, c.actor, 'actor', path);
        break;
      case 'groupDefeated':
        ref(ns.group, c.group, 'group', path);
        break;
      case 'timerElapsed':
        if (!timersStarted.has(c.timer)) err(path, `timer "${c.timer}" is never started`);
        break;
      case 'dialogueDone':
        ref(ns.dialogue, c.dialogue, 'dialogue', path);
        break;
      case 'flagAtLeast':
        if (!c.flag) err(path, 'empty flag id');
        if (!Number.isFinite(c.value)) err(path, 'value must be a number');
        break;
      case 'ammoAtMost':
        if (!(Number.isInteger(c.rounds) && c.rounds >= 0))
          err(path, 'rounds must be a whole number ≥ 0');
        break;
      case 'stat':
        if (!MISSION_STAT_NAMES.includes(c.stat)) err(path, `unknown stat "${String(c.stat)}"`);
        if (!(Number.isInteger(c.atLeast) && c.atLeast >= 1))
          err(path, 'atLeast must be a whole number ≥ 1');
        break;
      case 'spotted':
        if (c.by !== undefined && !isTarget(c.by)) err(path, `unknown actor or group "${c.by}"`);
        break;
      case 'meter': {
        if (!meterIds.has(c.meter)) err(path, `unknown meter "${c.meter}"`);
        if (c.atLeast === undefined && c.atMost === undefined)
          err(path, 'meter needs atLeast or atMost');
        for (const v of [c.atLeast, c.atMost])
          if (v !== undefined && !(Number.isFinite(v) && v >= 0 && v <= 1))
            err(path, 'atLeast and atMost must be 0 to 1');
        break;
      }
      case 'interact':
        if (!isTarget(c.target) && !ns.marker.has(c.target) && !ns.zone.has(c.target))
          warn(path, `interact target "${c.target}" is not an actor, group, marker or zone`);
        break;
      default:
        break;
    }
  }

  // --- structure rules (BRIEF §5a/§5b) ----------------------------------------
  if (!m.objectives.some((o) => o.kind === 'primary'))
    err('objectives', 'needs at least one primary objective');
  if (m.choices.length < 2) err('choices', 'needs at least 2 choice points');
  m.choices.forEach((c, i) => {
    const p = `choices[${i}]`;
    if (c.options.length < 3 || c.options.length > 4) err(p, 'needs 3–4 options');
    if (!c.options.some((o) => o.historical)) warn(p, 'no option is marked historical');
    if (new Set(c.options.map((o) => o.tone)).size < 2)
      warn(p, 'options should mix tones (heroic / neutral / dark)');
    c.options.forEach((o, j) => checkWeight(o.gradeWeight, `${p}.options[${j}].gradeWeight`));
    checkWeight(c.hesitate.gradeWeight, `${p}.hesitate.gradeWeight`);
    if (c.timerSeconds !== undefined && !(c.timerSeconds > 0))
      err(`${p}.timerSeconds`, 'must be > 0');
  });

  const startedChoices = new Set(
    actions.flatMap(([a]) => (a.do === 'startChoice' ? [a.node] : [])),
  );
  m.choices.forEach((c, i) => {
    if (!startedChoices.has(c.id)) err(`choices[${i}]`, `choice "${c.id}" is never started`);
  });

  const reachedOutcomes = new Set([
    ...actions.flatMap(([a]) => (a.do === 'endMission' ? [a.outcome] : [])),
    ...m.failConditions.map((f) => f.outcome),
  ]);
  if (!m.outcomes.some((o) => o.kind === 'pass'))
    err('outcomes', 'needs at least one pass outcome');
  m.outcomes.forEach((o, i) => {
    if (!reachedOutcomes.has(o.id)) err(`outcomes[${i}]`, `outcome "${o.id}" is unreachable`);
    if (o.gradeCap && o.kind !== 'pass') warn(`outcomes[${i}]`, 'gradeCap only applies to pass');
  });
  m.failConditions.forEach((f, i) => {
    const o = m.outcomes.find((x) => x.id === f.outcome);
    if (o && o.kind === 'pass')
      err(`failConditions[${i}]`, 'fail condition points at a pass outcome');
  });

  if (!ns.cutscene.has(m.intro.cutscene))
    err('intro.cutscene', `unknown cutscene "${m.intro.cutscene}"`);
  if (m.intro.seconds < 15 || m.intro.seconds > 60) err('intro.seconds', 'must be 15–60');

  for (const [key, lines] of Object.entries(m.dialogue)) {
    if (lines.length === 0) warn(`dialogue.${key}`, 'empty dialogue');
    lines.forEach((l, i) => {
      if (!SPEAKER_KEYWORDS.has(l.speaker) && !ns.actor.has(l.speaker))
        err(`dialogue.${key}[${i}].speaker`, `unknown speaker "${l.speaker}"`);
      if (l.to !== undefined) {
        const to = `dialogue.${key}[${i}].to`;
        if (l.to !== 'player' && !ns.actor.has(l.to))
          err(to, `unknown listener "${String(l.to)}" (an actor id or "player")`);
        else if (l.to === l.speaker) warn(to, 'speaker and listener are the same');
      }
    });
  }
  m.cutscenes.forEach((c, i) => {
    if (c.dialogue !== undefined)
      ref(ns.dialogue, c.dialogue, 'dialogue', `cutscenes[${i}].dialogue`);
    const length = c.shots.reduce((n, s) => n + s.seconds, 0);
    c.cues?.forEach((q, j) => {
      const path = `cutscenes[${i}].cues[${j}]`;
      if (!q.sound) err(path, 'empty sound id');
      else inRegistry(registries.sounds, q.sound, 'sound', `${path}.sound`);
      if (!(Number.isFinite(q.at) && q.at >= 0 && q.at < length))
        err(path, `cue at ${String(q.at)} s is outside the cutscene (0 to ${String(length)} s)`);
    });
  });
  m.objectives.forEach((o, i) => {
    if (o.marker !== undefined) ref(ns.marker, o.marker, 'marker', `objectives[${i}].marker`);
  });

  // --- maps (one per stage) ------------------------------------------------------
  const inMap = (mp: MapDef, p: Vec3) =>
    Math.abs(p.x) <= mp.sizeMeters[0] / 2 && Math.abs(p.z) <= mp.sizeMeters[1] / 2;
  for (const [stage, mp] of maps) {
    const mpath = mapPath(stage);
    const [w, d] = mp.sizeMeters;
    const areaKm2 = (w * d) / 1e6;
    if (!(w > 0 && d > 0)) err(`${mpath}.sizeMeters`, 'must be positive');
    else if ((!mp.bounded && areaKm2 < 0.25) || areaKm2 > 1.5)
      warn(
        `${mpath}.sizeMeters`,
        `${areaKm2.toFixed(2)} km² is outside the 0.5–1 km² target (ADR 0007)`,
      );
    if (!inMap(mp, mp.spawn.position)) err(`${mpath}.spawn`, 'player spawn is outside the map');
    mp.paths.forEach((p, i) => {
      if (p.points.length < 2) err(`${mpath}.paths[${i}]`, 'a path needs at least 2 points');
      if (p.corridor !== undefined && !(Number.isFinite(p.corridor) && p.corridor > 0))
        err(`${mpath}.paths[${i}].corridor`, 'corridor must be a number of metres > 0');
      p.points.forEach((pt, j) => {
        if (!inMap(mp, pt)) warn(`${mpath}.paths[${i}].points[${j}]`, 'outside the map');
      });
    });
    mp.zones.forEach((z, i) => {
      if (
        z.footing !== undefined &&
        !(Number.isFinite(z.footing) && z.footing >= 0 && z.footing <= 1)
      )
        err(`${mpath}.zones[${i}].footing`, 'footing must be a number from 0 to 1');
    });
    mp.markers.forEach((k, i) => {
      if (typeof k.at === 'string') {
        if (!mp.zones.some((z) => z.id === k.at))
          err(`${mpath}.markers[${i}].at`, `unknown zone "${k.at}" in this stage`);
      } else if (!inMap(mp, k.at)) warn(`${mpath}.markers[${i}].at`, 'outside the map');
    });
  }
  const stageMap = (stage: string | undefined, path: string): MapDef => {
    const mp = maps.get(stage ?? START_STAGE);
    if (!mp) err(path, `unknown stage "${stage}"`);
    return mp ?? m.map;
  };
  (m.segments ?? []).forEach((s, i) => {
    if (!allMaps.some((mp) => inMap(mp, s.spawn.position)))
      warn(`segments[${i}].spawn`, 'outside every stage map');
  });
  m.actors.forEach((a, i) => {
    const mp = stageMap(a.stage, `actors[${i}].stage`);
    if (!inMap(mp, a.spawn.position)) warn(`actors[${i}].spawn`, 'outside the map');
    checkBehavior(a.behavior, `actors[${i}].behavior`);
    inRegistry(registries.characters, a.character, 'character', `actors[${i}].character`);
    if (a.mount !== undefined) inRegistry(mounts, a.mount, 'mount', `actors[${i}].mount`);
    if (a.npc !== undefined) checkNpcTuning(a.npc, `actors[${i}].npc`);
    if (a.initial !== undefined && typeof a.initial !== 'boolean')
      err(`actors[${i}].initial`, 'must be true or false');
    if (a.initial === false && !actions.some(([x]) => x.do === 'spawnActor' && x.actor === a.id))
      warn(`actors[${i}].initial`, `"${a.id}" starts hidden and no spawnActor brings it in`);
  });
  m.groups.forEach((g, i) => {
    const mp = stageMap(g.stage, `groups[${i}].stage`);
    if (!inMap(mp, g.spawn.position)) warn(`groups[${i}].spawn`, 'outside the map');
    if (!(g.count > 0)) err(`groups[${i}].count`, 'must be > 0');
    checkBehavior(g.behavior, `groups[${i}].behavior`);
    if (!g.character) err(`groups[${i}].character`, 'empty character id');
    else inRegistry(registries.characters, g.character, 'character', `groups[${i}].character`);
    g.loadout?.forEach((it, j) =>
      inRegistry(registries.items, it, 'item', `groups[${i}].loadout[${j}]`),
    );
    if (g.npc !== undefined) checkNpcTuning(g.npc, `groups[${i}].npc`);
    if (!GROUP_FORMATIONS.includes(g.formation))
      err(`groups[${i}].formation`, `unknown formation "${String(g.formation)}"`);
    else if (g.formation === 'ring' && g.count < 3)
      err(`groups[${i}].formation`, 'a ring needs at least 3 members');
    if (g.mount !== undefined) inRegistry(mounts, g.mount, 'mount', `groups[${i}].mount`);
    if (g.characters !== undefined) {
      if (!Array.isArray(g.characters) || g.characters.length === 0)
        err(`groups[${i}].characters`, 'omit the field instead of an empty list');
      else
        g.characters.forEach((c, j) => {
          if (!c) err(`groups[${i}].characters[${j}]`, 'empty character id');
          else inRegistry(registries.characters, c, 'character', `groups[${i}].characters[${j}]`);
        });
    }
  });
  // E-18: Native camps (ADR 0020 decision 10).
  const fightingAs = new Map<string, string[]>();
  for (const [a] of actions)
    if (a.do === 'setBehavior' && FIGHTING_BEHAVIORS.has(parseBehavior(a.behavior).name))
      fightingAs.set(a.target, [...(fightingAs.get(a.target) ?? []), a.behavior]);
  const checkCamp = (side: Side, camp: NativeCamp | undefined, path: string) => {
    if (camp === undefined) return;
    if (!NATIVE_CAMPS.includes(camp)) err(`${path}.camp`, `unknown camp "${String(camp)}"`);
    else if (side !== 'native') err(`${path}.camp`, "camp is only for side 'native'");
  };
  const nativeFighter = (
    who: { id: string; side: Side; camp?: NativeCamp; behavior: string },
    path: string,
  ) => {
    if (who.side !== 'native' || who.camp !== undefined) return;
    const first = FIGHTING_BEHAVIORS.has(parseBehavior(who.behavior).name) ? [who.behavior] : [];
    const fights = [...first, ...(fightingAs.get(who.id) ?? [])];
    if (fights.length > 0)
      warn(
        path,
        `Native "${who.id}" fights ("${fights[0]}") with no camp: it is nobody's target and ` +
          "fires at nobody; set camp 'crown', 'against-crown' or 'neutral'",
      );
  };
  m.actors.forEach((a, i) => {
    checkCamp(a.side, a.camp, `actors[${i}]`);
    nativeFighter(a, `actors[${i}]`);
  });
  m.groups.forEach((g, i) => {
    checkCamp(g.side, g.camp, `groups[${i}]`);
    nativeFighter(g, `groups[${i}]`);
  });
  checkCamp(m.role.side, m.role.camp, 'role');
  (m.segments ?? []).forEach((s, i) => checkCamp(s.role.side, s.role.camp, `segments[${i}].role`));
  inRegistry(registries.outfits, m.role.outfit, 'outfit', 'role.outfit');
  m.role.loadout.forEach((it, j) => inRegistry(registries.items, it, 'item', `role.loadout[${j}]`));
  const roleRounds: Array<[number | undefined, string]> = [
    [m.role.rounds, 'role.rounds'],
    ...(m.segments ?? []).map((s, i): [number | undefined, string] => [
      s.role.rounds,
      `segments[${i}].role.rounds`,
    ]),
  ];
  for (const [r, p] of roleRounds)
    if (r !== undefined && !(Number.isInteger(r) && r >= 0)) err(p, 'must be a whole number ≥ 0');
  // E-21a: an empty-musket start.
  const roleLoaded: Array<[boolean | undefined, string]> = [
    [m.role.loaded, 'role.loaded'],
    ...(m.segments ?? []).map((s, i): [boolean | undefined, string] => [
      s.role.loaded,
      `segments[${i}].role.loaded`,
    ]),
  ];
  for (const [v, p] of roleLoaded)
    if (v !== undefined && typeof v !== 'boolean') err(p, 'must be true or false');
  if (m.role.mount !== undefined) inRegistry(mounts, m.role.mount, 'mount', 'role.mount');
  if (m.environment.startHour < 0 || m.environment.startHour >= 24)
    err('environment.startHour', 'must be 0–24');

  // --- grading ----------------------------------------------------------------
  const t = m.grading.thresholds;
  if (!(t.S > t.A && t.A > t.B && t.B > t.C && t.C >= 0 && t.S <= 100))
    err('grading.thresholds', 'must satisfy 100 ≥ S > A > B > C ≥ 0');
  if (!m.grading.metrics.some((x) => x.weight > 0))
    err('grading.metrics', 'needs at least one metric with weight > 0');
  m.grading.metrics.forEach((x, i) => {
    if (x.metric === 'time' && !(x.maxSeconds > x.parSeconds && x.parSeconds > 0))
      err(`grading.metrics[${i}]`, 'time needs 0 < parSeconds < maxSeconds');
  });

  // --- history notes ------------------------------------------------------------
  if (m.historyNotes.sources.length === 0) err('historyNotes.sources', 'needs at least one source');
  m.historyNotes.sources.forEach((s, i) => {
    if (!/^https:\/\//.test(s.url)) err(`historyNotes.sources[${i}].url`, 'must be an https URL');
  });
  if (m.historyNotes.limits) {
    if (m.historyNotes.limits.length === 0)
      err('historyNotes.limits', 'omit the field instead of an empty list');
    m.historyNotes.limits.forEach((s, i) => {
      if (s.trim() === '') err(`historyNotes.limits[${i}]`, 'must not be empty');
    });
  }

  // --- player-visible prose -------------------------------------------------------
  for (const [text, path] of visibleText(m)) {
    const lower = text.toLowerCase();
    for (const phrase of BANNED_PHRASES)
      if (lower.includes(phrase)) err(path, `banned phrase "${phrase}"`);
    if (EMOJI.test(text)) err(path, 'contains emoji');
    if ((text.match(/—/g) ?? []).length > 1) warn(path, 'more than one em dash');
  }

  return { ok: errors.length === 0, errors, warnings };

  // --- helpers ------------------------------------------------------------------
  function collect(ids: string[], path: string): Set<string> {
    const set = new Set<string>();
    ids.forEach((id, i) => {
      if (!id) err(`${path}[${i}]`, 'empty id');
      else if (set.has(id)) err(`${path}[${i}]`, `duplicate id "${id}"`);
      set.add(id);
    });
    return set;
  }
  function collectMaps(key: 'zones' | 'markers' | 'paths'): Set<string> {
    const set = new Set<string>();
    for (const [stage, mp] of maps)
      mp[key].forEach((x, i) => {
        const p = `${mapPath(stage)}.${key}[${i}]`;
        if (!x.id) err(p, 'empty id');
        else if (set.has(x.id)) err(p, `duplicate id "${x.id}"`);
        set.add(x.id);
      });
    return set;
  }
  /** E-11a: optional NPC tuning on an actor or a group. */
  function checkNpcTuning(t: NpcTuningDef, path: string) {
    const range = (v: number | undefined, lo: number, hi: number, key: string) => {
      if (v !== undefined && !(Number.isFinite(v) && v >= lo && v <= hi))
        err(`${path}.${key}`, `must be ${lo} to ${hi}`);
    };
    range(t.sight, 1, 200, 'sight');
    range(t.fovDeg, 5, 180, 'fovDeg');
    range(t.pause, 0, 120, 'pause');
    if (t.pace !== undefined && !NPC_PACES.includes(t.pace))
      err(`${path}.pace`, `unknown pace "${String(t.pace)}"`);
    if (t.lantern !== undefined && typeof t.lantern !== 'boolean')
      err(`${path}.lantern`, 'must be true or false');
    // E-11b: combat tuning.
    if (t.troop !== undefined && !NPC_TROOPS.includes(t.troop))
      err(`${path}.troop`, `unknown troop "${String(t.troop)}"`);
    range(t.fireAt, 5, 300, 'fireAt');
    range(t.breakAt, 0.05, 1, 'breakAt');
  }
  function checkDate(s: string, path: string) {
    if (!ISO_DATE.test(s) || Number.isNaN(Date.parse(s))) err(path, `"${s}" is not yyyy-mm-dd`);
  }
  function checkWeight(v: number, path: string) {
    if (!(v >= -1 && v <= 1)) err(path, 'must be within -1…1');
  }
}

/** Every string a player can see, with its path. */
export function visibleText(m: MissionDef): Array<[string, string]> {
  const out: Array<[string, string]> = [
    [m.title, 'title'],
    [m.date.label, 'date.label'],
    [m.place.name, 'place.name'],
    [m.role.title, 'role.title'],
    [m.historyNotes.whatHappened, 'historyNotes.whatHappened'],
  ];
  m.historyNotes.dramatized.forEach((s, i) => out.push([s, `historyNotes.dramatized[${i}]`]));
  m.historyNotes.limits?.forEach((s, i) => out.push([s, `historyNotes.limits[${i}]`]));
  m.objectives.forEach((o, i) => out.push([o.text, `objectives[${i}].text`]));
  m.choices.forEach((c, i) => {
    out.push(
      [c.prompt, `choices[${i}].prompt`],
      [c.hesitate.summary, `choices[${i}].hesitate.summary`],
    );
    c.options.forEach((o, j) => {
      const p = `choices[${i}].options[${j}]`;
      out.push([o.label, `${p}.label`], [o.summary, `${p}.summary`]);
      if (o.detail) out.push([o.detail, `${p}.detail`]);
    });
  });
  m.outcomes.forEach((o, i) =>
    out.push([o.title, `outcomes[${i}].title`], [o.summary, `outcomes[${i}].summary`]),
  );
  m.failConditions.forEach((f, i) => out.push([f.message, `failConditions[${i}].message`]));
  m.checkpoints.forEach((c, i) => out.push([c.label, `checkpoints[${i}].label`]));
  m.map.markers.forEach((k, i) => out.push([k.label, `map.markers[${i}].label`]));
  (m.stages ?? []).forEach((s, si) => {
    s.map.markers.forEach((k, i) => out.push([k.label, `stages[${si}].map.markers[${i}].label`]));
    if (s.card)
      out.push(
        [s.card.date.label, `stages[${si}].card.date.label`],
        [s.card.place.name, `stages[${si}].card.place.name`],
      );
  });
  (m.segments ?? []).forEach((s, i) =>
    out.push(
      [s.role.title, `segments[${i}].role.title`],
      [s.card.date.label, `segments[${i}].card.date.label`],
      [s.card.place.name, `segments[${i}].card.place.name`],
    ),
  );
  m.actors.forEach((a, i) => out.push([a.name, `actors[${i}].name`]));
  (m.meters ?? []).forEach((md, i) => out.push([md.label, `meters[${i}].label`]));
  for (const [a, path] of collectScript(m).actions)
    if (a.do === 'showCard') {
      out.push(
        [a.card.date.label, `${path}.card.date.label`],
        [a.card.place.name, `${path}.card.place.name`],
      );
      if (a.text) out.push([a.text, `${path}.text`]);
    }
  for (const [key, lines] of Object.entries(m.dialogue))
    lines.forEach((l, i) => out.push([l.text, `dialogue.${key}[${i}].text`]));
  return out;
}
