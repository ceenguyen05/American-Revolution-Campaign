/**
 * L-46: the campaign map view of the mission select (ADR 0014) at 1280x720 and 1920x1080. The
 * slice is open and the rest read "In production" exactly as on the timeline; the pins are real
 * buttons (Tab, arrow keys, Enter), none touches another, all stay inside the drawing, and the
 * choice of view is remembered. Screenshots are kept in docs/qa/ui/.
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

async function openSelect(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) {
      errors.push(m.text());
    }
  });
  await page.goto(`/?${TITLE}`);
  await page.waitForFunction(() => window.__title !== undefined, null, { timeout: 60_000 });
  await page.getByTestId('title-begin').click();
  await expect(page.getByTestId('title-menu')).toBeVisible();
  await pressCampaign(page);
  return errors;
}

const pin = (page: Page, order: number) =>
  page.locator(`[data-testid="map-pin"][data-order="${order}"]`);
const focusedPin = (page: Page): Promise<string | null> =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    return el?.dataset['testid'] === 'map-pin' ? (el.dataset['order'] ?? null) : null;
  });

test('the map is fetched only when its view is opened', async ({ page }) => {
  const fetched: string[] = [];
  page.on('request', (r) => {
    if (/\/assets\/map-view[^/]*\.(js|css)$/.test(r.url())) fetched.push(r.url());
  });
  await openSelect(page);
  await expect(page.getByTestId('mission-row')).toHaveCount(24);
  expect(fetched, 'nothing of the map on the title or the timeline').toEqual([]);
  await page.getByTestId('select-view-map').click();
  await expect(page.getByTestId('mission-map')).toBeVisible();
  expect(fetched.filter((u) => u.endsWith('.js'))).toHaveLength(1);
});

test('finished missions show their grade, and the acts can be picked out', async ({ page }) => {
  // Two missions already passed, one of them with a grade.
  await page.addInitScript(() => {
    const done = { completed: true, outcomesDiscovered: ['x'] };
    sessionStorage.setItem(
      'arc.progress.v1',
      JSON.stringify({
        missions: { 'a1-the-walk': { ...done, bestGrade: 'A' }, 'a1-below-deck': done },
      }),
    );
  });
  const errors = await openSelect(page);
  await page.getByTestId('select-view-map').click();
  await expect(page.getByTestId('mission-map')).toBeVisible();

  const badge = (n: number) =>
    pin(page, n).evaluate((el) => getComputedStyle(el, '::after').content);
  await expect(pin(page, 1)).toHaveAttribute('data-state', 'finished');
  await expect(pin(page, 1)).toHaveAttribute('data-grade', 'A');
  await expect(pin(page, 1)).toHaveAttribute('aria-label', /finished, best grade A$/);
  expect(await badge(1)).toBe('"A"');
  expect(await badge(2)).not.toBe('"A"');
  await expect(pin(page, 2)).toHaveAttribute('data-state', 'finished');
  await expect(pin(page, 2)).not.toHaveAttribute('data-grade');
  await expect(pin(page, 3)).toHaveAttribute('data-state', 'available');
  await page.screenshot({
    path: 'docs/qa/ui/1280x720/e2e-mission-map-progress.jpg',
    type: 'jpeg',
    quality: 70,
  });

  // Act buttons: IV fades the other acts and opens its first mission; All clears it.
  const act = (n: number) => page.locator(`[data-testid="map-act"][data-act="${n}"]`);
  const dimmed = page.locator('.arc-map__pin--dim');
  await act(4).click();
  await expect(act(4)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('map-act-name')).toContainText("Heard 'Round the World");
  await expect(dimmed).toHaveCount(19);
  await expect(page.getByTestId('map-detail-title')).toHaveText('The Midnight Ride');
  await page.screenshot({
    path: 'docs/qa/ui/1280x720/e2e-mission-map-act.jpg',
    type: 'jpeg',
    quality: 70,
  });
  // The keyboard works them too, and walking out of the act moves the highlight.
  await act(2).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('map-act-name')).toContainText('French and Indian War');
  await expect(pin(page, 4)).toHaveAttribute('aria-current', 'true');
  await pin(page, 6).focus();
  await page.keyboard.press('ArrowRight');
  await expect(act(3)).toHaveAttribute('aria-pressed', 'true');
  await act(0).click();
  await expect(dimmed).toHaveCount(0);
  await expect(page.getByTestId('map-act-name')).toHaveText('All six acts');
  expect(errors).toEqual([]);
});

test('the choice of view is remembered, and the timeline is still there', async ({ page }) => {
  await openSelect(page);
  await expect(page.getByTestId('mission-row')).toHaveCount(24);
  await expect(page.getByTestId('select-view-timeline')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('select-view-map').click();
  await expect(page.getByTestId('mission-map')).toBeVisible();
  await expect(page.getByTestId('mission-row')).toBeHidden();
  await page.getByTestId('select-back').click();
  await page.getByTestId('menu-campaign').click();
  await expect(page.getByTestId('mission-map')).toBeVisible();
  // The map arrives a moment after the select opens; focus still ends on the next mission's pin.
  await expect.poll(() => focusedPin(page)).toBe('1');
  await page.getByTestId('select-view-timeline').click();
  await expect(page.getByTestId('mission-row').first()).toBeVisible();
  await expect(page.getByTestId('mission-map')).toBeHidden();
});

for (const size of SIZES) {
  test.describe(`${size.width}x${size.height}`, () => {
    test.use({ viewport: size });

    test('the first mission open, the rest locked; pins are clear targets inside the drawing', async ({
      page,
    }) => {
      const errors = await openSelect(page);
      await page.getByTestId('select-view-map').click();
      await expect(page.getByTestId('mission-map')).toBeVisible();
      await expect(page.getByTestId('map-pin')).toHaveCount(24);
      await expect(pin(page, 1)).toHaveAttribute('data-state', 'available');
      await expect(pin(page, 2)).toHaveAttribute('data-state', 'locked');
      await expect(page.locator('[data-testid="map-pin"][data-state="locked"]')).toHaveCount(23);
      await expect(page.locator('[data-testid="map-pin"][data-state="in-production"]')).toHaveCount(
        0,
      );
      // It opens on the mission Continue would start, with Play ready.
      await expect(page.getByTestId('map-detail-title')).toHaveText('The Walk');
      await expect(page.getByTestId('mission-play')).toBeVisible();

      const geo = await page.evaluate(() => {
        const stage = document
          .querySelector<HTMLElement>('.arc-map__stage')!
          .getBoundingClientRect();
        const boxes = [...document.querySelectorAll<HTMLElement>('[data-testid="map-pin"]')].map(
          (el) => ({ id: el.dataset['order']!, r: el.getBoundingClientRect() }),
        );
        const bad: string[] = [];
        let smallest = Infinity;
        for (const [i, a] of boxes.entries()) {
          smallest = Math.min(smallest, a.r.width, a.r.height);
          if (a.r.left < stage.left || a.r.right > stage.right) bad.push(`${a.id} leaves sideways`);
          if (a.r.top < stage.top || a.r.bottom > stage.bottom)
            bad.push(`${a.id} leaves vertically`);
          for (const b of boxes.slice(i + 1)) {
            const dx = a.r.left + a.r.width / 2 - (b.r.left + b.r.width / 2);
            const dy = a.r.top + a.r.height / 2 - (b.r.top + b.r.height / 2);
            if (Math.hypot(dx, dy) < (a.r.width + b.r.width) / 2)
              bad.push(`${a.id} touches ${b.id}`);
          }
        }
        const side = document
          .querySelector<HTMLElement>('.arc-map__detail')!
          .getBoundingClientRect();
        if (side.right > window.innerWidth || side.bottom > window.innerHeight)
          bad.push('detail off screen');
        if (stage.left < 0 || stage.bottom > window.innerHeight) bad.push('map off screen');
        return {
          bad,
          smallest,
          overflow: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      expect(geo.bad).toEqual([]);
      expect(geo.smallest).toBeGreaterThanOrEqual(24);
      expect(geo.overflow).toBeLessThanOrEqual(0);

      await page.screenshot({
        path: `docs/qa/ui/${size.width}x${size.height}/e2e-mission-map.jpg`,
        type: 'jpeg',
        quality: 70,
      });
      expect(errors).toEqual([]);
    });

    test('keyboard only: arrows move along the campaign, Tab reaches Play, Esc goes back', async ({
      page,
    }) => {
      await openSelect(page);
      await page.getByTestId('select-view-map').click();
      await expect(page.getByTestId('mission-map')).toBeVisible();

      // Only the chosen pin is in the Tab order.
      const tabbable = await page.locator('[data-testid="map-pin"][tabindex="0"]').count();
      expect(tabbable).toBe(1);
      await pin(page, 1).focus();
      await page.keyboard.press('ArrowRight');
      expect(await focusedPin(page)).toBe('2');
      await expect(page.getByTestId('map-detail-title')).toHaveText('Eight Weeks Below Deck');
      await expect(page.getByTestId('mission-status')).toContainText('Finish The Walk');
      await expect(page.getByTestId('mission-play')).toHaveCount(0);

      await page.keyboard.press('End');
      expect(await focusedPin(page)).toBe('24');
      await expect(page.getByTestId('mission-status')).toContainText('Finish ');
      await page.keyboard.press('Home');
      expect(await focusedPin(page)).toBe('1');
      await page.keyboard.press('ArrowDown');
      expect(await focusedPin(page)).toBe('2');

      // Back to the open mission: Tab leaves the pins for the Play button.
      await pin(page, 1).focus();
      await page.keyboard.press('Tab');
      const next = await page.evaluate(
        () => (document.activeElement as HTMLElement | null)?.dataset['testid'] ?? null,
      );
      expect(['mission-notes', 'mission-play']).toContain(next);
      await expect(page.getByTestId('mission-play')).toBeVisible();

      // A click selects too.
      await pin(page, 13).click();
      await expect(page.getByTestId('map-detail-title')).toHaveText(/^Breed.s Hill$/);
    });
  });
}

// L-47: the map costs little on Low. The drawing is a few dozen SVG nodes and 24 buttons, a
// selection redraws only the detail panel (the pins stay the same elements), a key press asks for
// a handful of style recalcs and layouts, not a rebuild, and the idle map does no layout at all.
test('Low cost: small DOM, pins kept on selection, few layouts per key, none idle', async ({
  page,
}) => {
  const errors = await openSelect(page);
  await page.getByTestId('select-view-map').click();
  await expect(page.getByTestId('mission-map')).toBeVisible();
  const count = (): Promise<{ all: number; svg: number; pins: number }> =>
    page.evaluate(() => {
      const root = document.querySelector('[data-testid="mission-map"]')!;
      return {
        all: root.querySelectorAll('*').length + 1,
        svg: root.querySelectorAll('svg *').length,
        pins: root.querySelectorAll('[data-testid="map-pin"]').length,
      };
    });
  const before = await count();
  expect(before.pins).toBe(24);
  expect(before.all, 'DOM nodes in the map').toBeLessThanOrEqual(400);
  expect(before.svg, 'SVG nodes in the drawing').toBeLessThanOrEqual(260);

  // Tag the pins: the same elements must be there after a walk along the campaign.
  await page.evaluate(() => {
    document.querySelectorAll('[data-testid="map-pin"]').forEach((el, i) => {
      (el as unknown as { __tag: number }).__tag = i + 1;
    });
  });

  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const metrics = async (): Promise<Record<string, number>> => {
    const { metrics: list } = await cdp.send('Performance.getMetrics');
    return Object.fromEntries(list.map((m) => [m.name, m.value]));
  };

  // Idle for a second: no layout, no style work (nothing animates on the map).
  await page.waitForTimeout(500);
  const idle0 = await metrics();
  await page.waitForTimeout(1500);
  const idle1 = await metrics();
  const idleLayouts = idle1['LayoutCount']! - idle0['LayoutCount']!;
  expect(idleLayouts, 'layouts while idle').toBeLessThanOrEqual(1);

  // Walk the whole campaign with the arrow keys.
  await pin(page, 1).focus();
  const m0 = await metrics();
  for (let i = 0; i < 23; i++) {
    await page.keyboard.press('ArrowRight');
    expect(await focusedPin(page)).toBe(String(i + 2));
  }
  const m1 = await metrics();
  const keys = 23;
  const layoutsPerKey = (m1['LayoutCount']! - m0['LayoutCount']!) / keys;
  const recalcPerKey = (m1['RecalcStyleCount']! - m0['RecalcStyleCount']!) / keys;
  const layoutMsPerKey = ((m1['LayoutDuration']! - m0['LayoutDuration']!) * 1000) / keys;
  console.log(
    `MAP COST ${JSON.stringify({ ...before, idleLayouts, layoutsPerKey, recalcPerKey, layoutMsPerKey })}`,
  );
  expect(layoutsPerKey, 'layouts per key press').toBeLessThanOrEqual(3);
  expect(recalcPerKey, 'style recalcs per key press').toBeLessThanOrEqual(6);
  // Measured 4.8 ms headless on software GL with the whole title page behind (one layout a key).
  expect(layoutMsPerKey, 'layout ms per key press').toBeLessThanOrEqual(8);

  const kept = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="map-pin"]')].every(
      (el, i) => (el as unknown as { __tag?: number }).__tag === i + 1,
    ),
  );
  expect(kept, 'the pins are the same elements after the walk').toBe(true);
  // The detail panel differs per mission, so the count may shrink but never grow.
  expect((await count()).all, 'no node growth').toBeLessThanOrEqual(before.all);

  // Switching views back and forth leaves no leftovers.
  for (let i = 0; i < 4; i++) {
    await page.getByTestId('select-view-timeline').click();
    await page.getByTestId('select-view-map').click();
  }
  expect((await count()).all, 'no node growth over view switches').toBeLessThanOrEqual(before.all);
  expect(await page.getByTestId('mission-map').count(), 'one map in the page').toBe(1);
  expect(errors).toEqual([]);
});
