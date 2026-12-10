/**
 * E-24: engine follow-ups. The sim hold and the mission reveal (the intro clock waits for the
 * first frame), the bounded shader compile, the player's bayonet (fix, remove, thrust) with its
 * key, its NPC blow numbers and the first-person thrust clip.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { Engine } from '../../src/core/engine';
import { parseFlags } from '../../src/core/flags';
import { createTestHook, installTestHook, type GameTestHook } from '../../src/core/test-hook';
import { holdSim, simHolds } from '../../src/gameplay/mission/sim-hold';
import { registerMissionCommands } from '../../src/gameplay/mission/commands';
import {
  MissionHost,
  REVEAL_HOLD,
  REVEAL_HOLD_MAX_SECONDS,
} from '../../src/gameplay/mission/mission-host';
import { NpcWorld, type NpcAgent } from '../../src/gameplay/npc/npc-world';
import type { PlayerCues } from '../../src/gameplay/npc/perception';
import { InputDevice } from '../../src/gameplay/player/input';
import { ACTIONS, DEFAULT_KEYBINDS, rebind } from '../../src/gameplay/player/keybinds';
import { Player } from '../../src/gameplay/player/player';
import {
  BAYONET_BLOW,
  BAYONET_THRUST,
  BAYONET_TUNING,
  BayonetDrill,
} from '../../src/gameplay/weapons/bayonet';
import { BUTT_TUNING } from '../../src/gameplay/weapons/butt-stroke';
import { FP_CLIP_SECONDS } from '../../src/gameplay/weapons/fp/fp-contract';
import { FpDriver, type FpFrameInput } from '../../src/gameplay/weapons/fp/fp-driver';
import {
  PlayerMusket,
  type MeleeHit,
  type MusketStateView,
} from '../../src/gameplay/weapons/player-musket';
import { guardCompile } from '../../src/render/compile-guard';
import type { MissionEvent } from '../../src/missions/runtime-api';
import type { GroupDef, MissionDef } from '../../src/missions/schema';
import { CollisionGroups } from '../../src/physics/groups';
import { loadRapier, type Rapier } from '../../src/physics/rapier';
import { PhysicsWorld } from '../../src/physics/world';
import { sampleMission } from './fixtures/sample-mission';

const DT = 1 / 60;

let rapier: Rapier;
beforeAll(async () => {
  rapier = await loadRapier();
});

function makeEngine(search = '?test=1'): Engine {
  return new Engine({ flags: parseFlags(search, () => 'seed-x'), scheduler: null });
}

// --- sim holds ---------------------------------------------------------------------------------

describe('sim holds', () => {
  it('a hold stops the sim speed and the last release brings the old speed back', () => {
    const e = makeEngine();
    const t = e.time;
    t.setScaleOverride(0.5);
    expect(holdSim(e, 'loading', true)).toBe(true);
    expect(holdSim(e, 'loading', true)).toBe(false);
    expect(t.simScale).toBe(0);
    expect(t.advance(0.05).simDt).toBe(0);
    expect(holdSim(e, 'loading', false)).toBe(true);
    expect(t.scaleOverride).toBe(0.5);
    expect(t.simScale).toBe(0.5);
  });

  it('holds nest by reason; the sim runs when the last is released', () => {
    const e = makeEngine();
    const t = e.time;
    holdSim(e, 'a', true);
    holdSim(e, 'b', true);
    holdSim(e, 'a', false);
    expect(t.simScale).toBe(0);
    expect(simHolds(e)).toEqual(['b']);
    holdSim(e, 'b', false);
    expect(t.simScale).toBe(1);
    expect(t.scaleOverride).toBeNull();
    // The pause menu is its own flag: a released hold does not unpause it.
    t.setPaused(true);
    holdSim(e, 'a', true);
    holdSim(e, 'a', false);
    expect(t.isPaused).toBe(true);
    t.setPaused(false);
    expect(t.simScale).toBe(1);
  });

  it('holds go on the bus once per change', () => {
    const e = makeEngine();
    const seen: Array<{ reason: string; held: boolean }> = [];
    e.bus.on('time.hold', (ev) => seen.push(ev));
    holdSim(e, 'loading', true);
    holdSim(e, 'loading', true);
    holdSim(e, 'loading', false);
    e.step(1);
    expect(seen).toEqual([
      { reason: 'loading', held: true },
      { reason: 'loading', held: false },
    ]);
  });
});

// --- mission reveal -----------------------------------------------------------------------------

describe('the intro clock waits for the reveal (E-24)', () => {
  it('without the option nothing changes: the intro runs from the start', () => {
    const engine = makeEngine();
    const host = new MissionHost(engine, sampleMission());
    host.start();
    expect(host.awaitingReveal).toBe(false);
    engine.step(1);
    expect(host.stub?.pendingJobs[0]).toMatch(/^playCutscene c-intro/);
    expect(simHolds(engine).length > 0).toBe(false);
  });

  it('held: no step of the intro runs until reveal(), then it runs in full', () => {
    const engine = makeEngine();
    const revealed: Array<{ missionId: string; byTimeout: boolean }> = [];
    engine.bus.on('mission.revealed', (e) => revealed.push(e));
    const host = new MissionHost(engine, sampleMission(), { holdUntilReveal: true });
    host.start();
    expect(host.awaitingReveal).toBe(true);
    expect(simHolds(engine)).toEqual([REVEAL_HOLD]);
    engine.step(60 * 30);
    // The intro was ordered at start but its 20 s never ran: the job is still pending after
    // 30 s of steps, and the mission clock has not moved.
    expect(host.stub?.pendingJobs).toEqual(['playCutscene c-intro (20.00s)']);
    expect(host.runtime.elapsedSeconds).toBe(0);
    expect(host.hostState().awaitingReveal).toBe(true);

    expect(host.reveal()).toBe(true);
    expect(host.reveal()).toBe(false);
    expect(simHolds(engine).length > 0).toBe(false);
    engine.step(1);
    expect(revealed).toEqual([{ missionId: host.def.id, byTimeout: false }]);
    engine.step(20 * 60 - 2);
    expect(host.stub?.pendingJobs).toHaveLength(1);
    expect(host.runtime.elapsedSeconds).toBe(0);
    engine.step(61);
    expect(host.stub?.pendingJobs).toEqual([]);
    expect(host.runtime.elapsedSeconds).toBeGreaterThan(0);
  });

  it('a reveal that never comes ends by itself after the cap, with a note', () => {
    const engine = makeEngine();
    const revealed: boolean[] = [];
    engine.bus.on('mission.revealed', (e) => revealed.push(e.byTimeout));
    const host = new MissionHost(engine, sampleMission(), { holdUntilReveal: true });
    host.start();
    // Real time: 0.1 s frames (the clamp), so the cap takes REVEAL_HOLD_MAX_SECONDS / 0.1.
    let now = 0;
    const frames = Math.ceil(REVEAL_HOLD_MAX_SECONDS / 0.1);
    for (let i = 0; i < frames - 2; i++) engine.frame((now += 100));
    expect(host.awaitingReveal).toBe(true);
    for (let i = 0; i < 6; i++) engine.frame((now += 100));
    expect(host.awaitingReveal).toBe(false);
    expect(simHolds(engine).length > 0).toBe(false);
    expect(revealed).toEqual([true]);
  });

  it('dispose releases the hold', () => {
    const engine = makeEngine();
    const host = new MissionHost(engine, sampleMission(), { holdUntilReveal: true });
    host.start();
    expect(simHolds(engine).length > 0).toBe(true);
    host.dispose();
    expect(simHolds(engine).length > 0).toBe(false);
  });

  it('through the commands: mission.load { holdUntilReveal } and mission.reveal', () => {
    const engine = makeEngine();
    registerMissionCommands(engine);
    const target: { __game?: GameTestHook } = {};
    const game = installTestHook(engine, target);
    expect(game.command('mission.reveal')).toBe(false);
    game.command('mission.load', sampleMission(), { holdUntilReveal: true });
    expect((game.command('mission.summary') as { awaitingReveal: boolean }).awaitingReveal).toBe(
      true,
    );
    game.step(120);
    expect((game.command('mission.summary') as { elapsedSeconds: number }).elapsedSeconds).toBe(0);
    expect(game.command('mission.reveal')).toBe(true);
    expect(game.command('mission.reveal')).toBe(false);
    expect(simHolds(engine).length > 0).toBe(false);
  });
});

// --- bounded compile ---------------------------------------------------------------------------

describe('guardCompile', () => {
  /** A timer the test fires by hand. */
  function manualTimer() {
    const fns: Array<() => void> = [];
    const cleared: unknown[] = [];
    return {
      setTimer: (fn: () => void) => {
        fns.push(fn);
        return fns.length;
      },
      clearTimer: (h: unknown) => cleared.push(h),
      fire: () => fns.forEach((f) => f()),
      cleared,
    };
  }

  it('a compile that finishes is "done" and clears its timer', async () => {
    const t = manualTimer();
    const r = await guardCompile(Promise.resolve(), { timeoutMs: 1000, ...t });
    expect(r.outcome).toBe('done');
    expect(t.cleared).toHaveLength(1);
  });

  it('a compile that never answers is cut at the timeout and does not reject', async () => {
    const t = manualTimer();
    const never = new Promise<void>(() => {});
    const p = guardCompile(never, { timeoutMs: 1000, ...t });
    t.fire();
    await expect(p).resolves.toEqual({ outcome: 'timed-out' });
  });

  it('a rejection is reported as "failed", never thrown', async () => {
    const t = manualTimer();
    const boom = new Error('device lost');
    const r = await guardCompile(Promise.reject(boom), { timeoutMs: 1000, ...t });
    expect(r).toEqual({ outcome: 'failed', error: boom });
  });

  it('a late rejection after the timeout is swallowed (no unhandled rejection)', async () => {
    const t = manualTimer();
    let reject!: (e: unknown) => void;
    const late = new Promise<void>((_res, rej) => (reject = rej));
    const p = guardCompile(late, { timeoutMs: 5, ...t });
    t.fire();
    expect((await p).outcome).toBe('timed-out');
    reject(new Error('late'));
    await Promise.resolve();
    await Promise.resolve();
  });

  it('uses real timers by default and returns inside the budget', async () => {
    const t0 = Date.now();
    const r = await guardCompile(new Promise<void>(() => {}), { timeoutMs: 30 });
    expect(r.outcome).toBe('timed-out');
    expect(Date.now() - t0).toBeLessThan(1000);
  });
});

// --- the bayonet drill --------------------------------------------------------------------------

describe('bayonet drill', () => {
  function stepFor(d: BayonetDrill, seconds: number): string[] {
    const out: string[] = [];
    for (let i = 0; i < Math.round(seconds / DT); i++) for (const e of d.step(DT)) out.push(e.type);
    return out;
  }

  it('Fix Bayonets takes 3 s, Unfix 2.4 s; the thrust is a 0.8 s lunge', () => {
    const d = new BayonetDrill();
    expect(d.toggle()).toBe(true);
    expect(d.phase).toBe('fixing');
    expect(d.mounted).toBe(false);
    expect(stepFor(d, BAYONET_TUNING.fixSeconds - 0.1)).toEqual(['fixing']);
    expect(d.progress).toBeGreaterThan(0.9);
    expect(stepFor(d, 0.2)).toEqual(['fixed']);
    expect(d.fixed).toBe(true);
    expect(d.fixes).toBe(1);
    expect(d.toggle()).toBe(true);
    expect(d.mounted).toBe(true);
    expect(d.fixed).toBe(false);
    expect(stepFor(d, BAYONET_TUNING.removeSeconds + 0.1)).toEqual(['removing', 'removed']);
    expect(d.phase).toBe('off');
    expect(BAYONET_THRUST.windup + BAYONET_THRUST.recover).toBeCloseTo(
      FP_CLIP_SECONDS.fp_bayonet_thrust!,
      6,
    );
    expect(BAYONET_THRUST.reach).toBeGreaterThan(BUTT_TUNING.reach);
  });

  it('is refused while busy; a cancel goes back to where it started', () => {
    const d = new BayonetDrill();
    d.fix();
    expect(d.toggle()).toBe(false);
    expect(d.fix()).toBe(false);
    d.step(1);
    d.cancel();
    expect(d.phase).toBe('off');
    expect(d.t).toBe(0);
    d.reset('fixed');
    d.remove();
    d.step(1);
    d.cancel();
    expect(d.phase).toBe('fixed');
  });

  it('capture and restore keep a drill in progress; an old save is off', () => {
    const d = new BayonetDrill();
    d.fix();
    d.step(1);
    const e = new BayonetDrill();
    e.restore(d.capture());
    expect(e.phase).toBe('fixing');
    expect(e.progress).toBeCloseTo(d.progress, 6);
    e.restore(undefined);
    expect(e.phase).toBe('off');
    e.restore({ phase: 'junk' as 'off', t: 9, fixes: 2 });
    expect(e.phase).toBe('off');
    expect(e.t).toBe(0);
  });

  it('a thrust puts a man down more often than a butt blow, kills less than half of them', () => {
    expect(BAYONET_BLOW.downChance).toBeGreaterThan(BUTT_TUNING.downChance);
    expect(BAYONET_BLOW.fatalShare).toBeLessThan(0.5);
  });
});

// --- the B key ---------------------------------------------------------------------------------

describe('bayonet key', () => {
  const keyEvent = (type: string, code: string): Event =>
    Object.assign(new Event(type, { cancelable: true }), { code, repeat: false });

  it('B is a rebindable action in the table, and no other default action holds it', () => {
    expect(ACTIONS).toContain('bayonet');
    expect(DEFAULT_KEYBINDS.bayonet).toEqual(['KeyB']);
    for (const [action, keys] of Object.entries(DEFAULT_KEYBINDS)) {
      if (action !== 'bayonet') expect(keys, action).not.toContain('KeyB');
    }
  });

  it('the device reports B as pressed and held', () => {
    const keys = new EventTarget();
    const dev = new InputDevice({ keys, mouse: new EventTarget() });
    keys.dispatchEvent(keyEvent('keydown', 'KeyB'));
    expect(dev.held('bayonet')).toBe(true);
    expect(dev.consumePressed('bayonet')).toBe(true);
    expect(dev.consumePressed('bayonet')).toBe(false);
    keys.dispatchEvent(keyEvent('keyup', 'KeyB'));
    expect(dev.held('bayonet')).toBe(false);
    // The melee key is still the table's.
    keys.dispatchEvent(keyEvent('keydown', 'KeyF'));
    expect(dev.consumePressed('melee')).toBe(true);
  });

  it('a key the player bound to another action is theirs: B no longer fixes the bayonet', () => {
    const keys = new EventTarget();
    const dev = new InputDevice(
      { keys, mouse: new EventTarget() },
      rebind(DEFAULT_KEYBINDS, 'tend', 'KeyB'),
    );
    keys.dispatchEvent(keyEvent('keydown', 'KeyB'));
    expect(dev.held('tend')).toBe(true);
    expect(dev.held('bayonet')).toBe(false);
    expect(dev.consumePressed('bayonet')).toBe(false);
  });
});

// --- the player's bayonet on the engine ------------------------------------------------------

describe('player bayonet on the engine', () => {
  function setup() {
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
    const phases: string[] = [];
    e.bus.on('weapon.bayonet', (ev) => phases.push(ev.cancelled ? `${ev.phase}!` : ev.phase));
    const melee: Array<{ phase: string; weapon?: string }> = [];
    e.bus.on('weapon.melee', (ev) => melee.push(ev));
    const refused: string[] = [];
    e.bus.on('weapon.bayonetBlocked', (ev) => refused.push(ev.reason));
    const hook = createTestHook(e);
    return { e, musket, hook, events, phases, melee, refused };
  }
  const mv = (e: Engine): MusketStateView => e.state().sections.musket as MusketStateView;
  /** Presses B, which takes effect on the next step. */
  const pressB = (e: Engine): void => void e.command('musket.press', 'bayonet');

  it('a role with no bayonet refuses the press; the melee press stays a butt stroke', () => {
    const { e, hook, refused, melee } = setup();
    hook.step(30);
    expect(mv(e).bayonet.available).toBe(false);
    pressB(e);
    hook.step(1);
    expect(refused).toEqual(['none']);
    expect(mv(e).bayonet.lastBlocked).toBe('none');
    hook.command('musket.melee');
    hook.step(1);
    expect(mv(e).melee.weapon).toBe('butt');
    expect(melee[0]).toEqual({ phase: 'swing', cancelledReload: false });
  });

  it('a rifle takes no bayonet even if the role lists one', () => {
    const { e, hook } = setup();
    hook.step(30);
    hook.musket.set({ item: 'long-rifle', bayonet: true });
    expect(mv(e).bayonet.available).toBe(false);
    pressB(e);
    hook.step(1);
    expect(mv(e).bayonet.phase).toBe('off');
  });

  it('B fixes it in 3 s, a melee press then thrusts (0.3 s lunge, 2 m, bayonet blow numbers)', () => {
    const { e, hook, musket, phases, melee } = setup();
    const layerCalls: Array<{ reach: number; weapon: string | undefined }> = [];
    const hits: MeleeHit[] = [];
    e.bus.on('weapon.meleeHit', (h) => hits.push(h));
    musket.addMeleeLayer({
      strike: (_x, _y, _z, _h, reach, weapon) => {
        layerCalls.push({ reach: reach.reach, weapon });
        return { target: 'g-foe', npc: 'g-foe#0', outcome: 'down', distance: 1.8 };
      },
    });
    hook.step(30);
    hook.musket.set({ bayonet: true });
    expect(mv(e).bayonet.available).toBe(true);
    pressB(e);
    hook.step(1);
    expect(mv(e).bayonet.phase).toBe('fixing');
    hook.step(Math.round(BAYONET_TUNING.fixSeconds / DT) + 2);
    expect(mv(e).bayonet.phase).toBe('fixed');
    expect(mv(e).bayonet.fixes).toBe(1);
    expect(phases).toEqual(['fixing', 'fixed']);
    expect(mv(e).melee.weapon).toBe('bayonet');

    hook.command('musket.melee');
    hook.step(1);
    expect(mv(e).melee.phase).toBe('windup');
    expect(melee[0]).toEqual({ phase: 'swing', cancelledReload: false, weapon: 'bayonet' });
    hook.step(17);
    expect(layerCalls).toEqual([{ reach: BAYONET_THRUST.reach, weapon: 'bayonet' }]);
    expect(hits).toHaveLength(1);
    expect(hits[0]!.weapon).toBe('bayonet');
    expect(mv(e).bayonet.thrusts).toBe(1);
    expect(melee[1]).toEqual({ phase: 'strike', cancelledReload: false, weapon: 'bayonet' });
    // The cycle: 0.8 s lunge and recovery, then 0.7 s before the next.
    hook.step(Math.round(0.8 / DT));
    expect(mv(e).melee.phase).toBe('idle');
    expect(mv(e).melee.ready).toBe(false);
    hook.step(Math.round(0.8 / DT));
    expect(mv(e).melee.ready).toBe(true);
  });

  it('fixing breaks off a reload and holds the piece; firing is allowed once fixed', () => {
    const { e, hook } = setup();
    hook.step(30);
    hook.musket.set({ bayonet: true, loaded: false, rounds: 5, misfireBase: 0 });
    hook.musket.reload();
    hook.step(150);
    expect(mv(e).phase).toBe('reload');
    pressB(e);
    hook.step(1);
    expect(mv(e).phase).toBe('idle');
    expect(mv(e).bayonet.phase).toBe('fixing');
    // A trigger or reload press during the drill does nothing.
    hook.musket.reload();
    hook.musket.fire();
    hook.step(5);
    expect(mv(e).phase).toBe('idle');
    expect(mv(e).shots).toBe(0);
    hook.step(Math.round(3.2 / DT));
    expect(mv(e).bayonet.phase).toBe('fixed');
    // Loaded and fixed, the piece still fires.
    hook.musket.set({ loaded: true, rounds: 5, misfireBase: 0 });
    hook.musket.aim(true);
    hook.step(70);
    hook.musket.fire();
    hook.step(30);
    expect(mv(e).shots).toBe(1);
    expect(mv(e).bayonet.phase).toBe('fixed');
  });

  it('a melee or a second B press while the drill runs is refused as busy', () => {
    const { e, hook, refused } = setup();
    hook.step(30);
    hook.musket.set({ bayonet: true });
    pressB(e);
    hook.step(5);
    pressB(e);
    hook.step(1);
    expect(refused).toEqual(['busy']);
    hook.command('musket.melee');
    hook.step(1);
    expect(mv(e).melee.lastBlocked).toBe('busy');
    expect(mv(e).melee.swings).toBe(0);
  });

  it('a sprint breaks the drill off and it goes back to off', () => {
    const { e, hook, phases } = setup();
    hook.step(30);
    hook.musket.set({ bayonet: true });
    pressB(e);
    hook.step(30);
    expect(mv(e).bayonet.phase).toBe('fixing');
    hook.input([{ steps: 60, move: [0, 1], hold: ['run'] }]);
    hook.step(60);
    expect(mv(e).bayonet.phase).toBe('off');
    expect(phases).toContain('off!');
  });

  it('B again unfixes it; the stroke is a butt stroke again after', () => {
    const { e, hook } = setup();
    hook.step(30);
    hook.musket.set({ bayonet: true, bayonetFixed: true });
    expect(mv(e).bayonet.phase).toBe('fixed');
    pressB(e);
    hook.step(Math.round(2.6 / DT));
    expect(mv(e).bayonet.phase).toBe('off');
    expect(mv(e).melee.weapon).toBe('butt');
    expect(mv(e).melee.reach).toBe(BUTT_TUNING.reach);
  });

  it('a role switch to one with no bayonet takes it off', () => {
    const { e, hook, phases } = setup();
    hook.step(30);
    hook.musket.set({ bayonet: true, bayonetFixed: true });
    hook.musket.set({ bayonet: false });
    hook.step(1);
    expect(mv(e).bayonet.phase).toBe('off');
    expect(mv(e).bayonet.available).toBe(false);
    expect(phases).toContain('off');
  });

  it('checkpoint keeps the bayonet; an old save has none and leaves the fitting alone', () => {
    const { e, hook, musket } = setup();
    hook.step(30);
    hook.musket.set({ bayonet: true, bayonetFixed: true });
    const save = musket.capture();
    expect(save.bayonet?.phase).toBe('fixed');
    hook.musket.set({ bayonetFixed: false });
    musket.restore(save);
    expect(mv(e).bayonet.phase).toBe('fixed');
    expect(mv(e).melee.weapon).toBe('bayonet');
    const old = { ...save } as Partial<typeof save>;
    delete old.bayonet;
    delete old.bayonetFitted;
    musket.restore(old as typeof save);
    expect(mv(e).bayonet.phase).toBe('off');
    expect(mv(e).bayonet.available).toBe(true);
  });

  it('scripted input can hold the bayonet action (B) for a playthrough', () => {
    const { e, hook } = setup();
    hook.step(30);
    hook.musket.set({ bayonet: true });
    hook.input([{ steps: 2, hold: ['bayonet'] }]);
    hook.step(5);
    expect(mv(e).bayonet.phase).toBe('fixing');
  });
});

// --- NPC bodies under a thrust ---------------------------------------------------------------

describe('NPC bodies under the player thrust', () => {
  const cues = (): PlayerCues => ({
    x: 0,
    y: 0,
    z: -500,
    speed: 0,
    crouched: false,
    seat: null,
    active: true,
  });
  function one(id: string, x: number): GroupDef {
    return {
      id,
      side: 'british',
      unit: 'Test',
      character: 'redcoat-line-infantry',
      loadout: [],
      count: 1,
      formation: 'line',
      spawn: { position: { x, y: 0, z: 0 }, headingDeg: 270 },
      behavior: 'line-hold',
      npc: { troop: 'unarmed' },
    } as GroupDef;
  }
  function world(n: number): NpcWorld {
    const m: MissionDef = sampleMission();
    delete m.role.mount;
    m.id = 'e24-test';
    m.environment = { startHour: 12, weather: 'clear', season: 'spring' };
    m.actors = [];
    m.groups = Array.from({ length: n }, (_, i) => one(`g-${i}`, 3 + i * 6));
    const w = new NpcWorld(m);
    w.step(DT, cues());
    return w;
  }

  it('the thrust reaches 2 m; the butt reach does not', () => {
    const w = world(1);
    const foe = w.agents[0]!;
    foe.st.x = 0;
    foe.st.z = -2.1;
    foe.st.y = 0;
    expect(w.combat.strikeByPlayer(0, 0, 0, 0, BUTT_TUNING, 'butt')).toBeNull();
    const hit = w.combat.strikeByPlayer(0, 0, 0, 0, BAYONET_THRUST, 'bayonet');
    expect(hit).not.toBeNull();
    expect(hit!.npc).toBe(foe.id);
  });

  it('over many men a thrust puts more down and kills more than the same number of butt blows', () => {
    const total = 300;
    const count = (weapon: 'butt' | 'bayonet'): { down: number; dead: number } => {
      const w = world(1);
      let down = 0;
      let dead = 0;
      for (let i = 0; i < total; i++) {
        const a: NpcAgent = w.agents[0]!;
        a.st.dead = false;
        a.st.down = false;
        a.st.drill = 'out';
        const outcome = w.combat.buttBlow(a, 'player', 0, 0, weapon);
        if (outcome === 'down' || outcome === 'dead' || outcome === 'wounded') down++;
        if (outcome === 'dead') dead++;
      }
      return { down, dead };
    };
    const butt = count('butt');
    const steel = count('bayonet');
    expect(steel.down).toBeGreaterThan(butt.down);
    expect(steel.dead).toBeGreaterThan(butt.dead);
    // Near the numbers: about 3 in 4 down, 4 in 10 of those dead.
    expect(steel.down / total).toBeGreaterThan(0.6);
    expect(steel.down / total).toBeLessThan(0.9);
    expect(steel.dead / steel.down).toBeLessThan(0.6);
  });
});

// --- first-person thrust ------------------------------------------------------------------------

describe('first-person bayonet from the musket', () => {
  function input(patch: Partial<FpFrameInput> = {}): FpFrameInput {
    return {
      phase: 'idle',
      stage: null,
      stageSeconds: 1,
      stageFraction: 0,
      aim: 0,
      makeReadySeconds: 0.9,
      raiseSeconds: 0.25,
      lockSeconds: 0.07,
      meleeProgress: 0,
      meleeSeconds: 0.8,
      stowed: false,
      ...patch,
    };
  }
  const run = (d: FpDriver, inp: FpFrameInput, seconds: number): void => {
    for (let i = 0; i < Math.round(seconds / DT); i++) d.update(inp, DT);
  };

  it('the musket decides the steel: mounted shows the guard, off lowers it', () => {
    const d = new FpDriver({ variant: 'charleville' });
    run(d, input({ bayonet: true }), 0.7);
    expect(d.bayonetFixed).toBe(true);
    expect(d.playback.base).toBe('fp_bayonet_guard');
    run(d, input({ bayonet: false }), 0.7);
    expect(d.bayonetFixed).toBe(false);
    expect(d.playback.base).toBe('fp_idle');
    // A piece with no bayonet in its parts never shows one.
    const m = new FpDriver({ variant: 'militia-musket' });
    run(m, input({ bayonet: true }), 0.7);
    expect(m.bayonetFixed).toBe(false);
  });

  it('a thrust scrubs fp_bayonet_thrust to the swing clock (the butt clip stays for a butt)', () => {
    const d = new FpDriver({ variant: 'charleville' });
    run(d, input({ bayonet: true }), 0.7);
    d.update(
      input({ bayonet: true, meleeProgress: 0.25, meleeSeconds: 0.8, meleeWeapon: 'bayonet' }),
      DT,
    );
    expect(d.playback.base).toBe('fp_bayonet_thrust');
    expect(d.playback.scrub).toBe(true);
    expect(d.playback.time).toBeCloseTo(0.25 * FP_CLIP_SECONDS.fp_bayonet_thrust!, 6);
    expect(d.playback.timeScale).toBeCloseTo(1, 6);
    d.update(
      input({ bayonet: true, meleeProgress: 0.8, meleeSeconds: 0.8, meleeWeapon: 'bayonet' }),
      DT,
    );
    expect(d.playback.time).toBeCloseTo(0.8 * FP_CLIP_SECONDS.fp_bayonet_thrust!, 6);
    // Back at the guard after the swing.
    run(d, input({ bayonet: true }), 0.7);
    expect(d.playback.base).toBe('fp_bayonet_guard');
    const b = new FpDriver({ variant: 'charleville' });
    b.update(input({ meleeProgress: 0.5, meleeWeapon: 'butt' }), DT);
    expect(b.playback.base).toBe('fp_butt_strike');
  });

  it('shouldering the piece wins over the guard', () => {
    const d = new FpDriver({ variant: 'charleville' });
    run(d, input({ bayonet: true }), 0.7);
    run(d, input({ bayonet: true, aim: 1 }), 0.7);
    expect(d.posture).toBe('aim');
    expect(d.playback.base).toBe('fp_aim');
  });
});
