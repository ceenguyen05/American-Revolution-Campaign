/**
 * L-52: mute switches on the audio buses, head bob strength, captioned sound cues and the mark
 * shapes on the compass. Headless like every other spec; the audio probe reports bus state.
 */
import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__mission`, `window.__title` and `window.__game` declarations.
import type {} from '../../src/app/main-app';
import type {} from '../../src/app/mission-boot';
import type {} from '../../src/core/test-hook';

const MISSION = 'preset=low&renderer=webgl2&skipIntro=1&mission=a4-midnight-ride&test=1&autostep=1';

async function openMission(page: Page): Promise<void> {
  await page.goto(`/?${MISSION}`);
  await page.waitForFunction(() => window.__mission !== undefined, null, { timeout: 90_000 });
  await expect
    .poll(() => page.evaluate(() => (window.__mission!.summary() as { phase?: string }).phase), {
      timeout: 90_000,
    })
    .toBe('play');
}

async function openSettings(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('pause')).toBeVisible();
  await page.getByTestId('pause-settings').click();
  await expect(page.getByTestId('settings')).toBeVisible();
}

async function resume(page: Page): Promise<void> {
  await page.getByTestId('settings-back').click();
  await page.getByTestId('pause-resume').click();
  await expect(page.getByTestId('pause')).toBeHidden();
}

test('mute boxes switch the buses, head bob and sound cues follow their settings', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await openMission(page);
  const buses = () =>
    page.evaluate(
      () => (window.__mission!.audio()?.buses ?? {}) as Record<string, { muted: boolean }>,
    );
  const bob = () =>
    page.evaluate(
      () => (window.__game!.state().sections['player'] as { headBob: boolean }).headBob,
    );
  expect((await buses())['master']!.muted).toBe(false);
  expect(await bob()).toBe(true);

  await openSettings(page);
  await page.getByTestId('settings-mute-master').check();
  await page.getByTestId('settings-mute-ambient').check();
  await page.getByTestId('settings-headbob-off').click();
  await page.getByTestId('settings-soundcues').check();
  // Arrow keys on the head bob row choose too.
  await page.getByTestId('settings-headbob-off').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('settings-headbob-low')).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByTestId('settings-headbob-off')).toHaveAttribute('aria-checked', 'true');
  await resume(page);

  const b = await buses();
  expect(b['master']!.muted).toBe(true);
  expect(b['ambient']!.muted).toBe(true);
  expect(b['music']!.muted).toBe(false);
  expect(b['sfx']!.muted).toBe(false);
  await expect.poll(bob).toBe(false);

  // A cue shows in brackets, once for a repeat, and goes away by itself.
  await page.evaluate(() => {
    const ui = window.__mission!.ui!;
    ui.cue({ label: 'cannon, distant', direction: 'left' });
    ui.cue({ label: 'cannon, distant', direction: 'left' });
  });
  await expect(page.getByTestId('sound-cue')).toHaveCount(1);
  await expect(page.getByTestId('sound-cue')).toHaveText('[Cannon, distant, to the left]');
  await expect(page.getByTestId('sound-cue')).toHaveCount(0, { timeout: 10_000 });

  // Off again: nothing shows, and un-muting reaches the bus.
  await openSettings(page);
  await page.getByTestId('settings-soundcues').uncheck();
  await page.getByTestId('settings-mute-master').uncheck();
  await resume(page);
  await page.evaluate(() => window.__mission!.ui!.cue({ label: 'Bell' }));
  await page.waitForTimeout(400);
  await expect(page.getByTestId('sound-cue')).toHaveCount(0);
  expect((await buses())['master']!.muted).toBe(false);
});

test('compass marks for places are diamonds with their word on the goal line', async ({ page }) => {
  test.setTimeout(180_000);
  await openMission(page);
  const pips = page.getByTestId('hud-pip');
  await expect.poll(() => pips.count(), { timeout: 30_000 }).toBeGreaterThan(0);
  await expect(pips.first()).toHaveAttribute('data-side', 'place');
  await expect(pips.first()).toHaveText('\u25C6');
});
