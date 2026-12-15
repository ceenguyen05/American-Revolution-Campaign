/**
 * The level's ground mask (render/terrain/ground-shade.ts): roads painted into the terrain, the
 * trodden earth along them and round the houses, the mown green, and where no grass blades stand.
 * Pure maths, one texel a metre, made once when a level is assembled.
 */
import type { GroundMaskData } from '../render/terrain/ground-shade';
import type { Point } from './layout';

/** A turned rectangle on the map: centre, half extents before the turn, turn about +Y. */
export interface Footprint {
  x: number;
  z: number;
  hx: number;
  hz: number;
  rotY: number;
}

export interface GroundMaskInput {
  roads: ReadonlyArray<{ points: readonly Point[]; width: number }>;
  /** Open ground kept short (the Green, a parade). */
  greens: ReadonlyArray<readonly Point[]>;
  /** Buildings: trodden earth round them, no grass under them. */
  buildings: readonly Footprint[];
  /** Floors with no grass through them (quays, decks). */
  floors: readonly Footprint[];
  /** Walls and fences: a narrow strip without blades. */
  lines: ReadonlyArray<readonly Point[]>;
  /** Water beds: no blades inside. */
  water: ReadonlyArray<readonly Point[]>;
}

export interface GroundMaskBounds {
  originX: number;
  originZ: number;
  sizeX: number;
  sizeZ: number;
}

/** Road, trodden, green, no blades. */
const R = 0;
const G = 1;
const B = 2;
const A = 3;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

function segmentDistance(px: number, pz: number, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len2 = dx * dx + dz * dz;
  const t = len2 > 0 ? clamp01(((px - a.x) * dx + (pz - a.z) * dz) / len2) : 0;
  return Math.hypot(px - a.x - t * dx, pz - a.z - t * dz);
}

/** Distance outside a turned rectangle (0 inside it). */
export function footprintDistance(px: number, pz: number, f: Footprint): number {
  const c = Math.cos(f.rotY);
  const s = Math.sin(f.rotY);
  const dx = px - f.x;
  const dz = pz - f.z;
  // Inverse of the three.js turn about +Y (x' = x cos r + z sin r, z' = -x sin r + z cos r).
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  return Math.hypot(Math.max(0, Math.abs(lx) - f.hx), Math.max(0, Math.abs(lz) - f.hz));
}

export function bakeGroundMask(
  bounds: GroundMaskBounds,
  input: GroundMaskInput,
  cell = 1,
): GroundMaskData {
  const width = Math.max(1, Math.ceil(bounds.sizeX / cell));
  const depth = Math.max(1, Math.ceil(bounds.sizeZ / cell));
  const data = new Uint8Array(width * depth * 4);
  const { originX, originZ } = bounds;

  /** Visits the texels of a box; `value` gives 0..1 and the channel keeps the largest. */
  const paint = (
    minX: number,
    minZ: number,
    maxX: number,
    maxZ: number,
    value: (x: number, z: number, out: Float64Array) => void,
  ): void => {
    const i0 = Math.max(0, Math.floor((minX - originX) / cell));
    const i1 = Math.min(width - 1, Math.ceil((maxX - originX) / cell));
    const j0 = Math.max(0, Math.floor((minZ - originZ) / cell));
    const j1 = Math.min(depth - 1, Math.ceil((maxZ - originZ) / cell));
    const out = new Float64Array(4);
    for (let j = j0; j <= j1; j++) {
      const z = originZ + (j + 0.5) * cell;
      for (let i = i0; i <= i1; i++) {
        out.fill(0);
        value(originX + (i + 0.5) * cell, z, out);
        const k = (j * width + i) * 4;
        for (let c = 0; c < 4; c++) {
          const v = Math.round(clamp01(out[c]!) * 255);
          if (v > data[k + c]!) data[k + c] = v;
        }
      }
    }
  };

  for (const road of input.roads) {
    const half = road.width / 2;
    const reach = half + 3;
    for (let i = 0; i + 1 < road.points.length; i++) {
      const a = road.points[i]!;
      const b = road.points[i + 1]!;
      paint(
        Math.min(a.x, b.x) - reach,
        Math.min(a.z, b.z) - reach,
        Math.max(a.x, b.x) + reach,
        Math.max(a.z, b.z) + reach,
        (x, z, out) => {
          const d = segmentDistance(x, z, a, b);
          out[R] = 0.5 + (half - d) / 1.6;
          out[G] = 0.75 * (1 - (d - half) / 2.5);
          out[A] = 0.5 + (half + 0.4 - d);
        },
      );
    }
  }

  for (const [list, trodden] of [
    [input.buildings, 1],
    [input.floors, 0],
  ] as const) {
    for (const f of list) {
      const reach = Math.hypot(f.hx, f.hz) + 4;
      paint(f.x - reach, f.z - reach, f.x + reach, f.z + reach, (x, z, out) => {
        const d = footprintDistance(x, z, f);
        out[G] = trodden * (1 - (d - 0.5) / 2.8);
        out[A] = 1.3 - d;
      });
    }
  }

  /** Sets a channel inside a ring, a row at a time (a harbour covers most of its map). */
  const fill = (ring: readonly Point[], channel: number): void => {
    if (ring.length < 3) return;
    const zs = ring.map((p) => p.z);
    const j0 = Math.max(0, Math.floor((Math.min(...zs) - originZ) / cell));
    const j1 = Math.min(depth - 1, Math.ceil((Math.max(...zs) - originZ) / cell));
    const cuts: number[] = [];
    for (let j = j0; j <= j1; j++) {
      const z = originZ + (j + 0.5) * cell;
      cuts.length = 0;
      for (let i = 0, k = ring.length - 1; i < ring.length; k = i++) {
        const a = ring[i]!;
        const b = ring[k]!;
        if (a.z > z !== b.z > z) cuts.push(a.x + ((b.x - a.x) * (z - a.z)) / (b.z - a.z));
      }
      cuts.sort((a, b) => a - b);
      for (let c = 0; c + 1 < cuts.length; c += 2) {
        const i0 = Math.max(0, Math.ceil((cuts[c]! - originX) / cell - 0.5));
        const i1 = Math.min(width - 1, Math.floor((cuts[c + 1]! - originX) / cell - 0.5));
        for (let i = i0; i <= i1; i++) data[(j * width + i) * 4 + channel] = 255;
      }
    }
  };

  for (const ring of input.greens) fill(ring, B);

  for (const line of input.lines) {
    for (let i = 0; i + 1 < line.length; i++) {
      const a = line[i]!;
      const b = line[i + 1]!;
      paint(
        Math.min(a.x, b.x) - 1,
        Math.min(a.z, b.z) - 1,
        Math.max(a.x, b.x) + 1,
        Math.max(a.z, b.z) + 1,
        (x, z, out) => {
          out[A] = 1 - (segmentDistance(x, z, a, b) - 0.4) * 2;
        },
      );
    }
  }

  for (const ring of input.water) fill(ring, A);

  return { data, width, depth, originX, originZ, cell };
}
