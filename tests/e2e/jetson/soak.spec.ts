/**
 * J-3: thermal and memory soak of real missions on the Jetson (opt-in: SOAK=1).
 * Serves from SOAK_URL (default http://localhost:4281, the scratch all-missions build).
 * For each mission it loads the first stage, then samples every SOAK_SAMPLE_S seconds for SOAK_MIN
 * minutes: fps, frame ms p50 / p95, gpuMs, draws, JS heap, renderer geometries and textures,
 * plus Jetson temperatures and the GPU clock read from sysfs (no sudo needed).
 * A slow look turn keeps the view changing. Output: one JSON line per mission in SOAK_OUT.
 * Env: SOAK_ONLY (comma list of mission ids), SOAK_MIN (default 10), SOAK_SAMPLE_S (default 15).
 */
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { test } from '@playwright/test';
import type {} from '../../../src/app/mission-boot';
import type {} from '../../../src/core/test-hook';

const OUT = process.env.SOAK_OUT ?? '/mnt/nvme/tmp/soak.jsonl';
const MINUTES = Number(process.env.SOAK_MIN ?? 10);
const SAMPLE_S = Number(process.env.SOAK_SAMPLE_S ?? 15);
const IDS = (process.env.SOAK_ONLY ?? 'a5-bemis-heights,a5-trenton,a4-midnight-ride').split(',');

function readNum(path: string): number | null {
  try {
    return Number(readFileSync(path, 'utf8').trim());
  } catch {
    return null;
  }
}

/** Degrees C for the zones that matter, and the GPU clock in MHz. */
function hw(): { cpuC: number | null; gpuC: number | null; gpuMHz: number | null } {
  const z = (name: string): number | null => {
    for (let i = 0; i < 12; i++) {
      const base = `/sys/class/thermal/thermal_zone${i}`;
      try {
        if (readFileSync(`${base}/type`, 'utf8').trim() === name) {
          const t = readNum(`${base}/temp`);
          return t === null ? null : t / 1000;
        }
      } catch {
        return null;
      }
    }
    return null;
  };
  const f = readNum('/sys/devices/gpu.0/devfreq/17000000.gv11b/cur_freq');
  return { cpuC: z('CPU-therm'), gpuC: z('GPU-therm'), gpuMHz: f === null ? null : f / 1e6 };
}

test.describe.configure({ mode: 'serial' });
test.beforeAll(() => {
  if (process.env.SOAK === '1') writeFileSync(OUT, '');
});

for (const id of IDS) {
  test(`soak ${id}`, async ({ page }) => {
    test.skip(process.env.SOAK !== '1', 'opt-in: SOAK=1');
    test.setTimeout((MINUTES * 60 + 600) * 1000);
    const errors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error' && !/GL Driver|adapter|ReadPixels/i.test(m.text())) errors.push(m.text().slice(0, 200));
    });
    page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
    await page.goto(
      `/?mission=${id}&test=1&seed=7&preset=low&renderer=webgl2&notice=0&audio=0&autostep=1&gputime=1`,
    );
    await page.waitForFunction(
      () => window.__mission !== undefined && !document.querySelector('[data-testid="loading"]'),
      null,
      { timeout: 420_000, polling: 500 },
    );
    await page.waitForTimeout(8000);

    const samples: Record<string, unknown>[] = [];
    while (samples.length * SAMPLE_S < MINUTES * 60) {
      const s = await page.evaluate(async (ms) => {
        const g = window.__game!;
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
        const rm = (g.state().sections.render as { memory: { geometries: number; textures: number } | null }).memory;
        return {
          fps: Math.round((times.length / (total / 1000)) * 10) / 10,
          p50: Math.round(q(times, 0.5) * 10) / 10,
          p95: Math.round(q(times, 0.95) * 10) / 10,
          gpuMs: gpus.length ? Math.round(q(gpus, 0.5) * 100) / 100 : null,
          draws: q(draws, 0.5),
          heapMB: mem ? Math.round((mem.usedJSHeapSize / 1048576) * 10) / 10 : null,
          geometries: rm?.geometries ?? null,
          textures: rm?.textures ?? null,
        };
      }, SAMPLE_S * 1000);
      samples.push({ t: ((samples.length + 1) * SAMPLE_S) / 60, ...s, ...hw() });
    }
    appendFileSync(OUT, `${JSON.stringify({ id, minutes: MINUTES, sampleS: SAMPLE_S, errors, samples })}\n`);
  });
}
