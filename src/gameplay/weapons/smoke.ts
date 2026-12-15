/**
 * Black-powder smoke (E-07), simulation only: puffs that grow, drift with the wind and
 * linger (weapons-and-tactics.md 5.2). The renderer (smoke-render.ts) draws them; NPC
 * sight (E-11) asks `lineVisibility(a, b)` how much smoke lies between two points, and the
 * musket asks `densityAt(muzzle)` for the row 22 "firing in a smoke bank" cone penalty.
 *
 * 5.2 values (G): a muzzle puff is about 1.5 m in radius at 1 s and 3 m at 4 s
 * (r = 1.5 sqrt(t), capped), white to grey, and lives 20 to 40 s in a 1 to 2 m/s wind,
 * 60 to 90 s in still damp air, 10 to 15 s in rain. A pan flash leaves a 0.3 m puff.
 */
import type { Rng } from '../../core/rng';
import type { Weather } from '../../missions/schema';
import type { Vec3Like } from './ballistics';

/** `cannon` (E-19): a field piece's bank, radius about 3 m at 1 s, 6 to 8 m high within the half minute. */
export type PuffKind = 'muzzle' | 'pan' | 'cannon';

export interface Puff {
  x: number;
  y: number;
  z: number;
  /** Direction the jet travels (muzzle puffs), unit. */
  dx: number;
  dy: number;
  dz: number;
  /** Where it started; the jet offset is added along d. */
  ox: number;
  oy: number;
  oz: number;
  age: number;
  life: number;
  kind: PuffKind;
  /** Per-puff random 0..1 (render variation). */
  seed: number;
}

export interface SmokeTuning {
  /** r = growth * sqrt(age), m (5.2: 1.5 m at 1 s, 3 m at 4 s). */
  growth: number;
  maxRadius: number;
  /** Pan puff radius, m (5.2: 0.3). */
  panRadius: number;
  panLife: number;
  /** Jet: the puff centre moves `jetDistance` m along the shot, easing out at `jetRate`/s. */
  jetDistance: number;
  jetRate: number;
  /** Rise, m/s (warm smoke drifts up a little). */
  rise: number;
  /** Lifetimes, s (5.2). */
  lifeWindy: [number, number];
  lifeStill: [number, number];
  lifeRain: [number, number];
  /** Puffs kept at once (oldest drop first); Low-preset budget. */
  maxPuffs: number;
  /** Peak opacity of a fresh muzzle puff. */
  opacity: number;
  /** Cannon puff (E-19): r = cannonGrowth * sqrt(age), capped; it jets and rises more; lives at most `cannonLife` s. */
  cannonGrowth: number;
  cannonMaxRadius: number;
  cannonJet: number;
  cannonRise: number;
  cannonLife: number;
  /** Peak thickness of a fresh cannon puff: a charge of pounds, not drams, so it starts denser and thins more slowly. */
  cannonOpacity: number;
}

export const SMOKE_TUNING: Readonly<SmokeTuning> = {
  growth: 1.5,
  maxRadius: 5,
  panRadius: 0.3,
  panLife: 3,
  jetDistance: 2.5,
  jetRate: 3,
  rise: 0.08,
  lifeWindy: [20, 40],
  lifeStill: [60, 90],
  lifeRain: [10, 15],
  maxPuffs: 48,
  opacity: 0.85,
  cannonGrowth: 3,
  cannonMaxRadius: 5,
  cannonJet: 4,
  cannonRise: 0.15,
  cannonLife: 45,
  cannonOpacity: 1.35,
};

export class SmokeField {
  readonly tuning: SmokeTuning;
  readonly puffs: Puff[] = [];
  /** Wind, m/s, blowing toward +x / +z. */
  windX = 1.2;
  windZ = 0.6;
  weather: Weather = 'clear';
  spawned = 0;

  constructor(
    private readonly rng: Rng,
    tuning: Partial<SmokeTuning> = {},
  ) {
    this.tuning = { ...SMOKE_TUNING, ...tuning };
  }

  get windSpeed(): number {
    return Math.hypot(this.windX, this.windZ);
  }

  /** Adds a puff at `at`; `dir` (unit) is the shot direction for muzzle puffs. */
  spawn(kind: PuffKind, at: Vec3Like, dir: Vec3Like | null = null): Puff {
    const t = this.tuning;
    if (this.puffs.length >= t.maxPuffs) this.puffs.shift();
    const rain = this.weather === 'rain' || this.weather === 'storm';
    const range = rain ? t.lifeRain : this.windSpeed < 0.5 ? t.lifeStill : t.lifeWindy;
    const drawn = kind === 'pan' ? t.panLife : this.rng.range(range[0], range[1]);
    const life = kind === 'cannon' ? Math.min(drawn, t.cannonLife) : drawn;
    const p: Puff = {
      x: at.x,
      y: at.y,
      z: at.z,
      ox: at.x,
      oy: at.y,
      oz: at.z,
      dx: dir?.x ?? 0,
      dy: dir?.y ?? 0,
      dz: dir?.z ?? 0,
      age: 0,
      life,
      kind,
      seed: this.rng.next(),
    };
    this.puffs.push(p);
    this.spawned++;
    return p;
  }

  /** Takes one puff out of the field (a gun's third bank replaces its first). False if it was gone already. */
  drop(p: Puff): boolean {
    const i = this.puffs.indexOf(p);
    if (i < 0) return false;
    this.puffs.splice(i, 1);
    return true;
  }

  radius(p: Puff): number {
    const t = this.tuning;
    if (p.kind === 'pan') return t.panRadius * (1 + Math.min(1, p.age) * 1.5);
    if (p.kind === 'cannon')
      return Math.min(t.cannonMaxRadius, Math.max(0.5, t.cannonGrowth * Math.sqrt(p.age)));
    return Math.min(t.maxRadius, Math.max(0.25, t.growth * Math.sqrt(p.age)));
  }

  /** How thick the puff is now (fades as it spreads and ages): 0..1, a fresh cannon bank above 1. */
  opacity(p: Puff): number {
    const t = this.tuning;
    const k = p.age / p.life;
    const fadeIn = Math.min(1, p.age / 0.08);
    const fadeOut = k > 0.6 ? Math.max(0, 1 - (k - 0.6) / 0.4) : 1;
    const cannon = p.kind === 'cannon';
    const peak = p.kind === 'pan' ? 0.6 : cannon ? t.cannonOpacity : t.opacity;
    // Spreading thins it: a musket puff is about half as thick at 4 s as at 1 s; a gun's bank hangs.
    const thin = cannon ? 0.08 * Math.max(0, p.age - 2) : 0.25 * Math.max(0, p.age - 1);
    const spread = p.kind === 'pan' ? 1 : 1 / (1 + thin);
    return peak * fadeIn * fadeOut * (0.35 + 0.65 * spread);
  }

  step(dt: number): void {
    const t = this.tuning;
    for (let i = 0; i < this.puffs.length;) {
      const p = this.puffs[i] as Puff;
      p.age += dt;
      if (p.age >= p.life) {
        this.puffs.splice(i, 1);
        continue;
      }
      const cannon = p.kind === 'cannon';
      const jet = (cannon ? t.cannonJet : t.jetDistance) * (1 - Math.exp(-p.age * t.jetRate));
      const windAge = Math.max(0, p.age - 0.3);
      p.x = p.ox + p.dx * jet + this.windX * windAge;
      p.y = p.oy + p.dy * jet + (cannon ? t.cannonRise : t.rise) * p.age;
      p.z = p.oz + p.dz * jet + this.windZ * windAge;
      i++;
    }
  }

  // E-11c: sight rays ask for the bank dozens of times a step. Radius and opacity cost a square
  // root and a division per puff; they only change when a puff ages, spawns or leaves (or the tuning
  // moves), so they are cached per puff with the bank's bounding box, and a ray that misses the box
  // returns at once. The cache checks itself against the live puffs (identity and age), so code that
  // sets `age` directly (the musket's debug fill) stays correct.
  private cachePuffs: Puff[] = [];
  private cacheAge: number[] = [];
  private cacheR = new Float64Array(0);
  private cacheOp = new Float64Array(0);
  private cacheKey = Number.NaN;
  private minX = 0;
  private maxX = 0;
  private minY = 0;
  private maxY = 0;
  private minZ = 0;
  private maxZ = 0;
  /** Cache rebuilds (tests, debug). */
  rebuilds = 0;

  private tuningKey(): number {
    const t = this.tuning;
    return (
      t.growth +
      t.maxRadius * 7 +
      t.panRadius * 13 +
      t.opacity * 17 +
      t.cannonGrowth * 19 +
      t.cannonMaxRadius * 23 +
      t.cannonOpacity * 29
    );
  }

  private fresh(): boolean {
    const key = this.tuningKey();
    const n = this.puffs.length;
    if (key !== this.cacheKey || n !== this.cachePuffs.length) return false;
    for (let i = 0; i < n; i++) {
      const p = this.puffs[i] as Puff;
      if (this.cachePuffs[i] !== p || this.cacheAge[i] !== p.age) return false;
    }
    return true;
  }

  private refresh(): void {
    if (this.fresh()) return;
    this.rebuilds++;
    const n = this.puffs.length;
    this.cacheKey = this.tuningKey();
    this.cachePuffs = this.puffs.slice();
    this.cacheAge = this.puffs.map((p) => p.age);
    if (this.cacheR.length < n) {
      this.cacheR = new Float64Array(Math.max(n, 64));
      this.cacheOp = new Float64Array(Math.max(n, 64));
    }
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    let z0 = Infinity;
    let z1 = -Infinity;
    for (let i = 0; i < n; i++) {
      const p = this.puffs[i] as Puff;
      const r = this.radius(p);
      this.cacheR[i] = r;
      this.cacheOp[i] = this.opacity(p);
      if (p.x - r < x0) x0 = p.x - r;
      if (p.x + r > x1) x1 = p.x + r;
      if (p.y - r < y0) y0 = p.y - r;
      if (p.y + r > y1) y1 = p.y + r;
      if (p.z - r < z0) z0 = p.z - r;
      if (p.z + r > z1) z1 = p.z + r;
    }
    this.minX = x0;
    this.maxX = x1;
    this.minY = y0;
    this.maxY = y1;
    this.minZ = z0;
    this.maxZ = z1;
  }

  /** Summed thickness 0..n at a point (inside puffs, linear falloff to the edge). */
  densityAt(q: Vec3Like): number {
    if (this.puffs.length === 0) return 0;
    this.refresh();
    if (
      q.x < this.minX ||
      q.x > this.maxX ||
      q.y < this.minY ||
      q.y > this.maxY ||
      q.z < this.minZ ||
      q.z > this.maxZ
    )
      return 0;
    let d = 0;
    const n = this.puffs.length;
    for (let i = 0; i < n; i++) {
      const p = this.puffs[i] as Puff;
      const r = this.cacheR[i] as number;
      const dx = q.x - p.x;
      if (dx > r || dx < -r) continue;
      const dist = Math.hypot(dx, q.y - p.y, q.z - p.z);
      if (dist < r) d += (this.cacheOp[i] as number) * (1 - dist / r);
    }
    return d;
  }

  /**
   * Stub sight hook for NPC behaviour (E-11): 1 = clear line, 0 = fully hidden. Each puff the segment
   * crosses dims it by exp(-chord x opacity x 1.2 per m).
   */
  lineVisibility(a: Vec3Like, b: Vec3Like): number {
    const n = this.puffs.length;
    if (n === 0) return 1;
    this.refresh();
    // Whole-bank bounds: a ray that stays outside them crosses no puff.
    if (
      (a.x < this.minX && b.x < this.minX) ||
      (a.x > this.maxX && b.x > this.maxX) ||
      (a.y < this.minY && b.y < this.minY) ||
      (a.y > this.maxY && b.y > this.maxY) ||
      (a.z < this.minZ && b.z < this.minZ) ||
      (a.z > this.maxZ && b.z > this.maxZ)
    )
      return 1;
    const sx = b.x - a.x;
    const sy = b.y - a.y;
    const sz = b.z - a.z;
    const len = Math.hypot(sx, sy, sz);
    if (len < 1e-6) return 1;
    const ux = sx / len;
    const uy = sy / len;
    const uz = sz / len;
    let depth = 0;
    for (let i = 0; i < n; i++) {
      const p = this.puffs[i] as Puff;
      const r = this.cacheR[i] as number;
      // Closest approach of the segment to the puff centre.
      const px = p.x - a.x;
      const py = p.y - a.y;
      const pz = p.z - a.z;
      const along = px * ux + py * uy + pz * uz;
      if (along < -r || along > len + r) continue;
      const cx = px - ux * along;
      const cy = py - uy * along;
      const cz = pz - uz * along;
      const d2 = cx * cx + cy * cy + cz * cz;
      if (d2 >= r * r) continue;
      const half = Math.sqrt(r * r - d2);
      const t0 = Math.max(0, along - half);
      const t1 = Math.min(len, along + half);
      if (t1 > t0) depth += (t1 - t0) * (this.cacheOp[i] as number);
    }
    return Math.exp(-depth * 1.2);
  }

  clear(): void {
    this.puffs.length = 0;
  }
}
