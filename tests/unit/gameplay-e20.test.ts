/**
 * E-20: boats with crews. The seats and the load model (pure), the `durham-m15` profile, the
 * `boat` action's crew, passengers, load, limit and lantern (validator, runtime facts, the host
 * driving a headless boat and its riders), a weaponless role, and a same-stage `switchRole` that
 * freezes and thaws the world: `boat leave`, then `switchRole`, then `boat route`.
 */
import { Group, Vector3 } from 'three/webgpu';
import { beforeAll, describe, expect, it } from 'vitest';
import { Engine } from '../../src/core/engine';
import { parseFlags } from '../../src/core/flags';
import { createTestHook } from '../../src/core/test-hook';
import {
  CREW_SWAY,
  crewSeats,
  freeboardAt,
  passengerSeats,
  seatWorld,
  sinkAt,
  stepSwamp,
  SWAMP_RECOVER_SECONDS,
  type SeatWorld,
  type SwampState,
} from '../../src/gameplay/boat/aboard';
import { oarPivots } from '../../src/gameplay/boat/boat-kit';
import { BOAT_PROFILES, LANTERN_SIGHT, SIGHT_RADIUS } from '../../src/gameplay/boat/boat-profiles';
import { BoatVisual } from '../../src/gameplay/boat/boat-view';
import { parseKit } from '../../src/render/env/kits';
import type { BoatSave, BoatStateView } from '../../src/gameplay/boat/boat-system';
import { registerMissionCommands } from '../../src/gameplay/mission/commands';
import { BOAT_SYSTEM_KEY, NPC_SYSTEM_KEY } from '../../src/gameplay/mission/mission-host';
import type { NpcAgentView, NpcStateView } from '../../src/gameplay/npc/npc-system';
import { NpcWorld, type NpcSave, type RidePlatform } from '../../src/gameplay/npc/npc-world';
import type { PlayerCues } from '../../src/gameplay/npc/perception';
import { Player } from '../../src/gameplay/player/player';
import { PlayerMusket, type MusketStateView } from '../../src/gameplay/weapons/player-musket';
import { roleIsArmed } from '../../src/gameplay/weapons/musket-tuning';
import { BOAT_PROFILE_IDS } from '../../src/missions/registries';
import { MissionRuntime } from '../../src/missions/runtime';
import type {
  CheckpointData,
  MissionRuntimeState,
  MissionWorld,
  MissionUi,
} from '../../src/missions/runtime-api';
import {
  MAIN_ROLE,
  type Action,
  type BoatOrder,
  type Condition,
  type MissionDef,
} from '../../src/missions/schema';
import { validateMission } from '../../src/missions/validate';
import { CollisionGroups } from '../../src/physics/groups';
import { loadRapier, type Rapier } from '../../src/physics/rapier';
import { PhysicsWorld } from '../../src/physics/world';
import { sampleMission } from './fixtures/sample-mission';

const DT = 1 / 60;
const troop = BOAT_PROFILES['troop-boat-m14']!;
const durham = BOAT_PROFILES['durham-m15']!;
const skiff = BOAT_PROFILES['skiff-m10']!;

// --- seats, load and swamping (pure) ---------------------------------------------------------

describe('seats and the load model', () => {
  it('crew sit at the oar thwarts facing the stern, leaving the player his own oar', () => {
    expect(crewSeats(troop)).toHaveLength(8); // four pairs
    expect(crewSeats(troop).every((s) => s.rowing && s.heading === Math.PI)).toBe(true);
    // The Durham has three pairs and the player takes the starboard oar of the middle one.
    const crew = crewSeats(durham);
    expect(crew).toHaveLength(5);
    expect(crew.some((s) => s.z === durham.seat.z && s.x > 0)).toBe(false);
    expect(crew.some((s) => s.z === durham.seat.z && s.x < 0)).toBe(true);
  });

  it('passengers have a seat apiece, none on a rower or the player, amidships first', () => {
    for (const p of [troop, durham]) {
      const seats = passengerSeats(p);
      expect(seats.length).toBeGreaterThanOrEqual(p.capacity);
      const crew = crewSeats(p);
      for (const s of seats) {
        expect(Math.abs(s.z)).toBeLessThanOrEqual(p.length / 2);
        expect(Math.abs(s.x)).toBeLessThan(p.beam / 2);
        expect(crew.some((c) => Math.abs(c.x - s.x) < 0.5 && Math.abs(c.z - s.z) < 0.5)).toBe(
          false,
        );
        expect(Math.abs(s.x - p.seat.x) < 0.35 && Math.abs(s.z - p.seat.z) < 0.55).toBe(false);
      }
      for (let i = 1; i < seats.length; i++)
        expect(Math.abs(seats[i]!.z)).toBeGreaterThanOrEqual(Math.abs(seats[i - 1]!.z) - 1e-9);
      const keys = new Set(seats.map((s) => `${s.x.toFixed(3)}/${s.z.toFixed(3)}`));
      expect(keys.size).toBe(seats.length);
    }
  });

  it('a seat follows the boat: turned by yaw, lifted by pitch and roll', () => {
    const out: SeatWorld = { x: 0, y: 0, z: 0, heading: 0, rowing: false };
    const seat = { x: 1, y: 0, z: 2, heading: Math.PI, rowing: true };
    // Facing north (yaw 0): forward is -z, starboard +x.
    seatWorld({ x: 10, y: 1, z: 20, yaw: 0, pitch: 0, roll: 0 }, seat, out);
    expect(out.x).toBeCloseTo(11, 9);
    expect(out.z).toBeCloseTo(18, 9);
    expect(out.heading).toBeCloseTo(Math.PI, 9);
    // Facing east (yaw 90 deg): forward is +x, starboard +z.
    seatWorld({ x: 0, y: 0, z: 0, yaw: Math.PI / 2, pitch: 0, roll: 0 }, seat, out);
    expect(out.x).toBeCloseTo(2, 9);
    expect(out.z).toBeCloseTo(1, 9);
    // Bow up lifts a seat toward the bow.
    seatWorld({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0.1, roll: 0 }, seat, out);
    expect(out.y).toBeCloseTo(2 * Math.sin(0.1), 9);
  });

  it('gunwale height falls with the load: empty, capacity, the most, and past it', () => {
    expect(freeboardAt(troop, 0)).toBe(0.42);
    expect(freeboardAt(troop, 30)).toBeCloseTo(0.2, 9);
    expect(freeboardAt(troop, 40)).toBeCloseTo(0.076, 9); // Johnston: three inches
    expect(freeboardAt(troop, 35)).toBeCloseTo(0.138, 9);
    expect(freeboardAt(troop, 60)).toBe(0.01);
    expect(sinkAt(troop, 0)).toBe(0);
    expect(sinkAt(troop, 40)).toBeCloseTo(0.344, 9);
    for (let n = 1; n <= 45; n++)
      expect(freeboardAt(troop, n)).toBeLessThan(freeboardAt(troop, n - 1));
  });

  function swim(load: number, weather: 'clear' | 'rain' | 'storm', seconds: number): SwampState {
    const s: SwampState = { meter: 0, swamped: false };
    for (let i = 0; i < Math.round(seconds / DT); i++) stepSwamp(s, troop, load, weather, DT);
    return s;
  }

  it('forty men swamp a boat in the gale, thirty do not, and clear water spares both', () => {
    expect(swim(30, 'rain', 600).swamped).toBe(false);
    expect(swim(35, 'rain', 600).swamped).toBe(false);
    expect(swim(40, 'clear', 600).swamped).toBe(false);
    const s = swim(40, 'rain', 40);
    expect(s.swamped).toBe(false);
    expect(s.meter).toBeGreaterThan(0.5);
    expect(swim(40, 'rain', 80).swamped).toBe(true);
    expect(swim(30, 'storm', 120).swamped).toBe(true);
  });

  it('reports the swamping step once, stays swamped, and bails slowly when the gunwale clears', () => {
    const s: SwampState = { meter: 0, swamped: false };
    let edges = 0;
    for (let i = 0; i < 6000; i++) if (stepSwamp(s, troop, 40, 'rain', DT)) edges++;
    expect(edges).toBe(1);
    expect(s.swamped).toBe(true);
    const wet: SwampState = { meter: 0.5, swamped: false };
    for (let i = 0; i < Math.round((SWAMP_RECOVER_SECONDS / 2) * 60); i++)
      stepSwamp(wet, troop, 10, 'rain', DT);
    expect(wet.meter).toBeCloseTo(0, 6);
  });
});

describe('boat profiles (E-20)', () => {
  it('durham-m15 is in the registry and the table, slower and longer than the M14 boat', () => {
    expect(BOAT_PROFILE_IDS).toContain('durham-m15');
    expect(durham.id).toBe('durham-m15');
    expect(durham.length).toBe(18);
    expect(durham.beam).toBeCloseTo(2.4, 9);
    expect(durham.steady).toBeLessThan(troop.steady);
    expect(durham.slow).toBeLessThan(troop.slow);
    expect(durham.hard).toBeLessThan(troop.hard);
    expect(durham.capacity).toBe(35);
    // The skiff keeps its old numbers and, empty, sits at the old height.
    expect(skiff.steady).toBe(2);
    expect(freeboardAt(skiff, 0)).toBe(skiff.freeboard.empty);
  });

  it('a lit lantern shows a boat farther than its hull in every weather', () => {
    for (const w of Object.keys(SIGHT_RADIUS) as Array<keyof typeof SIGHT_RADIUS>)
      expect(LANTERN_SIGHT[w]).toBeGreaterThan(SIGHT_RADIUS[w]);
  });
});

// --- the mission schema ----------------------------------------------------------------------

/** The sample mission with a boat, a crew, passengers, a camp and a segment. */
function e20Mission(): MissionDef {
  const m = sampleMission();
  delete m.role.mount;
  m.map.paths[0]!.corridor = 12;
  m.map.zones.push({ id: 'z-camp', shape: 'circle', center: { x: 50, y: 0, z: 50 }, radius: 40 });
  m.map.paths.push({
    id: 'p-loop',
    points: [
      { x: 40, y: 0, z: 40 },
      { x: 60, y: 0, z: 40 },
      { x: 60, y: 0, z: 60 },
      { x: 40, y: 0, z: 60 },
    ],
    loop: true,
  });
  for (const id of [
    'm-board',
    'm-lantern',
    'm-out',
    'm-load',
    'm-limit',
    'm-leave',
    'm-hand',
    'm-return',
  ])
    m.map.markers.push({ id, label: id, at: 'z-road' });
  const sailor = (id: string, z: number) => ({
    id,
    name: id,
    character: 'sailor',
    side: 'patriot' as const,
    spawn: { position: { x: 100, y: 0, z }, headingDeg: 0 },
    behavior: 'idle',
  });
  m.actors.push(sailor('mate-1', -252), sailor('mate-2', -254));
  m.groups.push(
    {
      id: 'g-pass',
      side: 'patriot',
      unit: 'Passengers',
      character: 'militia-man',
      count: 6,
      formation: 'crowd',
      spawn: { position: { x: 100, y: 0, z: -256 } },
      behavior: 'idle',
      initial: false,
    },
    {
      id: 'g-camp',
      side: 'patriot',
      unit: 'Camp guard',
      character: 'militia-man',
      count: 3,
      formation: 'patrol',
      spawn: { position: { x: 40, y: 0, z: 40 } },
      behavior: 'patrol:p-loop',
    },
    {
      id: 'g-seg',
      side: 'patriot',
      unit: 'The segment cast',
      character: 'militia-man',
      count: 2,
      formation: 'crowd',
      spawn: { position: { x: -100, y: 0, z: -100 } },
      behavior: 'patrol:p-loop',
      initial: false,
    },
  );
  m.checkpoints.push({ id: 'cp-seg', label: 'In the segment' });
  m.segments = [
    {
      id: 'seg-x',
      role: {
        title: 'A boatman',
        sex: 'male',
        side: 'patriot',
        outfit: 'civilian-1775',
        loadout: ['hand-lantern'],
        rounds: 0,
      },
      card: {
        date: { start: '1776-08-29', label: 'August 29, 1776' },
        place: { name: 'Brooklyn', region: 'New York' },
      },
      spawn: { position: { x: 0, y: 0, z: 0 } },
    },
  ];
  const on = (id: string, marker: string, ...doing: Action[]) =>
    m.triggers.push({ id, when: { kind: 'interact', target: marker }, do: doing });
  const boat = (o: BoatOrder): Action => ({ do: 'boat', ...o });
  on(
    'tr-board',
    'm-board',
    { do: 'spawnGroup', group: 'g-pass' },
    boat({
      route: 'p-road',
      profile: 'troop-boat-m14',
      crew: ['mate-1', 'mate-2'],
      passengers: ['g-pass'],
      gear: 'steady',
    }),
  );
  on('tr-lantern', 'm-lantern', boat({ lantern: true }));
  on('tr-out', 'm-out', boat({ lantern: false }));
  on('tr-load', 'm-load', boat({ load: 40 }));
  on('tr-limit', 'm-limit', boat({ limit: 'slow' }));
  on('tr-leave', 'm-leave', boat({ leave: true }));
  on(
    'tr-hand',
    'm-hand',
    boat({ leave: true }),
    { do: 'spawnGroup', group: 'g-seg' },
    { do: 'switchRole', segment: 'seg-x', freeze: true },
    { do: 'setFlag', flag: 'in-seg', value: true },
    boat({ route: 'p-road', profile: 'durham-m15', gear: 'steady' }),
    { do: 'checkpoint', checkpoint: 'cp-seg' },
  );
  on('tr-return', 'm-return', { do: 'switchRole', segment: MAIN_ROLE });
  const when = (id: string, c: Condition, flag: string) =>
    m.triggers.push({ id, when: c, do: [{ do: 'setFlag', flag, value: true }] });
  when('tr-swamped', { kind: 'boatSwamped' }, 'swamped');
  when('tr-six', { kind: 'boatLoadAtLeast', load: 6 }, 'six');
  when('tr-lit', { kind: 'lanternLit' }, 'lit');
  return m;
}

const errors = (m: MissionDef) =>
  validateMission(m, {}).errors.map((e) => `${e.path}: ${e.message}`);

describe('schema: crew, passengers, load, limit, lantern, freeze', () => {
  it('accepts the E-20 mission', () => {
    expect(errors(e20Mission())).toEqual([]);
  });

  it('rejects bad crews, passengers, loads, limits and lanterns', () => {
    const m = sampleMission();
    m.triggers[0]!.do.push(
      { do: 'boat', route: 'p-road' },
      { do: 'boat', route: 'p-road', crew: ['nobody'] },
      { do: 'boat', route: 'p-road', passengers: ['g-nobody'] },
      { do: 'boat', crew: ['friend'] },
      { do: 'boat', load: -1 },
      { do: 'boat', limit: 'back' },
      { do: 'boat', leave: true, load: 3 },
      { do: 'boat', lantern: 'yes' as never },
      { do: 'switchRole', segment: MAIN_ROLE, freeze: 1 as never },
    );
    m.triggers[0]!.when = { kind: 'boatLoadAtLeast', load: 0 };
    expect(errors(m)).toEqual([
      'triggers[0].do[2].crew[0]: unknown actor "nobody"',
      'triggers[0].do[3].passengers[0]: unknown actor or group "g-nobody"',
      'triggers[0].do[4]: boat: crew and passengers apply only when boarding (with route)',
      'triggers[0].do[5].load: boat load must be a number of men, 0 or more',
      'triggers[0].do[6].limit: unknown limit gear "back"',
      'triggers[0].do[7]: boat: leave cannot go with load or limit',
      'triggers[0].do[8].lantern: boat lantern must be true or false',
      'triggers[0].do[9].freeze: switchRole freeze must be true or false',
      'triggers[0].when: load must be a whole number, 1 or more',
    ]);
  });

  it('a lantern alone needs no boarding, a load alone does', () => {
    const m = sampleMission();
    m.triggers[0]!.do.push({ do: 'boat', lantern: true });
    expect(errors(m)).toEqual([]);
    m.triggers[0]!.do.push({ do: 'boat', load: 12 });
    expect(errors(m)).toEqual([
      'triggers[0].do[2]: boat load or limit with no boarding (boat with route) in the mission',
    ]);
  });
});

describe('runtime: the boat facts E-20 adds', () => {
  const done = { then: (f?: () => void) => (f?.(), done) } as unknown as PromiseLike<void>;
  const world = (orders: BoatOrder[]): MissionWorld => ({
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
  });
  const ui: MissionUi = {
    setObjective() {},
    presentChoice: () => new Promise(() => {}),
    closeChoice() {},
    notifyCheckpoint() {},
    showCard: () => Promise.resolve(),
    showOutcome() {},
  };

  it('passes every boat field to the world and reads the swamp, load and lantern conditions', () => {
    const orders: BoatOrder[] = [];
    const rt = new MissionRuntime(e20Mission(), { world: world(orders), ui });
    rt.start({ skipIntro: true });
    rt.push({ type: 'interact', target: 'm-board' });
    rt.tick(DT);
    expect(orders[0]).toEqual({
      route: 'p-road',
      profile: 'troop-boat-m14',
      gear: 'steady',
      crew: ['mate-1', 'mate-2'],
      passengers: ['g-pass'],
    });
    rt.push({ type: 'interact', target: 'm-load' });
    rt.push({ type: 'interact', target: 'm-limit' });
    rt.push({ type: 'interact', target: 'm-lantern' });
    rt.tick(DT);
    expect(orders.slice(1)).toEqual([{ lantern: true }, { load: 40 }, { limit: 'slow' }]);

    // Facts hold the E-20 fields only when they are not 0 or false (older equality holds).
    rt.push({ type: 'boatState', aboard: true, low: false, gear: 'steady' });
    rt.tick(DT);
    expect(rt.state().facts.boat).toEqual({ aboard: true, low: false, gear: 'steady' });
    expect(rt.state().flags.six).toBeUndefined();
    rt.push({
      type: 'boatState',
      aboard: true,
      low: false,
      gear: 'steady',
      load: 6,
      lantern: true,
    });
    rt.tick(DT);
    expect(rt.state().flags.six).toBe(true);
    expect(rt.state().flags.lit).toBe(true);
    expect(rt.state().flags.swamped).toBeUndefined();
    rt.push({
      type: 'boatState',
      aboard: true,
      low: false,
      gear: 'rest',
      load: 40,
      swamped: true,
      lantern: true,
    });
    rt.tick(DT);
    expect(rt.state().flags.swamped).toBe(true);
    expect(rt.state().facts.boat).toEqual({
      aboard: true,
      low: false,
      gear: 'rest',
      load: 40,
      swamped: true,
      lantern: true,
    });
  });

  it('carries the freeze flag on the role change only when the action sets it', async () => {
    const changes: Array<{ segment: string; freeze?: boolean }> = [];
    const w = world([]);
    w.switchRole = (c) => {
      changes.push({ segment: c.segment, ...(c.freeze ? { freeze: true } : {}) });
      return done;
    };
    const rt = new MissionRuntime(e20Mission(), { world: w, ui });
    rt.start({ skipIntro: true });
    rt.push({ type: 'interact', target: 'm-hand' });
    for (let i = 0; i < 30; i++) {
      rt.tick(DT);
      await Promise.resolve();
    }
    rt.push({ type: 'interact', target: 'm-return' });
    for (let i = 0; i < 30; i++) {
      rt.tick(DT);
      await Promise.resolve();
    }
    expect(changes).toEqual([{ segment: 'seg-x', freeze: true }, { segment: MAIN_ROLE }]);
  });
});

// --- riders and the freeze in the NPC world --------------------------------------------------

const cues = (over: Partial<PlayerCues> = {}): PlayerCues => ({
  x: 0,
  y: 0,
  z: 0,
  speed: 0,
  crouched: false,
  seat: null,
  active: true,
  heading: 0,
  ...over,
});
const run = (w: NpcWorld, seconds: number, p: PlayerCues = cues()): void => {
  for (let i = 0; i < Math.round(seconds / DT); i++) w.step(DT, p);
};

/** A platform that drifts east at 1 m/s and seats rider i at x = clock + i. */
function drifter(): { platform: RidePlatform; t: { v: number } } {
  const t = { v: 0 };
  return {
    t,
    platform: {
      seat(kind, index, out) {
        if (index > 9) return false;
        out.x = 200 + t.v + index;
        out.y = 0.3;
        out.z = kind === 'crew' ? 300 : 305;
        out.heading = kind === 'crew' ? Math.PI : 0;
        out.rowing = kind === 'crew';
        return true;
      },
    },
  };
}

describe('NPC riders', () => {
  it('seat crew and passengers in order, crouched, and carry them with the platform', () => {
    const m = e20Mission();
    const w = new NpcWorld(m);
    w.spawnGroup('g-pass');
    const { platform, t } = drifter();
    w.board({ crew: ['mate-1', 'mate-2'], passengers: ['g-pass'] }, platform);
    run(w, 0.1);
    expect(w.ridersAboard()).toEqual({ crew: 2, passengers: 6 });
    const m1 = w.agent('mate-1')!;
    const m2 = w.agent('mate-2')!;
    const p3 = w.agent('g-pass#3')!;
    expect([m1.st.x, m2.st.x, p3.st.x]).toEqual([200, 201, 203]);
    expect(m1.st.z).toBe(300);
    expect(p3.st.z).toBe(305);
    expect(m1.st.heading).toBeCloseTo(Math.PI, 9);
    expect(m1.st.crouch).toBe(true);
    expect(w.handsFull(p3)).toBe(true);
    // A man who has just sat down does not slide in from where he stood.
    expect(m1.px).toBe(200);
    t.v = 5;
    run(w, 0.05);
    expect(p3.st.x).toBe(208);
    // He neither walks nor challenges while aboard.
    expect(p3.mode).toBe('idle');
    expect(p3.st.alert).toBe('calm');
  });

  it('members spawned after the boarding join; the fallen drop out of the seat list', () => {
    const w = new NpcWorld(e20Mission());
    const { platform } = drifter();
    w.board({ crew: [], passengers: ['g-pass'] }, platform);
    run(w, 0.05);
    expect(w.ridersAboard().passengers).toBe(0);
    w.spawnGroup('g-pass');
    run(w, 0.05);
    expect(w.ridersAboard().passengers).toBe(6);
    w.casualty('g-pass', 'dead', 1);
    run(w, 0.05);
    expect(w.ridersAboard().passengers).toBe(5);
  });

  it('alight spreads them ashore standing, with their orders back', () => {
    const w = new NpcWorld(e20Mission());
    w.spawnGroup('g-pass');
    const { platform } = drifter();
    w.board({ crew: ['mate-1'], passengers: ['g-pass'] }, platform);
    run(w, 0.1);
    w.setBehavior('g-pass', 'goto:m-road');
    w.alight({ x: 100, z: -400, heading: 0 });
    expect(w.ridersAboard()).toEqual({ crew: 0, passengers: 0 });
    const a = w.agent('g-pass#0')!;
    expect(a.st.crouch).toBe(false);
    expect(Math.hypot(a.st.x - 100, a.st.z + 400)).toBeLessThan(8);
    expect(a.mode).toBe('goto');
    expect(w.agent('mate-1')!.mode).toBe('idle');
    // Off the platform, the next step moves him by his order and not by the seat.
    const x0 = a.st.x;
    run(w, 1);
    expect(a.st.x).not.toBe(x0 + 4);
    expect(w.isRiding('g-pass#0')).toBe(false);
  });
});

describe('the segment freeze', () => {
  const camp = (w: NpcWorld) => w.agent('g-camp#0')!;

  it('sets the standing world aside, keeps the cast spawned in the same step, thaws exactly', () => {
    const w = new NpcWorld(e20Mission());
    run(w, 3);
    const a = camp(w);
    const before = { x: a.st.x, z: a.st.z, s: a.st.s };
    expect(Math.hypot(before.x - 40, before.z - 40)).toBeGreaterThan(1);
    w.spawnGroup('g-seg');
    const frozen = w.freeze();
    // The camp guard (3), both mates and the friend are set aside; the segment cast is not.
    expect(frozen).toBe(3 + 2 + 1);
    expect(w.frozenCount).toBe(6);
    expect(w.agents.map((x) => x.group ?? x.actor).sort()).toEqual(['g-seg', 'g-seg']);
    expect(w.agent('g-camp#0')).toBeUndefined();
    const seg = w.agent('g-seg#0')!;
    const s0 = { x: seg.st.x, z: seg.st.z };
    run(w, 5);
    expect(Math.hypot(seg.st.x - s0.x, seg.st.z - s0.z)).toBeGreaterThan(0.5); // alive
    // Thaw: the camp is back where it stood, then walks on.
    expect(w.thaw()).toBe(6);
    expect(w.frozenCount).toBe(0);
    const b = camp(w);
    expect(b.st.x).toBe(before.x);
    expect(b.st.z).toBe(before.z);
    expect(b.px).toBe(before.x);
    run(w, 2);
    expect(Math.hypot(b.st.x - before.x, b.st.z - before.z)).toBeGreaterThan(0.5);
  });

  it('freezes nothing twice, and a thaw with nothing frozen does nothing', () => {
    const w = new NpcWorld(e20Mission());
    run(w, 1);
    expect(w.thaw()).toBe(0);
    expect(w.freeze()).toBe(6);
    expect(w.freeze()).toBe(0);
    expect(w.frozenCount).toBe(6);
  });

  it('a despawn reaches the frozen, and orders given meanwhile apply at the thaw', () => {
    const w = new NpcWorld(e20Mission());
    run(w, 1);
    w.freeze();
    w.despawnGroup('g-camp');
    w.setBehavior('mate-1', 'goto:m-road');
    expect(w.frozenCount).toBe(3);
    w.thaw();
    expect(w.agent('g-camp#0')).toBeUndefined();
    expect(w.agent('mate-1')!.mode).toBe('goto');
    expect(w.agents.map((a) => a.id).sort()).toEqual(['friend', 'mate-1', 'mate-2']);
  });

  it('a checkpoint taken while frozen holds the frozen men and freezes them again on restore', () => {
    const w = new NpcWorld(e20Mission());
    run(w, 2);
    w.freeze();
    const save = w.capture() as NpcSave;
    expect(save.frozen).toHaveLength(6);
    expect(Object.keys(save.agents)).toHaveLength(6);
    expect(w.frozenCount).toBe(6); // taking the save did not thaw anyone
    run(w, 1);
    w.restore(JSON.parse(JSON.stringify(save)) as NpcSave);
    expect(w.frozenCount).toBe(6);
    expect(w.agents).toHaveLength(0);
    w.thaw();
    expect(w.agents).toHaveLength(6);
    expect(w.agent('g-camp#1')!.st.x).toBeCloseTo(save.agents['g-camp#1']!.x, 9);
  });

  it('a stage change clears the freeze', () => {
    const m = e20Mission();
    m.stages = [{ id: 'st-2', map: { ...m.map, markers: [], paths: m.map.paths } } as never];
    const w = new NpcWorld(m);
    run(w, 1);
    w.freeze();
    w.enterStage('st-2');
    expect(w.frozenCount).toBe(0);
  });
});

// --- the mission host: the boat with its riders, headless -------------------------------------

describe('mission host: crewed boat, load, lantern, limit and the handoff', () => {
  function setup() {
    const e = new Engine({ flags: parseFlags('?test=1', () => 'fixed'), scheduler: null });
    const commands = registerMissionCommands(e);
    const hook = createTestHook(e);
    return { e, hook, commands };
  }
  const bv = (e: Engine): BoatStateView => e.state().sections.boat as BoatStateView;
  const nv = (e: Engine): NpcStateView => e.state().sections.npc as NpcStateView;
  const agent = (e: Engine, id: string): NpcAgentView & { x: number; z: number } => {
    const a = e.command('npc', 'agent', id) as NpcAgentView;
    return { ...a, x: a.pos[0], z: a.pos[2] };
  };
  const state = (e: Engine) => e.command('mission.state') as MissionRuntimeState;
  const press = (hook: ReturnType<typeof createTestHook>, target: string, steps = 3): void => {
    hook.mission.inject({ type: 'interact', target });
    hook.step(steps);
  };

  async function boarded() {
    const s = setup();
    s.hook.command('mission.load', e20Mission(), { skipIntro: true, autoHesitate: false });
    const host = s.commands.current()!;
    await host.boatReady;
    await host.npcReady;
    press(s.hook, 'm-board', 4);
    return { ...s, host };
  }

  it('boards crew and passengers: they ride the moving hull and make the load', async () => {
    const { e, hook } = await boarded();
    expect(bv(e)).toMatchObject({ aboard: true, crew: 2, passengers: 1, load: 6, capacity: 30 });
    expect(nv(e).riders).toEqual({ crew: 2, passengers: 6 });
    expect(nv(e).handsFull).toBe(8);
    const boat = e.command('boat.state') as BoatStateView;
    const mate = agent(e, 'mate-1');
    // Seated at his oar, within the hull's length of the boat's middle, crouched.
    expect(Math.hypot(mate.x - boat.pos[0], mate.z - boat.pos[2])).toBeLessThan(troop.length / 2);
    expect(mate.crouch).toBe(true);
    // Rowing steady, boat and rider move together.
    const z0 = bv(e).pos[2];
    const m0 = agent(e, 'mate-1').z;
    hook.step(180);
    const dz = bv(e).pos[2] - z0;
    expect(Math.abs(dz)).toBeGreaterThan(1);
    // The rowers lean with the stroke (E-34), so a mate keeps up with the hull within his sway.
    expect(Math.abs(agent(e, 'mate-1').z - m0 - dz)).toBeLessThanOrEqual(2 * CREW_SWAY + 0.05);
    // The hull sits deeper with six aboard.
    expect(bv(e).freeboard).toBeLessThan(troop.freeboard.empty);
    expect(state(e).facts.boat?.load).toBe(6);
    expect(state(e).flags.six).toBe(true);
  });

  it('forty aboard in the gale swamp the boat: the fact, the flag, the bus event, a stopped boat', async () => {
    const { e, hook } = await boarded();
    const swamped: number[] = [];
    e.bus.on('boat.swamped', (ev) => swamped.push(ev.load));
    hook.command('boat.set', { weather: 'rain' });
    press(hook, 'm-load');
    expect(bv(e).load).toBe(40);
    hook.step(60 * 30);
    expect(bv(e).swamped).toBe(false);
    expect(bv(e).swamp).toBeGreaterThan(0.3);
    hook.step(60 * 40);
    expect(bv(e).swamped).toBe(true);
    expect(swamped).toEqual([40]);
    expect(state(e).flags.swamped).toBe(true);
    expect(state(e).facts.boat?.swamped).toBe(true);
    // Swamped, the boat wallows: no pace whatever the order.
    hook.step(60 * 10);
    expect(bv(e).speed).toBeCloseTo(0, 2);
    // Bailing out and a boarding again clear it.
    hook.command('boat.set', { weather: 'clear' });
    expect(bv(e).effective).toBe('rest');
  });

  it('the lantern: lit and out by script, seen farther, carried in a checkpoint', async () => {
    const { e, hook } = await boarded();
    const lit: boolean[] = [];
    e.bus.on('boat.lantern', (ev) => lit.push(ev.lit));
    expect(bv(e).lantern).toBe(false);
    const dark = bv(e).sight;
    press(hook, 'm-lantern');
    expect(bv(e).lantern).toBe(true);
    expect(state(e).facts.boat?.lantern).toBe(true);
    expect(state(e).flags.lit).toBe(true);
    // A watcher 300 m off sees a lit boat in clear air and not a dark one.
    expect(dark).toBe(SIGHT_RADIUS.clear);
    const save = hook.command('boat.capture') as BoatSave;
    expect(save.lantern).toBe(true);
    press(hook, 'm-out');
    expect(bv(e).lantern).toBe(false);
    expect(state(e).facts.boat?.lantern).toBeUndefined();
    expect(lit).toEqual([true, false]);
    hook.command('boat.restore', save);
    hook.step(2);
    expect(bv(e).lantern).toBe(true);
    // Ashore the lantern stays the player's.
    press(hook, 'm-leave');
    expect(bv(e).aboard).toBe(false);
    expect(bv(e).lantern).toBe(true);
  });

  it('a limit (ice) cuts the pace and the hard key to the given gear; hard lifts it', async () => {
    const { e, hook } = await boarded();
    hook.command('boat.set', { gear: 'hard' });
    hook.step(60 * 12);
    expect(bv(e).speed).toBeGreaterThan(troop.steady);
    press(hook, 'm-limit');
    expect(bv(e).limit).toBe('slow');
    hook.step(60 * 12);
    expect(bv(e).effective).toBe('slow');
    expect(bv(e).speed).toBeCloseTo(troop.slow, 1);
    hook.command('boat.set', { limit: null });
    hook.step(60 * 12);
    expect(bv(e).speed).toBeGreaterThan(troop.steady);
  });

  it('a checkpoint mid-row brings back the boat, its riders and its load', async () => {
    const { e, hook } = await boarded();
    press(hook, 'm-load');
    hook.step(120);
    const save = JSON.parse(JSON.stringify(hook.command('boat.capture'))) as BoatSave;
    const npcSave = JSON.parse(JSON.stringify(hook.command('npc', 'capture') ?? null));
    expect(save.riders).toEqual({ crew: ['mate-1', 'mate-2'], passengers: ['g-pass'] });
    expect(save.load).toBe(40);
    const s0 = bv(e).s;
    hook.step(240);
    hook.command('boat.restore', save);
    hook.step(1);
    expect(bv(e).load).toBe(40);
    expect(bv(e).s).toBeCloseTo(s0, 1);
    expect(nv(e).riders).toEqual({ crew: 2, passengers: 6 });
    // An older save has none of the E-20 fields: a dry boat with no riders and the load from the seats.
    const old = JSON.parse(JSON.stringify(save)) as Partial<BoatSave>;
    for (const k of ['load', 'swamp', 'lantern', 'limit', 'riders', 'sink'] as const) delete old[k];
    hook.command('boat.restore', old);
    hook.step(2);
    expect(bv(e).swamped).toBe(false);
    expect(bv(e).crew).toBe(0);
    expect(nv(e).riders).toEqual({ crew: 0, passengers: 0 });
    expect(npcSave === null || typeof npcSave === 'object').toBe(true);
  });

  it('leave puts the riders ashore at the route end, standing, and the boat is gone', async () => {
    const { e, hook } = await boarded();
    hook.command('boat.set', { s: 148 });
    hook.step(2);
    press(hook, 'm-leave');
    expect(bv(e).aboard).toBe(false);
    expect(nv(e).riders).toEqual({ crew: 0, passengers: 0 });
    const a = agent(e, 'g-pass#0');
    expect(a.crouch).toBe(false);
    // The route ends at (100, -400); they stand within a few metres of it.
    expect(Math.hypot(a.x - 100, a.z + 400)).toBeLessThan(8);
    const mate = agent(e, 'mate-2');
    expect(Math.hypot(mate.x - 100, mate.z + 400)).toBeLessThan(8);
  });

  it('boat leave, then switchRole (freeze), then boat route: a second boat, the camp frozen, then thawed', async () => {
    const { e, hook, commands } = await boarded();
    // Let the camp guard walk, then take the handoff.
    hook.step(180);
    const guard = agent(e, 'g-camp#0');
    const at = { x: guard.x, z: guard.z };
    press(hook, 'm-hand', 2);
    // The card holds the list; the freeze happened in the step the switch was issued.
    expect(nv(e).frozen).toBeGreaterThan(0);
    expect(e.command('npc', 'agent', 'g-camp#0')).toBeNull();
    expect(e.command('npc', 'agent', 'g-seg#0')).not.toBeNull();
    // The old boat's riders stepped ashore and froze with the rest; the cast spawned in the same
    // list is live.
    hook.step(60 * 8);
    expect(state(e).flags['in-seg']).toBe(true);
    // After the hold, the second boarding (durham) ran with the player on the new role.
    expect(bv(e).aboard).toBe(true);
    expect(bv(e).profile).toBe('durham-m15');
    expect(bv(e).length).toBeCloseTo(150, 3);
    const seg = agent(e, 'g-seg#0');
    const s0 = { x: seg.x, z: seg.z };
    hook.step(120);
    const seg1 = agent(e, 'g-seg#0');
    expect(Math.hypot(seg1.x - s0.x, seg1.z - s0.z)).toBeGreaterThan(0.3);
    // Return to the main role: the camp is back where it stood and the segment cast stays.
    press(hook, 'm-return', 2);
    hook.step(60);
    expect(nv(e).frozen).toBe(0);
    const back = agent(e, 'g-camp#0');
    expect(Math.hypot(back.x - at.x, back.z - at.z)).toBeLessThan(3);
    expect(commands.current()!.runtime.phase).not.toBe('ended');
  });

  it('a checkpoint inside the segment carries the frozen world and brings it back frozen', async () => {
    const { e, hook } = await boarded();
    press(hook, 'm-hand', 2);
    hook.step(60 * 8);
    expect(state(e).flags['in-seg']).toBe(true);
    const cp = hook.command('mission.lastCheckpoint') as CheckpointData;
    expect(cp.checkpointId).toBe('cp-seg');
    const saved = cp.world.systems[NPC_SYSTEM_KEY] as NpcSave;
    expect(saved.frozen?.length).toBeGreaterThan(0);
    const frozenThen = saved.frozen!.length;
    expect(cp.world.systems[BOAT_SYSTEM_KEY]).toMatchObject({ profile: 'durham-m15' });
    // Back to the main role: the world thaws. Restore the checkpoint: it is frozen again.
    press(hook, 'm-return', 2);
    hook.step(60 * 8);
    expect(nv(e).frozen).toBe(0);
    hook.mission.restore(JSON.parse(JSON.stringify(cp)) as CheckpointData);
    hook.step(60 * 8);
    expect(nv(e).frozen).toBe(frozenThen);
    expect(e.command('npc', 'agent', 'g-camp#0')).toBeNull();
    expect(bv(e).profile).toBe('durham-m15');
  });
});

// --- the weaponless role ---------------------------------------------------------------------

describe('a weaponless role', () => {
  let rapier: Rapier;
  beforeAll(async () => {
    rapier = await loadRapier();
  });

  it('roleIsArmed: no firearm and rounds 0 is empty hands; anything else keeps the piece', () => {
    expect(roleIsArmed({ loadout: ['hand-lantern'], rounds: 0 })).toBe(false);
    expect(roleIsArmed({ loadout: ['hand-lantern'] })).toBe(true);
    expect(roleIsArmed({ loadout: ['horse-pistol'] })).toBe(true);
    expect(roleIsArmed({ loadout: ['militia-musket'], rounds: 0 })).toBe(true);
    expect(roleIsArmed({ loadout: [], rounds: 0 })).toBe(false);
  });

  function setup() {
    const e = new Engine({ flags: parseFlags('?test=1', () => 'fixed'), scheduler: null });
    const p = new PhysicsWorld(rapier);
    p.addBox({ x: 0, y: -0.5, z: 0, hx: 100, hy: 0.5, hz: 100, groups: CollisionGroups.terrain });
    p.attach(e);
    const player = new Player(e, p, { spawn: { x: 0, y: 0.05, z: 0 }, groundAt: () => 0 });
    player.attach();
    const musket = new PlayerMusket(e, p, player);
    musket.attach();
    const hook = createTestHook(e);
    return { e, hook, musket };
  }
  const mv = (e: Engine): MusketStateView => e.state().sections.musket as MusketStateView;

  it('draws nothing, refuses fire, reload and melee, and says so on the bus', () => {
    const { e, hook, musket } = setup();
    const armed: boolean[] = [];
    e.bus.on('weapon.armed', (ev) => armed.push(ev.armed));
    const shots: unknown[] = [];
    e.bus.on('weapon.fired', (s) => shots.push(s));
    hook.step(10);
    expect(mv(e).armed).toBe(true);
    expect(musket.stowed).toBe(false);
    hook.musket.set({ armed: false });
    expect(mv(e).armed).toBe(false);
    expect(musket.stowed).toBe(true);
    const rounds = mv(e).rounds;
    for (const a of ['fire', 'reload', 'tend', 'melee', 'bayonet'] as const) {
      e.command('musket.press', a);
      hook.step(3);
    }
    hook.step(60);
    expect(shots).toEqual([]);
    expect(mv(e).rounds).toBe(rounds);
    expect(mv(e).phase).toBe('idle');
    expect(mv(e).melee.phase).toBe('idle');
    // Back to a piece: nothing was queued up behind the refusals.
    hook.musket.set({ armed: true });
    expect(musket.stowed).toBe(false);
    hook.step(5);
    expect(mv(e).phase).toBe('idle');
    expect(armed).toEqual([false, true]);
  });

  it('is carried in the musket checkpoint, and an older save is armed', () => {
    const { e, hook, musket } = setup();
    hook.musket.set({ armed: false });
    const save = musket.capture();
    expect(save.armed).toBe(false);
    hook.musket.set({ armed: true });
    musket.restore(save);
    expect(mv(e).armed).toBe(false);
    const old = { ...save } as { armed?: boolean };
    delete old.armed;
    musket.restore(old as typeof save);
    expect(mv(e).armed).toBe(true);
  });
});

describe('Durham kit hull', () => {
  it('reads kit anchors, maps oarlocks to boat space and swaps the hull in', () => {
    const raw = {
      assets: {
        de_durham_boat: {
          glb: 'env-delaware/de_durham_boat/de_durham_boat.glb',
          bbox: { min: [-1, 0, -9], max: [1, 1, 9] },
          anchors: { oarlocks: [{ p: [-1.178, 0.66, -0.66] }, { p: [1.178, 0.66, 0.54] }] },
        },
      },
    };
    const asset = parseKit(raw, 'k').assets[0]!;
    const pivots = oarPivots(durham, asset.anchors.oarlocks);
    // Kit (x, z) to boat view (-x, -z): the bow is -z in the view.
    expect(pivots[0]!.toArray()).toEqual([1.178, 0.66, 0.66]);
    expect(pivots[1]!.toArray()).toEqual([-1.178, 0.66, -0.54]);
    expect(oarPivots(durham, undefined)).toHaveLength(durham.oarPairs.length * 2);
    expect(durham.seat.y).toBeCloseTo(0.32, 5);

    const v = new BoatVisual(durham);
    const hull = new Group();
    v.useKit({ hull, makeOar: () => new Group(), pivots, thwartsZ: [] });
    expect(v.usesKit).toBe(true);
    expect(hull.rotation.y).toBeCloseTo(Math.PI, 5);
    v.update({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 }, null);
    // Oars at rest: the starboard blade (+x pivot) points out, the port one the other way.
    const out = new Vector3(1, 0, 0).applyQuaternion(v.root.children[4]!.quaternion);
    expect(out.x).toBeGreaterThan(0.9);
  });
});
