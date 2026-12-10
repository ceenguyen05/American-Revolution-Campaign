import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__game` declaration.
import type {} from '../../src/core/test-hook';

/**
 * E-02b: the warm-up benchmark behind the splash. Headless runs use the software rasteriser,
 * so the real-run checks accept `ok` or `timeout` (both are bounded results) and only the
 * hardware run (`PW_GPU=1`, off-screen window) checks the score itself.
 */

interface BenchState {
  status: string;
  reason: string;
  ranThisPage: boolean;
  record: {
    status: string;
    reason: string;
    attempts: number;
    backend: string | null;
    method: string | null;
    rawMs: number | null;
    scoreMs: number | null;
    frames: number;
    initMs: number;
    compileMs: number;
    totalMs: number;
  } | null;
}

interface GraphicsState {
  status: string;
  preset: string;
  recommended: { preset: string; reasons: string[] } | null;
  gpu: { class: string; name: string } | null;
  benchmark: BenchState;
}

/** The whole run is cut at 1.5 s (3 s when forced) plus the guard margin of the caller. */
const FORCED_BUDGET_MS = 3000;

const SETTINGS_KEY = 'american-revolution-campaign:graphics';

function watch(page: Page): { errors: string[]; requests: string[] } {
  const errors: string[] = [];
  const requests: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => requests.push(r.url()));
  return { errors, requests };
}

async function readyState(page: Page, query: string): Promise<{ g: GraphicsState; ms: number }> {
  await page.goto(`/?test=1${query}`);
  await page.waitForFunction(() => window.__game !== undefined);
  const t0 = Date.now();
  await page.evaluate(() => window.__game!.ready());
  const ms = Date.now() - t0;
  const g = await page.evaluate(
    () => window.__game!.state().sections.graphics as unknown as GraphicsState,
  );
  return { g, ms };
}

test('?test=1 skips the benchmark and never loads its chunk', async ({ page }) => {
  const { errors, requests } = watch(page);
  const { g } = await readyState(page, '');
  expect(g.benchmark.status).toBe('skipped');
  expect(g.benchmark.reason).toBe('test');
  expect(g.benchmark.ranThisPage).toBe(true);
  expect(g.benchmark.record?.totalMs).toBe(0);
  expect(requests.filter((u) => /benchmark/i.test(u))).toEqual([]);
  expect(errors).toEqual([]);
});

test('?bench=off skips it even outside test mode', async ({ page }) => {
  const { errors, requests } = watch(page);
  await page.goto('/?bench=off');
  await page.waitForFunction((k) => localStorage.getItem(k) !== null, SETTINGS_KEY);
  const saved = await page.evaluate(
    (k) =>
      JSON.parse(localStorage.getItem(k)!) as { detected: { benchmark: BenchState['record'] } },
    SETTINGS_KEY,
  );
  expect(saved.detected.benchmark).toBeUndefined();
  expect(requests.filter((u) => /benchmark/i.test(u))).toEqual([]);
  expect(errors).toEqual([]);
});

test('a software rasteriser is never benchmarked (and the skip is remembered)', async ({
  page,
}) => {
  const { errors, requests } = watch(page);
  await page.goto('/');
  await page.waitForFunction((k) => localStorage.getItem(k) !== null, SETTINGS_KEY);
  const saved = await page.evaluate(
    (k) =>
      JSON.parse(localStorage.getItem(k)!) as {
        detected: { gpuClass: string; benchmark?: NonNullable<BenchState['record']> };
      },
    SETTINGS_KEY,
  );
  test.skip(saved.detected.gpuClass !== 'software', 'this Chrome has a hardware GPU');
  expect(saved.detected.benchmark).toMatchObject({ status: 'skipped', reason: 'software' });
  expect(requests.filter((u) => /benchmark/i.test(u))).toEqual([]);
  expect(errors).toEqual([]);
});

test('a forced run ends inside its budget with a bounded result', async ({ page }, info) => {
  const { errors } = watch(page);
  const { g, ms } = await readyState(page, '&bench=force&renderer=webgl2');
  info.annotations.push({ type: 'benchmark', description: JSON.stringify(g.benchmark) });
  console.log(`BENCH (forced, ${ms} ms in ready()): ${JSON.stringify(g.benchmark)}`);
  const b = g.benchmark;
  expect(b.ranThisPage).toBe(true);
  expect(['ok', 'timeout', 'error']).toContain(b.status);
  expect(b.record).not.toBeNull();
  // Bounded: the run, and so ready(), is done inside the budget plus the guard and slack.
  expect(b.record!.totalMs).toBeLessThanOrEqual(FORCED_BUDGET_MS + 300);
  if (b.status === 'ok') {
    expect(b.record!.frames).toBeGreaterThanOrEqual(8);
    expect(b.record!.rawMs).toBeGreaterThan(0);
    expect(['timestamp', 'readback']).toContain(b.record!.method);
    expect(g.recommended?.reasons.join(' ')).toMatch(/benchmark/);
  }
  expect(['low', 'medium', 'high', 'ultra']).toContain(g.preset);
  expect(errors.filter((e) => !/WebGL|GPU stall|swiftshader/i.test(e))).toEqual([]);
});

test('hardware first launch: the benchmark scores the GPU and Intel integrated picks Low', async ({
  page,
}, info) => {
  test.skip(process.env.PW_GPU !== '1', 'needs a hardware GPU (PW_GPU=1)');
  const { errors } = watch(page);
  const t0 = Date.now();
  await page.goto('/');
  await page.waitForFunction(
    (k) => {
      const raw = localStorage.getItem(k);
      return raw !== null && JSON.parse(raw).detected?.benchmark !== undefined;
    },
    SETTINGS_KEY,
    { timeout: 15_000 },
  );
  const settled = Date.now() - t0;
  const saved = await page.evaluate(
    (k) =>
      JSON.parse(localStorage.getItem(k)!) as {
        detected: {
          preset: string;
          gpuClass: string;
          gpuName: string;
          scoreMs: number | null;
          reasons: string[];
          benchmark: NonNullable<BenchState['record']>;
        };
      },
    SETTINGS_KEY,
  );
  console.log(`BENCH (hardware, settled in ${settled} ms): ${JSON.stringify(saved.detected)}`);
  info.annotations.push({ type: 'benchmark', description: JSON.stringify(saved.detected) });
  const b = saved.detected.benchmark;
  expect(b.totalMs).toBeLessThanOrEqual(1500 + 250);
  if (b.status === 'ok') {
    expect(b.frames).toBeGreaterThanOrEqual(8);
    expect(b.scoreMs).toBeGreaterThan(0);
  }
  if (saved.detected.gpuClass === 'igpu-legacy') expect(saved.detected.preset).toBe('low');
  expect(errors).toEqual([]);
});

test('hardware second launch reuses the stored score without a new run', async ({ page }) => {
  test.skip(process.env.PW_GPU !== '1', 'needs a hardware GPU (PW_GPU=1)');
  const requests: string[] = [];
  await page.goto('/');
  await page.waitForFunction(
    (k) => JSON.parse(localStorage.getItem(k) ?? 'null')?.detected?.benchmark !== undefined,
    SETTINGS_KEY,
    { timeout: 15_000 },
  );
  page.on('request', (r) => requests.push(r.url()));
  await page.reload();
  await page.waitForFunction(() => document.readyState === 'complete');
  await page.waitForTimeout(1500);
  expect(requests.filter((u) => /benchmark/i.test(u))).toEqual([]);
});
