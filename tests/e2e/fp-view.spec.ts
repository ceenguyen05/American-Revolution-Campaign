/**
 * E-23: the ART-09 first-person arms, gun and drill clips in the test scene. Headless Chrome
 * on the Low preset, WebGL2 (the fallback path). The arms, guns and clips come from the dev
 * pack (assets-src/out) or the built `common` pack, so the suite skips where neither is there.
 *
 * The test hook steps the sim by hand while frames run in real time: assertions on the
 * driver wait for a few real frames after the steps.
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__game` declaration.
import type {} from '../../src/core/test-hook';

const STAGED = resolve(import.meta.dirname, '../../assets-src/out/fp/drill/fp.manifest.json');
test.skip(!existsSync(STAGED), 'staged ART-09 output not present');

interface FpState {
  outfit: string;
  variant: string;
  meshes: number;
  skinned: number;
  tris: number;
  skinMaterials: number;
  flatSkin: boolean;
  attached: string[];
  clips: number;
  unboundTracks: number;
  missingClip: string | null;
  ownDepth: boolean;
  depthScale: number;
  dipDeg: number;
  armsLoads: number;
  gunLoads: number;
  driver: {
    mode: string;
    clip: string;
    loop: boolean;
    timeScale: number;
    time: number | null;
    posture: string;
    variant: string;
    wanted: string;
    bayonet: boolean;
    dipDeg: number;
    swap: string | null;
    fire: { t: number; shot: boolean; dud: boolean } | null;
  };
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

async function open(page: Page, query = '', waitFp = true): Promise<void> {
  const renderer = /[&?]renderer=/.test(query) ? '' : '&renderer=webgl2';
  await page.goto(`/?scene=test&test=1&seed=7&preset=low${renderer}&props=0${query}`);
  await page.waitForFunction(() => window.__game !== undefined);
  await page.evaluate(() => window.__game!.ready());
  await page.waitForFunction(
    () =>
      ((window.__game!.state().sections.render as { framesRendered: number })?.framesRendered ??
        0) > 5,
    null,
    { timeout: 60_000 },
  );
  if (waitFp)
    await page.waitForFunction(() => window.__game!.state().sections.fp !== undefined, null, {
      timeout: 60_000,
    });
  await page.waitForTimeout(400);
}

const fp = (page: Page): Promise<FpState> =>
  page.evaluate(() => window.__game!.state().sections.fp as FpState);

/** Share of pixels in the lower 45 percent of the screenshot that differ from `other`. */
async function diffShare(a: Buffer, b: Buffer, page: Page): Promise<number> {
  return page.evaluate(
    async ([x, y]) => {
      const load = async (b64: string): Promise<ImageData> => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const cx = c.getContext('2d', { willReadFrequently: true })!;
        cx.drawImage(img, 0, 0);
        return cx.getImageData(0, 0, c.width, c.height);
      };
      const [p, q] = [await load(x!), await load(y!)];
      let diff = 0;
      let n = 0;
      for (let row = Math.floor(p.height * 0.55); row < p.height; row++)
        for (let col = 0; col < p.width; col++) {
          const i = (row * p.width + col) * 4;
          n++;
          if (
            Math.abs(p.data[i]! - q.data[i]!) +
              Math.abs(p.data[i + 1]! - q.data[i + 1]!) +
              Math.abs(p.data[i + 2]! - q.data[i + 2]!) >
            60
          )
            diff++;
        }
      return diff / n;
    },
    [a.toString('base64'), b.toString('base64')] as const,
  );
}

test('the arms and the militia piece come up on Low, drawn, with no errors', async ({
  page,
  browser,
}) => {
  test.slow(); // two pages side by side: over a minute on a busy machine
  const errors = watchErrors(page);
  await open(page);
  const s = await fp(page);
  expect(s.outfit).toBe('male-civilian-farmer');
  expect(s.variant).toBe('militia-musket');
  expect(s.skinned).toBeGreaterThanOrEqual(2);
  expect(s.tris).toBeGreaterThan(9000);
  // The arms ship the hero's skin maps and UVs: the skin shader, not the flat fallback tone.
  expect(s.skinMaterials).toBeGreaterThan(0);
  expect(s.flatSkin).toBe(false);
  expect(s.attached).toHaveLength(4);
  expect(s.clips).toBeGreaterThanOrEqual(39);
  expect(s.unboundTracks).toBe(0);
  expect(s.missingClip).toBeNull();
  expect(s.ownDepth).toBe(true);
  expect(s.depthScale).toBeCloseTo(0.05, 3);
  expect(s.driver.clip).toBe('fp_idle');
  const withArms = await page.screenshot();

  // The same scene with the placeholder musket only.
  const other = await browser.newPage();
  await other.setViewportSize(page.viewportSize() ?? { width: 1280, height: 720 });
  await open(other, '&fp=0', false);
  const without = await other.screenshot();
  await other.close();
  const share = await diffShare(withArms, without, page);
  expect(share).toBeGreaterThan(0.02);
  expect(errors).toEqual([]);
});

test('own depth range on and off both draw the arms', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  const on = await page.screenshot();
  await page.evaluate(() => window.__game!.command('fp', 'depth', false));
  await page.waitForTimeout(400);
  expect((await fp(page)).ownDepth).toBe(false);
  const off = await page.screenshot();
  await page.evaluate(() => window.__game!.command('fp', 'depth', true));
  expect(await diffShare(on, off, page)).toBeLessThan(0.02);
  expect(errors).toEqual([]);
});

test('reload stages play their clips at the scaled speed and dip the view for the hands', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await open(page);
  await page.evaluate(() => {
    const g = window.__game!;
    g.musket.set({ loaded: false, rounds: 5, difficulty: 'veteran', misfireBase: 0 });
    g.step(2);
    g.musket.reload();
    g.step(2);
  });
  await page.waitForTimeout(500);
  let s = await fp(page);
  expect(s.driver.mode).toBe('reload:half-cock');
  expect(s.driver.clip).toBe('fp_load_half_cock');
  // Veteran drill is x1.2 slower, so the clip (1.0 s authored) plays at 1/1.2.
  expect(s.driver.timeScale).toBeCloseTo(1 / 1.2, 2);
  expect(s.driver.posture).toBe('carry');
  expect(s.dipDeg).toBeLessThan(1);

  // Into the cartridge stage (1.2 s of half cock, then 1.68 s of cartridge).
  await page.evaluate(() => window.__game!.step(80));
  await page.waitForTimeout(700);
  s = await fp(page);
  expect(s.driver.mode).toBe('reload:handle-cartridge');
  expect(s.driver.timeScale).toBeCloseTo(1.4 / 1.68, 2);
  expect(s.dipDeg).toBeGreaterThan(10);
  expect(s.dipDeg).toBeLessThan(18.5);

  // The rod stages use the variant clip where the piece has one: the militia piece does not.
  await page.evaluate(() => window.__game!.step(60 * 14));
  await page.waitForTimeout(600);
  const m = (await page.evaluate(() => window.__game!.musket.state())) as { stage: string | null };
  s = await fp(page);
  if (m.stage === null) {
    expect(s.driver.clip).toBe('fp_idle');
    expect(s.dipDeg).toBeLessThan(1);
  }
  expect(errors).toEqual([]);
});

test('the shot fires the clip at the lock fall and recovers to the aim loop', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await page.evaluate(() => {
    const g = window.__game!;
    g.musket.set({ misfireBase: 0 });
    g.musket.aim(true);
    g.step(80);
  });
  await page.waitForTimeout(600);
  let s = await fp(page);
  expect(s.driver.clip).toBe('fp_aim');
  expect(s.driver.posture).toBe('aim');
  await page.evaluate(() => {
    window.__game!.musket.fire();
    window.__game!.step(8);
  });
  await page.waitForTimeout(80);
  s = await fp(page);
  expect(s.driver.mode).toBe('fire');
  expect(s.driver.clip).toBe('fp_fire');
  expect(s.driver.fire?.shot).toBe(true);
  expect(s.driver.fire?.t ?? 0).toBeGreaterThanOrEqual(0.03);
  await page.waitForTimeout(1200);
  s = await fp(page);
  expect(s.driver.clip).toBe('fp_aim');
  expect(s.driver.fire).toBeNull();
  expect(errors).toEqual([]);
});

test('the Continental musket stows, swaps to the charleville parts and draws, then fixes a bayonet', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await open(page);
  await page.evaluate(() => window.__game!.musket.set({ item: 'continental-musket' }));
  await page.waitForTimeout(250);
  let s = await fp(page);
  expect(s.driver.swap).toBe('stow');
  expect(s.driver.clip).toBe('fp_stow');
  expect(s.variant).toBe('militia-musket');
  await page.waitForTimeout(1800);
  s = await fp(page);
  expect(s.driver.swap).toBeNull();
  expect(s.variant).toBe('charleville');
  expect(s.attached.every((n) => n.startsWith('charleville_LOD0_'))).toBe(true);
  expect(s.attached).toContain('charleville_LOD0_bayonet');
  expect(s.driver.clip).toBe('fp_idle');

  await page.evaluate(() => window.__game!.command('fp', 'bayonet', true));
  await page.waitForTimeout(900);
  s = await fp(page);
  expect(s.driver.posture).toBe('bayonet');
  expect(s.driver.clip).toBe('fp_bayonet_guard');
  // E-24: the thrust is the player's melee press; the clip follows the swing clock.
  const thrust = await page.evaluate(() => {
    const can = window.__game!.command('fp', 'thrust');
    window.__game!.step(6);
    return can;
  });
  expect(thrust).toBe(true);
  await page.waitForTimeout(150);
  s = await fp(page);
  expect(s.driver.clip).toBe('fp_bayonet_thrust');
  expect(s.driver.mode).toBe('butt');
  expect(errors).toEqual([]);
});

test('B fixes the bayonet through the musket and the guard follows; F thrusts; B unfixes', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await open(page);
  await page.evaluate(() =>
    window.__game!.musket.set({ item: 'continental-musket', bayonet: true }),
  );
  await page.waitForTimeout(2200);
  expect((await fp(page)).variant).toBe('charleville');
  await page.evaluate(() => {
    const g = window.__game!;
    g.input([{ steps: 2, hold: ['bayonet'] }]);
    g.step(6);
  });
  await page.waitForTimeout(150);
  let s = await fp(page);
  // Fixing: hands busy, the steel not on yet.
  expect(s.driver.bayonet).toBe(false);
  expect(s.driver.posture).toBe('carry');
  await page.evaluate(() => window.__game!.step(60 * 3));
  await page.waitForTimeout(900);
  s = await fp(page);
  expect(s.driver.bayonet).toBe(true);
  expect(s.driver.clip).toBe('fp_bayonet_guard');
  await page.evaluate(() => {
    const g = window.__game!;
    g.input([{ steps: 2, hold: ['melee'] }]);
    g.step(8);
  });
  await page.waitForTimeout(100);
  s = await fp(page);
  expect(s.driver.clip).toBe('fp_bayonet_thrust');
  await page.evaluate(() => {
    const g = window.__game!;
    g.step(120);
    g.input([{ steps: 2, hold: ['bayonet'] }]);
    g.step(60 * 3);
  });
  await page.waitForTimeout(900);
  s = await fp(page);
  expect(s.driver.bayonet).toBe(false);
  expect(s.driver.clip).toBe('fp_idle');
  expect(errors).toEqual([]);
});

test('the butt stroke plays fp_butt_strike and the outfit picks the arms', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await page.evaluate(() => {
    window.__game!.command('musket.melee');
    window.__game!.step(6);
  });
  await page.waitForTimeout(100);
  let s = await fp(page);
  expect(s.driver.clip).toBe('fp_butt_strike');
  await page.evaluate(() => window.__game!.step(120));
  await page.waitForTimeout(500);
  await page.evaluate(() => window.__game!.musket.set({ outfit: 'british-line-infantry' }));
  await page.waitForFunction(
    () =>
      (window.__game!.state().sections.fp as { outfit: string }).outfit === 'british-line-infantry',
    null,
    { timeout: 30_000 },
  );
  await page.waitForTimeout(500);
  s = await fp(page);
  expect(s.skinned).toBeGreaterThanOrEqual(5);
  expect(s.unboundTracks).toBe(0);
  expect(s.armsLoads).toBe(2);
  expect(errors).toEqual([]);
});

test('no arms request is made with ?fp=0', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => {
    if (/\/fp\//.test(r.url())) asked.push(r.url());
  });
  await open(page, '&fp=0', false);
  await page.waitForTimeout(500);
  expect(asked).toEqual([]);
  expect(await page.evaluate(() => window.__game!.state().sections.fp)).toBeUndefined();
});

// --- the view-model against a wall (E-24) --------------------------------------------------------

/**
 * Pixel read of a screenshot: the wall colour (sampled at the top centre, where the view-model
 * never reaches) and the share of the lower 45 percent that is not that colour, plus the share
 * of the whole frame that still is.
 */
async function wallShares(
  png: Buffer,
  page: Page,
  ref?: [number, number, number],
): Promise<{ ref: [number, number, number]; lowerNonWall: number; wholeWall: number }> {
  return page.evaluate(
    async ([b64, given]) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const cx = c.getContext('2d', { willReadFrequently: true })!;
      cx.drawImage(img, 0, 0);
      const d = cx.getImageData(0, 0, c.width, c.height).data;
      const at = (x: number, y: number): [number, number, number] => {
        const i = (y * c.width + x) * 4;
        return [d[i]!, d[i + 1]!, d[i + 2]!];
      };
      const color = (given as [number, number, number] | null) ?? at(c.width >> 1, c.height >> 3);
      const near = (r: number, g: number, bl: number): boolean =>
        Math.abs(r - color[0]) + Math.abs(g - color[1]) + Math.abs(bl - color[2]) <= 60;
      let lower = 0;
      let lowerN = 0;
      let wall = 0;
      for (let y = 0; y < c.height; y++)
        for (let x = 0; x < c.width; x++) {
          const i = (y * c.width + x) * 4;
          const w = near(d[i]!, d[i + 1]!, d[i + 2]!);
          if (w) wall++;
          if (y >= c.height * 0.55) {
            lowerN++;
            if (!w) lower++;
          }
        }
      return { ref: color, lowerNonWall: lower / lowerN, wholeWall: wall / (c.width * c.height) };
    },
    [png.toString('base64'), ref ?? null] as const,
  );
}

async function wallAt(page: Page, metres: number | false): Promise<Buffer> {
  await page.evaluate((m) => window.__game!.command('fp', 'wall', m), metres);
  await page.waitForTimeout(450);
  return page.screenshot();
}

for (const backend of ['webgl2', 'webgpu'] as const)
  test(`a wall right in front of the camera never hides the arms and gun (${backend})`, async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await open(page, `&renderer=${backend}`);
    // Shoulder the piece: the arms and the gun fill the lower view (the carry pose shows only the muzzle).
    await page.evaluate(() => {
      window.__game!.musket.aim(true);
      window.__game!.step(90);
    });
    await page.waitForTimeout(600);
    // The closest a wall can be to the eye in play is the capsule radius, 0.3 m; the camera's
    // near plane is 0.1 m, so a wall nearer than that is clipped like any other geometry.
    const out: Record<string, { on: number; off: number }> = {};
    let ref: [number, number, number] | undefined;
    for (const d of [0.12, 0.3, 0.6]) {
      await page.evaluate(() => window.__game!.command('fp', 'depth', true));
      const on = await wallShares(await wallAt(page, d), page, ref);
      ref = on.ref;
      await page.evaluate(() => window.__game!.command('fp', 'depth', false));
      await page.waitForTimeout(450);
      const off = await wallShares(await page.screenshot(), page, ref);
      out[String(d)] = { on: on.lowerNonWall, off: off.lowerNonWall };
    }
    console.log('wall probe (share of the lower 45 percent that is not wall)', JSON.stringify(out));
    // Depth range on: the shouldered arms and gun show at every distance, a fifth of the lower view
    // or more (the aimed pose fills about a third of it).
    for (const d of ['0.12', '0.3', '0.6']) expect(out[d]!.on, `on at ${d}`).toBeGreaterThan(0.2);
    // Off, 12 cm from the eye the wall is in front of every part of the view-model and they are gone.
    expect(out['0.12']!.off).toBeLessThan(out['0.12']!.on * 0.25);

    // 5 cm: inside the near plane, so the wall itself is clipped away (no wall-coloured pixels)
    // and the view-model is unaffected.
    await page.evaluate(() => window.__game!.command('fp', 'depth', true));
    const close = await wallShares(await wallAt(page, 0.05), page, ref);
    expect(close.wholeWall).toBeLessThan(0.001);
    await wallAt(page, false);
    expect(
      await page.evaluate(
        () => (window.__game!.state().sections.fp as { wall: number | null }).wall,
      ),
    ).toBeNull();
    expect(errors).toEqual([]);
  });
