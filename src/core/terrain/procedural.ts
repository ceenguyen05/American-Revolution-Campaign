/**
 * Procedural test heightmap: rolling New England hills with a meandering stream valley.
 * Only for `?scene=test` and unit tests; mission maps come from the terrain pipeline.
 * Every random number comes from the seeded RNG, so a seed always gives the same map.
 */
import { Rng } from '../rng';
import { Heightmap } from './heightmap';

export interface TestHeightmapOptions {
  /** Seed for the RNG stream (default "terrain-test"). */
  seed?: string;
  /** Samples per side (default 1025: 1024 m at 1 m spacing). */
  samples?: number;
  /** Metres between samples (default 1). */
  spacing?: number;
}

/** One octave of smooth value noise over a lattice of seeded random values. */
class ValueNoise {
  private readonly values: Float32Array;
  private readonly n: number;

  constructor(
    rng: Rng,
    extent: number,
    private readonly wavelength: number,
  ) {
    this.n = Math.ceil(extent / wavelength) + 3;
    this.values = new Float32Array(this.n * this.n);
    for (let k = 0; k < this.values.length; k++) this.values[k] = rng.range(-1, 1);
  }

  /** Smooth value in about [-1, 1] at local coordinates (u, v) >= 0, metres. */
  at(u: number, v: number): number {
    const gx = u / this.wavelength;
    const gz = v / this.wavelength;
    const i = Math.floor(gx);
    const j = Math.floor(gz);
    const fx = fade(gx - i);
    const fz = fade(gz - j);
    const n = this.n;
    const k = j * n + i;
    const a = this.values[k]!;
    const b = this.values[k + 1]!;
    const c = this.values[k + n]!;
    const d = this.values[k + n + 1]!;
    return (a + (b - a) * fx) * (1 - fz) + (c + (d - c) * fx) * fz;
  }
}

/** Quintic fade: continuous first and second derivatives, so no creases. */
function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/** Raised cosine: 1 at d = 0, falling smoothly to 0 at d = w. */
function bump(d: number, w: number): number {
  const t = Math.min(Math.abs(d) / w, 1);
  return 0.5 + 0.5 * Math.cos(Math.PI * t);
}

/** Wavelength (m) and amplitude (m) of each hill octave. */
const OCTAVES: ReadonlyArray<readonly [number, number]> = [
  [512, 14],
  [256, 7],
  [128, 3],
  [64, 1.2],
  [32, 0.4],
];

/** World Z of the stream's centre line at world X, and its slope dz/dx. */
export interface StreamPath {
  centerZ(x: number): number;
  slope(x: number): number;
}

export function testStreamPath(rng: Rng): StreamPath {
  const z0 = -90 + rng.range(-10, 10);
  const a1 = rng.range(25, 40);
  const l1 = rng.range(300, 420);
  const p1 = rng.range(0, Math.PI * 2);
  const a2 = rng.range(6, 12);
  const l2 = rng.range(90, 140);
  const p2 = rng.range(0, Math.PI * 2);
  const w1 = (Math.PI * 2) / l1;
  const w2 = (Math.PI * 2) / l2;
  return {
    centerZ: (x) => z0 + a1 * Math.sin(x * w1 + p1) + a2 * Math.sin(x * w2 + p2),
    slope: (x) => a1 * w1 * Math.cos(x * w1 + p1) + a2 * w2 * Math.cos(x * w2 + p2),
  };
}

/**
 * About 1 km² of hills (roughly 25 m of relief) cut by a stream valley running along X
 * about 90 m toward -Z from the origin (ahead of the default camera), falling toward +X. Sample (0, 0) is at the
 * map's north-west corner; the map is centred on the world origin.
 */
export function createTestHeightmap(options: TestHeightmapOptions = {}): Heightmap {
  const samples = options.samples ?? 1025;
  const spacing = options.spacing ?? 1;
  const rng = new Rng(options.seed ?? 'terrain-test');
  const extent = (samples - 1) * spacing;
  const origin = -extent / 2;

  const octaves = OCTAVES.map(([wavelength, amp]) => ({
    noise: new ValueNoise(rng.fork(`octave-${wavelength}`), extent, wavelength),
    amp,
  }));
  const stream = testStreamPath(rng.fork('stream'));

  // The stream's centre line and meander slope depend only on X: one entry per column.
  const centre = new Float64Array(samples);
  const slopeScale = new Float64Array(samples);
  for (let i = 0; i < samples; i++) {
    const x = origin + i * spacing;
    const s = stream.slope(x);
    centre[i] = stream.centerZ(x);
    slopeScale[i] = 1 / Math.sqrt(1 + s * s);
  }

  const heights = new Float32Array(samples * samples);
  for (let j = 0; j < samples; j++) {
    const v = j * spacing;
    const z = origin + v;
    for (let i = 0; i < samples; i++) {
      const u = i * spacing;
      let h = 0;
      for (const o of octaves) h += o.noise.at(u, v) * o.amp;
      // Distance to the stream's centre line, corrected for the meander's slope.
      const d = (z - centre[i]!) * slopeScale[i]!;
      const valley = bump(d, 70);
      const channel = bump(d, 8);
      const floor = -6 - (origin + u) * 0.006; // falls about 6 m across the map, west to east
      h = h + (floor - h) * valley * 0.85 - channel * 0.8;
      heights[j * samples + i] = h;
    }
  }
  return new Heightmap(
    { width: samples, depth: samples, spacing, originX: origin, originZ: origin },
    heights,
  );
}
