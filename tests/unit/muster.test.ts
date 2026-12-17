/**
 * UI-13: the loading screen waits for the dressed crowd. The wait runs over injected steps (no DOM,
 * no renderer, a fake timer): it shows an honest status line, resolves with the crowd, and a
 * timeout, a rejection or a missing system never blocks the mission.
 */
import { describe, expect, it } from 'vitest';
import { startGuarded, type StartSteps } from '../../src/app/mission-start';
import {
  awaitMuster,
  crowdReadiness,
  MUSTER_STATUS,
  musterTimeoutFrom,
  type MusterInfo,
  type MusterSteps,
} from '../../src/app/muster';

interface Timers {
  fire(): void;
  pending(): number;
  setTimer: NonNullable<MusterSteps['setTimer']>;
  clearTimer: NonNullable<MusterSteps['clearTimer']>;
  delays: number[];
}

const timers = (): Timers => {
  const live = new Map<number, () => void>();
  const delays: number[] = [];
  let next = 1;
  return {
    delays,
    fire: () => {
      for (const [id, fn] of [...live]) {
        live.delete(id);
        fn();
      }
    },
    pending: () => live.size,
    setTimer: (fn, ms) => {
      delays.push(ms);
      live.set(next, fn);
      return next++;
    },
    clearTimer: (h) => void live.delete(h as number),
  };
};

const deferred = <T>(): {
  promise: Promise<T>;
  resolve(v: T): void;
  reject(e: unknown): void;
} => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
};

const flush = async (): Promise<void> => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

describe('awaitMuster', () => {
  it('skips at once when there is no crowd', async () => {
    const statuses: string[] = [];
    const out = await awaitMuster({
      ready: null,
      setStatus: (t) => statuses.push(t),
      log: () => {},
    });
    expect(out).toBe('skipped');
    expect(statuses).toEqual([]);
  });

  it('shows the status, waits for the crowd and clears its timer', async () => {
    const t = timers();
    const statuses: string[] = [];
    const wait = deferred<MusterInfo>();
    let settled = false;
    const run = awaitMuster({
      ready: () => wait.promise,
      setStatus: (s) => statuses.push(s),
      log: () => {},
      setTimer: t.setTimer,
      clearTimer: t.clearTimer,
    }).then((o) => {
      settled = true;
      return o;
    });
    await flush();
    expect(statuses).toEqual([MUSTER_STATUS]);
    expect(settled).toBe(false);
    wait.resolve({ dressed: 79, waiting: 0, timedOut: false });
    expect(await run).toBe('ready');
    expect(t.pending()).toBe(0);
  });

  it('passes no timeout by default, and the override when given', async () => {
    const seen: Array<number | undefined> = [];
    const base = {
      setStatus: () => {},
      log: () => {},
      ready: async (ms?: number) => {
        seen.push(ms);
        return { timedOut: false };
      },
    };
    await awaitMuster(base);
    await awaitMuster({ ...base, timeoutMs: 1500 });
    expect(seen).toEqual([undefined, 1500]);
  });

  it('an engine timeout is logged and the mission goes on', async () => {
    const logs: string[] = [];
    const out = await awaitMuster({
      ready: async () => ({ dressed: 60, waiting: 19, timedOut: true }),
      setStatus: () => {},
      log: (m) => logs.push(m),
    });
    expect(out).toBe('timed-out');
    expect(logs).toHaveLength(1);
  });

  it('a wait that never answers is cut off by its own guard', async () => {
    const t = timers();
    const logs: string[] = [];
    const run = awaitMuster({
      ready: () => new Promise<never>(() => {}),
      setStatus: () => {},
      log: (m) => logs.push(m),
      setTimer: t.setTimer,
      clearTimer: t.clearTimer,
    });
    await flush();
    expect(t.pending()).toBe(1);
    // The guard is the engine's 20 s plus a margin.
    expect(t.delays[0]).toBeGreaterThan(20_000);
    t.fire();
    expect(await run).toBe('timed-out');
    expect(logs).toHaveLength(1);
  });

  it('the guard follows an overridden wait', async () => {
    const t = timers();
    const run = awaitMuster({
      ready: () => new Promise<never>(() => {}),
      setStatus: () => {},
      log: () => {},
      timeoutMs: 1500,
      setTimer: t.setTimer,
      clearTimer: t.clearTimer,
    });
    await flush();
    expect(t.delays[0]).toBeGreaterThanOrEqual(1500);
    expect(t.delays[0]).toBeLessThan(10_000);
    t.fire();
    expect(await run).toBe('timed-out');
  });

  it('a rejection is logged and never thrown', async () => {
    const logs: unknown[] = [];
    const out = await awaitMuster({
      ready: () => Promise.reject(new Error('no frames')),
      setStatus: () => {},
      log: (_m, detail) => logs.push(detail),
    });
    expect(out).toBe('failed');
    expect(String((logs[0] as Error).message)).toBe('no frames');
  });

  it('a throw while starting the wait is logged and never thrown', async () => {
    const out = await awaitMuster({
      ready: () => {
        throw new Error('no such command');
      },
      setStatus: () => {},
      log: () => {},
    });
    expect(out).toBe('failed');
  });

  it('a late rejection after the guard fired does not surface', async () => {
    const t = timers();
    const wait = deferred<MusterInfo>();
    const run = awaitMuster({
      ready: () => wait.promise,
      setStatus: () => {},
      log: () => {},
      setTimer: t.setTimer,
      clearTimer: t.clearTimer,
    });
    await flush();
    t.fire();
    expect(await run).toBe('timed-out');
    wait.reject(new Error('late'));
    await flush();
  });

  it('the status wording is plain, human-written and free of tool names and emoji', () => {
    expect(MUSTER_STATUS).toBe('Mustering the men');
    for (const word of ['claude', 'anthropic', 'opengame', 'error', 'shader', 'compile'])
      expect(MUSTER_STATUS.toLowerCase()).not.toContain(word);
    expect(/\p{Extended_Pictographic}/u.test(MUSTER_STATUS)).toBe(false);
    expect(MUSTER_STATUS).not.toContain('—');
  });
});

describe('musterTimeoutFrom', () => {
  it('reads a bounded number and ignores the rest', () => {
    expect(musterTimeoutFrom('')).toBeUndefined();
    expect(musterTimeoutFrom('?musterTimeout=1500')).toBe(1500);
    expect(musterTimeoutFrom('?musterTimeout=999999')).toBe(60_000);
    expect(musterTimeoutFrom('?musterTimeout=abc')).toBeUndefined();
    expect(musterTimeoutFrom('?musterTimeout=-5')).toBeUndefined();
  });
});

describe('crowdReadiness', () => {
  const engineWith = (
    commands: Record<string, (...a: unknown[]) => unknown>,
    test = false,
  ): Parameters<typeof crowdReadiness>[0] =>
    ({
      flags: { test },
      hasCommand: (n: string) => n in commands,
      command: (n: string, ...a: unknown[]) => commands[n]!(...a),
    }) as unknown as Parameters<typeof crowdReadiness>[0];

  it('is null without an npc system', () => {
    expect(crowdReadiness(engineWith({}))).toBeNull();
  });

  it('asks the loaded mission first, so a crowd still loading is waited for', async () => {
    const calls: unknown[][] = [];
    const ready = crowdReadiness(
      engineWith({
        // No `npc` command yet: the chunk has not attached.
        'mission.npcReady': (...a) => {
          calls.push(a);
          return Promise.resolve({ dressed: 3, timedOut: false });
        },
      }),
    )!;
    expect(await ready(2000)).toEqual({ dressed: 3, timedOut: false });
    expect(calls).toEqual([[2000]]);
  });

  it('asks the npc command for its ready op, with the timeout only when given', async () => {
    const calls: unknown[][] = [];
    const ready = crowdReadiness(
      engineWith({
        npc: (...a) => {
          calls.push(a);
          return Promise.resolve({ timedOut: false });
        },
      }),
    )!;
    await ready();
    await ready(2000);
    expect(calls).toEqual([['ready'], ['ready', 2000]]);
  });
});

describe('startGuarded with the muster step', () => {
  interface Def {
    id: string;
  }
  const make = (
    over: Partial<StartSteps<Def>> = {},
  ): { steps: StartSteps<Def>; events: string[]; logs: string[] } => {
    const events: string[] = [];
    const logs: string[] = [];
    const steps: StartSteps<Def> = {
      prepare: async (id) => ({ id }),
      showLoading: async () => ({
        finish: async () => {
          events.push('loading down');
        },
        setStatus: (t) => events.push(`status ${t}`),
      }),
      boot: async () => {
        events.push('boot');
      },
      muster: async (_d, loading) => {
        loading.setStatus?.(MUSTER_STATUS);
        events.push('muster');
      },
      recover: () => {
        events.push('menu');
      },
      notify: () => {
        events.push('notice');
      },
      retry: () => {},
      log: (m) => logs.push(m),
      ...over,
    };
    return { steps, events, logs };
  };

  it('musters after the boot and before the loading screen comes down', async () => {
    const f = make();
    expect(await startGuarded('a', false, f.steps)).toEqual({ ok: true });
    expect(f.events).toEqual(['boot', `status ${MUSTER_STATUS}`, 'muster', 'loading down']);
  });

  it('holds the reveal until the wait resolves', async () => {
    const wait = deferred<void>();
    const f = make({ muster: () => wait.promise });
    let done = false;
    const run = startGuarded('a', false, f.steps).then((r) => {
      done = true;
      return r;
    });
    await flush();
    expect(done).toBe(false);
    expect(f.events).not.toContain('loading down');
    wait.resolve();
    expect(await run).toEqual({ ok: true });
    expect(f.events).toContain('loading down');
  });

  it('a rejected muster is logged and the mission is revealed anyway, with no notice', async () => {
    const f = make({
      muster: async () => {
        throw new Error('stalled');
      },
    });
    expect(await startGuarded('a', false, f.steps)).toEqual({ ok: true });
    expect(f.events).toEqual(['boot', 'loading down']);
    expect(f.logs).toHaveLength(1);
  });

  it('is not run after a failed boot', async () => {
    const f = make({
      boot: async () => {
        throw new Error('scene');
      },
    });
    expect((await startGuarded('a', false, f.steps)).ok).toBe(false);
    expect(f.events).not.toContain('muster');
  });
});
