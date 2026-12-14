import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera } from 'three/webgpu';
import {
  BUILDING_LOD_DISTANCES,
  LOD_HYSTERESIS,
  buildingLod,
  buildingLodDistancesFor,
} from '../../src/render/env/kits';

function house(): Group {
  const g = new Group();
  for (let i = 0; i < 3; i++) {
    const n = new Group();
    n.name = `lm_house_LOD${i}`;
    n.add(new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial()));
    g.add(n);
  }
  return g;
}

describe('buildingLod', () => {
  it('uses a hysteresis that is a small fraction of the distance, never a whole number', () => {
    expect(LOD_HYSTERESIS).toBeGreaterThan(0);
    expect(LOD_HYSTERESIS).toBeLessThan(0.5);
    const lod = buildingLod(house());
    expect(lod.levels.length).toBe(3);
    for (const level of lod.levels) expect(level.hysteresis).toBe(LOD_HYSTERESIS);
    expect(lod.levels.map((l) => l.distance)).toEqual([...BUILDING_LOD_DISTANCES]);
  });

  it('steps through LOD1 on the way out instead of jumping to the far level', () => {
    const lod = buildingLod(house());
    const levelAt = (d: number): number => {
      lod.updateMatrixWorld(true);
      const cam = new PerspectiveCamera();
      cam.position.set(0, 0, d);
      cam.updateMatrixWorld(true);
      lod.update(cam);
      return lod.getCurrentLevel();
    };
    // Near, then the middle band, then far: each band is reachable going outward.
    expect(levelAt(10)).toBe(0);
    expect(levelAt(100)).toBe(1);
    expect(levelAt(250)).toBe(2);
    // And coming back in, the exit distance is positive: the level drops to 1 well before 70 m.
    expect(levelAt(120)).toBe(1);
  });
});

describe('buildingLodDistancesFor', () => {
  it('Low brings the far level in sooner than the other presets, in the same order', () => {
    const low = buildingLodDistancesFor('low');
    const high = buildingLodDistancesFor('high');
    expect(high).toEqual([...BUILDING_LOD_DISTANCES]);
    expect(low[2]).toBeLessThan(high[2]!);
    expect(low[1]).toBeLessThanOrEqual(high[1]!);
    expect(low[0]).toBe(0);
    expect(low[1]!).toBeLessThan(low[2]!);
    expect(buildingLod(house(), low).levels.map((l) => l.distance)).toEqual([...low]);
  });
});
