/**
 * E-19: the post chain links in the background while the frame loop holds. Fake pipelines
 * stand in for the GPU: the render asks for programs, a wait finishes them.
 */
import { describe, expect, it } from 'vitest';
import { warmPost, type PostWarmHooks } from '../../src/render/post-warm';
import { RenderSystem } from '../../src/render/render-system';

function fake(opts: { stuck?: boolean; cancelAfter?: number } = {}) {
  const pipelines = { enabled: false, pending: 0 };
  let renders = 0;
  let waits = 0;
  let clock = 0;
  const hooks: PostWarmHooks = {
    pipelines,
    render: () => {
      renders++;
      pipelines.pending += 9;
    },
    cancelled: () => opts.cancelAfter !== undefined && waits >= opts.cancelAfter,
    timeoutMs: 100,
    now: () => clock,
    wait: () => {
      waits++;
      clock += 16;
      if (!opts.stuck) pipelines.pending -= 3;
      return Promise.resolve();
    },
  };
  return { hooks, pipelines, renders: () => renders, waits: () => waits };
}

describe('background link of the post chain', () => {
  it('renders once with non-blocking compiles and waits for every program', async () => {
    const f = fake();
    expect(await warmPost(f.hooks)).toBe('done');
    expect(f.pipelines.enabled).toBe(true);
    expect(f.renders()).toBe(1);
    expect(f.waits()).toBe(3);
  });

  it('gives up on a program that never links, on a replaced chain and on a render that throws', async () => {
    expect(await warmPost(fake({ stuck: true }).hooks)).toBe('timed-out');
    expect(await warmPost(fake({ stuck: true, cancelAfter: 2 }).hooks)).toBe('cancelled');
    const broken = fake();
    broken.hooks.render = () => {
      throw new Error('context lost');
    };
    expect(await warmPost(broken.hooks)).toBe('failed');
  });

  it('draws no frame while the chain is linking', () => {
    let reached = 0;
    const self = {
      status: 'running',
      renderer: {},
      post: {},
      postWarm: Promise.resolve(),
      loadHold: { skip: () => (reached++, true) },
    };
    const frame = (RenderSystem.prototype as unknown as { frame(this: unknown, t: unknown): void })
      .frame;
    frame.call(self, {});
    expect(reached).toBe(0);
    frame.call({ ...self, postWarm: null }, {});
    expect(reached).toBe(1);
  });
});
