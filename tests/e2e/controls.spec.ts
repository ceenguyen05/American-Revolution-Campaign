/**
 * UI-09: the Settings Controls tab. Rebinding melee (F) on the title and in the pause menu,
 * conflicts, Escape and Delete while a binding waits for a key, persistence across a reload,
 * the live input device (`window.__mission.keybinds()` / `held()`), and the How to Play table
 * reading the saved binding.
 *
 * Headless like every other spec. No real sound is needed (`audio=0`).
 */
import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__title` and `window.__mission` declarations.
import type {} from '../../src/app/main-app';
import type {} from '../../src/app/mission-boot';

const TITLE = 'preset=low&renderer=webgl2&skipIntro=1&notice=0&audio=0';
const MISSION = `${TITLE}&mission=a4-midnight-ride&test=1&autostep=1`;
const SETTINGS_KEY = 'american-revolution-campaign:settings';

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) {
      errors.push(m.text());
    }
  });
  page.on('response', (r) => {
    if (r.status() >= 400 && !r.url().includes('/dev-assets/') && !r.url().includes('/packs/')) {
      errors.push(`${r.status()} ${r.url()}`);
    }
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

async function openTitleControls(page: Page): Promise<void> {
  await page.goto(`/?${TITLE}`);
  await page.waitForFunction(() => window.__title !== undefined, null, { timeout: 60_000 });
  await page.getByTestId('title-begin').click();
  await expect(page.getByTestId('title-menu')).toBeVisible();
  await page.getByTestId('menu-settings').click();
  await expect(page.getByTestId('settings')).toBeVisible();
  await page.getByTestId('settings-tab-controls').click();
  await expect(page.getByTestId('settings-controls')).toBeVisible();
}

async function openMission(page: Page): Promise<void> {
  await page.goto(`/?${MISSION}`);
  await page.waitForFunction(() => window.__mission !== undefined, null, { timeout: 60_000 });
  await expect
    .poll(() => page.evaluate(() => (window.__mission!.summary() as { phase?: string }).phase), {
      timeout: 60_000,
    })
    .toBe('play');
}

async function pauseControls(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('pause')).toBeVisible();
  await page.getByTestId('pause-settings').click();
  await expect(page.getByTestId('settings')).toBeVisible();
  await page.getByTestId('settings-tab-controls').click();
  await expect(page.getByTestId('settings-controls')).toBeVisible();
}

const slot = (page: Page, action: string, n = 0) => page.getByTestId(`controls-${action}-${n}`);
const status = (page: Page) => page.getByTestId('settings-controls-status');

/** Click a binding, then press the new key. */
async function rebindTo(page: Page, action: string, key: string, n = 0): Promise<void> {
  await slot(page, action, n).click();
  await expect(slot(page, action, n)).toHaveAttribute('data-listening', 'true');
  await page.keyboard.press(key);
}

const saved = (page: Page) =>
  page.evaluate((k) => {
    const raw = JSON.parse(localStorage.getItem(k) ?? '{}') as {
      keybinds?: Record<string, string[]>;
    };
    return raw.keybinds;
  }, SETTINGS_KEY);

const deviceBinds = (page: Page) => page.evaluate(() => window.__mission!.keybinds());

test.describe('Settings > Controls', () => {
  test('the tab lists every action, with Butt stroke on F', async ({ page }) => {
    const errors = watchErrors(page);
    await openTitleControls(page);
    for (const id of [
      'forward',
      'back',
      'left',
      'right',
      'run',
      'jump',
      'crouch',
      'interact',
      'fire',
      'aim',
      'reload',
      'tend',
      'melee',
      'bayonet',
    ]) {
      await expect(page.getByTestId(`controls-row-${id}`)).toBeVisible();
    }
    await expect(page.getByTestId('controls-row-melee')).toContainText('Butt stroke');
    await expect(slot(page, 'melee')).toHaveText('F');
    await expect(slot(page, 'bayonet')).toHaveText('B');
    await expect(slot(page, 'fire')).toHaveText('Left mouse');
    await expect(page.getByTestId('settings-general')).toBeHidden();
    await page.getByTestId('settings-tab-general').click();
    await expect(page.getByTestId('settings-general')).toBeVisible();
    await expect(page.getByTestId('settings-controls-body')).toBeHidden();
    expect(errors).toEqual([]);
  });

  test('rebinding melee on the title is saved, survives a reload and shows in How to Play', async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await openTitleControls(page);
    await rebindTo(page, 'melee', 'KeyG');
    await expect(slot(page, 'melee')).toHaveText('G');
    await expect(status(page)).toContainText('Butt stroke: G');
    expect((await saved(page))?.['melee']).toEqual(['KeyG']);

    await openTitleControls(page); // a reload
    await expect(slot(page, 'melee')).toHaveText('G');
    await expect(slot(page, 'reload')).toHaveText('R');

    // How to Play reads the saved binding.
    await page.getByTestId('settings-back').click();
    await page.getByTestId('menu-how-to-play').click();
    const row = page.getByTestId('front-how-to-play').getByRole('row', { name: /Butt stroke/ });
    await expect(row).toContainText('G');
    await expect(row).not.toContainText(/\bF\b/);
    await page.keyboard.press('Escape');

    // Restore defaults clears the save and the row.
    await page.getByTestId('menu-settings').click();
    await page.getByTestId('settings-tab-controls').click();
    await page.getByTestId('settings-controls-reset').click();
    await expect(slot(page, 'melee')).toHaveText('F');
    expect(await saved(page)).toEqual({});
    expect(errors).toEqual([]);
  });

  test('a taken key moves, an empty action says so, Escape cancels and Delete clears', async ({
    page,
  }) => {
    await openTitleControls(page);
    // R is Reload: melee takes it, Reload is left with nothing.
    await rebindTo(page, 'melee', 'KeyR');
    await expect(slot(page, 'melee')).toHaveText('R');
    await expect(slot(page, 'reload')).toHaveText('Not bound');
    await expect(status(page)).toContainText('Moved from Reload');
    await expect(status(page)).toContainText('Reload has no key now');

    // Escape while listening cancels the change and stays in Settings.
    await slot(page, 'jump').click();
    await expect(slot(page, 'jump')).toHaveAttribute('data-listening', 'true');
    await page.keyboard.press('Escape');
    await expect(slot(page, 'jump')).toHaveAttribute('data-listening', 'false');
    await expect(slot(page, 'jump')).toHaveText('Space');
    await expect(page.getByTestId('settings')).toBeVisible();

    // Keys the page keeps are refused and the binding keeps listening.
    await slot(page, 'jump').click();
    await page.keyboard.press('Tab');
    await expect(status(page)).toContainText('Tab');
    await expect(slot(page, 'jump')).toHaveAttribute('data-listening', 'true');
    await page.keyboard.press('KeyQ');
    await expect(slot(page, 'jump')).toHaveText('Q');

    // Delete clears one slot (forward has W and Up by default).
    await slot(page, 'forward', 1).click();
    await page.keyboard.press('Delete');
    await expect(slot(page, 'forward', 1)).toHaveCount(0);
    await expect(slot(page, 'forward', 0)).toHaveText('W');
    // The add button gives a second binding to an action that has one.
    await page.getByTestId('controls-interact-add').click();
    await page.keyboard.press('KeyX');
    await expect(slot(page, 'interact', 1)).toHaveText('X');
    expect((await saved(page))?.['interact']).toEqual(['KeyE', 'KeyX']);
  });

  test('in a mission, a remap reaches the input device at once and again after a reload', async ({
    page,
  }) => {
    test.slow();
    const errors = watchErrors(page);
    await openMission(page);
    expect((await deviceBinds(page))?.['melee']).toEqual(['KeyF']);

    await pauseControls(page);
    await rebindTo(page, 'melee', 'KeyG');
    await expect(slot(page, 'melee')).toHaveText('G');
    // The pause menu stayed up while keys were being captured.
    await expect(page.getByTestId('pause')).toBeVisible();
    expect((await deviceBinds(page))?.['melee']).toEqual(['KeyG']);
    expect((await saved(page))?.['melee']).toEqual(['KeyG']);

    // Escape while listening belongs to the tab: the pause menu stays.
    await slot(page, 'jump').click();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pause')).toBeVisible();
    await expect(page.getByTestId('settings')).toBeVisible();

    await page.getByTestId('settings-back').click();
    await page.getByTestId('pause-resume').click();
    await expect(page.getByTestId('pause')).toBeHidden();
    // The new key is the butt stroke; the old one is not.
    await page.keyboard.down('KeyF');
    expect(await page.evaluate(() => window.__mission!.held('melee'))).toBe(false);
    await page.keyboard.up('KeyF');
    await page.keyboard.down('KeyG');
    expect(await page.evaluate(() => window.__mission!.held('melee'))).toBe(true);
    await page.keyboard.up('KeyG');

    // A fresh page load starts the mission with the saved table.
    await openMission(page);
    expect((await deviceBinds(page))?.['melee']).toEqual(['KeyG']);
    expect(errors).toEqual([]);
  });
});
