/**
 * L-53: frame rate limit, resolution scale, shadows, grass, post effects and difficulty in
 * Settings, by keyboard, saved across a reload, and live in the pause menu of a running mission.
 * Headless like every other spec. No real sound is needed (`audio=0`).
 */
import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__mission`, `window.__title` and `window.__game` declarations.
import type {} from '../../src/app/main-app';
import type {} from '../../src/app/mission-boot';
import type {} from '../../src/core/test-hook';

const TITLE = 'preset=low&renderer=webgl2&skipIntro=1&notice=0&audio=0';
const MISSION = 'preset=low&renderer=webgl2&skipIntro=1&mission=a4-midnight-ride&test=1&autostep=1';

async function openTitleSettings(page: Page): Promise<void> {
  await page.goto(`/?${TITLE}`);
  await page.waitForFunction(() => window.__title !== undefined, null, { timeout: 60_000 });
  await page.getByTestId('title-begin').click();
  await page.getByTestId('menu-settings').click();
  await expect(page.getByTestId('settings')).toBeVisible();
}

test('the finer graphics picks and difficulty work by keyboard and are kept', async ({ page }) => {
  await openTitleSettings(page);
  const on = (id: string) => expect(page.getByTestId(id)).toHaveAttribute('aria-checked', 'true');

  // Frame rate: arrow keys step Preset, 30, 60.
  await on('settings-framecap-preset');
  await page.getByTestId('settings-framecap-preset').focus();
  await page.keyboard.press('ArrowRight');
  await on('settings-framecap-30');
  await page.keyboard.press('ArrowRight');
  await on('settings-framecap-60');

  // Resolution: the slider is off until the Preset box is cleared.
  await expect(page.getByTestId('settings-resscale')).toBeDisabled();
  await expect(page.getByTestId('settings-resscale-value')).toHaveText('75%');
  await page.getByTestId('settings-resscale-auto').uncheck();
  await expect(page.getByTestId('settings-resscale')).toBeEnabled();
  await page.getByTestId('settings-resscale').focus();
  await page.keyboard.press('Home');
  await expect(page.getByTestId('settings-resscale-value')).toHaveText('50%');

  await page.getByTestId('settings-shadows-off').click();
  await page.getByTestId('settings-grass-half').click();
  await page.getByTestId('settings-postfx-off').click();
  await page.getByTestId('settings-difficulty-story').click();
  await on('settings-difficulty-story');
  await page.getByTestId('settings-difficulty-story').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await on('settings-difficulty-veteran');

  await page.reload();
  await openTitleSettings(page);
  await on('settings-framecap-60');
  await expect(page.getByTestId('settings-resscale-value')).toHaveText('50%');
  await expect(page.getByTestId('settings-resscale-auto')).not.toBeChecked();
  await on('settings-shadows-off');
  await on('settings-grass-half');
  await on('settings-postfx-off');
  await on('settings-difficulty-veteran');

  // Back to the preset's own values.
  await page.getByTestId('settings-framecap-preset').click();
  await page.getByTestId('settings-resscale-auto').check();
  await page.getByTestId('settings-shadows-preset').click();
  await page.getByTestId('settings-grass-preset').click();
  await page.getByTestId('settings-postfx-preset').click();
  await expect(page.getByTestId('settings-resscale-value')).toHaveText('75%');
});

test('the same rows live in the pause menu and reach the engine', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto(`/?${MISSION}`);
  await page.waitForFunction(() => window.__mission !== undefined, null, { timeout: 90_000 });
  await expect
    .poll(() => page.evaluate(() => (window.__mission!.summary() as { phase?: string }).phase), {
      timeout: 90_000,
    })
    .toBe('play');
  await page.keyboard.press('Escape');
  await page.getByTestId('pause-settings').click();
  await page.getByTestId('settings-framecap-30').click();
  await page.getByTestId('settings-difficulty-veteran').click();
  await page.getByTestId('settings-resscale-auto').uncheck();
  await page.getByTestId('settings-resscale').fill('60');
  const sections = () =>
    page.evaluate(() => {
      const s = window.__game!.state().sections as Record<string, Record<string, unknown>>;
      return { graphics: s['graphics'], difficulty: s['difficulty'] };
    });
  await expect.poll(async () => (await sections()).difficulty).toBe('veteran');
  const g = (await sections()).graphics as { frameCap: unknown };
  expect(g.frameCap).toBe(30);
});
