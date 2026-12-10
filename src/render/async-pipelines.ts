/**
 * Non-blocking shader compiles for the render path (E-12b).
 *
 * three's renderer builds a missing render pipeline synchronously inside `render()`: on
 * WebGL2 that blocks on the program link, on WebGPU it waits on the pipeline at first use.
 * A skinned character added after the start-up compile stalled the test scene for 3 to 9 s
 * on the Intel UHD 620 baseline. With this hook installed, a pipeline the render path needs
 * is created the way `compileAsync()` creates it (WebGPU `createRenderPipelineAsync`,
 * WebGL2 `KHR_parallel_shader_compile` polling): the object is skipped until its shaders
 * are ready and then appears, while every other object keeps drawing. `compileAsync()`
 * (RenderSystem.compile) is still the way to have something ready before it is shown.
 *
 * It wraps `renderer._pipelines.getForRender`, an internal of three r187: if that is
 * missing (a later three), `installAsyncPipelines` returns null and rendering is unchanged.
 */

/** The slice of three's Pipelines class this hook relies on. */
interface PipelinesLike {
  caches?: Map<unknown, unknown>;
  getForRender(renderObject: unknown, promises?: Array<Promise<unknown>> | null): unknown;
}

export interface AsyncPipelines {
  /** Off: the render path compiles synchronously again (three's default). */
  enabled: boolean;
  /** Pipelines the render path started without blocking. */
  readonly started: number;
  /** Of those, still compiling. */
  readonly pending: number;
  /** Pipelines the render path built synchronously (hook off, or no parallel compile). */
  readonly blocking: number;
  /** Of `started`, those for the shadow pass (E-12c). */
  readonly shadowStarted: number;
  /** CPU ms spent inside the hook starting pipelines (node builds, program creation). */
  readonly buildMs: number;
  /** The longest single start, ms. */
  readonly maxBuildMs: number;
  /** Starts that took more than 8 ms (each one is a visible hitch on its own). */
  readonly slowBuilds: number;
  /** Zeroes the timing counters (buildMs, maxBuildMs, slowBuilds). */
  resetTimers(): void;
  /** Puts the original method back. */
  uninstall(): void;
}

export function installAsyncPipelines(renderer: unknown): AsyncPipelines | null {
  const pipelines = (renderer as { _pipelines?: Partial<PipelinesLike> } | null)?._pipelines;
  if (!pipelines || typeof pipelines.getForRender !== 'function') return null;
  const target = pipelines as PipelinesLike;
  const original = target.getForRender;
  const queued: Array<Promise<unknown>> = [];
  let started = 0;
  let pending = 0;
  let blocking = 0;
  let shadowStarted = 0;
  let buildMs = 0;
  let maxBuildMs = 0;
  let slowBuilds = 0;
  const settle = (): void => {
    pending--;
  };
  const state: AsyncPipelines = {
    enabled: true,
    get started() {
      return started;
    },
    get pending() {
      return pending;
    },
    get blocking() {
      return blocking;
    },
    get shadowStarted() {
      return shadowStarted;
    },
    get buildMs() {
      return buildMs;
    },
    get maxBuildMs() {
      return maxBuildMs;
    },
    get slowBuilds() {
      return slowBuilds;
    },
    resetTimers() {
      buildMs = 0;
      maxBuildMs = 0;
      slowBuilds = 0;
    },
    uninstall() {
      if (target.getForRender === wrapped) target.getForRender = original;
    },
  };
  // `promises` is non-null only inside compileAsync(); that path is left alone.
  const wrapped = function (
    this: PipelinesLike,
    renderObject: unknown,
    promises: Array<Promise<unknown>> | null = null,
  ): unknown {
    if (promises !== null) return original.call(this, renderObject, promises);
    const before = this.caches?.size ?? 0;
    const t0 = performance.now();
    const out = original.call(this, renderObject, state.enabled ? queued : null);
    const made = (this.caches?.size ?? 0) - before;
    if (made > 0) {
      const ms = performance.now() - t0;
      buildMs += ms;
      if (ms > maxBuildMs) maxBuildMs = ms;
      if (ms > 8) slowBuilds++;
    }
    if (made > queued.length) blocking += made - queued.length;
    if (queued.length > 0) {
      started += queued.length;
      pending += queued.length;
      if (
        (renderObject as { material?: { isShadowPassMaterial?: boolean } }).material
          ?.isShadowPassMaterial
      )
        shadowStarted += queued.length;
      for (const p of queued.splice(0)) void p.then(settle, settle);
    }
    return out;
  };
  target.getForRender = wrapped;
  return state;
}
