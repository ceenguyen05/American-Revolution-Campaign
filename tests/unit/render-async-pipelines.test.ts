import { describe, expect, it } from 'vitest';
import { guardDeletedPrograms, installAsyncPipelines } from '../../src/render/async-pipelines';

/** A stand-in for three's Pipelines: builds async when given a promise list, else at once. */
function fakeRenderer(parallel = true) {
  const calls: Array<'async' | 'sync' | 'compileAsync'> = [];
  const resolvers: Array<() => void> = [];
  const pipelines = {
    caches: new Map<string, unknown>(),
    getForRender(key: string, promises: Array<Promise<unknown>> | null = null) {
      if (this.caches.has(key)) return this.caches.get(key);
      const pipeline = { key };
      this.caches.set(key, pipeline);
      if (promises !== null && parallel) {
        promises.push(new Promise<void>((r) => resolvers.push(r)));
        calls.push(promises.length > 0 && resolvers.length > 0 ? 'async' : 'sync');
      } else calls.push('sync');
      return pipeline;
    },
  };
  return { renderer: { _pipelines: pipelines }, pipelines, calls, resolvers };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('async pipelines (E-12b)', () => {
  it('turns render-path builds into async ones and counts them', async () => {
    const f = fakeRenderer();
    const a = installAsyncPipelines(f.renderer)!;
    f.pipelines.getForRender('body');
    f.pipelines.getForRender('body'); // cached: nothing new
    expect(f.calls).toEqual(['async']);
    expect(a.started).toBe(1);
    expect(a.pending).toBe(1);
    expect(a.blocking).toBe(0);
    f.resolvers[0]!();
    await flush();
    expect(a.pending).toBe(0);
  });

  it('leaves compileAsync calls (with their own promise list) alone', () => {
    const f = fakeRenderer();
    const a = installAsyncPipelines(f.renderer)!;
    const own: Array<Promise<unknown>> = [];
    f.pipelines.getForRender('warm', own);
    expect(own).toHaveLength(1);
    expect(a.started).toBe(0);
  });

  it('builds synchronously when switched off, and counts it as blocking', () => {
    const f = fakeRenderer();
    const a = installAsyncPipelines(f.renderer)!;
    a.enabled = false;
    f.pipelines.getForRender('npc');
    expect(f.calls).toEqual(['sync']);
    expect(a.blocking).toBe(1);
    expect(a.started).toBe(0);
  });

  it('counts a build the backend could not do in parallel as blocking', () => {
    const f = fakeRenderer(false);
    const a = installAsyncPipelines(f.renderer)!;
    f.pipelines.getForRender('npc');
    expect(a.blocking).toBe(1);
    expect(a.started).toBe(0);
  });

  it('returns null without the internal, and uninstall restores the method', () => {
    expect(installAsyncPipelines({})).toBeNull();
    expect(installAsyncPipelines(null)).toBeNull();
    const f = fakeRenderer();
    const original = f.pipelines.getForRender;
    const a = installAsyncPipelines(f.renderer)!;
    expect(f.pipelines.getForRender).not.toBe(original);
    a.uninstall();
    expect(f.pipelines.getForRender).toBe(original);
  });
});

describe('deleted program guard', () => {
  it('answers for a deleted program without asking GL, and undoes itself', () => {
    const asked: unknown[] = [];
    const gl = {
      deleteProgram: (_p: unknown) => undefined,
      getProgramParameter: (p: unknown, _k: number) => {
        asked.push(p);
        return true;
      },
    };
    const undo = guardDeletedPrograms({ backend: { gl } })!;
    const live = {};
    const gone = {};
    expect(gl.getProgramParameter(live, 1)).toBe(true);
    gl.deleteProgram(gone);
    expect(gl.getProgramParameter(gone, 1)).toBeNull();
    expect(asked).toEqual([live]);
    undo();
    expect(gl.getProgramParameter(gone, 1)).toBe(true);
  });

  it('answers null for no program at all', () => {
    const asked: unknown[] = [];
    const gl = {
      deleteProgram() {},
      getProgramParameter(p: unknown, _pname?: number) {
        asked.push(p);
        return true;
      },
    };
    guardDeletedPrograms({ backend: { gl } });
    const live = {};
    expect(gl.getProgramParameter(live, 1)).toBe(true);
    expect(gl.getProgramParameter(undefined, 1)).toBeNull();
    expect(gl.getProgramParameter(null, 1)).toBeNull();
    expect(asked).toEqual([live]);
  });

  it('does nothing without a WebGL2 context', () => {
    expect(guardDeletedPrograms({ backend: {} })).toBeNull();
    expect(guardDeletedPrograms(null)).toBeNull();
  });
});
