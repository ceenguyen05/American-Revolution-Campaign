/**
 * UI-02a: title screen, mission select timeline and the main build's mission start.
 *
 * The title loads with the live night-harbour backdrop and the version footer; the first click
 * ("Click to begin") starts the title music (checked through the audio probe, no real sound is
 * needed); the menu opens the Campaign timeline grouped by Act: all 24 missions are released, M1
 * is playable and each later one is locked until the one before is finished;
 * Play starts the mission through the shared boot and stops the title music. `?mission=<id>`
 * goes straight in. A Low-preset frame-rate check covers the backdrop.
 *
 * Headless like every other spec (PW_GPU=1 parks the window off-screen).
 */
import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__title` and `window.__mission` declarations.
import type {} from '../../src/app/main-app';
import type {} from '../../src/app/mission-boot';
import { pressCampaign } from './campaign-menu';

// `notice=0`: the first-launch content notice has its own spec (front-matter.spec.ts).
const QUERY = 'preset=low&renderer=webgl2&skipIntro=1&notice=0';
// D-31: the mission probe (`window.__mission`) exists in the main build only with `?test=1`.
const TESTING = `${QUERY}&test=1&autostep=1`;

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) {
      errors.push(m.text());
    }
  });
  // Character bodies come from the local dev asset pack; their absence is not a title problem.
  page.on('response', (r) => {
    if (r.status() >= 400 && !r.url().includes('/dev-assets/') && !r.url().includes('/packs/')) {
      errors.push(`${r.status()} ${r.url()}`);
    }
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

async function openTitle(page: Page, query = QUERY): Promise<void> {
  await page.goto(`/?${query}`);
  await page.waitForFunction(
    () => (window as unknown as { __title?: unknown }).__title !== undefined,
  );
}

async function begin(page: Page): Promise<void> {
  await page.getByTestId('title-begin').click();
  await expect(page.getByTestId('title-menu')).toBeVisible();
}

async function openCampaign(page: Page): Promise<void> {
  await begin(page);
  await pressCampaign(page);
}

const row = (page: Page, id: string) =>
  page.locator(`[data-testid="mission-row"][data-id="${id}"]`);

async function missionPhase(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const probe = (window as unknown as { __mission?: { summary(): { phase?: string } } })
      .__mission;
    return probe ? (probe.summary().phase ?? null) : null;
  });
}

test.describe('title screen', () => {
  test('loads with the name, the gate, the live harbour and the version footer', async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await openTitle(page);
    await expect(page).toHaveTitle('American Revolution: Campaign');
    await expect(page.getByTestId('title-name')).toHaveText('American Revolution: Campaign');
    await expect(page.getByTestId('title-begin')).toHaveText('Click to begin');
    await expect(page.getByTestId('version')).toHaveText('v1.0.0');
    // The menu waits behind the gate.
    await expect(page.getByTestId('title-menu')).toBeHidden();
    // The harbour is live: its canvas is shown and keeps drawing.
    await expect(page.getByTestId('title-canvas')).toHaveAttribute('data-live', 'true');
    const f0 = await page.evaluate(() => window.__title!.harbourFrames());
    await page.waitForTimeout(700);
    expect(await page.evaluate(() => window.__title!.harbourFrames())).toBeGreaterThan(f0);
    // No wording that is off limits for a shipped page.
    const text = (await page.locator('body').innerText()).toLowerCase();
    for (const word of ['claude', 'anthropic', 'opengame']) expect(text).not.toContain(word);
    expect(errors).toEqual([]);
  });

  test('the first click starts the title music and opens the menu', async ({ page }) => {
    await openTitle(page);
    expect(await page.evaluate(() => window.__title!.music()?.current ?? null)).toBeNull();
    await begin(page);
    expect(await page.evaluate(() => window.__title!.phase())).toBe('menu');
    await page.waitForFunction(() => window.__title!.music()?.current === 'title');
    const music = await page.evaluate(() => window.__title!.music());
    expect(music?.current).toBe('title');
    expect(music?.source).toBe('title');
    // Without a save there is no Continue; the other five entries are there.
    await expect(page.getByTestId('menu-continue')).toHaveCount(0);
    for (const id of ['campaign', 'settings', 'how-to-play', 'about', 'credits']) {
      await expect(page.getByTestId(`menu-${id}`)).toBeVisible();
    }
  });

  test('a key press also begins, and Settings and the front-matter screens open and close', async ({
    page,
  }) => {
    await openTitle(page);
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('title-menu')).toBeVisible();
    // Settings is a panel in place of the menu; Esc goes back to the menu.
    await page.getByTestId('menu-settings').click();
    await expect(page.getByTestId('title-panel')).toBeVisible();
    await expect(page.getByTestId('title-panel')).toContainText('Settings');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('title-menu')).toBeVisible();
    // How to Play, About and Credits (UI-06) open over the menu; Esc closes each.
    for (const [id, heading] of [
      ['how-to-play', 'How to Play'],
      ['about', 'About'],
      ['credits', 'Credits'],
    ] as const) {
      await page.getByTestId(`menu-${id}`).click();
      const screen = page.getByTestId(`front-${id}`);
      await expect(screen).toBeVisible();
      await expect(screen.getByRole('heading', { name: heading, exact: true })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(screen).toHaveCount(0);
      await expect(page.getByTestId('title-menu')).toBeVisible();
    }
    await page.getByTestId('menu-credits').click();
    await expect(page.getByTestId('front-credits')).toContainText('Created by Casey Nguyen');
  });
});

test.describe('mission select timeline', () => {
  test('lists the acts and all 24 missions; M1 is playable, the rest locked in order', async ({
    page,
  }) => {
    await openTitle(page);
    await openCampaign(page);
    await expect(page.getByTestId('act')).toHaveCount(6);
    await expect(page.getByTestId('mission-row')).toHaveCount(24);
    const counts = await page
      .getByTestId('act')
      .evaluateAll((els) =>
        els.map((e) => e.querySelectorAll('[data-testid="mission-row"]').length),
      );
    expect(counts).toEqual([3, 3, 3, 5, 5, 5]);

    const first = row(page, 'a1-the-walk');
    await expect(first).toHaveAttribute('data-state', 'available');
    await expect(first.getByTestId('mission-play')).toHaveText('Play');
    await expect(first).toContainText('The Walk');

    await expect(row(page, 'a1-below-deck').getByTestId('mission-status')).toHaveText(
      'Finish The Walk to unlock',
    );
    const rest = page.locator('[data-testid="mission-row"][data-state="locked"]');
    await expect(rest).toHaveCount(23);
    await expect(rest.getByTestId('mission-play')).toHaveCount(0);
    await expect(page.locator('[data-state="in-production"]')).toHaveCount(0);
  });

  test('finishing M1 unlocks M2, then M3; Continue appears; Back and Escape return', async ({
    page,
  }) => {
    await openTitle(page);
    await openCampaign(page);
    await page.evaluate(() =>
      window.__title!.progress.record({
        missionId: 'a1-the-walk',
        outcome: 'pass',
        kind: 'pass',
        grade: 'A',
      }),
    );
    await expect(row(page, 'a1-the-walk').getByTestId('mission-play')).toHaveText('Replay');
    await expect(row(page, 'a1-the-walk').getByTestId('mission-grade')).toHaveText('A');
    await expect(row(page, 'a1-below-deck')).toHaveAttribute('data-state', 'available');
    await expect(row(page, 'a1-road-south')).toHaveAttribute('data-state', 'locked');
    await page.evaluate(() =>
      window.__title!.progress.record({
        missionId: 'a1-below-deck',
        outcome: 'pass',
        kind: 'pass',
        grade: 'B',
      }),
    );
    await expect(row(page, 'a1-road-south')).toHaveAttribute('data-state', 'available');

    // A save from the first release (M10 passed, nothing before it) keeps M10 and opens M11.
    await page.evaluate(() =>
      window.__title!.progress.record({
        missionId: 'a4-midnight-ride',
        outcome: 'pass',
        kind: 'pass',
        grade: 'A',
      }),
    );
    await expect(row(page, 'a4-midnight-ride').getByTestId('mission-play')).toHaveText('Replay');
    await expect(row(page, 'a4-lexington-green')).toHaveAttribute('data-state', 'available');

    await page.getByTestId('select-back').click();
    await expect(page.getByTestId('title-menu')).toBeVisible();
    await expect(page.getByTestId('menu-continue')).toBeVisible();
    await page.getByTestId('menu-campaign').click();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('title-menu')).toBeVisible();

    // The save remembers it across the reload that a mission start can cause.
    await page.evaluate(() => window.__title!.saves.flush());
    await page.reload();
    await page.waitForFunction(() => window.__title !== undefined);
    await begin(page);
    await expect(page.getByTestId('menu-continue')).toBeVisible();
  });
});

test.describe('the character select of a new game', () => {
  test('Campaign asks once; Back returns to the menu; Begin needs a pick', async ({ page }) => {
    const errors = watchErrors(page);
    await openTitle(page);
    await begin(page);
    await page.getByTestId('menu-campaign').click();
    const picker = page.getByTestId('character-select');
    await expect(picker).toBeVisible();
    await expect(page.getByTestId('character-begin')).toBeDisabled();
    await page.getByTestId('character-back').click();
    await expect(picker).toHaveCount(0);
    await expect(page.getByTestId('title-menu')).toBeVisible();
    await expect(page.getByTestId('mission-select')).toHaveCount(0);

    await page.getByTestId('menu-campaign').click();
    await page.getByTestId('character-female').click();
    await page.getByTestId('character-begin').click();
    await expect(page.getByTestId('mission-select')).toBeVisible();
    await expect(picker).toHaveCount(0);

    // Kept in the save: the next visit goes straight to the select.
    await page.evaluate(() => window.__title!.saves.flush());
    await page.reload();
    await page.waitForFunction(() => window.__title !== undefined);
    await begin(page);
    await page.getByTestId('menu-campaign').click();
    await expect(page.getByTestId('mission-select')).toBeVisible();
    await expect(picker).toHaveCount(0);
    const picks = await page.evaluate(() => window.__title!.saves.campaign().sexPick);
    expect(picks['a1-the-walk']).toBe('female');
    expect(errors).toEqual([]);
  });
});

test.describe('starting a mission from the main build', () => {
  test('Play reaches a running mission and the title music stops', async ({ page }) => {
    const errors = watchErrors(page);
    await openTitle(page, TESTING);
    await openCampaign(page);
    await page.waitForFunction(() => window.__title!.music()?.current === 'title');
    await row(page, 'a1-the-walk').getByTestId('mission-play').click();
    await expect.poll(() => missionPhase(page), { timeout: 60_000 }).toBe('play');
    await expect(page.getByTestId('title')).toHaveCount(0);
    expect(await page.evaluate(() => window.__mission!.id)).toBe('a1-the-walk');
    // The title cue is gone (faded out); the mission's own audio may have asked for others.
    await page.waitForFunction(
      () => {
        const m = window.__mission!.audio()?.music;
        return m !== undefined && m.current !== 'title';
      },
      null,
      { timeout: 10_000 },
    );
    // The mission UI and HUD are the thin build's: the objectives overlay is mounted.
    await expect(page.locator('.arc-mui')).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test('?mission=<id> skips the title', async ({ page }) => {
    await page.goto(`/?${TESTING}&mission=a4-midnight-ride`);
    await expect.poll(() => missionPhase(page), { timeout: 60_000 }).toBe('play');
    await expect(page.getByTestId('title')).toHaveCount(0);
    expect(await page.evaluate(() => window.__title)).toBeUndefined();
  });
});

test.describe('performance (Low)', () => {
  test('the harbour backdrop keeps a steady frame rate', async ({ page }) => {
    await openTitle(page, 'preset=low&renderer=webgl2');
    await begin(page);
    // Page frame rate (requestAnimationFrame) and the backdrop's own draw rate over 3 s.
    const sample = await page.evaluate(
      () =>
        new Promise<{ fps: number; p95: number; drawn: number }>((resolve) => {
          const t = window.__title!;
          const d0 = t.harbourFrames();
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
                drawn: (t.harbourFrames() - d0) / ((now - t0) / 1000),
              });
            }
          };
          requestAnimationFrame(tick);
        }),
    );
    test.info().annotations.push({
      type: 'low-fps',
      description: `page ${sample.fps.toFixed(1)} fps, p95 frame ${sample.p95.toFixed(1)} ms, backdrop ${sample.drawn.toFixed(1)} draws/s`,
    });
    console.log(
      `title Low: page ${sample.fps.toFixed(1)} fps, p95 ${sample.p95.toFixed(1)} ms, backdrop ${sample.drawn.toFixed(1)} draws/s`,
    );
    // The backdrop draws at 30 fps; software rendering in plain headless still clears 25.
    expect(sample.drawn).toBeGreaterThan(24);
    expect(sample.fps).toBeGreaterThan(30);
  });
});
