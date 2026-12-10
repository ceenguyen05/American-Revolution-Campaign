import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__game` declaration.
import type {} from '../../src/core/test-hook';
import type { PackLoaderView } from '../../src/core/assets/pack-loader';

const packs = (page: Page): Promise<PackLoaderView | undefined> =>
  page.evaluate(() => window.__game?.state().sections.packs as PackLoaderView | undefined);

/** Waits for the hero rig load to be recorded and returns the loader view. */
async function heroLoaded(page: Page): Promise<PackLoaderView> {
  await page.waitForFunction(
    () => {
      const v = window.__game?.state().sections.packs as PackLoaderView | undefined;
      return v?.loads.some((l) => l.asset === 'characters/hero_m/hero_m.glb') ?? false;
    },
    undefined,
    { timeout: 45_000 },
  );
  return (await packs(page))!;
}

function textureRequests(page: Page): string[] {
  const urls: string[] = [];
  page.on('request', (r) => {
    if (r.url().endsWith('.ktx2')) urls.push(r.url());
  });
  return urls;
}

test('Low loads the character from packs at the 512 tier, with no dev route', async ({ page }) => {
  const bad: string[] = [];
  page.on('response', (r) => {
    if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`);
  });
  const textures = textureRequests(page);
  const all: string[] = [];
  page.on('request', (r) => all.push(r.url()));
  await page.goto('/?scene=test&test=1&preset=low&renderer=webgl2');
  await page.waitForFunction(() => window.__game?.state().sections.packs !== undefined);
  const first = await packs(page);
  test.skip(!first?.available, 'this build ships no packs');
  const view = await heroLoaded(page);
  const hero = view.loads.find((l) => l.asset === 'characters/hero_m/hero_m.glb')!;
  expect(hero).toMatchObject({ tier: '512', origin: 'static', fellBack: false });
  expect(view.failures).toBe(0);
  expect(textures.length).toBeGreaterThan(0);
  for (const url of textures) expect(url).toMatch(/\/packs\/[^/]+\/[^/]+\/.*\/tex\/512\//);
  expect(all.filter((u) => u.includes('/dev-assets/'))).toEqual([]);
  expect(bad).toEqual([]);
});

test('a dead storage origin falls back to the static Low tier and the body still loads', async ({
  page,
}) => {
  const textures = textureRequests(page);
  await page.route('https://blob.invalid/**', (route) => route.abort('connectionrefused'));
  await page.goto(
    '/?scene=test&test=1&preset=high&renderer=webgl2' +
      '&packblob=https://blob.invalid&packblobtiers=1k,2k&animnpcs=0',
  );
  await page.waitForFunction(() => window.__game?.state().sections.packs !== undefined);
  test.skip(!(await packs(page))?.available, 'this build ships no packs');
  const view = await heroLoaded(page);
  const hero = view.loads.find((l) => l.asset === 'characters/hero_m/hero_m.glb')!;
  expect(hero).toMatchObject({ tier: '512', origin: 'static', fellBack: true });
  expect(view.blobOrigin).toBe('https://blob.invalid');
  expect(view.blobDown).toContain('texture failed');
  expect(
    textures.some((u) => u.startsWith('https://blob.invalid/packs/') && u.includes('/tex/2k/')),
  ).toBe(true);
  expect(
    textures.some((u) => !u.startsWith('https://blob.invalid') && u.includes('/tex/512/')),
  ).toBe(true);
  // The animated body is in the scene.
  await page.waitForFunction(
    () => ((window.__game?.state().sections.anim as { characters?: number })?.characters ?? 0) > 0,
  );
});

test('stale pack hashes are pruned from the pack cache, current ones kept', async ({ page }) => {
  await page.goto('/?scene=test&test=1&preset=low&renderer=webgl2&body=0');
  await page.waitForFunction(() => window.__game?.state().sections.packs !== undefined);
  const view = (await packs(page))!;
  test.skip(!view.available, 'this build ships no packs');
  const current = view.packs[0]!;
  // The test seeds the cache itself (the game never writes it).
  await page.evaluate(
    async ({ id, hash }) => {
      const cache = await caches.open('arc-sw-packs-v1');
      await cache.put(`/packs/${id}/stale0000000/a.json`, new Response('{}'));
      await cache.put(`/packs/${id}/${hash}/b.json`, new Response('{}'));
    },
    { id: current.id, hash: current.hash },
  );
  await page.reload();
  await page.waitForFunction(
    () => ((window.__game?.state().sections.packs as PackLoaderView | undefined)?.pruned ?? 0) >= 1,
    undefined,
    { timeout: 15_000 },
  );
  const left = await page.evaluate(async () => {
    const cache = await caches.open('arc-sw-packs-v1');
    return (await cache.keys()).map((r) => new URL(r.url).pathname);
  });
  expect(left).toEqual([`/packs/${current.id}/${current.hash}/b.json`]);
  await page.evaluate(() => caches.delete('arc-sw-packs-v1'));
});
