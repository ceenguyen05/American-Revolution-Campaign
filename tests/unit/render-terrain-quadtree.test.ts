import { beforeAll, describe, expect, it } from 'vitest';
import { PRESETS, PRESET_IDS, type PresetId } from '../../src/core/presets';
import { Heightmap } from '../../src/core/terrain/heightmap';
import { createTestHeightmap } from '../../src/core/terrain/procedural';
import {
  MAX_RANGE_FACTOR,
  MIN_RANGE_FACTOR,
  TerrainQuadtree,
  createSelection,
  frustumPlanes,
  type Selection,
} from '../../src/render/terrain/quadtree';

const FOV = (70 * Math.PI) / 180;
const GRID: Record<PresetId, number> = { low: 32, medium: 32, high: 64, ultra: 64 };

let map: Heightmap;
const trees = new Map<PresetId, TerrainQuadtree>();

beforeAll(() => {
  map = createTestHeightmap();
  for (const id of PRESET_IDS) {
    const q = new TerrainQuadtree(map, GRID[id]);
    q.setLod({
      pixelError: PRESETS[id].terrainErrorPx,
      screenHeight: PRESETS[id].outputHeight,
      fovY: FOV,
    });
    trees.set(id, q);
  }
});

/** Camera `height` m above the ground at the map centre, looking along -Z, tilted by `pitch`. */
function view(id: PresetId, height: number, pitchDeg = 0): { sel: Selection; y: number } {
  const q = trees.get(id)!;
  const y = map.sample(0, 0) + height;
  const p = (pitchDeg * Math.PI) / 180;
  const forward = [0, Math.sin(p), -Math.cos(p)] as const;
  const up = [0, Math.cos(p), Math.sin(p)] as const;
  const planes = frustumPlanes([0, y, 0], forward, up, FOV, 16 / 9, 0.1, PRESETS[id].viewDistance);
  return { sel: q.select(0, y, 0, planes, createSelection()), y };
}

function rects(sel: Selection): Array<[number, number, number]> {
  const out: Array<[number, number, number]> = [];
  for (let n = 0; n < sel.count; n++) {
    out.push([sel.nodes[n * 4]!, sel.nodes[n * 4 + 1]!, sel.nodes[n * 4 + 2]!]);
  }
  return out;
}

describe('CDLOD quadtree', () => {
  it('builds the expected hierarchy for a 1 km map', () => {
    const low = trees.get('low')!;
    expect(low.leafSize).toBe(32);
    expect(low.maxLevel).toBe(5); // 32 m .. 1024 m
    expect(low.rootSize).toBe(1024);
    const high = trees.get('high')!;
    expect(high.leafSize).toBe(64);
    expect(high.maxLevel).toBe(4);
    // Level 0 is the full-resolution grid; coarser levels lose detail monotonically.
    expect(low.levelError[0]).toBe(0);
    for (let l = 1; l <= low.maxLevel; l++) {
      expect(low.levelError[l]!).toBeGreaterThanOrEqual(low.levelError[l - 1]!);
    }
    expect(low.levelError[1]!).toBeGreaterThan(0);
  });

  it('keeps ranges doubling, above the crack-free floor and under the cap', () => {
    for (const q of trees.values()) {
      for (let l = 0; l < q.maxLevel; l++) {
        const floor = MIN_RANGE_FACTOR * q.leafSize * 2 ** l;
        expect(q.ranges[l]!).toBeGreaterThanOrEqual(floor);
        expect(q.ranges[l]!).toBeLessThanOrEqual(MAX_RANGE_FACTOR * floor);
        if (l > 0) expect(q.ranges[l]!).toBeGreaterThanOrEqual(2 * q.ranges[l - 1]! - 1e-3);
        expect(q.morphStart[l]!).toBeLessThan(q.morphEnd[l]!);
        expect(q.morphEnd[l]).toBe(q.ranges[l]);
      }
    }
  });

  // Node counts for the seeded test map; ADR 0005 §5 expects 40-120 at eye height.
  const expected: Record<PresetId, Record<string, number>> = {
    low: { '1.7': 62, '50': 48, '200': 10 },
    medium: { '1.7': 62, '50': 48, '200': 10 },
    high: { '1.7': 44, '50': 42, '200': 10 },
    ultra: { '1.7': 44, '50': 42, '200': 10 },
  };
  for (const id of PRESET_IDS) {
    it(`selects the expected node counts on ${id}`, () => {
      for (const [h, count] of Object.entries(expected[id])) {
        const { sel } = view(id, Number(h));
        expect(sel.count, `${id} at ${h} m`).toBe(count);
        expect(sel.perLevel.reduce((a, b) => a + b, 0)).toBe(sel.count);
      }
      const eye = view(id, 1.7).sel;
      expect(eye.count).toBeGreaterThanOrEqual(40);
      expect(eye.count).toBeLessThanOrEqual(120);
      expect(eye.perLevel[0]!).toBeGreaterThan(0); // full detail under the feet
    });
  }

  it('spends more triangles on higher presets', () => {
    const tris = PRESET_IDS.map((id) => view(id, 1.7).sel.count * GRID[id] ** 2 * 2);
    for (let i = 1; i < tris.length; i++) expect(tris[i]!).toBeGreaterThanOrEqual(tris[i - 1]!);
    expect(tris[0]!).toBeLessThan(PRESETS.low.budgets.triangles / 4); // terrain <= 1/4 of Low's budget
  });

  it('tiles the ground without overlaps and keeps neighbours within one level', () => {
    for (const id of PRESET_IDS) {
      const q = trees.get(id)!;
      const { y } = view(id, 1.7);
      // No frustum: the selection must cover the whole map exactly once.
      const sel = q.select(0, y, 0, null, createSelection());
      const r = rects(sel);
      const area = r.reduce((a, [, , s]) => a + s * s, 0);
      expect(area).toBeCloseTo(map.sizeX * map.sizeZ, 3);
      for (let a = 0; a < r.length; a++) {
        for (let b = a + 1; b < r.length; b++) {
          const [ax, az, as] = r[a]!;
          const [bx, bz, bs] = r[b]!;
          const ox = Math.min(ax + as, bx + bs) - Math.max(ax, bx);
          const oz = Math.min(az + as, bz + bs) - Math.max(az, bz);
          expect(ox > 1e-6 && oz > 1e-6, `${id}: nodes ${a} and ${b} overlap`).toBe(false);
          // Touching along an edge: sizes may differ by at most 2x (one level).
          const touching = (Math.abs(ox) < 1e-6 && oz > 1e-6) || (Math.abs(oz) < 1e-6 && ox > 1e-6);
          if (touching) expect(Math.max(as, bs) / Math.min(as, bs)).toBeLessThanOrEqual(2);
        }
      }
    }
  });

  it('culls what is behind the camera and selects less from up high', () => {
    const all = trees.get('low')!.select(0, view('low', 1.7).y, 0, null, createSelection()).count;
    const ahead = view('low', 1.7).sel.count;
    expect(ahead).toBeLessThan(all);
    expect(view('low', 200, -60).sel.perLevel[0]).toBe(0); // no full-detail nodes from 200 m
  });

  it('raises ranges when the map is rough enough for the pixel target to matter', () => {
    // The same hills, 12x taller: coarse levels now exceed the error target sooner.
    const rough = new Heightmap(
      map,
      map.heights.map((h) => h * 12),
    );
    const ranges = (id: PresetId): number[] => {
      const q = new TerrainQuadtree(rough, 32);
      q.setLod({ pixelError: PRESETS[id].terrainErrorPx, screenHeight: 720, fovY: FOV });
      return [...q.ranges].slice(0, q.maxLevel);
    };
    const low = ranges('low');
    const ultra = ranges('ultra');
    expect(ultra.some((r, l) => r > low[l]!)).toBe(true);
    ultra.forEach((r, l) => expect(r).toBeGreaterThanOrEqual(low[l]!));
  });
});
