import { describe, expect, it, vi } from 'vitest';
import { DebugRegistry } from '../../src/core/debug/registry';
import { Engine } from '../../src/core/engine';
import { parseFlags } from '../../src/core/flags';
import { FIXED_DT } from '../../src/core/loop';
import { MAX_STEPS_PER_CALL, installTestHook } from '../../src/core/test-hook';
import { CHOICE_FREEZE_SCALE } from '../../src/core/time';

const fixedSeed = (): string => 'seed-x';

function makeEngine(search: string): Engine {
  return new Engine({ flags: parseFlags(search, fixedSeed), scheduler: null });
}

/** Drives n frames at a given frame time in ms. */
function run(engine: Engine, frames: number, frameMs: number, startMs = 0): number {
  let now = startMs;
  for (let i = 0; i < frames; i++) {
    engine.frame(now);
    now += frameMs;
  }
  return now;
}

describe('parseFlags', () => {
  it('reads the URL switches', () => {
    expect(parseFlags('', fixedSeed)).toEqual({
      debug: false,
      test: false,
      autostep: false,
      seed: 'seed-x',
      renderer: 'auto',
      preset: null,
      scene: null,
      perf: false,
    });
    expect(parseFlags('?debug', fixedSeed).debug).toBe(true);
    expect(parseFlags('?debug=0', fixedSeed).debug).toBe(false);
    expect(parseFlags('?test=1', fixedSeed)).toMatchObject({
      debug: false,
      test: true,
      autostep: false,
      seed: '1',
    });
    expect(parseFlags('?test=1&seed=42&autostep=1', fixedSeed)).toMatchObject({
      seed: '42',
      autostep: true,
    });
    // autostep only means something in test mode.
    expect(parseFlags('?autostep=1', fixedSeed).autostep).toBe(false);
  });

  it('reads the renderer, preset, scene and perf switches', () => {
    expect(parseFlags('?renderer=webgl2', fixedSeed).renderer).toBe('webgl2');
    expect(parseFlags('?renderer=WebGL', fixedSeed).renderer).toBe('webgl2');
    expect(parseFlags('?renderer=webgpu', fixedSeed).renderer).toBe('webgpu');
    expect(parseFlags('?renderer=vulkan', fixedSeed).renderer).toBe('auto');
    expect(parseFlags('?preset=Medium', fixedSeed).preset).toBe('medium');
    expect(parseFlags('?preset=extreme', fixedSeed).preset).toBeNull();
    expect(parseFlags('?scene=test', fixedSeed).scene).toBe('test');
    expect(parseFlags('?scene=../etc', fixedSeed).scene).toBeNull();
    expect(parseFlags('?perf', fixedSeed).perf).toBe(true);
  });
});

describe('Engine', () => {
  it('steps from wall time at 60 Hz in normal play', () => {
    const engine = makeEngine('');
    run(engine, 61, 1000 / 60); // the first frame only sets the clock
    expect(engine.loop.totalSteps).toBe(60);
    expect(engine.state().simSeconds).toBeCloseTo(1, 9);
  });

  it('runs step systems in the order added, with FIXED_DT', () => {
    const engine = makeEngine('');
    const order: string[] = [];
    engine.addStepSystem('a', (_w, dt) => order.push(`a:${dt}`));
    const removeB = engine.addStepSystem('b', () => order.push('b'));
    engine.step(1);
    removeB();
    engine.step(1);
    expect(order).toEqual([`a:${FIXED_DT}`, 'b', `a:${FIXED_DT}`]);
  });

  it('frame systems get the interpolation alpha', () => {
    const engine = makeEngine('');
    const alphas: number[] = [];
    engine.addFrameSystem('probe', (alpha) => alphas.push(alpha));
    engine.frame(0);
    engine.frame(FIXED_DT * 1000 * 1.5);
    expect(alphas[1]).toBeCloseTo(0.5, 6);
  });

  it('the choice freeze slows sim steps while real time keeps going, and emits events', () => {
    const engine = makeEngine('');
    const events: boolean[] = [];
    engine.bus.on('time.choiceFreeze', (p) => events.push(p.active));
    engine.frame(0);
    engine.setChoiceFreeze(true);
    const now = run(engine, 60, 1000 / 60, 1000 / 60); // 1 s real time
    const frozenSteps = engine.loop.totalSteps;
    expect(engine.time.simScale).toBe(CHOICE_FREEZE_SCALE);
    // Eased in over 0.35 s, then 0.05x: far fewer than 60 steps.
    expect(frozenSteps).toBeGreaterThan(3);
    expect(frozenSteps).toBeLessThan(20);
    expect(engine.state().realSeconds).toBeCloseTo(1, 6);
    engine.setChoiceFreeze(false);
    run(engine, 60, 1000 / 60, now);
    expect(engine.time.simScale).toBe(1);
    expect(events).toEqual([true, false]);
  });

  it('pausing stops steps', () => {
    const engine = makeEngine('');
    engine.frame(0);
    engine.setPaused(true);
    run(engine, 30, 1000 / 60, 1000 / 60);
    expect(engine.loop.totalSteps).toBe(0);
  });

  it('test mode never steps on its own; step(n) is exact and deterministic', () => {
    const engine = makeEngine('?test=1');
    run(engine, 120, 1000 / 60);
    expect(engine.loop.totalSteps).toBe(0);
    expect(engine.step(120)).toBe(120);
    const s = engine.state();
    expect(s.steps).toBe(120);
    expect(s.simSeconds).toBeCloseTo(2, 9);
    expect(s.test).toBe(true);
    expect(s.seed).toBe('1');
  });

  it('autostep advances one step per frame regardless of frame time', () => {
    const engine = makeEngine('?test=1&autostep=1');
    run(engine, 10, 100); // slow frames
    expect(engine.loop.totalSteps).toBe(10);
  });

  it('ready() waits for the first frame and every gate', async () => {
    const engine = makeEngine('');
    let release: () => void = () => {};
    engine.addReadyGate(new Promise<void>((r) => (release = r)));
    const spy = vi.fn();
    const ready = engine.ready().then(spy);
    engine.frame(0);
    await Promise.resolve();
    expect(spy).not.toHaveBeenCalled();
    expect(engine.isReady).toBe(false);
    release();
    await ready;
    expect(spy).toHaveBeenCalled();
    expect(engine.isReady).toBe(true);
  });

  it('emits engine.ready once on the first frame and flushes events per frame', () => {
    const engine = makeEngine('?test=1&seed=abc');
    const seen = vi.fn();
    engine.bus.on('engine.ready', seen);
    engine.frame(0);
    engine.frame(16);
    expect(seen).toHaveBeenCalledTimes(1);
    expect(seen).toHaveBeenCalledWith({ seed: 'abc', test: true });
  });

  it('state() includes named sections', () => {
    const engine = makeEngine('');
    const remove = engine.addStateSection('mission', () => ({ id: 'toy' }));
    expect(engine.state().sections).toEqual({ mission: { id: 'toy' } });
    remove();
    expect(engine.state().sections).toEqual({});
  });

  it('registers the core debug panels', () => {
    const engine = makeEngine('');
    expect(engine.debug.entries().map(([name]) => name)).toEqual([
      'Loop',
      'Time',
      'Events',
      'World',
    ]);
  });
});

describe('test hook', () => {
  it('installs ready/step/state on the target', async () => {
    const engine = makeEngine('?test=1&seed=42');
    const target: { __game?: ReturnType<typeof installTestHook> } = {};
    installTestHook(engine, target);
    const hook = target.__game!;
    engine.frame(0);
    await hook.ready();
    expect(hook.state().steps).toBe(0);
    const s = hook.step(30);
    expect(s.steps).toBe(30);
    expect(s.seed).toBe('42');
    expect(hook.version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('rejects bad step counts', () => {
    const engine = makeEngine('?test=1');
    const hook = installTestHook(engine, {});
    expect(() => hook.step(-1)).toThrow(RangeError);
    expect(() => hook.step(1.5)).toThrow(RangeError);
    expect(() => hook.step(MAX_STEPS_PER_CALL + 1)).toThrow(RangeError);
  });
});

describe('DebugRegistry', () => {
  it('registers, replaces and unregisters panels and notifies listeners', () => {
    const reg = new DebugRegistry();
    const changes = vi.fn();
    reg.onChange(changes);
    const b1 = (): void => {};
    const b2 = (): void => {};
    const off1 = reg.register('Physics', b1);
    reg.register('Physics', b2);
    expect(reg.size).toBe(1);
    off1(); // stale remover does nothing
    expect(reg.size).toBe(1);
    expect(reg.entries()[0]?.[1]).toBe(b2);
    expect(changes).toHaveBeenCalledTimes(2);
  });
});
