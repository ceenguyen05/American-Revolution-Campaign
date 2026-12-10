import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__game` declaration.
import type {} from '../../src/core/test-hook';
import { sampleMission } from '../unit/fixtures/sample-mission';

interface MusketView {
  rounds: number;
  phase: string;
  cock: string;
  loaded: boolean;
  shots: number;
  hits: number;
  smokePuffs: number;
  ballsInFlight: number;
  locked: boolean;
  lastShot: {
    result: string;
    range: number | null;
    sigmaMrad: number;
    target: string | null;
  } | null;
}
interface RenderState {
  framesRendered: number;
  drawCalls: number;
  triangles: number;
  backend: string;
  musket?: { smokePuffs: number; smokeBlobs: number };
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
  await page.goto(`/?scene=test&test=1&seed=7&preset=low${query}`);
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

test('the musket fires, smokes, lands its ball and reloads through __game.musket', async ({
  page,
}, info) => {
  const errors = watchErrors(page);
  await open(page, '&renderer=webgl2');
  await page.evaluate(() => {
    const g = window.__game!;
    g.step(30);
    g.musket.set({ misfireBase: 0 });
    // Face the figures (north, slightly down) and raise the piece.
    g.musket.aim(true);
    g.step(70);
  });
  expect((await musket(page)).cock).toBe('full');
  await page.evaluate(() => {
    window.__game!.musket.fire();
    window.__game!.step(6);
  });
  let m = await musket(page);
  expect(m.shots).toBe(1);
  expect(m.smokePuffs).toBeGreaterThanOrEqual(2);
  await page.evaluate(() => window.__game!.step(120));
  m = await musket(page);
  expect(m.ballsInFlight).toBe(0);
  expect(m.lastShot?.result).toMatch(/hit|struck|flying/);
  // A few rendered frames with smoke on screen.
  await page.evaluate(() => window.__game!.step(1));
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => window.__game!.state().sections.render as RenderState);
  expect(r.musket?.smokeBlobs ?? 0).toBeGreaterThan(0);
  await page.screenshot({ path: info.outputPath('musket-smoke.png') });

  await page.evaluate(() => {
    window.__game!.musket.aim(false);
    window.__game!.musket.reload();
    window.__game!.step(Math.round(10 / (1 / 60)));
  });
  m = await musket(page);
  expect(m.loaded).toBe(true);
  expect(m.rounds).toBe(19);
  expect(errors).toEqual([]);
});

test('mission holds lock movement and firing; control returns after the hold (S-41)', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await open(page, '&renderer=webgl2');
  const def = sampleMission();
  def.role.loadout = ['militia-musket'];
  await page.evaluate((d) => {
    const g = window.__game!;
    g.step(30);
    g.mission.load(d);
    g.musket.set({ misfireBase: 0 });
    g.step(1);
  }, def);
  // The 20 s intro cutscene is a hold.
  const before = await page.evaluate(() => {
    const g = window.__game!;
    const p0 = (g.state().sections.player as { pos: number[] }).pos;
    g.input([{ steps: 120, move: [0, 1] }]);
    g.musket.fire();
    g.step(120);
    return { p0, p1: (g.state().sections.player as { pos: number[]; locks: unknown }).pos };
  });
  expect(before.p1[2]).toBeCloseTo(before.p0[2]!, 2);
  let m = await musket(page);
  expect(m.locked).toBe(true);
  expect(m.shots).toBe(0);
  expect(m.rounds).toBe(20); // militia-musket default fed to the runtime (row 40)

  await page.evaluate(() => window.__game!.step(1200));
  m = await musket(page);
  expect(m.locked).toBe(false);
  await page.evaluate(() => {
    const g = window.__game!;
    g.musket.fire();
    g.step(70);
    g.step(1);
  });
  m = await musket(page);
  expect(m.shots).toBe(1);
  const stats = await page.evaluate(() => window.__game!.mission.state()?.stats);
  expect(stats?.shotsFired).toBe(1);
  expect(errors).toEqual([]);
});

// Real-GPU cost with smoke on screen: PW_GPU=1 only (off-screen headed window).
test.describe('Musket smoke on Low (PW_GPU=1)', () => {
  test.skip(process.env.PW_GPU !== '1', 'needs the hardware GPU (PW_GPU=1)');
  for (const requested of ['webgl2', 'webgpu'] as const) {
    test(`Low fps with smoke on ${requested}`, async ({ page }, info) => {
      const errors = watchErrors(page);
      await open(page, `&renderer=${requested}&autostep=1`);
      await page.waitForTimeout(3000);
      const sample = async (): Promise<Record<string, unknown>> =>
        page.evaluate(async () => {
          const read = (): RenderState => window.__game!.state().sections.render as RenderState;
          const f0 = read().framesRendered;
          const t0 = performance.now();
          await new Promise((res) => setTimeout(res, 5000));
          const r = read();
          return {
            fps:
              Math.round(((r.framesRendered - f0) / ((performance.now() - t0) / 1000)) * 10) / 10,
            drawCalls: r.drawCalls,
            triangles: r.triangles,
            backend: r.backend,
            smoke: r.musket,
          };
        });
      const idle = await sample();
      // Eight shots, a third of a second apart: a bank of smoke in front of the camera.
      await page.evaluate(async () => {
        const g = window.__game!;
        g.musket.set({ misfireBase: 0 });
        g.musket.aim(true);
        for (let i = 0; i < 8; i++) {
          g.musket.set({ loaded: true });
          await new Promise((res) => setTimeout(res, 1100));
          g.musket.fire();
          await new Promise((res) => setTimeout(res, 300));
        }
      });
      const smoky = await sample();
      info.annotations.push({ type: 'perf', description: JSON.stringify({ idle, smoky }) });
      console.log(
        `MUSKET-SMOKE ${requested}: idle ${JSON.stringify(idle)} smoky ${JSON.stringify(smoky)}`,
      );
      await page.screenshot({ path: info.outputPath(`smoke-${requested}.png`) });
      expect(smoky.fps as number).toBeGreaterThanOrEqual(30);
      expect(errors).toEqual([]);
    });
  }
});
