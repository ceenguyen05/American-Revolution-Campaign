/**
 * UI-06: the front-matter screens, headless.
 *
 * From the title: How to Play, About and Credits open over the menu, Esc closes each (and only
 * the top one), focus is trapped inside and goes back to the button that opened it. The content
 * notice appears on the first launch only (the flag lives in the settings store), and can be
 * reopened from About and from Settings. Credits loads its licence texts only when asked.
 * Starting a mission shows the loading screen with one fact from the research; the pause menu
 * has How to Play too.
 *
 * Headless like every other spec (PW_GPU=1 parks the window off-screen).
 */
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { factOrder } from '../../src/ui/front/facts-model';
import { parseFrontMatter } from '../../src/ui/front/parse-front-matter';
// Type-only: brings in the `window.__title` and `window.__mission` declarations.
import type {} from '../../src/app/main-app';
import type {} from '../../src/app/mission-boot';

const BASE = 'preset=low&renderer=webgl2&skipIntro=1';
const QUIET = `${BASE}&notice=0`;
const SETTINGS_KEY = 'american-revolution-campaign:settings';
/** The notice and the screens are a lazy chunk fetched after the click: allow for a loaded host. */
const LAZY = { timeout: 30_000 } as const;

const facts = parseFrontMatter(
  readFileSync(new URL('../../docs/missions/front-matter.md', import.meta.url), 'utf8'),
).facts;
const order = factOrder(facts);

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

/** Boot is ready when `window.__title` exists and the gate is up with its Begin button usable. */
async function titleReady(page: Page): Promise<void> {
  await page.waitForFunction(
    () => {
      const t = (window as unknown as { __title?: { phase(): string } }).__title;
      return t !== undefined && t.phase() === 'gate';
    },
    undefined,
    { timeout: 30_000 },
  );
  await expect(page.getByTestId('title-begin')).toBeEnabled();
}

async function openTitle(page: Page, query: string): Promise<void> {
  await page.goto(`/?${query}`);
  await titleReady(page);
}

async function begin(page: Page): Promise<void> {
  await page.getByTestId('title-begin').click();
  await expect(page.getByTestId('title-menu')).toBeVisible();
}

/** Tab through the screen more times than it has stops; focus never leaves it. */
async function expectFocusTrapped(page: Page, testId: string, presses = 30): Promise<void> {
  for (let i = 0; i < presses; i++) {
    await page.keyboard.press(i % 7 === 6 ? 'Shift+Tab' : 'Tab');
    const inside = await page.evaluate(
      (id) => !!document.activeElement?.closest(`[data-testid="${id}"]`),
      testId,
    );
    expect(inside, `press ${i + 1}`).toBe(true);
  }
}

const noOffLimits = async (page: Page, testId: string): Promise<void> => {
  const text = (await page.getByTestId(testId).innerText()).toLowerCase();
  for (const word of [
    'claude',
    'anthropic',
    'opengame',
    'reviewed by',
    'endorsed by',
    'in consultation with',
  ]) {
    expect(text).not.toContain(word);
  }
};

test.describe('First-launch content notice', () => {
  test('shows once, is remembered in the settings store, and Continue returns to the menu', async ({
    page,
  }) => {
    test.slow(); // heavy: a busy machine (parallel runs) needs the longer timeout
    const errors = watchErrors(page);
    await openTitle(page, BASE);
    await begin(page);
    const notice = page.getByTestId('front-notice');
    await expect(notice).toBeVisible(LAZY);
    await expect(notice.getByRole('heading', { name: 'Before you play' })).toBeVisible();
    await expect(notice).toContainText('This game shows war realistically');
    await expect(notice).toContainText('Blood and Gore is on by default');
    // Its two buttons, Continue first and focused.
    await expect(page.getByTestId('notice-continue')).toBeFocused();
    await expect(page.getByTestId('notice-settings')).toHaveText('Open Settings');
    await expectFocusTrapped(page, 'front-notice', 6);
    await page.screenshot({ path: 'test-results-qa4281/front-notice.png' });

    await page.getByTestId('notice-continue').click();
    await expect(notice).toHaveCount(0);
    await expect(page.getByTestId('menu-campaign')).toBeFocused();
    const seen = await page.evaluate(
      (k) => JSON.parse(localStorage.getItem(k) ?? '{}').contentNoticeSeen,
      SETTINGS_KEY,
    );
    expect(seen).toBe(true);

    // Not again: a reload, the gate and the menu show no notice.
    await page.reload();
    await titleReady(page);
    await begin(page);
    await page.waitForTimeout(500);
    await expect(page.getByTestId('front-notice')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('Esc counts as having read it, and Open Settings goes to Settings', async ({ page }) => {
    await openTitle(page, BASE);
    await begin(page);
    await expect(page.getByTestId('front-notice')).toBeVisible(LAZY);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('front-notice')).toHaveCount(0);
    // Esc closed the notice only; the menu is still the menu.
    await expect(page.getByTestId('title-menu')).toBeVisible();
    await page.reload();
    await titleReady(page);
    await begin(page);
    await page.waitForTimeout(500);
    await expect(page.getByTestId('front-notice')).toHaveCount(0);

    // A fresh profile, and the second button.
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await titleReady(page);
    await begin(page);
    await expect(page.getByTestId('front-notice')).toBeVisible(LAZY);
    await page.getByTestId('notice-settings').click();
    await expect(page.getByTestId('front-notice')).toHaveCount(0);
    await expect(page.getByTestId('settings')).toBeVisible();
  });

  test('`?notice=0` leaves it out (playtests), and it can be reopened from Settings', async ({
    page,
  }) => {
    await openTitle(page, QUIET);
    await begin(page);
    await page.waitForTimeout(500);
    await expect(page.getByTestId('front-notice')).toHaveCount(0);

    await page.getByTestId('menu-settings').click();
    const open = page.getByTestId('settings-notice');
    await open.click();
    const notice = page.getByTestId('front-notice');
    await expect(notice).toBeVisible();
    // Reopened, it has a single Close button: it is already seen, and Settings is already open.
    await expect(page.getByTestId('front-close')).toBeFocused();
    await expect(page.getByTestId('notice-settings')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(notice).toHaveCount(0);
    await expect(page.getByTestId('settings')).toBeVisible();
    await expect(open).toBeFocused();
  });
});

test.describe('Screens from the title menu', () => {
  test('How to Play: ready pages only, controls table, Esc closes and focus returns', async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await openTitle(page, QUIET);
    await begin(page);
    const opener = page.getByTestId('menu-how-to-play');
    await opener.focus();
    await opener.click();
    const screen = page.getByTestId('front-how-to-play');
    await expect(screen).toBeVisible();
    await expect(screen.getByRole('heading', { name: 'How to Play' })).toBeVisible();
    await expect(page.getByTestId('front-close')).toBeFocused();

    for (const id of [
      'htp-movement',
      'htp-musket-ready',
      'htp-musket-drill',
      'htp-musket-misfire',
      'htp-choices',
      'htp-objectives',
      'htp-grades',
      'htp-controls',
    ]) {
      await expect(screen.getByTestId(id), id).toHaveCount(1);
    }
    // Pending pages (horses, boat) and the page about a Settings control that is not built yet
    // (difficulty) are not shown.
    for (const id of ['htp-horses', 'htp-boat', 'htp-difficulty']) {
      await expect(screen.getByTestId(id), id).toHaveCount(0);
    }
    await expect(screen).not.toContainText('being finished');
    await expect(screen.getByTestId('htp-musket-drill').locator('li')).toHaveCount(9);
    // The controls table reads the bindings in force (the defaults, here).
    const controls = screen.getByTestId('htp-controls');
    await expect(controls.locator('tbody tr').first()).toContainText('Move forward');
    await expect(controls.locator('tbody tr').first()).toContainText('W or Up arrow');
    // UI-08: the butt stroke row (rebindable action `melee`, default F) with its one sentence.
    const butt = controls.locator('tbody tr', { hasText: 'Butt stroke' });
    await expect(butt).toHaveCount(1);
    await expect(butt).toContainText('Swing the musket butt at close range');
    await expect(butt).toContainText('Works with an empty musket');
    await expect(butt.locator('td').last()).toHaveText('F');
    await expect(controls).toContainText('Gamepad support is not in this version');
    await expect(controls).toContainText('Controls can be changed in Settings, under Controls.');
    await noOffLimits(page, 'front-how-to-play');
    await expectFocusTrapped(page, 'front-how-to-play');
    await page.screenshot({ path: 'test-results-qa4281/front-how-to-play.png' });

    await page.keyboard.press('Escape');
    await expect(screen).toHaveCount(0);
    await expect(page.getByTestId('title-menu')).toBeVisible();
    await expect(opener).toBeFocused();
    expect(errors).toEqual([]);
  });

  test('About: text, twelve https sources, and the notice reopens on top of it', async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await openTitle(page, QUIET);
    await begin(page);
    const opener = page.getByTestId('menu-about');
    await opener.click();
    const screen = page.getByTestId('front-about');
    await expect(screen).toBeVisible();
    for (const id of [
      'about-what',
      'about-approach',
      'about-invented',
      'about-respect',
      'about-nations',
      'about-build',
      'about-sources',
    ]) {
      await expect(screen.getByTestId(id), id).toHaveCount(1);
    }
    await expect(screen).toContainText('The Midnight Ride, The Green, and The Bridge');
    await expect(screen.getByTestId('about-source')).toHaveCount(12);
    const links = await screen.locator('a').evaluateAll((els) =>
      els.map((e) => ({
        href: e.getAttribute('href') ?? '',
        rel: e.getAttribute('rel') ?? '',
        target: e.getAttribute('target') ?? '',
      })),
    );
    expect(links.length).toBeGreaterThanOrEqual(12);
    for (const l of links) {
      expect(l.href.startsWith('https://'), l.href).toBe(true);
      expect(l.rel).toBe('noopener noreferrer');
      expect(l.target).toBe('_blank');
    }
    await noOffLimits(page, 'front-about');
    await expectFocusTrapped(page, 'front-about');

    // The notice, reopened from About: Esc closes it alone, About stays, focus goes back.
    const again = page.getByTestId('about-notice-button');
    await again.scrollIntoViewIfNeeded();
    await again.click();
    await expect(page.getByTestId('front-notice')).toBeVisible(LAZY);
    await expectFocusTrapped(page, 'front-notice', 6);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('front-notice')).toHaveCount(0);
    await expect(screen).toBeVisible();
    await expect(again).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(screen).toHaveCount(0);
    await expect(opener).toBeFocused();
    expect(errors).toEqual([]);
  });

  test('Credits: Casey Nguyen first, the CREDITS.md sections, empty ones hidden, licences load on demand', async ({
    page,
  }) => {
    const errors = watchErrors(page);
    const chunks: string[] = [];
    page.on('request', (r) => {
      if (r.url().includes('/assets/')) chunks.push(r.url());
    });
    await openTitle(page, QUIET);
    await begin(page);
    const opener = page.getByTestId('menu-credits');
    await opener.click();
    const screen = page.getByTestId('front-credits');
    await expect(screen).toBeVisible();

    await expect(screen.getByTestId('credits-creator')).toContainText(
      'American Revolution: Campaign',
    );
    await expect(screen.getByTestId('credits-creator')).toContainText('Created by Casey Nguyen');
    // Casey Nguyen comes before every other section.
    const ids = await screen
      .locator('section[data-testid^="credits-"]')
      .evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
    expect(ids).toEqual([
      'credits-music',
      'credits-assets',
      'credits-sound',
      'credits-native-sources',
      'credits-libraries',
      'credits-history',
    ]);
    const firstIsCreator = await screen
      .locator('[data-testid="credits-creator"], section[data-testid^="credits-"]')
      .first()
      .getAttribute('data-testid');
    expect(firstIsCreator).toBe('credits-creator');
    // Assets has rows since ART-04b (Quaternius, CMU mocap), so it shows; empty tables stay hidden.
    await expect(screen.getByTestId('credits-assets')).toHaveCount(1);
    // Native history sources come from CREDITS.md.
    const native = screen.getByTestId('credits-native-sources');
    // The section's intro shows before the table, in plain text.
    await expect(native).toContainText(
      'Native history in this game is built from published sources only',
    );
    await expect(native).toContainText('No nation has reviewed or approved the game');
    await expect(native).not.toContainText('**');
    await expect(native).toContainText('Mashpee Wampanoag Tribe');
    await expect(native).toContainText('Haudenosaunee Guide for Educators');
    // Music and libraries come from CREDITS.md.
    await expect(screen.getByTestId('credits-music')).toContainText('Yankee Doodle');
    await expect(screen.getByTestId('credits-music')).toContainText('The British Grenadiers');
    await expect(screen.getByTestId('credits-music')).toContainText('Public domain');
    const libs = screen.getByTestId('credits-libraries');
    await expect(libs.locator('tbody tr')).toHaveCount(9);
    for (const name of [
      'three.js',
      'Rapier',
      'bitECS',
      'lil-gui',
      'Vite',
      'Basis Universal',
      'meshoptimizer',
      'ktx-parse',
      'zstddec',
    ]) {
      await expect(libs).toContainText(name);
    }
    await expect(libs).toContainText('MPL-2.0');
    await expect(libs).toContainText('Apache-2.0');
    await noOffLimits(page, 'front-credits');
    await expectFocusTrapped(page, 'front-credits');

    // The licence texts are a separate chunk, fetched only when asked for.
    expect(chunks.some((u) => u.includes('arc-licenses'))).toBe(false);
    const button = page.getByTestId('credits-licenses-button');
    await button.scrollIntoViewIfNeeded();
    await button.click();
    const licenses = page.getByTestId('front-licenses');
    await expect(licenses).toBeVisible();
    expect(chunks.some((u) => u.includes('arc-licenses'))).toBe(true);
    await expect(licenses.locator('details')).toHaveCount(9);
    await licenses.getByTestId('license-three').locator('summary').click();
    await expect(licenses.getByTestId('license-three')).toContainText(
      'Permission is hereby granted',
    );
    await licenses.getByTestId('license-rapier').locator('summary').click();
    await expect(licenses.getByTestId('license-rapier')).toContainText('Apache License');
    await licenses.getByTestId('license-bitecs').locator('summary').click();
    await expect(licenses.getByTestId('license-bitecs')).toContainText('Mozilla Public License');
    await expectFocusTrapped(page, 'front-licenses', 12);
    await page.screenshot({ path: 'test-results-qa4281/front-licenses.png' });

    // Esc closes the licences only; the button has focus again; a second Esc closes Credits.
    await page.keyboard.press('Escape');
    await expect(licenses).toHaveCount(0);
    await expect(screen).toBeVisible();
    await expect(button).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(screen).toHaveCount(0);
    await expect(opener).toBeFocused();
    expect(errors).toEqual([]);
  });

  test('the licence texts and the plain licence file are part of the build output', async ({
    page,
  }) => {
    const res = await page.request.get('/licenses.txt');
    expect(res.ok()).toBe(true);
    const text = await res.text();
    expect(text).toContain('Permission is hereby granted');
    expect(text).toContain('Apache License');
    expect(text).toContain('Mozilla Public License Version 2.0');
    for (const word of ['claude', 'anthropic', 'opengame']) {
      expect(text.toLowerCase()).not.toContain(word);
    }
  });

  test('the title and its menu do not react to keys while a screen is open', async ({ page }) => {
    await openTitle(page, QUIET);
    await begin(page);
    await page.getByTestId('menu-about').click();
    await expect(page.getByTestId('front-about')).toBeVisible();
    // Arrow keys would move focus along the menu behind; with a screen open they do not.
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    const focusInside = await page.evaluate(
      () => !!document.activeElement?.closest('[data-testid="front-about"]'),
    );
    expect(focusInside).toBe(true);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('front-about')).toHaveCount(0);
  });
});

test.describe('Loading screen and the pause menu', () => {
  test('starting a mission shows the loading screen with one fact, then the mission', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await page.goto(`/?${QUIET}&test=1&autostep=1&loadingHold=4000&mission=a4-midnight-ride`);
    const fact = page.getByTestId('loading-fact');
    await expect(fact).toBeVisible({ timeout: 30_000 });
    // The first fact of a fresh profile is the first of the fixed order.
    await expect(fact).toHaveText(order[0]!.text, { timeout: 30_000 });
    await expect(fact).toHaveAttribute('data-fact-id', order[0]!.id);
    await expect(page.getByTestId('loading')).toContainText('The Midnight Ride');
    await page.screenshot({ path: 'test-results-qa4281/loading.png' });
    // The screen holds for the playtest switch, then goes, and the mission is running.
    await expect(page.getByTestId('loading')).toHaveCount(0, { timeout: 60_000 });
    await page.waitForFunction(() => window.__mission !== undefined, null, { timeout: 60_000 });
    const text = (await fact.count()) === 0;
    expect(text).toBe(true);

    // The next loading screen starts at the saved cursor: the fact after the last one shown (a
    // slow boot may have rotated past the first, so the cursor is read rather than assumed).
    const cursor = await page.evaluate(() =>
      Number(localStorage.getItem('american-revolution-campaign:fact-cursor')),
    );
    expect(cursor).toBeGreaterThanOrEqual(1);
    await page.goto(`/?${QUIET}&test=1&autostep=1&loadingHold=3000&mission=a4-midnight-ride`);
    await expect(page.getByTestId('loading-fact')).toHaveText(order[cursor % order.length]!.text, {
      timeout: 30_000,
    });
    await expect(page.getByTestId('loading')).toHaveCount(0, { timeout: 60_000 });
    expect(errors).toEqual([]);
  });

  test('Play from the Campaign timeline goes through the loading screen too', async ({ page }) => {
    test.setTimeout(120_000);
    await openTitle(page, `${QUIET}&loadingHold=3000`);
    await begin(page);
    await page.getByTestId('menu-campaign').click();
    await expect(page.getByTestId('mission-select')).toBeVisible();
    await page
      .locator('[data-testid="mission-row"][data-id="a4-midnight-ride"]')
      .getByTestId('mission-play')
      .click();
    await expect(page.getByTestId('loading-fact')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('loading')).toHaveCount(0, { timeout: 60_000 });
  });

  test('the pause menu has How to Play; Esc closes it first, then the pause menu', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await page.goto(`/?${QUIET}&test=1&autostep=1&mission=a4-midnight-ride`);
    await page.waitForFunction(() => window.__mission !== undefined, null, { timeout: 60_000 });
    await expect
      .poll(
        async () =>
          ((await page.evaluate(() => window.__mission!.summary())) as { phase?: string }).phase,
        { timeout: 60_000 },
      )
      .toBe('play');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pause')).toBeVisible();
    const opener = page.getByTestId('pause-how-to-play');
    await opener.focus();
    await opener.click();
    const screen = page.getByTestId('front-how-to-play');
    await expect(screen).toBeVisible();
    await expect(screen.getByTestId('htp-musket-drill')).toHaveCount(1);
    await expect(screen.getByTestId('htp-controls').locator('tbody tr').first()).toContainText(
      'W or Up arrow',
    );
    // The pause menu's table reads the live bindings of the player's input device: F for the butt stroke.
    await expect(
      screen
        .getByTestId('htp-controls')
        .locator('tbody tr', { hasText: 'Butt stroke' })
        .locator('td')
        .last(),
    ).toHaveText('F');
    await expectFocusTrapped(page, 'front-how-to-play', 12);

    // Esc closes How to Play and leaves the pause menu where it was.
    await page.keyboard.press('Escape');
    await expect(screen).toHaveCount(0);
    await expect(page.getByTestId('pause')).toBeVisible();
    await expect(opener).toBeFocused();
    // The next Esc is the pause menu's own.
    await page.waitForTimeout(300);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pause')).toBeHidden();
    expect(errors).toEqual([]);
  });
});
