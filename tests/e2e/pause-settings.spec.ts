/**
 * UI-02b: pause menu and Settings.
 *
 * Esc pauses (the mission clock stops, captions hold), Resume carries on, the music slider moves
 * the audio bus, a HUD switch hides its element, the choice timer setting changes a card's timer,
 * everything survives a reload, Quit to title asks first, and the screens read at 1366x768 and
 * 1920x1080. A Low-preset frame-rate sample covers the pause and Settings screens.
 *
 * Headless like every other spec (PW_GPU=1 parks the window off-screen). No real sound is needed:
 * the audio probe reports the bus levels.
 */
import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__mission` and `window.__title` declarations.
import type {} from '../../src/app/main-app';
import type {} from '../../src/app/mission-boot';

// `test=1` (D-31): the main build installs `window.__mission` only in test mode; `autostep=1`
// keeps the simulation running one fixed step per frame, as in play.
const QUERY = 'preset=low&renderer=webgl2&skipIntro=1&mission=a4-midnight-ride&test=1&autostep=1';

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

interface Summary {
  phase?: string;
  elapsedSeconds?: number;
  clockRunning?: boolean;
}

const summary = (page: Page): Promise<Summary> =>
  page.evaluate(() => window.__mission!.summary() as Summary);

async function openMission(page: Page): Promise<void> {
  await page.goto(`/?${QUERY}`);
  await page.waitForFunction(() => window.__mission !== undefined, null, { timeout: 60_000 });
  await expect.poll(async () => (await summary(page)).phase, { timeout: 60_000 }).toBe('play');
}

const clock = async (page: Page): Promise<number> => (await summary(page)).elapsedSeconds ?? 0;

/** Waits until the mission clock moves (cards and holds can stall it for a moment). */
async function clockRuns(page: Page): Promise<void> {
  const t0 = await clock(page);
  await expect.poll(() => clock(page), { timeout: 20_000 }).toBeGreaterThan(t0);
}

async function pause(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('pause')).toBeVisible();
}

async function openSettings(page: Page): Promise<void> {
  await pause(page);
  await page.getByTestId('pause-settings').click();
  await expect(page.getByTestId('settings')).toBeVisible();
}

const buses = (page: Page) =>
  page.evaluate(() => window.__mission!.audio()?.buses ?? {}) as Promise<
    Record<string, { gain: number }>
  >;

const hudElements = (page: Page) =>
  page.evaluate(() => window.__mission!.hud?.hud.elements() ?? null);

test.describe('pause menu', () => {
  test('Esc pauses, the clock and captions stop, Resume carries on', async ({ page }) => {
    test.slow(); // heavy: a busy machine (parallel runs) needs the longer timeout
    const errors = watchErrors(page);
    await openMission(page);
    await clockRuns(page);
    await pause(page);
    await expect(page.getByTestId('pause')).toContainText('Paused');
    for (const id of ['resume', 'objectives', 'settings', 'quit']) {
      await expect(page.getByTestId(`pause-${id}`)).toBeVisible();
    }
    const t0 = await clock(page);
    await page.waitForTimeout(1200);
    expect(await clock(page)).toBe(t0);

    // Escape again resumes (not within the first quarter second: that is the same press).
    await page.waitForTimeout(300);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pause')).toBeHidden();
    await expect.poll(() => clock(page), { timeout: 20_000 }).toBeGreaterThan(t0);

    // The Resume button does the same.
    await pause(page);
    const t1 = await clock(page);
    await page.getByTestId('pause-resume').click();
    await expect(page.getByTestId('pause')).toBeHidden();
    await expect.poll(() => clock(page), { timeout: 20_000 }).toBeGreaterThan(t1);
    expect(errors).toEqual([]);
  });

  test('a caption does not run out while paused', async ({ page }) => {
    test.slow(); // heavy: a busy machine (parallel runs) needs the longer timeout
    await openMission(page);
    await page.evaluate(() => {
      void window.__mission!.ui!.captions([
        { speaker: 'narrator', text: 'Hold the line.', durationMs: 1500 },
      ]);
    });
    await expect(page.getByTestId('caption')).toHaveCount(1);
    await pause(page);
    await page.waitForTimeout(3000);
    await expect(page.getByTestId('caption')).toHaveCount(1);
    await page.getByTestId('pause-resume').click();
    await expect(page.getByTestId('caption')).toHaveCount(0, { timeout: 8000 });
  });

  test('Objectives lists the current objectives and Back returns', async ({ page }) => {
    test.slow(); // heavy: a busy machine (parallel runs) needs the longer timeout
    await openMission(page);
    await pause(page);
    await page.getByTestId('pause-objectives').click();
    await expect(page.getByTestId('pause-objectives-list')).toBeVisible();
    await expect.poll(() => page.getByTestId('pause-objective').count()).toBeGreaterThan(0);
    await page.getByTestId('pause-back').click();
    await expect(page.getByTestId('pause-resume')).toBeVisible();
    // Escape from a sub screen goes back first, then resumes.
    await page.getByTestId('pause-settings').click();
    await page.waitForTimeout(300);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pause-resume')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pause')).toBeHidden();
  });

  test('Quit to title asks first, then returns to the title screen', async ({ page }) => {
    await openMission(page);
    await pause(page);
    await page.getByTestId('pause-quit').click();
    await expect(page.getByTestId('pause-quit-box')).toBeVisible();
    await page.getByTestId('pause-quit-cancel').click();
    await expect(page.getByTestId('pause-quit-box')).toHaveCount(0);
    await page.getByTestId('pause-quit').click();
    await page.getByTestId('pause-quit-confirm').click();
    await expect(page.getByTestId('title-begin')).toBeVisible({ timeout: 30_000 });
  });

  test('losing pointer lock during play opens the menu (when the browser grants a lock)', async ({
    page,
  }) => {
    await openMission(page);
    await clockRuns(page);
    await page
      .locator('canvas')
      .first()
      .click({ position: { x: 100, y: 100 } });
    const locked = await page
      .waitForFunction(() => document.pointerLockElement !== null, null, { timeout: 3000 })
      .then(() => true)
      .catch(() => false);
    test.skip(!locked, 'this browser did not grant pointer lock to the page');
    await page.evaluate(() => document.exitPointerLock());
    await expect(page.getByTestId('pause')).toBeVisible();
  });
});

test.describe('settings', () => {
  test('the music slider moves the audio bus and a HUD switch hides its element', async ({
    page,
  }) => {
    await openMission(page);
    expect((await buses(page))['music']!.gain).toBeCloseTo(0.8, 2);
    expect((await hudElements(page))?.compass).toBe(true);

    await openSettings(page);
    await page.getByTestId('settings-music').fill('30');
    await expect(page.getByTestId('settings-music-value')).toHaveText('30%');
    expect((await buses(page))['music']!.gain).toBeCloseTo(0.3, 2);

    await page.getByTestId('settings-effects').fill('55');
    const b = await buses(page);
    expect(b['sfx']!.gain).toBeCloseTo(0.55, 2);
    // Ambience has its own slider since L-51; the effects slider no longer moves it.
    expect(b['ambient']!.gain).toBeCloseTo(0.9, 2);
    await page.getByTestId('settings-ambient').fill('40');
    expect((await buses(page))['ambient']!.gain).toBeCloseTo(0.4, 2);

    await page.getByTestId('settings-hud-compass').uncheck();
    expect((await hudElements(page))?.compass).toBe(false);
    await page.getByTestId('settings-hud-crosshair').check();
    expect((await hudElements(page))?.crosshair).toBe(true);
  });

  test('choice timer, captions and crouch settings reach their consumers', async ({ page }) => {
    test.slow(); // heavy: a busy machine (parallel runs) needs the longer timeout
    await openMission(page);
    await openSettings(page);
    await page.getByTestId('settings-choicetimer-longer').click();
    await page.getByTestId('settings-captionsize-large').click();
    await page.getByTestId('settings-crouch-toggle').click();
    await page.getByTestId('settings-gore').uncheck();
    await expect(page.getByTestId('settings-choicetimer-longer')).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await page.getByTestId('settings-back').click();
    await page.getByTestId('pause-resume').click();
    await expect(page.getByTestId('pause')).toBeHidden();
    await clockRuns(page); // play has resumed before the next Escape

    expect(
      await page.evaluate(() =>
        getComputedStyle(document.querySelector('.arc-mui')!).getPropertyValue(
          '--arc-caption-scale',
        ),
      ),
    ).toBe('1.3');

    const choiceTimer = async (mode: 'longer' | 'off'): Promise<number | null> => {
      return page.evaluate(async (m) => {
        const ui = window.__mission!.ui!;
        void ui.presentChoice(
          {
            id: `probe-${m}`,
            prompt: 'Which way?',
            options: [
              { id: 'a', label: 'Left', tone: 'neutral' },
              { id: 'b', label: 'Right', tone: 'neutral' },
            ],
          } as never,
          15,
        );
        const t = ui.currentChoice()?.timer ?? null;
        ui.choose(null);
        return t;
      }, mode);
    };
    // Longer doubles the card's 15 seconds.
    expect(await choiceTimer('longer')).toBeGreaterThanOrEqual(29);

    await openSettings(page);
    await page.getByTestId('settings-choicetimer-off').click();
    await page.getByTestId('settings-back').click();
    await page.getByTestId('pause-resume').click();
    expect(await choiceTimer('off')).toBeNull();
  });

  test('settings survive a reload', async ({ page }) => {
    await openMission(page);
    await openSettings(page);
    await page.getByTestId('settings-music').fill('25');
    await page.getByTestId('settings-hud-ammo').uncheck();
    await page.getByTestId('settings-choicetimer-off').click();
    await page.getByTestId('settings-captionspeed-slow').click();
    await page.getByTestId('settings-crouch-toggle').click();

    await page.reload();
    await page.waitForFunction(() => window.__mission !== undefined, null, { timeout: 60_000 });
    await expect.poll(async () => (await summary(page)).phase, { timeout: 60_000 }).toBe('play');
    expect((await buses(page))['music']!.gain).toBeCloseTo(0.25, 2);
    expect((await hudElements(page))?.ammo).toBe(false);

    await openSettings(page);
    await expect(page.getByTestId('settings-music')).toHaveValue('25');
    await expect(page.getByTestId('settings-hud-ammo')).not.toBeChecked();
    await expect(page.getByTestId('settings-choicetimer-off')).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await expect(page.getByTestId('settings-captionspeed-slow')).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await expect(page.getByTestId('settings-crouch-toggle')).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  test('the graphics preset is saved and Auto returns to detection', async ({ page }) => {
    await page.goto('/?renderer=webgl2&notice=0');
    await page.waitForFunction(() => window.__title !== undefined);
    await page.getByTestId('title-begin').click();
    await page.getByTestId('menu-settings').click();
    await expect(page.getByTestId('settings')).toBeVisible();
    await expect(page.getByTestId('settings-preset-auto')).toContainText('Auto');
    await page.getByTestId('settings-preset-medium').click();
    await expect(page.getByTestId('settings-preset-medium')).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await page.reload();
    await page.waitForFunction(() => window.__title !== undefined);
    await page.getByTestId('title-begin').click();
    await page.getByTestId('menu-settings').click();
    await expect(page.getByTestId('settings-preset-medium')).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await page.getByTestId('settings-preset-auto').click();
    await expect(page.getByTestId('settings-preset-auto')).toHaveAttribute('aria-checked', 'true');
  });

  test('Clear downloaded missions asks first and reports', async ({ page }) => {
    await page.goto('/?preset=low&renderer=webgl2&notice=0');
    await page.waitForFunction(() => window.__title !== undefined);
    await page.getByTestId('title-begin').click();
    await page.getByTestId('menu-settings').click();
    await page.getByTestId('settings-clear').click();
    await expect(page.getByTestId('settings-clear-confirm-box')).toBeVisible();
    // Escape closes the confirm step first, and the panel stays.
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('settings-clear-confirm-box')).toBeHidden();
    await expect(page.getByTestId('settings')).toBeVisible();
    await page.getByTestId('settings-clear').click();
    await page.getByTestId('settings-clear-cancel').click();
    await expect(page.getByTestId('settings-clear-confirm-box')).toBeHidden();
    await expect(page.getByTestId('settings-clear-status')).toBeHidden();
    await page.getByTestId('settings-clear').click();
    await page.getByTestId('settings-clear-confirm').click();
    await expect(page.getByTestId('settings-clear-status')).toBeVisible();
    await expect(page.getByTestId('settings-clear-status')).toContainText(/cleared|nothing/i);
  });

  test('the title Settings panel saves caption size and reaches the mission', async ({ page }) => {
    await page.goto('/?preset=low&renderer=webgl2&notice=0');
    await page.waitForFunction(() => window.__title !== undefined);
    await page.getByTestId('title-begin').click();
    await page.getByTestId('menu-settings').click();
    await page.getByTestId('settings-captionsize-small').click();
    await page.getByTestId('settings-back').click();
    await expect(page.getByTestId('title-menu')).toBeVisible();
    await openMission(page);
    expect(
      await page.evaluate(() =>
        getComputedStyle(document.querySelector('.arc-mui')!).getPropertyValue(
          '--arc-caption-scale',
        ),
      ),
    ).toBe('0.85');
  });
});

for (const size of [
  { width: 1366, height: 768 },
  { width: 1920, height: 1080 },
]) {
  test.describe(`layout ${size.width}x${size.height}`, () => {
    test.use({ viewport: size });

    test('pause menu and Settings fit the screen', async ({ page }, info) => {
      await openMission(page);
      await pause(page);
      const inView = async (testId: string): Promise<void> => {
        const box = await page.getByTestId(testId).boundingBox();
        expect(box, testId).not.toBeNull();
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.y).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(size.width);
        expect(box!.y + box!.height).toBeLessThanOrEqual(size.height);
      };
      await inView('pause-resume');
      await inView('pause-quit');
      await info.attach('pause', { body: await page.screenshot(), contentType: 'image/png' });

      await page.getByTestId('pause-settings').click();
      await expect(page.getByTestId('settings')).toBeVisible();
      await inView('settings');
      await inView('settings-back');
      // Every control can be reached: the body scrolls when the screen is short.
      for (const id of ['settings-music', 'settings-hud-crosshair', 'settings-clear']) {
        await page.getByTestId(id).scrollIntoViewIfNeeded();
        await expect(page.getByTestId(id)).toBeVisible();
      }
      await info.attach('settings', { body: await page.screenshot(), contentType: 'image/png' });
    });

    test('title Settings fits the screen', async ({ page }) => {
      await page.goto('/?preset=low&renderer=webgl2&notice=0');
      await page.waitForFunction(() => window.__title !== undefined);
      await page.getByTestId('title-begin').click();
      await page.getByTestId('menu-settings').click();
      const box = await page.getByTestId('settings').boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.y).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(size.width);
      expect(box!.y + box!.height).toBeLessThanOrEqual(size.height);
      await expect(page.getByTestId('settings-back')).toBeInViewport();
    });
  });
}

test.describe('performance (Low)', () => {
  test('the pause and Settings screens keep a steady frame rate', async ({ page }) => {
    await openMission(page);
    const sample = (): Promise<{ fps: number; p95: number }> =>
      page.evaluate(
        () =>
          new Promise<{ fps: number; p95: number }>((resolve) => {
            const stamps: number[] = [];
            const t0 = performance.now();
            const tick = (now: number): void => {
              stamps.push(now);
              if (now - t0 < 3000) requestAnimationFrame(tick);
              else {
                const gaps = stamps.slice(1).map((s, i) => s - stamps[i]!);
                gaps.sort((a, b) => a - b);
                resolve({
                  fps: (stamps.length - 1) / ((now - stamps[0]!) / 1000),
                  p95: gaps[Math.floor(gaps.length * 0.95)] ?? 0,
                });
              }
            };
            requestAnimationFrame(tick);
          }),
      );
    await pause(page);
    const paused = await sample();
    await page.getByTestId('pause-settings').click();
    const settings = await sample();
    const line = `pause ${paused.fps.toFixed(1)} fps (p95 ${paused.p95.toFixed(1)} ms), settings ${settings.fps.toFixed(1)} fps (p95 ${settings.p95.toFixed(1)} ms)`;
    test.info().annotations.push({ type: 'low-fps', description: line });
    console.log(`pause/settings Low: ${line}`);
    expect(paused.fps).toBeGreaterThan(30);
    expect(settings.fps).toBeGreaterThan(30);
  });
});
