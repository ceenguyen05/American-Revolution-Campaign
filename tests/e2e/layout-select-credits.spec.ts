/**
 * L-45: layout of the mission select and the Credits screen at 1280x720 and 1920x1080. The checks
 * are geometric, so a CSS change that squeezes the title column, pushes a button off the panel,
 * adds a sideways scrollbar or breaks a short word in a table cell fails here. Screenshots of
 * both screens at both sizes are kept in docs/qa/ui/.
 *
 * Headless like every other spec. No real sound is needed (`audio=0`).
 */
import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__title` declaration.
import type {} from '../../src/app/main-app';
import { pressCampaign } from './campaign-menu';

const TITLE = 'preset=low&renderer=webgl2&skipIntro=1&notice=0&audio=0';
const SIZES = [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
] as const;

async function openTitleMenu(page: Page): Promise<void> {
  await page.goto(`/?${TITLE}`);
  await page.waitForFunction(() => window.__title !== undefined, null, { timeout: 60_000 });
  await page.getByTestId('title-begin').click();
  await expect(page.getByTestId('title-menu')).toBeVisible();
}

/** Page-level sideways overflow: the document is no wider than the window. */
const horizontalOverflow = (page: Page): Promise<number> =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

for (const size of SIZES) {
  test.describe(`${size.width}x${size.height}`, () => {
    test.use({ viewport: size });

    test('mission select: wide title column, buttons inside the panel, no sideways scroll', async ({
      page,
    }) => {
      await openTitleMenu(page);
      await pressCampaign(page);
      const select = page.getByTestId('mission-select');
      await expect(select).toBeVisible();
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);

      const m = await page.evaluate(() => {
        const panel = document.querySelector<HTMLElement>('[data-testid="mission-select"]')!;
        const p = panel.getBoundingClientRect();
        const em = parseFloat(getComputedStyle(panel).fontSize);
        const rows = [...panel.querySelectorAll<HTMLElement>('[data-testid="mission-row"]')];
        const bad: string[] = [];
        let narrowest = Infinity;
        for (const r of rows) {
          const id = r.dataset['id'] ?? '?';
          const body = r.querySelector<HTMLElement>('.arc-sel__body')!.getBoundingClientRect();
          const side = r.querySelector<HTMLElement>('.arc-sel__side')!.getBoundingClientRect();
          const date = r.querySelector<HTMLElement>('.arc-sel__date')!.getBoundingClientRect();
          const title = r.querySelector<HTMLElement>('.arc-sel__title')!;
          const tb = title.getBoundingClientRect();
          narrowest = Math.min(narrowest, tb.width / em);
          // Columns do not run into each other, and nothing leaves the panel.
          if (date.right > body.left + 1) bad.push(`${id}: date overlaps body`);
          if (body.right > side.left + 1) bad.push(`${id}: body overlaps side`);
          if (side.right > p.right + 1) bad.push(`${id}: side leaves the panel`);
          if (title.scrollWidth > title.clientWidth + 1) bad.push(`${id}: title overflows`);
          // A title is at most two lines.
          const line = parseFloat(getComputedStyle(title).lineHeight) || em * 1.35;
          if (tb.height > line * 2.2) bad.push(`${id}: title runs to ${Math.round(tb.height)}px`);
          for (const b of r.querySelectorAll<HTMLElement>('button')) {
            const bb = b.getBoundingClientRect();
            if (bb.right > p.right + 1) bad.push(`${id}: ${b.dataset['testid']} past the panel`);
            if (b.scrollWidth > b.clientWidth + 1) bad.push(`${id}: ${b.dataset['testid']} clips`);
          }
        }
        return { bad, narrowest, rows: rows.length, panelRight: p.right, vw: window.innerWidth };
      });
      expect(m.rows).toBe(24);
      expect(m.bad).toEqual([]);
      // The title column is at least 12 em wide on every row, at both sizes.
      expect(m.narrowest).toBeGreaterThanOrEqual(12);
      expect(m.panelRight).toBeLessThanOrEqual(m.vw);

      // A long title stays on one line, and the first mission's Play is reachable.
      const m10 = page.locator('[data-testid="mission-row"][data-id="a4-midnight-ride"]');
      await m10.scrollIntoViewIfNeeded();
      const oneLine = await m10
        .locator('.arc-sel__title')
        .evaluate(
          (el) =>
            el.getBoundingClientRect().height < parseFloat(getComputedStyle(el).lineHeight) * 1.6,
        );
      expect(oneLine).toBe(true);
      const first = page.locator('[data-testid="mission-row"][data-id="a1-the-walk"]');
      await first.scrollIntoViewIfNeeded();
      await expect(first.getByTestId('mission-play')).toBeInViewport();
      await page.screenshot({
        path: `docs/qa/ui/${size.width}x${size.height}/e2e-mission-select.jpg`,
        type: 'jpeg',
        quality: 70,
      });
    });

    test('credits: no sideways scroll, short words stay whole in the tables, Close is reachable', async ({
      page,
    }) => {
      await openTitleMenu(page);
      await page.getByTestId('menu-credits').click();
      const screen = page.getByTestId('front-credits');
      await expect(screen).toBeVisible();
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);

      const m = await page.evaluate(() => {
        const root = document.querySelector<HTMLElement>('[data-testid="front-credits"]')!;
        const body = root.querySelector<HTMLElement>('[data-testid="front-credits-body"]')!;
        const bad: string[] = [];
        const r = root.getBoundingClientRect();
        if (r.right > window.innerWidth + 1 || r.left < -1) bad.push('screen leaves the window');
        if (body.scrollWidth > body.clientWidth + 1) bad.push('body scrolls sideways');
        // Width of a word at the cell's own font, no wrapping allowed.
        const probe = document.createElement('span');
        probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;';
        root.append(probe);
        let cells = 0;
        for (const cell of body.querySelectorAll<HTMLElement>('td, th')) {
          cells++;
          const cs = getComputedStyle(cell);
          probe.style.font = cs.font;
          probe.style.letterSpacing = cs.letterSpacing;
          probe.style.textTransform = cs.textTransform;
          const inner =
            cell.getBoundingClientRect().width -
            parseFloat(cs.paddingLeft) -
            parseFloat(cs.paddingRight);
          for (const word of (cell.textContent ?? '').split(/\s+/)) {
            // Short plain words only: addresses and licence ids may break, a name may not.
            if (!/^[A-Za-z]{3,10}$/.test(word)) continue;
            probe.textContent = word;
            if (probe.getBoundingClientRect().width > inner + 1) {
              bad.push(`"${word}" is wider than its cell (${Math.round(inner)}px)`);
            }
          }
        }
        return { bad, cells, tables: body.querySelectorAll('table').length };
      });
      expect(m.tables).toBeGreaterThanOrEqual(3);
      expect(m.cells).toBeGreaterThan(20);
      expect(m.bad).toEqual([]);

      await expect(page.getByTestId('front-close')).toBeInViewport();
      await page.screenshot({
        path: `docs/qa/ui/${size.width}x${size.height}/e2e-credits.jpg`,
        type: 'jpeg',
        quality: 70,
      });
      // Close with the keyboard returns to the title menu.
      await page.keyboard.press('Escape');
      await expect(screen).toBeHidden();
      await expect(page.getByTestId('title-menu')).toBeVisible();
    });
  });
}
