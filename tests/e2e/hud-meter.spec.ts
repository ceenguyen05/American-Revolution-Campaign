/**
 * UI-12: the HUD meter bar for mission meters (heat, thirst; M19). A slim bar with the label
 * from mission data, `role="meter"`, a word and a stripe pattern near full (never colour alone),
 * hidden without a meter, while H hides the HUD and during a mission hold, no transition under
 * reduced motion, and the label follows the caption size.
 *
 * Runs on the player test scene (`?scene=test`), headless, on the preview server the
 * Playwright config (or a scratch config on a free port) provides.
 */
import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__game` declaration.
import type {} from '../../src/core/test-hook';
import { sampleMission } from '../unit/fixtures/sample-mission';

interface MeterWin {
  __hud?: {
    setMeter(id: string, label: string, value: number): void;
    clearMeters(): void;
    handle: { setCaptions(p: { scale: number; speed: number }): void };
  };
}
interface RenderState {
  framesRendered: number;
}

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

async function open(page: Page): Promise<void> {
  await page.goto('/?scene=test&test=1&seed=7&preset=low&renderer=webgl2');
  await page.waitForFunction(() => window.__game !== undefined);
  await page.evaluate(() => window.__game!.ready());
  await page.waitForFunction(
    () => ((window.__game!.state().sections.render as RenderState)?.framesRendered ?? 0) > 5,
    null,
    { timeout: 45_000 },
  );
  await page.waitForFunction(() => window.__game!.state().sections.hud !== undefined, null, {
    timeout: 30_000,
  });
}

async function settle(page: Page): Promise<void> {
  const f0 = await page.evaluate(() => window.__game!.state().frames);
  await page.waitForFunction((n) => window.__game!.state().frames >= n + 4, f0, {
    timeout: 30_000,
  });
}

const setMeter = (page: Page, id: string, label: string, value: number): Promise<void> =>
  page.evaluate(
    ([i, l, v]) =>
      (window as unknown as MeterWin).__hud!.setMeter(i as string, l as string, v as number),
    [id, label, value] as const,
  );

const box = (page: Page) => page.getByTestId('hud-meters');

test.describe('HUD meter bar', () => {
  test('hidden with no meter; shows label, value and aria; cue and pattern near full', async ({
    page,
  }, info) => {
    test.slow();
    const errors = watchErrors(page);
    await open(page);
    await settle(page);
    // No meter yet: the block is hidden and nothing is exposed to assistive tech.
    await expect(box(page)).toHaveAttribute('data-shown', '0');
    await expect(page.getByRole('meter')).toHaveCount(0);

    await setMeter(page, 'thirst', 'Thirst', 0.4);
    await settle(page);
    await expect(box(page)).toHaveAttribute('data-shown', '1');
    const meter = page.getByRole('meter', { name: 'Thirst' });
    await expect(meter).toHaveCount(1);
    await expect(meter).toHaveAttribute('aria-valuemin', '0');
    await expect(meter).toHaveAttribute('aria-valuemax', '100');
    await expect(meter).toHaveAttribute('aria-valuenow', '40');
    await expect(meter).toHaveAttribute('aria-valuetext', 'Thirst: 40 percent');
    await expect(meter).toContainText('Thirst');
    await expect(meter).toHaveAttribute('data-level', 'steady');
    await expect(page.getByTestId('hud-meter-cue')).toBeHidden();
    const fill = meter.locator('.arc-hud__meterfill');
    expect(await fill.evaluate((e) => getComputedStyle(e).transform)).toBe(
      'matrix(0.4, 0, 0, 1, 0, 0)',
    );
    await page.screenshot({ path: info.outputPath('meter-steady.png') });

    // Rising: a word, a different tone.
    await setMeter(page, 'thirst', 'Thirst', 0.7);
    await settle(page);
    await expect(page.getByTestId('hud-meter-cue')).toHaveText('Rising');

    // Near full: the word "Severe", stripes on the fill, and the spoken reading says so.
    await setMeter(page, 'thirst', 'Thirst', 0.93);
    await settle(page);
    await expect(meter).toHaveAttribute('data-level', 'severe');
    await expect(page.getByTestId('hud-meter-cue')).toHaveText('Severe');
    await expect(meter).toHaveAttribute('aria-valuetext', 'Thirst: 93 percent, severe');
    expect(await fill.evaluate((e) => getComputedStyle(e).backgroundImage)).toContain(
      'repeating-linear-gradient',
    );
    await page.screenshot({ path: info.outputPath('meter-severe.png') });

    // A second meter stacks under the first; a label from data is shown as written.
    await setMeter(page, 'heat', 'Heat', 0.2);
    await settle(page);
    await expect(page.getByRole('meter')).toHaveCount(2);
    await expect(page.getByRole('meter').nth(1)).toHaveAttribute('aria-label', 'Heat');

    // Clearing removes the bars and hides the block.
    await page.evaluate(() => (window as unknown as MeterWin).__hud!.clearMeters());
    await settle(page);
    await expect(page.getByRole('meter')).toHaveCount(0);
    await expect(box(page)).toHaveAttribute('data-shown', '0');
    expect(errors).toEqual([]);
  });

  test('H hides the bar and brings it back', async ({ page }) => {
    await open(page);
    await setMeter(page, 'thirst', 'Thirst', 0.5);
    await settle(page);
    await expect(page.getByRole('meter')).toHaveCount(1);
    await page.keyboard.press('h');
    await settle(page);
    await expect(box(page)).toHaveAttribute('data-shown', '0');
    await expect(page.getByRole('meter')).toHaveCount(0);
    await page.keyboard.press('h');
    await settle(page);
    await expect(box(page)).toHaveAttribute('data-shown', '1');
    await expect(page.getByRole('meter', { name: 'Thirst' })).toHaveCount(1);
  });

  test('a mission with a meter feeds the bar over the bus and the intro hold hides it', async ({
    page,
  }) => {
    test.slow();
    await open(page);
    const def = sampleMission();
    def.meters = [{ id: 'thirst', label: 'Thirst', start: 0.3, rate: 0 }];
    await page.evaluate((d) => {
      const g = window.__game!;
      g.step(30);
      g.mission.load(d);
      g.step(5);
    }, def);
    await settle(page);
    // The 20 s intro cutscene is a hold: the bar is not on screen yet.
    await expect(box(page)).toHaveAttribute('data-shown', '0');
    await page.evaluate(() => window.__game!.step(1300));
    await settle(page);
    await expect(box(page)).toHaveAttribute('data-shown', '1');
    const meter = page.getByRole('meter', { name: 'Thirst' });
    await expect(meter).toHaveAttribute('aria-valuenow', '30');
  });

  test('the label follows the caption size; no fill transition under reduced motion', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);
    await setMeter(page, 'thirst', 'Thirst', 0.5);
    await settle(page);
    const label = page.locator('.arc-hud__meterlabel');
    const small = await label.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
    await page.evaluate(() =>
      (window as unknown as MeterWin).__hud!.handle.setCaptions({ scale: 1.5, speed: 1 }),
    );
    await settle(page);
    const large = await label.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
    expect(large).toBeGreaterThan(small * 1.3);
    const fill = page.locator('.arc-hud__meterfill');
    expect(await fill.evaluate((e) => getComputedStyle(e).transitionDuration)).toBe('0s');
  });
});
