import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__game` declaration.
import type {} from '../../src/core/test-hook';

interface GraphicsState {
  status: string;
  preset: string;
  presetSource: string;
  backend: string;
  backendSource: string;
  forceScale: number | null;
  recommended: { preset: string; backend: string; extrapolated: boolean; reasons: string[] } | null;
  gpu: { class: string; name: string; rule: string } | null;
  caps: {
    webgpu: { vendor: string; architecture: string; fallback: boolean } | null;
    webgl2: { renderer: string; maxTexture: number; floatTargets: boolean } | null;
    wasmSimd: boolean;
    cpuCores: number | null;
    browser: { name: string; major: number | null };
    probeMs: number;
  } | null;
  requirements: string[];
}

const PRESETS = ['low', 'medium', 'high', 'ultra'];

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

async function graphicsState(page: Page, query: string): Promise<GraphicsState> {
  await page.goto(`/?test=1${query}`);
  await page.waitForFunction(() => window.__game !== undefined);
  await page.evaluate(() => window.__game!.ready());
  return page.evaluate(() => window.__game!.state().sections.graphics as GraphicsState);
}

test('a headless run detects capabilities and reports a preset', async ({ page }, info) => {
  const errors = watchErrors(page);
  const g = await graphicsState(page, '');
  console.log(`GRAPHICS: ${JSON.stringify(g)}`);
  info.annotations.push({ type: 'graphics', description: JSON.stringify(g) });
  expect(g.status).toBe('ready');
  expect(PRESETS).toContain(g.preset);
  expect(g.presetSource).toBe('detected');
  expect(['webgl2', 'webgpu']).toContain(g.backend);
  expect(g.recommended?.preset).toBe(g.preset);
  expect(g.gpu?.name.length).toBeGreaterThan(0);
  expect(g.caps?.wasmSimd).toBe(true);
  expect(g.caps?.webgl2 ?? g.caps?.webgpu).not.toBeNull();
  expect(g.requirements.filter((r) => r.startsWith('fatal:'))).toEqual([]);
  expect(errors).toEqual([]);
});

test('?preset= and ?renderer= override detection', async ({ page }) => {
  const g = await graphicsState(page, '&preset=medium&renderer=webgl2');
  expect(g).toMatchObject({
    preset: 'medium',
    presetSource: 'url',
    backend: 'webgl2',
    backendSource: 'url',
  });
});

test('the test scene renders with the detected preset and backend', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?scene=test&test=1');
  await page.waitForFunction(() => window.__game !== undefined);
  await page.evaluate(() => window.__game!.ready());
  await page.waitForFunction(
    () =>
      ((window.__game!.state().sections.render as { framesRendered: number })?.framesRendered ??
        0) > 3,
    null,
    { timeout: 45_000 },
  );
  const { graphics, render } = await page.evaluate(() => {
    const s = window.__game!.state().sections;
    return {
      graphics: s.graphics as GraphicsState,
      render: s.render as { preset: string; backend: string; scale: number; status: string },
    };
  });
  expect(render.status).toBe('running');
  expect(render.preset).toBe(graphics.preset);
  expect(render.backend).toBe(graphics.backend);
  if (graphics.forceScale !== null) expect(render.scale).toBe(graphics.forceScale);
  expect(errors).toEqual([]);
});

test('outside test mode the detection is saved for the next launch', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  const key = 'american-revolution-campaign:graphics';
  await page.waitForFunction((k) => localStorage.getItem(k) !== null, key);
  const saved = await page.evaluate(
    (k) =>
      JSON.parse(localStorage.getItem(k)!) as { preset: unknown; detected: { preset: string } },
    key,
  );
  expect(saved.preset).toBeNull();
  expect(PRESETS).toContain(saved.detected.preset);
  expect(errors).toEqual([]);
});
