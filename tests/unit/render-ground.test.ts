import { describe, expect, it } from 'vitest';
import { bakeGroundMask, footprintDistance } from '../../src/level/ground-mask';
import { makeGroundNoise } from '../../src/render/terrain/ground-noise';

describe('ground noise', () => {
  const n = makeGroundNoise(64);

  it('is the same every time and fills both maps', () => {
    expect(makeGroundNoise(64).noise).toEqual(n.noise);
    expect(n.noise).toHaveLength(64 * 64 * 4);
    expect(n.detail).toHaveLength(64 * 64 * 4);
  });

  it('centres every channel and uses its range', () => {
    for (let c = 0; c < 4; c++) {
      let sum = 0;
      let min = 255;
      let max = 0;
      for (let k = c; k < n.noise.length; k += 4) {
        const v = n.noise[k]!;
        sum += v;
        min = Math.min(min, v);
        max = Math.max(max, v);
      }
      expect(sum / (64 * 64)).toBeGreaterThan(110);
      expect(sum / (64 * 64)).toBeLessThan(145);
      expect(min).toBeLessThan(50);
      expect(max).toBeGreaterThan(205);
    }
  });

  it('repeats without a seam', () => {
    // The step across the wrap is no larger than steps inside the tile (broad channel).
    let inside = 0;
    let across = 0;
    for (let j = 0; j < 64; j++) {
      const at = (i: number): number => n.noise[(j * 64 + i) * 4]!;
      for (let i = 0; i < 63; i++) inside = Math.max(inside, Math.abs(at(i + 1) - at(i)));
      across = Math.max(across, Math.abs(at(0) - at(63)));
    }
    expect(across).toBeLessThanOrEqual(inside);
  });
});

describe('ground mask', () => {
  const bounds = { originX: -20, originZ: -20, sizeX: 40, sizeZ: 40 };
  const mask = bakeGroundMask(bounds, {
    roads: [
      {
        points: [
          { x: -20, z: 0.5 },
          { x: 20, z: 0.5 },
        ],
        width: 4,
      },
    ],
    greens: [
      [
        { x: -10, z: 5 },
        { x: 0, z: 5 },
        { x: 0, z: 15 },
        { x: -10, z: 15 },
      ],
    ],
    buildings: [{ x: 10.5, z: 10.5, hx: 3, hz: 2, rotY: 0 }],
    floors: [],
    lines: [],
    water: [],
  });
  const at = (x: number, z: number): number[] => {
    const k = (Math.floor(z + 20) * mask.width + Math.floor(x + 20)) * 4;
    return [...mask.data.slice(k, k + 4)];
  };

  it('paints the road and keeps blades off it', () => {
    expect(at(5, 0)).toEqual([255, 255, 0, 255]);
    const [road, , , bare] = at(5, 8);
    expect(road).toBe(0);
    expect(bare).toBe(0);
  });

  it('fills the green and nothing beside it', () => {
    expect(at(-5, 10)[2]).toBe(255);
    expect(at(2, 10)[2]).toBe(0);
  });

  it('wears the earth round a building', () => {
    expect(at(10, 10)).toEqual([0, 255, 0, 255]);
    expect(at(14, 10)[1]).toBeGreaterThan(100);
    expect(at(19, 18)[1]).toBe(0);
  });

  it('measures to a turned footprint', () => {
    const f = { x: 0, z: 0, hx: 4, hz: 1, rotY: Math.PI / 2 };
    expect(footprintDistance(0, 3, f)).toBeCloseTo(0);
    expect(footprintDistance(3, 0, f)).toBeCloseTo(2);
  });
});
