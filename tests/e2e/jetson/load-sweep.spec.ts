/**
 * J-1: load and crash sweep of all 24 missions (Jetson lane, opt-in: SWEEP=1).
 * Needs a build that exports every mission (a local scratch build; see docs/jetson/reports/load-sweep.md)
 * served at SWEEP_URL (default http://localhost:4281). For each mission: time to ready, console errors,
 * page errors, failed requests, and fps over a few seconds of the first stage (real frames, autostep).
 * Writes a JSON line per mission to SWEEP_OUT (default /mnt/nvme/tmp/load-sweep.jsonl).
 */
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type {} from '../../../src/app/mission-boot';
import type {} from '../../../src/core/test-hook';

const OUT = process.env.SWEEP_OUT ?? '/mnt/nvme/tmp/load-sweep.jsonl';
const IDS = readFileSync(process.env.SWEEP_IDS ?? 'jetson-transfer/mission-ids.txt', 'utf8')
  .trim()
  .split('\n')
  .map((l) => l.split(' '));
const ONLY = process.env.SWEEP_ONLY?.split(',');
const BACKEND = process.env.SWEEP_BACKEND ?? 'webgl2';
const PRESET = process.env.SWEEP_PRESET ?? 'low';

test.describe.configure({ mode: 'serial' });
test.beforeAll(() => {
  if (process.env.SWEEP === '1') writeFileSync(OUT, '');
});

for (const [file = '', id = ''] of IDS) {
  test(`load ${id}`, async ({ page }) => {
    test.skip(process.env.SWEEP !== '1', 'opt-in: SWEEP=1');
    test.skip(!!ONLY && !ONLY.some((o) => id.includes(o) || file.startsWith(o)), 'filtered');
    test.setTimeout(540_000);
    const errors: string[] = [];
    const failed: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 300));
    });
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message.slice(0, 300)}`));
    page.on('requestfailed', (r) => failed.push(`${r.url().slice(-90)} ${r.failure()?.errorText}`));
    page.on('response', (r) => {
      if (r.status() >= 400) failed.push(`${r.status()} ${r.url().slice(-90)}`);
    });
    const t0 = Date.now();
    let loadMs: number | null = null;
    let fps: number | null = null;
    let p95: number | null = null;
    let draws: number | null = null;
    let heapMB: number | null = null;
    let status = 'ok';
    try {
      await page.goto(
        `/?mission=${id}&test=1&seed=7&preset=${PRESET}&renderer=${BACKEND}&notice=0&audio=0&autostep=1&gputime=1`,
      );
      await page.waitForFunction(
        () => window.__mission !== undefined && !document.querySelector('[data-testid="loading"]'),
        null,
        { timeout: Number(process.env.SWEEP_LOAD_MS ?? 420_000) },
      );
      loadMs = Date.now() - t0;
      await page.waitForTimeout(4000);
      const r = await page.evaluate(async () => {
        const times: number[] = [];
        let last = performance.now();
        await new Promise<void>((done) => {
          const start = last;
          const tick = (now: number): void => {
            times.push(now - last);
            last = now;
            if (now - start < 6000) requestAnimationFrame(tick);
            else done();
          };
          requestAnimationFrame(tick);
        });
        times.sort((a, b) => a - b);
        const sum = times.reduce((a, b) => a + b, 0);
        const g = window.__game;
        const render = g?.state().sections.render as { drawCalls?: number } | undefined;
        const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
        return {
          fps: (times.length / sum) * 1000,
          p95: times[Math.floor(times.length * 0.95)] ?? 0,
          draws: render?.drawCalls ?? null,
          heap: mem ? mem.usedJSHeapSize / 1048576 : null,
        };
      });
      fps = Math.round(r.fps * 10) / 10;
      p95 = Math.round(r.p95 * 10) / 10;
      draws = r.draws;
      heapMB = r.heap === null ? null : Math.round(r.heap);
    } catch (e) {
      status = `FAIL: ${((e as Error).message.split('\n')[0] ?? '').slice(0, 200)}`;
    }
    appendFileSync(
      OUT,
      JSON.stringify({ file, id, status, loadMs, fps, p95, draws, heapMB, errors, failed }) + '\n',
    );
    expect(status).toBe('ok');
  });
}
