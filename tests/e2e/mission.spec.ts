import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__game` declaration.
import type {} from '../../src/core/test-hook';
import { sampleMission } from '../unit/fixtures/sample-mission';
import { stagedMission } from '../unit/fixtures/staged-mission';

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

async function boot(page: Page, query = ''): Promise<void> {
  await page.goto(`/?test=1&seed=7${query}`);
  await page.waitForFunction(() => window.__game !== undefined);
  await page.evaluate(() => window.__game!.ready());
}

test('the mission host plays a branch step-exactly through __game.mission', async ({ page }) => {
  const errors = watchErrors(page);
  await boot(page);
  const def = sampleMission();
  await page.evaluate((d) => window.__game!.mission.load(d), def);
  // 20 s intro cutscene in the stub, then gameplay.
  await page.evaluate(() => window.__game!.step(1200 + 60));
  const s1 = await page.evaluate(() => window.__game!.mission.state());
  expect(s1?.elapsedSeconds).toBeCloseTo(1, 6);

  await page.evaluate(() => {
    window.__game!.mission.inject({ type: 'enterZone', zone: 'z-road', who: 'player' });
    window.__game!.step(1);
  });
  expect(await page.evaluate(() => window.__game!.state().choiceFrozen)).toBe(true);
  await page.evaluate(() => {
    window.__game!.mission.choose('wait');
    window.__game!.step(1);
    window.__game!.mission.choose('b');
    window.__game!.step(1);
  });
  const result = await page.evaluate(() => window.__game!.mission.result());
  expect(result).toMatchObject({ outcome: 'pass', grade: 'A', score: 87.1 });
  const state = await page.evaluate(() => window.__game!.state());
  expect(state.choiceFrozen).toBe(false);
  expect(state.sections['mission']).toMatchObject({ phase: 'ended', outcome: 'pass' });
  expect(errors).toEqual([]);
});

test('stage handoff, role segment and checkpoint restore in the page', async ({ page }) => {
  const errors = watchErrors(page);
  await boot(page);
  await page.evaluate((d) => window.__game!.mission.load(d, { skipIntro: true }), stagedMission());
  await page.evaluate(() => {
    const g = window.__game!;
    g.step(1);
    g.mission.inject({ type: 'interact', target: 'friend' });
    g.step(240); // 3 s card covers the 0.5 s load
    g.mission.inject({ type: 'enterZone', zone: 'z-green', who: 'player' });
    g.step(240);
  });
  const s = await page.evaluate(() => window.__game!.mission.state());
  expect(s).toMatchObject({ stage: 'lexington', segment: 'seg-scout' });
  expect(s?.flags).toMatchObject({ 'in-lex': true, scouting: true });
  const cp = await page.evaluate(() => window.__game!.mission.lastCheckpoint());
  expect(cp?.checkpointId).toBe('cp-lex');
  await page.evaluate((c) => {
    window.__game!.mission.restore(c!);
    window.__game!.step(30);
  }, cp);
  const back = await page.evaluate(() => window.__game!.mission.state());
  expect(back).toMatchObject({ stage: 'lexington', segment: 'main' });
  const calls = await page.evaluate(() => window.__game!.mission.calls());
  expect(calls.some((c) => c.includes('restoreWorld'))).toBe(true);
  expect(errors).toEqual([]);
});

test('?debug shows the Mission panel while a mission runs', async ({ page }) => {
  const errors = watchErrors(page);
  await boot(page, '&debug');
  await page.evaluate((d) => window.__game!.mission.load(d), sampleMission());
  const panel = page.getByTestId('debug-panel');
  await expect(panel.getByText('Mission', { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});
