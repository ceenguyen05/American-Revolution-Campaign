/**
 * Frame limiter for the requestAnimationFrame loop (E-21c). The browser calls back at the
 * display rate; with a cap below it, `skips(now)` says to let that callback go by. The next
 * allowed time moves by whole intervals, not from the last drawn frame, so a 75 Hz display
 * under a 60 fps cap still averages 60 (a limiter that compares against the last drawn frame
 * would fall to 37). A small slack keeps a 60 Hz display from dropping every callback that
 * arrives a hair early. Pure: no timers, no DOM.
 */

/** Callbacks may come this early (ms) and still draw. */
const SLACK_MS = 2;

export class FrameLimiter {
  private interval = 0;
  private next = 0;
  /** Callbacks let go by since creation (debug panel). */
  skipped = 0;

  /** The cap in frames per second; null or 0 removes it. */
  setCap(fps: number | null): void {
    this.interval = fps !== null && Number.isFinite(fps) && fps > 0 ? 1000 / fps : 0;
    this.next = 0;
  }

  get cap(): number | null {
    return this.interval > 0 ? Math.round(1000 / this.interval) : null;
  }

  /** True when this callback should not draw. */
  skips(nowMs: number): boolean {
    if (this.interval === 0) return false;
    if (nowMs + SLACK_MS < this.next) {
      this.skipped++;
      return true;
    }
    // Behind by more than a frame (a hitch, a hidden tab): start over from now.
    this.next =
      nowMs - this.next > this.interval ? nowMs + this.interval : this.next + this.interval;
    return false;
  }
}
