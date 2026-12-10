/**
 * E-14b (ADR 0015): the boat in mission data. Schema and validator cases, the runtime's
 * `boatLow` fact, and the mission host driving the boat (board, hold low, gear, leave,
 * checkpoint mid-row) on the engine with a seated player.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { Engine } from '../../src/core/engine';
import { parseFlags } from '../../src/core/flags';
import { createTestHook } from '../../src/core/test-hook';
import { BOAT_PROFILE_LIST, BOAT_PROFILES } from '../../src/gameplay/boat/boat-profiles';
import { BoatSystem, type BoatStateView } from '../../src/gameplay/boat/boat-system';
import { missionBoatFor, routeWaterY } from '../../src/gameplay/boat/mission-boat';
import { registerMissionCommands } from '../../src/gameplay/mission/commands';
import { BOAT_SYSTEM_KEY } from '../../src/gameplay/mission/mission-host';
import { Player } from '../../src/gameplay/player/player';
import { M10, SLICE_REGISTRIES } from '../../src/missions/data';
import { BOAT_PROFILE_IDS } from '../../src/missions/registries';
import { MissionRuntime } from '../../src/missions/runtime';
import type {
  CheckpointData,
  MissionRuntimeState,
  MissionUi,
  MissionWorld,
} from '../../src/missions/runtime-api';
import type { BoatOrder, Condition, MissionDef } from '../../src/missions/schema';
import { missionUsesBoat, validateMission } from '../../src/missions/validate';
import { CollisionGroups } from '../../src/physics/groups';
import { loadRapier, type Rapier } from '../../src/physics/rapier';
import { PhysicsWorld } from '../../src/physics/world';
import { sampleMission } from './fixtures/sample-mission';

const errors = (m: MissionDef, reg = {}) =>
  validateMission(m, reg).errors.map((e) => `${e.path}: ${e.message}`);
const warnings = (m: MissionDef) =>
  validateMission(m).warnings.map((e) => `${e.path}: ${e.message}`);

/**
 * The sample mission with a boat: interact `m-road` boards on `p-road` rowing steady,
 * `friend` orders hard, `z-town` goes ashore; holding low counts `lows` and takes `cp-low`.
 */
function boatMission(): MissionDef {
  const m = sampleMission();
  m.map.paths[0]!.corridor = 12;
  m.checkpoints.push({ id: 'cp-low', label: 'Lying low' });
  m.triggers.push(
    {
      id: 'tr-board',
      when: { kind: 'interact', target: 'm-road' },
      do: [{ do: 'boat', route: 'p-road', gear: 'steady' }],
    },
    {
      id: 'tr-hard',
      when: { kind: 'interact', target: 'friend' },
      do: [{ do: 'boat', gear: 'hard' }],
    },
    {
      id: 'tr-ashore',
      when: { kind: 'interact', target: 'z-town' },
      do: [{ do: 'boat', leave: true }],
    },
    {
      id: 'tr-low',
      when: { kind: 'boatLow' },
      repeat: true,
      do: [{ do: 'addFlag', flag: 'lows', by: 1 }],
    },
    {
      id: 'tr-low-cp',
      when: { kind: 'boatLow' },
      do: [{ do: 'checkpoint', checkpoint: 'cp-low' }],
    },
  );
  return m;
}

describe('schema: boat action, boatLow, corridor (ADR 0015)', () => {
  it('accepts boarding, gear, leave, boatLow and a corridor; existing data is unchanged', () => {
    expect(errors(boatMission())).toEqual([]);
    expect(warnings(boatMission())).toEqual(warnings(sampleMission()));
    // Schema additions are optional: the sample and M10 still validate as before.
    expect(errors(sampleMission())).toEqual([]);
    expect(validateMission(M10, SLICE_REGISTRIES).errors).toEqual([]);
    expect(missionUsesBoat(boatMission())).toBe(true);
    expect(missionUsesBoat(sampleMission())).toBe(false);
    // M10 boards the boat since MD-SLICE-10b.
    expect(missionUsesBoat(M10)).toBe(true);
  });

  it('accepts a profile on boarding, checked against the registry (default the engine list)', () => {
    const m = boatMission();
    m.triggers[1]!.do.push({ do: 'boat', route: 'p-road', profile: 'troop-boat-m14' });
    expect(errors(m)).toEqual([]);
    expect(errors(m, { boats: ['skiff-m10'] })).toEqual([
      'triggers[1].do[1].profile: unknown boat profile "troop-boat-m14"',
    ]);
  });

  it('rejects an unknown path or profile, leave with route or gear, and empty orders', () => {
    const m = sampleMission();
    m.triggers[0]!.do.push(
      { do: 'boat', route: 'p-nowhere' },
      { do: 'boat', route: 'p-road', profile: 'galley' },
      { do: 'boat', route: 'p-road', leave: true },
      { do: 'boat', leave: true, gear: 'slow' },
      { do: 'boat', profile: 'skiff-m10', gear: 'slow' },
      { do: 'boat' },
      { do: 'boat', leave: false },
      { do: 'boat', route: 'p-road', gear: 'fast' as never },
    );
    expect(errors(m)).toEqual([
      'triggers[0].do[1].route: unknown path "p-nowhere"',
      'triggers[0].do[2].profile: unknown boat profile "galley"',
      'triggers[0].do[3]: boat: leave cannot go with route',
      'triggers[0].do[4]: boat: leave cannot go with gear',
      'triggers[0].do[5]: boat: profile applies only when boarding (with route)',
      'triggers[0].do[6]: boat needs route, gear or leave: true',
      'triggers[0].do[7]: boat needs route, gear or leave: true',
      'triggers[0].do[8].gear: unknown gear "fast"',
    ]);
  });

  it('rejects gear or leave in a mission that never boards, and a bad corridor', () => {
    const m = sampleMission();
    m.choices[0]!.options[1]!.do.push({ do: 'boat', gear: 'slow' });
    m.triggers[0]!.do.push({ do: 'boat', leave: true });
    m.map.paths[0]!.corridor = 0;
    expect(errors(m)).toEqual([
      'triggers[0].do[1]: boat leave with no boarding (boat with route) in the mission',
      'choices[0].options[1].do[2]: boat gear with no boarding (boat with route) in the mission',
      'map.paths[0].corridor: corridor must be a number of metres > 0',
    ]);
  });

  it('warns for gear before the only boarding in the same list, boatLow with no boat, a loop route', () => {
    const m = sampleMission();
    m.triggers[0]!.do.push({ do: 'boat', gear: 'slow' }, { do: 'boat', route: 'p-road' });
    expect(warnings(m)).toContain(
      'triggers[0].do[1]: boat gear runs before the boarding in the same list',
    );
    const n = sampleMission();
    n.triggers[0]!.when = { kind: 'not', of: { kind: 'boatLow' } };
    expect(warnings(n)).toContain(
      'triggers[0].when.of: boatLow in a mission that never boards a boat',
    );
    const o = boatMission();
    o.map.paths[0]!.loop = true;
    expect(warnings(o)).toContain(
      'triggers[1].do[0].route: path "p-road" loops; a boat rows it once',
    );
    // A gear change in another list (a choice option) is fine: flow is not analysed.
    const p = boatMission();
    p.choices[0]!.options[0]!.do.push({ do: 'boat', gear: 'slow' });
    expect(errors(p)).toEqual([]);
    expect(warnings(p)).toEqual(warnings(sampleMission()));
  });

  it('keeps the registry id list and the engine profile table in step', () => {
    expect(Object.keys(BOAT_PROFILES).sort()).toEqual([...BOAT_PROFILE_IDS].sort());
    for (const [id, p] of Object.entries(BOAT_PROFILES)) expect(p.id).toBe(id);
    expect(BOAT_PROFILE_LIST).toEqual(BOAT_PROFILE_IDS);
  });
});

describe('M10 uses the boat (MD-SLICE-10b)', () => {
  it('boards after cp-boat, leaves before cp-landing, sets gears and gates the second hail', () => {
    const r = validateMission(M10, SLICE_REGISTRIES);
    expect(r.errors).toEqual([]);
    expect(r.warnings.filter((w) => /boat/i.test(`${w.path} ${w.message}`))).toEqual([]);
    expect(missionUsesBoat(M10)).toBe(true);

    const op1 = M10.objectives.find((o) => o.id === 'O-P1')!.onComplete!;
    const cp = op1.findIndex((a) => a.do === 'checkpoint' && a.checkpoint === 'cp-boat');
    expect(op1[cp + 1]).toEqual({ do: 'boat', route: 'p-boat-route' });
    const op2 = M10.objectives.find((o) => o.id === 'O-P2')!.onComplete!;
    expect(op2[0]).toEqual({ do: 'boat', leave: true });

    const n1 = M10.choices.find((c) => c.id === 'n1-somerset')!;
    expect(n1.options.find((o) => o.id === 'row-hard')!.do).toContainEqual({
      do: 'boat',
      gear: 'hard',
    });
    expect(n1.options.find((o) => o.id === 'east-slow')!.do).toContainEqual({
      do: 'boat',
      gear: 'slow',
    });

    const when = M10.triggers.find((t) => t.id === 'tr-hail-2')!.when as Extract<
      Condition,
      { kind: 'all' }
    >;
    expect(when.of).toContainEqual({ kind: 'not', of: { kind: 'boatLow' } });
  });
});

describe('runtime: boat action and boatLow', () => {
  function fakeWorld(orders: BoatOrder[]): MissionWorld {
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
      boat: (o) => orders.push(o),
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

  it('sends orders to the world, reads boatLow from boatState, and checkpoints it', () => {
    const orders: BoatOrder[] = [];
    const rt = new MissionRuntime(boatMission(), { world: fakeWorld(orders), ui });
    rt.start({ skipIntro: true });
    rt.push({ type: 'interact', target: 'm-road' });
    rt.tick(1 / 60);
    expect(orders).toEqual([{ route: 'p-road', gear: 'steady' }]);
    expect(rt.state().facts.boat).toEqual({ aboard: false, low: false, gear: 'rest' });

    rt.push({ type: 'boatState', aboard: true, low: false, gear: 'steady' });
    rt.tick(1 / 60);
    expect(rt.state().flags.lows).toBeUndefined();
    rt.push({ type: 'boatState', aboard: true, low: true, gear: 'steady' });
    rt.tick(1 / 60);
    expect(rt.state().flags.lows).toBe(1);
    const cp = rt.lastCheckpoint as CheckpointData;
    expect(cp.checkpointId).toBe('cp-low');
    expect(cp.runtime.facts.boat).toEqual({ aboard: true, low: true, gear: 'steady' });
    // Low while ashore is not low.
    rt.push({ type: 'boatState', aboard: false, low: true, gear: 'rest' });
    rt.tick(1 / 60);
    expect(rt.state().facts.boat?.low).toBe(false);

    rt.restore(cp);
    rt.tick(1 / 60);
    expect(rt.state().facts.boat).toEqual({ aboard: true, low: true, gear: 'steady' });
    // A checkpoint saved before E-14b has no boat facts: ashore.
    const old = structuredClone(cp);
    delete (old.runtime.facts as Partial<MissionRuntimeState['facts']>).boat;
    rt.restore(old);
    rt.tick(1 / 60);
    expect(rt.state().facts.boat).toEqual({ aboard: false, low: false, gear: 'rest' });
  });

  it('logs and skips a boat action in a world without boats', () => {
    const world = fakeWorld([]);
    delete world.boat;
    const rt = new MissionRuntime(boatMission(), { world, ui });
    rt.start({ skipIntro: true });
    rt.push({ type: 'interact', target: 'm-road' });
    rt.tick(1 / 60);
    expect(rt.recentLog().some((e) => e.text.includes('has no boats'))).toBe(true);
  });
});

describe('mission host drives the boat (engine, seated player)', () => {
  let rapier: Rapier;
  beforeAll(async () => {
    rapier = await loadRapier();
  });

  function setup(withSceneBoat = true) {
    const e = new Engine({ flags: parseFlags('?test=1', () => 'fixed'), scheduler: null });
    const p = new PhysicsWorld(rapier);
    p.addBox({ x: 0, y: -0.5, z: 0, hx: 600, hy: 0.5, hz: 600, groups: CollisionGroups.terrain });
    p.attach(e);
    const player = new Player(e, p, { spawn: { x: 0, y: 0.05, z: 0 }, groundAt: () => 0 });
    player.attach();
    let boat: BoatSystem | null = null;
    if (withSceneBoat) {
      // What the player test scene does: one seated boat, given to missions on request.
      e.addCommand('boat.mission', () => {
        if (!boat) {
          boat = new BoatSystem(e, { player });
          boat.attach();
        }
        return Promise.resolve(missionBoatFor(e, boat, () => 0));
      });
    }
    const commands = registerMissionCommands(e);
    const hook = createTestHook(e);
    return { e, player, hook, commands, boatOf: () => boat };
  }
  const view = (e: Engine): BoatStateView => e.state().sections.boat as BoatStateView;
  const facts = (e: Engine) => (e.command('mission.state') as MissionRuntimeState).facts;
  const flags = (e: Engine) => (e.command('mission.state') as MissionRuntimeState).flags;

  it('loads nothing for a mission without boats', () => {
    const { hook, commands } = setup();
    hook.command('mission.load', sampleMission(), { skipIntro: true, autoHesitate: false });
    expect(commands.current()!.boatReady).toBeNull();
    expect(hook.command('mission.summary')).not.toBeNull();
  });

  it('boards on the path, holds low, changes gear, checkpoints mid-row and goes ashore', async () => {
    const { e, player, hook, commands } = setup();
    hook.command('mission.load', boatMission(), { skipIntro: true, autoHesitate: false });
    const host = commands.current()!;
    await host.boatReady;
    expect(host.boatLoaded).toBe(true);

    // Board: the player sits in the boat at the route start, rowing steady.
    hook.mission.inject({ type: 'interact', target: 'm-road' });
    hook.step(2);
    expect(player.seat?.kind).toBe('boat');
    let v = view(e);
    expect(v.aboard).toBe(true);
    expect(v.gear).toBe('steady');
    expect(v.length).toBeCloseTo(150, 3);
    hook.step(1);
    expect(facts(e).boat).toEqual({ aboard: true, low: false, gear: 'steady' });
    // The path's corridor (12 m) is the offset limit.
    expect(
      (hook.command('boat.capture') as { overrides: { maxOffset: number } }).overrides,
    ).toEqual({
      maxOffset: 12,
    });

    // Row for 4 s, then hold low (C held): boatLow turns true, the trigger counts it once
    // and the checkpoint is taken mid-row with the boat low.
    hook.step(240);
    hook.input([{ steps: 90, hold: ['crouch'] }]);
    hook.step(30);
    expect(view(e).holdLow).toBe(true);
    expect(facts(e).boat?.low).toBe(true);
    expect(flags(e).lows).toBe(1);
    const cp = hook.command('mission.lastCheckpoint') as CheckpointData;
    expect(cp.checkpointId).toBe('cp-low');
    expect(cp.runtime.facts.boat).toEqual({ aboard: true, low: true, gear: 'steady' });
    const saved = cp.world.systems[BOAT_SYSTEM_KEY] as {
      seated: boolean;
      state: { holdLow: boolean; s: number };
    };
    expect(saved.seated).toBe(true);
    expect(saved.state.holdLow).toBe(true);
    expect(saved.state.s).toBeGreaterThan(3);
    hook.step(60);
    // Let go of C: boatLow is false again.
    hook.step(30);
    expect(view(e).holdLow).toBe(false);
    expect(facts(e).boat?.low).toBe(false);

    // Gear by script.
    hook.mission.inject({ type: 'interact', target: 'friend' });
    hook.step(3);
    expect(view(e).gear).toBe('hard');
    expect(facts(e).boat?.gear).toBe('hard');
    hook.step(300);
    const s1 = view(e).s;
    expect(s1).toBeGreaterThan(saved.state.s + 10);

    // Restore the mid-row checkpoint with C held: low again at once, in the same place.
    hook.input([{ steps: 30, hold: ['crouch'] }]);
    hook.mission.restore(cp);
    expect(facts(e).boat).toEqual({ aboard: true, low: true, gear: 'steady' });
    v = view(e);
    expect(v.holdLow).toBe(true);
    expect(v.s).toBeCloseTo(saved.state.s, 3);
    expect(player.seat?.kind).toBe('boat');
    hook.step(10);
    expect(view(e).holdLow).toBe(true);
    expect(facts(e).boat?.low).toBe(true);
    expect(flags(e).lows).toBe(1); // the repeat trigger stays latched across the restore
    hook.step(30); // C released: hold-low is a held key
    expect(facts(e).boat?.low).toBe(false);

    // Ashore at the route's end (1.5 m past it), wherever the boat is.
    hook.mission.inject({ type: 'interact', target: 'z-town' });
    hook.step(3);
    expect(player.seat).toBeNull();
    expect(view(e).aboard).toBe(false);
    expect(facts(e).boat).toEqual({ aboard: false, low: false, gear: 'rest' });
    const pp = e.state().sections.player as { pos: number[] };
    expect(pp.pos[0]).toBeCloseTo(100, 1);
    expect(pp.pos[2]).toBeCloseTo(-401.5, 1);
    expect(e.controls.fireLocked).toBe(false);

    // A checkpoint ashore restores ashore.
    hook.mission.restore({
      ...cp,
      world: { ...cp.world, systems: { ...cp.world.systems, [BOAT_SYSTEM_KEY]: null } },
    });
    hook.step(2);
    expect(view(e).aboard).toBe(false);
    expect(facts(e).boat?.aboard).toBe(false);
  });

  it('queues orders that arrive before the boat chunk has loaded', async () => {
    const { e, hook, commands } = setup();
    hook.command('mission.load', boatMission(), { skipIntro: true, autoHesitate: false });
    hook.mission.inject({ type: 'interact', target: 'm-road' });
    hook.step(2);
    expect(commands.current()!.boatLoaded).toBe(false);
    await commands.current()!.boatReady;
    expect(view(e).aboard).toBe(true);
    hook.step(2);
    expect(facts(e).boat?.aboard).toBe(true);
  });

  it('makes a headless boat when the scene has none, and puts it away on unload', async () => {
    const { e, hook, commands } = setup(false);
    hook.command('mission.load', boatMission(), { skipIntro: true, autoHesitate: false });
    await commands.current()!.boatReady;
    hook.mission.inject({ type: 'interact', target: 'm-road' });
    hook.step(2);
    expect(view(e).aboard).toBe(true);
    expect(view(e).seated).toBe(false);
    hook.command('mission.unload');
    expect(view(e).aboard).toBe(false);
    // A second load reuses the same boat (no second system on the engine).
    hook.command('mission.load', boatMission(), { skipIntro: true, autoHesitate: false });
    await commands.current()!.boatReady;
    hook.mission.inject({ type: 'interact', target: 'm-road' });
    hook.step(2);
    expect(view(e).aboard).toBe(true);
  });

  it('puts the water just above the highest bed, or at the written height', () => {
    const path = {
      id: 'p',
      points: [
        { x: 0, y: 0, z: 0 },
        { x: 0, y: 0, z: -20 },
      ],
    };
    expect(routeWaterY(path, (_x, z) => (z < -10 ? 2 : 1))).toBeCloseTo(2.4, 6);
    expect(
      routeWaterY({ ...path, absoluteY: true, points: path.points.map((p) => ({ ...p, y: 3 })) }),
    ).toBe(3);
    expect(routeWaterY(path)).toBe(0);
  });
});
