/**
 * L-47: a level stage swap gives back what it uploaded (M15, start to Trenton and back).
 * Opt-in: `STAGE_SWAP=1`, and the build served on 4280 must carry M15 (the all-missions scratch
 * build: `ARC_DEV_PACK=0 npx vite build -c tools/perf/vite.all-missions.config.mjs --outDir <dir>
 * --emptyOutDir --bypass-lock`, then `npx vite preview --outDir <dir> --port 4280`).
 *
 * The level's disposer used `removeFromParent()` alone, so each swap stranded its prop geometries
 * on the GPU (about 100 a round trip). It now goes through `disposeGraph`. The check: after each
 * round trip `render diag watch report` lists no geometry that was uploaded, never disposed and no
 * longer in the scene (zero here, about 100 a trip before the fix), and the renderer's geometry
 * count does not climb from trip to trip.
 * The Trenton stage is reached by restoring the start checkpoint with its stage set to `trenton`
 * (what a stage-2 save restores to); the level follows the mission stage as in play.
 */
import { expect, test, type Page } from '@playwright/test';
import type {} from '../../src/app/mission-boot';
import type {} from '../../src/core/test-hook';

const ON = process.env['STAGE_SWAP'] === '1';
const ROUND_TRIPS = Number(process.env['STAGE_SWAP_TRIPS'] ?? 4);

interface Audit {
  sceneGeometries: number;
  gpuGeometries: number;
  gpuTextures: number;
}
interface Report {
  watched: number;
  orphans: number;
  textureOrphans: number;
  top: Array<[string, number]>;
}

const diag = <T>(page: Page, what: string, value?: string): Promise<T> =>
  page.evaluate(
    ([w, v]) =>
      (window.__game as unknown as { command(...a: unknown[]): unknown }).command(
        'render',
        'diag',
        w,
        v,
      ) as never,
    [what, value] as const,
  );

const stageOf = (page: Page): Promise<string> =>
  page.evaluate(() => (window.__mission!.summary() as { stage: string }).stage);

const swapsOf = (page: Page): Promise<number> =>
  page.evaluate(
    () =>
      (window.__game!.state().sections['level-stage'] as { swaps?: number } | undefined)?.swaps ??
      -1,
  );

async function settle(page: Page, want: string, swaps: number): Promise<void> {
  await expect
    .poll(
      async () => {
        await page.evaluate(() => window.__game!.step(30));
        return stageOf(page);
      },
      { timeout: 60_000 },
    )
    .toBe(want);
  // The swap builds the new ground and layout in real time; wait for it to finish.
  await expect
    .poll(
      async () => {
        await page.evaluate(() => window.__game!.step(10));
        return swapsOf(page);
      },
      { timeout: 90_000, intervals: [250] },
    )
    .toBeGreaterThanOrEqual(swaps);
  await page.evaluate(() => window.__game!.step(120));
  await page.waitForTimeout(1500);
}

test.describe('stage swap', () => {
  test.skip(!ON, 'opt-in: STAGE_SWAP=1 with a build that carries M15');

  test('M15 start to Trenton and back: the renderer does not keep growing', async ({ page }) => {
    test.setTimeout(900_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(
      '/?mission=a5-trenton&test=1&preset=low&renderer=webgl2&skipIntro=1&notice=0&audio=0',
    );
    await page.waitForFunction(
      () => window.__mission !== undefined && !document.querySelector('[data-testid="loading"]'),
      null,
      { timeout: 240_000 },
    );
    await page.evaluate(() => window.__game!.step(60));
    const start = await page.evaluate(() => window.__game!.mission.lastCheckpoint());
    expect(start, 'the start checkpoint exists').not.toBeNull();
    await diag(page, 'watch');

    const trips: Array<Audit & { orphans: number; textureOrphans: number }> = [];
    for (let i = 0; i < ROUND_TRIPS; i++) {
      await page.evaluate((cp) => {
        const there = structuredClone(cp) as { runtime: { stage: string } };
        there.runtime.stage = 'trenton';
        window.__game!.mission.restore(there as never);
      }, start);
      await settle(page, 'trenton', 2 * i + 1);
      await page.evaluate((cp) => window.__game!.mission.restore(cp as never), start);
      await settle(page, 'start', 2 * i + 2);
      const swaps = await swapsOf(page);
      const audit = await diag<Audit>(page, 'audit');
      const report = await diag<Report>(page, 'watch', 'report');
      trips.push({ ...audit, orphans: report.orphans, textureOrphans: report.textureOrphans });
      console.log(
        `SWAP ${i + 1} ${JSON.stringify({
          swaps,
          ...audit,
          orphans: report.orphans,
          tex: report.textureOrphans,
          top: report.top.slice(0, 3),
        })}`,
      );
    }
    // Nothing is stranded: no geometry that was uploaded, never disposed and no longer in the scene,
    // on any trip (before the fix this grew by about 100 a trip). The renderer's own count may move
    // with what is streaming in, but it does not climb by trip: from the third trip on it stays
    // within 15 geometries a trip of where it was (the old leak was ten times that).
    for (const [i, t] of trips.entries()) {
      expect(t.orphans, `orphaned geometries after trip ${i + 1}`).toBeLessThanOrEqual(5);
    }
    if (trips.length > 3) {
      const base = trips[2]!.gpuGeometries;
      const last = trips[trips.length - 1]!.gpuGeometries;
      expect(last - base, 'geometry growth after the third trip').toBeLessThanOrEqual(
        15 * (trips.length - 3),
      );
    }
    expect(errors).toEqual([]);
  });
});
