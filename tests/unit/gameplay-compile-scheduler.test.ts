import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { compileScheduler } from '../../src/gameplay/npc/dress-attach';

describe('crowd shader warm-up scheduler (E-12c)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('runs one compile for a burst of pokes, after the quiet time', async () => {
    const compile = vi.fn(() => Promise.resolve());
    const s = compileScheduler(compile);
    for (let i = 0; i < 14; i++) {
      s.poke();
      await vi.advanceTimersByTimeAsync(16);
    }
    expect(compile).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(compile).toHaveBeenCalledTimes(1);
    expect(s.runs).toBe(1);
  });

  it('never overlaps runs and re-runs once when men arrive during one', async () => {
    let release!: () => void;
    const compile = vi.fn(
      () =>
        new Promise<void>((res) => {
          release = res;
        }),
    );
    const s = compileScheduler(compile);
    s.poke();
    await vi.advanceTimersByTimeAsync(200);
    expect(compile).toHaveBeenCalledTimes(1);
    s.poke();
    s.poke();
    await vi.advanceTimersByTimeAsync(200);
    expect(compile).toHaveBeenCalledTimes(1); // still running: marked dirty, not started
    release();
    await vi.advanceTimersByTimeAsync(10);
    await vi.advanceTimersByTimeAsync(200);
    expect(compile).toHaveBeenCalledTimes(2);
    release();
    await vi.advanceTimersByTimeAsync(500);
    expect(compile).toHaveBeenCalledTimes(2);
  });

  it('survives a failing compile and stops after dispose', async () => {
    const compile = vi.fn(() => Promise.reject(new Error('lost device')));
    const s = compileScheduler(compile);
    s.poke();
    await vi.advanceTimersByTimeAsync(300);
    expect(compile).toHaveBeenCalledTimes(1);
    s.poke();
    s.dispose();
    await vi.advanceTimersByTimeAsync(500);
    expect(compile).toHaveBeenCalledTimes(1);
  });
});
