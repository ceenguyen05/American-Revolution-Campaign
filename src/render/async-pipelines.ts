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
  /**
   * Puts the original `getForRender` back. The deleted-program guard stays on this renderer's own
   * context: a compile poll that is still running when a lost device is torn down must keep
   * hitting it (restoring it made that poll throw on a null program, E-21).
   */
  uninstall(): void;
}

/** The slice of a WebGL2 context the deleted-program guard wraps. */
interface ProgramGl {
  deleteProgram(program: unknown): void;
  getProgramParameter(program: unknown, pname: number): unknown;
}

/** KHR_parallel_shader_compile's COMPLETION_STATUS_KHR: what three's compile poll asks for. */
const COMPLETION_STATUS = 0x91b1;

/** The slice of three's WebGL backend that finishes a parallel compile. */
interface CompletingBackend {
  get(pipeline: unknown): { programGPU?: unknown };
  _completeCompile?(renderObject: unknown, pipeline: unknown): void;
}

/**
 * three's WebGL compile poll (a requestAnimationFrame loop until COMPLETION_STATUS) cannot be cancelled,
 * and three releases a pipeline while it still polls (a render object rebuilt right after its first
 * build, a stage swap). The poll then never ended: its promise stayed pending, so the `compileAsync`
 * holding it never returned and the shadow warm-up always ran to its timeout (about a minute on a
 * Medium or High mission load). The guard answers "complete" for a program it saw deleted, without
 * asking GL, and skips the finishing step for the pipeline that no longer exists. A program still
 * compiling is deleted once it has finished: the browser answers a completion query later, and one
 * that lands after the delete raises a GL error. Returns the undo, or null when the renderer has no
 * WebGL2 context.
 */
export function guardDeletedPrograms(renderer: unknown): (() => void) | null {
  const backend = (renderer as { backend?: { gl?: ProgramGl } & Partial<CompletingBackend> } | null)
    ?.backend;
  const gl = backend?.gl;
  if (!gl || typeof gl.deleteProgram !== 'function' || typeof gl.getProgramParameter !== 'function')
    return null;
  const complete = backend._completeCompile;
  if (complete) {
    backend._completeCompile = function (
      this: CompletingBackend,
      renderObject: unknown,
      pipeline: unknown,
    ): void {
      // destroyPipeline() drops the backend data, program and all: nothing left to set up.
      if (!this.get(pipeline).programGPU) return;
      complete.call(this, renderObject, pipeline);
    };
  }
  const dead = new WeakSet<object>();
  const compiling = new WeakSet<object>();
  const del = gl.deleteProgram;
  const get = gl.getProgramParameter;
  const later = (fn: () => void): void => {
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(fn);
    else setTimeout(fn, 16);
  };
  const delWhenDone = (program: object): void => {
    // Anything but "still compiling" ends it: finished, or a lost context answering null.
    if (get.call(gl, program, COMPLETION_STATUS) === false) later(() => delWhenDone(program));
    else del.call(gl, program);
  };
  gl.deleteProgram = function (this: unknown, program: unknown): void {
    if (program && typeof program === 'object') {
      dead.add(program);
      if (compiling.has(program)) {
        later(() => delWhenDone(program));
        return;
      }
    }
    del.call(gl, program);
  };
  gl.getProgramParameter = function (this: unknown, program: unknown, pname: number): unknown {
    // No program at all (a failed createProgram leaves null): asking GL would throw a TypeError.
    // `gl.isProgram` is not asked: it is a synchronous round trip, inside a compile poll.
    if (!program || typeof program !== 'object' || dead.has(program))
      return pname === COMPLETION_STATUS ? true : null;
    const value = get.call(gl, program, pname);
    if (pname === COMPLETION_STATUS) {
      if (value === false) compiling.add(program);
      else compiling.delete(program);
    }
    return value;
  };
  return () => {
    gl.deleteProgram = del;
    gl.getProgramParameter = get;
    if (complete) backend._completeCompile = complete;
  };
}

function markSlowBuild(renderObject: unknown, ms: number): void {
  const o = renderObject as {
    object?: { name?: string; type?: string };
    material?: { name?: string; type?: string; isShadowPassMaterial?: boolean };
  };
  try {
    performance.mark('arc:slow-build', {
      detail: {
        ms: Math.round(ms),
        object: o.object?.name || o.object?.type || '?',
        material: o.material?.name || o.material?.type || '?',
        shadow: o.material?.isShadowPassMaterial === true,
      },
    });
  } catch {
    // No performance.mark with detail: nothing to report.
  }
}

export function installAsyncPipelines(renderer: unknown): AsyncPipelines | null {
  const pipelines = (renderer as { _pipelines?: Partial<PipelinesLike> } | null)?._pipelines;
  if (!pipelines || typeof pipelines.getForRender !== 'function') return null;
  const target = pipelines as PipelinesLike;
  guardDeletedPrograms(renderer);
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
      // The guard is not undone here (see above); only a caller of guardDeletedPrograms does that.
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
      // A build that long is a visible hitch: say which object it was (profiling reads `arc:` marks).
      if (ms > 1.5) markSlowBuild(renderObject, ms);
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
