/**
 * Links the post chain in the background (E-19). compileAsync() covers the scene and particle
 * passes, not the post quads (occlusion, bloom, temporal resolve, sharpen), so the first frame
 * built those in one blocking go: 2 to 3 s on Medium, WebGL2, Intel UHD 620. One render with
 * non-blocking compiles (async-pipelines.ts) asks for all of them without drawing what is not
 * ready; the caller holds its frame loop until they are.
 *
 * Pure over injected hooks so a unit test drives it without a GPU.
 */

export type PostWarmOutcome = 'done' | 'timed-out' | 'cancelled' | 'failed';

export interface PostWarmHooks {
  /** The non-blocking compile hook: switched on here, then watched. */
  pipelines: { enabled: boolean; readonly pending: number };
  /** Draws the whole post chain once. */
  render(): void;
  /** True once the chain or its renderer is gone: stop waiting. */
  cancelled(): boolean;
  timeoutMs: number;
  /** Test seams. */
  now?: () => number;
  wait?: () => Promise<void>;
}

export async function warmPost(hooks: PostWarmHooks): Promise<PostWarmOutcome> {
  const now = hooks.now ?? (() => performance.now());
  const wait = hooks.wait ?? (() => new Promise<void>((done) => setTimeout(done, 16)));
  const t0 = now();
  hooks.pipelines.enabled = true;
  try {
    hooks.render();
  } catch {
    return 'failed';
  }
  while (hooks.pipelines.pending > 0) {
    if (now() - t0 >= hooks.timeoutMs) return 'timed-out';
    await wait();
    if (hooks.cancelled()) return 'cancelled';
  }
  return 'done';
}
