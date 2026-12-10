/**
 * Player exposure modifiers read from mission flags (E-11c; ADR 0012 S-18, M12 section 7.5).
 * The mission script records the player's choices as flags (`setFlag`); the engine, not the
 * data, turns them into hit chance. A flag changes how scattered the NPC fire at the player
 * is: exposure `m` (chance of being hit, relative to the same man standing in the open) maps
 * to an aim spread of 1 / sqrt(m), since the chance of a ball landing on a man-sized target
 * falls with the square of the spread.
 *
 *   at-wall       x0.5  M12 N2 `wall`: the causeway wall halves one volley (rest, WT 6.1 row 22)
 *   flank-route   x1.5  M12 N1 `flank`: open meadow in sight of the guard's right
 *   rear-half     x0.5  M12 N1 `wait`: ten files behind Davis, outside the leading files'
 *                       aimed fire (G; the time cost is the 20 s timer in the data)
 *   ran           the N5 `run`: for 8 s from the flag the player counts as a mark on the
 *                 move (spread x2, as a walker already is) even where he stands, the file
 *                 having broken up around him
 *
 * Flags are polled, not pushed (`poll` every few steps), so the mission runtime needs no
 * engine hook; a flag already set when the system attaches or restores starts no window.
 */

export const EXPOSURE_FLAGS: Readonly<Record<string, number>> = {
  'at-wall': 0.5,
  'flank-route': 1.5,
  'rear-half': 0.5,
};

/** How long the `ran` flag keeps the player a moving mark, s (M12 7.5: about 8 s). */
export const RAN_SECONDS = 8;

export class PlayerExposure {
  /** Product of the active flags' multipliers (1 = none). */
  mult = 1;
  /** Seconds left of the `ran` window. */
  ranLeft = 0;
  /** Flags currently active (debug). */
  active: string[] = [];
  private ranSeen: boolean | null = null;

  /** Reads the flags (call every few steps). */
  poll(read: (flag: string) => unknown): void {
    let m = 1;
    const active: string[] = [];
    for (const [flag, k] of Object.entries(EXPOSURE_FLAGS)) {
      if (read(flag) === true) {
        m *= k;
        active.push(flag);
      }
    }
    this.mult = m;
    const ran = read('ran') === true;
    if (ran) active.push('ran');
    // First poll after attach or restore: take the flag as it stands, open no window.
    if (this.ranSeen === null) this.ranSeen = ran;
    else if (ran && !this.ranSeen) this.ranLeft = RAN_SECONDS;
    this.ranSeen = ran;
    this.active = active;
  }

  step(dt: number): void {
    if (this.ranLeft > 0) this.ranLeft = Math.max(0, this.ranLeft - dt);
  }

  /** Spread multiplier for a ball aimed at the player (1 / sqrt(exposure)). */
  get spread(): number {
    return 1 / Math.sqrt(this.mult);
  }

  /** True while the player counts as running (the `ran` window). */
  get running(): boolean {
    return this.ranLeft > 0;
  }

  /** A fresh read on the next poll (restore, stage change). */
  reset(): void {
    this.mult = 1;
    this.ranLeft = 0;
    this.active = [];
    this.ranSeen = null;
  }

  view(): { mult: number; spread: number; ranLeft: number; flags: string[] } {
    return {
      mult: Math.round(this.mult * 1000) / 1000,
      spread: Math.round(this.spread * 1000) / 1000,
      ranLeft: Math.round(this.ranLeft * 100) / 100,
      flags: [...this.active],
    };
  }
}
