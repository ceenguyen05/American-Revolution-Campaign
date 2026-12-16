import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__game` declaration.
import type {} from '../../src/core/test-hook';

interface RenderState {
  status: string;
  backend: 'webgpu' | 'webgl2' | null;
  preset: string;
  features: string[];
  scale: number;
  internal: string | null;
  drawCalls: number;
  triangles: number;
  framesRendered: number;
  rendererErrors: number;
  deviceLosses: number;
  terrain?: { nodes: number; draws: number; triangles: number; perLevel: number[] };
}

/** Console errors, page errors and failed requests (any of them fails the test). */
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

async function openScene(page: Page, query: string): Promise<RenderState> {
  await page.goto(`/?scene=test&test=1&${query}`);
  await page.waitForFunction(() => window.__game !== undefined);
  await page.evaluate(() => window.__game!.ready());
  await page.waitForFunction(
    () =>
      ((window.__game!.state().sections.render as { framesRendered: number })?.framesRendered ??
        0) > 5,
    null,
    { timeout: 45_000 },
  );
  return renderState(page);
}

function renderState(page: Page): Promise<RenderState> {
  return page.evaluate(() => window.__game!.state().sections.render as RenderState);
}

for (const requested of ['webgl2', 'webgpu'] as const) {
  test(`Low test scene renders on ${requested}`, async ({ page }, info) => {
    const errors = watchErrors(page);
    const s = await openScene(page, `preset=low&renderer=${requested}`);
    console.log(`LOW ${requested}: got ${s.backend}, ${s.drawCalls} draws, ${s.triangles} tris`);
    if (s.backend !== requested) {
      info.annotations.push({
        type: 'note',
        description: `${requested} unavailable in this browser run; three fell back to ${s.backend}`,
      });
    }
    expect(s.status).toBe('running');
    expect(s.preset).toBe('low');
    // E-12a: Low composites the half-resolution particle layer (smoke) before tone mapping.
    expect(s.features).toEqual(['particles', 'agx', 'grade', 'condition', 'fxaa']);
    expect(s.scale).toBe(0.75);
    expect(s.internal).toBe('960x540'); // 1280x720 viewport x 0.75
    expect(s.drawCalls).toBeGreaterThan(50);
    expect(s.drawCalls).toBeLessThanOrEqual(400); // Low budget (ADR 0005 §4)
    expect(s.rendererErrors).toBe(0);
    // CDLOD terrain (E-04): one instanced draw plus its shadow pass, 40-120 nodes at eye height.
    expect(s.terrain).toBeDefined();
    expect(s.terrain!.draws).toBe(2);
    expect(s.terrain!.nodes).toBeGreaterThanOrEqual(40);
    expect(s.terrain!.nodes).toBeLessThanOrEqual(120);
    expect(s.terrain!.perLevel[0]).toBeGreaterThan(0);
    expect(s.terrain!.triangles).toBeLessThan(s.triangles);

    const shot = await page.screenshot({ path: info.outputPath(`low-${requested}.png`) });
    // A blank or single-colour frame compresses to a few KB; a rendered scene is far larger.
    expect(shot.byteLength).toBeGreaterThan(20_000);
    expect(errors).toEqual([]);
  });
}

test('recovers from a lost WebGL context', async ({ page }) => {
  const errors = watchErrors(page);
  const s = await openScene(page, 'preset=low&renderer=webgl2');
  expect(s.backend).toBe('webgl2');
  await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="game-canvas"]')!;
    canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext();
  });
  await page.waitForFunction(() => {
    const r = window.__game!.state().sections.render as RenderState;
    return r.deviceLosses === 1 && r.status === 'running';
  });
  const before = (await renderState(page)).framesRendered;
  await page.waitForFunction(
    (n) => (window.__game!.state().sections.render as RenderState).framesRendered > n + 5,
    before,
  );
  await expect(page.locator('[data-testid="game-canvas"]')).toHaveCount(1);
  // Our own warning about the loss is expected; nothing else may error.
  expect(errors.filter((e) => !e.includes('graphics device lost'))).toEqual([]);
});

test('terrain LOD view from above renders', async ({ page }, info) => {
  const errors = watchErrors(page);
  const s = await openScene(
    page,
    'preset=low&renderer=webgl2&props=0&lod=1&fog=0&cam=0,120,60,0,-35',
  );
  // From 120 m up nothing needs full detail; levels 1-3 cover the view.
  expect(s.terrain!.perLevel[0]).toBe(0);
  expect(s.terrain!.nodes).toBeGreaterThan(0);
  const shot = await page.screenshot({ path: info.outputPath('terrain-lod.png') });
  expect(shot.byteLength).toBeGreaterThan(20_000);
  expect(errors).toEqual([]);
});

test('Medium builds GTAO, bloom and TRAA without errors', async ({ page }, info) => {
  const errors = watchErrors(page);
  const s = await openScene(page, 'preset=medium&renderer=webgl2');
  expect(s.features).toEqual(['gtao', 'bloom', 'traa', 'agx', 'grade', 'condition', 'sharpen']);
  expect(s.rendererErrors).toBe(0);
  await page.screenshot({ path: info.outputPath('medium-webgl2.png') });
  expect(errors).toEqual([]);
});

// High and Ultra: the same stack with temporal upscaling (TAAU) in place of TRAA.
for (const preset of ['high', 'ultra'] as const) {
  test(`${preset[0]!.toUpperCase()}${preset.slice(1)} builds GTAO, bloom and TAAU without errors`, async ({
    page,
  }, info) => {
    const errors = watchErrors(page);
    const s = await openScene(page, `preset=${preset}&renderer=webgl2`);
    expect(s.preset).toBe(preset);
    expect(s.features).toEqual(['gtao', 'bloom', 'taau', 'agx', 'grade', 'condition', 'sharpen']);
    expect(s.rendererErrors).toBe(0);
    await page.screenshot({ path: info.outputPath(`${preset}-webgl2.png`) });
    expect(errors).toEqual([]);
  });
}

// Real-GPU frame rate on the baseline laptop: PW_GPU=1 only (off-screen headed window).
test.describe('Low frame rate (PW_GPU=1)', () => {
  test.skip(process.env.PW_GPU !== '1', 'needs the hardware GPU (PW_GPU=1)');
  for (const requested of ['webgl2', 'webgpu'] as const) {
    test(`Low fps on ${requested}`, async ({ page }, info) => {
      const errors = watchErrors(page);
      await openScene(page, `preset=low&renderer=${requested}&autostep=1`);
      await page.waitForTimeout(3000); // warm-up
      const sample = await page.evaluate(async () => {
        const read = (): number =>
          (window.__game!.state().sections.render as RenderState).framesRendered;
        const f0 = read();
        const t0 = performance.now();
        await new Promise((r) => setTimeout(r, 6000));
        const frames = read() - f0;
        const seconds = (performance.now() - t0) / 1000;
        const r = window.__game!.state().sections.render as RenderState;
        return {
          fps: Math.round((frames / seconds) * 10) / 10,
          backend: r.backend,
          internal: r.internal,
          drawCalls: r.drawCalls,
          triangles: r.triangles,
          terrain: r.terrain,
        };
      });
      info.annotations.push({ type: 'perf', description: JSON.stringify(sample) });
      console.log(`LOW-FPS ${requested}: ${JSON.stringify(sample)}`);
      expect(sample.fps).toBeGreaterThanOrEqual(30);
      expect(errors).toEqual([]);
    });
  }
});
