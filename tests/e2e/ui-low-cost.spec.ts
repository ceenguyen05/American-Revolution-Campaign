/**
 * L-46: Low cost of the title scene and of the mission loading screen with its tips.
 * Opt-in: `UI_COST=1 [PW_GPU=1] npx playwright test tests/e2e/ui-low-cost.spec.ts --workers=1`.
 *
 * Same idea as the L-43 check: each variant is sampled in alternating rounds, so a load spike hits
 * both. Per sample: rAF interval median and p95, fps, long tasks (50 ms and over) on the main
 * thread. The numbers print as JSON and attach to the test; copy them into docs/qa/.
 *
 *   title      A: the drawn harbour alone (the default under automation)
 *              B: the harbour with the 3D ship over it (`titleship=1`, what a player sees)
 *   loading    A: the loading screen held up (`loadingHold`) over a running mission, its fact
 *                 rotating on a short interval so a change falls inside the window
 *              B: the same mission with the screen gone
 */
import { test, type Page } from '@playwright/test';
import type {} from '../../src/core/test-hook';
import type {} from '../../src/app/mission-boot';

const ON = process.env['UI_COST'] === '1';
const ROUNDS = Number(process.env['UI_COST_ROUNDS'] ?? 3);
const WINDOW_MS = Number(process.env['UI_COST_MS'] ?? 10_000);

interface Sample {
  frames: number;
  fps: number;
  medianMs: number;
  p95Ms: number;
  maxMs: number;
  longTasks: number;
  longTaskMs: number;
}

/** Samples the page for `ms`: rAF intervals plus long tasks. */
function sample(page: Page, ms: number): Promise<Sample> {
  return page.evaluate(
    (windowMs) =>
      new Promise<Sample>((resolve) => {
        const gaps: number[] = [];
        let long = 0;
        let longMs = 0;
        let observer: PerformanceObserver | null = null;
        try {
          observer = new PerformanceObserver((list) => {
            for (const e of list.getEntries()) {
              long++;
              longMs += e.duration;
            }
          });
          observer.observe({ entryTypes: ['longtask'] });
        } catch {
          observer = null;
        }
        const start = performance.now();
        let last = start;
        const tick = (now: number): void => {
          gaps.push(now - last);
          last = now;
          if (now - start < windowMs) {
            requestAnimationFrame(tick);
            return;
          }
          observer?.disconnect();
          const sorted = [...gaps.slice(1)].sort((a, b) => a - b);
          const at = (q: number): number =>
            sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
          const r1 = (v: number): number => Math.round(v * 10) / 10;
          resolve({
            frames: sorted.length,
            fps: r1((sorted.length * 1000) / (now - start)),
            medianMs: r1(at(0.5)),
            p95Ms: r1(at(0.95)),
            maxMs: r1(sorted[sorted.length - 1] ?? 0),
            longTasks: long,
            longTaskMs: Math.round(longMs),
          });
        };
        requestAnimationFrame(tick);
      }),
    ms,
  );
}

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)] ?? 0;
};

function summarise(rows: Sample[]): Record<string, number> {
  return {
    rounds: rows.length,
    fps: median(rows.map((r) => r.fps)),
    medianMs: median(rows.map((r) => r.medianMs)),
    p95Ms: median(rows.map((r) => r.p95Ms)),
    maxMs: Math.max(...rows.map((r) => r.maxMs)),
    longTasks: rows.reduce((a, r) => a + r.longTasks, 0),
    longTaskMs: rows.reduce((a, r) => a + r.longTaskMs, 0),
  };
}

test.describe('Low cost of the title scene and the loading screen', () => {
  test.skip(!ON, 'opt-in: UI_COST=1');

  test('title scene: harbour alone against harbour with the 3D ship', async ({ page }, info) => {
    test.setTimeout(900_000);
    const rows: Record<'harbour' | 'harbour+ship', Sample[]> = {
      harbour: [],
      'harbour+ship': [],
    };
    for (let round = 0; round < ROUNDS; round++) {
      for (const [name, flag] of [
        ['harbour', '0'],
        ['harbour+ship', '1'],
      ] as const) {
        await page.goto(`/?test=1&preset=low&renderer=webgl2&notice=0&audio=0&titleship=${flag}`);
        await page.waitForFunction(() => window.__title?.phase() !== undefined, null, {
          timeout: 120_000,
        });
        if (flag === '1') {
          await page
            .locator('[data-testid="title-ship"]')
            .waitFor({ state: 'attached', timeout: 90_000 })
            .catch(() => undefined);
        }
        // Let the first paints and the pack warm-up settle.
        await page.waitForTimeout(4000);
        const ship = await page.locator('[data-testid="title-ship"]').count();
        const s = await sample(page, WINDOW_MS);
        rows[name].push(s);
        console.log(JSON.stringify({ test: 'title', round, name, shipCanvas: ship, ...s }));
      }
    }
    const summary = {
      harbour: summarise(rows.harbour),
      'harbour+ship': summarise(rows['harbour+ship']),
    };
    console.log(`TITLE ${JSON.stringify(summary)}`);
    await info.attach('title-cost.json', {
      body: JSON.stringify({ rows, summary }, null, 2),
      contentType: 'application/json',
    });
  });

  test('loading screen with its tips: held up against gone, over a running mission', async ({
    page,
  }, info) => {
    test.setTimeout(900_000);
    const rows: Record<'loading-held' | 'no-loading', Sample[]> = {
      'loading-held': [],
      'no-loading': [],
    };
    const facts: string[] = [];
    for (let round = 0; round < ROUNDS; round++) {
      for (const name of ['loading-held', 'no-loading'] as const) {
        const hold = name === 'loading-held' ? 60_000 : 0;
        // intervalMs is not a query switch; the fact changes every 8 s, inside a 10 s window.
        await page.goto(
          `/?mission=a4-lexington-green&test=1&autostep=1&skipIntro=1&preset=low&renderer=webgl2&notice=0&audio=0&loadingHold=${hold}`,
        );
        await page.waitForFunction(() => window.__mission !== undefined, null, {
          timeout: 180_000,
        });
        await page.waitForTimeout(2000);
        const up = await page.locator('[data-testid="loading"]').count();
        if (name === 'loading-held') {
          facts.push(
            (await page.locator('[data-testid="loading"]').first().innerText()).replace(
              /\s+/g,
              ' ',
            ),
          );
        }
        const s = await sample(page, WINDOW_MS);
        rows[name].push(s);
        console.log(JSON.stringify({ test: 'loading', round, name, screenUp: up, ...s }));
      }
    }
    const summary = {
      'loading-held': summarise(rows['loading-held']),
      'no-loading': summarise(rows['no-loading']),
    };
    console.log(`LOADING ${JSON.stringify(summary)}`);
    console.log(`LOADING facts ${JSON.stringify(facts)}`);
    await info.attach('loading-cost.json', {
      body: JSON.stringify({ rows, summary, facts }, null, 2),
      contentType: 'application/json',
    });
  });
});
