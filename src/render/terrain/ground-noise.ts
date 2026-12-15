/**
 * Tiling noise for the ground, made at load time (no art files). Pure maths, three-free, so it
 * is tested in node. Every channel repeats without a seam and is stretched to the full byte
 * range with its mean near the middle, so the shader can threshold it directly.
 *
 *   R  broad patches        (4 to 32 cells across the tile)
 *   G  clumps               (8 to 64 cells)
 *   B  fine grain           (32 to 128 cells)
 *   A  a second broad field, independent of R
 *
 * The detail map holds the slope of G + B (x in R, z in G, 128 is flat) for the close-up bumps.
 */

export const GROUND_NOISE_SIZE = 256;

/** Octave periods (cells across the tile) of each channel. */
const CHANNELS: readonly (readonly number[])[] = [
  [4, 8, 16, 32],
  [8, 16, 32, 64],
  [32, 64, 128],
  [4, 8, 16, 32],
];

/** Deterministic lattice value in [0, 1) for a cell of one octave. */
function lattice(x: number, y: number, seed: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2246822519)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Adds one octave of periodic value noise (`period` cells across `size` texels). */
function addOctave(
  out: Float32Array,
  size: number,
  period: number,
  amplitude: number,
  seed: number,
): void {
  const grid = new Float32Array(period * period);
  for (let y = 0; y < period; y++) {
    for (let x = 0; x < period; x++) grid[y * period + x] = lattice(x, y, seed);
  }
  const step = period / size;
  for (let j = 0; j < size; j++) {
    const fy = j * step;
    const y0 = Math.floor(fy);
    const ty = fy - y0;
    const sy = ty * ty * (3 - 2 * ty);
    const r0 = y0 * period;
    const r1 = ((y0 + 1) % period) * period;
    for (let i = 0; i < size; i++) {
      const fx = i * step;
      const x0 = Math.floor(fx);
      const tx = fx - x0;
      const sx = tx * tx * (3 - 2 * tx);
      const x1 = (x0 + 1) % period;
      const a = grid[r0 + x0]!;
      const b = grid[r0 + x1]!;
      const c = grid[r1 + x0]!;
      const d = grid[r1 + x1]!;
      const top = a + (b - a) * sx;
      const k = j * size + i;
      out[k] = out[k]! + amplitude * (top + (c + (d - c) * sx - top) * sy);
    }
  }
}

/** Stretches a field so its values have mean 0.5 and reach about 0 and 1 (2.5 sigma). */
function normalise(field: Float32Array): void {
  let sum = 0;
  for (let k = 0; k < field.length; k++) sum += field[k]!;
  const mean = sum / field.length;
  let sq = 0;
  for (let k = 0; k < field.length; k++) sq += (field[k]! - mean) ** 2;
  const spread = 4.4 * Math.sqrt(sq / field.length) || 1;
  for (let k = 0; k < field.length; k++) {
    field[k] = Math.min(1, Math.max(0, 0.5 + (field[k]! - mean) / spread));
  }
}

export interface GroundNoise {
  readonly size: number;
  /** RGBA8, `size * size * 4` bytes. */
  readonly noise: Uint8Array<ArrayBuffer>;
  /** RGBA8 slope map (x, z, unused, unused). */
  readonly detail: Uint8Array<ArrayBuffer>;
}

export function makeGroundNoise(size = GROUND_NOISE_SIZE, seed = 1775): GroundNoise {
  const noise = new Uint8Array(size * size * 4);
  const fields = CHANNELS.map((periods, c) => {
    const field = new Float32Array(size * size);
    let amplitude = 1;
    for (const [o, period] of periods.entries()) {
      if (period <= size) addOctave(field, size, period, amplitude, seed + c * 101 + o * 17);
      amplitude *= 0.6;
    }
    normalise(field);
    for (let k = 0; k < field.length; k++) noise[k * 4 + c] = Math.round(field[k]! * 255);
    return field;
  });

  const clumps = fields[1]!;
  const grain = fields[2]!;
  const height = (i: number, j: number): number => {
    const k = ((j + size) % size) * size + ((i + size) % size);
    return clumps[k]! * 0.6 + grain[k]! * 0.4;
  };
  const detail = new Uint8Array(size * size * 4);
  // A normal tilts away from rising ground; the gain fills the byte range.
  const GAIN = 3;
  const byte = (v: number): number => Math.round(Math.min(1, Math.max(0, 0.5 + v * 0.5)) * 255);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const k = (j * size + i) * 4;
      detail[k] = byte((height(i - 1, j) - height(i + 1, j)) * GAIN);
      detail[k + 1] = byte((height(i, j - 1) - height(i, j + 1)) * GAIN);
      detail[k + 2] = 255;
      detail[k + 3] = 255;
    }
  }
  return { size, noise, detail };
}
