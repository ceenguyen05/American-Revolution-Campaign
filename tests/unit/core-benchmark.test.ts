import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BENCH_BUDGET_FORCED_MS,
  BENCH_BUDGET_MS,
  BENCH_MAX_ATTEMPTS,
  BENCH_MIN_SAMPLES,
  INTEGRATED_SCORE_PENALTY,
  failedRun,
  needsBenchmark,
  parseBenchMode,
  planBenchmark,
  recordFromRun,
  recordFromSkip,
  runBounded,
  scoreRun,
  summarizeSamples,
  type BenchRun,
  type BenchRunner,
  type BenchmarkRecord,
  type PlanInput,
} from '../../src/core/capabilities/benchmark';
import { GraphicsService, startGraphics } from '../../src/core/capabilities/graphics';
import { pickGraphics } from '../../src/core/capabilities/picker';
import type { CapabilityReport } from '../../src/core/capabilities/report';
import { Engine } from '../../src/core/engine';
import { parseFlags } from '../../src/core/flags';
import {
  MemoryGraphicsSettingsStore,
  sanitizeGraphicsSettings,
} from '../../src/core/settings/graphics-settings';

const UHD620 =
  'ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)';
const IRIS_XE = 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x00009A49) Direct3D11, D3D11)';
const RTX3060 =
  'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002503) Direct3D11 vs_5_0 ps_5_0, D3D11)';
const SWIFTSHADER =
  'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)';

function report(
  renderer = UHD620,
  patch: Partial<CapabilityReport> = {},
  gpu: { vendor: string; architecture: string } = { vendor: 'intel', architecture: 'gen-9' },
): CapabilityReport {
  return {
    webgpu: {
      ...gpu,
      device: '',
      description: '',
      isFallbackAdapter: false,
      maxTextureDimension2D: 16384,
      features: [],
    },
    webgl2: {
      renderer,
      vendor: '',
      unmasked: true,
      maxTextureSize: 16384,
      floatRenderTargets: true,
    },
    wasmSimd: true,
    cpuCores: 8,
    deviceMemoryGB: 8,
    screen: { width: 1920, height: 1080, dpr: 1 },
    browser: { name: 'chrome', major: 158 },
    pointerLock: true,
    coarsePointerOnly: false,
    indexedDB: true,
    probeMs: 5,
    ...patch,
  };
}

const rtx = (): CapabilityReport =>
  report(RTX3060, {}, { vendor: 'nvidia', architecture: 'ampere' });

/** `n` frames around `ms`, with a little deterministic jitter. */
function frames(ms: number, n = 20): number[] {
  return Array.from({ length: n }, (_, i) => ms * (1 + ((i % 5) - 2) * 0.01));
}

function run(patch: Partial<BenchRun> = {}): BenchRun {
  return {
    status: 'ok',
    backend: 'webgl2',
    method: 'timestamp',
    samplesMs: frames(12),
    initMs: 30,
    compileMs: 500,
    totalMs: 1000,
    message: '',
    ...patch,
  };
}

function plan(patch: Partial<PlanInput> = {}): ReturnType<typeof planBenchmark> {
  const rep = patch.report ?? report();
  return planBenchmark({
    report: rep,
    rec: pickGraphics(rep),
    test: false,
    urlPreset: null,
    mode: 'auto',
    forced: false,
    visible: true,
    ...patch,
  });
}

afterEach(() => {
  vi.useRealTimers();
});

describe('summarizeSamples', () => {
  it('takes the median and drops unusable samples', () => {
    const s = summarizeSamples([3, 1, 2, Number.NaN, -4, 0, Number.POSITIVE_INFINITY]);
    expect(s.n).toBe(3);
    expect(s.medianMs).toBe(2);
  });

  it('flags a spread above the noise limit', () => {
    expect(summarizeSamples(frames(10)).noisy).toBe(false);
    const spiky = [...frames(10, 18), 400, 500];
    const s = summarizeSamples(spiky);
    expect(s.noisy).toBe(true);
    expect(s.medianMs).toBeCloseTo(10, 0);
  });

  it('is empty-safe', () => {
    expect(summarizeSamples([]).n).toBe(0);
    expect(Number.isNaN(summarizeSamples([]).medianMs)).toBe(true);
  });
});

describe('scoreRun', () => {
  it('scores integrated GPUs 25 % slower than measured', () => {
    const s = scoreRun(run({ samplesMs: frames(4) }), 'igpu-legacy');
    expect(s.rawMs).toBeCloseTo(4, 1);
    expect(s.scoreMs).toBeCloseTo(4 * INTEGRATED_SCORE_PENALTY, 1);
  });

  it('leaves discrete GPUs as measured', () => {
    expect(scoreRun(run({ samplesMs: frames(1) }), 'dgpu-mid').scoreMs).toBeCloseTo(1, 1);
  });

  it('a noisy run scores at its p75, never at a lucky median', () => {
    const spiky = [...frames(4, 16), 30, 30, 30, 30];
    const clean = scoreRun(run({ samplesMs: frames(4, 20) }), 'dgpu-mid').scoreMs as number;
    const noisy = scoreRun(run({ samplesMs: spiky }), 'dgpu-mid');
    expect(noisy.note).toMatch(/noisy/);
    expect(noisy.scoreMs as number).toBeGreaterThanOrEqual(clean);
  });

  it('too few frames, or a failed run, gives no score', () => {
    expect(
      scoreRun(run({ samplesMs: frames(4, BENCH_MIN_SAMPLES - 1) }), 'dgpu-mid').scoreMs,
    ).toBeNull();
    for (const status of ['timeout', 'error', 'device-lost', 'unsupported'] as const) {
      expect(scoreRun(run({ status }), 'dgpu-mid').scoreMs).toBeNull();
    }
  });
});

describe('score to preset (thresholds)', () => {
  const preset = (rep: CapabilityReport, rawMs: number): string => {
    const cls = pickGraphics(rep).gpu.gpuClass;
    const s = scoreRun(run({ samplesMs: frames(rawMs) }), cls);
    return pickGraphics(rep, { scoreMs: s.scoreMs as number }).preset;
  };

  it('the baseline UHD 620 (about 12 to 13 ms measured) stays on Low with wide margin', () => {
    expect(preset(report(), 13.4)).toBe('low');
    expect(preset(report(), 12)).toBe('low');
  });

  it('an integrated part only just under a threshold stays on the lower preset', () => {
    // 4.9 ms raw x 1.25 = 6.1 > 6.0: Low. 4.7 x 1.25 = 5.9: Medium.
    expect(preset(report(), 4.9)).toBe('low');
    expect(preset(report(), 4.7)).toBe('medium');
  });

  it('an Iris Xe class part reaches High and Medium on its own measurements', () => {
    const iris = report(IRIS_XE, {}, { vendor: 'intel', architecture: 'gen-12lp' });
    expect(pickGraphics(iris).gpu.gpuClass).toBe('igpu-modern');
    expect(preset(iris, 1.8)).toBe('high');
    expect(preset(iris, 3)).toBe('medium');
    expect(preset(iris, 0.3)).toBe('high'); // class ceiling
  });

  it('a discrete GPU reaches High and Ultra', () => {
    expect(preset(rtx(), 1.4)).toBe('high');
    expect(preset(rtx(), 0.5)).toBe('ultra');
    expect(preset(rtx(), 7)).toBe('low');
  });
});

describe('parseBenchMode', () => {
  it('reads ?bench=', () => {
    expect(parseBenchMode('')).toBe('auto');
    expect(parseBenchMode('?bench=off')).toBe('off');
    expect(parseBenchMode('?bench=0')).toBe('off');
    expect(parseBenchMode('?bench=force')).toBe('force');
    expect(parseBenchMode('?test=1&bench=nonsense')).toBe('auto');
  });
});

describe('planBenchmark (when it runs)', () => {
  it('runs on a normal first launch, on the picked backend, inside the 1.5 s budget', () => {
    expect(plan()).toEqual({ run: true, backend: 'webgl2', budgetMs: BENCH_BUDGET_MS });
    expect(BENCH_BUDGET_MS).toBeLessThanOrEqual(1500);
    expect(plan({ report: rtx() })).toMatchObject({ run: true, backend: 'webgpu' });
  });

  it('is skipped under ?test=1', () => {
    expect(plan({ test: true })).toEqual({ run: false, skip: 'test' });
  });

  it('is skipped with ?bench=off, and for a URL preset', () => {
    expect(plan({ mode: 'off' })).toEqual({ run: false, skip: 'disabled' });
    expect(plan({ urlPreset: 'high' })).toEqual({ run: false, skip: 'url-preset' });
  });

  it('is skipped on software rendering and in a hidden tab', () => {
    const soft = report(SWIFTSHADER, {
      webgpu: null,
    });
    expect(plan({ report: soft })).toEqual({ run: false, skip: 'software' });
    expect(plan({ visible: false })).toEqual({ run: false, skip: 'hidden' });
  });

  it('is skipped when a cap already pins Low (nothing a score could change)', () => {
    expect(plan({ report: report(UHD620, { deviceMemoryGB: 2 }) })).toEqual({
      run: false,
      skip: 'capped-low',
    });
    expect(plan({ report: report(UHD620, { cpuCores: 2 }) })).toEqual({
      run: false,
      skip: 'capped-low',
    });
  });

  it('?bench=force overrides test mode, software and a hidden tab, with the longer budget', () => {
    const soft = report(SWIFTSHADER, { webgpu: null });
    expect(plan({ mode: 'force', test: true, report: soft, visible: false })).toMatchObject({
      run: true,
      budgetMs: BENCH_BUDGET_FORCED_MS,
    });
  });

  it('Settings > Re-detect gets the longer budget', () => {
    expect(plan({ forced: true })).toMatchObject({ run: true, budgetMs: BENCH_BUDGET_FORCED_MS });
  });

  it('has nothing to run on without a GPU API', () => {
    expect(plan({ report: report(UHD620, { webgl2: null, webgpu: null }) })).toEqual({
      run: false,
      skip: 'no-gpu-api',
    });
  });
});

describe('needsBenchmark and records', () => {
  const rec = (patch: Partial<BenchmarkRecord>): BenchmarkRecord => ({
    ...recordFromSkip('software'),
    ...patch,
  });

  it('runs when there is no record; a success or a deliberate skip is final', () => {
    expect(needsBenchmark(undefined)).toBe(true);
    expect(needsBenchmark(null)).toBe(true);
    expect(needsBenchmark(rec({ status: 'ok' }))).toBe(false);
    expect(needsBenchmark(rec({ status: 'skipped' }))).toBe(false);
  });

  it('retries a failed run on later launches, a few times', () => {
    expect(needsBenchmark(rec({ status: 'timeout', attempts: 1 }))).toBe(true);
    expect(needsBenchmark(rec({ status: 'error', attempts: BENCH_MAX_ATTEMPTS - 1 }))).toBe(true);
    expect(needsBenchmark(rec({ status: 'timeout', attempts: BENCH_MAX_ATTEMPTS }))).toBe(false);
  });

  it('counts failed attempts and resets on a success', () => {
    const failed = recordFromRun(
      run({ status: 'timeout', message: 'deadline' }),
      scoreRun(run({ status: 'timeout' }), 'dgpu-mid'),
      null,
    );
    expect(failed).toMatchObject({
      status: 'timeout',
      attempts: 1,
      reason: 'deadline',
      scoreMs: null,
    });
    const again = recordFromRun(
      run({ status: 'timeout' }),
      scoreRun(run({ status: 'timeout' }), 'dgpu-mid'),
      failed,
    );
    expect(again.attempts).toBe(2);
    const good = recordFromRun(run(), scoreRun(run(), 'dgpu-mid'), again);
    expect(good).toMatchObject({ status: 'ok', attempts: 0 });
    expect(good.scoreMs).toBeCloseTo(12, 0);
    expect(good.frames).toBe(20);
  });
});

describe('runBounded', () => {
  it('returns the value of work that finishes in time, and clears the timer', async () => {
    const cleared: unknown[] = [];
    const r = await runBounded(async () => 42, {
      deadlineMs: 1000,
      setTimer: () => 'handle',
      clearTimer: (h) => cleared.push(h),
    });
    expect(r).toEqual({ kind: 'done', value: 42 });
    expect(cleared).toEqual(['handle']);
  });

  it('times out hung work, runs the abort hooks and ignores the late result', async () => {
    vi.useFakeTimers();
    let finish: (v: string) => void = () => undefined;
    let aborts = 0;
    let sawAborted = false;
    const result = runBounded(
      (ctl) => {
        ctl.onAbort(() => aborts++);
        return new Promise<string>((res) => {
          finish = (v) => {
            sawAborted = ctl.aborted;
            res(v);
          };
        });
      },
      { deadlineMs: 1500 },
    );
    await vi.advanceTimersByTimeAsync(1499);
    let settled = false;
    void result.then(() => (settled = true));
    await Promise.resolve();
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(2);
    expect(await result).toEqual({ kind: 'timeout' });
    expect(aborts).toBe(1);
    finish('late');
    await Promise.resolve();
    expect(sawAborted).toBe(true);
    expect(aborts).toBe(1);
  });

  it('a lost device ends the run at once', async () => {
    vi.useFakeTimers();
    const result = runBounded(
      (ctl) =>
        new Promise<string>(() => {
          setTimeout(() => ctl.lost('GPU reset'), 100);
        }),
      { deadlineMs: 1500 },
    );
    await vi.advanceTimersByTimeAsync(100);
    expect(await result).toEqual({ kind: 'lost', message: 'GPU reset' });
  });

  it('a hook registered after the cut-off runs immediately; a throwing hook is contained', async () => {
    vi.useFakeTimers();
    let late = 0;
    const result = runBounded(
      (ctl) => {
        ctl.onAbort(() => {
          throw new Error('cleanup failed');
        });
        setTimeout(() => ctl.onAbort(() => late++), 2000);
        return new Promise<never>(() => undefined);
      },
      { deadlineMs: 500 },
    );
    await vi.advanceTimersByTimeAsync(2500);
    expect(await result).toEqual({ kind: 'timeout' });
    expect(late).toBe(1);
  });

  it('turns a throw or a rejection into an error result, never a rejection', async () => {
    expect(
      await runBounded(
        () => {
          throw new Error('sync boom');
        },
        { deadlineMs: 100 },
      ),
    ).toEqual({ kind: 'error', message: 'sync boom' });
    expect(
      await runBounded(() => Promise.reject(new Error('async boom')), { deadlineMs: 100 }),
    ).toEqual({
      kind: 'error',
      message: 'async boom',
    });
    expect(await runBounded(() => Promise.reject('plain'), { deadlineMs: 100 })).toEqual({
      kind: 'error',
      message: 'plain',
    });
  });
});

describe('the render-side runner never throws', () => {
  it('reports an error status where there is no document (node)', async () => {
    const { runBenchmark } = await import('../../src/render/benchmark');
    const r = await runBenchmark({ backend: 'webgl2', hdrTargets: true, budgetMs: 500 });
    expect(r.status).toBe('error');
    expect(r.samplesMs).toEqual([]);
    expect(r.message).toMatch(/document/);
    expect(r.totalMs).toBeLessThan(500);
  });
});

describe('graphics settings: benchmark record', () => {
  it('round-trips and rejects junk', () => {
    const base = {
      fingerprint: 'x',
      preset: 'low',
      backend: 'webgl2',
    };
    const good = sanitizeGraphicsSettings({
      detected: {
        ...base,
        benchmark: {
          ...recordFromSkip('software'),
          status: 'ok',
          rawMs: 12.5,
          scoreMs: 15.6,
          frames: 14.9,
        },
      },
    });
    expect(good.detected?.benchmark).toMatchObject({
      status: 'ok',
      rawMs: 12.5,
      scoreMs: 15.6,
      frames: 14,
    });
    for (const junk of [null, 5, 'x', { status: 'weird' }, { status: 7 }]) {
      expect(
        sanitizeGraphicsSettings({ detected: { ...base, benchmark: junk } }).detected,
      ).not.toHaveProperty('benchmark');
    }
    const hand = sanitizeGraphicsSettings({
      detected: {
        ...base,
        benchmark: { status: 'timeout', attempts: -3, scoreMs: 'fast', backend: 'vulkan' },
      },
    });
    expect(hand.detected?.benchmark).toMatchObject({
      status: 'timeout',
      attempts: 0,
      scoreMs: null,
      backend: null,
    });
  });
});

describe('GraphicsService with the benchmark', () => {
  const fixedNow = (): Date => new Date('2026-12-08T12:00:00Z');
  const noFlags = { preset: null, renderer: 'auto' } as const;

  function make(
    runner: BenchRunner,
    options: {
      store?: MemoryGraphicsSettingsStore;
      rep?: CapabilityReport;
      test?: boolean;
      visible?: boolean;
      mode?: 'auto' | 'off' | 'force';
      flags?: { preset: 'low' | 'medium' | 'high' | 'ultra' | null; renderer: 'auto' };
    } = {},
  ): { g: GraphicsService; store: MemoryGraphicsSettingsStore } {
    const store = options.store ?? new MemoryGraphicsSettingsStore();
    const g = new GraphicsService({
      flags: options.flags ?? noFlags,
      store,
      probe: async () => options.rep ?? report(),
      now: fixedNow,
      benchmark: {
        run: runner,
        test: options.test ?? false,
        visible: () => options.visible ?? true,
        ...(options.mode ? { mode: options.mode } : {}),
      },
    });
    return { g, store };
  }

  it('a measured score picks the preset, stored with the record and the reason', async () => {
    const runner = vi.fn<BenchRunner>(async () =>
      run({ samplesMs: frames(0.5), backend: 'webgpu' }),
    );
    const { g, store } = make(runner, { rep: rtx() });
    const choice = await g.detect();
    expect(runner).toHaveBeenCalledTimes(1);
    expect(runner.mock.calls[0]?.[0]).toMatchObject({
      backend: 'webgpu',
      budgetMs: BENCH_BUDGET_MS,
    });
    expect(choice).toMatchObject({ preset: 'ultra', presetSource: 'detected' });
    expect(g.recommendation?.reasons[0]).toMatch(/^benchmark 0\.50 ms on webgpu\/timestamp/);
    const detected = store.load().detected;
    expect(detected?.scoreMs).toBeCloseTo(0.5, 1);
    expect(detected?.benchmark).toMatchObject({ status: 'ok', attempts: 0, backend: 'webgpu' });
    expect(g.benchmark).toMatchObject({ status: 'ok', ranThisPage: true });
    expect(g.state().benchmark).toMatchObject({ status: 'ok' });
  });

  it('the baseline UHD 620 lands on Low, and a slow measured score cannot raise it', async () => {
    const { g } = make(async () => run({ samplesMs: frames(13) }));
    expect(await g.detect()).toMatchObject({ preset: 'low', backend: 'webgl2' });
    const fast = make(async () => run({ samplesMs: frames(0.4) }));
    // A (fictional) very fast UHD 620 still stops at the class ceiling.
    expect((await fast.g.detect()).preset).toBe('medium');
  });

  it('is skipped under test mode and never calls the runner', async () => {
    const runner = vi.fn<BenchRunner>(async () => run());
    const { g, store } = make(runner, { test: true });
    await g.detect();
    expect(runner).not.toHaveBeenCalled();
    expect(g.benchmark).toMatchObject({ status: 'skipped', reason: 'test' });
    // Test mode leaves no lasting record, so a normal launch of the same store still runs it.
    expect(store.load().detected?.benchmark).toBeUndefined();
  });

  it('reuses a stored success on the next launch, without a new run', async () => {
    const store = new MemoryGraphicsSettingsStore();
    await make(async () => run({ samplesMs: frames(13) }), { store }).g.detect();
    const runner = vi.fn<BenchRunner>(async () => run());
    const next = make(runner, { store }).g;
    await next.detect();
    expect(runner).not.toHaveBeenCalled();
    expect(next.reusedDetection).toBe(true);
    expect(next.benchmark).toMatchObject({ status: 'ok', ranThisPage: false });
  });

  it('Settings > Re-detect runs it again with the longer budget', async () => {
    const store = new MemoryGraphicsSettingsStore();
    const runner = vi.fn<BenchRunner>(async () => run({ samplesMs: frames(13) }));
    const { g } = make(runner, { store });
    await g.detect();
    await g.redetect();
    expect(runner).toHaveBeenCalledTimes(2);
    expect(runner.mock.calls[1]?.[0].budgetMs).toBe(BENCH_BUDGET_FORCED_MS);
  });

  it('a software rasteriser is skipped and remembered', async () => {
    const store = new MemoryGraphicsSettingsStore();
    const soft = report(SWIFTSHADER, { webgpu: null });
    const runner = vi.fn<BenchRunner>(async () => run());
    await make(runner, { store, rep: soft }).g.detect();
    expect(store.load().detected?.benchmark).toMatchObject({
      status: 'skipped',
      reason: 'software',
    });
    await make(runner, { store, rep: soft }).g.detect();
    expect(runner).not.toHaveBeenCalled();
  });

  it('a hidden tab stores nothing, so the next visible launch runs it', async () => {
    const store = new MemoryGraphicsSettingsStore();
    const runner = vi.fn<BenchRunner>(async () => run({ samplesMs: frames(13) }));
    await make(runner, { store, visible: false }).g.detect();
    expect(runner).not.toHaveBeenCalled();
    expect(store.load().detected?.benchmark).toBeUndefined();
    await make(runner, { store }).g.detect();
    expect(runner).toHaveBeenCalledTimes(1);
  });

  it('a rejecting runner is contained: the class prior stands and the failure is retried later', async () => {
    const store = new MemoryGraphicsSettingsStore();
    const { g } = make(async () => Promise.reject(new Error('shader link failed')), { store });
    const choice = await g.detect();
    expect(g.status).toBe('ready');
    expect(choice.preset).toBe('low');
    expect(store.load().detected?.benchmark).toMatchObject({ status: 'error', attempts: 1 });
    const runner = vi.fn<BenchRunner>(async () => run({ samplesMs: frames(13) }));
    await make(runner, { store }).g.detect();
    expect(runner).toHaveBeenCalledTimes(1);
    expect(store.load().detected?.benchmark).toMatchObject({ status: 'ok', attempts: 0 });
  });

  it('a runner that never returns is cut off near its budget, never held longer', async () => {
    vi.useFakeTimers();
    const { g, store } = make(() => new Promise<BenchRun>(() => undefined), { rep: rtx() });
    const done = g.detect();
    await vi.advanceTimersByTimeAsync(BENCH_BUDGET_MS - 1);
    expect(g.status).toBe('detecting');
    await vi.advanceTimersByTimeAsync(400);
    const choice = await done;
    expect(g.status).toBe('ready');
    // No score: the discrete class prior (High for a mid dGPU) decides.
    expect(choice.preset).toBe('high');
    expect(store.load().detected?.benchmark).toMatchObject({ status: 'timeout', attempts: 1 });
  });

  it('a lost device in the runner gives a device-lost record and no score', async () => {
    const { g, store } = make(async () => failedRun('device-lost', 'webgl2', 'context lost', 400));
    await g.detect();
    expect(store.load().detected?.benchmark).toMatchObject({ status: 'device-lost', attempts: 1 });
    expect(store.load().detected?.scoreMs).toBeNull();
    expect(g.recommendation?.reasons.join(' ')).toMatch(/class prior kept/);
  });

  it('a failure never lowers a class prior of Low or raises anything', async () => {
    const { g } = make(async () => failedRun('timeout', 'webgl2', 'deadline', 1500));
    expect((await g.detect()).preset).toBe('low');
  });

  it('?bench=off and a URL preset never run it', async () => {
    const runner = vi.fn<BenchRunner>(async () => run());
    await make(runner, { mode: 'off' }).g.detect();
    await make(runner, { flags: { preset: 'high', renderer: 'auto' } }).g.detect();
    expect(runner).not.toHaveBeenCalled();
  });

  it('without a runner (tools, older tests) detection is unchanged', async () => {
    const g = new GraphicsService({
      flags: noFlags,
      store: new MemoryGraphicsSettingsStore(),
      probe: async () => report(),
    });
    expect(await g.detect()).toMatchObject({ preset: 'low' });
    expect(g.benchmark.status).toBe('off');
  });
});

describe('startGraphics', () => {
  it('under ?test=1 the benchmark is skipped and shows in state and the panel', async () => {
    const engine = new Engine({ flags: parseFlags('?test=1'), scheduler: null });
    const g = startGraphics(engine, new MemoryGraphicsSettingsStore());
    engine.frame(0);
    await engine.ready();
    const s = engine.state().sections.graphics as { benchmark: { status: string; reason: string } };
    expect(s.benchmark).toMatchObject({ status: 'skipped', reason: 'test' });
    expect(g.benchmark.status).toBe('skipped');
    expect(engine.debug.entries().map(([name]) => name)).toContain('Graphics');
  });
});
