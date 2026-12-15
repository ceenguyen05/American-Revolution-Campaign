/**
 * UI-10: a mission that cannot start is never silent. The scene's code chunk is blocked, so the
 * boot rejects after Play: the loading screen comes down, the title menu is back with a plain
 * notice (Retry, Back), the failure is logged to the console, and the next Play loads a clean page.
 *
 * Headless like every other spec.
 */
import { expect, test, type Page } from '@playwright/test';
import type {} from '../../src/app/main-app';

const QUERY = 'preset=low&renderer=webgl2&skipIntro=1&notice=0&audio=0';

async function blockScene(page: Page): Promise<void> {
  await page.route(/\/assets\/test-scene-[^/]*\.js$/, (route) => route.abort());
}

async function playFromMenu(page: Page): Promise<void> {
  await page.goto(`/?${QUERY}`);
  await page.waitForFunction(
    () => (window as unknown as { __title?: unknown }).__title !== undefined,
  );
  await page.getByTestId('title-begin').click();
  await page.getByTestId('menu-campaign').click();
  await page
    .locator('[data-testid="mission-row"][data-id="a4-midnight-ride"]')
    .getByTestId('mission-play')
    .click();
}

test.describe('a failed mission start', () => {
  // The offline worker serves the scene chunk from its cache, past `page.route`; keep it out.
  test.use({ serviceWorkers: 'block' });
  test('shows a notice over the title menu, with Retry and Back', async ({ page }) => {
    const logged: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') logged.push(m.text());
    });
    await blockScene(page);
    await playFromMenu(page);

    const notice = page.getByTestId('start-failed');
    await expect(notice).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('start-failed-text')).toHaveText(
      'The mission could not start. Please try again.',
    );
    await expect(page.getByTestId('start-failed-retry')).toBeVisible();
    await expect(page.getByTestId('start-failed-back')).toBeVisible();
    // The loading screen is gone and the title menu is the page again.
    await expect(page.getByTestId('loading')).toHaveCount(0);
    await expect(page.getByTestId('title-menu')).toBeVisible();
    expect(await page.evaluate(() => window.__title!.phase())).toBe('menu');
    expect(logged.some((t) => t.includes('could not start'))).toBe(true);
    // Nothing a player reads names a tool.
    const shown = (await page.locator('body').innerText()).toLowerCase();
    for (const word of ['claude', 'anthropic', 'opengame']) expect(shown).not.toContain(word);

    // Back closes the notice and leaves the menu.
    await page.getByTestId('start-failed-back').click();
    await expect(notice).toHaveCount(0);
    await expect(page.getByTestId('title-menu')).toBeVisible();
    expect(await page.evaluate(() => window.__title!.phase())).toBe('menu');
  });

  test('Retry starts the mission again on a fresh page load', async ({ page }) => {
    await blockScene(page);
    await playFromMenu(page);
    await expect(page.getByTestId('start-failed')).toBeVisible({ timeout: 30_000 });
    // Lift the block: the retry is a page load of `?mission=a4-midnight-ride`.
    await page.unroute(/\/assets\/test-scene-[^/]*\.js$/);
    await Promise.all([
      page.waitForURL(/mission=a4-midnight-ride/),
      page.getByTestId('start-failed-retry').click(),
    ]);
    await expect(page.getByTestId('start-failed')).toHaveCount(0);
    // The mission boots this time: the title is replaced by the scene.
    await expect(page.getByTestId('title')).toHaveCount(0, { timeout: 30_000 });
    await expect(page.locator('canvas').first()).toBeAttached({ timeout: 60_000 });
  });
});

test('a browser with no 3D drawing gets a plain notice instead of a boot that cannot work', async ({
  page,
}) => {
  // What such a browser reports: no WebGL2 context and no WebGPU.
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      id: string,
      o?: unknown,
    ) {
      if (id === 'webgl2' || id === 'webgl' || id === 'webgpu') return null;
      return real.call(this, id as '2d', o as CanvasRenderingContext2DSettings);
    } as typeof real;
    Object.defineProperty(navigator, 'gpu', { value: undefined, configurable: true });
  });
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto(`/?preset=low&notice=0&audio=0`);
  await page.waitForFunction(
    () => (window as unknown as { __title?: unknown }).__title !== undefined,
  );
  await page.getByTestId('title-begin').click();
  await page.getByTestId('menu-campaign').click();
  await page
    .locator('[data-testid="mission-row"][data-id="a4-midnight-ride"]')
    .getByTestId('mission-play')
    .click();

  await expect(page.getByTestId('cannot-draw')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('cannot-draw-text')).toContainText('3D graphics');
  await expect(page.getByTestId('start-failed-retry')).toHaveCount(0);
  await expect(page.getByTestId('loading')).toHaveCount(0);
  expect(requests.some((u) => /\/assets\/test-scene-/.test(u))).toBe(false);
  await page.getByTestId('cannot-draw-back').click();
  await expect(page.getByTestId('cannot-draw')).toHaveCount(0);
  await expect(page.getByTestId('title-menu')).toBeVisible();
});
