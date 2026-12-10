/**
 * E-12a: the Low perf baseline for the slice thin builds (docs/qa/perf-baseline-low.md).
 * Opt-in only: `PERF_BASELINE=1 PW_GPU=1 npx playwright test perf-baseline` (real GPU, the
 * window parked off-screen by playwright.config.ts). Builds each mission with
 * tools/build-mission.mjs into a temp dir, serves it on an ephemeral port, and for each
 * backend measures two fixed views at the mission spawn (test mode, autostep, seed 7, Low):
 * `spawn` (8 s standing still) and `turn360` (one steady full turn right over 8 s).
 * Per view: fps, frame ms median and p95 (rAF intervals), GPU ms (timestamp queries,
 * `&gputime=1`), draw calls and triangles (median and max). Results are printed as JSON and
 * attached to the test; copy them into the doc.
 *
 * Env: `PERF_MISSIONS` (comma list, default M10,M11,M12 ids), `PERF_BACKENDS` (default
 * `webgl2,webgpu`), `PERF_ROUNDS` (default 2). For headroom, add
 * `--disable-gpu-vsync --disable-frame-rate-limit` to the launch args (uncapped).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__game` declaration.
import type {} from '../../src/core/test-hook';

const ROOT = resolve(import.meta.dirname, '..', '..');
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
};

const MISSIONS = (
  process.env.PERF_MISSIONS ?? 'a4-midnight-ride,a4-lexington-green,a4-north-bridge'
).split(',');
const BACKENDS = (process.env.PERF_BACKENDS ?? 'webgl2,webgpu').split(',');
const ROUNDS = Number(process.env.PERF_ROUNDS ?? 2);
const VIEW_MS = 8000;

const made: string[] = [];
test.afterAll(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function buildMission(id: string): string {
  const out = mkdtempSync(join(tmpdir(), `arc-perf-${id}-`));
  made.push(out);
  execFileSync(process.execPath, ['tools/build-mission.mjs', id, '--no-typecheck', '--out', out], {
    cwd: ROOT,
    stdio: 'pipe',
  });
  return out;
}

async function serve(dir: string): Promise<{ server: Server; url: string }> {
  const server = createServer((req, res) => {
    const path = decodeURIComponent((req.url ?? '/').split('?')[0] ?? '/');
    const file = normalize(join(dir, path === '/' ? 'index.html' : path));
    if (!file.startsWith(dir + sep) || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  return { server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

interface ViewResult {
  fps: number;
  medMs: number;
  p95Ms: number;
  gpuMs: number | null;
  drawsMed: number;
  drawsMax: number;
  trisMed: number;
  trisMax: number;
  internal: string;
}

function measure(page: Page, ms: number, turn: boolean): Promise<ViewResult> {
  return page.evaluate(
    async ([ms, turn]) => {
      const g = window.__game!;
      if (turn) {
        // One full turn right at a steady rate (autostep: one fixed step a frame).
        const steps = Math.round((ms / 1000) * 60);
        g.input([{ steps, look: [360 / steps, 0] }]);
      }
      const times: number[] = [];
      const gpus: number[] = [];
      const draws: number[] = [];
      const tris: number[] = [];
      let last = performance.now();
      const t0 = last;
      await new Promise<void>((done) => {
        const tick = (now: number): void => {
          times.push(now - last);
          last = now;
          const r = g.state().sections.render as {
            gpuMs: number | null;
            drawCalls: number;
            triangles: number;
          };
          if (r.gpuMs !== null) gpus.push(r.gpuMs);
          draws.push(r.drawCalls);
          tris.push(r.triangles);
          if (now - t0 < ms) requestAnimationFrame(tick);
          else done();
        };
        requestAnimationFrame(tick);
      });
      times.shift();
      const q = (arr: number[], k: number): number => {
        const s = [...arr].sort((a, b) => a - b);
        return s[Math.min(s.length - 1, Math.floor(k * s.length))] ?? 0;
      };
      const total = times.reduce((a, b) => a + b, 0);
      return {
        fps: Math.round((times.length / (total / 1000)) * 10) / 10,
        medMs: Math.round(q(times, 0.5) * 10) / 10,
        p95Ms: Math.round(q(times, 0.95) * 10) / 10,
        gpuMs: gpus.length ? Math.round(q(gpus, 0.5) * 100) / 100 : null,
        drawsMed: q(draws, 0.5),
        drawsMax: Math.max(...draws),
        trisMed: q(tris, 0.5),
        trisMax: Math.max(...tris),
        internal: (g.state().sections.render as { internal: string }).internal,
      };
    },
    [ms, turn] as const,
  );
}

test('Low perf baseline, slice thin builds', async ({ page }, info) => {
  test.skip(process.env.PERF_BASELINE !== '1', 'opt-in: PERF_BASELINE=1 (with PW_GPU=1)');
  test.setTimeout(1_800_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const dirs = new Map(MISSIONS.map((m) => [m, buildMission(m)]));
  const rows: Array<{ round: number; mission: string; backend: string; view: string }> = [];
  for (let round = 1; round <= ROUNDS; round++) {
    for (const mission of MISSIONS) {
      const { server, url } = await serve(dirs.get(mission)!);
      try {
        for (const backend of BACKENDS) {
          await page.goto(
            `${url}/?test=1&seed=7&skipIntro=1&autostep=1&preset=low&renderer=${backend}&gputime=1`,
          );
          await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
          await page.evaluate(() => window.__game!.ready());
          await page.waitForFunction(
            () =>
              ((window.__game!.state().sections.render as { framesRendered: number })
                ?.framesRendered ?? 0) > 30,
            null,
            { timeout: 60_000 },
          );
          await page.waitForTimeout(3000);
          rows.push({
            round,
            mission,
            backend,
            view: 'spawn',
            ...(await measure(page, VIEW_MS, false)),
          });
          rows.push({
            round,
            mission,
            backend,
            view: 'turn360',
            ...(await measure(page, VIEW_MS, true)),
          });
        }
      } finally {
        await new Promise<void>((done) => server.close(() => done()));
      }
    }
  }
  const result = {
    date: new Date().toISOString(),
    userAgent: await page.evaluate(() => navigator.userAgent),
    rows,
    errors,
  };
  info.annotations.push({ type: 'perf', description: JSON.stringify(result) });
  console.log(`Low perf baseline: ${JSON.stringify(result)}`);
});
