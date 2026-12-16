/**
 * Static batching: many small placed models drawn as a few merged meshes.
 *
 * A camp (carts, barrels, tents, fires, logs) is dozens of objects with two to four parts each,
 * and every part is one draw call. The parts share a handful of materials, so once the objects
 * stop moving they can be baked into world space and merged: one mesh per material per map cell.
 * On M15 (the river camp) 25 props were about 70 draws, the largest block of the frame's CPU
 * after the terrain. Cells keep frustum culling useful: a chunk is only drawn when some part of
 * its 64 m square can be seen.
 *
 * Pure over its inputs. The caller decides what is static (a prop that a marker shows or hides, a
 * gun, a boat or anything animated stays out), hides the originals and owns the returned group.
 */
import {
  BufferGeometry,
  Group,
  Mesh,
  Matrix4,
  Vector3,
  type Material,
  type Object3D,
} from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { freezeStatic } from './freeze-static';

/** Edge of a batch cell, metres. */
export const BATCH_CELL_M = 64;

export interface StaticBatch {
  /** The merged meshes, ready to add to the scene (already frozen). */
  group: Group;
  /** Meshes found under the roots (draw calls before, counting only the visible ones). */
  sources: number;
  /** Merged meshes made (draw calls after). */
  merged: number;
  /** Source meshes left out (instanced, skinned, morphing or an odd attribute layout). */
  skipped: number;
  /** Frees the merged geometry. Materials are shared with the sources and stay. */
  dispose(): void;
}

function layoutKey(g: BufferGeometry): string | null {
  if (!g.getAttribute('position')) return null;
  if (g.morphAttributes && Object.keys(g.morphAttributes).length > 0) return null;
  const names = Object.keys(g.attributes).sort();
  const parts = names.map((n) => {
    const a = g.getAttribute(n);
    return `${n}:${a.itemSize}:${(a as { isInterleavedBufferAttribute?: boolean }).isInterleavedBufferAttribute ? 'x' : ''}`;
  });
  return `${parts.join(',')}|${g.index ? 'i' : 'n'}`;
}

function collect(root: Object3D, out: Mesh[], skipped: { n: number }): void {
  if (!root.visible) return;
  const m = root as Mesh;
  if (m.isMesh === true) {
    const k = m as Mesh & { isInstancedMesh?: boolean; isSkinnedMesh?: boolean };
    if (k.isInstancedMesh === true || k.isSkinnedMesh === true || Array.isArray(m.material)) {
      skipped.n++;
    } else out.push(m);
  }
  for (const c of root.children) collect(c, out, skipped);
}

/** Bakes every visible static mesh under `roots` into per-material, per-cell merged meshes. */
export function batchStatic(roots: readonly Object3D[], cell = BATCH_CELL_M): StaticBatch {
  const meshes: Mesh[] = [];
  const skipped = { n: 0 };
  for (const r of roots) {
    r.updateWorldMatrix(true, true);
    collect(r, meshes, skipped);
  }
  type Bin = {
    material: Material;
    cx: number;
    cz: number;
    cast: boolean;
    receive: boolean;
    geos: BufferGeometry[];
  };
  const bins = new Map<string, Bin>();
  const at = new Vector3();
  for (const mesh of meshes) {
    const layout = layoutKey(mesh.geometry);
    if (layout === null) {
      skipped.n++;
      continue;
    }
    at.setFromMatrixPosition(mesh.matrixWorld);
    const ix = Math.floor(at.x / cell);
    const iz = Math.floor(at.z / cell);
    const mat = mesh.material as Material;
    const key = `${mat.uuid}|${ix},${iz}|${mesh.castShadow ? 1 : 0}${mesh.receiveShadow ? 1 : 0}|${layout}`;
    let bin = bins.get(key);
    if (!bin) {
      bin = {
        material: mat,
        cx: (ix + 0.5) * cell,
        cz: (iz + 0.5) * cell,
        cast: mesh.castShadow,
        receive: mesh.receiveShadow,
        geos: [],
      };
      bins.set(key, bin);
    }
    // Bake into the cell's local frame: small coordinates keep float precision for far cells.
    const local = new Matrix4().makeTranslation(-bin.cx, 0, -bin.cz).multiply(mesh.matrixWorld);
    bin.geos.push(mesh.geometry.clone().applyMatrix4(local));
  }
  const group = new Group();
  group.name = 'static-batch';
  const made: BufferGeometry[] = [];
  for (const bin of bins.values()) {
    const geometry = bin.geos.length === 1 ? bin.geos[0]! : mergeGeometries(bin.geos, false);
    if (bin.geos.length > 1) for (const g of bin.geos) g.dispose();
    if (!geometry) continue;
    geometry.computeBoundingSphere();
    const out = new Mesh(geometry, bin.material);
    out.position.set(bin.cx, 0, bin.cz);
    out.castShadow = bin.cast;
    out.receiveShadow = bin.receive;
    out.name = 'batch';
    group.add(out);
    made.push(geometry);
  }
  freezeStatic(group);
  return {
    group,
    sources: meshes.length,
    merged: made.length,
    skipped: skipped.n,
    dispose() {
      group.removeFromParent();
      for (const g of made) g.dispose();
    },
  };
}
