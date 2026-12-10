import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__game` declaration.
import type {} from '../../src/core/test-hook';
import { sampleMission } from '../unit/fixtures/sample-mission';

interface MusketView {
  rounds: number;
  loaded: boolean;
  shots: number;
  cock: string;
  weaponLock: { fire: boolean; reload: boolean; lastBlocked: string | null; blocks: number };
}
interface RenderState {
  framesRendered: number;
}

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

async function open(page: Page): Promise<void> {
  await page.goto('/?scene=test&test=1&seed=7&preset=low&renderer=webgl2');
  await page.waitForFunction(() => window.__game !== undefined);
  await page.evaluate(() => window.__game!.ready());
  await page.waitForFunction(
    () => ((window.__game!.state().sections.render as RenderState)?.framesRendered ?? 0) > 5,
    null,
    { timeout: 45_000 },
  );
}

const musket = (page: Page): Promise<MusketView> =>
  page.evaluate(() => window.__game!.musket.state() as MusketView);

// E-21a: an empty-musket role start (M23) and a night fire lock lifted by alertness (M20).
test('an empty start and a night fire lock reach the player piece and come off with alertness', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await open(page);
  const def = sampleMission();
  delete def.role.mount;
  def.role.loaded = false;
  def.role.rounds = 12;
  def.triggers.push(
    {
      id: 'tr-night',
      when: { kind: 'interact', target: 'friend' },
      do: [{ do: 'weaponLock', fireBelowAlertness: 2, reload: true }],
    },
    {
      id: 'tr-open',
      when: { kind: 'interact', target: 'm-road' },
      do: [{ do: 'setAlertness', level: 2 }],
    },
    {
      id: 'tr-load',
      when: { kind: 'interact', target: 'z-town' },
      do: [{ do: 'weaponLock', reload: false }],
    },
  );
  await page.evaluate((d) => window.__game!.mission.load(d, { skipIntro: true }), def);
  await page.evaluate(() => window.__game!.step(5));
  // The role started with the cartridges in the box and nothing in the barrel.
  expect(await musket(page)).toMatchObject({ loaded: false, rounds: 12 });

  await page.evaluate(() => {
    const g = window.__game!;
    g.mission.inject({ type: 'interact', target: 'friend' });
    g.step(3);
    g.musket.reload();
    g.step(30);
  });
  let v = await musket(page);
  expect(v.weaponLock).toMatchObject({ fire: true, reload: true, lastBlocked: 'reload-lock' });
  expect(v).toMatchObject({ loaded: false, rounds: 12 });

  // A loaded piece under the fire lock: the pull is dropped, no shot is counted.
  await page.evaluate(() => {
    const g = window.__game!;
    g.musket.set({ loaded: true, misfireBase: 0 });
    g.musket.aim(true);
    g.step(80);
    g.musket.fire();
    g.step(5);
  });
  v = await musket(page);
  expect(v.shots).toBe(0);
  expect(v.weaponLock.lastBlocked).toBe('fire-lock');
  const fired = await page.evaluate(() => window.__game!.mission.state()?.stats.shotsFired);
  expect(fired).toBe(0);

  // The order to open fire: alertness 2 lifts the lock and the next pull goes off.
  await page.evaluate(() => {
    const g = window.__game!;
    g.mission.inject({ type: 'interact', target: 'm-road' });
    g.step(3);
    g.musket.fire();
    g.step(120);
    // The event bus flushes at the end of a step call; the mission reads it on the next tick.
    g.step(2);
  });
  v = await musket(page);
  expect(v.weaponLock.fire).toBe(false);
  expect(v.shots).toBe(1);
  expect(await page.evaluate(() => window.__game!.mission.state()?.stats.shotsFired)).toBe(1);
  expect(errors).toEqual([]);
});

// UI-11: a pull or a load the weapon lock drops shows one quiet line on the HUD, not one per pull.
test('a blocked pull and a blocked load each show one quiet cue, and it honours the caption settings', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await page.waitForFunction(() => window.__game!.state().sections.hud !== undefined, null, {
    timeout: 30_000,
  });
  const def = sampleMission();
  delete def.role.mount;
  def.triggers.push({
    id: 'tr-hold',
    when: { kind: 'interact', target: 'friend' },
    do: [{ do: 'weaponLock', fire: true, reload: true }],
  });
  await page.evaluate((d) => window.__game!.mission.load(d, { skipIntro: true }), def);
  await page.evaluate(() => {
    const g = window.__game!;
    g.step(5);
    g.mission.inject({ type: 'interact', target: 'friend' });
    g.step(3);
    g.musket.set({ loaded: true, misfireBase: 0 });
    g.musket.aim(true);
    g.step(80);
  });
  const cue = page.getByTestId('hud-notice');
  await expect(cue).toHaveCount(0);

  // Three pulls in a row: three refusals, one line.
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => {
      window.__game!.musket.fire();
      window.__game!.step(3);
    });
  }
  expect((await musket(page)).weaponLock.blocks).toBeGreaterThanOrEqual(3);
  await expect(cue).toHaveCount(1);
  await expect(cue).toHaveText('Hold your fire.');
  // Reduced motion: no slide-in on the line.
  expect(await cue.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
  // It is quiet: it lapses by itself, and the piece never fired.
  await expect(cue).toHaveCount(0, { timeout: 8_000 });
  expect((await musket(page)).shots).toBe(0);

  // The limiter is one cue per 2 s of real time, for either reason: wait out the window.
  await page.waitForTimeout(2_100);
  // A load press on an empty piece under the reload lock: its own line, "Not now."
  await page.evaluate(() => {
    const g = window.__game!;
    g.musket.set({ loaded: false });
    g.musket.reload();
    g.step(10);
  });
  await expect(cue).toHaveText('Not now.');
  expect((await musket(page)).weaponLock.lastBlocked).toBe('reload-lock');

  // Caption size follows Settings: a larger size makes the line larger.
  const small = await cue.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  await page.evaluate(() =>
    (
      window as unknown as { __hud: { handle: { setCaptions(p: object): void } } }
    ).__hud.handle.setCaptions({ scale: 1.3, speed: 1 }),
  );
  const large = await cue.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(large).toBeGreaterThan(small * 1.25);
  expect(errors).toEqual([]);
});
