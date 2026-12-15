/** L-35: the court's ceiling height and the Delaware camp props. */
import { Box3, type Mesh } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { makeProp } from '../../src/level/props';
import { WALL_HEIGHT } from '../../src/level/layouts/shell';
import {
  COURT_HEIGHT,
  KING_STREET_COURT,
  KING_STREET_NIGHT,
} from '../../src/level/layouts/king-street-m8';
import { DELAWARE_M1, DELAWARE_M2 } from '../../src/level/layouts/delaware';

const heightOf = (obj: ReturnType<typeof makeProp>): number => {
  obj.updateMatrixWorld(true);
  const box = new Box3().setFromObject(obj as unknown as Mesh);
  return box.max.y - box.min.y;
};

describe('wall height', () => {
  it('a wall prop is 3.2 m by default and takes a height', () => {
    expect(heightOf(makeProp('wall', 4))).toBeCloseTo(WALL_HEIGHT, 1);
    expect(heightOf(makeProp('wall', 4, 4, undefined, 5))).toBeCloseTo(5, 1);
    expect(heightOf(makeProp('wall_inner', 4, 4, undefined, 5))).toBeCloseTo(5, 1);
  });
});

describe('M8 court', () => {
  const ceiling = (l: typeof KING_STREET_COURT) =>
    l.props.filter((p) => p.kind === 'slab' && (p.y ?? 0) > 1);

  it('the courtroom ceiling is higher than the bee house and the walls reach it', () => {
    expect(COURT_HEIGHT).toBeGreaterThan(WALL_HEIGHT);
    expect(ceiling(KING_STREET_COURT).map((p) => p.y)).toEqual([COURT_HEIGHT]);
    expect(ceiling(KING_STREET_NIGHT).map((p) => p.y)).toContain(WALL_HEIGHT);
    const walls = KING_STREET_COURT.props.filter((p) => p.kind.startsWith('wall') && !p.y);
    expect(walls.length).toBeGreaterThan(4);
    expect(walls.every((p) => p.hgt === COURT_HEIGHT)).toBe(true);
  });

  it('every doorway of the court has a lintel and the colliders are taller than the walls', () => {
    const lintels = KING_STREET_COURT.props.filter((p) => p.kind.startsWith('wall') && p.y);
    // the hall door and the partition doorway
    expect(lintels.length).toBeGreaterThanOrEqual(2);
    for (const p of lintels) expect((p.y ?? 0) + (p.hgt ?? 0)).toBeCloseTo(COURT_HEIGHT, 5);
    for (const b of KING_STREET_COURT.blocks ?? [])
      expect(b.height).toBeGreaterThanOrEqual(COURT_HEIGHT);
  });

  it('the bee house and the night street keep the plain walls', () => {
    expect(KING_STREET_NIGHT.props.some((p) => p.hgt !== undefined)).toBe(false);
  });
});

describe('Delaware camp props', () => {
  const near = (a: { x: number; z: number }, b: { x: number; z: number }) =>
    Math.hypot(a.x - b.x, a.z - b.z);

  it('the ferry and Trenton are dressed, inside their maps, nothing stacked on another', () => {
    for (const [layout, sx, sz, min] of [
      [DELAWARE_M2, 700, 500, 25],
      [DELAWARE_M1, 700, 1000, 20],
    ] as const) {
      // The field guns are landmarks (the gun drill moves each one), but they dress the camp too.
      const guns = (layout.landmarks ?? []).filter((l) => l.id === 'pr_gun_6pdr');
      const dressed = [...layout.props, ...guns];
      expect(dressed.length).toBeGreaterThanOrEqual(min);
      for (const p of dressed) {
        expect(Math.abs(p.x)).toBeLessThan(sx / 2);
        expect(Math.abs(p.z)).toBeLessThan(sz / 2);
      }
      for (let i = 0; i < dressed.length; i++)
        for (let j = i + 1; j < dressed.length; j++)
          expect(near(dressed[i]!, dressed[j]!)).toBeGreaterThan(0.9);
    }
  });
});
