import { describe, expect, it } from 'vitest';
import { bakeGroundMask } from '../../src/level/ground-mask';
import { groundKindAt, occludedBy } from '../../src/level/hearing';

const house = { x: 0, y: 3, z: 0, hx: 5, hy: 3, hz: 4, rotY: 0 };

describe('occludedBy', () => {
  it('muffles a source behind a house and not one in the open', () => {
    const ear = { x: -20, y: 1.6, z: 0 };
    expect(occludedBy([house], ear, { x: 20, y: 1.5, z: 0 })).toBe(true);
    expect(occludedBy([house], ear, { x: 20, y: 1.5, z: 30 })).toBe(false);
  });
  it('treats two points in one room as clear, and one inside as muffled', () => {
    expect(occludedBy([house], { x: -2, y: 1.6, z: 0 }, { x: 2, y: 1.5, z: 1 })).toBe(false);
    expect(occludedBy([house], { x: 0, y: 1.6, z: 0 }, { x: 30, y: 1.5, z: 0 })).toBe(true);
  });
  it('lets a sound over the roof through', () => {
    expect(occludedBy([house], { x: -20, y: 9, z: 0 }, { x: 20, y: 9, z: 0 })).toBe(false);
  });
  it('follows the box turn', () => {
    const turned = { ...house, rotY: Math.PI / 2 };
    // Turned a quarter: now 4 wide in x, 5 in z, so a path at z=4.5 is blocked only unturned.
    expect(occludedBy([house], { x: -20, y: 1.6, z: 4.5 }, { x: 20, y: 1.5, z: 4.5 })).toBe(false);
    expect(occludedBy([turned], { x: -20, y: 1.6, z: 4.5 }, { x: 20, y: 1.5, z: 4.5 })).toBe(true);
  });
});

describe('groundKindAt', () => {
  const mask = bakeGroundMask(
    { originX: -50, originZ: -50, sizeX: 100, sizeZ: 100 },
    {
      roads: [
        {
          points: [
            { x: -50, z: 0 },
            { x: 50, z: 0 },
          ],
          width: 6,
        },
      ],
      greens: [
        [
          { x: 20, z: 20 },
          { x: 40, z: 20 },
          { x: 40, z: 40 },
          { x: 20, z: 40 },
        ],
      ],
      buildings: [],
      floors: [],
      lines: [],
      water: [],
    },
  );
  const deck = { x: -30, z: -30, hx: 4, hz: 4, rotY: 0 };
  it('names road, green, deck and open ground', () => {
    expect(groundKindAt(mask, [deck], 0, 0)).toBe('road');
    expect(groundKindAt(mask, [deck], 30, 30)).toBe('green');
    expect(groundKindAt(mask, [deck], -30, -30)).toBe('wood');
    expect(groundKindAt(mask, [deck], -30, 30)).toBeNull();
    expect(groundKindAt(mask, [deck], 500, 0)).toBeNull();
  });
});
