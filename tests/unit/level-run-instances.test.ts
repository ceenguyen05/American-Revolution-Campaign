/**
 * L-33: wall and fence runs are binned into map cells with a LOD each, and a prop's parts merge to
 * one mesh per material. No renderer: three's plain objects only.
 */
import { describe, expect, it } from 'vitest';
import { BoxGeometry, InstancedMesh, LOD, Matrix4, Mesh, MeshBasicMaterial } from 'three/webgpu';
import {
  binPieces,
  buildRunInstances,
  RUN_CELL_M,
  type RunPart,
} from '../../src/level/run-instances';
import { makeProp } from '../../src/level/props';
import type { PropKind, RunPiece } from '../../src/level/layout';

const piece = (x: number, z: number): RunPiece => ({ id: 'wall', x, z, rotY: 0.5, length: 4 });

function parts(tris: number[]): RunPart[][] {
  // one box part per level; a box has 12 triangles, only the count of levels matters here
  return tris.map(() => [
    { mesh: new Mesh(new BoxGeometry(4, 1, 0.6), new MeshBasicMaterial()), base: new Matrix4() },
  ]);
}

describe('binPieces', () => {
  it('puts pieces in the cell they stand in and keeps their order', () => {
    const cells = binPieces([piece(1, 1), piece(RUN_CELL_M + 1, 1), piece(2, 2), piece(-1, -1)]);
    expect(cells.length).toBe(3);
    const first = cells.find((c) => c.pieces.some((p) => p.x === 1))!;
    expect(first.pieces.map((p) => p.x)).toEqual([1, 2]);
    expect(first.cx).toBeCloseTo(RUN_CELL_M / 2);
  });

  it('gives an empty list for no pieces', () => {
    expect(binPieces([])).toEqual([]);
  });
});

describe('buildRunInstances', () => {
  const ground = (): number => 3;

  it('builds one LOD per cell with an instanced mesh per kit level', () => {
    const list = [piece(1, 1), piece(5, 1), piece(RUN_CELL_M * 3 + 1, 1)];
    const built = buildRunInstances('wall-a', parts([1244, 352, 10]), list, ground);
    expect(built.cells).toBe(2);
    expect(built.object.children.length).toBe(2);
    expect(built.meshes).toBe(2 * 3);
    const lod = built.object.children[0] as LOD;
    expect(lod.isLOD).toBe(true);
    expect(lod.levels.map((l) => l.distance)).toEqual([0, 90, 200]);
    const near = lod.levels[0]!.object.children[0] as InstancedMesh;
    expect(near.count).toBe(2);
  });

  it('places each piece relative to its cell, at the ground minus two centimetres', () => {
    const built = buildRunInstances('wall-a', parts([1]), [piece(10, 20)], ground);
    const lod = built.object.children[0] as LOD;
    const inst = lod.levels[0]!.object.children[0] as InstancedMesh;
    const m = new Matrix4();
    inst.getMatrixAt(0, m);
    const e = m.elements;
    expect(e[12]! + lod.position.x).toBeCloseTo(10);
    expect(e[13]).toBeCloseTo(3 - 0.02);
    expect(e[14]! + lod.position.z).toBeCloseTo(20);
  });

  it('skips missing levels and an asset with one level has one', () => {
    const levels = [parts([1])[0], undefined, parts([1])[0]];
    const built = buildRunInstances('x', levels, [piece(1, 1)], ground);
    const lod = built.object.children[0] as LOD;
    expect(lod.levels.length).toBe(2);
    const single = buildRunInstances('x', parts([1]), [piece(1, 1)], ground);
    expect((single.object.children[0] as LOD).levels.length).toBe(1);
  });

  it('keeps the bounding sphere to the cell, not the whole run', () => {
    const list = [piece(1, 1), piece(RUN_CELL_M * 10 + 1, 1)];
    const built = buildRunInstances('x', parts([1]), list, ground);
    for (const lod of built.object.children as LOD[]) {
      const inst = lod.levels[0]!.object.children[0] as InstancedMesh;
      expect(inst.boundingSphere!.radius).toBeLessThan(RUN_CELL_M);
    }
  });
});

describe('prop parts merge', () => {
  const draws = (kind: PropKind): number => {
    let n = 0;
    makeProp(kind).traverse((o) => {
      if ((o as Mesh).isMesh) n++;
    });
    return n;
  };

  it('a bench is one wood draw, a brazier a few materials, however many parts it has', () => {
    expect(draws('bench')).toBe(1);
    expect(draws('barrel')).toBeLessThanOrEqual(2);
    expect(draws('brazier')).toBeLessThanOrEqual(4);
  });

  it('keeps every triangle', () => {
    const tris = (kind: PropKind): number => {
      let t = 0;
      makeProp(kind).traverse((o) => {
        const m = o as Mesh;
        if (m.isMesh)
          t +=
            (m.geometry.index ? m.geometry.index.count : m.geometry.attributes['position']!.count) /
            3;
      });
      return t;
    };
    // bench: a top and two legs, 12 triangles a box
    expect(tris('bench')).toBe(36);
  });
});

describe('prop draw guard', () => {
  it('every prop kind a layout uses is at most six draws', async () => {
    const { allLayouts } = await import('../../src/level/layouts');
    const kinds = new Set<PropKind>();
    for (const { layout } of allLayouts()) for (const p of layout.props) kinds.add(p.kind);
    const over: string[] = [];
    for (const kind of kinds) {
      let n = 0;
      makeProp(kind, 4, 4, 1).traverse((o) => {
        if ((o as Mesh).isMesh) n++;
      });
      if (n > 6) over.push(`${kind}: ${n}`);
    }
    expect(over).toEqual([]);
  });
});
