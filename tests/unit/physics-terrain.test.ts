import { beforeAll, describe, expect, it } from 'vitest';
import type { World } from '@dimforge/rapier3d-simd-compat';
import { Rng } from '../../src/core/rng';
import type { Heightmap } from '../../src/core/terrain/heightmap';
import { createTestHeightmap } from '../../src/core/terrain/procedural';
import { CollisionGroups, Group, interactionGroups } from '../../src/physics/groups';
import { loadRapier, type Rapier } from '../../src/physics/rapier';
import { createTerrainCollider, heightfieldMatrix } from '../../src/physics/terrain-collider';

let rapier: Rapier;
let map: Heightmap;
let world: World;

beforeAll(async () => {
  rapier = await loadRapier();
  map = createTestHeightmap();
  world = new rapier.World({ x: 0, y: -9.81, z: 0 });
  createTerrainCollider(rapier, world, map);
  world.step(); // builds the broad phase that ray queries use
});

function rayDown(x: number, z: number, groups = CollisionGroups.groundQuery): number | null {
  const from = map.maxHeight + 50;
  const ray = new rapier.Ray({ x, y: from, z }, { x: 0, y: -1, z: 0 });
  const hit = world.castRay(ray, 1000, true, undefined, groups);
  return hit ? from - hit.timeOfImpact : null;
}

describe('terrain heightfield collider', () => {
  it('builds the column-major matrix (rows along Z, columns along X)', () => {
    const m = heightfieldMatrix(map);
    expect(m[0]).toBe(map.at(0, 0));
    expect(m[1]).toBe(map.at(0, 1)); // next row (Z) in the same column
    expect(m[map.depth]).toBe(map.at(1, 0)); // next column (X)
  });

  it('agrees with the CPU sampler within 2 cm at 1 000 seeded points', () => {
    const rng = new Rng('terrain-ray-test');
    const margin = 0.5;
    let worstBilinear = 0;
    let worstSurface = 0;
    for (let n = 0; n < 1000; n++) {
      const x = rng.range(map.originX + margin, map.originX + map.sizeX - margin);
      const z = rng.range(map.originZ + margin, map.originZ + map.sizeZ - margin);
      const y = rayDown(x, z);
      expect(y, `ray missed at ${x}, ${z}`).not.toBeNull();
      worstBilinear = Math.max(worstBilinear, Math.abs(y! - map.sample(x, z)));
      worstSurface = Math.max(worstSurface, Math.abs(y! - map.sampleSurface(x, z)));
    }
    expect(worstBilinear).toBeLessThan(0.02);
    // The triangulated sampler matches the collision triangles to float precision.
    expect(worstSurface).toBeLessThan(0.002);
  });

  it('is skipped by queries that filter terrain out', () => {
    expect(rayDown(0, 0, interactionGroups(Group.PLAYER, Group.STATIC))).toBeNull();
    expect(rayDown(0, 0, CollisionGroups.projectileQuery)).not.toBeNull();
  });
});

describe('the ray test catches layout mistakes', () => {
  it('fails by metres when the matrix is passed row-major', async () => {
    const w2 = new rapier.World({ x: 0, y: -9.81, z: 0 });
    const body = w2.createRigidBody(rapier.RigidBodyDesc.fixed().setTranslation(0, 0, 0));
    w2.createCollider(
      rapier.ColliderDesc.heightfield(map.depth - 1, map.width - 1, map.heights, {
        x: map.sizeX,
        y: 1,
        z: map.sizeZ,
      }),
      body,
    );
    w2.step();
    const rng = new Rng('terrain-ray-test');
    let worst = 0;
    for (let n = 0; n < 200; n++) {
      const x = rng.range(-500, 500);
      const z = rng.range(-500, 500);
      const hit = w2.castRay(new rapier.Ray({ x, y: 200, z }, { x: 0, y: -1, z: 0 }), 1000, true);
      if (hit) worst = Math.max(worst, Math.abs(200 - hit.timeOfImpact - map.sample(x, z)));
    }
    expect(worst).toBeGreaterThan(1);
    w2.free();
  });
});
