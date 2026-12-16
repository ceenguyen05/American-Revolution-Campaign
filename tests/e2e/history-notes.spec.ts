/**
 * UI-05: the History Notes card.
 *
 * From the mission select, every mission with data has a "History Notes" button (the 21 "In
 * production" rows do not); it opens the card with what happened, what was dramatized and the
 * sources, straight from the mission data; Esc closes the card and leaves the select where it
 * was. After a mission ends, the outcome screen has the same button: it opens the card, asks the
 * audio for the History Note music, and Esc or Close returns to the outcome screen.
 *
 * Headless like every other spec (PW_GPU=1 parks the window off-screen).
 */
import { expect, test, type Page } from '@playwright/test';
import { M10 } from '../../src/missions/data/m10-midnight-ride';
import { M11 } from '../../src/missions/data/m11-the-green';
import { M12 } from '../../src/missions/data/m12-bridge-and-road';
// Type-only: brings in the `window.__title`, `window.__mission` and `window.__game` declarations.
import type {} from '../../src/app/main-app';
import type {} from '../../src/app/mission-boot';

const QUERY = 'preset=low&renderer=webgl2&skipIntro=1&notice=0';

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

async function openCampaign(page: Page): Promise<void> {
  await page.goto(`/?${QUERY}`);
  await page.waitForFunction(
    () => (window as unknown as { __title?: unknown }).__title !== undefined,
  );
  await page.getByTestId('title-begin').click();
  await expect(page.getByTestId('title-menu')).toBeVisible();
  await page.getByTestId('menu-campaign').click();
  await expect(page.getByTestId('mission-select')).toBeVisible();
}

const row = (page: Page, id: string) =>
  page.locator(`[data-testid="mission-row"][data-id="${id}"]`);

const card = (page: Page) => page.getByTestId('history-notes');

/** Records a pass for a mission through the title's progress store (the select redraws). */
async function finish(page: Page, id: string): Promise<void> {
  await page.evaluate(
    (missionId) =>
      window.__title!.progress.record({
        missionId,
        outcome: 'pass',
        kind: 'pass',
        grade: 'B',
      }),
    id,
  );
}

/** The card shows exactly the mission's data: text, dramatized lines and https sources. */
async function expectCardFor(page: Page, m: typeof M10): Promise<void> {
  const c = card(page);
  await expect(c).toBeVisible();
  await expect(c.getByRole('heading', { name: 'History Notes' })).toBeVisible();
  await expect(c).toContainText(m.title);
  await expect(c).toContainText(m.date.label);
  const happened = c.getByTestId('history-happened');
  await expect(happened).toContainText('What happened');
  await expect(happened).toContainText(m.historyNotes.whatHappened.slice(0, 60));
  const dramatized = c.getByTestId('history-dramatized');
  await expect(dramatized).toContainText('What was dramatized');
  await expect(dramatized.locator('li')).toHaveCount(m.historyNotes.dramatized.length);
  await expect(dramatized.locator('li').first()).toHaveText(m.historyNotes.dramatized[0]!);
  // DATA-01: the honest limits sit under their own heading, between the dramatized list and the
  // sources (document order), and the card is still one screen (the body scrolls, the panel fits).
  const limits = c.getByTestId('history-limits');
  const wantLimits = m.historyNotes.limits ?? [];
  expect(wantLimits.length).toBeGreaterThan(0);
  await expect(
    limits.getByRole('heading', { name: 'What the sources cannot settle' }),
  ).toBeVisible();
  await expect(limits.locator('li')).toHaveCount(wantLimits.length);
  await expect(limits.locator('li').first()).toHaveText(wantLimits[0]!);
  const order = await c
    .locator('[data-testid^="history-"]')
    .evaluateAll((els) =>
      els
        .map((e) => e.getAttribute('data-testid'))
        .filter((id) =>
          ['history-happened', 'history-dramatized', 'history-limits', 'history-sources'].includes(
            id ?? '',
          ),
        ),
    );
  expect(order).toEqual([
    'history-happened',
    'history-dramatized',
    'history-limits',
    'history-sources',
  ]);
  const panelBox = await c.locator('.arc-hist__panel').boundingBox();
  const viewport = page.viewportSize()!;
  expect(panelBox!.height).toBeLessThanOrEqual(viewport.height);
  await expect(c.getByTestId('history-source')).toHaveCount(m.historyNotes.sources.length);
  const hrefs = await c.locator('a').evaluateAll((els) => els.map((e) => e.getAttribute('href')));
  expect(hrefs).toEqual(m.historyNotes.sources.map((s) => s.url));
  for (const rel of await c
    .locator('a')
    .evaluateAll((els) => els.map((e) => e.getAttribute('rel') ?? ''))) {
    expect(rel).toContain('noopener');
  }
  // Nothing in it that is off limits for a shipped page.
  const text = (await c.innerText()).toLowerCase();
  for (const word of ['claude', 'anthropic', 'opengame']) expect(text).not.toContain(word);
}

test.describe('History Notes from the mission select', () => {
  test('only missions with data get the button; it opens the card; Esc closes the card first', async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await openCampaign(page);

    // Only an unlocked row has the button: M10 now; M11 and M12 are locked, the 21 rows in
    // production have none either (the notes name what a mission dramatizes).
    await expect(row(page, M10.id).getByTestId('mission-notes')).toHaveCount(1);
    for (const id of [M11.id, M12.id]) {
      await expect(row(page, id).getByTestId('mission-notes')).toHaveCount(0);
    }
    await expect(page.getByTestId('mission-notes')).toHaveCount(1);
    await expect(
      page.locator('[data-state="in-production"]').getByTestId('mission-notes'),
    ).toHaveCount(0);

    // Finishing M10 and M11 unlocks the next rows, and each gets its button.
    await finish(page, M10.id);
    await finish(page, M11.id);
    await expect(page.getByTestId('mission-notes')).toHaveCount(3);

    for (const m of [M10, M11, M12]) {
      const button = row(page, m.id).getByTestId('mission-notes');
      await button.focus();
      await button.click();
      await expectCardFor(page, m);
      // The card takes focus (Close), and the select stays behind it.
      await expect(page.getByTestId('history-close')).toBeFocused();
      await expect(page.getByTestId('mission-select')).toBeVisible();

      // Esc closes the card only; the select is still there and the button has focus again.
      await page.keyboard.press('Escape');
      await expect(card(page)).toHaveCount(0);
      await expect(page.getByTestId('mission-select')).toBeVisible();
      await expect(page.getByTestId('title-menu')).toBeHidden();
      await expect(button).toBeFocused();
    }

    // A second Esc goes back to the title menu, as before.
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('title-menu')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('Close button and Tab stay inside the card; the card can be opened again', async ({
    page,
  }) => {
    await openCampaign(page);
    const button = row(page, M10.id).getByTestId('mission-notes');
    await button.click();
    await expect(card(page)).toBeVisible();
    // Focus cycles through the links and Close without leaving the card.
    const total = M10.historyNotes.sources.length + 1;
    for (let i = 0; i < total + 2; i++) {
      await page.keyboard.press('Tab');
      const inside = await page.evaluate(
        () => !!document.activeElement?.closest('[data-testid="history-notes"]'),
      );
      expect(inside).toBe(true);
    }
    await page.getByTestId('history-close').click();
    await expect(card(page)).toHaveCount(0);
    await button.click();
    await expect(card(page)).toBeVisible();
    // The veil outside the panel closes it too.
    await card(page).click({ position: { x: 4, y: 4 } });
    await expect(card(page)).toHaveCount(0);
  });

  test('the card follows the caption size setting', async ({ page }) => {
    await openCampaign(page);
    const sizeOf = async (): Promise<number> => {
      await row(page, M10.id).getByTestId('mission-notes').click();
      const px = await card(page)
        .locator('.arc-hist__text')
        .first()
        .evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
      await page.keyboard.press('Escape');
      return px;
    };
    const medium = await sizeOf();
    await page.evaluate(() => {
      localStorage.setItem(
        'american-revolution-campaign:settings',
        JSON.stringify({
          ...JSON.parse(localStorage.getItem('american-revolution-campaign:settings') ?? '{}'),
          captionSize: 'large',
        }),
      );
    });
    await page.reload();
    await page.waitForFunction(
      () => (window as unknown as { __title?: unknown }).__title !== undefined,
    );
    await page.getByTestId('title-begin').click();
    await page.getByTestId('menu-campaign').click();
    const large = await sizeOf();
    expect(large).toBeGreaterThan(medium * 1.15);
  });
});

/** Steps the sim in small chunks until `done` holds; real time passes between chunks for the UI. */
async function stepUntil(page: Page, what: string, done: () => Promise<boolean>): Promise<void> {
  const t0 = Date.now();
  for (;;) {
    await page.evaluate(() => window.__game!.step(15));
    if (await done()) return;
    if (Date.now() - t0 > 40_000) throw new Error(`timed out waiting for: ${what}`);
    await page.waitForTimeout(50);
  }
}

const visible = (page: Page, testId: string) => async (): Promise<boolean> =>
  page.locator(`[data-testid="${testId}"]`).first().isVisible();

const inject = (page: Page, event: object): Promise<void> =>
  page.evaluate((e) => window.__game!.mission.inject(e as never), event);

interface MusicView {
  current: string | null;
  requests: Array<{ cue: string; source: string }>;
}
const music = (page: Page): Promise<MusicView> =>
  page.evaluate(() => window.__mission!.audio()!.music as unknown as MusicView);

test.describe('History Notes after the outcome screen', () => {
  test('the outcome screen opens the card, the music moment fires, Esc returns to the outcome', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await page.goto(`/?${QUERY}&test=1&seed=7&captionSpeed=6&mission=${M10.id}`);
    await page.waitForFunction(() => window.__game !== undefined);
    await page.evaluate(() => window.__game!.ready());
    await page.evaluate(() => window.__game!.step(2));

    // The shortest real ending: ask the sloop for a pass at the first choice (a different history).
    await inject(page, { type: 'interact', target: 'friend' });
    await inject(page, { type: 'interact', target: 'm-revere-door' });
    await inject(page, { type: 'enterZone', zone: 'z-boat', who: 'player' });
    await stepUntil(page, 'crossing objective', async () =>
      (await page.locator('[data-testid="objective"]').allTextContents()).some((t) =>
        t.includes('Cross the Charles'),
      ),
    );
    await inject(page, { type: 'enterZone', zone: 'z-n1-trigger', who: 'player' });
    await stepUntil(page, 'choice card', visible(page, 'choice'));
    await page.keyboard.press('4');
    await stepUntil(page, 'outcome screen', visible(page, 'outcome'));

    // No card until it is asked for; the outcome music is playing.
    await expect(card(page)).toHaveCount(0);
    expect((await music(page)).current).toBe('outcome-grim');
    const button = page.getByTestId('outcome-history');
    await expect(button).toHaveText('History Notes');
    // History Notes, Campaign and Return to title.
    await expect(page.getByTestId('outcome').getByRole('button')).toHaveCount(3);

    await button.click();
    await expectCardFor(page, M10);
    await page.screenshot({ path: 'test-results-qa4281/history-card.png' });
    // INT-01 hook: the History Note music is asked for when the card shows.
    await page.waitForFunction(() => window.__mission!.audio()!.music.current === 'history-note');
    expect((await music(page)).requests.at(-1)).toMatchObject({
      cue: 'history-note',
      source: 'moment:historyNote',
    });

    // Esc closes the card, not the outcome screen, and the pause menu does not open.
    await page.keyboard.press('Escape');
    await expect(card(page)).toHaveCount(0);
    await expect(page.getByTestId('outcome')).toBeVisible();
    await expect(page.getByTestId('pause')).toBeHidden();
    await expect(button).toBeFocused();

    // Again, closed with the button this time.
    await button.click();
    await expect(card(page)).toBeVisible();
    await page.getByTestId('history-close').click();
    await expect(card(page)).toHaveCount(0);
    await expect(page.getByTestId('outcome')).toBeVisible();
    // The cursor stays free the whole time: clicking the outcome screen never takes pointer lock.
    expect(await page.evaluate(() => document.pointerLockElement === null)).toBe(true);
    expect(errors).toEqual([]);
  });
});
