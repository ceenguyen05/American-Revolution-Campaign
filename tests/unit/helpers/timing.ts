/**
 * Wall-clock checks that stay stable when the machine is busy (E-12c).
 *
 * Background load only ever makes a run slower, never faster, so the fastest of a few
 * rounds is the honest estimate of the code's own cost. `bestOf` returns that minimum;
 * a test then compares it to a budget with the margin it always had. Pair it with an
 * explicit test timeout well above the quiet-machine duration.
 */

/** Runs `round` `rounds` times and returns the smallest value it produced. */
export function bestOf(rounds: number, round: () => number): number {
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i < rounds; i++) best = Math.min(best, round());
  return best;
}

/** Milliseconds `fn` takes to run once. */
export function timeMs(fn: () => void): number {
  const t0 = performance.now();
  fn();
  return performance.now() - t0;
}

/** Test timeout (ms) for a timing test: a quiet run is a second or two, a loaded one far more. */
export const TIMING_TIMEOUT_MS = 120_000;
