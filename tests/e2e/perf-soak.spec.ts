/**
 * E-12c: thermal soak on the Low preset. Opt-in only:
 *   SOAK=1 PW_GPU=1 npx playwright test perf-soak --workers 1
 * Real GPU, the window parked off-screen by playwright.config.ts. Loads the test scene with
 * grass and water on, the dressed 79-man crowd (S-24 layout) and a firefight-like camera
 * turn, then samples every `SOAK_SAMPLE_S` seconds (default 15) for `SOAK_MIN` minutes
 * (default 10): fps, frame ms p50 / p95, GPU ms median, draw calls, JS heap. Prints a table
 * and a drift summary (first two minutes against the last two) and fails if the last
 * two minutes lose more than 20 % of the first two's fps, or fall under 30 fps.
 *
 * Env: `SOAK_MIN`, `SOAK_SAMPLE_S`, `SOAK_BACKEND` (webgl2 | webgpu, default webgl2),
 * `SOAK_QUERY` (extra query string, default grass + water).
 */
import { expect, test } from '@playwright/test';
// Type-only: brings in the `window.__game` declaration.
import type {} from '../../src/core/test-hook';
import type { GroupDef, MissionDef } from '../../src/missions/schema';
import { sampleMission } from '../unit/fixtures/sample-mission';

const MINUTES = Number(process.env.SOAK_MIN ?? 10);
const SAMPLE_S = Number(process.env.SOAK_SAMPLE_S ?? 15);
const BACKEND = process.env.SOAK_BACKEND ?? 'webgl2';
const QUERY = process.env.SOAK_QUERY ?? '&grass=1&water=1';

function group(over: Partial<GroupDef> & Pick<GroupDef, 'id' | 'character' | 'count'>): GroupDef {
  return {
    unit: 'Soak crowd',
    side: 'patriot',
    formation: 'crowd',
    spawn: { position: { x: 0, y: 0, z: -18 }, headingDeg: 180 },
    behavior: 'idle',
    loadout: [],
    ...over,
  };
}

/** The S-24 layout of the crowd test: 24 men within 25 m and 55 beyond. */
function crowdMission(): MissionDef {
  const m = sampleMission();
  delete m.role.mount;
  m.environment.startHour = 12;
  m.groups.push(
    group({
      id: 'g-militia-line',
      character: 'militia-man',
      count: 24,
      spawn: { position: { x: 0, y: 0, z: -15 }, headingDeg: 180 },
    }),
    group({
      id: 'g-roused',
      character: 'civilian-farmer',
      count: 55,
      spawn: { position: { x: 0, y: 0, z: -48 }, headingDeg: 180 },
    }),
  );
  return m;
}

interface Sample {
  minute: number;
  fps: number;
  p50: number;
  p95: number;
  gpuMs: number | null;
  draws: number;
  heapMB: number | null;
}

test('Low thermal soak with grass, water and the dressed crowd', async ({ page }, info) => {
  test.skip(process.env.SOAK !== '1', 'opt-in: SOAK=1 (with PW_GPU=1)');
  test.setTimeout((MINUTES * 60 + 300) * 1000);
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(
    `/?scene=test&test=1&seed=7&preset=low&renderer=${BACKEND}&autostep=1&gputime=1${QUERY}`,
  );
  await page.waitForFunction(() => window.__game !== undefined);
  await page.evaluate(() => window.__game!.ready());
  await page.evaluate((d) => {
    window.__game!.mission.load(d, { skipIntro: true, autoHesitate: false });
  }, crowdMission());
  await page.waitForFunction(
    () => {
      const g = window.__game!;
      g.step(1);
      try {
        return (g.command('crowd') as { dressed: number }).dressed >= 79;
      } catch {
        return false;
      }
    },
    null,
    { timeout: 120_000, polling: 100 },
  );
  // Settle: let the shader and texture uploads finish before the clock starts.
  await page.waitForTimeout(5000);

  const samples: Sample[] = [];
  // Counted, not clocked: a machine that sleeps mid-run must not end or skew the soak.
  while (samples.length * SAMPLE_S < MINUTES * 60) {
    const s = await page.evaluate(
      async ([ms, turn]) => {
        const g = window.__game!;
        // A slow turn the whole time so the view (and the grass window) keeps changing.
        g.input([{ steps: Math.round((ms / 1000) * 60), look: [0.4, 0] }]);
        const times: number[] = [];
        const gpus: number[] = [];
        const draws: number[] = [];
        let last = performance.now();
        const start = last;
        await new Promise<void>((done) => {
          const tick = (now: number): void => {
            times.push(now - last);
            last = now;
            const r = g.state().sections.render as { gpuMs: number | null; drawCalls: number };
            if (r.gpuMs !== null && r.gpuMs > 0) gpus.push(r.gpuMs);
            draws.push(r.drawCalls);
            if (now - start < ms) requestAnimationFrame(tick);
            else done();
          };
          requestAnimationFrame(tick);
        });
        times.shift();
        const q = (arr: number[], k: number): number => {
          const a = [...arr].sort((x, y) => x - y);
          return a[Math.min(a.length - 1, Math.floor(k * a.length))] ?? 0;
        };
        const total = times.reduce((a, b) => a + b, 0);
        const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
        void turn;
        return {
          fps: Math.round((times.length / (total / 1000)) * 10) / 10,
          p50: Math.round(q(times, 0.5) * 10) / 10,
          p95: Math.round(q(times, 0.95) * 10) / 10,
          gpuMs: gpus.length ? Math.round(q(gpus, 0.5) * 100) / 100 : null,
          draws: q(draws, 0.5),
          heapMB: mem ? Math.round((mem.usedJSHeapSize / 1048576) * 10) / 10 : null,
        };
      },
      [SAMPLE_S * 1000, 0] as const,
    );
    samples.push({ minute: Math.round(((samples.length + 1) * SAMPLE_S * 100) / 60) / 100, ...s });
  }

  const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
  const between = (from: number, to: number): Sample[] =>
    samples.filter((s) => s.minute > from && s.minute <= to);
  const head = between(0, Math.min(2, MINUTES / 2));
  const tail = between(Math.max(MINUTES - 2, MINUTES / 2), MINUTES + 1);
  const summary = {
    backend: BACKEND,
    minutes: MINUTES,
    query: QUERY,
    samples: samples.length,
    firstFps: Math.round(mean(head.map((s) => s.fps)) * 10) / 10,
    lastFps: Math.round(mean(tail.map((s) => s.fps)) * 10) / 10,
    firstGpuMs: Math.round(mean(head.map((s) => s.gpuMs ?? 0)) * 100) / 100,
    lastGpuMs: Math.round(mean(tail.map((s) => s.gpuMs ?? 0)) * 100) / 100,
    minFps: Math.min(...samples.map((s) => s.fps)),
    worstP95: Math.max(...samples.map((s) => s.p95)),
    heapStart: samples[0]?.heapMB ?? null,
    heapEnd: samples[samples.length - 1]?.heapMB ?? null,
  };
  console.log(`SOAK samples ${JSON.stringify(samples)}`);
  console.log(`SOAK summary ${JSON.stringify(summary)}`);
  info.annotations.push({ type: 'soak', description: JSON.stringify(summary) });
  expect(errors).toEqual([]);
  expect(summary.lastFps).toBeGreaterThan(30);
  expect(summary.lastFps).toBeGreaterThan(summary.firstFps * 0.8);
});
