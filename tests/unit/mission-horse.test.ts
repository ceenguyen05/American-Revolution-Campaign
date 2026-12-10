/**
 * E-10a (ADR 0018): the horse in mission data. Validator cases for the `horse` action, the
 * `stat` condition, `ZoneDef.footing` and the mounts registry; the runtime's handling of
 * both; the mission host placing, seating and unseating the player, laying footing,
 * checkpointing a placed horse, and the `stat` condition fed by real falls. Also E-16: the
 * host holds the cursor free once the mission has ended.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { Engine } from '../../src/core/engine';
import { parseFlags } from '../../src/core/flags';
import { createTestHook } from '../../src/core/test-hook';
import { footingPatches, zoneBadness, FOOTING_EDGE } from '../../src/gameplay/horse/horse-ground';
import { HORSE_PROFILE_LIST, HORSE_PROFILES } from '../../src/gameplay/horse/horse-profiles';
import {
  HorseSystem,
  type HorseSave,
  type HorseStateView,
} from '../../src/gameplay/horse/horse-system';
import { missionHorseFor } from '../../src/gameplay/horse/mission-horse';
import { registerMissionCommands } from '../../src/gameplay/mission/commands';
import { placeOf } from '../../src/gameplay/mission/horse-link';
import { END_LOCK, HORSE_SYSTEM_KEY, MissionHost } from '../../src/gameplay/mission/mission-host';
import { Player } from '../../src/gameplay/player/player';
import { M10, SLICE_REGISTRIES } from '../../src/missions/data';
import { HORSE_PROFILE_IDS } from '../../src/missions/registries';
import { MissionRuntime } from '../../src/missions/runtime';
import type {
  CheckpointData,
  MissionRuntimeState,
  MissionUi,
  MissionWorld,
} from '../../src/missions/runtime-api';
import type { Action, HorseOrder, MissionDef, ZoneDef } from '../../src/missions/schema';
import { missionUsesHorse, validateMission } from '../../src/missions/validate';
import { CollisionGroups } from '../../src/physics/groups';
import { loadRapier, type Rapier } from '../../src/physics/rapier';
import { PhysicsWorld } from '../../src/physics/world';
import { sampleMission } from './fixtures/sample-mission';

const errors = (m: MissionDef, reg = {}) =>
  validateMission(m, reg).errors.map((e) => `${e.path}: ${e.message}`);
const warnings = (m: MissionDef) =>
  validateMission(m).warnings.map((e) => `${e.path}: ${e.message}`);

/**
 * The sample mission on foot with script horses: interacting with `friend` places a saddle
 * horse at `m-road`, `z-road` seats the player where they stand, `z-town` steps them down;
 * two losses set `thrown` (the M10 F3 pattern). `z-mud` has footing 0.8.
 */
function horseMission(): MissionDef {
  const m = sampleMission();
  delete m.role.mount;
  m.map.zones.push({
    id: 'z-mud',
    shape: 'circle',
    center: { x: 0, y: 0, z: -40 },
    radius: 15,
    footing: 0.8,
  });
  m.checkpoints.push({ id: 'cp-horse', label: 'A horse' });
  m.triggers.push(
    {
      id: 'tr-place',
      when: { kind: 'interact', target: 'friend' },
      do: [
        { do: 'horse', mount: 'horse-saddle', at: 'm-road' },
        { do: 'checkpoint', checkpoint: 'cp-horse' },
      ],
    },
    {
      id: 'tr-ride',
      when: { kind: 'interact', target: 'z-road' },
      do: [{ do: 'horse', mount: 'horse-bay', ride: true }],
    },
    {
      id: 'tr-down',
      when: { kind: 'interact', target: 'z-town' },
      do: [{ do: 'horse', dismount: true }],
    },
    {
      id: 'tr-thrown',
      when: { kind: 'stat', stat: 'losses', atLeast: 2 },
      do: [{ do: 'setFlag', flag: 'thrown', value: true }],
    },
  );
  return m;
}

/** Pushes actions into the sample mission's first trigger (`tr-late`). */
function withActions(...actions: unknown[]): MissionDef {
  const m = sampleMission();
  m.triggers[0]!.do.push(...(actions as Action[]));
  return m;
}

describe('schema: horse action, stat condition, footing, mounts (ADR 0018)', () => {
  it('accepts every horse order, stat and footing; existing data is unchanged', () => {
    expect(errors(horseMission())).toEqual([]);
    expect(warnings(horseMission())).toEqual(warnings(sampleMission()));
    expect(errors(sampleMission())).toEqual([]);
    expect(validateMission(M10, SLICE_REGISTRIES).errors).toEqual([]);
    const m = withActions(
      { do: 'horse', mount: 'horse-officer', at: 'z-town' },
      { do: 'horse', mount: 'horse-bay' },
      { do: 'horse', mount: 'horse-bay', ride: false },
    );
    m.map.zones[0]!.footing = 0;
    m.map.zones[1]!.footing = 1;
    expect(errors(m)).toEqual([]);
  });

  it('knows a mission on foot with a horse action rides', () => {
    const foot = sampleMission();
    delete foot.role.mount;
    expect(missionUsesHorse(foot)).toBe(false);
    expect(missionUsesHorse(horseMission())).toBe(true);
    const dismountOnly = sampleMission();
    delete dismountOnly.role.mount;
    dismountOnly.triggers[0]!.do.push({ do: 'horse', dismount: true });
    expect(missionUsesHorse(dismountOnly)).toBe(true);
    expect(missionUsesHorse(M10)).toBe(true);
  });

  it('rejects an unknown mount or place, and bad combinations', () => {
    const m = withActions(
      { do: 'horse', mount: 'pony' },
      { do: 'horse', mount: 'horse-bay', at: 'm-nowhere' },
      { do: 'horse', mount: 'horse-bay', at: 'm-road', ride: true },
      { do: 'horse', dismount: true, mount: 'horse-bay' },
      { do: 'horse', dismount: true, at: 'm-road' },
      { do: 'horse', dismount: true, ride: false },
      { do: 'horse' },
      { do: 'horse', dismount: false, mount: 'horse-bay' },
      { do: 'horse', mount: '' },
    );
    expect(errors(m)).toEqual([
      'triggers[0].do[1].mount: unknown mount "pony"',
      'triggers[0].do[2].at: unknown marker or zone "m-nowhere"',
      'triggers[0].do[3]: horse: at cannot go with ride',
      'triggers[0].do[4]: horse: dismount cannot go with mount, at or ride',
      'triggers[0].do[5]: horse: dismount cannot go with mount, at or ride',
      'triggers[0].do[6]: horse: dismount cannot go with mount, at or ride',
      'triggers[0].do[7]: horse needs mount or dismount: true',
      'triggers[0].do[8]: horse: dismount must be true or left out',
      'triggers[0].do[9]: horse needs mount or dismount: true',
    ]);
  });

  it('checks mounts against HORSE_PROFILE_IDS by default, or the given registry', () => {
    const m = sampleMission();
    m.role.mount = 'pony';
    m.actors[0]!.mount = 'mule';
    expect(errors(m)).toEqual([
      'actors[0].mount: unknown mount "mule"',
      'role.mount: unknown mount "pony"',
    ]);
    expect(errors(m, { mounts: ['pony', 'mule'] })).toEqual([]);
    const s = horseMission();
    s.segments = [
      {
        id: 'seg',
        role: { ...s.role, mount: 'donkey' },
        card: {
          date: { start: '1775-04-18', label: 'April 18, 1775' },
          place: { name: 'The road', region: 'Massachusetts Bay' },
        },
        spawn: { position: { x: 0, y: 0, z: 0 } },
      },
    ];
    s.triggers[0]!.do.push({ do: 'switchRole', segment: 'seg' });
    expect(errors(s)).toEqual(['segments[0].role.mount: unknown mount "donkey"']);
    expect(errors(horseMission(), { mounts: ['horse-bay'] })).toEqual([
      'triggers[1].do[0].mount: unknown mount "horse-saddle"',
    ]);
  });

  it('rejects a stat that is not a whole number of 1 or more, or an unknown stat', () => {
    const m = sampleMission();
    m.triggers[0]!.when = {
      kind: 'any',
      of: [
        { kind: 'stat', stat: 'losses', atLeast: 0 },
        { kind: 'stat', stat: 'detections', atLeast: 1.5 },
        { kind: 'stat', stat: 'hits' as never, atLeast: 1 },
        { kind: 'stat', stat: 'shotsHit', atLeast: Number.NaN },
        { kind: 'stat', stat: 'shotsFired', atLeast: 3 },
      ],
    };
    expect(errors(m)).toEqual([
      'triggers[0].when.of[0]: atLeast must be a whole number ≥ 1',
      'triggers[0].when.of[1]: atLeast must be a whole number ≥ 1',
      'triggers[0].when.of[2]: unknown stat "hits"',
      'triggers[0].when.of[3]: atLeast must be a whole number ≥ 1',
    ]);
  });

  it('rejects footing outside 0 to 1, in any stage', () => {
    const m = sampleMission();
    m.map.zones[0]!.footing = -0.1;
    m.map.zones[1]!.footing = 1.5;
    expect(errors(m)).toEqual([
      'map.zones[0].footing: footing must be a number from 0 to 1',
      'map.zones[1].footing: footing must be a number from 0 to 1',
    ]);
    m.map.zones[0]!.footing = Number.NaN;
    m.map.zones[1]!.footing = 0.5;
    expect(errors(m)).toEqual(['map.zones[0].footing: footing must be a number from 0 to 1']);
  });

  it('warns for a dismount in a mission where no one rides', () => {
    const m = sampleMission();
    delete m.role.mount;
    m.triggers[0]!.do.push({ do: 'horse', dismount: true });
    expect(warnings(m)).toContain(
      'triggers[0].do[1]: horse dismount in a mission where no one rides',
    );
    expect(warnings(horseMission())).not.toContain(
      'triggers[3].do[0]: horse dismount in a mission where no one rides',
    );
  });

  it('keeps the registry id list and the engine profile table in step', () => {
    expect(Object.keys(HORSE_PROFILES).sort()).toEqual([...HORSE_PROFILE_IDS].sort());
    for (const [id, p] of Object.entries(HORSE_PROFILES)) expect(p.id).toBe(id);
    expect(HORSE_PROFILE_LIST).toEqual(HORSE_PROFILE_IDS);
    // The slice registry still lists the same mounts.
    expect([...SLICE_REGISTRIES.mounts!].sort()).toEqual([...HORSE_PROFILE_IDS].sort());
  });
});

describe('footing patches (ADR 0018)', () => {
  it('turns circle, box (turned) and polygon zones into bad ground; skips firm zones', () => {
    const zones: ZoneDef[] = [
      { id: 'c', shape: 'circle', center: { x: 0, y: 0, z: 0 }, radius: 10, footing: 0.6 },
      {
        id: 'b',
        shape: 'box',
        center: { x: 100, y: 0, z: 0 },
        size: { x: 40, y: 5, z: 8 },
        headingDeg: 90,
        footing: 1,
      },
      {
        id: 'p',
        shape: 'polygon',
        points: [
          { x: -100, z: -10 },
          { x: -80, z: -10 },
          { x: -80, z: 10 },
          { x: -100, z: 10 },
        ],
        footing: 0.5,
      },
      { id: 'firm', shape: 'circle', center: { x: 0, y: 0, z: 0 }, radius: 50, footing: 0 },
      { id: 'plain', shape: 'circle', center: { x: 0, y: 0, z: 0 }, radius: 50 },
    ];
    const g = footingPatches(zones);
    expect(g.map((p) => p.id)).toEqual(['c', 'b', 'p']);
    // Circle: full inside, fading over the last FOOTING_EDGE metres.
    expect(zoneBadness(g, 0, 0)).toBeCloseTo(0.6, 6);
    expect(zoneBadness(g, 10 - FOOTING_EDGE / 2, 0)).toBeCloseTo(0.3, 6);
    expect(zoneBadness(g, 11, 0)).toBe(0);
    // Box 40 x 8 turned 90 degrees: long along z, narrow along x.
    expect(zoneBadness(g, 100, 15)).toBeCloseTo(1, 6);
    expect(zoneBadness(g, 100, -15)).toBeCloseTo(1, 6);
    expect(zoneBadness(g, 103, 0)).toBeCloseTo(0.5, 6);
    expect(zoneBadness(g, 115, 0)).toBe(0);
    // Polygon.
    expect(zoneBadness(g, -90, 0)).toBeCloseTo(0.5, 6);
    expect(zoneBadness(g, -79, 0)).toBe(0);
  });

  it('finds where a marker or zone stands, in any stage', () => {
    const m = horseMission();
    expect(placeOf(m, 'm-road')).toEqual({ x: 100, z: -300 });
    expect(placeOf(m, 'z-town')).toEqual({ x: -200, z: 200 });
    expect(placeOf(m, 'nowhere')).toBeNull();
  });
});

describe('runtime: horse action and stat condition', () => {
  function fakeWorld(orders: HorseOrder[]): MissionWorld {
    const done = { then: (f?: () => void) => (f?.(), done) } as unknown as PromiseLike<void>;
    return {
      spawnGroup() {},
      despawnGroup() {},
      setBehavior() {},
      setAlertness() {},
      showMarker() {},
      hideMarker() {},
      playDialogue: () => done,
      playCutscene: () => done,
      setChoiceFreeze() {},
      setEnvironment() {},
      loadStage: () => done,
      switchRole: () => done,
      playSound() {},
      casualty() {},
      setPlayerRounds() {},
      horse: (o) => orders.push(o),
      captureWorld: () => ({
        player: { position: { x: 0, y: 0, z: 0 }, health: 1, mounted: false },
        systems: {},
      }),
      restoreWorld() {},
    };
  }
  const ui: MissionUi = {
    setObjective() {},
    presentChoice: () => new Promise(() => {}),
    closeChoice() {},
    notifyCheckpoint() {},
    showCard: () => Promise.resolve(),
    showOutcome() {},
  };

  it('sends place, ride and dismount orders to the world', () => {
    const orders: HorseOrder[] = [];
    const rt = new MissionRuntime(horseMission(), { world: fakeWorld(orders), ui });
    rt.start({ skipIntro: true });
    rt.push({ type: 'interact', target: 'friend' });
    rt.tick(1 / 60);
    rt.push({ type: 'interact', target: 'z-road' });
    rt.tick(1 / 60);
    rt.push({ type: 'interact', target: 'z-town' });
    rt.tick(1 / 60);
    expect(orders).toEqual([
      { mount: 'horse-saddle', at: 'm-road' },
      { mount: 'horse-bay', ride: true },
      { dismount: true },
    ]);
    expect(rt.recentLog().some((e) => e.text === 'horse horse-saddle at m-road')).toBe(true);
  });

  it('fires a stat trigger at the threshold, and a restore rewinds it', () => {
    const rt = new MissionRuntime(horseMission(), { world: fakeWorld([]), ui });
    rt.start({ skipIntro: true });
    rt.push({ type: 'interact', target: 'friend' }); // checkpoint cp-horse, losses 0
    rt.tick(1 / 60);
    const cp = rt.lastCheckpoint as CheckpointData;
    rt.push({ type: 'friendlyLoss' });
    rt.tick(1 / 60);
    expect(rt.state().flags.thrown).toBeUndefined();
    rt.push({ type: 'friendlyLoss' });
    rt.tick(1 / 60);
    expect(rt.state().stats.losses).toBe(2);
    expect(rt.state().flags.thrown).toBe(true);
    rt.restore(cp);
    rt.tick(1 / 60);
    expect(rt.state().stats.losses).toBe(0);
    expect(rt.state().flags.thrown).toBeUndefined();
  });

  it('reads detections, shots fired and hits', () => {
    const m = sampleMission();
    m.triggers.push(
      {
        id: 'tr-seen',
        when: { kind: 'stat', stat: 'detections', atLeast: 2 },
        do: [{ do: 'setFlag', flag: 'seen', value: true }],
      },
      {
        id: 'tr-hits',
        when: {
          kind: 'all',
          of: [
            { kind: 'stat', stat: 'shotsFired', atLeast: 2 },
            { kind: 'stat', stat: 'shotsHit', atLeast: 1 },
          ],
        },
        do: [{ do: 'setFlag', flag: 'hit', value: true }],
      },
    );
    const rt = new MissionRuntime(m, { world: fakeWorld([]), ui });
    rt.start({ skipIntro: true });
    rt.push({ type: 'detected' });
    rt.push({ type: 'shotFired' });
    rt.push({ type: 'shotHit' });
    rt.tick(1 / 60);
    expect(rt.state().flags.seen).toBeUndefined();
    expect(rt.state().flags.hit).toBeUndefined();
    rt.push({ type: 'detected' });
    rt.push({ type: 'shotFired' });
    rt.tick(1 / 60);
    expect(rt.state().flags.seen).toBe(true);
    expect(rt.state().flags.hit).toBe(true);
  });

  it('logs and skips a horse action in a world without horses', () => {
    const world = fakeWorld([]);
    delete world.horse;
    const rt = new MissionRuntime(horseMission(), { world, ui });
    rt.start({ skipIntro: true });
    rt.push({ type: 'interact', target: 'friend' });
    rt.tick(1 / 60);
    expect(rt.recentLog().some((e) => e.text.includes('has no horses'))).toBe(true);
  });
});

describe('mission host drives script horses (engine, seated player)', () => {
  let rapier: Rapier;
  beforeAll(async () => {
    rapier = await loadRapier();
  });

  function setup() {
    const e = new Engine({ flags: parseFlags('?test=1', () => 'fixed'), scheduler: null });
    const p = new PhysicsWorld(rapier);
    p.addBox({ x: 0, y: -0.5, z: 0, hx: 600, hy: 0.5, hz: 600, groups: CollisionGroups.terrain });
    p.attach(e);
    const player = new Player(e, p, { spawn: { x: 0, y: 0.05, z: 0 }, groundAt: () => 0 });
    player.attach();
    let horse: HorseSystem | null = null;
    e.addCommand('horse.mission', () => {
      if (!horse) {
        horse = new HorseSystem(e, { player, groundAt: () => 0 });
        horse.attach();
      }
      return Promise.resolve(missionHorseFor(horse, player));
    });
    const commands = registerMissionCommands(e);
    const hook = createTestHook(e);
    return { e, player, hook, commands, horseOf: () => horse };
  }
  const state = (e: Engine) => e.command('mission.state') as MissionRuntimeState;
  const view = (e: Engine): HorseStateView => e.state().sections.horse as HorseStateView;
  const stepUntil = (hook: ReturnType<typeof createTestHook>, done: () => boolean, max = 600) => {
    for (let k = 0; k < max && !done(); k++) hook.step(1);
  };

  it('loads the horse for a mission on foot that has horse actions, with its footing laid', async () => {
    const { e, hook, commands, horseOf } = setup();
    hook.command('mission.load', horseMission(), { skipIntro: true, autoHesitate: false });
    const host = commands.current()!;
    expect(host.horseReady).not.toBeNull();
    await host.horseReady;
    hook.step(1);
    // No mounted role: no horse until a script places one.
    expect(view(e).present).toBe(false);
    expect(view(e).footing).toEqual(['z-mud']);
    expect(zoneBadness(horseOf()!.footing, 0, -40)).toBeCloseTo(0.8, 6);
    hook.command('mission.unload');
    expect(view(e).footing).toEqual([]);
  });

  it('places a riderless horse at a marker, seats and unseats the player, and checkpoints it', async () => {
    const { e, player, hook, commands } = setup();
    hook.command('mission.load', horseMission(), { skipIntro: true, autoHesitate: false });
    await commands.current()!.horseReady;

    hook.mission.inject({ type: 'interact', target: 'friend' });
    stepUntil(hook, () => view(e).present);
    let v = view(e);
    expect(v.profile).toBe('horse-saddle');
    expect(v.mounted).toBe(false);
    expect(v.pos[0]).toBeCloseTo(100, 3);
    expect(v.pos[2]).toBeCloseTo(-300, 3);
    expect(player.seat).toBeNull();
    stepUntil(hook, () => hook.command('mission.lastCheckpoint') !== null);
    const cp = hook.command('mission.lastCheckpoint') as CheckpointData;
    expect(cp.checkpointId).toBe('cp-horse');
    const saved = JSON.parse(JSON.stringify(cp.world.systems[HORSE_SYSTEM_KEY])) as HorseSave;
    expect(saved.profile).toBe('horse-saddle');
    expect(saved.seated).toBe(false);
    expect(cp.world.player.mounted).toBe(false);

    // Ride: a bay where the player stands (the saddle horse is taken away).
    hook.mission.inject({ type: 'interact', target: 'z-road' });
    stepUntil(hook, () => view(e).mounted);
    v = view(e);
    expect(v.profile).toBe('horse-bay');
    expect(v.pos[0]).toBeCloseTo(0, 1);
    expect(player.seat?.kind).toBe('horse');
    hook.step(2);
    expect(state(e).facts.mounted).toBe(true);

    // Dismount: on foot, the horse stays.
    hook.mission.inject({ type: 'interact', target: 'z-town' });
    stepUntil(hook, () => !view(e).mounted);
    expect(player.seat).toBeNull();
    expect(view(e).present).toBe(true);
    hook.step(2);
    expect(state(e).facts.mounted).toBe(false);

    // Restore: the placed saddle horse is back at the marker, riderless.
    hook.mission.restore(cp);
    hook.step(1);
    v = view(e);
    expect(v.present).toBe(true);
    expect(v.profile).toBe('horse-saddle');
    expect(v.mounted).toBe(false);
    expect(v.pos[0]).toBeCloseTo(saved.state.x, 3);
    expect(v.pos[2]).toBeCloseTo(saved.state.z, 3);
    hook.step(1);
    expect(state(e).facts.mounted).toBe(false);
  });

  it('counts falls in deep footing toward a stat condition (two falls set the flag)', async () => {
    const { e, hook, commands } = setup();
    const m = horseMission();
    // A wide bog around the spawn (the place is from the mission data, not a test command).
    m.map.zones.push({
      id: 'z-bog',
      shape: 'circle',
      center: { x: 0, y: 0, z: 0 },
      radius: 500,
      footing: 1,
    });
    hook.command('mission.load', m, { skipIntro: true, autoHesitate: false });
    await commands.current()!.horseReady;
    hook.mission.inject({ type: 'interact', target: 'z-road' });
    stepUntil(hook, () => view(e).mounted);
    expect(view(e).footing).toEqual(['z-mud', 'z-bog']);
    hook.input([{ steps: 60 * 180, hold: ['run'] }]);
    stepUntil(hook, () => state(e).flags.thrown === true, 60 * 180);
    hook.clearInput();
    expect(view(e).falls).toBeGreaterThanOrEqual(2);
    expect(state(e).stats.losses).toBeGreaterThanOrEqual(2);
    expect(state(e).flags.thrown).toBe(true);
  });
});

describe('E-16: the cursor stays free once the mission has ended', () => {
  it('holds the end lock (pointer free) until a restore resumes play or the host goes', () => {
    const e = new Engine({ flags: parseFlags('?test=1', () => 'fixed'), scheduler: null });
    const hook = createTestHook(e);
    const m = sampleMission();
    delete m.role.mount;
    m.checkpoints.push({ id: 'cp-x', label: 'Here' });
    m.triggers.push(
      {
        id: 'tr-cp',
        when: { kind: 'interact', target: 'friend' },
        do: [{ do: 'checkpoint', checkpoint: 'cp-x' }],
      },
      {
        id: 'tr-end',
        when: { kind: 'interact', target: 'z-town' },
        do: [{ do: 'endMission', outcome: 'pass' }],
      },
    );
    let released = 0;
    const host = new MissionHost(e, m, {
      skipIntro: true,
      autoHesitate: false,
      releasePointer: () => released++,
    });
    host.start();
    host.push({ type: 'interact', target: 'friend' });
    hook.step(2);
    const cp = host.runtime.lastCheckpoint as CheckpointData;
    expect(e.controls.view().pointer).toBe(false);

    host.push({ type: 'interact', target: 'z-town' });
    hook.step(1);
    expect(host.runtime.phase).toBe('ended');
    const c = e.controls.view();
    expect(c.pointer).toBe(true);
    expect(c.fire && c.move && c.look && c.interact).toBe(true);
    expect(c.sources).toContain(END_LOCK);
    expect(released).toBe(1);
    hook.step(5);
    expect(released).toBe(1);

    host.runtime.restore(cp);
    hook.step(1);
    expect(host.runtime.phase).toBe('play');
    expect(e.controls.view().sources).not.toContain(END_LOCK);
    expect(e.controls.view().pointer).toBe(false);

    host.push({ type: 'interact', target: 'z-town' });
    hook.step(1);
    expect(e.controls.view().pointer).toBe(true);
    host.dispose();
    expect(e.controls.view().pointer).toBe(false);
    expect(e.controls.view().sources).toEqual([]);
  });
});
