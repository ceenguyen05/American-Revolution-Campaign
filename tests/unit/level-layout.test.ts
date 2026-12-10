import { describe, expect, it } from 'vitest';
import {
  blocked,
  distanceToPolyline,
  insidePolygon,
  layRun,
  scatterTrees,
  type KeepClear,
  type TreeScatter,
} from '../../src/level/layout';
import { Rng } from '../../src/core/rng';

const none: KeepClear = { circles: [], polygons: [], lines: [] };

describe('level geometry', () => {
  it('measures a point against a polyline', () => {
    const line = [
      { x: 0, z: 0 },
      { x: 10, z: 0 },
    ];
    expect(distanceToPolyline({ x: 5, z: 3 }, line)).toBeCloseTo(3);
    expect(distanceToPolyline({ x: 14, z: 3 }, line)).toBeCloseTo(5);
  });

  it('finds points inside a polygon', () => {
    const poly = [
      { x: 0, z: 0 },
      { x: 10, z: 0 },
      { x: 10, z: 10 },
      { x: 0, z: 10 },
    ];
    expect(insidePolygon({ x: 5, z: 5 }, poly)).toBe(true);
    expect(insidePolygon({ x: 15, z: 5 }, poly)).toBe(false);
  });

  it('blocks by circle, polygon and line with a margin', () => {
    const clear: KeepClear = {
      circles: [{ x: 0, z: 0, r: 5 }],
      polygons: [
        [
          { x: 20, z: 0 },
          { x: 30, z: 0 },
          { x: 30, z: 10 },
          { x: 20, z: 10 },
        ],
      ],
      lines: [
        {
          points: [
            { x: 0, z: 40 },
            { x: 40, z: 40 },
          ],
          half: 3,
        },
      ],
    };
    expect(blocked({ x: 6, z: 0 }, clear, 0)).toBe(false);
    expect(blocked({ x: 6, z: 0 }, clear, 2)).toBe(true);
    expect(blocked({ x: 25, z: 5 }, clear, 0)).toBe(true);
    expect(blocked({ x: 20, z: 42 }, clear, 0)).toBe(true);
    expect(blocked({ x: 20, z: 50 }, clear, 0)).toBe(false);
  });
});

describe('layRun', () => {
  const len = (id: string): number => (id === 'long' ? 6 : 4);

  it('lays pieces end to end along a segment and never overshoots the corner', () => {
    const pieces = layRun(
      {
        ids: ['a'],
        points: [
          { x: 0, z: 0 },
          { x: 10, z: 0 },
        ],
      },
      len,
    );
    // 4 + 4 = 8; a third piece would end at 12, 2 m past the 10 m end (more than a quarter of 4).
    expect(pieces.map((p) => p.x)).toEqual([0, 4]);
    expect(pieces.every((p) => Math.abs(p.rotY) === 0)).toBe(true);
  });

  it('cycles the ids and turns each piece along its segment', () => {
    const pieces = layRun(
      {
        ids: ['a', 'long'],
        points: [
          { x: 0, z: 0 },
          { x: 0, z: 20 },
        ],
      },
      len,
    );
    expect(pieces.map((p) => p.id).slice(0, 4)).toEqual(['a', 'long', 'a', 'long']);
    // +x of the model runs south (+z) along the segment: rotY = -atan2(dz, dx) = -pi/2.
    expect(pieces[0]!.rotY).toBeCloseTo(-Math.PI / 2);
  });

  it('leaves a gap open at each end of a segment', () => {
    const pieces = layRun(
      {
        ids: ['a'],
        gap: 3,
        points: [
          { x: 0, z: 0 },
          { x: 20, z: 0 },
        ],
      },
      len,
    );
    expect(pieces[0]!.x).toBe(3);
    const last = pieces[pieces.length - 1]!;
    expect(last.x + last.length).toBeLessThanOrEqual(17.5);
  });

  it('skips an id the kit does not know', () => {
    const pieces = layRun(
      {
        ids: ['missing'],
        points: [
          { x: 0, z: 0 },
          { x: 10, z: 0 },
        ],
      },
      () => 0,
    );
    expect(pieces).toEqual([]);
  });
});

describe('scatterTrees', () => {
  const scatter: TreeScatter = {
    seed: 't',
    species: ['tree_oak_a', 'tree_elm_a'],
    count: 40,
    cx: 0,
    cz: 0,
    rx: 100,
    rz: 80,
  };

  it('is deterministic for a seed and stays inside the ellipse', () => {
    const a = scatterTrees(
      scatter,
      none,
      (() => {
        const r = new Rng('x');
        return () => r.next();
      })(),
    );
    const b = scatterTrees(
      scatter,
      none,
      (() => {
        const r = new Rng('x');
        return () => r.next();
      })(),
    );
    expect(a).toEqual(b);
    expect(a.length).toBe(40);
    for (const t of a) expect((t.x / 100) ** 2 + (t.z / 80) ** 2).toBeLessThanOrEqual(1.0001);
  });

  it('keeps off clear ground, out of the hole and apart from each other', () => {
    const r = new Rng('y');
    const clear: KeepClear = { circles: [{ x: 0, z: 0, r: 40 }], polygons: [], lines: [] };
    const trees = scatterTrees({ ...scatter, hole: { rx: 20, rz: 20 }, clearance: 5 }, clear, () =>
      r.next(),
    );
    for (const t of trees) {
      expect(Math.hypot(t.x, t.z)).toBeGreaterThanOrEqual(45 - 1e-9);
    }
    for (let i = 0; i < trees.length; i++)
      for (let j = i + 1; j < trees.length; j++)
        expect(
          Math.hypot(trees[i]!.x - trees[j]!.x, trees[i]!.z - trees[j]!.z),
        ).toBeGreaterThanOrEqual(3);
  });

  it('gives up cleanly when the ground is full', () => {
    const r = new Rng('z');
    const clear: KeepClear = { circles: [{ x: 0, z: 0, r: 500 }], polygons: [], lines: [] };
    expect(scatterTrees(scatter, clear, () => r.next())).toEqual([]);
  });
});
