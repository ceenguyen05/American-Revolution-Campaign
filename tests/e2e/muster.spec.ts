/**
 * UI-13: the mission loading screen waits for the dressed crowd. Headless. The crowd's wait is
 * replaced by a stub (`window.__musterStub`, honoured with `?test=1` only) so the test holds and
 * releases it exactly:
 *   - the loading screen stays up, saying "Mustering the men", while the wait is pending, and the
 *     frame loop keeps running behind it; it comes down once the wait resolves;
 *   - a wait that never answers is cut off at its bound: the console logs it and the mission is
 *     revealed anyway;
 *   - a wait that rejects is logged and never blocks the mission;
 *   - with the real crowd (no stub) the screen comes down and the mission runs.
 */
import { expect, test, type Page } from '@playwright/test';
import type {} from '../../src/app/main-app';
import type {} from '../../src/app/muster';
import type {} from '../../src/core/test-hook';

const MISSION = 'a4-midnight-ride';
const QUERY = `mission=${MISSION}&test=1&preset=low&renderer=webgl2&skipIntro=1&notice=0&audio=0`;

declare global {
  interface Window {
    __musterRelease?: () => void;
  }
}

const frames = (page: Page): Promise<number> => page.evaluate(() => window.__game!.state().frames);

async function stubWait(page: Page, mode: 'hold' | 'never' | 'reject'): Promise<void> {
  await page.addInitScript((how) => {
    window.__musterStub = () =>
      how === 'reject'
        ? Promise.reject(new Error('stalled'))
        : new Promise((resolve) => {
            if (how === 'hold')
              window.__musterRelease = () => resolve({ dressed: 3, waiting: 0, timedOut: false });
          });
  }, mode);
}

function watchErrors(page: Page): string[] {
  const logged: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') logged.push(m.text());
  });
  return logged;
}

test.describe('loading screen and the dressed crowd', () => {
  test('stays up with an honest line until the wait resolves, frames still running', async ({
    page,
  }) => {
    await stubWait(page, 'hold');
    await page.goto(`/?${QUERY}`);
    const loading = page.getByTestId('loading');
    const status = page.getByTestId('loading-status');
    await expect(status).toHaveText('Mustering the men', { timeout: 60_000 });
    // The mission has loaded (the probe is up) but the screen is still over it.
    await page.waitForFunction(() => window.__mission !== undefined);

    const before = await frames(page);
    await page.waitForTimeout(1500);
    await expect(loading).toBeVisible();
    await expect(status).toHaveText('Mustering the men');
    // The facts carry on under the status line.
    await expect(page.getByTestId('loading-fact')).not.toBeEmpty();
    // The frame loop runs behind the overlay.
    expect(await frames(page)).toBeGreaterThan(before + 5);

    await page.evaluate(() => window.__musterRelease!());
    await expect(loading).toHaveCount(0, { timeout: 10_000 });
    expect(await page.evaluate(() => window.__mission?.id)).toBe(MISSION);
  });

  test('a wait that never answers times out, is logged and the mission is revealed', async ({
    page,
  }) => {
    const logged = watchErrors(page);
    await stubWait(page, 'never');
    await page.goto(`/?${QUERY}&musterTimeout=1500`);
    const status = page.getByTestId('loading-status');
    await expect(status).toHaveText('Mustering the men', { timeout: 60_000 });
    const t0 = Date.now();
    await expect(page.getByTestId('loading')).toHaveCount(0, { timeout: 20_000 });
    // Held for the bound, not dropped at once, and not forever.
    expect(Date.now() - t0).toBeGreaterThan(1000);
    expect(logged.some((t) => t.includes('not ready in time'))).toBe(true);
    // No failure notice: the mission runs.
    await expect(page.getByTestId('start-failed')).toHaveCount(0);
    expect(await page.evaluate(() => window.__mission?.id)).toBe(MISSION);
  });

  test('a rejected wait is logged and never blocks the mission', async ({ page }) => {
    const logged = watchErrors(page);
    await stubWait(page, 'reject');
    await page.goto(`/?${QUERY}`);
    await expect(page.getByTestId('loading')).toHaveCount(0, { timeout: 60_000 });
    await page.waitForFunction(() => window.__mission !== undefined);
    expect(logged.some((t) => t.includes('could not be made ready'))).toBe(true);
    await expect(page.getByTestId('start-failed')).toHaveCount(0);
  });

  test('with the real crowd the screen comes down and the mission runs', async ({ page }) => {
    const logged = watchErrors(page);
    await page.goto(`/?${QUERY}`);
    await expect(page.getByTestId('loading')).toHaveCount(0, { timeout: 60_000 });
    await page.waitForFunction(() => window.__mission !== undefined);
    await expect(page.getByTestId('start-failed')).toHaveCount(0);
    expect(logged.filter((t) => /ready|muster/i.test(t))).toEqual([]);
    expect(await frames(page)).toBeGreaterThan(5);
  });
});
