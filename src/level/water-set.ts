/**
 * The level's movable water: the main plane and the local bodies (M4's trench and run), moved
 * together by the mission's `setWater` action. Levels are absolute surface heights in metres.
 *
 * `set(level, seconds, body?)` targets the body with that id; without one it moves the main plane
 * if the layout has one, else every local body. A ramp lerps each target from where it stood when
 * the ramp began. Pure over a `WaterHandle`, so it is tested without a renderer.
 */
export interface WaterHandle {
  readonly level: number;
  setLevel(level: number): void;
}

interface Item {
  id: string | undefined;
  main: boolean;
  water: WaterHandle;
  /** Where it stood when the current ramp began. */
  from: number;
}

export interface WaterSetSave {
  levels: number[];
  ramp: { to: number; left: number; total: number; targets: number[] };
}

export class WaterSet {
  private readonly items: Item[] = [];
  private to = 0;
  private left = 0;
  private total = 0;
  private targets: Item[] = [];

  add(water: WaterHandle, opts: { id?: string; main?: boolean } = {}): void {
    this.items.push({ id: opts.id, main: opts.main === true, water, from: water.level });
  }

  get size(): number {
    return this.items.length;
  }

  /** The surface heights now, in the order added. */
  levels(): number[] {
    return this.items.map((i) => i.water.level);
  }

  /** The items a `set` without or with a body id moves. */
  private pick(body?: string): Item[] {
    if (body !== undefined) return this.items.filter((i) => i.id === body);
    const main = this.items.filter((i) => i.main);
    return main.length > 0 ? main : this.items.filter((i) => !i.main);
  }

  /** Moves the targets to `level` over `seconds` (at once when 0). Returns how many it moves. */
  set(level: number, seconds: number, body?: string): number {
    const targets = this.pick(body);
    if (targets.length === 0) return 0;
    if (!(seconds > 0)) {
      for (const t of targets) t.water.setLevel(level);
      if (this.targets.some((t) => targets.includes(t))) this.left = 0;
      return targets.length;
    }
    for (const t of targets) t.from = t.water.level;
    this.targets = targets;
    this.to = level;
    this.total = this.left = seconds;
    return targets.length;
  }

  /** Whether a ramp is under way. */
  get moving(): boolean {
    return this.left > 0;
  }

  step(dt: number): void {
    if (this.left <= 0) return;
    this.left = Math.max(0, this.left - dt);
    const k = 1 - this.left / this.total;
    for (const t of this.targets) t.water.setLevel(t.from + (this.to - t.from) * k);
  }

  capture(): WaterSetSave {
    return {
      levels: this.levels(),
      ramp: {
        to: this.to,
        left: this.left,
        total: this.total,
        targets: this.targets.map((t) => this.items.indexOf(t)),
      },
    };
  }

  restore(save: WaterSetSave): void {
    save.levels.forEach((l, i) => this.items[i]?.water.setLevel(l));
    this.to = save.ramp.to;
    this.left = save.ramp.left;
    this.total = save.ramp.total;
    this.targets = save.ramp.targets.map((i) => this.items[i]).filter((i): i is Item => !!i);
    // A ramp resumes from the level it had reached, so each target's start is its current one
    // minus the share already done: recover it from the saved fraction.
    const k = this.total > 0 ? 1 - this.left / this.total : 1;
    for (const t of this.targets)
      t.from = k < 1 ? (t.water.level - this.to * k) / (1 - k) : t.water.level;
  }
}
