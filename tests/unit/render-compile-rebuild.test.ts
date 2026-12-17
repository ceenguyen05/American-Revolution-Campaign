/**
 * E-17: the post chain can be rebuilt (a setting changed) while `compile()` waits on the scene
 * pass. The old particle pass is disposed by then and must not be compiled, which would
 * allocate its target again.
 */
import { describe, expect, it } from 'vitest';
import { RenderSystem } from '../../src/render/render-system';

const compileNow = (self: unknown): Promise<void> =>
  (
    RenderSystem.prototype as unknown as { compileNow(this: unknown): Promise<void> }
  ).compileNow.call(self);

async function compiled(rebuild: boolean): Promise<string[]> {
  const done: string[] = [];
  const self = {
    renderer: {},
    post: null as unknown,
    status: 'loading',
    settleShadowPass: () => Promise.resolve(),
  };
  const chain = (name: string, during: () => void = () => undefined) => ({
    scenePass: {
      compileAsync: () => {
        done.push(`${name} scene`);
        during();
        return Promise.resolve();
      },
    },
    particlePass: {
      compileAsync: () => {
        done.push(`${name} particles`);
        return Promise.resolve();
      },
    },
  });
  self.post = chain('old', () => {
    if (rebuild) self.post = chain('new');
  });
  await compileNow(self);
  return done;
}

describe('compile across a post chain rebuild', () => {
  it('compiles both passes of a chain that stays, and only the scene pass of one replaced', async () => {
    expect(await compiled(false)).toEqual(['old scene', 'old particles']);
    expect(await compiled(true)).toEqual(['old scene']);
  });
});
