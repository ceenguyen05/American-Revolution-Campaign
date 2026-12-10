import { describe, expect, it } from 'vitest';
import { LEXINGTON_M2 } from '../../src/level/layouts/lexington-m2';
import { allPads, levelHeightmap, padWeight, shapeHeights } from '../../src/level/terrain';
import { createTestHeightmap } from '../../src/core/terrain/procedural';

describe('level terrain', () => {
  it('weights a pad 1 inside, 0 beyond its blend and smoothly between', () => {
    const pad = { x: 0, z: 0, r: 10, blend: 20 };
    expect(padWeight(5, pad)).toBe(1);
    expect(padWeight(10, pad)).toBe(1);
    expect(padWeight(30, pad)).toBe(0);
    expect(padWeight(40, pad)).toBe(0);
    expect(padWeight(20, pad)).toBeCloseTo(0.5, 5);
  });

  it('levels a pad to its centre height and keeps the ground beyond it', () => {
    const base = createTestHeightmap({ seed: 'level-test', samples: 257 });
    const pad = { x: 20, z: -10, r: 12, blend: 10 };
    const shaped = shapeHeights(base, 0.5, [pad]);
    const centre = shaped.sample(pad.x, pad.z);
    for (const [dx, dz] of [
      [0, 0],
      [8, 0],
      [0, -9],
      [-6, 6],
    ] as const) {
      expect(shaped.sample(pad.x + dx, pad.z + dz)).toBeCloseTo(centre, 1);
    }
    // Far from the pad: half the procedural height.
    expect(shaped.sample(-100, 90)).toBeCloseTo(base.sample(-100, 90) * 0.5, 2);
  });

  it('adds a pad under every colliding landmark', () => {
    const pads = allPads(LEXINGTON_M2);
    expect(pads.length).toBe(LEXINGTON_M2.pads.length + LEXINGTON_M2.landmarks.length);
  });

  it('builds a heightmap covering the map with a flat Green and tavern forecourt', () => {
    const map = levelHeightmap(LEXINGTON_M2, [1030, 890]);
    expect(map.sizeX).toBeGreaterThanOrEqual(1030);
    expect(map.sizeZ).toBeGreaterThanOrEqual(1030);
    // The spawn is at the tavern forecourt; the 12 m disc around it is level.
    const g = map.sample(144, -62);
    for (const [x, z] of [
      [150, -62],
      [138, -62],
      [144, -56],
      [144, -68],
    ] as const) {
      expect(Math.abs(map.sample(x, z) - g)).toBeLessThan(0.05);
    }
    // Gentle farmland: under 8 m of relief over the whole crop.
    expect(map.maxHeight - map.minHeight).toBeLessThan(8);
  });
});
