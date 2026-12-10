/**
 * Bounded shader compile (E-24). `RenderSystem.compile()` backs loading steps, so it must
 * always come back: a driver that compiles slowly, a compile that never answers (seen when a
 * mesh it covers is also drawn by the frame loop) or a rejection from a lost device may not
 * hang the loading screen. Objects are drawn once their shaders are ready either way
 * (async-pipelines.ts), so giving up costs a few frames of late pop-in, never a hang.
 *
 * Pure over injected timers so a unit test drives it without a GPU.
 */

/** How a bounded compile ended. */
export type CompileOutcome = 'done' | 'timed-out' | 'failed';

export interface CompileGuardOptions {
  /** Longest the caller waits, ms (queue wait included). */
  timeoutMs: number;
  /** Test seam: the timer. */
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

/**
 * Waits for `run`, at most `timeoutMs`. Never rejects. A run that is still pending when the
 * wait ends is left to finish on its own; its late result or error is swallowed.
 */
export async function guardCompile(
  run: Promise<void>,
  options: CompileGuardOptions,
): Promise<{ outcome: CompileOutcome; error?: unknown }> {
  const setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer =
    options.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  let handle: unknown = null;
  const timeout = new Promise<'timeout'>((resolve) => {
    handle = setTimer(() => resolve('timeout'), Math.max(0, options.timeoutMs));
  });
  const settled = run.then(
    (): { outcome: CompileOutcome; error?: unknown } => ({ outcome: 'done' }),
    (error: unknown) => ({ outcome: 'failed' as const, error }),
  );
  try {
    const first = await Promise.race([settled, timeout]);
    if (first === 'timeout') return { outcome: 'timed-out' };
    return first;
  } finally {
    clearTimer(handle);
  }
}
