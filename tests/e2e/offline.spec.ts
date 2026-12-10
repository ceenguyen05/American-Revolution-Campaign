import { expect, test } from '@playwright/test';

// Runs against `npm run preview` (a production build), where the service worker registers.
test('boots offline after one online visit', async ({ page, context }) => {
  test.slow(); // heavy: a busy machine (parallel runs) needs the longer timeout
  await page.goto('/');
  await expect(page.getByTestId('version')).toHaveText('v1.0.0');

  // Registration happens after `load`; wait until the worker controls the page.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), {
      timeout: 15_000,
    })
    .toBe(true);

  const caches = await page.evaluate(() => globalThis.caches.keys());
  expect(caches.filter((n) => n.startsWith('arc-shell-'))).toHaveLength(1);

  await context.setOffline(true);
  try {
    await page.reload();
    await expect(page).toHaveTitle('American Revolution: Campaign');
    await expect(page.getByTestId('version')).toHaveText('v1.0.0');
    // Deep links boot from the cached shell too.
    await page.goto('/anywhere/else?x=1');
    await expect(page.getByTestId('version')).toHaveText('v1.0.0');
  } finally {
    await context.setOffline(false);
  }
});

test('does not register a worker under ?test=1', async ({ page }) => {
  await page.goto('/?test=1');
  await page.waitForFunction(() => window.__game !== undefined);
  const state = await page.evaluate(async () => {
    await window.__game?.ready();
    return {
      sw: window.__game?.state().sections.sw,
      regs: (await navigator.serviceWorker.getRegistrations()).length,
    };
  });
  expect(state.sw).toEqual({ status: 'disabled' });
  expect(state.regs).toBe(0);
});
