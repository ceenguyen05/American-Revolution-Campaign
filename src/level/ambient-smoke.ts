/**
 * Ambient smoke emitters (cooking fires, chimneys, a burning house): a slow plume made of the
 * musket's own puff simulation and draw (`SmokeField`, `SmokeView`) but a separate field, so it
 * never joins the NPCs' sight lines or the musket's smoke-bank penalty, and its own puff budget.
 *
 * The simulation (`AmbientSmoke`) is pure; `attachAmbientSmoke` builds the view on the level's
 * scene and steps it from a frame system. On Low the view draws into the half-resolution layer
 * with one blob per puff (the preset's smoke look).
 */
import { Rng } from '../core/rng';
import { SmokeField, type SmokeTuning } from '../gameplay/weapons/smoke';

/** One plume's source. */
export interface SmokeEmitter {
  x: number;
  z: number;
  /** Height above the ground, m (a chimney top; default 0.6, a fire's flames). */
  y?: number;
  /** Puffs a second (default 0.35; the 1.5 m muzzle growth is cut to a slim column). */
  rate?: number;
}

/** A thin warm plume: slower growth, a real rise, long life, low opacity. */
export const AMBIENT_SMOKE_TUNING: Partial<SmokeTuning> = {
  growth: 0.55,
  maxRadius: 2.6,
  jetDistance: 0,
  rise: 0.7,
  lifeWindy: [9, 14],
  lifeStill: [12, 18],
  lifeRain: [5, 8],
  maxPuffs: 28,
  opacity: 0.34,
};

export class AmbientSmoke {
  readonly field: SmokeField;
  private readonly acc: number[];
  private readonly ys: number[];
  spawned = 0;

  constructor(
    readonly emitters: readonly SmokeEmitter[],
    groundAt: (x: number, z: number) => number,
    rng: Rng = new Rng('ambient-smoke'),
    /** Puffs the plume budget keeps at once: Low halves it. */
    maxPuffs = AMBIENT_SMOKE_TUNING.maxPuffs ?? 28,
  ) {
    this.field = new SmokeField(rng, { ...AMBIENT_SMOKE_TUNING, maxPuffs });
    this.field.windX = 0.7;
    this.field.windZ = 0.25;
    this.acc = emitters.map((_, i) => (i * 0.37) % 1);
    this.ys = emitters.map((e) => groundAt(e.x, e.z) + (e.y ?? 0.6));
  }

  /** Advances the plumes by `dt` seconds of play time. */
  step(dt: number): void {
    for (let i = 0; i < this.emitters.length; i++) {
      const e = this.emitters[i]!;
      this.acc[i]! += dt * (e.rate ?? 0.35);
      while (this.acc[i]! >= 1) {
        this.acc[i]! -= 1;
        this.field.spawn('muzzle', { x: e.x, y: this.ys[i]!, z: e.z });
        this.spawned++;
      }
    }
    this.field.step(dt);
  }

  get puffs(): number {
    return this.field.puffs.length;
  }
}
