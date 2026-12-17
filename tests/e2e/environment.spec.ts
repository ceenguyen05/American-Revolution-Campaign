/**
 * E-22: the ART-12 environment in the test scene (`?scene=test&env=1`): mood sky, colour
 * grade, kit trees with LOD, landmarks, `setEnvironment` along the keyframes. Headless
 * Chrome on the Low preset, WebGL2 (the fallback path); the numbers are in
 * docs/qa/perf-baseline-low.md. The kits and sky come from the staged pipeline output (the
 * `dev` pack), so the suite skips itself where `assets-src/out` is absent.
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__game` declaration.
import type {} from '../../src/core/test-hook';

const STAGED = resolve(import.meta.dirname, '../../assets-src/out/shared/sky/skies.json');
test.skip(!existsSync(STAGED), 'staged ART-12 output not present');

interface EnvState {
  sky: string;
  clock: {
    mode: string;
    mood: string | null;
    moodB: string | null;
    clockHour: number | null;
    body: string | null;
    transition: { toHour: number } | null;
    applies: number;
  };
  dome: { stars: number; moon: boolean; sunGlow: boolean; hazeOpacity: number };
  layers: { stars: boolean; haze: boolean; moon: boolean };
  grade: string;
  exposureEV: number;
  kits: {
    loaded: string[];
    missing: string[];
    skipped: string[];
    trees: number;
    buildings: number;
  };
  trees: {
    trees: number;
    species: number;
    bands: [number, number, number];
    culled: number;
    draws: number;
    updates: number;
    impostor: string;
  } | null;
  buildings: number;
}

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`);
  });
  return errors;
}

async function openEnv(page: Page, query: string): Promise<EnvState> {
  await page.goto(`/?scene=test&test=1&preset=low&renderer=webgl2&props=0&env=1&${query}`);
  await page.waitForFunction(() => window.__game !== undefined);
  await page.evaluate(() => window.__game!.ready());
  await page.waitForFunction(
    () =>
      ((window.__game!.state().sections.render as { framesRendered: number })?.framesRendered ??
        0) > 5,
    null,
    { timeout: 60_000 },
  );
  await page.waitForFunction(
    () => {
      const e = window.__game!.state().sections.environment as {
        trees: { trees: number } | null;
      } | null;
      return e !== undefined && e !== null && (e.trees === null || e.trees.trees > 0);
    },
    null,
    { timeout: 60_000 },
  );
  await page.waitForTimeout(1500);
  return envState(page);
}

function envState(page: Page): Promise<EnvState> {
  return page.evaluate(() => window.__game!.state().sections.environment as EnvState);
}

/** Mean red, green, blue and the share of bright pixels in the top third of a screenshot. */
async function probe(page: Page): Promise<{ rgb: number[]; bright: number }> {
  const png = (await page.screenshot()).toString('base64');
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const cx = c.getContext('2d', { willReadFrequently: true })!;
    cx.drawImage(img, 0, 0);
    const d = cx.getImageData(0, 0, c.width, c.height).data;
    const sum = [0, 0, 0];
    let bright = 0;
    let top = 0;
    for (let y = 0; y < c.height; y++) {
      for (let x = 0; x < c.width; x++) {
        const i = (y * c.width + x) * 4;
        sum[0]! += d[i]!;
        sum[1]! += d[i + 1]!;
        sum[2]! += d[i + 2]!;
        if (y < c.height / 3 && (y > 70 || x < 280 || x > 680)) {
          top++;
          if (d[i]! + d[i + 1]! + d[i + 2]! > 330) bright++;
        }
      }
    }
    const n = c.width * c.height;
    return { rgb: sum.map((v) => v / n), bright: bright / top };
  }, png);
}

test('the mood sky, kits and trees come up on Low with no errors', async ({ page }) => {
  const errors = watchErrors(page);
  const e = await openEnv(page, 'hour=9&trees=200');
  expect(e.sky).toBe('mood');
  expect(e.clock.mode).toBe('mood');
  expect(e.clock.mood).toBe('morning');
  expect(e.clock.clockHour).toBeCloseTo(33, 1);
  expect(e.kits.missing).toEqual([]);
  expect(e.kits.skipped).toEqual([]);
  // Bare and full-leaf variants of the tree kits; the field below draws eight species of them.
  expect(e.kits.trees).toBeGreaterThanOrEqual(8);
  expect(e.buildings).toBeGreaterThan(5);
  expect(e.grade).toBe('on');
  expect(e.trees!.trees).toBe(200);
  expect(e.trees!.species).toBe(8);
  const [near, mid, far] = e.trees!.bands;
  expect(near + mid + far + e.trees!.culled).toBe(200);
  expect(far).toBeGreaterThan(0);
  // five draws a species at most (LOD0 x2, LOD1 x2, crossed impostor), however many trees
  expect(e.trees!.draws).toBeLessThanOrEqual(40);
  const render = await page.evaluate(
    () => window.__game!.state().sections.render as { rendererErrors: number; features: string[] },
  );
  expect(render.rendererErrors).toBe(0);
  expect(render.features).toContain('grade');
  expect(errors.filter((m) => !m.includes('powerPreference'))).toEqual([]);
});

test('night shows stars, the haze and the moon; the layers switch off', async ({ page }) => {
  await openEnv(page, 'hour=0.2&trees=0&landmarks=0&cam=0,1.7,0,-138,30');
  const on = await envState(page);
  expect(on.clock.mood).toBe('night_moon_high');
  expect(on.clock.body).toBe('moon');
  expect(on.dome.stars).toBe(2400);
  expect(on.dome.hazeOpacity).toBeGreaterThan(0.9);
  expect(on.exposureEV).toBeGreaterThan(1.5);
  const withStars = await probe(page);
  await page.evaluate(() =>
    window.__game!.command('env', 'layers', { stars: false, haze: false, moon: false }),
  );
  await page.waitForTimeout(800);
  const off = await envState(page);
  expect(off.dome.stars).toBe(0);
  expect(off.dome.moon).toBe(false);
  const without = await probe(page);
  // the sky is dark blue; stars and the moon are the only bright specks in the top third
  expect(withStars.bright).toBeGreaterThan(without.bright);
  expect(without.bright).toBeLessThan(0.002);
  expect(withStars.rgb[2]!).toBeGreaterThan(withStars.rgb[0]!); // blue night
});

test('the grade tints the picture and switches off', async ({ page }) => {
  await openEnv(page, 'hour=17.5&trees=0&landmarks=0'); // golden hour (41.5 on the clock)
  const graded = await probe(page);
  await page.evaluate(() => window.__game!.command('env', 'grade', false));
  await page.waitForTimeout(800);
  const state = await envState(page);
  expect(state.grade).toBe('off');
  const plain = await probe(page);
  const delta = graded.rgb.map((v, i) => Math.abs(v - plain.rgb[i]!));
  expect(Math.max(...delta)).toBeGreaterThan(1.5);
  // golden gain lifts red over blue
  expect(graded.rgb[0]! - graded.rgb[2]!).toBeGreaterThan(plain.rgb[0]! - plain.rgb[2]!);
});

test('setEnvironment walks the clock over the transition and leaves it at the hour', async ({
  page,
}) => {
  await openEnv(page, 'hour=22.5&trees=0&landmarks=0');
  expect((await envState(page)).clock.mood).toBe('night_moonrise');
  await page.evaluate(() => window.__game!.command('env', 'hour', 28.75, 10));
  await page.evaluate(() => window.__game!.step(300)); // 5 s
  await page.waitForTimeout(500);
  const mid = await envState(page);
  expect(mid.clock.transition).not.toBeNull();
  expect(mid.clock.clockHour!).toBeGreaterThan(22.5);
  expect(mid.clock.clockHour!).toBeLessThan(28.75);
  await page.evaluate(() => window.__game!.step(360));
  await page.waitForTimeout(500);
  const end = await envState(page);
  expect(end.clock.transition).toBeNull();
  expect(end.clock.clockHour).toBeCloseTo(28.75, 2);
  expect(end.clock.mood).toBe('predawn_blue');
});

test('an hour outside the keyframes hands the sky back to the analytic one', async ({ page }) => {
  await openEnv(page, 'hour=20.5&trees=0&landmarks=0');
  const e = await envState(page);
  expect(e.sky).toBe('mood'); // the data is there
  expect(e.clock.mode).toBe('analytic'); // but 20:30 is past the last keyframe
  expect(e.grade).toBe('off');
  expect(e.exposureEV).toBe(0);
});

test('ring billboards and crossed quads draw the far band; off hides it', async ({ page }) => {
  await openEnv(page, 'hour=9&trees=300&landmarks=0');
  const cross = (await envState(page)).trees!;
  expect(cross.impostor).toBe('cross');
  const far = cross.bands[2];
  expect(far).toBeGreaterThan(20);
  await page.evaluate(() => window.__game!.command('env', 'impostor', 'ring'));
  await page.waitForTimeout(1000);
  const ring = (await envState(page)).trees!;
  expect(ring.impostor).toBe('ring');
  expect(ring.bands[2]).toBe(far);
  await page.evaluate(() => window.__game!.command('env', 'impostor', 'off'));
  await page.waitForTimeout(800);
  expect((await envState(page)).trees!.draws).toBeLessThan(ring.draws);
});

test('sky=0 keeps the analytic sky and still places the set', async ({ page }) => {
  await openEnv(page, 'hour=9&trees=40&sky=0');
  const e = await envState(page);
  expect(e.sky).toBe('analytic');
  expect(e.clock).toBeUndefined();
  expect(e.trees!.trees).toBe(40);
  expect(e.grade).toBe('off');
});

test('the Boston set loads from its own pack', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(
    '/?scene=test&test=1&preset=low&renderer=webgl2&props=0&env=boston&hour=22.5&trees=0',
  );
  await page.waitForFunction(() => window.__game !== undefined);
  await page.evaluate(() => window.__game!.ready());
  await page.waitForFunction(
    () =>
      ((window.__game!.state().sections.environment as EnvState | undefined)?.buildings ?? 0) > 5,
    null,
    { timeout: 60_000 },
  );
  const e = await envState(page);
  expect(e.kits.missing).toEqual([]);
  expect(e.clock.mood).toBe('night_moonrise');
  expect(errors.filter((m) => !m.includes('powerPreference'))).toEqual([]);
});
