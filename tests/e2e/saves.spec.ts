/**
 * UI-03: saves and Continue (ADR 0016 D-32).
 *
 * The save lives in IndexedDB (`arc-saves`, store `kv`: `campaign` and `in-progress`). A mission
 * saves its last checkpoint as it goes; Continue on the title resumes there, through the loading
 * screen. A mission that ends (any outcome) clears the record; after a finished mission Continue
 * opens the next unlocked one. Retry after a fail comes back at the last checkpoint, Restart
 * Mission on the pause menu starts over. A corrupt or old save never stops the title.
 *
 * Headless like every other spec (PW_GPU=1 parks the window off-screen).
 */
import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__title`, `window.__mission` and `window.__game` declarations.
import type {} from '../../src/app/main-app';
import type {} from '../../src/app/mission-boot';
import { answerCharacter, pressCampaign } from './campaign-menu';

const QUERY = 'preset=low&renderer=webgl2&skipIntro=1&notice=0';
const TESTING = `${QUERY}&test=1&autostep=1`;
const M10 = 'a4-midnight-ride';
const M11 = 'a4-lexington-green';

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

interface StoredCheckpoint {
  missionId: string;
  checkpointId: string;
  choices: Record<string, string | null>;
}

/** Reads a raw record from the save database, or null when there is none (or no database). */
function readRecord(page: Page, key: 'campaign' | 'in-progress'): Promise<unknown> {
  return page.evaluate(
    (k) =>
      new Promise<unknown>((resolve) => {
        const open = indexedDB.open('arc-saves', 1);
        open.onupgradeneeded = () => open.result.createObjectStore('kv');
        open.onerror = () => resolve(null);
        open.onsuccess = () => {
          const db = open.result;
          const get = db.transaction('kv').objectStore('kv').get(k);
          get.onsuccess = () => {
            db.close();
            resolve(get.result ?? null);
          };
          get.onerror = () => {
            db.close();
            resolve(null);
          };
        };
      }),
    key,
  );
}

/** Puts a raw value into the save database (a corrupt record, for the fallback test). */
function writeRecord(page: Page, key: string, value: unknown): Promise<void> {
  return page.evaluate(
    ([k, v]) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('arc-saves', 1);
        open.onupgradeneeded = () => open.result.createObjectStore('kv');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction('kv', 'readwrite');
          tx.objectStore('kv').put(v, k as string);
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    [key, value] as const,
  );
}

const savedCheckpoint = async (page: Page): Promise<StoredCheckpoint | null> =>
  (await readRecord(page, 'in-progress')) as StoredCheckpoint | null;

async function openTitle(page: Page, query = TESTING): Promise<void> {
  await page.goto(`/?${query}`);
  await page.waitForFunction(() => window.__title !== undefined);
}

async function begin(page: Page): Promise<void> {
  await page.getByTestId('title-begin').click();
  await expect(page.getByTestId('title-menu')).toBeVisible();
}

const missionPhase = (page: Page): Promise<string | null> =>
  page.evaluate(() => {
    const m = window.__mission;
    return m ? ((m.summary() as { phase?: string }).phase ?? null) : null;
  });

const inject = (page: Page, event: object): Promise<void> =>
  page.evaluate((e) => window.__game!.mission.inject(e as never), event);

/** Boots a mission by address and waits until it runs. */
async function bootByUrl(page: Page, id: string, extra = ''): Promise<void> {
  await page.goto(`/?${TESTING}&seed=7&captionSpeed=6&mission=${id}${extra}`);
  await page.waitForFunction(() => window.__mission !== undefined);
  await expect.poll(() => missionPhase(page), { timeout: 60_000 }).toBe('play');
}

const lastCheckpointId = (page: Page): Promise<string | null> =>
  page.evaluate(() => window.__game!.mission.lastCheckpoint()?.checkpointId ?? null);

/** How many times the runtime logged a checkpoint restore (a fresh start logs none). */
const restoreNotes = (page: Page): Promise<number> =>
  page.evaluate(
    () =>
      (window.__game!.mission.log() as Array<{ kind: string }>).filter((e) => e.kind === 'restore')
        .length,
  );

/** Plays M10 from the start to the boat checkpoint (`cp-boat`), as a player would. */
async function reachBoatCheckpoint(page: Page): Promise<void> {
  await inject(page, { type: 'interact', target: 'friend' });
  await inject(page, { type: 'interact', target: 'm-revere-door' });
  await inject(page, { type: 'enterZone', zone: 'z-boat', who: 'player' });
  await expect.poll(() => lastCheckpointId(page), { timeout: 30_000 }).toBe('cp-boat');
}

test.describe('Continue resumes at the last checkpoint', () => {
  test('M10 at the boat: reload, Continue, back at that checkpoint with its state', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await bootByUrl(page, M10);
    // The mission saved its first checkpoint as it started; then the player goes on to the boat.
    await expect
      .poll(async () => (await savedCheckpoint(page))?.checkpointId, { timeout: 60_000 })
      .toBe('cp-start');
    await reachBoatCheckpoint(page);
    await expect
      .poll(async () => (await savedCheckpoint(page))?.checkpointId, { timeout: 60_000 })
      .toBe('cp-boat');
    const saved = (await savedCheckpoint(page))!;
    expect(saved.missionId).toBe(M10);
    expect(saved.choices).toEqual({});

    // A fresh page load: the title offers Continue (no mission finished, so only the record).
    await openTitle(page);
    await begin(page);
    const cont = page.getByTestId('menu-continue');
    await expect(cont).toBeVisible();
    await cont.click();
    await page.waitForFunction(() => window.__mission !== undefined, null, { timeout: 60_000 });
    await expect.poll(() => missionPhase(page), { timeout: 60_000 }).toBe('play');
    expect(await page.evaluate(() => window.__mission!.id)).toBe(M10);
    await expect(page.getByTestId('title')).toHaveCount(0);

    // At that checkpoint: its id, the flags set before it, the boat objective done.
    expect(await lastCheckpointId(page)).toBe('cp-boat');
    expect(await restoreNotes(page)).toBe(1);
    const state = await page.evaluate(() => window.__game!.mission.state()!);
    expect(state.flags['friend-told']).toBe(true);
    expect(state.flags['boots-fetched']).toBe(true);
    expect(state.objectives['O-P1']).toBe('complete');
    // The rest of the script that was running at the checkpoint (the crossing) carries on.
    await expect
      .poll(() =>
        page.evaluate(() => window.__game!.mission.state()!.objectives['O-P2'] ?? 'hidden'),
      )
      .toBe('active');
    // Starting again at cp-start did not overwrite it: the record still names the boat.
    expect((await savedCheckpoint(page))?.checkpointId).toBe('cp-boat');
    expect(errors).toEqual([]);
  });
});

test.describe('Continue after a finished mission', () => {
  test('opens the next unlocked mission, and survives a reload', async ({ page }) => {
    const errors = watchErrors(page);
    await openTitle(page);
    await begin(page);
    await expect(page.getByTestId('menu-continue')).toHaveCount(0);
    await page.evaluate(() =>
      window.__title!.progress.record({
        missionId: 'a1-the-walk',
        outcome: 'o-pass-full',
        kind: 'pass',
        grade: 'A',
        order: 1,
        choicesDiscovered: ['n-first:wait'],
      }),
    );
    await page.evaluate(() => window.__title!.saves.flush());
    await expect(page.getByTestId('menu-continue')).toBeVisible();
    const stored = (await readRecord(page, 'campaign')) as {
      version: number;
      unlockedOrder: number;
      lastMissionId: string;
      missions: Record<
        string,
        { completed: boolean; bestGrade: string; choicesDiscovered: string[] }
      >;
    };
    expect(stored.version).toBe(2);
    expect(stored.unlockedOrder).toBe(2);
    expect(stored.lastMissionId).toBe('a1-the-walk');
    expect(stored.missions['a1-the-walk']).toMatchObject({
      completed: true,
      bestGrade: 'A',
      choicesDiscovered: ['n-first:wait'],
    });

    await openTitle(page);
    await begin(page);
    await page.getByTestId('menu-continue').click();
    // The next mission lets the player choose who they are, and this save has no pick yet.
    await answerCharacter(page);
    await page.waitForFunction(() => window.__mission !== undefined, null, { timeout: 60_000 });
    await expect.poll(() => missionPhase(page), { timeout: 60_000 }).toBe('play');
    expect(await page.evaluate(() => window.__mission!.id)).toBe('a1-below-deck');
    expect(errors).toEqual([]);
  });

  test('the interim tab progress is migrated into the save once', async ({ page }) => {
    await openTitle(page);
    await page.evaluate(() =>
      sessionStorage.setItem(
        'arc.progress.v1',
        JSON.stringify({
          missions: { 'a4-midnight-ride': { completed: true, outcomesDiscovered: ['p'] } },
        }),
      ),
    );
    await page.reload();
    await page.waitForFunction(() => window.__title !== undefined);
    await page.evaluate(() => window.__title!.saves.flush());
    await begin(page);
    await expect(page.getByTestId('menu-continue')).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem('arc.progress.v1'))).toBeNull();
    const stored = (await readRecord(page, 'campaign')) as { missions: Record<string, unknown> };
    expect(Object.keys(stored.missions)).toEqual([M10]);
  });
});

test.describe('a corrupt or old save', () => {
  test('never stops the title: fresh profile, Settings kept', async ({ page }) => {
    const errors = watchErrors(page);
    await openTitle(page);
    const settingsKey = 'american-revolution-campaign:settings';
    await page.evaluate(
      (k) => localStorage.setItem(k, JSON.stringify({ choiceTimer: 'off' })),
      settingsKey,
    );
    await writeRecord(page, 'campaign', 'not a save');
    await writeRecord(page, 'in-progress', { version: 1, missionId: 4, checkpoint: [] });
    await page.reload();
    await page.waitForFunction(() => window.__title !== undefined);
    await begin(page);
    await expect(page.getByTestId('menu-continue')).toHaveCount(0);
    await pressCampaign(page);
    const state = await page.evaluate(() => window.__title!.model().byId.get('a1-the-walk')!);
    expect(state.state).toBe('available');
    // Settings are not part of the save: still there.
    expect(await page.evaluate((k) => localStorage.getItem(k), settingsKey)).toContain('"off"');
    expect(errors).toEqual([]);
  });

  test('an old version 1 campaign record is read and carried forward', async ({ page }) => {
    await openTitle(page);
    await writeRecord(page, 'campaign', {
      version: 1,
      unlockedOrder: 11,
      lastMissionId: M10,
      missions: {
        [M10]: { missionId: M10, completed: true, bestGrade: 'B', outcomesDiscovered: ['p'] },
      },
      sexPick: {},
    });
    await page.reload();
    await page.waitForFunction(() => window.__title !== undefined);
    await begin(page);
    await expect(page.getByTestId('menu-continue')).toBeVisible();
    await page.getByTestId('menu-campaign').click();
    const row = page.locator(`[data-testid="mission-row"][data-id="${M11}"]`);
    await expect(row).toHaveAttribute('data-state', 'available');
  });
});

test.describe('ending, Retry and Restart Mission', () => {
  test('a fail clears the record; Retry restores the last checkpoint', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await bootByUrl(page, M11);
    await expect
      .poll(async () => (await savedCheckpoint(page))?.checkpointId, { timeout: 60_000 })
      .toBe('cp-start');
    // The shortest real fail: the player is killed on the Green.
    await inject(page, { type: 'playerDied' });
    await expect(page.getByTestId('outcome')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('outcome')).toHaveAttribute('data-kind', 'fail');
    // The mission ended: the in-progress record is gone, the run is on record (not completed).
    await expect.poll(() => savedCheckpoint(page)).toBeNull();
    await expect
      .poll(async () => {
        const c = (await readRecord(page, 'campaign')) as {
          missions?: Record<string, { completed: boolean; plays: number }>;
        } | null;
        return c?.missions?.[M11] ?? null;
      })
      .toMatchObject({ completed: false, plays: 1 });
    await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible();

    await page.getByRole('button', { name: 'Retry' }).click();
    await page.waitForFunction(() => window.__mission !== undefined, null, { timeout: 60_000 });
    await expect.poll(() => missionPhase(page), { timeout: 60_000 }).toBe('play');
    expect(page.url()).toContain('resume=1');
    expect(await page.evaluate(() => window.__mission!.id)).toBe(M11);
    await expect.poll(() => lastCheckpointId(page), { timeout: 60_000 }).toBe('cp-start');
    expect(await restoreNotes(page)).toBe(1);
    expect(await page.evaluate(() => window.__game!.mission.result())).toBeNull();
    expect(errors).toEqual([]);
  });

  test('a pass shows no Retry', async ({ page }) => {
    test.setTimeout(120_000);
    await bootByUrl(page, M10);
    await inject(page, { type: 'interact', target: 'friend' });
    await inject(page, { type: 'interact', target: 'm-revere-door' });
    await inject(page, { type: 'enterZone', zone: 'z-boat', who: 'player' });
    await expect
      .poll(
        async () =>
          (await page.locator('[data-testid="objective"]').allTextContents()).some((t) =>
            t.includes('Cross the Charles'),
          ),
        { timeout: 30_000 },
      )
      .toBe(true);
    await inject(page, { type: 'enterZone', zone: 'z-n1-trigger', who: 'player' });
    await expect(page.getByTestId('choice')).toBeVisible({ timeout: 30_000 });
    await page.keyboard.press('4');
    await expect(page.getByTestId('outcome')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('button', { name: 'Retry' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Return to title' })).toBeVisible();
    await expect.poll(() => savedCheckpoint(page)).toBeNull();
  });

  test('Restart Mission asks first, clears the record and starts over without resuming', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await bootByUrl(page, M10);
    await reachBoatCheckpoint(page);
    await expect
      .poll(async () => (await savedCheckpoint(page))?.checkpointId, { timeout: 60_000 })
      .toBe('cp-boat');

    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pause')).toBeVisible();
    await page.getByTestId('pause-restart').click();
    await expect(page.getByTestId('pause-restart-box')).toBeVisible();
    // Stay keeps playing and keeps the record.
    await page.getByTestId('pause-restart-cancel').click();
    await expect(page.getByTestId('pause-restart-box')).toHaveCount(0);
    expect((await savedCheckpoint(page))?.checkpointId).toBe('cp-boat');

    await page.getByTestId('pause-restart').click();
    await page.getByTestId('pause-restart-confirm').click();
    await page.waitForFunction(() => window.__mission !== undefined, null, { timeout: 60_000 });
    await expect.poll(() => missionPhase(page), { timeout: 60_000 }).toBe('play');
    expect(page.url()).not.toContain('resume=1');
    // A full restart: the mission starts at its own first checkpoint, nothing carried over.
    await expect.poll(() => lastCheckpointId(page), { timeout: 60_000 }).toBe('cp-start');
    const state = await page.evaluate(() => window.__game!.mission.state()!);
    expect(state.flags['friend-told']).toBeUndefined();
    expect(await restoreNotes(page)).toBe(0);
    await expect
      .poll(async () => (await savedCheckpoint(page))?.checkpointId, { timeout: 60_000 })
      .toBe('cp-start');
    expect(errors).toEqual([]);
  });

  test('Quit to title keeps the checkpoint and the quit note says so', async ({ page }) => {
    test.setTimeout(120_000);
    await bootByUrl(page, M10);
    await expect
      .poll(async () => (await savedCheckpoint(page))?.checkpointId, { timeout: 60_000 })
      .toBe('cp-start');
    await page.keyboard.press('Escape');
    await page.getByTestId('pause-quit').click();
    await expect(page.getByTestId('pause-quit-box')).toContainText('last checkpoint');
    await page.getByTestId('pause-quit-confirm').click();
    await page.waitForFunction(() => window.__title !== undefined, null, { timeout: 60_000 });
    await begin(page);
    await expect(page.getByTestId('menu-continue')).toBeVisible();
  });
});
