/**
 * E-25: the camera override and weather in the real renderer (headless Chrome, Low preset,
 * WebGL2, the fallback path). Camera: a claim moves the drawn picture, hides the first-person arms,
 * ends by itself or on release, and never leaves the rig's pose changed. Weather: the mission's
 * weathers reach the sky, fog, light and grade; rain and snow draw one quad each and nothing at
 * rest; transitions follow the sim clock; the analytic sky answers too. The mood-sky cases skip
 * where the staged ART-12 output is absent (the camera cases do not need it).
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__game` declaration.
import type {} from '../../src/core/test-hook';

const STAGED = resolve(import.meta.dirname, '../../assets-src/out/shared/sky/skies.json');
const hasSky = existsSync(STAGED);

interface CameraState {
  active: boolean;
  framesApplied: number;
  hidden: number;
  claims: Array<{ name: string; weight: number; released: boolean }>;
  lastShot: { x: number; y: number; z: number; fov: number } | null;
}

interface WeatherState {
  weather: string;
  to: string | null;
  blend: number;
  look: { cover: number; fogMul: number; rain: number; snow: number };
  flash: number;
  strikes: number;
  updateMs: number;
  precip: { rain: number; snow: number; drawn: number };
}

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

async function open(page: Page, query: string): Promise<void> {
  await page.goto(`/?scene=test&test=1&preset=low&renderer=webgl2&props=0&${query}`);
  await page.waitForFunction(() => window.__game !== undefined);
  await page.evaluate(() => window.__game!.ready());
  await page.waitForFunction(
    () =>
      ((window.__game!.state().sections.render as { framesRendered: number })?.framesRendered ??
        0) > 5,
    null,
    { timeout: 60_000 },
  );
  await page.waitForTimeout(1500);
}

const camera = (page: Page): Promise<CameraState> =>
  page.evaluate(
    () =>
      (window.__game!.state().sections.render as { cameraOverride: CameraState }).cameraOverride,
  );

const weather = (page: Page): Promise<WeatherState> =>
  page.evaluate(
    () => (window.__game!.state().sections.environment as { weather: WeatherState }).weather,
  );

/** Mean red, green, blue (0..255) of a screenshot. */
async function meanRgb(page: Page): Promise<number[]> {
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
    for (let i = 0; i < d.length; i += 4) {
      sum[0]! += d[i]!;
      sum[1]! += d[i + 1]!;
      sum[2]! += d[i + 2]!;
    }
    const n = d.length / 4;
    return sum.map((v) => v / n);
  }, png);
}

/** Share of pixels that differ clearly between two screenshots of the same page. */
async function changedShare(a: Buffer, b: Buffer, page: Page): Promise<number> {
  return page.evaluate(
    async ([x, y]) => {
      const load = async (b64: string): Promise<Uint8ClampedArray> => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const cx = c.getContext('2d', { willReadFrequently: true })!;
        cx.drawImage(img, 0, 0);
        return cx.getImageData(0, 0, c.width, c.height).data;
      };
      const [da, db] = [await load(x!), await load(y!)];
      let n = 0;
      for (let i = 0; i < da.length; i += 4) {
        const d =
          Math.abs(da[i]! - db[i]!) +
          Math.abs(da[i + 1]! - db[i + 1]!) +
          Math.abs(da[i + 2]! - db[i + 2]!);
        if (d > 40) n++;
      }
      return n / (da.length / 4);
    },
    [a.toString('base64'), b.toString('base64')],
  );
}

test.describe('camera override', () => {
  test('a claimed camera draws the shot, hides the arms and gives the rig back', async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await open(page, 'cam=0,1.7,0,0,0');
    expect((await camera(page)).active).toBe(false);
    const before = await page.screenshot();

    // Eye 30 m east and 12 m up, looking back at the origin, 40 degree view.
    const rigBefore = await page.evaluate(() => window.__game!.state().sections.render);
    expect(rigBefore).toBeTruthy();
    await page.evaluate(() => window.__game!.command('camera', 'shot', 30, 40, 0, 0, 2, 0, 40));
    await page.waitForFunction(
      () =>
        (window.__game!.state().sections.render as { cameraOverride: CameraState }).cameraOverride
          .framesApplied >= 2,
    );
    const s = await camera(page);
    expect(s.active).toBe(true);
    expect(s.claims[0]!.name).toBe('debug-shot');
    expect(s.claims[0]!.weight).toBe(1);
    expect(s.lastShot!.x).toBeCloseTo(30, 3);
    expect(s.lastShot!.fov).toBeCloseTo(40, 3);
    const during = await page.screenshot();
    expect(await changedShare(before, during, page)).toBeGreaterThan(0.3);

    await page.evaluate(() => window.__game!.command('camera', 'release'));
    await page.waitForTimeout(800);
    const after = await camera(page);
    expect(after.active).toBe(false);
    expect(after.claims).toHaveLength(0);
    const frames = after.framesApplied;
    await page.waitForTimeout(500);
    expect((await camera(page)).framesApplied).toBe(frames); // nothing applied once released
    // The rig's pose is restored exactly (unit tests); here the picture is the rig's again: it is
    // no longer the shot, and it holds still from one frame to the next.
    const back = await page.screenshot();
    expect(await changedShare(during, back, page)).toBeGreaterThan(0.3);
    await page.waitForTimeout(800);
    expect(await changedShare(back, await page.screenshot(), page)).toBeLessThan(0.3);
    expect(errors).toEqual([]);
  });

  test('the first-person arms leave the picture during a shot and return after it', async ({
    page,
  }) => {
    await open(page, 'seed=7');
    // The test scene's player carries the musket on the camera; a hidden count shows it was moved.
    await page.evaluate(() => window.__game!.command('camera', 'shot', 0, 1.7, 0, 0, 1.7, -10));
    await page.waitForFunction(
      () =>
        (window.__game!.state().sections.render as { cameraOverride: CameraState }).cameraOverride
          .hidden > 0,
      null,
      { timeout: 30_000 },
    );
    const during = await camera(page);
    await page.evaluate(() => window.__game!.command('camera', 'release'));
    await page.waitForTimeout(600);
    const after = await camera(page);
    expect(after.hidden).toBe(0);
    // The musket hangs on the camera, so its meshes were moved out of the shot.
    expect(during.hidden).toBeGreaterThan(0);
  });

  test('an orbit blends in, circles the rig, and a release hands the camera back', async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await open(page, 'cam=0,1.7,0,0,0');
    await page.evaluate(() => window.__game!.command('camera', 'orbit', 30, 10));
    // Frame-rate independent: wait for the blend to finish, not for a time.
    await page.waitForFunction(
      () =>
        (window.__game!.state().sections.render as { cameraOverride: CameraState }).cameraOverride
          .claims[0]?.weight === 1,
      null,
      { timeout: 30_000 },
    );
    const mid = await camera(page);
    expect(mid.active).toBe(true);
    expect(mid.claims[0]!.name).toBe('orbit');
    expect(Math.hypot(mid.lastShot!.x, mid.lastShot!.z)).toBeGreaterThan(5);
    await page.evaluate(() => window.__game!.command('camera', 'release'));
    await page.waitForFunction(
      () =>
        (window.__game!.state().sections.render as { cameraOverride: CameraState }).cameraOverride
          .claims.length === 0,
      null,
      { timeout: 30_000 },
    );
    expect((await camera(page)).active).toBe(false);
    expect(errors).toEqual([]);
  });

  test('the pre-render hooks see the shot (terrain and sky follow it)', async ({ page }) => {
    await open(page, 'cam=0,1.7,0,0,0');
    // A shot far from the origin: the terrain LOD pass must follow it or the picture is empty.
    await page.evaluate(() => window.__game!.command('camera', 'shot', 150, 30, 150, 100, 0, 100));
    await page.waitForTimeout(1200);
    const rgb = await meanRgb(page);
    expect(rgb.every((v) => v > 5)).toBe(true);
    const errors = await page.evaluate(
      () => (window.__game!.state().sections.render as { rendererErrors: number }).rendererErrors,
    );
    expect(errors).toBe(0);
  });
});

test.describe('weather', () => {
  test.skip(!hasSky, 'staged ART-12 output not present');

  test('rain through the mood sky: darker, greyer, one quad, no errors', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, 'env=1&trees=60&landmarks=0&hour=9&weather=clear');
    const clear = await meanRgb(page);
    expect((await weather(page)).precip.drawn).toBe(0);
    await page.evaluate(() => window.__game!.command('env', 'weather', 'rain', 0));
    await page.waitForTimeout(2500);
    const w = await weather(page);
    expect(w.weather).toBe('rain');
    expect(w.look.rain).toBeGreaterThan(0.5);
    expect(w.precip.drawn).toBe(1);
    const wet = await meanRgb(page);
    const lum = (c: number[]): number => 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
    expect(lum(wet)).toBeLessThan(lum(clear));
    expect(Math.max(...wet) - Math.min(...wet)).toBeLessThan(
      Math.max(...clear) - Math.min(...clear),
    );
    expect(errors).toEqual([]);
  });

  test('every weather the missions use comes up and goes back to clear with nothing drawn', async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await open(page, 'env=1&trees=40&landmarks=0&hour=9');
    for (const id of ['overcast', 'fog', 'rain', 'storm', 'snow']) {
      await page.evaluate((w) => window.__game!.command('env', 'weather', w, 0), id);
      await page.waitForTimeout(700);
      const w = await weather(page);
      expect(w.weather).toBe(id);
      expect(w.look.cover).toBeGreaterThan(0.5);
    }
    await page.evaluate(() => window.__game!.command('env', 'weather', 'clear', 0));
    await page.waitForTimeout(700);
    const w = await weather(page);
    expect(w.look.cover).toBe(0);
    expect(w.precip.drawn).toBe(0);
    expect(errors).toEqual([]);
  });

  test('a transition walks on the sim clock and ends on the target', async ({ page }) => {
    await open(page, 'env=1&trees=0&landmarks=0&hour=9');
    await page.evaluate(() => window.__game!.command('env', 'weather', 'storm', 10));
    await page.evaluate(() => window.__game!.step(300)); // 5 s
    const mid = await weather(page);
    expect(mid.to).toBe('storm');
    expect(mid.look.cover).toBeGreaterThan(0.3);
    expect(mid.look.cover).toBeLessThan(0.7);
    await page.evaluate(() => window.__game!.step(360));
    const end = await weather(page);
    expect(end.to).toBeNull();
    expect(end.weather).toBe('storm');
    expect(end.look.cover).toBe(1);
  });

  test('lightning: a manual strike lights the sky for a moment and is counted', async ({
    page,
  }) => {
    await open(page, 'env=1&trees=0&landmarks=0&hour=23&weather=storm');
    await page.evaluate(() => window.__game!.command('env', 'lightning', 'off'));
    const quiet = await weather(page);
    await page.evaluate(() => window.__game!.command('env', 'lightning', 'strike', 1));
    await page.evaluate(() => window.__game!.step(4)); // inside the main flash
    const flash = await weather(page);
    expect(flash.strikes).toBe(quiet.strikes + 1);
    expect(flash.flash).toBeGreaterThan(0.3);
    await page.evaluate(() => window.__game!.step(40));
    expect((await weather(page)).flash).toBe(0);
  });

  test('the analytic sky (sky=0) takes the weather too', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, 'env=1&sky=0&trees=0&landmarks=0&hour=11');
    const clear = await meanRgb(page);
    await page.evaluate(() => window.__game!.command('env', 'weather', 'overcast', 0));
    await page.waitForTimeout(1500);
    const over = await meanRgb(page);
    // Blue sky and bright grass against a grey, dimmer picture.
    expect(over[2]! - over[0]!).toBeLessThan(clear[2]! - clear[0]!);
    expect(errors).toEqual([]);
  });

  test('weather costs almost nothing on the CPU', async ({ page }) => {
    await open(page, 'env=1&trees=0&landmarks=0&hour=9&weather=rain');
    await page.waitForTimeout(2000);
    expect((await weather(page)).updateMs).toBeLessThan(0.5);
  });
});
