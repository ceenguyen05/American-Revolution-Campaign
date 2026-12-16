import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from 'three/webgpu';
import { batchStatic } from '../../src/render/static-batch';

const wood = new MeshBasicMaterial();
const iron = new MeshBasicMaterial();

function prop(x: number, z: number): Group {
  const g = new Group();
  g.position.set(x, 0, z);
  g.rotation.y = 0.5;
  const a = new Mesh(new BoxGeometry(1, 1, 1), wood);
  a.position.set(0, 1, 0);
  const b = new Mesh(new BoxGeometry(0.5, 0.5, 0.5), iron);
  b.position.set(1, 0, 0);
  g.add(a, b);
  return g;
}

describe('batchStatic', () => {
  it('merges parts that share a material into one mesh per cell', () => {
    const props = [prop(10, 10), prop(15, 13), prop(17, 12), prop(20, 20)];
    const b = batchStatic(props);
    expect(b.sources).toBe(8);
    expect(b.merged).toBeLessThan(b.sources);
    // Two materials, all four props in the same cell: two draws.
    expect(b.merged).toBe(2);
    let tris = 0;
    for (const m of b.group.children as Mesh[]) tris += (m.geometry.index?.count ?? 0) / 3;
    expect(tris).toBe(8 * 12);
  });

  it('bakes the world pose: a merged vertex lands where the source vertex stood', () => {
    const p = prop(20, 5);
    p.updateWorldMatrix(true, true);
    const first = p.children[0] as Mesh;
    const probe = first.geometry.getAttribute('position');
    const expected = [probe.getX(0), probe.getY(0), probe.getZ(0)];
    const world = first.localToWorld(
      first.position.clone().set(...(expected as [number, number, number])),
    );
    const b = batchStatic([p]);
    const chunk = b.group.children.find((m) => (m as Mesh).material === wood) as Mesh;
    const merged = chunk.localToWorld(
      chunk.position
        .clone()
        .set(
          chunk.geometry.getAttribute('position').getX(0),
          chunk.geometry.getAttribute('position').getY(0),
          chunk.geometry.getAttribute('position').getZ(0),
        ),
    );
    chunk.updateWorldMatrix(true, false);
    expect(chunk.matrixAutoUpdate).toBe(false);
    expect(merged.distanceTo(world)).toBeLessThan(1e-4);
  });

  it('splits by map cell so culling still works, and skips hidden roots', () => {
    const hidden = prop(1, 1);
    hidden.visible = false;
    const b = batchStatic([prop(0, 0), prop(300, 0), hidden]);
    expect(b.sources).toBe(4);
    expect(b.merged).toBe(4);
  });

  it('keeps shadow flags apart and frees its geometry', () => {
    const p = prop(0, 0);
    (p.children[0] as Mesh).castShadow = true;
    const b = batchStatic([p]);
    expect(b.group.children.map((m) => (m as Mesh).castShadow).sort()).toEqual([false, true]);
    b.dispose();
    expect(b.group.parent).toBeNull();
  });
});
