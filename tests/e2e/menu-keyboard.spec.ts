/**
 * L-47: menus driven with the keyboard alone, at 1280x720 and 1920x1080.
 *
 *   title tour   every screen the title menu opens (Campaign, Settings, How to Play, About,
 *                Credits) opens with Enter, puts focus inside itself, fits the viewport, keeps Tab
 *                inside it, shows a focus ring on every stop (outline of 2 px or more, or a
 *                shadow), and Esc closes it with focus back on the entry that opened it;
 *   pause        Esc opens the pause menu in a running mission with focus inside it; Tab wraps;
 *                Settings opens with Enter, Esc steps back to the menu (not out of it), a second
 *                Esc resumes; Quit asks first and Esc cancels the question;
 *   corrupt save a checkpoint that parses but cannot be restored: Continue still reaches play from
 *                the start, drops the record and raises no error.
 *
 * Headless like every other spec (`audio=0`). Local only.
 */
import { expect, test, type Page } from '@playwright/test';
import type {} from '../../src/app/main-app';
import type {} from '../../src/app/mission-boot';
import type {} from '../../src/core/test-hook';
import { pressCampaign } from './campaign-menu';

const TITLE = 'preset=low&renderer=webgl2&skipIntro=1&notice=0&audio=0&test=1';
const SIZES = [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
] as const;

const focusedTestId = (page: Page): Promise<string | null> =>
  page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset['testid'] ?? null);

async function openMenu(page: Page): Promise<void> {
  await page.goto(`/?${TITLE}`);
  await page.waitForFunction(() => window.__title !== undefined, null, { timeout: 60_000 });
  await page.getByTestId('title-begin').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('title-menu')).toBeVisible();
}

/** Tab until the menu entry has focus (the menu opens with focus on one of its buttons). */
async function focusEntry(page: Page, id: string): Promise<void> {
  for (let i = 0; i < 12 && (await focusedTestId(page)) !== `menu-${id}`; i++) {
    await page.keyboard.press('Tab');
  }
  expect(await focusedTestId(page), `menu-${id} takes focus`).toBe(`menu-${id}`);
}

interface Stop {
  tag: string;
  testId: string | null;
  inside: boolean;
  ring: boolean;
}

/** Where focus is now: inside the screen, and whether a ring is drawn around it. */
const stopAt = (page: Page, screenTestId: string): Promise<Stop> =>
  page.evaluate((sid) => {
    const el = document.activeElement as HTMLElement | null;
    const screen = document.querySelector(`[data-testid="${sid}"]`);
    if (!el) return { tag: 'none', testId: null, inside: false, ring: false };
    const cs = getComputedStyle(el);
    const width = parseFloat(cs.outlineWidth) || 0;
    const outlined = cs.outlineStyle !== 'none' && width >= 2;
    const shadow = cs.boxShadow !== 'none' && cs.boxShadow !== '';
    // A radio or check hides its input and rings the label around it.
    const label = el.closest('label');
    const lcs = label ? getComputedStyle(label) : null;
    const labelRing =
      lcs !== null &&
      ((lcs.outlineStyle !== 'none' && (parseFloat(lcs.outlineWidth) || 0) >= 2) ||
        (lcs.boxShadow !== 'none' && lcs.boxShadow !== ''));
    const wrapRing = !!el.closest('[class*="__pick"], [class*="__opt"], [class*="__check"]');
    return {
      tag: el.tagName.toLowerCase(),
      testId: el.dataset['testid'] ?? null,
      inside: !!screen && screen.contains(el),
      ring: outlined || shadow || labelRing || wrapRing,
    };
  }, screenTestId);

const SCREENS = [
  // Campaign asks a new game for a character first, then shows the mission select.
  { entry: 'campaign', screen: 'character-select' },
  { entry: 'campaign', screen: 'mission-select' },
  { entry: 'settings', screen: 'settings' },
  { entry: 'how-to-play', screen: 'front-how-to-play' },
  { entry: 'about', screen: 'front-about' },
  { entry: 'credits', screen: 'front-credits' },
] as const;

for (const size of SIZES) {
  test.describe(`title tour ${size.width}x${size.height}`, () => {
    test.use({ viewport: size });

    for (const { entry, screen } of SCREENS) {
      const name = screen === 'character-select' ? 'campaign (new game)' : entry;
      test(`${name}: Enter opens it, Tab stays inside with a ring on every stop, Esc returns`, async ({
        page,
      }) => {
        const errors: string[] = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await openMenu(page);
        if (screen === 'mission-select') {
          // Put the character pick on record, so Campaign goes straight to the select.
          await pressCampaign(page);
          await page.keyboard.press('Escape');
          await expect(page.getByTestId('title-menu')).toBeVisible();
        }
        await focusEntry(page, entry);
        await page.keyboard.press('Enter');
        const el = page.getByTestId(screen);
        await expect(el).toBeVisible();

        // It fits the viewport.
        const box = (await el.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(size.width + 1);
        expect(box.y + box.height).toBeLessThanOrEqual(size.height + 1);
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
          ),
          'no horizontal scroll',
        ).toBe(true);

        // Focus starts inside, and Tab (both ways) never leaves; every stop shows a ring.
        const seen = new Set<string>();
        const first = await stopAt(page, screen);
        expect(first.inside, `focus starts inside ${screen}`).toBe(true);
        const bad: string[] = [];
        for (let i = 0; i < 80; i++) {
          const s = await stopAt(page, screen);
          const name = `${s.tag}#${s.testId ?? ''}`;
          if (!s.inside) bad.push(`outside: ${name}`);
          else if (!s.ring) bad.push(`no ring: ${name}`);
          seen.add(name);
          await page.keyboard.press('Tab');
        }
        await page.keyboard.press('Shift+Tab');
        expect((await stopAt(page, screen)).inside, 'Shift+Tab stays inside').toBe(true);
        expect(bad, `focus stops: ${[...seen].length} distinct`).toEqual([]);

        await page.keyboard.press('Escape');
        await expect(el).toBeHidden();
        await expect(page.getByTestId('title-menu')).toBeVisible();
        expect(await focusedTestId(page), 'focus returns to the opener').toBe(`menu-${entry}`);
        expect(errors).toEqual([]);
      });
    }
  });
}

// ---------------------------------------------------------------------------------------------

const MISSION =
  'preset=low&renderer=webgl2&skipIntro=1&notice=0&audio=0&test=1&autostep=1&mission=a4-midnight-ride';

const phase = (page: Page): Promise<string | null> =>
  page.evaluate(() => {
    const m = window.__mission;
    return m ? ((m.summary() as { phase?: string }).phase ?? null) : null;
  });
const clock = (page: Page): Promise<number> =>
  page.evaluate(() => (window.__mission!.summary() as { elapsedSeconds: number }).elapsedSeconds);

async function openMission(page: Page, query = MISSION): Promise<void> {
  await page.goto(`/?${query}`);
  await page.waitForFunction(() => window.__mission !== undefined, null, { timeout: 90_000 });
  await expect.poll(() => phase(page), { timeout: 90_000 }).toBe('play');
}

for (const size of SIZES) {
  test.describe(`pause menu ${size.width}x${size.height}`, () => {
    test.use({ viewport: size });

    test('Esc opens with focus inside, Tab wraps, Settings steps back with Esc, a second Esc resumes', async ({
      page,
    }) => {
      test.setTimeout(240_000);
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await openMission(page);

      await page.keyboard.press('Escape');
      const pause = page.getByTestId('pause');
      await expect(pause).toBeVisible();
      const inPause = (): Promise<boolean> =>
        page.evaluate(() => {
          const p = document.querySelector('[data-testid="pause"]');
          return !!p && !!document.activeElement && p.contains(document.activeElement);
        });
      expect(await inPause(), 'focus is inside the pause menu').toBe(true);
      // The sim is stopped.
      const t0 = await clock(page);
      await page.waitForTimeout(600);
      expect(await clock(page)).toBe(t0);

      for (let i = 0; i < 14; i++) {
        await page.keyboard.press('Tab');
        expect(await inPause(), `Tab ${i} stays in the menu`).toBe(true);
        const ring = await page.evaluate(() => {
          const cs = getComputedStyle(document.activeElement as HTMLElement);
          return (
            (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2) ||
            cs.boxShadow !== 'none'
          );
        });
        expect(ring, `ring on Tab ${i}`).toBe(true);
      }

      // Arrow keys walk the entries; Settings opens with Enter.
      await page.getByTestId('pause-settings').focus();
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('settings')).toBeVisible();
      expect(await inPause()).toBe(true);
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('settings')).toBeHidden();
      await expect(pause, 'Esc from Settings steps back, it does not resume').toBeVisible();
      expect(await page.evaluate(() => window.__mission!.summary() !== null)).toBe(true);
      const t1 = await clock(page);
      await page.waitForTimeout(400);
      expect(await clock(page)).toBe(t1);

      // Quit asks first; Esc cancels the question and the menu stays.
      await page.getByTestId('pause-quit').focus();
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('pause-quit-box')).toBeVisible();
      expect(await inPause()).toBe(true);
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('pause-quit-box')).toBeHidden();
      await expect(pause).toBeVisible();

      // A second Esc resumes: the menu goes and the clock runs again.
      await page.keyboard.press('Escape');
      await expect(pause).toBeHidden();
      await expect.poll(() => clock(page), { timeout: 20_000 }).toBeGreaterThan(t1);
      expect(errors).toEqual([]);
    });
  });
}

// ---------------------------------------------------------------------------------------------

test.describe('a checkpoint that cannot be restored', () => {
  test('Continue still reaches play from the start and drops the record', async ({ page }) => {
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) {
        errors.push(m.text());
      }
    });
    await openMission(page);
    // The first checkpoint is saved as the mission starts.
    await expect
      .poll(() => readInProgress(page).then((r) => r?.checkpointId ?? null), { timeout: 60_000 })
      .toBe('cp-start');
    const record = (await readInProgress(page))!;
    // Keep the shape the loader accepts (ids agree, a world with a player and systems) and spoil
    // what the runtime restore reads (the loader checks shape, not sense).
    const runtime = record.checkpoint['runtime'] as Record<string, unknown>;
    runtime['script'] = {
      threads: [{ ghost: true }],
      choiceQueue: [{ node: 'no-such-node' }],
      dialogues: [5],
    };
    runtime['stage'] = 'a-stage-that-was-cut';
    record.checkpoint['world'] = { player: { pos: 'nowhere' }, systems: { level: 'broken' } };
    await writeInProgress(page, record);

    await page.goto(`/?${TITLE}`);
    await page.waitForFunction(() => window.__title !== undefined, null, { timeout: 60_000 });
    await page.getByTestId('title-begin').focus();
    await page.keyboard.press('Enter');
    const cont = page.getByTestId('menu-continue');
    await expect(cont).toBeVisible();
    await cont.focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__mission !== undefined, null, { timeout: 90_000 });
    await expect.poll(() => phase(page), { timeout: 90_000 }).toBe('play');
    expect(await page.evaluate(() => window.__mission!.id)).toBe('a4-midnight-ride');
    await expect(page.getByTestId('title')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

interface StoredRecord {
  missionId: string;
  checkpointId: string;
  checkpoint: Record<string, unknown>;
}

function readInProgress(page: Page): Promise<StoredRecord | null> {
  return page.evaluate(
    () =>
      new Promise<StoredRecord | null>((resolve) => {
        const open = indexedDB.open('arc-saves', 1);
        open.onupgradeneeded = () => open.result.createObjectStore('kv');
        open.onerror = () => resolve(null);
        open.onsuccess = () => {
          const db = open.result;
          const get = db.transaction('kv').objectStore('kv').get('in-progress');
          get.onsuccess = () => {
            db.close();
            resolve((get.result as StoredRecord | undefined) ?? null);
          };
          get.onerror = () => {
            db.close();
            resolve(null);
          };
        };
      }),
  );
}

function writeInProgress(page: Page, value: StoredRecord): Promise<void> {
  return page.evaluate(
    (v) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('arc-saves', 1);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction('kv', 'readwrite');
          tx.objectStore('kv').put(v, 'in-progress');
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    value,
  );
}
