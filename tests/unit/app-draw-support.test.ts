import { describe, expect, it } from 'vitest';
import { canDraw } from '../../src/app/draw-support';
import {
  CANNOT_DRAW_HINT,
  CANNOT_DRAW_TEXT,
  CANNOT_DRAW_TITLE,
} from '../../src/ui/front/start-failed';

/** A page whose canvas gives, or refuses, a WebGL2 context. */
const page = (webgl2: boolean): Document =>
  ({
    createElement: () => ({
      getContext: () =>
        webgl2 ? { getParameter: () => 'renderer', getExtension: () => null } : null,
    }),
  }) as unknown as Document;
const nav = (adapter: boolean) => ({
  gpu: { requestAdapter: () => Promise.resolve(adapter ? {} : null) },
});

describe('canDraw', () => {
  it('is true with WebGL2, whatever the backend', async () => {
    for (const backend of ['auto', 'webgl2', 'webgpu'] as const) {
      expect(await canDraw(backend, page(true), {})).toBe(true);
    }
  });

  it('is false without WebGL2 and without a WebGPU adapter', async () => {
    expect(await canDraw('auto', page(false), {})).toBe(false);
    expect(await canDraw('auto', page(false), nav(false))).toBe(false);
  });

  it('accepts a WebGPU adapter unless the backend is fixed to WebGL2', async () => {
    expect(await canDraw('auto', page(false), nav(true))).toBe(true);
    expect(await canDraw('webgpu', page(false), nav(true))).toBe(true);
    expect(await canDraw('webgl2', page(false), nav(true))).toBe(false);
  });
});

describe('the cannot-draw notice', () => {
  it('says plainly what to do, with no product names', () => {
    const all = `${CANNOT_DRAW_TITLE} ${CANNOT_DRAW_TEXT} ${CANNOT_DRAW_HINT}`;
    expect(all).toMatch(/cannot draw the game/);
    expect(all).toMatch(/another browser/);
    expect(all).not.toMatch(/chrome|firefox|safari|edge|nvidia|webgl|webgpu/i);
  });
});
