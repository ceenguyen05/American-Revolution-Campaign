import { describe, expect, it } from 'vitest';
import {
  HASH_SALTS,
  bladeAt,
  bladeCounts,
  cellSeed,
  grassLayout,
  keepFraction,
  pcgHash,
  viewCullCos,
  windSway,
  wrapToWindow,
} from '../../src/render/vegetation/grass-math';

describe('grass layout and wrap math (E-12c)', () => {
  it('lays out a square lattice that covers the window exactly', () => {
    const l = grassLayout(25_000, 30);
    expect(l.cols).toBe(159);
    expect(l.count).toBe(159 * 159);
    expect(l.count).toBeGreaterThanOrEqual(25_000);
    expect(l.size).toBe(60);
    expect(l.cell * l.cols).toBeCloseTo(60, 9);
    expect(l.radius).toBe(30);
    expect(grassLayout(0, 0).cols).toBe(1);
  });

  it('wrapToWindow lands every lattice node in [centre - size/2, centre + size/2)', () => {
    const size = 60;
    for (const centre of [-1234.5, -30, 0, 7.77, 50_000.25]) {
      for (let k = 0; k < 400; k++) {
        const lattice = ((k * 37) % 60) + 0.123 + (k % 7) * 60 - 150;
        const w = wrapToWindow(lattice, centre, size);
        expect(w).toBeGreaterThanOrEqual(centre - size / 2 - 1e-9);
        expect(w).toBeLessThan(centre + size / 2 + 1e-9);
        // Same node: it differs from the lattice coordinate by whole windows.
        const windows = (w - lattice) / size;
        expect(Math.abs(windows - Math.round(windows))).toBeLessThan(1e-9);
      }
    }
  });

  it('a blade does not move when the camera moves inside its window (no swimming)', () => {
    const l = grassLayout(2500, 20);
    // Slide the camera by a few metres: a blade that stays in the window keeps its place,
    // its cell and its hashes (positions only change when it wraps by a whole window).
    let wrapped = 0;
    let kept = 0;
    for (let i = 0; i < l.count; i += 3) {
      const a = bladeAt(l, i, 100, -40);
      const b = bladeAt(l, i, 103.3, -41.7);
      // Cells move by whole windows (the jitter inside a cell is re-hashed after a wrap).
      const dx = (b.cellX - a.cellX) * l.cell;
      const dz = (b.cellZ - a.cellZ) * l.cell;
      const whole = (v: number): boolean => Math.abs(v / l.size - Math.round(v / l.size)) < 1e-6;
      expect(whole(dx) && whole(dz)).toBe(true);
      if (dx === 0 && dz === 0) {
        kept++;
        expect(b.x).toBe(a.x);
        expect(b.z).toBe(a.z);
        expect(b.h5).toBe(a.h5);
        expect(b.cellX).toBe(a.cellX);
      } else {
        wrapped++;
        // A wrapped blade is a different world cell and so a different look.
        expect(b.h5).not.toBe(a.h5);
      }
    }
    expect(kept).toBeGreaterThan(wrapped * 5);
    expect(wrapped).toBeGreaterThan(0);
  });

  it('covers the window evenly: one blade per cell, each within a cell of the window', () => {
    const l = grassLayout(900, 15);
    const seen = new Set<string>();
    for (let i = 0; i < l.count; i++) {
      const b = bladeAt(l, i, -321.4, 88.8);
      seen.add(`${b.cellX},${b.cellZ}`);
      expect(b.x).toBeGreaterThan(-321.4 - l.radius - l.cell);
      expect(b.x).toBeLessThan(-321.4 + l.radius + l.cell);
      expect(b.z).toBeGreaterThan(88.8 - l.radius - l.cell);
      expect(b.z).toBeLessThan(88.8 + l.radius + l.cell);
    }
    expect(seen.size).toBe(l.count);
  });

  it('pcgHash is in [0, 1), deterministic, and well spread', () => {
    const buckets = new Array<number>(10).fill(0);
    for (let s = 0; s < 20_000; s++) {
      const h = pcgHash(s * 2654435761);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThan(1);
      buckets[Math.floor(h * 10)]!++;
    }
    for (const n of buckets) expect(Math.abs(n - 2000)).toBeLessThan(220);
    expect(pcgHash(12345)).toBe(pcgHash(12345));
    expect(pcgHash(1)).not.toBe(pcgHash(2));
    // The salted hashes of one cell are independent draws.
    const seed = cellSeed(10, -4);
    const draws = [pcgHash(seed), ...HASH_SALTS.map((s) => pcgHash((seed ^ s) >>> 0))];
    expect(new Set(draws).size).toBe(5);
  });

  it('thins grass with distance and density', () => {
    expect(keepFraction(0, 30, 1)).toBe(1);
    expect(keepFraction(15, 30, 1)).toBe(1);
    expect(keepFraction(30, 30, 1)).toBe(0);
    expect(keepFraction(22, 30, 1)).toBeGreaterThan(0.1);
    expect(keepFraction(22, 30, 1)).toBeLessThan(0.9);
    expect(keepFraction(5, 30, 0.4)).toBeCloseTo(0.4, 9);
    expect(keepFraction(5, 30, -1)).toBe(0);
    expect(keepFraction(5, 30, 7)).toBe(1);
  });

  it('view cone: wide windows keep more, never worse than a full circle', () => {
    const narrow = viewCullCos(50, 1);
    const wide = viewCullCos(70, 16 / 9);
    expect(wide).toBeLessThan(narrow);
    // 70 degrees vertical on 16:9 is about 102 degrees across; with the margin about 65 degrees each side.
    expect((Math.acos(wide) * 180) / Math.PI).toBeGreaterThan(60);
    expect((Math.acos(wide) * 180) / Math.PI).toBeLessThan(80);
    expect(viewCullCos(170, 4)).toBeGreaterThanOrEqual(-1);
  });

  it('blade triangle counts', () => {
    expect(bladeCounts(1)).toEqual({ vertices: 3, triangles: 1 });
    expect(bladeCounts(2)).toEqual({ vertices: 5, triangles: 3 });
    expect(bladeCounts(3)).toEqual({ vertices: 7, triangles: 5 });
  });

  it('wind stays within its strength and moves with time', () => {
    for (let t = 0; t < 30; t += 0.7) {
      const w = windSway(12, -9, t, 0.2);
      expect(Math.abs(w.x)).toBeLessThanOrEqual(0.2);
      expect(Math.abs(w.z)).toBeLessThanOrEqual(0.12 + 1e-9);
    }
    expect(windSway(12, -9, 0, 0.2)).not.toEqual(windSway(12, -9, 1, 0.2));
    const still = windSway(12, -9, 3, 0);
    expect(Math.abs(still.x) + Math.abs(still.z)).toBe(0);
  });
});
