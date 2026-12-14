/**
 * Wall and fence runs as instanced pieces, in map cells with a level of detail (L-33).
 *
 * A run used to be one `InstancedMesh` per kit part for the whole map, always at LOD0: when any
 * piece was on screen every piece was drawn (M12's 280 stone-wall pieces were about 350k triangles
 * a frame). Now the pieces are binned into square cells; each cell is a `LOD` object holding one
 * instanced mesh set per kit LOD, so the frustum culls whole cells and the far cells draw the
 * coarse geometry. Pure over its inputs (the kit parts and a ground function), so a unit test can
 * build it without a renderer.
 */
import { Group, InstancedMesh, LOD, Matrix4, type Material, type Mesh } from 'three/webgpu';
import type { RunPiece } from './layout';

/** Edge of a run cell, metres. The cell's LOD switches by distance to its centre. */
export const RUN_CELL_M = 64;

/** Distances at which a cell steps to the kit LOD1 and LOD2 geometry, measured to the cell centre (up to 45 m off a piece), metres. */
export const RUN_LOD_DISTANCES: readonly number[] = [0, 90, 200];

/** A kit part: the mesh and its node-to-scene matrix (see `lodParts` in render/env/kits). */
export interface RunPart {
  mesh: Mesh;
  base: Matrix4;
}

export interface Cell {
  /** Centre of the cell, metres. */
  cx: number;
  cz: number;
  pieces: RunPiece[];
}

/** Bins pieces into square cells of `size` metres by their position. Order inside a cell is kept. */
export function binPieces(pieces: readonly RunPiece[], size = RUN_CELL_M): Cell[] {
  const cells = new Map<string, Cell>();
  for (const p of pieces) {
    const ix = Math.floor(p.x / size);
    const iz = Math.floor(p.z / size);
    const key = `${ix},${iz}`;
    let c = cells.get(key);
    if (!c) {
      c = { cx: (ix + 0.5) * size, cz: (iz + 0.5) * size, pieces: [] };
      cells.set(key, c);
    }
    c.pieces.push(p);
  }
  return [...cells.values()];
}

export interface RunBuild {
  /** One `LOD` per cell. */
  object: Group;
  /** Instanced meshes created (all levels, all cells). */
  meshes: number;
  /** The cells the pieces fell in. */
  cells: number;
}

/**
 * Builds the run for one kit asset. `levels[i]` are the parts of the asset's `_LOD<i>` node
 * (sparse or short is fine; a missing level is skipped). `ground` gives the terrain height under
 * a piece. Pieces get the same placement the single-mesh version used: ground minus 2 cm.
 */
export function buildRunInstances(
  name: string,
  levels: ReadonlyArray<readonly RunPart[] | undefined>,
  pieces: readonly RunPiece[],
  ground: (x: number, z: number) => number,
  opts: { cell?: number; distances?: readonly number[] } = {},
): RunBuild {
  const distances = opts.distances ?? RUN_LOD_DISTANCES;
  const root = new Group();
  root.name = `run-${name}`;
  const place = new Matrix4();
  const rot = new Matrix4();
  const world = new Matrix4();
  let meshes = 0;
  const cells = binPieces(pieces, opts.cell);
  for (const cell of cells) {
    const lod = new LOD();
    lod.position.set(cell.cx, 0, cell.cz);
    lod.name = `${name}@${cell.cx},${cell.cz}`;
    let added = 0;
    levels.forEach((parts, index) => {
      if (!parts || parts.length === 0) return;
      const level = new Group();
      for (const { mesh, base } of parts) {
        const inst = new InstancedMesh(
          mesh.geometry,
          mesh.material as Material,
          cell.pieces.length,
        );
        cell.pieces.forEach((p, i) => {
          place.makeTranslation(p.x - cell.cx, ground(p.x, p.z) - 0.02, p.z - cell.cz);
          rot.makeRotationY(p.rotY);
          world.copy(place).multiply(rot).multiply(base);
          inst.setMatrixAt(i, world);
        });
        inst.instanceMatrix.needsUpdate = true;
        inst.castShadow = false;
        inst.receiveShadow = true;
        inst.name = `${name}-lod${index}`;
        inst.computeBoundingSphere();
        level.add(inst);
        meshes++;
      }
      lod.addLevel(level, distances[Math.min(index, distances.length - 1)] ?? 0, 0.05);
      added++;
    });
    if (added > 0) root.add(lod);
  }
  return { object: root, meshes, cells: cells.length };
}
