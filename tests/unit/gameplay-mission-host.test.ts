import { describe, expect, it } from 'vitest';
import type { DebugControls } from '../../src/core/debug/registry';
import { Engine } from '../../src/core/engine';
import { parseFlags } from '../../src/core/flags';
import { installTestHook, type GameTestHook } from '../../src/core/test-hook';
import { registerMissionCommands } from '../../src/gameplay/mission/commands';
import { MissionHost } from '../../src/gameplay/mission/mission-host';
import type { MissionRuntimeState } from '../../src/missions/runtime-api';
import { sampleMission } from './fixtures/sample-mission';
import { stagedMission } from './fixtures/staged-mission';

function makeEngine(search = '?test=1'): Engine {
  return new Engine({ flags: parseFlags(search, () => 'seed-x'), scheduler: null });
}

function hooked(): { engine: Engine; game: GameTestHook } {
  const engine = makeEngine();
  registerMissionCommands(engine);
  const target: { __game?: GameTestHook } = {};
  const game = installTestHook(engine, target);
  return { engine, game };
}

/** A DebugControls that records labels and calls every getter once. */
function probeControls(labels: string[]): DebugControls {
  const c: DebugControls = {
    number: (label, get) => {
      labels.push(label);
      get();
    },
    toggle: (label, get) => {
      labels.push(label);
      get();
    },
    button: (label) => labels.push(label),
    text: (label, get) => {
      labels.push(label);
      get();
    },
    folder: (title) => {
      labels.push(`[${title}]`);
      return c;
    },
  };
  return c;
}

describe('mission host (engine adapter)', () => {
  it('runs the intro on sim time, then the clock, choices and bullet-time', () => {
    const engine = makeEngine();
    const host = new MissionHost(engine, sampleMission());
    host.start();
    engine.step(1);
    expect(host.stub?.pendingJobs[0]).toMatch(/^playCutscene c-intro/);
    engine.step(20 * 60 - 1); // the 20 s intro ends on step 1200
    expect(host.runtime.elapsedSeconds).toBe(0);
    engine.step(60);
    expect(host.runtime.elapsedSeconds).toBeCloseTo(1, 9);

    host.push({ type: 'enterZone', zone: 'z-road', who: 'player' });
    engine.step(1);
    expect(engine.time.choiceFrozen).toBe(true);
    expect(host.stub?.choice?.node).toBe('ch-patrol');
    const ended: unknown[] = [];
    engine.bus.on('mission.ended', (e) => ended.push(e));
    host.stub?.choose('ride');
    engine.step(1);
    host.stub?.choose('a');
    engine.step(1);
    expect(engine.time.choiceFrozen).toBe(false);
    expect(ended).toEqual([{ outcome: 'pass', kind: 'pass', grade: 'S' }]);
    const section = engine.state().sections['mission'] as { phase: string; outcome: string };
    expect(section).toMatchObject({ phase: 'ended', outcome: 'pass' });
    host.dispose();
  });

  it('does not tick while the game is paused', () => {
    const engine = makeEngine();
    const host = new MissionHost(engine, sampleMission(), { skipIntro: true });
    host.start();
    engine.step(60);
    engine.setPaused(true);
    engine.step(600);
    expect(host.runtime.elapsedSeconds).toBeCloseTo(1, 9);
    engine.setPaused(false);
    engine.step(60);
    expect(host.runtime.elapsedSeconds).toBeCloseTo(2, 9);
    host.dispose();
  });

  it('takes world facts from the bus one step after delivery', () => {
    const engine = makeEngine();
    const host = new MissionHost(engine, sampleMission(), { skipIntro: true });
    host.start();
    engine.bus.emit('mission.event', { type: 'playerDied' });
    engine.step(1); // the step runs, then the bus flushes into the runtime's queue
    expect(host.runtime.phase).toBe('play');
    engine.step(1);
    expect(host.runtime.result?.outcome).toBe('fail-death');
    host.dispose();
  });

  it('gives the same state whether a run is stepped one at a time or in chunks', () => {
    const play = (chunks: number[]): { state: MissionRuntimeState | null; calls: string[] } => {
      const { game } = hooked();
      game.mission.load(stagedMission());
      let n = 0;
      for (const c of chunks) {
        game.step(c);
        n += c;
        if (n === 1300) game.mission.inject({ type: 'interact', target: 'friend' });
        if (n === 1700) game.mission.inject({ type: 'enterZone', zone: 'z-green', who: 'player' });
      }
      return { state: game.mission.state(), calls: game.mission.calls() };
    };
    const ones = play(Array.from({ length: 4400 }, () => 1));
    const chunked = play([1300, 400, 2700]);
    expect(chunked.state).toEqual(ones.state);
    expect(chunked.calls).toEqual(ones.calls);
    expect(ones.state).toMatchObject({ stage: 'lexington', segment: 'main' });
    expect(ones.state?.flags).toMatchObject({ 'in-lex': true, scouting: true, scouted: true });
  });

  it('drives a branch, a checkpoint retry and the result through __game.mission', () => {
    const { game, engine } = hooked();
    expect(game.mission.state()).toBeNull();
    game.mission.load(sampleMission(), { skipIntro: true });
    game.step(1);
    game.mission.inject({ type: 'enterZone', zone: 'z-road', who: 'player' });
    game.step(1);
    expect(game.mission.choice()).toMatchObject({ node: 'ch-patrol', timer: 15, left: null });
    game.mission.choose('inform');
    game.step(1);
    expect(game.mission.result()).toMatchObject({ outcome: 'whatif-traitor', kind: 'whatif' });
    const cp = game.mission.lastCheckpoint();
    expect(cp?.checkpointId).toBe('cp-road');
    game.mission.restore(cp!);
    expect(engine.time.choiceFrozen).toBe(true);
    game.mission.choose('ride');
    game.step(1);
    game.mission.choose(null);
    game.step(1);
    expect(game.mission.result()).toMatchObject({ outcome: 'pass' });
    expect(game.mission.calls().some((c) => c.endsWith('restoreWorld'))).toBe(true);
    expect(game.mission.log().length).toBeGreaterThan(5);
    expect(() => game.mission.choose('a')).toThrow(/no choice/);
  });

  it('rejects a mission that fails validation', () => {
    const { game } = hooked();
    const bad = sampleMission();
    bad.objectives = bad.objectives.filter((o) => o.kind !== 'primary');
    expect(() => game.mission.load(bad)).toThrow(/primary objective/);
  });

  it('auto-hesitates on the real-time timer outside test mode', () => {
    const engine = makeEngine('');
    const host = new MissionHost(engine, sampleMission(), {
      skipIntro: true,
      choiceTimerSeconds: 0.5,
    });
    host.start();
    host.push({ type: 'enterZone', zone: 'z-road', who: 'player' });
    let now = 0;
    for (let i = 0; i < 5; i++) engine.frame((now += 16));
    expect(host.runtime.openChoice).toBe('ch-patrol');
    for (let i = 0; i < 60; i++) engine.frame((now += 16));
    expect(host.runtime.state().choices['ch-patrol']).toBeNull();
    host.dispose();
    expect(engine.time.choiceFrozen).toBe(false);
  });

  it('registers a debug panel that builds and goes away on dispose', () => {
    const engine = makeEngine();
    const host = new MissionHost(engine, sampleMission());
    host.start();
    const entry = engine.debug.entries().find(([name]) => name === 'Mission');
    expect(entry).toBeDefined();
    const labels: string[] = [];
    entry![1](probeControls(labels));
    expect(labels).toEqual(
      expect.arrayContaining(['phase', 'clock s', '[State]', 'flags', 'timers', '[Last 20]', '20']),
    );
    host.dispose();
    expect(engine.debug.entries().some(([name]) => name === 'Mission')).toBe(false);
    expect(engine.state().sections['mission']).toBeUndefined();
  });

  it('answers mission.npcReady as soon as a mission is loaded, before the NPC chunk', async () => {
    const { engine } = hooked();
    expect(engine.command('mission.npcReady')).toBeNull(); // nothing loaded
    engine.command('mission.load', sampleMission(), { skipIntro: true });
    // The npc command is not there yet: the wait still ends with the crowd's own answer.
    const ready = engine.command('mission.npcReady', 2000) as Promise<unknown>;
    expect(await ready).toEqual({ dressed: 0, waiting: 0, timedOut: false });
    engine.command('mission.unload');
    expect(engine.command('mission.npcReady')).toBeNull();
  });
});
