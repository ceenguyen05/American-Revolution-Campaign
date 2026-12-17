import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__game` declaration.
import type {} from '../../src/core/test-hook';

/**
 * E-12c: scrolling grass and water in the test scene (`&grass=1`, `&water=1`). Headless
 * smoke: both systems draw exactly one call each, the commands switch them, the picture
 * changes with them and the renderer reports no errors. Real-GPU cost is measured by
 * perf-soak.spec.ts (PW_GPU=1).
 */

interface RenderState {
  framesRendered: number;
  drawCalls: number;
  rendererErrors: number;
  grass?: { blades: number; density: number; on: boolean; segments: number };
  water?: { level: number; on: boolean };
}

const render = (page: Page): Promise<RenderState> =>
  page.evaluate(() => window.__game!.state().sections.render as RenderState);

async function open(page: Page, query: string): Promise<void> {
  await page.goto(
    `/?scene=test&test=1&seed=7&preset=low&renderer=webgl2&autostep=1&cam=0,2,-20,0,-8&hour=10${query}`,
  );
  await page.waitForFunction(() => window.__game !== undefined);
  await page.evaluate(() => window.__game!.ready());
  await page.waitForFunction(
    () => ((window.__game!.state().sections.render as RenderState)?.framesRendered ?? 0) > 5,
    null,
    { timeout: 60_000 },
  );
}

/**
 * Draw calls of a frame drawn after the last command (`step` runs the sim without drawing).
 * Nothing casts meanwhile: on Low the sun's shadow is redrawn only on some frames, which
 * would otherwise count about 100 draws more than their neighbours.
 */
async function draws(page: Page): Promise<number> {
  await page.evaluate(async () => {
    const game = window.__game!;
    const frames = (): number => (game.state().sections.render as RenderState).framesRendered;
    game.command('render', 'diag', 'cast', '*:0');
    game.step(3);
    const from = frames();
    while (frames() < from + 2) await new Promise((done) => requestAnimationFrame(done));
  });
  return (await render(page)).drawCalls;
}

/** Waits until the draw count is the same on four reads in a row (the body and props load first). */
async function settle(page: Page): Promise<void> {
  // The body adds draws when it arrives, and a slow load can hold one count for seconds before
  // that. The speech pass is registered after the bodies are in the scene.
  await page.waitForFunction(() => window.__game!.state().sections.speech !== undefined, null, {
    timeout: 60_000,
  });
  await expect
    .poll(
      async () => {
        const seen: number[] = [];
        for (let i = 0; i < 4; i++) {
          seen.push(await draws(page));
          await page.waitForTimeout(250);
        }
        return new Set(seen).size;
      },
      { timeout: 60_000, intervals: [100] },
    )
    .toBe(1);
}

test('grass and water are one draw call each and switch off cleanly', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page, '&grass=1&water=1');
  await settle(page);
  const r = await render(page);
  expect(r.grass?.blades).toBeGreaterThanOrEqual(25_000);
  expect(r.grass?.segments).toBe(2); // Low
  expect(r.water?.level).toBe(-4.5);
  const both = await draws(page);
  await page.evaluate(() => window.__game!.command('grass', 'enabled', false));
  const noGrass = await draws(page);
  await page.evaluate(() => window.__game!.command('water', 'enabled', false));
  const none = await draws(page);
  expect(both - noGrass).toBe(1);
  expect(noGrass - none).toBe(1);
  // Density 0 draws nothing, half density draws the one call. Each count is read next to
  // an off reading, since the scene's other draws change while the body and props load.
  await page.evaluate(() => window.__game!.command('grass', 'enabled', true));
  await page.evaluate(() => window.__game!.command('grass', 'density', 0));
  const zero = await draws(page);
  await page.evaluate(() => window.__game!.command('grass', 'enabled', false));
  const off = await draws(page);
  expect(zero).toBe(off);
  await page.evaluate(() => window.__game!.command('grass', 'enabled', true));
  await page.evaluate(() => window.__game!.command('grass', 'density', 0.5));
  expect((await draws(page)) - off).toBe(1);
  expect((await render(page)).rendererErrors).toBe(0);
  expect(errors).toEqual([]);
});

test('the grass and the water change the picture', async ({ page }) => {
  test.setTimeout(120_000);
  await open(page, '&grass=1&water=1');
  await page.evaluate(() => window.__game!.step(10));
  const withBoth = await page.screenshot();
  await page.evaluate(() => window.__game!.command('grass', 'enabled', false));
  await page.evaluate(() => window.__game!.step(3));
  const noGrass = await page.screenshot();
  await page.evaluate(() => window.__game!.command('water', 'enabled', false));
  await page.evaluate(() => window.__game!.step(3));
  const none = await page.screenshot();
  expect(withBoth.equals(noGrass)).toBe(false);
  expect(noGrass.equals(none)).toBe(false);
});

test('without the flags nothing is added', async ({ page }) => {
  test.setTimeout(120_000);
  await open(page, '');
  const r = await render(page);
  expect(r.grass).toBeUndefined();
  expect(r.water).toBeUndefined();
  await expect(page.evaluate(() => window.__game!.command('grass'))).rejects.toThrow(
    /no command named grass/,
  );
});
