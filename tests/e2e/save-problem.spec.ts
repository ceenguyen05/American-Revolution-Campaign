/**
 * L-45: a browser store that refuses writes (full disk, blocked storage). The game keeps the
 * progress in memory, the title says plainly that it is not being kept, and the warning goes away
 * when a write works again. Headless like every other spec.
 */
import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__title` declaration.
import type {} from '../../src/app/main-app';

const QUERY = 'preset=low&renderer=webgl2&skipIntro=1&notice=0&audio=0';

async function openTitle(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) {
      errors.push(m.text());
    }
  });
  // Every write to the save database can be made to fail like a full disk.
  await page.addInitScript(() => {
    const w = window as unknown as { __full?: boolean };
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args: Parameters<typeof put>) {
      if (w.__full) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      return put.apply(this, args);
    };
  });
  await page.goto(`/?${QUERY}`);
  await page.waitForFunction(() => window.__title !== undefined, null, { timeout: 60_000 });
  return errors;
}

const setFull = (page: Page, full: boolean): Promise<void> =>
  page.evaluate((f) => void ((window as unknown as { __full?: boolean }).__full = f), full);

const finishRun = (page: Page, missionId: string, order: number): Promise<void> =>
  page.evaluate(
    async ([id, n]) => {
      const saves = window.__title!.saves;
      saves.recordRun({ missionId: id as string, order: n as number, outcome: 'p', kind: 'pass' });
      await saves.flush();
    },
    [missionId, order],
  );

test('a full store shows a warning on the title, keeps progress in memory and recovers', async ({
  page,
}) => {
  const errors = await openTitle(page);
  const warning = page.getByTestId('title-save-problem');
  await expect(warning).toBeHidden();

  await setFull(page, true);
  await finishRun(page, 'a4-midnight-ride', 10);
  await expect(warning).toBeVisible();
  await expect(warning).toContainText('no storage space left');
  const state = await page.evaluate(() => ({
    problem: window.__title!.saves.health().problem,
    completed: window.__title!.saves.campaign().missions['a4-midnight-ride']?.completed,
  }));
  expect(state).toEqual({ problem: 'quota', completed: true });

  // The select still works from memory: M11 is open.
  await page.getByTestId('title-begin').click();
  await expect(page.getByTestId('title-menu')).toBeVisible();
  await page.getByTestId('menu-campaign').click();
  await expect(
    page.locator('[data-testid="mission-row"][data-id="a4-lexington-green"]'),
  ).toHaveAttribute('data-state', 'available');
  await page.getByTestId('select-back').click();

  await setFull(page, false);
  await finishRun(page, 'a4-lexington-green', 11);
  await expect(warning).toBeHidden();
  expect(errors).toEqual([]);
});
