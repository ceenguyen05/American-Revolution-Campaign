import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__game` declaration.
import type {} from '../../src/core/test-hook';

/**
 * Collects console errors, page errors and failed requests (by URL) so each test can
 * assert a clean boot.
 */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`);
  });
  return errors;
}

test('?test=1 installs the hook; the sim only moves when stepped', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?test=1&seed=42');
  await page.waitForFunction(() => window.__game !== undefined);
  await page.evaluate(() => window.__game!.ready());

  // Let real frames run: manual-step mode must not advance the sim.
  await page.waitForFunction(() => window.__game!.state().frames > 10);
  const before = await page.evaluate(() => window.__game!.state());
  expect(before.ready).toBe(true);
  expect(before.test).toBe(true);
  expect(before.seed).toBe('42');
  expect(before.steps).toBe(0);

  const after = await page.evaluate(() => window.__game!.step(120));
  expect(after.steps).toBe(120);
  expect(after.simSeconds).toBeCloseTo(2, 6);
  expect(await page.evaluate(() => window.__game!.version)).toBe('1.0.0');
  expect(errors).toEqual([]);
});

test('no hook and no debug panel without the flags', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await expect(page.getByTestId('version')).toHaveText('v1.0.0');
  expect(await page.evaluate(() => window.__game)).toBeUndefined();
  await expect(page.getByTestId('debug-panel')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('?debug mounts the debug panel with the core sections', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?debug');
  const panel = page.getByTestId('debug-panel');
  await expect(panel).toBeVisible();
  for (const section of ['Loop', 'Time', 'Events', 'World']) {
    await expect(panel.getByText(section, { exact: true })).toBeVisible();
  }
  // Backquote hides it.
  await page.keyboard.press('Backquote');
  await expect(panel).toBeHidden();
  expect(errors).toEqual([]);
});
