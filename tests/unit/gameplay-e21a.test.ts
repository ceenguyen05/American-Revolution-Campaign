/**
 * E-21a: engine checks raised by the M15 to M23 scripts.
 *   1. Timers stay still while a choice card is open (the M20 capture timer).
 *   2. Weapon locks: the `weaponLock` action (reload lock, fire lock, fire lock below an
 *      alertness level) and `RoleDef.loaded` for an empty-musket role start (M20 night,
 *      M23 `tr-noise`), from the validator through the runtime to the player's piece.
 *   3. The `surrender` behaviour (M15, M17): registry, validator, NPC runtime, saves.
 *   4. A member of a pair never presents or fires (the E-08c follow-on).
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { Engine } from '../../src/core/engine';
import { parseFlags } from '../../src/core/flags';
import { createTestHook } from '../../src/core/test-hook';
import { MissionHost } from '../../src/gameplay/mission/mission-host';
import { NpcWorld, type NpcEvent } from '../../src/gameplay/npc/npc-world';
import type { PlayerCues } from '../../src/gameplay/npc/perception';
import { Player } from '../../src/gameplay/player/player';
import { PlayerMusket, type MusketStateView } from '../../src/gameplay/weapons/player-musket';
import { MissionRuntime } from '../../src/missions/runtime';
import type { CheckpointData, MissionEvent } from '../../src/missions/runtime-api';
import { BEHAVIORS_V1 } from '../../src/missions/registries';
import type { ActorDef, GroupDef, MissionDef } from '../../src/missions/schema';
import { validateMission } from '../../src/missions/validate';
import { CollisionGroups } from '../../src/physics/groups';
import { loadRapier, type Rapier } from '../../src/physics/rapier';
import { PhysicsWorld } from '../../src/physics/world';
import { FakeHost } from './fixtures/fake-mission-host';
import { sampleMission } from './fixtures/sample-mission';

const DT = 1 / 60;
let rapier: Rapier;
beforeAll(async () => {
  rapier = await loadRapier();
});

const makeEngine = (): Engine =>
  new Engine({ flags: parseFlags('?test=1', () => 'seed-e21a'), scheduler: null });

const errorsOf = (m: MissionDef): string[] =>
  validateMission(m).errors.map((e) => `${e.path}: ${e.message}`);
const warningsOf = (m: MissionDef): string[] =>
  validateMission(m).warnings.map((e) => `${e.path}: ${e.message}`);

// ---------------------------------------------------------------------------
// 1. Timers and open choice cards
// ---------------------------------------------------------------------------

/**
 * The sample with a capture timer and two cards in a row: `interact friend` starts `t-cut`
 * (5 s) and opens `ch-cut`, then `ch-cut2` (an answer to the first opens the second).
 */
function captureMission(): MissionDef {
  const m = sampleMission();
  const node = (id: string, next: string[]) => ({
    id,
    prompt: `Prompt ${id}`,
    options: [
      {
        id: 'go',
        label: 'Go',
        tone: 'neutral' as const,
        gradeWeight: 0,
        summary: 'You went.',
        do: next.map((n) => ({ do: 'startChoice' as const, node: n })),
      },
    ],
    hesitate: { summary: 'You waited.', gradeWeight: -0.2, do: [] },
  });
  m.choices.push(node('ch-cut', ['ch-cut2']), node('ch-cut2', []));
  m.triggers.push(
    {
      id: 'tr-cap',
      when: { kind: 'interact', target: 'friend' },
      do: [
        { do: 'startTimer', timer: 't-cut', seconds: 5 },
        { do: 'startChoice', node: 'ch-cut' },
      ],
    },
    {
      id: 'tr-cut-out',
      when: { kind: 'timerElapsed', timer: 't-cut' },
      do: [{ do: 'setFlag', flag: 'captured', value: true }],
    },
  );
  return m;
}

function capture(def: MissionDef = captureMission()) {
  const host = new FakeHost({ auto: true });
  const checkpoints: CheckpointData[] = [];
  const rt = new MissionRuntime(def, {
    world: host.world,
    ui: host.ui,
    onCheckpoint: (c) => checkpoints.push(c),
  });
  rt.start({ skipIntro: true });
  return { host, rt, checkpoints };
}
const tick = (rt: MissionRuntime, n: number): void => {
  for (let i = 0; i < n; i++) rt.tick(DT);
};
const send = (rt: MissionRuntime, ...events: MissionEvent[]): void => {
  for (const e of events) rt.push(e);
  rt.tick(DT);
};

describe('timers pause while a choice card is open (E-21a)', () => {
  it('a timer started with the card never runs behind it, and resumes with its remainder', () => {
    const { rt, host } = capture();
    send(rt, { type: 'interact', target: 'friend' });
    expect(rt.openChoice).toBe('ch-cut');
    expect(rt.clockStoppedBy).toBe('choice');
    expect(rt.summary()).toMatchObject({ clockRunning: false, clockStoppedBy: 'choice' });
    expect(rt.state().timers['t-cut']).toBe(5);
    // Ten minutes behind the card: nothing moves, the timer is still not elapsed.
    tick(rt, 60 * 600);
    expect(rt.state().timers['t-cut']).toBe(5);
    expect(rt.state().flags['captured']).toBeUndefined();
    expect(rt.elapsedSeconds).toBeCloseTo(DT, 9);
    // Answer: the second card opens in the same tick, so the clock still never runs.
    host.choose('go');
    tick(rt, 1);
    expect(rt.openChoice).toBe('ch-cut2');
    expect(rt.state().timers['t-cut']).toBe(5);
    tick(rt, 600);
    host.choose('go');
    tick(rt, 1);
    expect(rt.clockStoppedBy).toBeNull();
    expect(rt.state().timers['t-cut']).toBe(5);
    // Now it runs: 5 s = 300 steps, the trigger sees it on the step it reaches zero.
    tick(rt, 299);
    expect(rt.state().flags['captured']).toBeUndefined();
    tick(rt, 2);
    expect(rt.state().flags['captured']).toBe(true);
  });

  it('time spent before the card counts; time behind it does not', () => {
    const def = captureMission();
    // The same list starts the timer first and the card a second later (a hold in between).
    def.triggers.push({
      id: 'tr-late-card',
      when: { kind: 'interact', target: 'late' },
      do: [{ do: 'startTimer', timer: 't-cut', seconds: 5 }],
    });
    const { rt, host } = capture(def);
    send(rt, { type: 'interact', target: 'late' });
    tick(rt, 120); // 2 s of the 5 s run
    expect(rt.state().timers['t-cut']).toBeCloseTo(3, 6);
    send(rt, { type: 'interact', target: 'friend' }); // re-starts it at 5 and opens the card
    tick(rt, 600);
    expect(rt.state().timers['t-cut']).toBe(5);
    host.choose('go');
    tick(rt, 1);
    host.choose('go');
    tick(rt, 1);
    tick(rt, 60);
    expect(rt.state().timers['t-cut']).toBeCloseTo(5 - 1, 6);
  });

  it('a card queued behind a hold waits there and the clock stays stopped throughout', () => {
    const def = captureMission();
    def.triggers.push({
      id: 'tr-hold',
      when: { kind: 'interact', target: 'cutter' },
      do: [
        { do: 'startTimer', timer: 't-cut', seconds: 5 },
        { do: 'cutscene', cutscene: 'c-intro' },
        { do: 'startChoice', node: 'ch-cut' },
      ],
    });
    const host = new FakeHost({ auto: false });
    const rt = new MissionRuntime(def, { world: host.world, ui: host.ui });
    rt.start({ skipIntro: true });
    send(rt, { type: 'interact', target: 'cutter' });
    expect(rt.clockStoppedBy).toBe('hold');
    tick(rt, 600);
    expect(rt.state().timers['t-cut']).toBe(5);
    host.complete('cutscene');
    tick(rt, 1);
    expect(rt.openChoice).toBe('ch-cut');
    expect(rt.clockStoppedBy).toBe('choice');
    tick(rt, 600);
    expect(rt.state().timers['t-cut']).toBe(5);
  });

  it('a checkpoint taken with a card open restores the card and the same timers', () => {
    const { rt, host } = capture();
    send(rt, { type: 'interact', target: 'friend' });
    expect(rt.openChoice).toBe('ch-cut');
    const cp: CheckpointData = {
      checkpointId: 'cp-road',
      runtime: rt.state(),
      world: {
        player: { position: { x: 0, y: 0, z: 0 }, health: 100, mounted: false },
        systems: {},
      },
    };
    expect(cp.runtime.script.choice).toBe('ch-cut');
    expect(cp.runtime.timers['t-cut']).toBe(5);
    host.choose('go');
    tick(rt, 1);
    host.choose('go');
    tick(rt, 1);
    tick(rt, 100); // the clock runs, the timer falls
    expect(rt.state().timers['t-cut']).toBeLessThan(5);
    rt.restore(cp);
    tick(rt, 1);
    expect(rt.openChoice).toBe('ch-cut');
    tick(rt, 600);
    expect(rt.state().timers['t-cut']).toBe(5);
  });

  it('through the engine host: a card holds bullet-time and the timer until it is answered', () => {
    const engine = makeEngine();
    const host = new MissionHost(engine, captureMission(), { skipIntro: true });
    host.start();
    engine.step(30);
    host.push({ type: 'interact', target: 'friend' });
    engine.step(2);
    expect(host.runtime.openChoice).toBe('ch-cut');
    expect(engine.time.choiceFrozen).toBe(true);
    const left = host.runtime.state().timers['t-cut'];
    engine.step(60 * 120);
    expect(host.runtime.state().timers['t-cut']).toBe(left);
    expect(host.runtime.state().flags['captured']).toBeUndefined();
    host.stub?.choose('go');
    engine.step(1);
    host.stub?.choose('go');
    engine.step(1);
    engine.step(60 * 6);
    expect(host.runtime.state().flags['captured']).toBe(true);
    host.dispose();
  });
});

// ---------------------------------------------------------------------------
// 2. Weapon locks and the empty-musket start
// ---------------------------------------------------------------------------

describe('weaponLock and RoleDef.loaded: schema and validator', () => {
  const withActions = (...actions: unknown[]): MissionDef => {
    const m = sampleMission();
    m.triggers.push({
      id: 'tr-w',
      when: { kind: 'interact', target: 'friend' },
      do: actions as never,
    });
    return m;
  };

  it('accepts each field alone and together', () => {
    const m = withActions(
      { do: 'weaponLock', reload: true },
      { do: 'weaponLock', fire: true },
      { do: 'weaponLock', fire: false, reload: false },
      { do: 'setAlertness', level: 2 },
      { do: 'weaponLock', fireBelowAlertness: 2 },
      { do: 'weaponLock', fireBelowAlertness: 0 },
    );
    expect(errorsOf(m)).toEqual([]);
    expect(warningsOf(m)).toEqual([]);
  });

  it('rejects an empty lock, a bad level and non-boolean flags', () => {
    expect(errorsOf(withActions({ do: 'weaponLock' }))).toEqual([
      expect.stringContaining('sets nothing'),
    ]);
    expect(errorsOf(withActions({ do: 'weaponLock', fireBelowAlertness: 4 }))).toEqual([
      expect.stringContaining('fireBelowAlertness: must be 0, 1, 2 or 3'),
    ]);
    const bad = errorsOf(withActions({ do: 'weaponLock', reload: 'yes', fire: 1 }));
    expect(bad).toEqual([
      expect.stringContaining('reload: must be true or false'),
      expect.stringContaining('fire: must be true or false'),
    ]);
  });

  it('warns when no setAlertness can reach the lock level', () => {
    const m = withActions(
      { do: 'setAlertness', level: 1 },
      { do: 'weaponLock', fireBelowAlertness: 3 },
    );
    expect(errorsOf(m)).toEqual([]);
    expect(warningsOf(m)).toEqual([expect.stringContaining('could never fire')]);
  });

  it('checks `loaded` on the role and on segments', () => {
    const m = sampleMission();
    m.role.loaded = false;
    expect(errorsOf(m)).toEqual([]);
    (m.role as { loaded?: unknown }).loaded = 'no';
    expect(errorsOf(m)).toEqual([expect.stringContaining('role.loaded: must be true or false')]);
  });
});

/** The sample with interact triggers that drive the locks and the alertness. */
function lockMission(): MissionDef {
  const m = sampleMission();
  const on = (target: string, ...actions: unknown[]) =>
    m.triggers.push({
      id: `tr-${target}`,
      when: { kind: 'interact', target },
      do: actions as never,
    });
  on('lock-night', { do: 'weaponLock', fireBelowAlertness: 2 }, { do: 'weaponLock', reload: true });
  on('open-fire', { do: 'setAlertness', level: 2 });
  on('stand-down', { do: 'setAlertness', level: 1 });
  on('clear', { do: 'weaponLock', fireBelowAlertness: 0, reload: false });
  on('hard', { do: 'weaponLock', fire: true });
  return m;
}

function lockRun(def: MissionDef = lockMission()) {
  const host = new FakeHost({ auto: true });
  const locks: Array<{ reload: boolean; fire: boolean }> = [];
  const loaded: boolean[] = [];
  host.world.setWeaponLock = (l) => locks.push({ ...l });
  host.world.setPlayerLoaded = (v) => loaded.push(v);
  const rt = new MissionRuntime(def, { world: host.world, ui: host.ui });
  rt.start({ skipIntro: true });
  return { host, rt, locks, loaded };
}

describe('weaponLock in the runtime', () => {
  it('sends the combined lock only when it changes; alertness moves the fire lock', () => {
    const { rt, locks } = lockRun();
    send(rt, { type: 'interact', target: 'lock-night' });
    // Both actions ran in one list: the fire lock came on (alertness 0 is under 2), then
    // the reload lock; each change reached the world once.
    expect(locks).toEqual([
      { reload: false, fire: true },
      { reload: true, fire: true },
    ]);
    expect(rt.weaponLocks).toEqual({ reload: true, fire: true });
    send(rt, { type: 'interact', target: 'open-fire' }); // alertness 2: fire free again
    expect(locks.at(-1)).toEqual({ reload: true, fire: false });
    send(rt, { type: 'interact', target: 'stand-down' }); // alertness 1: locked again
    expect(locks.at(-1)).toEqual({ reload: true, fire: true });
    const n = locks.length;
    send(rt, { type: 'interact', target: 'stand-down' }); // already so: nothing new
    expect(locks).toHaveLength(n);
    send(rt, { type: 'interact', target: 'clear' });
    expect(locks.at(-1)).toEqual({ reload: false, fire: false });
  });

  it('a hard fire lock holds at any alertness', () => {
    const { rt, locks } = lockRun();
    send(rt, { type: 'interact', target: 'hard' });
    send(rt, { type: 'interact', target: 'open-fire' });
    expect(locks.at(-1)).toEqual({ reload: false, fire: true });
  });

  it('is saved in checkpoints and sent again on restore; older checkpoints restore with none', () => {
    const { rt, locks } = lockRun();
    send(rt, { type: 'interact', target: 'lock-night' });
    const state = rt.state();
    expect(state.weaponLock).toEqual({ reload: true, fire: false, fireBelow: 2 });
    const cp: CheckpointData = {
      checkpointId: 'cp-road',
      runtime: state,
      world: {
        player: { position: { x: 0, y: 0, z: 0 }, health: 100, mounted: false },
        systems: {},
      },
    };
    send(rt, { type: 'interact', target: 'clear' });
    expect(rt.weaponLocks).toEqual({ reload: false, fire: false });
    rt.restore(cp);
    tick(rt, 1);
    expect(rt.weaponLocks).toEqual({ reload: true, fire: true });
    expect(locks.at(-1)).toEqual({ reload: true, fire: true });
    // A checkpoint from before E-21a has no `weaponLock`: no locks after the restore.
    const old = structuredClone(cp);
    delete old.runtime.weaponLock;
    rt.restore(old);
    tick(rt, 1);
    expect(rt.weaponLocks).toEqual({ reload: false, fire: false });
    expect(locks.at(-1)).toEqual({ reload: false, fire: false });
  });

  it('a runtime with no locks set keeps its state shape (no weaponLock key)', () => {
    const { rt } = lockRun();
    expect('weaponLock' in rt.state()).toBe(false);
  });

  it('a world with no weapon at all ignores the lock and the empty start', () => {
    const host = new FakeHost({ auto: true });
    const m = lockMission();
    m.role.loaded = false;
    const rt = new MissionRuntime(m, { world: host.world, ui: host.ui });
    rt.start({ skipIntro: true });
    send(rt, { type: 'interact', target: 'lock-night' });
    expect(rt.phase).toBe('play');
  });
});

describe('RoleDef.loaded in the runtime', () => {
  function withSegment(emptyMain: boolean, emptySeg: boolean): MissionDef {
    const m = sampleMission();
    if (emptyMain) m.role.loaded = false;
    m.segments = [
      {
        id: 'seg-x',
        role: {
          title: 'A man',
          sex: 'male',
          side: 'patriot',
          outfit: 'civilian-1775',
          loadout: ['musket'],
          ...(emptySeg ? { loaded: false } : {}),
        },
        card: {
          date: { start: '1775-04-19', label: 'April 19, 1775' },
          place: { name: 'Lexington', region: 'Massachusetts Bay' },
        },
        spawn: { position: { x: 20, y: 0, z: 20 } },
      },
    ];
    m.triggers.push(
      {
        id: 'tr-in',
        when: { kind: 'interact', target: 'go-in' },
        do: [{ do: 'switchRole', segment: 'seg-x' }],
      },
      {
        id: 'tr-out',
        when: { kind: 'interact', target: 'go-out' },
        do: [{ do: 'switchRole', segment: 'main' }],
      },
    );
    return m;
  }

  it('an empty start is sent at mission start; a plain role sends nothing', () => {
    expect(lockRun(withSegment(true, false)).loaded).toEqual([false]);
    expect(lockRun(withSegment(false, false)).loaded).toEqual([]);
  });

  it('a role switch sends only a change of state', () => {
    const a = lockRun(withSegment(true, false));
    send(a.rt, { type: 'interact', target: 'go-in' });
    tick(a.rt, 2);
    expect(a.loaded).toEqual([false, true]); // empty main, loaded segment
    send(a.rt, { type: 'interact', target: 'go-out' });
    tick(a.rt, 2);
    expect(a.loaded).toEqual([false, true, false]); // back to the empty main
    const b = lockRun(withSegment(false, true));
    send(b.rt, { type: 'interact', target: 'go-in' });
    tick(b.rt, 2);
    expect(b.loaded).toEqual([false]);
    send(b.rt, { type: 'interact', target: 'go-out' });
    tick(b.rt, 2);
    expect(b.loaded).toEqual([false, true]);
    const c = lockRun(withSegment(false, false));
    send(c.rt, { type: 'interact', target: 'go-in' });
    tick(c.rt, 2);
    expect(c.loaded).toEqual([]);
  });
});

describe('weapon locks on the player piece', () => {
  function setup(def?: MissionDef) {
    const e = makeEngine();
    const p = new PhysicsWorld(rapier);
    p.addBox({ x: 0, y: -0.5, z: 0, hx: 200, hy: 0.5, hz: 200, groups: CollisionGroups.terrain });
    p.attach(e);
    const player = new Player(e, p, { spawn: { x: 0, y: 0.05, z: 0 }, groundAt: () => 0 });
    player.attach();
    const musket = new PlayerMusket(e, p, player);
    musket.attach();
    const events: MissionEvent[] = [];
    e.bus.on('mission.event', (ev) => events.push(ev));
    const blocked: string[] = [];
    e.bus.on('weapon.blocked', (b) => blocked.push(b.reason));
    const host = def ? new MissionHost(e, def, { skipIntro: true }) : null;
    host?.start();
    return { e, musket, hook: createTestHook(e), events, blocked, host };
  }
  const mv = (e: Engine): MusketStateView => e.state().sections.musket as MusketStateView;
  const shots = (events: MissionEvent[]): number =>
    events.filter((x) => x.type === 'shotFired').length;

  it('a fire lock drops the trigger pull: no shot, no count, a refusal each time', () => {
    const { e, hook, events, blocked } = setup();
    hook.step(30);
    hook.musket.set({ misfireBase: 0 });
    hook.command('musket.setLock', { fire: true });
    hook.musket.aim(true);
    hook.step(80);
    hook.musket.fire();
    hook.step(2);
    hook.musket.fire();
    hook.step(2);
    expect(mv(e).shots).toBe(0);
    expect(shots(events)).toBe(0);
    expect(blocked).toEqual(['fire-lock', 'fire-lock']);
    expect(mv(e).weaponLock).toEqual({
      fire: true,
      reload: false,
      lastBlocked: 'fire-lock',
      blocks: 2,
    });
    // The piece can still be raised and cocked under the lock.
    expect(mv(e).cock).toBe('full');
    // Lifting the lock lets the very next pull through.
    hook.command('musket.setLock', { fire: false });
    hook.musket.fire();
    hook.step(60);
    expect(mv(e).shots).toBe(1);
    expect(shots(events)).toBe(1);
  });

  it('a lock that comes on during make-ready drops the queued shot', () => {
    const { e, hook, events } = setup();
    hook.step(30);
    hook.musket.set({ misfireBase: 0 });
    hook.musket.fire(); // half cock: make ready, then fire
    hook.step(15);
    expect(mv(e).phase).toBe('make-ready');
    hook.command('musket.setLock', { fire: true });
    hook.step(90);
    expect(mv(e).cock).toBe('full');
    expect(mv(e).shots).toBe(0);
    expect(shots(events)).toBe(0);
  });

  it('a reload lock leaves an empty piece empty; re-priming a misfire still works', () => {
    const { e, hook, blocked } = setup();
    hook.step(30);
    hook.musket.set({ loaded: false, rounds: 5, misfireBase: 0 });
    hook.command('musket.setLock', { reload: true });
    hook.musket.reload();
    hook.step(30);
    expect(mv(e).phase).toBe('idle');
    expect(mv(e).rounds).toBe(5);
    expect(mv(e).loaded).toBe(false);
    expect(blocked).toEqual(['reload-lock']);
    // A charged piece that flashed in the pan: the remedy is allowed under the lock.
    hook.musket.set({ loaded: true });
    const m = (e.state().sections.musket as MusketStateView).item;
    expect(m).toBeTruthy();
    hook.command('musket.restore', {
      item: m,
      musket: { ...(hook.command('musket.capture') as { musket: object }).musket, primed: false },
    });
    hook.musket.reload();
    hook.step(5);
    expect(mv(e).phase).toBe('reload');
    expect(blocked).toEqual(['reload-lock']);
    // Lock off: an empty piece loads again.
    hook.step(Math.round(12 / DT));
    hook.musket.set({ loaded: false });
    hook.command('musket.setLock', { reload: false });
    hook.musket.reload();
    hook.step(Math.round(14 / DT));
    expect(mv(e).loaded).toBe(true);
    expect(mv(e).rounds).toBe(4);
  });

  it('through the mission host: an empty start, a night fire lock that alertness lifts', () => {
    const def = sampleMission();
    delete def.role.mount;
    def.role.loaded = false;
    def.role.rounds = 12;
    def.triggers.push(
      {
        id: 'tr-night',
        when: { kind: 'interact', target: 'friend' },
        do: [
          { do: 'weaponLock', fireBelowAlertness: 2, reload: true },
          { do: 'checkpoint', checkpoint: 'cp-road' },
        ],
      },
      {
        id: 'tr-fire',
        when: { kind: 'interact', target: 'cutter' },
        do: [
          { do: 'setAlertness', level: 2 },
          { do: 'weaponLock', reload: false },
        ],
      },
    );
    const { e, host, hook, blocked } = setup(def);
    e.step(3);
    // The empty start reached the piece: cartridges in the box, nothing in the barrel.
    expect(mv(e)).toMatchObject({ loaded: false, rounds: 12 });
    host!.push({ type: 'interact', target: 'friend' });
    e.step(2);
    expect(mv(e).weaponLock).toMatchObject({ fire: true, reload: true });
    hook.musket.reload();
    e.step(30);
    expect(mv(e).rounds).toBe(12);
    expect(blocked).toContain('reload-lock');
    // The order to open fire: alertness 2 lifts the fire lock, the reload lock is dropped.
    host!.push({ type: 'interact', target: 'cutter' });
    e.step(2);
    expect(mv(e).weaponLock).toMatchObject({ fire: false, reload: false });
    hook.musket.reload();
    e.step(Math.round(14 / DT));
    expect(mv(e).loaded).toBe(true);
    host!.dispose();
  });

  it('a checkpoint restore puts the lock back on the piece', () => {
    const def = sampleMission();
    delete def.role.mount;
    def.triggers.push(
      {
        id: 'tr-night',
        when: { kind: 'interact', target: 'friend' },
        do: [
          { do: 'weaponLock', fire: true },
          { do: 'checkpoint', checkpoint: 'cp-road' },
        ],
      },
      {
        id: 'tr-free',
        when: { kind: 'interact', target: 'cutter' },
        do: [{ do: 'weaponLock', fire: false }],
      },
    );
    const { e, host } = setup(def);
    e.step(3);
    host!.push({ type: 'interact', target: 'friend' });
    e.step(2);
    const cp = host!.runtime.lastCheckpoint!;
    expect(cp.runtime.weaponLock?.fire).toBe(true);
    host!.push({ type: 'interact', target: 'cutter' });
    e.step(2);
    expect(mv(e).weaponLock.fire).toBe(false);
    host!.runtime.restore(structuredClone(cp));
    e.step(2);
    expect(mv(e).weaponLock.fire).toBe(true);
    host!.dispose();
  });
});

// ---------------------------------------------------------------------------
// 3. The surrender behaviour
// ---------------------------------------------------------------------------

function cues(over: Partial<PlayerCues> = {}): PlayerCues {
  return { x: 0, y: 0, z: -500, speed: 0, crouched: false, seat: null, active: true, ...over };
}

function run(
  w: NpcWorld,
  seconds: number,
  p: PlayerCues = cues(),
): Array<NpcEvent & { t: number }> {
  const out: Array<NpcEvent & { t: number }> = [];
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) for (const e of w.step(DT, p)) out.push({ ...e, t: i * DT });
  return out;
}

function group(over: Partial<GroupDef> & Pick<GroupDef, 'id' | 'side'>): GroupDef {
  return {
    unit: 'Test',
    character: over.side === 'british' ? 'redcoat-line-infantry' : 'militia-man',
    loadout: over.side === 'british' ? ['brown-bess-long'] : ['militia-musket'],
    count: 6,
    formation: 'line',
    spawn: { position: { x: 0, y: 0, z: 0 }, headingDeg: 270 },
    behavior: 'line-hold',
    ...over,
  };
}

function fight(groups: GroupDef[], edit: (m: MissionDef) => void = () => undefined): MissionDef {
  const m = sampleMission();
  delete m.role.mount;
  m.id = 'e21a-test';
  m.environment = { startHour: 12, weather: 'clear', season: 'spring' };
  m.actors = [];
  m.groups = groups;
  m.map.markers.push({ id: 'm-west', label: 'West', at: { x: -30, y: 0, z: 0 } });
  edit(m);
  return m;
}

type Fired = Extract<NpcEvent, { type: 'fired' }> & { t: number };
const fired = (ev: Array<NpcEvent & { t: number }>): Fired[] =>
  ev.filter((e): e is Fired => e.type === 'fired');

/** A patriot line at the origin and a British line `d` m west facing it, at combat alertness. */
function twoLines(d = 40): NpcWorld {
  const w = new NpcWorld(
    fight([
      group({ id: 'g-pat', side: 'patriot', count: 6 }),
      group({
        id: 'g-brit',
        side: 'british',
        count: 6,
        spawn: { position: { x: -d, y: 0, z: 0 }, headingDeg: 90 },
      }),
    ]),
  );
  w.setAlertness(3);
  return w;
}

describe('the surrender behaviour: registry and validator', () => {
  const withBehavior = (b: string): MissionDef => {
    const m = sampleMission();
    m.groups.push(group({ id: 'g-a', side: 'british', count: 4 }));
    m.map.markers.push({ id: 'm-west', label: 'West', at: { x: -30, y: 0, z: 0 } });
    m.triggers.push({
      id: 'tr-s',
      when: { kind: 'interact', target: 'friend' },
      do: [{ do: 'setBehavior', target: 'g-a', behavior: b }],
    });
    return m;
  };

  it('is a registry name that takes an optional marker or zone', () => {
    expect(BEHAVIORS_V1.surrender).toBe('place?');
    expect(errorsOf(withBehavior('surrender'))).toEqual([]);
    expect(errorsOf(withBehavior('surrender:m-west'))).toEqual([]);
    expect(errorsOf(withBehavior('surrender:z-road'))).toEqual([]);
    expect(errorsOf(withBehavior('surrender:nowhere'))).toEqual([
      expect.stringContaining('unknown place "nowhere"'),
    ]);
  });

  it('a group or an actor can start in it', () => {
    const m = sampleMission();
    m.groups.push(group({ id: 'g-a', side: 'hessian', count: 4, behavior: 'surrender' }));
    m.map.markers.push({ id: 'm-west', label: 'West', at: { x: -30, y: 0, z: 0 } });
    expect(errorsOf(m)).toEqual([]);
    const a: ActorDef = {
      id: 'giver',
      name: 'A man giving up',
      character: 'militia-man',
      side: 'hessian',
      spawn: { position: { x: 1, y: 0, z: 1 } },
      behavior: 'surrender:m-west',
    };
    m.actors.push(a);
    expect(errorsOf(m)).toEqual([]);
  });
});

describe('the surrender behaviour in the NPC world', () => {
  it('a collapse-heat man is out of the fight: no shot, no hands up, nothing to fire at', () => {
    const w = twoLines(40);
    run(w, 4);
    w.setBehavior('g-pat', 'collapse-heat');
    const ev = run(w, 10);
    expect(fired(ev).filter((f) => f.npc.startsWith('g-pat'))).toEqual([]);
    for (const a of w.membersOf('g-pat')) {
      expect(a.st.yielded).toBe(true);
      expect(w.handsUp(a)).toBe(false);
      // A player ball or blow that finds his body does nothing.
      expect(w.combat.struckByPlayer(-(w.agents.indexOf(a) + 2))).toBeNull();
      expect(a.st.dead || a.st.down).toBe(false);
    }
    // A later behavior stands him up with his piece.
    w.setBehavior('g-pat', 'line-hold');
    expect(w.membersOf('g-pat').every((a) => !a.st.yielded)).toBe(true);
  });

  it('a line that surrenders stops firing at once, drops its pieces and leaves the unit strength', () => {
    const w = twoLines(40);
    const before = fired(run(w, 8)).filter((f) => f.npc.startsWith('g-pat'));
    expect(before.length).toBeGreaterThan(0);
    w.setBehavior('g-pat', 'surrender');
    const ev = run(w, 10);
    expect(fired(ev).filter((f) => f.npc.startsWith('g-pat'))).toEqual([]);
    for (const a of w.membersOf('g-pat')) {
      expect(a.st.yielded).toBe(true);
      expect(w.combat.muskets.has(a.id)).toBe(false);
      expect(w.handsUp(a)).toBe(true);
    }
    // Strength: everyone is out of the unit, nobody is dead or down, nothing died.
    expect(ev.filter((e) => e.type === 'strength').at(-1)).toMatchObject({
      group: 'g-pat',
      fraction: 0,
    });
    expect(ev.some((e) => e.type === 'died' && e.group === 'g-pat')).toBe(false);
    expect(w.membersOf('g-pat').every((a) => !a.st.dead && !a.st.down)).toBe(true);
  });

  it("a surrendered man is nobody's target: not for balls, aim, blows or the nearest-enemy search", () => {
    const w = twoLines(30);
    w.setBehavior('g-pat', 'surrender');
    run(w, 1);
    const man = w.membersOf('g-pat')[0]!;
    // The British see no mark among them.
    const shots = fired(run(w, 12)).filter((f) => f.npc.startsWith('g-brit'));
    expect(shots).toEqual([]);
    expect(w.nearestEnemy('british', man.st.x, man.st.z, 50)).toBeNull();
    // A ray straight through him passes; a ball already in flight does nothing; no blow lands.
    const o = { x: man.st.x + 10, y: 1.2, z: man.st.z };
    expect(w.combat.castBodies(o, { x: -1, y: 0, z: 0 }, 20)).toBeNull();
    expect(w.combat.struckByPlayer(-2 - w.agents.indexOf(man))).toBeNull();
    expect(w.combat.strikeByPlayer(man.st.x + 1, man.st.y, man.st.z, Math.PI / 2)).toBeNull();
    w.hitAgent(man, 'player', true);
    expect(man.st.dead || man.st.down).toBe(false);
  });

  it('only the givers are spared: a man beside them who fights on is still a mark', () => {
    // A patriot actor standing among the surrendered group is a mark and takes fire.
    const m = fight([
      group({ id: 'g-pat', side: 'patriot', count: 3, behavior: 'surrender' }),
      group({
        id: 'g-brit',
        side: 'british',
        count: 6,
        spawn: { position: { x: -30, y: 0, z: 0 }, headingDeg: 90 },
      }),
    ]);
    m.actors.push({
      id: 'stander',
      name: 'A man who fights on',
      character: 'militia-man',
      side: 'patriot',
      spawn: { position: { x: 0, y: 0, z: 4 } },
      behavior: 'idle',
    });
    const w2 = new NpcWorld(m);
    w2.setAlertness(3);
    const shots = fired(run(w2, 8)).filter((f) => f.npc.startsWith('g-brit'));
    expect(shots.length).toBeGreaterThan(0);
  });

  it('with a place the men march there with their arms down, hands up only on arrival', () => {
    const w = new NpcWorld(
      fight([group({ id: 'g-hess', side: 'hessian', count: 4, behavior: 'line-hold' })]),
    );
    w.setAlertness(3);
    w.setBehavior('g-hess', 'surrender:m-west');
    const men = w.membersOf('g-hess');
    run(w, 2);
    expect(men.every((a) => a.st.yielded)).toBe(true);
    expect(men.some((a) => w.handsUp(a))).toBe(false);
    const start = men.map((a) => Math.hypot(a.st.x + 30, a.st.z));
    run(w, 1);
    // They are walking: a slow pace, not a run.
    men.forEach((a, i) => {
      const d = Math.hypot(a.st.x + 30, a.st.z);
      expect(d).toBeLessThan(start[i]!);
    });
    run(w, 40);
    expect(men.every((a) => w.handsUp(a))).toBe(true);
    for (const a of men) expect(Math.hypot(a.st.x + 30, a.st.z)).toBeLessThan(6);
  });

  it('an actor surrenders too, and a scripted death of a man who yielded is not counted twice', () => {
    const m = fight([group({ id: 'g-a', side: 'patriot', count: 4, behavior: 'idle' })], (d) => {
      d.actors.push({
        id: 'officer',
        name: 'An officer',
        character: 'militia-man',
        side: 'patriot',
        spawn: { position: { x: 3, y: 0, z: 3 } },
        behavior: 'idle',
      });
    });
    const w = new NpcWorld(m);
    w.setBehavior('officer', 'surrender');
    expect(w.agent('officer')!.st.yielded).toBe(true);
    w.setBehavior('g-a', 'surrender');
    w.drainEvents();
    expect(w.units.get('g-a')!.st.lost).toBe(4);
    w.casualty('g-a', 'dead', 2);
    expect(w.units.get('g-a')!.st.lost).toBe(4); // already out of the strength
    const ev = w.drainEvents();
    expect(ev.some((e) => e.type === 'died')).toBe(false);
    expect(w.units.get('g-a')!.st.lost).toBeLessThanOrEqual(4);
  });

  it('a man told to fight again takes his piece up and rejoins the strength', () => {
    const w = twoLines(40);
    w.setBehavior('g-pat', 'surrender');
    run(w, 2);
    expect(w.units.get('g-pat')!.st.lost).toBe(6);
    w.setBehavior('g-pat', 'line-hold');
    for (const a of w.membersOf('g-pat')) {
      expect(a.st.yielded).toBe(false);
      expect(w.combat.muskets.has(a.id)).toBe(true);
    }
    expect(w.units.get('g-pat')!.st.lost).toBe(0);
    const ev = run(w, 12);
    expect(fired(ev).filter((f) => f.npc.startsWith('g-pat')).length).toBeGreaterThan(0);
  });

  it('a group that starts in `surrender` never arms and is already out of its own strength', () => {
    const w = new NpcWorld(
      fight([
        group({ id: 'g-pris', side: 'hessian', count: 5, behavior: 'surrender' }),
        group({
          id: 'g-pat',
          side: 'patriot',
          count: 5,
          spawn: { position: { x: -35, y: 0, z: 0 }, headingDeg: 90 },
        }),
      ]),
    );
    w.setAlertness(3);
    expect(w.combat.muskets.size).toBe(5); // only the patriots
    const ev = run(w, 10);
    expect(fired(ev).filter((f) => f.npc.startsWith('g-pat'))).toEqual([]);
    expect(w.units.get('g-pris')!.st.lost).toBe(5);
  });

  it('is exact through a checkpoint: flags, strength and the walk to the place', () => {
    const def = fight([
      group({ id: 'g-hess', side: 'hessian', count: 5, behavior: 'line-hold' }),
      group({
        id: 'g-pat',
        side: 'patriot',
        count: 5,
        spawn: { position: { x: 120, y: 0, z: 0 }, headingDeg: 90 },
      }),
    ]);
    const p = cues();
    const a = new NpcWorld(def);
    a.setAlertness(3);
    run(a, 3, p);
    a.setBehavior('g-hess', 'surrender:m-west');
    run(a, 2, p);
    const save = structuredClone(a.capture());
    expect(Object.values(save.agents).filter((s) => s.yielded)).toHaveLength(5);
    const b = new NpcWorld(def);
    b.restore(structuredClone(save));
    expect(b.membersOf('g-hess').every((m) => m.st.yielded)).toBe(true);
    expect(b.units.get('g-hess')!.st.lost).toBe(5);
    expect(b.combat.muskets.size).toBe(5); // the patriots'
    const after = (w: NpcWorld): string => {
      const out: string[] = [];
      for (let i = 0; i < 900; i++) for (const e of w.step(DT, p)) out.push(JSON.stringify(e));
      return JSON.stringify({ events: out, save: w.capture() });
    };
    expect(after(b)).toBe(after(a));
  });

  it('through the mission host the runtime reads the group as defeated', async () => {
    const engine = makeEngine();
    const m = fight([group({ id: 'g-a', side: 'hessian', count: 4, behavior: 'idle' })], (d) => {
      d.triggers.push(
        {
          id: 'tr-yield',
          when: { kind: 'interact', target: 'friend' },
          do: [{ do: 'setBehavior', target: 'g-a', behavior: 'surrender' }],
        },
        {
          id: 'tr-done',
          when: { kind: 'groupDefeated', group: 'g-a' },
          do: [{ do: 'setFlag', flag: 'taken', value: true }],
        },
      );
    });
    const host = new MissionHost(engine, m, { skipIntro: true });
    host.start();
    await host.npcReady;
    engine.step(30);
    host.push({ type: 'interact', target: 'friend' });
    engine.step(10);
    expect(host.runtime.state().flags['taken']).toBe(true);
    // No kill, no loss.
    expect(host.runtime.state().stats.losses).toBe(0);
    host.dispose();
  });
});

// ---------------------------------------------------------------------------
// 4. Pair members never present or fire
// ---------------------------------------------------------------------------

describe('pair members have their hands full (E-08c follow-on)', () => {
  const rifleman = (id: string, x: number, z: number): ActorDef => ({
    id,
    name: id,
    character: 'militia-man',
    side: 'patriot',
    spawn: { position: { x, y: 0, z }, headingDeg: 270 },
    behavior: 'line-hold',
  });

  function field(): NpcWorld {
    const m = fight(
      [
        group({
          id: 'g-foe',
          side: 'british',
          count: 3,
          behavior: 'idle',
          loadout: [],
          spawn: { position: { x: -25, y: 0, z: 0 }, headingDeg: 90 },
        }),
      ],
      (d) => {
        d.actors.push(
          rifleman('bearer-a', 0, -2),
          rifleman('bearer-b', 0, 2),
          rifleman('free', 0, 6),
          {
            ...rifleman('body', 0, -6),
            behavior: 'idle',
          },
        );
      },
    );
    const w = new NpcWorld(m);
    w.setAlertness(3);
    return w;
  }
  const by = (ev: Array<NpcEvent & { t: number }>, id: string): number =>
    fired(ev).filter((f) => f.npc === id).length;

  it('the bearers of a carry never fire while a free man beside them does', () => {
    const w = field();
    w.pair({ kind: 'carry', actor: 'body', with: ['bearer-a', 'bearer-b'] });
    const ev = run(w, 20);
    expect(by(ev, 'free')).toBeGreaterThan(0);
    expect(by(ev, 'bearer-a')).toBe(0);
    expect(by(ev, 'bearer-b')).toBe(0);
    expect(w.handsFull(w.agent('bearer-a')!)).toBe(true);
    expect(w.handsFull(w.agent('free')!)).toBe(false);
    // They never raise the piece either.
    for (const id of ['bearer-a', 'bearer-b']) {
      expect(['none', 'ready', 'reload']).toContain(w.agent(id)!.st.drill);
    }
  });

  it('a man already presenting lowers the piece the moment he takes the pair', () => {
    const w = field();
    // Let one man start his drill, then pair him.
    let drilling = false;
    for (let i = 0; i < 20 * 60 && !drilling; i++) {
      w.step(DT, cues());
      drilling = w.agent('bearer-a')!.st.drill === 'present';
    }
    expect(drilling).toBe(true);
    w.pair({ kind: 'carry', actor: 'body', with: ['bearer-a', 'bearer-b'] });
    w.step(DT, cues());
    expect(w.agent('bearer-a')!.st.drill).not.toBe('present');
    expect(w.agent('bearer-a')!.st.target).toBeNull();
  });

  it('the helper and the wounded man of an assist hold fire too, and fire again after unpair', () => {
    const w = field();
    w.pair({ kind: 'assist', actor: 'bearer-b', with: ['bearer-a'] });
    const ev = run(w, 15);
    expect(by(ev, 'bearer-a') + by(ev, 'bearer-b')).toBe(0);
    w.unpair('bearer-a');
    expect(w.handsFull(w.agent('bearer-a')!)).toBe(false);
    const later = run(w, 30);
    expect(by(later, 'bearer-a') + by(later, 'bearer-b')).toBeGreaterThan(0);
  });

  it('a wounded follower in the S-20 assisted walk does not fire', () => {
    const m = fight(
      [
        group({
          id: 'g-foe',
          side: 'british',
          count: 3,
          behavior: 'idle',
          loadout: [],
          spawn: { position: { x: -25, y: 0, z: 0 }, headingDeg: 90 },
        }),
      ],
      (d) => {
        d.actors.push({ ...rifleman('hurt', 0, 2), behavior: 'follow:player' });
      },
    );
    const w = new NpcWorld(m);
    w.setAlertness(3);
    w.casualty('hurt', 'wounded');
    const ev = run(w, 15, cues({ x: 0, z: 0, heading: 0 }));
    expect(w.handsFull(w.agent('hurt')!)).toBe(true);
    expect(by(ev, 'hurt')).toBe(0);
  });

  it('the agent view reports the flags', () => {
    const w = field();
    w.pair({ kind: 'carry', actor: 'body', with: ['bearer-a', 'bearer-b'] });
    w.step(DT, cues());
    expect(w.handsFull(w.agent('body')!)).toBe(true);
  });
});
