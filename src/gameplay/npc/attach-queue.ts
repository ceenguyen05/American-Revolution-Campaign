/**
 * Pacing for the dressed crowd's attach queue (E-11d). Attaching 79 pool members in one go cost
 * 2.3 to 3.5 s of frames over 50 ms on an Intel UHD 620: a new man costs about 3 ms of clone
 * and compose work in script plus his first draw, and the shaders of a pool's materials take
 * 100 to 400 ms each to compile on the GPU thread. The crowd therefore attaches men through a
 * queue with a per-frame time budget, nearest and most visible first, and compiles each new
 * kind of man before any man of that kind is shown (npc-dressed.ts). This file is the pure
 * half: the tuning, the priority score and the frame pacer.
 */

export interface AttachTuning {
  /** Script ms a frame may spend making men in play (at least one man is made per frame). */
  budgetMs: number;
  /** The same while something waits on `whenReady()` (a loading screen is up). */
  drainBudgetMs: number;
  /** Hard cap on men made in one frame, whatever the budget. */
  maxPerFrame: number;
  /**
   * A previous frame longer than this means the GPU or the page is stalled (a shader compile):
   * in play no men are made this frame, so the stall is not stretched by more work.
   */
  hitchMs: number;
  /** Frames in a row the pacer may skip before it makes a man anyway (no starvation). */
  maxSkipFrames: number;
  /** Frames the queue must sit quiet (first draws done) before `whenReady()` resolves. */
  settleFrames: number;
  /** Compile a hidden stand-in of each new kind before showing it (off: show men at once). */
  prime: boolean;
  /** Distance multiplier for a man behind the player (the nearest in front come first). */
  behindFactor: number;
}

export const ATTACH_DEFAULTS: Readonly<AttachTuning> = {
  budgetMs: 3.5,
  drainBudgetMs: 14,
  maxPerFrame: 6,
  hitchMs: 40,
  maxSkipFrames: 3,
  settleFrames: 3,
  prime: true,
  behindFactor: 2.5,
};

/**
 * Queue priority of a man (smaller = sooner): his distance from the player, times
 * `behindFactor` when he is behind the player's view direction. `heading` is the mission
 * schema's (radians, 0 = north = -z, clockwise); undefined ranks by distance alone.
 */
export function attachScore(
  dx: number,
  dz: number,
  heading: number | undefined,
  behindFactor: number,
): number {
  const d = Math.hypot(dx, dz);
  if (heading === undefined || d < 1e-6) return d;
  // Forward is (sin h, -cos h) on the x / z plane.
  const along = (dx * Math.sin(heading) - dz * Math.cos(heading)) / d;
  return along < -0.3 ? d * behindFactor : d;
}

export interface PacerFrame {
  /** Script ms this frame may spend on making men. */
  budgetMs: number;
  /** True: make nobody this frame (a long frame is in progress). */
  skip: boolean;
  /** Wall ms since the previous frame (0 on the first). */
  frameMs: number;
}

/**
 * Turns the wall time between frames into a budget. While a loading screen waits (`draining`)
 * the budget is the generous one and frames are never skipped (they are long on purpose: that
 * is where the shaders compile); in play a long previous frame skips up to `maxSkipFrames`
 * frames in a row.
 */
export class FramePacer {
  private last = -1;
  private skipped = 0;
  /** Frames skipped for a long previous frame (debug). */
  skippedTotal = 0;

  constructor(private readonly tuning: AttachTuning) {}

  begin(now: number, draining: boolean): PacerFrame {
    const frameMs = this.last < 0 ? 0 : now - this.last;
    this.last = now;
    if (draining) {
      this.skipped = 0;
      return { budgetMs: this.tuning.drainBudgetMs, skip: false, frameMs };
    }
    if (frameMs > this.tuning.hitchMs && this.skipped < this.tuning.maxSkipFrames) {
      this.skipped++;
      this.skippedTotal++;
      return { budgetMs: this.tuning.budgetMs, skip: true, frameMs };
    }
    this.skipped = 0;
    return { budgetMs: this.tuning.budgetMs, skip: false, frameMs };
  }
}
