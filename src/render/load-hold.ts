/**
 * Frame hold behind the loading screen: at most one drawn frame per `intervalMs`, lifting itself
 * after `maxMs` so a missed release cannot leave the game at a few frames a second.
 */
export class LoadHold {
  private intervalMs = 0;
  private until = 0;
  private lastDraw = -Infinity;

  constructor(private readonly maxMs: number) {}

  set(intervalMs: number, now: number): void {
    this.intervalMs = Math.max(0, intervalMs);
    this.until = this.intervalMs > 0 ? now + this.maxMs : 0;
    this.lastDraw = -Infinity;
  }

  get active(): boolean {
    return this.intervalMs > 0;
  }

  /** True when the frame at `now` must be skipped. */
  skip(now: number): boolean {
    if (this.intervalMs <= 0) return false;
    if (now > this.until) {
      this.intervalMs = 0;
      return false;
    }
    if (now - this.lastDraw < this.intervalMs) return true;
    this.lastDraw = now;
    return false;
  }
}
