import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__game` declaration.
import type {} from '../../src/core/test-hook';

interface PlayerView {
  pos: [number, number, number];
  speed: number;
  grounded: boolean;
  stance: string;
  crouched: boolean;
  heading: number;
  eyeHeight: number;
  scriptedPending: number;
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

async function open(page: Page, query = ''): Promise<void> {
  await page.goto(`/?scene=test&test=1&preset=low&renderer=webgl2${query}`);
  await page.waitForFunction(() => window.__game !== undefined);
  await page.evaluate(() => window.__game!.ready());
  await page.waitForFunction(
    () =>
      ((window.__game!.state().sections.render as { framesRendered: number })?.framesRendered ??
        0) > 5,
    null,
    { timeout: 45_000 },
  );
}

const player = (page: Page): Promise<PlayerView> =>
  page.evaluate(() => window.__game!.state().sections.player as PlayerView);

test('scripted input walks the player forward without hurting the frame rate', async ({
  page,
}, info) => {
  const errors = watchErrors(page);
  // autostep: one fixed step per rendered frame, so scripted input plays in real time.
  await open(page, '&autostep=1');
  await page.waitForFunction(() => (window.__game!.state().sections.player as PlayerView).grounded);
  const start = await player(page);
  expect(start.stance).toBe('stand');
  expect(start.eyeHeight).toBeCloseTo(1.62, 2);

  const sample = async (): Promise<number> =>
    page.evaluate(async () => {
      const read = (): number =>
        (window.__game!.state().sections.render as { framesRendered: number }).framesRendered;
      const f0 = read();
      const t0 = performance.now();
      await new Promise((r) => setTimeout(r, 2000));
      return (read() - f0) / ((performance.now() - t0) / 1000);
    });
  const idleFps = await sample();
  await page.evaluate(() => window.__game!.input([{ steps: 3600, move: [0, 1], hold: ['run'] }]));
  const movingFps = await sample();
  const moved = await player(page);
  await page.evaluate(() => window.__game!.clearInput());
  const dist = Math.hypot(moved.pos[0] - start.pos[0], moved.pos[2] - start.pos[2]);
  console.log(
    `PLAYER walk: ${dist.toFixed(2)} m, idle ${idleFps.toFixed(1)} fps, moving ${movingFps.toFixed(1)} fps`,
  );
  info.annotations.push({
    type: 'perf',
    description: JSON.stringify({ idleFps, movingFps, dist }),
  });
  expect(moved.pos[2]).toBeLessThan(start.pos[2] - 2); // north is -z
  expect(dist).toBeGreaterThan(2);
  // Headless runs share the CPU with other specs, so this only catches gross regressions;
  // the PW_GPU=1 Low fps run in render.spec.ts is the real budget check.
  expect(movingFps).toBeGreaterThan(idleFps * 0.7);
  await page.screenshot({ path: info.outputPath('player-walk.png') });
  expect(errors).toEqual([]);
});

test('mantles the 1 m course block and crouches under the 1.2 m ceiling', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  const result = await page.evaluate(() => {
    const g = window.__game!;
    const view = (): PlayerView => g.state().sections.player as PlayerView;
    // The course is 6 m south of the spawn; face south (heading 180).
    g.teleport(-3, 3.6);
    g.input([{ steps: 60, look: [3, 0] }]);
    g.step(60);
    const before = view();
    g.input([{ steps: 240, move: [0, 1] }]);
    let mantled = false;
    for (let i = 0; i < 240; i++) {
      g.step(1);
      if (view().stance === 'mantle') mantled = true;
    }
    const onTop = view();
    g.clearInput();

    // Crouch tunnel at x = 3: walk in crouched, let go of crouch under the slab.
    g.teleport(3, 4.5);
    g.step(20);
    g.input([{ steps: 150, move: [0, 1], hold: ['crouch'] }, { steps: 10 }]);
    g.step(160);
    const under = view();
    return { before, onTop, mantled, under };
  });
  expect(result.before.heading).toBeCloseTo(180, 3);
  expect(result.mantled).toBe(true);
  expect(result.onTop.pos[1]).toBeGreaterThan(result.before.pos[1] + 0.85);
  expect(result.onTop.grounded).toBe(true);
  expect(result.under.crouched).toBe(true);
  expect(result.under.pos[2]).toBeGreaterThan(6.5);
  expect(result.under.pos[2]).toBeLessThan(9);
  expect(errors).toEqual([]);
});

test('?debug shows the Player and Physics panels', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page, '&debug');
  const panel = page.getByTestId('debug-panel');
  await expect(panel).toBeVisible();
  for (const section of ['Player', 'Physics']) {
    await expect(panel.getByText(section, { exact: true }).first()).toBeVisible();
  }
  expect(errors).toEqual([]);
});
