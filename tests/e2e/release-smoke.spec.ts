/**
 * L-48: every released mission loads from the production build, on a clean profile each.
 * Opt-in: `RELEASE_SMOKE=1` (24 loads, a long batch). Each mission is opened by URL on Low and
 * WebGL2; it must reach play with no page error, no console error and no failed request, packs
 * included. The line it prints has the time to play and the bytes fetched by then.
 */
import { expect, test } from '@playwright/test';
import type {} from '../../src/app/mission-boot';
import type {} from '../../src/core/test-hook';
import * as released from '../../src/missions/data/index';
import type { MissionDef } from '../../src/missions/schema';

const DEFS = Object.values(released)
  .filter((v): v is MissionDef => 'outcomes' in (v as object))
  .sort((a, b) => a.order - b.order);

test.describe('release smoke', () => {
  test.skip(process.env['RELEASE_SMOKE'] !== '1', 'opt-in: RELEASE_SMOKE=1');

  test('all 24 missions are exported', () => {
    expect(DEFS.map((d) => d.order)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
  });

  for (const def of DEFS) {
    test(`M${def.order} ${def.id} reaches play`, async ({ page }) => {
      test.setTimeout(420_000);
      const problems: string[] = [];
      let bytes = 0;
      page.on('pageerror', (e) => problems.push(`page: ${e.message}`));
      page.on('console', (m) => {
        if (m.type() === 'error') problems.push(`console: ${m.text()}`);
      });
      page.on('response', (r) => {
        if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`);
        bytes += Number(r.headers()['content-length'] ?? 0);
      });
      const t0 = Date.now();
      await page.goto(
        `/?mission=${def.id}&test=1&preset=low&renderer=webgl2&skipIntro=1&notice=0&audio=0&autostep=1`,
      );
      await page.waitForFunction(
        () => window.__mission !== undefined && !document.querySelector('[data-testid="loading"]'),
        null,
        { timeout: 300_000 },
      );
      const seconds = (Date.now() - t0) / 1000;
      await page.evaluate(() => window.__game!.step(120));
      expect(await page.evaluate(() => window.__mission!.id)).toBe(def.id);
      expect(
        await page.evaluate(() => (window.__mission!.summary() as { phase?: string }).phase),
      ).toBe('play');
      console.log(
        `SMOKE M${def.order} ${def.id}: ${seconds.toFixed(1)} s, ${(bytes / 1e6).toFixed(1)} MB`,
      );
      expect(problems).toEqual([]);
    });
  }
});
