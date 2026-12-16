/**
 * L-47: the missions that start near a map edge, on Medium and High (the edge haze in sky.ts now
 * fades in between 25 m and 90 m from the camera instead of fogging everything near the edge).
 * Opt-in: `EDGE_HAZE=1 [PW_GPU=1]`, on a build that carries every mission (the all-missions scratch
 * build, served on 4280). For each start within 160 m of an edge it keeps two shots per preset in
 * docs/qa/edge-haze/: at the spawn heading and turned to face the nearest edge. The test fails only
 * on a page error; the pictures are for the eye.
 */
import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import type {} from '../../src/app/mission-boot';
import type {} from '../../src/core/test-hook';

const ON = process.env['EDGE_HAZE'] === '1';
const OUT = 'docs/qa/edge-haze';

interface Start {
  id: string;
  /** A later stage to go to (the checkpoint is restored with this stage), or null for the first. */
  stage: string | null;
  /** Heading toward the nearest edge, degrees (0 north, 90 east). */
  edgeHeading: number;
  /** Distance from the spawn to that edge, metres. */
  edge: number;
}

// From the data: spawn against `sizeMeters`, every map start within 160 m of an edge.
const STARTS: Start[] = [
  { id: 'a1-below-deck', stage: null, edgeHeading: 180, edge: 10 },
  { id: 'a2-great-meadows', stage: null, edgeHeading: 270, edge: 33 },
  { id: 'a1-road-south', stage: null, edgeHeading: 0, edge: 50 },
  { id: 'a4-midnight-ride', stage: 's-ride', edgeHeading: 90, edge: 55 },
  { id: 'a3-teapot', stage: 'st-wharf', edgeHeading: 270, edge: 65 },
  { id: 'a5-trenton', stage: null, edgeHeading: 270, edge: 100 },
  { id: 'a5-trenton', stage: 'trenton', edgeHeading: 0, edge: 100 },
  { id: 'a4-night-crossing', stage: null, edgeHeading: 90, edge: 138 },
];

const swapsOf = (page: Page): Promise<number> =>
  page.evaluate(
    () =>
      (window.__game!.state().sections['level-stage'] as { swaps?: number } | undefined)?.swaps ??
      0,
  );

async function settle(page: Page): Promise<void> {
  await page.evaluate(() => window.__game!.step(90));
  await page.waitForTimeout(4000);
  await page.evaluate(() => window.__game!.step(30));
}

test.describe('map-edge starts on Medium and High', () => {
  test.skip(!ON, 'opt-in: EDGE_HAZE=1 with a build that carries every mission');
  test.use({ viewport: { width: 1280, height: 720 } });
  mkdirSync(OUT, { recursive: true });

  for (const preset of ['medium', 'high'] as const) {
    for (const s of STARTS) {
      const name = `${s.id}${s.stage ? `-${s.stage}` : ''}`;
      test(`${name} on ${preset} (${s.edge} m from the edge)`, async ({ page }) => {
        test.setTimeout(420_000);
        const errors: string[] = [];
        page.on('pageerror', (e) => errors.push(e.message));
        page.on('console', (m) => {
          if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) {
            errors.push(m.text());
          }
        });
        await page.goto(
          `/?mission=${s.id}&test=1&preset=${preset}&renderer=webgl2&skipIntro=1&notice=0&audio=0&autostep=1`,
        );
        await page.waitForFunction(
          () =>
            window.__mission !== undefined && !document.querySelector('[data-testid="loading"]'),
          null,
          { timeout: 240_000 },
        );
        await page.evaluate(() => window.__game!.step(60));
        if (s.stage) {
          const before = await swapsOf(page);
          // Some missions save their first checkpoint a little after the start.
          for (let i = 0; i < 40; i++) {
            if (await page.evaluate(() => window.__game!.mission.lastCheckpoint() !== null)) break;
            await page.evaluate(() => window.__game!.step(120));
          }
          // Restore the first checkpoint with the stage set.
          await page.evaluate((stage) => {
            const cp = window.__game!.mission.lastCheckpoint();
            if (!cp) return;
            const there = structuredClone(cp) as { runtime: { stage: string } };
            there.runtime.stage = stage;
            window.__game!.mission.restore(there as never);
          }, s.stage);
          await expect
            .poll(
              async () => {
                await page.evaluate(() => window.__game!.step(10));
                return swapsOf(page);
              },
              { timeout: 120_000, intervals: [250] },
            )
            .toBeGreaterThan(before);
        }
        await settle(page);
        await page.screenshot({
          path: `${OUT}/${name}-${preset}-spawn.jpg`,
          type: 'jpeg',
          quality: 70,
        });
        await page.evaluate(
          (deg) => window.__game!.command('level', 'look', deg, 0),
          s.edgeHeading,
        );
        await page.evaluate(() => window.__game!.step(20));
        await page.waitForTimeout(1500);
        await page.screenshot({
          path: `${OUT}/${name}-${preset}-edge.jpg`,
          type: 'jpeg',
          quality: 70,
        });
        expect(errors).toEqual([]);
      });
    }
  }
});
