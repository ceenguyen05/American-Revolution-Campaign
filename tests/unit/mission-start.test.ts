/**
 * UI-10: a failed mission start is never silent. The guard runs over injected steps (no DOM, no
 * renderer): any failure is logged, the loading screen comes down, the title menu comes back and a
 * notice with a Retry goes up. The notice's wording is checked as data.
 */
import { describe, expect, it } from 'vitest';
import { startGuarded, type StartSteps } from '../../src/app/mission-start';
import {
  START_FAILED_HINT,
  START_FAILED_TEXT,
  START_FAILED_TITLE,
} from '../../src/ui/front/start-failed';

interface Fake {
  steps: StartSteps<{ id: string }>;
  events: string[];
  logs: string[];
  retries: Array<[string, boolean]>;
  /** Presses Retry on the notice, if one was shown. */
  pressRetry(): void;
  noticeShown(): boolean;
}

const fake = (over: Partial<StartSteps<{ id: string }>> = {}): Fake => {
  const events: string[] = [];
  const logs: string[] = [];
  const retries: Array<[string, boolean]> = [];
  let retry: (() => void) | null = null;
  const steps: StartSteps<{ id: string }> = {
    prepare: async (id) => {
      events.push('prepare');
      return { id };
    },
    showLoading: async () => {
      events.push('loading up');
      return {
        finish: async () => {
          events.push('loading down');
        },
      };
    },
    boot: async () => {
      events.push('boot');
    },
    recover: () => {
      events.push('menu');
    },
    notify: (r) => {
      events.push('notice');
      retry = r;
    },
    retry: (id, resume) => {
      retries.push([id, resume]);
    },
    log: (message, error) => {
      logs.push(`${message} ${String((error as Error)?.message ?? error)}`);
    },
    ...over,
  };
  return {
    steps,
    events,
    logs,
    retries,
    pressRetry: () => retry?.(),
    noticeShown: () => retry !== null,
  };
};

describe('startGuarded', () => {
  it('runs the steps in order and shows nothing when the mission starts', async () => {
    const f = fake();
    const result = await startGuarded('a1-test', false, f.steps);
    expect(result).toEqual({ ok: true });
    expect(f.events).toEqual(['prepare', 'loading up', 'boot', 'loading down']);
    expect(f.logs).toEqual([]);
    expect(f.noticeShown()).toBe(false);
  });

  it('E-24: the held mission clock is released right after the loading screen comes down', async () => {
    const events: string[] = [];
    const f = fake({
      reveal: () => {
        events.push('reveal');
      },
    });
    const inner = f.steps.showLoading;
    f.steps.showLoading = async (def) => {
      const loading = await inner(def);
      return {
        finish: async () => {
          await loading.finish();
          events.push('after finish');
        },
      };
    };
    const result = await startGuarded('a1-test', false, f.steps);
    expect(result).toEqual({ ok: true });
    expect(f.events).toEqual(['prepare', 'loading up', 'boot', 'loading down']);
    expect(events).toEqual(['after finish', 'reveal']);
  });

  it('E-24: a failing reveal is logged and the start still succeeds; no reveal after a failed boot', async () => {
    const f = fake({
      reveal: () => {
        throw new Error('no host');
      },
    });
    expect(await startGuarded('a1-test', false, f.steps)).toEqual({ ok: true });
    expect(f.logs.join(' ')).toContain('could not be released');
    let revealed = false;
    const g = fake({
      boot: async () => {
        throw new Error('boom');
      },
      reveal: () => {
        revealed = true;
      },
    });
    expect((await startGuarded('a1-test', false, g.steps)).ok).toBe(false);
    expect(revealed).toBe(false);
  });

  it('a rejected boot is logged, takes the loading screen down, returns to the menu and shows the notice', async () => {
    const f = fake({
      boot: async () => {
        throw new Error('scene failed');
      },
    });
    const result = await startGuarded('a1-test', true, f.steps);
    expect(result.ok).toBe(false);
    expect(f.events).toEqual(['prepare', 'loading up', 'loading down', 'menu', 'notice']);
    expect(f.logs).toHaveLength(1);
    expect(f.logs[0]).toContain('scene failed');
    // Retry starts the same mission again, with the same resume choice.
    f.pressRetry();
    expect(f.retries).toEqual([['a1-test', true]]);
  });

  it('missing mission data fails before any loading screen and still lands on the menu', async () => {
    const f = fake({
      prepare: async (id) => {
        throw new Error(`no mission data for ${id}`);
      },
    });
    const result = await startGuarded('zz', false, f.steps);
    expect(result.ok).toBe(false);
    expect(f.events).toEqual(['menu', 'notice']);
  });

  it('a throw while the loading screen goes up is caught', async () => {
    const f = fake({
      showLoading: async () => {
        throw new Error('chunk missing');
      },
    });
    expect((await startGuarded('a1-test', false, f.steps)).ok).toBe(false);
    expect(f.events).toEqual(['prepare', 'menu', 'notice']);
  });

  it('never rejects, even when recover, the loading screen and the notice all fail', async () => {
    const f = fake({
      boot: async () => {
        throw new Error('first');
      },
      showLoading: async () => ({
        finish: async () => {
          throw new Error('finish');
        },
      }),
      recover: () => {
        throw new Error('menu');
      },
      notify: () => {
        throw new Error('notice');
      },
    });
    const result = await startGuarded('a1-test', false, f.steps);
    expect(result.ok).toBe(false);
    expect(f.logs).toHaveLength(4);
  });

  it('a loading screen that will not come down after a good start is only logged', async () => {
    const f = fake({
      showLoading: async () => ({
        finish: async () => {
          throw new Error('finish');
        },
      }),
    });
    expect(await startGuarded('a1-test', false, f.steps)).toEqual({ ok: true });
    expect(f.logs).toHaveLength(1);
    expect(f.noticeShown()).toBe(false);
  });
});

describe('start failed notice wording', () => {
  it('is plain, human-written and free of tool names, jargon and emoji', () => {
    const text = [START_FAILED_TITLE, START_FAILED_TEXT, START_FAILED_HINT].join(' ');
    expect(START_FAILED_TEXT).toBe('The mission could not start. Please try again.');
    for (const word of ['claude', 'anthropic', 'opengame', 'exception', 'undefined', 'error'])
      expect(text.toLowerCase()).not.toContain(word);
    expect(/\p{Extended_Pictographic}/u.test(text)).toBe(false);
    expect(text).not.toContain('—');
  });
});

describe('ART-26: the pack fetch behind the loading screen', () => {
  it('runs after the loading screen is up and before the boot', async () => {
    const f = fake({
      fetchPacks: async () => {
        f.events.push('packs');
      },
    });
    expect(await startGuarded('a4-lexington-green', false, f.steps)).toEqual({ ok: true });
    expect(f.events.slice(0, 4)).toEqual(['prepare', 'loading up', 'packs', 'boot']);
  });

  it('a failed or late fetch is logged and the mission starts anyway', async () => {
    const f = fake({
      fetchPacks: async () => {
        throw new Error('offline');
      },
    });
    expect(await startGuarded('a4-lexington-green', false, f.steps)).toEqual({ ok: true });
    expect(f.events).toContain('boot');
    expect(f.events).not.toContain('notice');
    expect(
      f.logs.some((l) => l.includes('packs were not all fetched') && l.includes('offline')),
    ).toBe(true);
  });
});

describe("ART-26: the mission's own cast is required, not stood in for", () => {
  it('a fatal fetch error is a failed start with the notice and Retry; the boot never runs', async () => {
    const f = fake({
      fetchPacks: async () => {
        throw Object.assign(new Error("The mission's characters are not downloaded yet (cast)."), {
          fatal: true,
        });
      },
    });
    const r = await startGuarded('a1-the-walk', false, f.steps);
    expect(r.ok).toBe(false);
    expect(f.events).not.toContain('boot');
    expect(f.noticeShown()).toBe(true);
    f.pressRetry();
    expect(f.retries).toEqual([['a1-the-walk', false]]);
  });
});
