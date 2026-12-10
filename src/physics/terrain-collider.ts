/**
 * Terrain collision: the runtime heightmap as one Rapier heightfield on a fixed body.
 *
 * Rapier's heightfield is a matrix stored column-major, with rows along local Z and
 * columns along local X, centred on the collider. Our heightmap is row-major with rows
 * along Z, so element (row j, column i) of Rapier's matrix is `heights[j * width + i]`,
 * and its column-major array is our array transposed. The unit test casts 1 000 rays
 * against the CPU sampler to keep this honest.
 */
import type { Collider, RigidBody, World } from '@dimforge/rapier3d-simd-compat';
import type { Heightmap } from '../core/terrain/heightmap';
import { CollisionGroups } from './groups';
import type { Rapier } from './rapier';

export interface TerrainCollider {
  readonly body: RigidBody;
  readonly collider: Collider;
}

/** Heights in Rapier's column-major order (rows along Z, columns along X). */
export function heightfieldMatrix(map: Heightmap): Float32Array {
  const { width: w, depth: d, heights } = map;
  const out = new Float32Array(w * d);
  for (let i = 0; i < w; i++) {
    const col = i * d;
    for (let j = 0; j < d; j++) out[col + j] = heights[j * w + i]!;
  }
  return out;
}

export function createTerrainCollider(
  rapier: Rapier,
  world: World,
  map: Heightmap,
): TerrainCollider {
  const sizeX = map.sizeX;
  const sizeZ = map.sizeZ;
  const body = world.createRigidBody(
    rapier.RigidBodyDesc.fixed().setTranslation(
      map.originX + sizeX / 2,
      0,
      map.originZ + sizeZ / 2,
    ),
  );
  // nrows/ncols count cells, not samples: the matrix is (nrows + 1) x (ncols + 1).
  const desc = rapier.ColliderDesc.heightfield(
    map.depth - 1,
    map.width - 1,
    heightfieldMatrix(map),
    { x: sizeX, y: 1, z: sizeZ },
    rapier.HeightFieldFlags.FIX_INTERNAL_EDGES,
  )
    .setCollisionGroups(CollisionGroups.terrain)
    .setFriction(0.9);
  const collider = world.createCollider(desc, body);
  return { body, collider };
}
