import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__game` declaration.
import type {} from '../../src/core/test-hook';

// E-15: the skin material on the hero in the test scene, on both backends; rebuild on a
// preset change, the debug switches, and (PW_GPU=1) Low frame rate with the skin on and off.

interface SkinState {
  enabled: boolean;
  view: 'lit' | 'mask';
  preset: string;
  wantedTier: string | null;
  tier: string | null;
  fellBack: boolean;
  targets: number;
  meshes: number;
  rebuilds: number;
  loadMs: number;
  error: string | null;
  wearing: Record<string, number>;
}

interface RenderState {
  backend: 'webgpu' | 'webgl2' | null;
  framesRendered: number;
  rendererErrors: number;
  drawCalls: number;
  triangles: number;
  internal: string | null;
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

const skin = (page: Page): Promise<SkinState | undefined> =>
  page.evaluate(() => window.__game!.state().sections.skin as SkinState | undefined);
const render = (page: Page): Promise<RenderState> =>
  page.evaluate(() => window.__game!.state().sections.render as RenderState);

/** Opens the test scene and waits until the hero wears the skin and frames are drawing. */
async function open(page: Page, query: string): Promise<SkinState> {
  await page.goto(`/?scene=test&test=1&${query}`);
  await page.waitForFunction(() => window.__game !== undefined);
  await page.evaluate(() => window.__game!.ready());
  await page.waitForFunction(
    () => ((window.__game!.state().sections.skin as SkinState | undefined)?.meshes ?? 0) > 0,
    null,
    { timeout: 60_000 },
  );
  await frames(page, 10);
  return (await skin(page))!;
}

/** Waits for `n` more rendered frames. */
async function frames(page: Page, n: number): Promise<void> {
  const f0 = (await render(page)).framesRendered;
  await page.waitForFunction(
    (target) => (window.__game!.state().sections.render as RenderState).framesRendered >= target,
    f0 + n,
    { timeout: 30_000 },
  );
}

const command = (page: Page, key: string, value: unknown): Promise<SkinState> =>
  page.evaluate(([k, v]) => window.__game!.command('skin', k, v) as Promise<SkinState>, [
    key,
    value,
  ] as const);

/** Fixed camera 0.8 m north of the hero's face, looking south at it. */
const FACE_CAM = 'cam=0,1.6,-0.8,180,-2';

for (const requested of ['webgl2', 'webgpu'] as const) {
  test(`skin on the hero, ${requested}: switches and preset rebuild`, async ({ page }, info) => {
    test.slow(); // heavy: a busy machine (parallel runs) needs the longer timeout
    const errors = watchErrors(page);
    let s = await open(page, `preset=low&renderer=${requested}&${FACE_CAM}`);
    const backend = (await render(page)).backend;
    info.annotations.push({ type: 'backend', description: String(backend) });
    expect(s.preset).toBe('low');
    expect(s.wantedTier).toBe('512');
    expect(s.tier).toBe('512');
    expect(s.enabled).toBe(true);
    expect(s.wearing['low:lit']).toBeGreaterThan(0);
    expect(s.wearing.gltf ?? 0).toBe(0);
    await page.screenshot({ path: info.outputPath(`face-low-${requested}.png`) });

    s = await command(page, 'view', 'mask');
    expect(s.wearing['low:mask']).toBeGreaterThan(0);
    await frames(page, 5);
    await page.screenshot({ path: info.outputPath(`face-mask-${requested}.png`) });

    await command(page, 'view', 'lit');
    s = await command(page, 'enabled', false);
    expect(s.wearing.gltf).toBeGreaterThan(0);
    expect(s.wearing['low:lit'] ?? 0).toBe(0);
    await frames(page, 5);
    await page.screenshot({ path: info.outputPath(`face-off-${requested}.png`) });
    await command(page, 'enabled', true);

    s = await command(page, 'preset', 'high');
    expect(s.preset).toBe('high');
    expect(s.tier).toBe('2k');
    expect(Object.keys(s.wearing)).toEqual(['high:lit']);
    await frames(page, 10);
    await page.screenshot({ path: info.outputPath(`face-high-${requested}.png`) });

    expect((await render(page)).rendererErrors).toBe(0);
    expect((await skin(page))!.error).toBeNull();
    expect(errors).toEqual([]);
  });
}

test('first-person body keeps the skin through a preset rebuild', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page, 'preset=low&renderer=webgl2');
  // Template + the player body, once the shader warm-up copy is gone again.
  await page.waitForFunction(
    () => (window.__game!.state().sections.skin as SkinState).targets === 2,
    null,
    { timeout: 60_000 },
  );
  let s = (await skin(page))!;
  const low = s.wearing['low:lit']!;
  expect(low).toBeGreaterThan(0);
  s = await command(page, 'preset', 'medium');
  expect(s.tier).toBe('1k');
  // Every skin mesh, the first-person body copy included, moved to the new preset.
  expect(s.wearing).toEqual({ 'medium:lit': low });
  await frames(page, 10);
  expect((await render(page)).rendererErrors).toBe(0);
  expect(errors).toEqual([]);
});

// Real-GPU frame rate on the baseline laptop: PW_GPU=1 only (off-screen headed window).
test.describe('skin Low frame rate (PW_GPU=1)', () => {
  test.skip(process.env.PW_GPU !== '1', 'needs the hardware GPU (PW_GPU=1)');
  test.setTimeout(180_000);

  const sample = async (page: Page): Promise<Record<string, unknown>> =>
    page.evaluate(async () => {
      const read = (): RenderState => window.__game!.state().sections.render as RenderState;
      const f0 = read().framesRendered;
      const t0 = performance.now();
      await new Promise((r) => setTimeout(r, 6000));
      const r = read();
      const seconds = (performance.now() - t0) / 1000;
      return {
        fps: Math.round(((r.framesRendered - f0) / seconds) * 10) / 10,
        backend: r.backend,
        internal: r.internal,
        drawCalls: r.drawCalls,
        triangles: r.triangles,
      };
    });

  for (const requested of ['webgl2', 'webgpu'] as const) {
    for (const [name, query] of [
      ['face close-up', FACE_CAM],
      ['first person + 40 NPCs', 'animnpcs=40'],
    ] as const) {
      test(`Low ${requested}, ${name}: skin on vs off`, async ({ page }, info) => {
        const errors = watchErrors(page);
        await open(page, `preset=low&renderer=${requested}&autostep=1&${query}`);
        await page.waitForTimeout(3000); // warm-up
        const on = await sample(page);
        await command(page, 'enabled', false);
        await page.waitForTimeout(2000);
        const off = await sample(page);
        await command(page, 'enabled', true);
        await page.waitForTimeout(2000);
        const on2 = await sample(page);
        const line = JSON.stringify({ requested, name, on, off, on2 });
        info.annotations.push({ type: 'perf', description: line });
        console.log(`SKIN-FPS ${line}`);
        expect(on.fps as number).toBeGreaterThanOrEqual(30);
        expect(on2.fps as number).toBeGreaterThanOrEqual(30);
        expect(errors).toEqual([]);
      });
    }
  }
});
