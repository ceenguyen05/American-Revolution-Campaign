/**
 * L-45: accessibility. The title and Settings can be driven with the keyboard alone (focus lands
 * where it should, Escape steps back, Space flips a switch), the display switches reach the page
 * root and survive a reload, and reduced motion holds whether the player asks or the system does.
 *
 * Headless like every other spec. No real sound is needed (`audio=0`).
 */
import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__title` declaration.
import type {} from '../../src/app/main-app';

const TITLE = 'preset=low&renderer=webgl2&skipIntro=1&notice=0&audio=0';

async function openTitle(page: Page): Promise<void> {
  await page.goto(`/?${TITLE}`);
  await page.waitForFunction(() => window.__title !== undefined, null, { timeout: 60_000 });
}

const focusedTestId = (page: Page): Promise<string | null> =>
  page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset['testid'] ?? null);

const rootAttr = (page: Page, name: string): Promise<string | null> =>
  page.evaluate((n) => document.documentElement.getAttribute(n), name);

/** Title to the open Settings screen with the keyboard only. */
async function keyboardToSettings(page: Page): Promise<void> {
  await openTitle(page);
  await page.getByTestId('title-begin').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('title-menu')).toBeVisible();
  // Focus is already on a menu button; walk down with Tab until Settings has it.
  for (let i = 0; i < 12 && (await focusedTestId(page)) !== 'menu-settings'; i++) {
    await page.keyboard.press('Tab');
  }
  expect(await focusedTestId(page)).toBe('menu-settings');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('settings')).toBeVisible();
}

test.describe('keyboard only', () => {
  test('the title menu opens, takes focus, and Settings opens and closes with keys', async ({
    page,
  }) => {
    await keyboardToSettings(page);
    // Escape or Back returns to the menu with focus on the entry that opened it.
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('settings')).toBeHidden();
    await expect(page.getByTestId('title-menu')).toBeVisible();
    expect(await focusedTestId(page)).toBe('menu-settings');
  });

  test('Tab reaches every Settings switch in page order, and Space flips them', async ({
    page,
  }) => {
    await keyboardToSettings(page);
    const order: string[] = [];
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Tab');
      const id = await focusedTestId(page);
      if (id) order.push(id);
      if (id === 'settings-back') break;
    }
    // Every control the screen shows is reachable before Back, and Back is the way out.
    expect(order).toContain('settings-captionbg-light');
    expect(order).toContain('settings-colorsafe');
    expect(order).toContain('settings-reducemotion');
    expect(order.at(-1)).toBe('settings-back');
    // The display switches come after the caption rows, so the order follows the page.
    expect(order.indexOf('settings-colorsafe')).toBeGreaterThan(
      order.indexOf('settings-captionbg-light'),
    );
    expect(order.indexOf('settings-reducemotion')).toBeGreaterThan(
      order.indexOf('settings-colorsafe'),
    );

    await page.getByTestId('settings-colorsafe').focus();
    await page.keyboard.press('Space');
    await expect(page.getByTestId('settings-colorsafe')).toBeChecked();
    expect(await rootAttr(page, 'data-arc-color-safe')).toBe('true');
    await page.getByTestId('settings-reducemotion').focus();
    await page.keyboard.press('Space');
    expect(await rootAttr(page, 'data-arc-reduce-motion')).toBe('true');
  });

  test('arrow keys move between the Settings tabs', async ({ page }) => {
    await keyboardToSettings(page);
    await page.getByTestId('settings-tab-general').focus();
    await page.keyboard.press('ArrowRight');
    expect(await focusedTestId(page)).not.toBe('settings-tab-general');
    expect((await focusedTestId(page)) ?? '').toMatch(/^settings-tab-/);
  });

  test('the focused control has a visible outline', async ({ page }) => {
    await keyboardToSettings(page);
    await page.keyboard.press('Tab');
    const outline = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      const cs = getComputedStyle(el);
      return {
        style: cs.outlineStyle,
        width: parseFloat(cs.outlineWidth),
        shadow: cs.boxShadow,
      };
    });
    expect(outline.style !== 'none' || outline.shadow !== 'none').toBe(true);
    if (outline.style !== 'none') expect(outline.width).toBeGreaterThanOrEqual(2);
  });
});

test.describe('display switches', () => {
  test('caption backing, colour-safe and reduce motion reach the page and survive a reload', async ({
    page,
  }) => {
    await openTitle(page);
    await page.getByTestId('title-begin').click();
    await page.getByTestId('menu-settings').click();
    await page.getByTestId('settings-captionbg-solid').click();
    await page.getByTestId('settings-colorsafe').check();
    await page.getByTestId('settings-reducemotion').check();
    await page.getByTestId('settings-captionsize-xlarge').click();
    expect(await rootAttr(page, 'data-arc-caption-bg')).toBe('solid');
    expect(await rootAttr(page, 'data-arc-color-safe')).toBe('true');
    expect(await rootAttr(page, 'data-arc-reduce-motion')).toBe('true');

    await page.reload();
    await page.waitForFunction(() => window.__title !== undefined, null, { timeout: 60_000 });
    expect(await rootAttr(page, 'data-arc-caption-bg')).toBe('solid');
    expect(await rootAttr(page, 'data-arc-color-safe')).toBe('true');
    expect(await rootAttr(page, 'data-arc-reduce-motion')).toBe('true');
  });

  test('the caption backing alpha follows the choice', async ({ page }) => {
    await openTitle(page);
    await page.getByTestId('title-begin').click();
    await page.getByTestId('menu-settings').click();
    const alpha = async (): Promise<number> =>
      page.evaluate(() => {
        const el = document.createElement('div');
        el.className = 'arc-cap';
        document.body.append(el);
        const bg = getComputedStyle(el).backgroundColor;
        el.remove();
        const m = /rgba?\(([^)]+)\)/.exec(bg);
        const parts = (m?.[1] ?? '').split(',').map((s) => parseFloat(s));
        return parts.length === 4 ? (parts[3] ?? 1) : 1;
      });
    await page.getByTestId('settings-captionbg-light').click();
    expect(await alpha()).toBeCloseTo(0.5, 2);
    // `normal` is the base look in the mission styles, which the title page has not loaded.
    await page.getByTestId('settings-captionbg-normal').click();
    expect(await rootAttr(page, 'data-arc-caption-bg')).toBe('normal');
    await page.getByTestId('settings-captionbg-solid').click();
    expect(await alpha()).toBeCloseTo(0.96, 2);
  });

  test('Reduce motion stops every transition and loop', async ({ page }) => {
    await openTitle(page);
    await page.getByTestId('title-begin').click();
    await page.getByTestId('menu-settings').click();
    await page.getByTestId('settings-reducemotion').check();
    const longest = await page.evaluate(() => {
      let max = 0;
      for (const el of document.querySelectorAll('*')) {
        const cs = getComputedStyle(el);
        for (const d of [cs.animationDuration, cs.transitionDuration]) {
          for (const part of d.split(',')) {
            const sec = part.trim().endsWith('ms') ? parseFloat(part) / 1000 : parseFloat(part);
            if (sec > max) max = sec;
          }
        }
      }
      return max;
    });
    expect(longest).toBeLessThan(0.01);
  });
});

test.describe('system reduced motion', () => {
  test('follows the system setting without any switch', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openTitle(page);
    expect(await rootAttr(page, 'data-arc-reduce-motion')).toBe('true');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect.poll(() => rootAttr(page, 'data-arc-reduce-motion')).toBe('false');
  });
});
