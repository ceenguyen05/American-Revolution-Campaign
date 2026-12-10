import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__game` declaration.
import type {} from '../../src/core/test-hook';

interface BoatView {
  aboard: boolean;
  seated: boolean;
  length: number;
  s: number;
  progress: number;
  offset: number;
  speed: number;
  gear: string;
  effective: string;
  holdLow: boolean;
  audible: number;
  sight: number;
  hardLeft: number;
  recoverLeft: number;
  arrived: boolean;
  pitchDeg: number;
  rollDeg: number;
  watchers: Array<{ id: string; distance: number; heard: boolean; seen: boolean }>;
  heardCount: number;
  stepUs: number;
}
interface RenderState {
  framesRendered: number;
  drawCalls: number;
  triangles: number;
  backend: string;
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
  await page.goto(`/?scene=test&test=1&seed=7&preset=low&boat=1${query}`);
  await page.waitForFunction(() => window.__game !== undefined);
  await page.evaluate(() => window.__game!.ready());
  await page.waitForFunction(
    () => ((window.__game!.state().sections.render as RenderState)?.framesRendered ?? 0) > 5,
    null,
    { timeout: 45_000 },
  );
}

const boat = (page: Page): Promise<BoatView> =>
  page.evaluate(() => window.__game!.state().sections.boat as BoatView);

test('the boat rows the test corridor: paces, hard endurance, steering, hold-low, arrival', async ({
  page,
}, info) => {
  test.slow(); // heavy: a busy machine (parallel runs) needs the longer timeout
  const errors = watchErrors(page);
  await open(page, '&renderer=webgl2');
  let v = await boat(page);
  expect(v.aboard).toBe(true);
  expect(v.seated).toBe(true);
  expect(v.length).toBeGreaterThan(380);

  // W twice (rest -> slow -> steady), then 6 s of rowing.
  await page.evaluate(() => {
    const g = window.__game!;
    g.input([
      { steps: 2, move: [0, 1] },
      { steps: 2, move: [0, 0] },
      { steps: 2, move: [0, 1] },
      { steps: 360, move: [0, 0] },
    ]);
    g.step(366);
  });
  v = await boat(page);
  expect(v.gear).toBe('steady');
  expect(v.speed).toBeCloseTo(2, 2);
  expect(v.audible).toBe(70);

  // Shift held: hard for 60 s, then held at steady.
  await page.evaluate(() => {
    const g = window.__game!;
    g.input([{ steps: 61 * 60, hold: ['run'] }]);
    g.step(61 * 60);
  });
  v = await boat(page);
  expect(v.effective).toBe('steady');
  expect(v.recoverLeft).toBeGreaterThan(18);
  expect(v.heardCount).toBeGreaterThan(0); // the hard pull was heard by the ship

  // Steer to starboard, then hold low.
  await page.evaluate(() => {
    const g = window.__game!;
    g.input([{ steps: 600, move: [1, 0] }]);
    g.step(600);
  });
  v = await boat(page);
  expect(v.offset).toBeGreaterThan(5);
  await page.evaluate(() => {
    const g = window.__game!;
    g.input([{ steps: 400, hold: ['crouch'] }]);
    g.step(400);
  });
  v = await boat(page);
  expect(v.holdLow).toBe(true);
  expect(v.speed).toBeCloseTo(0.3, 2);
  expect(v.audible).toBe(10);
  expect(v.sight).toBe(75);
  await page.screenshot({ path: info.outputPath('boat-low.png') });

  // Back to steady orders and row to the end.
  await page.evaluate(() => {
    const g = window.__game!;
    g.input([{ steps: 1, move: [0, 0] }]);
    for (let i = 0; i < 12 && !(g.state().sections.boat as BoatView).arrived; i++) g.step(1800);
  });
  v = await boat(page);
  expect(v.arrived).toBe(true);
  expect(v.progress).toBeGreaterThan(0.99);

  await page.evaluate(() => window.__game!.command('boat.leave'));
  v = await boat(page);
  expect(v.aboard).toBe(false);
  const player = await page.evaluate(
    () => window.__game!.state().sections.player as { seat: string | null },
  );
  expect(player.seat).toBeNull();
  expect(errors).toEqual([]);
});

test('rain cuts the audible radius and fog the sight radius', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page, '&renderer=webgl2&weather=rain');
  await page.evaluate(() => {
    const g = window.__game!;
    g.command('boat.set', { gear: 'hard' });
    g.step(60);
  });
  let v = await boat(page);
  expect(v.audible).toBeCloseTo(45, 3);
  expect(v.sight).toBe(40);
  await page.evaluate(() => {
    const g = window.__game!;
    g.command('boat.set', { weather: 'fog' });
    g.step(1);
  });
  v = await boat(page);
  expect(v.sight).toBe(5);
  expect(errors).toEqual([]);
});

// Real-GPU cost of the boat scene: PW_GPU=1 only (off-screen headed window).
test.describe('Boat on Low (PW_GPU=1)', () => {
  test.skip(process.env.PW_GPU !== '1', 'needs the hardware GPU (PW_GPU=1)');
  for (const requested of ['webgl2', 'webgpu'] as const) {
    test(`Low fps rowing on ${requested}`, async ({ page }, info) => {
      const errors = watchErrors(page);
      await open(page, `&renderer=${requested}&autostep=1`);
      await page.evaluate(() => window.__game!.command('boat.set', { gear: 'steady' }));
      await page.waitForTimeout(3000);
      const sample = (): Promise<Record<string, unknown>> =>
        page.evaluate(async () => {
          const read = (): RenderState => window.__game!.state().sections.render as RenderState;
          const f0 = read().framesRendered;
          const t0 = performance.now();
          await new Promise((res) => setTimeout(res, 5000));
          const r = read();
          const b = window.__game!.state().sections.boat as BoatView;
          return {
            fps:
              Math.round(((r.framesRendered - f0) / ((performance.now() - t0) / 1000)) * 10) / 10,
            drawCalls: r.drawCalls,
            triangles: r.triangles,
            backend: r.backend,
            boatStepUs: b.stepUs,
            speed: b.speed,
          };
        });
      const rowing = await sample();
      info.annotations.push({ type: 'perf', description: JSON.stringify(rowing) });
      console.log(`BOAT ${requested}: ${JSON.stringify(rowing)}`);
      await page.screenshot({ path: info.outputPath(`boat-${requested}.png`) });
      expect(rowing.fps as number).toBeGreaterThanOrEqual(30);
      expect(errors).toEqual([]);
    });
  }
});
