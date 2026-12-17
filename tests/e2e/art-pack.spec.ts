import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__game` declaration.
import type {} from '../../src/core/test-hook';
import type { PackLoaderView } from '../../src/core/assets/pack-loader';
import type { GroupDef, MissionDef } from '../../src/missions/schema';
import { sampleMission } from '../unit/fixtures/sample-mission';

/**
 * ART-14: the game loads the real pack. Run with assets-src/pipelines/tools/playwright.pack.config.ts, which
 * builds the app with the dev pack switched off (ARC_DEV_PACK=0) and serves it on port 4395, so the only
 * packs in the index are the ones 80_pack.mjs wrote to public/packs. The Blob origin is faked with a route
 * that answers from assets-src/blob-packs (the staging folder the user uploads), so the High tier path
 * is proven end to end without a store.
 */

const BLOB = 'https://blob.test';
const BLOB_STAGING = path.resolve(import.meta.dirname, '../../assets-src/blob-packs');
/** The packs 80_pack.mjs wrote: every folder of public/packs but the dev pack. */
const BUILT_PACKS = readdirSync(path.resolve(import.meta.dirname, '../../public/packs'), {
  withFileTypes: true,
})
  .filter((e) => e.isDirectory() && e.name !== 'dev')
  .map((e) => e.name)
  .sort();
const SHOTS = path.resolve(import.meta.dirname, '../../assets-src/out/pools/three');

interface CrowdView {
  dressed: number;
  tiers: { full: number; mid: number; far: number };
  files: { requested: number; loaded: number; failed: number; pending: number };
}

const view = (page: Page): Promise<PackLoaderView> =>
  page.evaluate(() => window.__game!.state().sections.packs as PackLoaderView);

function watch(page: Page): { errors: string[]; bad: string[]; urls: string[] } {
  const out = { errors: [] as string[], bad: [] as string[], urls: [] as string[] };
  page.on('console', (m) => {
    if (m.type() === 'error') out.errors.push(m.text());
  });
  page.on('pageerror', (e) => out.errors.push(e.message));
  page.on('response', (r) => {
    if (r.status() >= 400) out.bad.push(`${r.status()} ${r.url()}`);
  });
  page.on('request', (r) => out.urls.push(r.url()));
  return out;
}

async function open(page: Page, query: string): Promise<void> {
  await page.goto(`/?scene=test&test=1&seed=7&renderer=webgl2&${query}`);
  await page.waitForFunction(() => window.__game !== undefined);
  await page.evaluate(() => window.__game!.ready());
}

async function heroLoad(page: Page): Promise<PackLoaderView['loads'][number]> {
  await page.waitForFunction(
    () =>
      (window.__game!.state().sections.packs as PackLoaderView).loads.some(
        (l) => l.asset === 'characters/hero_m/hero_m.glb',
      ),
    undefined,
    { timeout: 60_000 },
  );
  const v = await view(page);
  return v.loads.find((l) => l.asset === 'characters/hero_m/hero_m.glb')!;
}

function group(
  id: string,
  character: string,
  count: number,
  side: GroupDef['side'],
  x: number,
): GroupDef {
  return {
    id,
    unit: 'Pack check',
    side,
    character,
    count,
    formation: 'line',
    spawn: { position: { x, y: 0, z: -8 }, headingDeg: 180 },
    behavior: 'idle',
    loadout: [],
  };
}

/** One group of every slice pool, 30 men, all within about 25 m of the player. */
function slice(): MissionDef {
  const m = sampleMission();
  delete m.role.mount;
  m.environment.startHour = 12;
  m.groups.push(
    group('g-militia', 'militia-man', 8, 'patriot', -9),
    group('g-farmers', 'civilian-farmer', 4, 'patriot', -4),
    group('g-line', 'redcoat-line-infantry', 8, 'british', 1),
    group('g-light', 'redcoat-light-infantry', 6, 'british', 6),
    group('g-guns', 'redcoat-gunner', 4, 'british', 11),
  );
  return m;
}

test('the build ships only the built packs (no dev pack) and the hero loads from common at 512', async ({
  page,
}) => {
  const w = watch(page);
  await open(page, 'preset=low&animnpcs=0');
  const hero = await heroLoad(page);
  const v = await view(page);
  // A plain build on a machine with art source also carries the dev pack; this check needs it off.
  test.skip(
    v.packs.some((p) => p.id === 'dev'),
    'the build has the dev pack: run with ARC_DEV_PACK=0',
  );
  // The index lists exactly the packs on disk: the shared one, the cast packs and the location sets.
  expect(BUILT_PACKS).toContain('common');
  expect(v.packs.map((p) => p.id).sort()).toEqual(BUILT_PACKS);
  const common = v.packs.find((p) => p.id === 'common')!;
  expect(common.blobTiers).toBe('1k 2k');
  expect(hero).toMatchObject({ pack: 'common', tier: '512', origin: 'static', fellBack: false });
  expect(v.failures).toBe(0);
  const packUrls = w.urls.filter((u) => u.includes('/packs/'));
  expect(packUrls.length).toBeGreaterThan(0);
  // Every request goes to a built pack's own hash folder (the first-person gun is in cast-m10,
  // ADR 0028); the hero is all from common.
  const folders = v.packs.map((p) => `/packs/${p.id}/${p.hash}/`);
  for (const u of packUrls)
    expect(
      folders.some((f) => u.includes(f)),
      u,
    ).toBe(true);
  const heroUrls = packUrls.filter((u) => u.includes('/characters/hero_m/'));
  expect(heroUrls.length).toBeGreaterThan(0);
  for (const u of heroUrls) expect(u).toContain(`/packs/common/${common.hash}/`);
  expect(w.urls.filter((u) => u.endsWith('.ktx2')).every((u) => u.includes('/tex/512/'))).toBe(
    true,
  );
  expect(w.bad).toEqual([]);
  expect(w.errors).toEqual([]);
});

test('High without a configured storage origin plays on the static 512 tier, no failed request', async ({
  page,
}) => {
  const w = watch(page);
  await open(page, 'preset=high&animnpcs=0');
  const hero = await heroLoad(page);
  expect(hero).toMatchObject({ pack: 'common', tier: '512', origin: 'static' });
  expect((await view(page)).failures).toBe(0);
  expect(w.bad).toEqual([]);
});

test('High reads its tier from the storage origin (answered from assets-src/blob-packs)', async ({
  page,
}) => {
  test.skip(!existsSync(BLOB_STAGING), 'no staged Blob folder (assets-src/blob-packs)');
  const w = watch(page);
  const served: string[] = [];
  await page.route(`${BLOB}/**`, (route) => {
    const url = new URL(route.request().url());
    const file = path.join(BLOB_STAGING, ...url.pathname.replace(/^\/packs\//, '').split('/'));
    if (!existsSync(file)) return route.fulfill({ status: 404 });
    served.push(url.pathname);
    return route.fulfill({
      status: 200,
      body: readFileSync(file),
      headers: { 'content-type': 'image/ktx2', 'access-control-allow-origin': '*' },
    });
  });
  await open(page, `preset=high&animnpcs=0&packblob=${BLOB}`);
  const hero = await heroLoad(page);
  expect(hero).toMatchObject({ pack: 'common', tier: '2k', origin: 'blob', fellBack: false });
  expect(served.length).toBeGreaterThan(0);
  // The first-person guns are packed with the cast-m10 slice, so their maps come from there.
  for (const p of served)
    expect(p).toMatch(/^\/packs\/(common|cast-m10)\/[0-9a-f]{12}\/.*\/tex\/2k\//);
  const v = await view(page);
  expect(v.failures).toBe(0);
  expect(v.blobDown).toBeNull();
  expect(w.bad).toEqual([]);
});

test('a dead storage origin falls back to the static 512 tier with the real pack', async ({
  page,
}) => {
  await page.route(`${BLOB}/**`, (route) => route.abort('connectionrefused'));
  await open(page, `preset=high&animnpcs=0&packblob=${BLOB}`);
  const hero = await heroLoad(page);
  expect(hero).toMatchObject({ pack: 'common', tier: '512', origin: 'static', fellBack: true });
  expect((await view(page)).blobDown).not.toBeNull();
});

test('all five slice pools dress a crowd from pack files alone', async ({ page }) => {
  // The dressing wait below allows 120 s; the config's 60 s would cut it off on a busy machine.
  test.setTimeout(150_000);
  const w = watch(page);
  await open(page, 'preset=low&autostep=1');
  await page.waitForFunction(
    () =>
      ((window.__game!.state().sections.render as { framesRendered?: number })?.framesRendered ??
        0) > 5,
  );
  await page.evaluate((d) => {
    window.__game!.mission.load(d, { skipIntro: true, autoHesitate: false });
  }, slice());
  await page.waitForFunction(
    () => {
      const g = window.__game!;
      g.step(1);
      try {
        return (g.command('crowd') as { dressed: number }).dressed >= 30;
      } catch {
        return false;
      }
    },
    null,
    { timeout: 120_000, polling: 150 },
  );
  const crowd = (await page.evaluate(() => window.__game!.command('crowd'))) as CrowdView;
  expect(crowd.dressed).toBe(30);
  expect(crowd.files.failed).toBe(0);
  const looks = (await page.evaluate(() => window.__game!.command('crowd', 'looks'))) as Record<
    string,
    string[]
  >;
  for (const id of ['g-militia', 'g-farmers', 'g-line', 'g-light', 'g-guns']) {
    expect(looks[id]?.length, id).toBeGreaterThan(0);
  }
  const packUrls = w.urls.filter((u) => u.includes('/packs/'));
  expect(packUrls.some((u) => u.endsWith('redcoat-gunner.pool.json'))).toBe(true);
  expect(packUrls.some((u) => u.endsWith('british-light-infantry.glb'))).toBe(true);
  expect(w.urls.some((u) => u.includes('/packs/dev/'))).toBe(false);
  expect(w.bad).toEqual([]);
  expect(w.errors).toEqual([]);
  if (existsSync(SHOTS)) {
    mkdirSync(SHOTS, { recursive: true });
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(SHOTS, 'pack-crowd.png') });
  }
});
