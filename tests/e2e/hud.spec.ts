/**
 * UI-04: HUD v1 (src/ui/hud). Compass from the player heading, rounds and lock state,
 * reload progress, misfire and tend prompts, H toggle, element switches, hidden during a
 * mission hold, DOM written only on change, no health bar, no crosshair by default.
 *
 * Two surfaces: `?scene=test` on the preview server (the player test scene attaches the
 * HUD) and a thin fixture mission build served on a free port (the build the QA gate uses).
 * Headless like every other spec (PW_GPU=1 parks the window off-screen).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__game` declaration.
import type {} from '../../src/core/test-hook';
import { sampleMission } from '../unit/fixtures/sample-mission';

interface HudSection {
  visible: boolean;
  elements: { compass: boolean; objective: boolean; ammo: boolean; crosshair: boolean };
  shown: { compass: boolean; objective: boolean; ammo: boolean; crosshair: boolean };
  heading: number;
  ammo: { rounds: number; status: string; reloading: boolean; progress: number } | null;
  stats: { updates: number; domWrites: number };
}
interface HudHook {
  setElements(patch: Record<string, boolean>): unknown;
  elements(): unknown;
}
interface HudWin {
  __hud?: HudHook;
}
interface MusketView {
  rounds: number;
  phase: string;
  cock: string;
  loaded: boolean;
  lastMisfire: string | null;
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

async function open(page: Page, query = ''): Promise<void> {
  await page.goto(`/?scene=test&test=1&seed=7&preset=low&renderer=webgl2${query}`);
  await page.waitForFunction(() => window.__game !== undefined);
  await page.evaluate(() => window.__game!.ready());
  await page.waitForFunction(
    () => ((window.__game!.state().sections.render as RenderState)?.framesRendered ?? 0) > 5,
    null,
    { timeout: 45_000 },
  );
  // The HUD is a lazy chunk attached once the scene is up.
  await page.waitForFunction(() => window.__game!.state().sections.hud !== undefined, null, {
    timeout: 30_000,
  });
}

const hud = (page: Page): Promise<HudSection> =>
  page.evaluate(() => window.__game!.state().sections.hud as HudSection);
const musket = (page: Page): Promise<MusketView> =>
  page.evaluate(() => window.__game!.musket.state() as MusketView);

/** Lets a few rendered frames pass so the HUD (a frame system) catches up with the sim. */
async function settle(page: Page): Promise<void> {
  const frames = (): Promise<number> => page.evaluate(() => window.__game!.state().frames);
  const f0 = await frames();
  await page.waitForFunction((n) => window.__game!.state().frames >= n + 4, f0, {
    timeout: 30_000,
  });
}

const shown = (page: Page, id: string): Promise<string | null> =>
  page.getByTestId(id).getAttribute('data-shown');

test.describe('HUD in the player test scene', () => {
  test('compass follows the heading, ammo follows the musket, no health bar, no crosshair', async ({
    page,
  }, info) => {
    test.slow(); // heavy: a busy machine (parallel runs) needs the longer timeout
    const errors = watchErrors(page);
    await open(page);
    await settle(page);
    let h = await hud(page);
    expect(h.visible).toBe(true);
    expect(h.shown).toEqual({ compass: true, objective: true, ammo: true, crosshair: false });
    expect(h.heading).toBe(0);
    await expect(page.getByTestId('hud-compass')).toHaveAttribute('data-heading', '0');
    expect(await shown(page, 'hud-crosshair')).toBe('0');
    expect(await shown(page, 'hud-compass')).toBe('1');

    // Ammo mirrors the musket.
    const m = await musket(page);
    await expect(page.getByTestId('hud-rounds')).toHaveText(String(m.rounds));
    await expect(page.getByTestId('hud-status')).toHaveText('Half cock');

    // Turn right 90 degrees (3 degrees a step for 30 steps): east.
    await page.evaluate(() => {
      window.__game!.input([{ steps: 30, look: [3, 0] }]);
      window.__game!.step(30);
    });
    await settle(page);
    h = await hud(page);
    expect(h.heading).toBe(90);
    await expect(page.getByTestId('hud-compass')).toHaveAttribute('data-heading', '90');
    // Turn left past north: 90 - 120 = 330.
    await page.evaluate(() => {
      window.__game!.input([{ steps: 40, look: [-3, 0] }]);
      window.__game!.step(40);
    });
    await settle(page);
    expect((await hud(page)).heading).toBe(330);

    // No health bar anywhere, and no mention of one.
    expect(await page.locator('[data-testid*="health" i], [class*="health" i]').count()).toBe(0);
    expect(((await page.getByTestId('hud').textContent()) ?? '').toLowerCase()).not.toContain(
      'health',
    );
    await page.screenshot({ path: info.outputPath('hud-scene.png') });
    expect(errors).toEqual([]);
  });

  test('reload shows the stage, the step and a progress bar; rounds drop once the cartridge is bitten', async ({
    page,
  }) => {
    await open(page);
    await page.evaluate(() => {
      const g = window.__game!;
      g.musket.set({ loaded: false });
      g.step(2);
      g.musket.reload();
      g.step(100); // bite the cartridge (1.4 s) is under way after the half cock
    });
    await settle(page);
    let h = await hud(page);
    expect(h.ammo?.reloading).toBe(true);
    expect(h.ammo?.progress).toBeGreaterThan(0);
    await expect(page.getByTestId('hud-ammo')).toHaveAttribute('data-reloading', 'true');
    await expect(page.getByTestId('hud-status')).not.toHaveText('Half cock');
    const first = h.ammo!.progress;
    await page.evaluate(() => window.__game!.step(240));
    await settle(page);
    h = await hud(page);
    expect(h.ammo!.progress).toBeGreaterThan(first);

    await page.evaluate(() => window.__game!.step(600));
    await settle(page);
    h = await hud(page);
    expect(h.ammo?.reloading).toBe(false);
    expect(h.ammo?.status).toBe('Half cock');
    const m = await musket(page);
    await expect(page.getByTestId('hud-rounds')).toHaveText(String(m.rounds));
  });

  test('a misfire shows its prompt (R to clear) and the tend prompt shows V to tend', async ({
    page,
  }) => {
    test.slow(); // heavy: a busy machine (parallel runs) needs the longer timeout
    await open(page);
    await page.evaluate(() => {
      const g = window.__game!;
      g.step(30);
      g.musket.set({ misfireBase: 1 }); // capped at 50 percent by the model
    });
    // Fire until the lock fails to fire; the seed makes this repeatable.
    let kind: string | null = null;
    for (let i = 0; i < 20 && kind === null; i++) {
      await page.evaluate(() => {
        const g = window.__game!;
        g.musket.aim(true);
        g.step(70);
        g.musket.fire();
        g.step(200);
      });
      const m = await musket(page);
      kind = m.lastMisfire;
      if (kind === null) {
        await page.evaluate(() => {
          const g = window.__game!;
          g.musket.aim(false);
          g.musket.reload();
          g.step(900);
        });
      }
    }
    expect(kind).not.toBeNull();
    await settle(page);
    const prompt = page.getByTestId('hud-prompt').first();
    await expect(prompt).toContainText(
      kind === 'flash-in-pan' ? 'Flash in the pan' : 'Failed to spark',
    );
    await expect(prompt).toContainText('R');
    await expect(prompt).toContainText('to clear');
    await expect(prompt).toHaveAttribute('data-key', 'R');

    // Clearing it removes the prompt.
    await page.evaluate(() => {
      const g = window.__game!;
      g.musket.aim(false);
      g.musket.set({ misfireBase: 0 });
      g.musket.reload();
      g.step(1500);
    });
    await settle(page);
    expect(await musket(page).then((m) => m.lastMisfire)).toBeNull();
    await expect(page.getByTestId('hud-prompt')).toHaveCount(0);

    // A worn flint asks for V.
    await page.evaluate(() => {
      window.__game!.musket.set({ flintShots: 30 });
      window.__game!.step(1);
    });
    await settle(page);
    const tend = page.getByTestId('hud-prompt').first();
    await expect(tend).toContainText('Flint worn');
    await expect(tend).toHaveAttribute('data-key', 'V');
    await expect(tend).toContainText('to tend');
  });

  test('H hides and shows the whole HUD; element switches work; the crosshair is opt-in', async ({
    page,
  }) => {
    await open(page);
    await settle(page);
    const all = ['hud-compass', 'hud-ammo', 'hud-prompts', 'hud-crosshair'];
    // H off.
    await page.keyboard.press('h');
    await settle(page);
    let h = await hud(page);
    expect(h.visible).toBe(false);
    expect(h.shown).toEqual({ compass: false, objective: false, ammo: false, crosshair: false });
    for (const id of all) expect(await shown(page, id)).toBe('0');
    await expect(page.locator('#app')).toHaveAttribute('data-arc-hud-objective', 'off');
    // H on.
    await page.keyboard.press('h');
    await settle(page);
    h = await hud(page);
    expect(h.visible).toBe(true);
    expect(await shown(page, 'hud-compass')).toBe('1');
    await expect(page.locator('#app')).toHaveAttribute('data-arc-hud-objective', 'on');

    // setHudElements (the Settings API, reached through the test hook).
    await page.evaluate(() =>
      (window as unknown as HudWin).__hud!.setElements({ compass: false, crosshair: true }),
    );
    await settle(page);
    h = await hud(page);
    expect(h.elements).toEqual({ compass: false, objective: true, ammo: true, crosshair: true });
    expect(h.shown).toEqual({ compass: false, objective: true, ammo: true, crosshair: true });
    expect(await shown(page, 'hud-compass')).toBe('0');
    expect(await shown(page, 'hud-crosshair')).toBe('1');
    await page.evaluate(() =>
      (window as unknown as HudWin).__hud!.setElements({
        compass: true,
        objective: false,
        ammo: false,
        crosshair: false,
      }),
    );
    await settle(page);
    h = await hud(page);
    expect(h.shown).toEqual({ compass: true, objective: false, ammo: false, crosshair: false });
    await expect(page.locator('#app')).toHaveAttribute('data-arc-hud-objective', 'off');
    expect(await shown(page, 'hud-ammo')).toBe('0');
  });

  test('a mission hold hides the HUD and it returns when control does', async ({ page }) => {
    await open(page);
    const def = sampleMission();
    def.role.loadout = ['militia-musket'];
    await page.evaluate((d) => {
      const g = window.__game!;
      g.step(30);
      g.mission.load(d);
      g.step(5);
    }, def);
    await settle(page);
    // The 20 s intro cutscene is a hold.
    let h = await hud(page);
    expect(h.shown).toEqual({ compass: false, objective: false, ammo: false, crosshair: false });
    expect(await shown(page, 'hud-compass')).toBe('0');
    await page.evaluate(() => window.__game!.step(1300));
    await settle(page);
    h = await hud(page);
    expect(h.shown.compass).toBe(true);
    expect(h.shown.ammo).toBe(true);
    expect(await shown(page, 'hud-compass')).toBe('1');
  });

  test('DOM is written only on change', async ({ page }) => {
    await open(page);
    await settle(page);
    // Let the first draw finish, then idle.
    await page.waitForTimeout(400);
    const a = (await hud(page)).stats;
    await page.waitForTimeout(1200);
    const b = (await hud(page)).stats;
    expect(b.updates).toBeGreaterThan(a.updates + 10);
    expect(b.domWrites).toBe(a.domWrites);
  });

  test('?hud=0 leaves the HUD out', async ({ page }) => {
    await page.goto('/?scene=test&test=1&seed=7&preset=low&renderer=webgl2&hud=0');
    await page.waitForFunction(() => window.__game !== undefined);
    await page.evaluate(() => window.__game!.ready());
    await page.waitForTimeout(800);
    expect(await page.getByTestId('hud').count()).toBe(0);
    expect(await page.evaluate(() => window.__game!.state().sections.hud)).toBeUndefined();
  });
});

// ---- thin mission build -------------------------------------------------------------
const ROOT = resolve(import.meta.dirname, '..', '..');
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
};

async function serve(dir: string): Promise<{ server: Server; url: string }> {
  const server = createServer((req, res) => {
    const path = decodeURIComponent((req.url ?? '/').split('?')[0] ?? '/');
    const file = normalize(join(dir, path === '/' ? 'index.html' : path));
    if (!file.startsWith(dir + sep) || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  return { server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

interface ThinWin {
  __mission: {
    hud: { hud: { shown(): HudSection['shown']; elements(): HudSection['elements'] } } | null;
  };
}

test.describe('HUD in the thin mission build', () => {
  test.describe.configure({ mode: 'serial' });
  let server: Server | null = null;
  let url = '';
  let out = '';

  test.beforeAll(async () => {
    test.setTimeout(240_000);
    // Per-run output folder under the OS temp dir: parallel workers and other tasks building
    // the same fixture cannot empty each other's output. Removed in `afterAll`.
    out = mkdtempSync(join(tmpdir(), 'arc-hud-fixture-'));
    execFileSync(
      process.execPath,
      ['tools/build-mission.mjs', 'fixture:sample', '--out', out, '--no-typecheck'],
      { cwd: ROOT, stdio: 'pipe' },
    );
    const s = await serve(out);
    server = s.server;
    url = s.url;
  });

  test.afterAll(async () => {
    try {
      await new Promise<void>((done) => (server ? server.close(() => done()) : done()));
    } finally {
      if (out) rmSync(out, { recursive: true, force: true });
    }
  });

  test('HUD is present, hidden during the intro hold, and shown once play begins', async ({
    page,
  }, info) => {
    const errors = watchErrors(page);
    await page.goto(`${url}/?preset=low&renderer=webgl2`);
    await page.waitForFunction(() => (window as unknown as ThinWin).__mission?.hud != null, null, {
      timeout: 60_000,
    });
    // The intro cutscene holds the player: nothing on the HUD shows.
    await page.waitForTimeout(600);
    expect(
      await page.evaluate(() => (window as unknown as ThinWin).__mission.hud!.hud.shown()),
    ).toEqual({ compass: false, objective: false, ammo: false, crosshair: false });
    expect(await shown(page, 'hud-compass')).toBe('0');
    await page.goto(`${url}/?preset=low&renderer=webgl2&skipIntro=1`);
    await page.waitForFunction(
      () => (window as unknown as ThinWin).__mission?.hud?.hud.shown().compass === true,
      null,
      { timeout: 60_000 },
    );
    expect(await shown(page, 'hud-compass')).toBe('1');
    await expect(page.getByTestId('hud-status')).toHaveText('Half cock');
    expect(await shown(page, 'hud-crosshair')).toBe('0');
    await page.screenshot({ path: info.outputPath('hud-thin.png') });
    expect(errors.filter((e) => !e.includes('Failed to load resource'))).toEqual([]);
  });

  test('?hud=0 builds without the HUD', async ({ page }) => {
    await page.goto(`${url}/?preset=low&renderer=webgl2&skipIntro=1&hud=0`);
    await page.waitForFunction(() => (window as unknown as ThinWin).__mission !== undefined, null, {
      timeout: 60_000,
    });
    expect(await page.getByTestId('hud').count()).toBe(0);
    expect(await page.evaluate(() => (window as unknown as ThinWin).__mission.hud)).toBeNull();
  });
});
