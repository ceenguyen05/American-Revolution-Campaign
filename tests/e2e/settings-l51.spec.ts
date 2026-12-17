/**
 * L-51: mouse, view and volume settings, arrow keys on the choice rows, pausing while a choice
 * card is open, and a still title scene under reduced motion.
 *
 * Headless like every other spec. No real sound is needed: the audio probe reports the bus levels.
 */
import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__mission`, `window.__title` and `window.__game` declarations.
import type {} from '../../src/app/main-app';
import type {} from '../../src/app/mission-boot';
import type {} from '../../src/core/test-hook';

const TITLE = 'preset=low&renderer=webgl2&skipIntro=1&notice=0';
const MISSION = 'preset=low&renderer=webgl2&skipIntro=1&mission=a4-midnight-ride&test=1&autostep=1';

async function openSettingsFromTitle(page: Page): Promise<void> {
  await page.goto(`/?${TITLE}&audio=0`);
  await page.waitForFunction(() => window.__title !== undefined, null, { timeout: 60_000 });
  await page.getByTestId('title-begin').click();
  await page.getByTestId('menu-settings').click();
  await expect(page.getByTestId('settings')).toBeVisible();
}

async function openMission(page: Page): Promise<void> {
  await page.goto(`/?${MISSION}`);
  await page.waitForFunction(() => window.__mission !== undefined, null, { timeout: 90_000 });
  await expect
    .poll(() => page.evaluate(() => (window.__mission!.summary() as { phase?: string }).phase), {
      timeout: 90_000,
    })
    .toBe('play');
}

test('mouse, view and volume settings work by keyboard and are kept', async ({ page }) => {
  await openSettingsFromTitle(page);
  await page.getByTestId('settings-sensitivity').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('settings-sensitivity-value')).toHaveText('105%');
  await page.getByTestId('settings-fov').focus();
  await page.keyboard.press('End');
  await expect(page.getByTestId('settings-fov-value')).toHaveText('100 degrees');
  await page.getByTestId('settings-invert-y').focus();
  await page.keyboard.press('Space');
  await page.getByTestId('settings-ambient').fill('30');
  await page.getByTestId('settings-master').fill('60');
  // A row of choices also steps with the arrow keys, and wraps.
  await page.getByTestId('settings-captionsize-medium').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('settings-captionsize-large')).toBeFocused();
  await expect(page.getByTestId('settings-captionsize-large')).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('settings-captionsize-small')).toBeFocused();

  await page.reload();
  await openSettingsFromTitle(page);
  await expect(page.getByTestId('settings-sensitivity-value')).toHaveText('105%');
  await expect(page.getByTestId('settings-fov-value')).toHaveText('100 degrees');
  await expect(page.getByTestId('settings-invert-y')).toBeChecked();
  await expect(page.getByTestId('settings-ambient-value')).toHaveText('30%');
  await expect(page.getByTestId('settings-master-value')).toHaveText('60%');
});

test('the title scene holds still under reduced motion', async ({ page }) => {
  await openSettingsFromTitle(page);
  const frames = () => page.evaluate(() => window.__title!.harbourFrames());
  await page.getByTestId('settings-reducemotion').check();
  await page.waitForTimeout(300);
  const held = await frames();
  await page.waitForTimeout(700);
  expect(await frames()).toBe(held);
  await page.getByTestId('settings-reducemotion').uncheck();
  await expect.poll(frames).toBeGreaterThan(held);
});

test('field of view and the volume sliders reach a running mission', async ({ page }) => {
  test.setTimeout(180_000); // a mission start is slow on a busy machine
  await openMission(page);
  await page.keyboard.press('Escape');
  await page.getByTestId('pause-settings').click();
  await page.getByTestId('settings-fov').fill('90');
  await page.getByTestId('settings-master').fill('50');
  await page.getByTestId('settings-ambient').fill('20');
  await page.getByTestId('settings-back').click();
  await page.getByTestId('pause-resume').click();
  await expect
    .poll(() =>
      page.evaluate(() => (window.__game!.state().sections['player'] as { fov: number }).fov),
    )
    .toBe(90);
  const buses = await page.evaluate(
    () => (window.__mission!.audio()?.buses ?? {}) as Record<string, { gain: number }>,
  );
  expect(buses['master']!.gain).toBeCloseTo(0.5, 2);
  expect(buses['ambient']!.gain).toBeCloseTo(0.2, 2);
  expect(buses['sfx']!.gain).toBeCloseTo(0.9, 2);
});

test('a choice card can be paused: the timer holds and number keys wait', async ({ page }) => {
  test.setTimeout(180_000); // a mission start is slow on a busy machine
  await openMission(page);
  await page.evaluate(() => {
    void window.__mission!.ui!.presentChoice(
      {
        id: 'probe-pause',
        prompt: 'Which way?',
        options: [
          { id: 'a', label: 'Left', tone: 'neutral' },
          { id: 'b', label: 'Right', tone: 'neutral' },
        ],
      } as never,
      30,
    );
  });
  const card = page.getByTestId('choice-option');
  await expect(card).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('pause')).toBeVisible();
  const left = () => page.evaluate(() => window.__mission!.ui!.currentChoice()?.timer ?? null);
  const held = await left();
  await page.waitForTimeout(1600);
  expect(await left()).toBe(held);
  await page.keyboard.press('1');
  await expect(card).toHaveCount(2);

  await page.getByTestId('pause-resume').click();
  await expect(page.getByTestId('pause')).toBeHidden();
  expect(await page.evaluate(() => document.pointerLockElement === null)).toBe(true);
  await expect.poll(left, { timeout: 10_000 }).toBeLessThan(held!);
  await page.keyboard.press('1');
  await expect(card).toHaveCount(0);
});
