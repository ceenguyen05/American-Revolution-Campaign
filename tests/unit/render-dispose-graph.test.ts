import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from 'three/webgpu';
import { disposeGraph } from '../../src/render/dispose-graph';

describe('disposeGraph', () => {
  it('disposes each geometry once, keeps materials, and detaches the root', () => {
    const scene = new Group();
    const level = new Group();
    scene.add(level);
    const shared = new BoxGeometry(1, 1, 1);
    const own = new BoxGeometry(2, 2, 2);
    const material = new MeshBasicMaterial();
    let geometryDisposed = 0;
    let materialDisposed = 0;
    shared.addEventListener('dispose', () => geometryDisposed++);
    own.addEventListener('dispose', () => geometryDisposed++);
    material.addEventListener('dispose', () => materialDisposed++);
    const inner = new Group();
    level.add(new Mesh(shared, material), new Mesh(shared, material), inner);
    inner.add(new Mesh(own, material));
    expect(disposeGraph(level)).toBe(2);
    expect(geometryDisposed).toBe(2);
    expect(materialDisposed).toBe(0);
    expect(level.parent).toBeNull();
  });

  it("fires each object's own dispose event, so its render object is let go (E-21)", () => {
    const level = new Group();
    const inner = new Group();
    const meshes = [
      new Mesh(new BoxGeometry(), new MeshBasicMaterial()),
      new Mesh(new BoxGeometry(), new MeshBasicMaterial()),
    ];
    level.add(inner, meshes[0]!);
    inner.add(meshes[1]!);
    const told = new Set<unknown>();
    for (const o of [level, inner, ...meshes]) o.addEventListener('dispose', () => told.add(o));
    disposeGraph(level);
    expect(told.size).toBe(4);
  });

  it('copes with objects that have no geometry', () => {
    const g = new Group();
    g.add(new Group());
    expect(disposeGraph(g)).toBe(0);
  });
});

describe('disposeLoaded (kit glbs)', () => {
  it('disposes geometry, material and its textures once each', async () => {
    const { disposeLoaded } = await import('../../src/render/env/kits');
    const { Texture } = await import('three/webgpu');
    const root = new Group();
    const geometry = new BoxGeometry(1, 1, 1);
    const map = new Texture();
    const normal = new Texture();
    const material = new MeshBasicMaterial({ map });
    (material as unknown as { normalMap: unknown }).normalMap = normal;
    let freed = 0;
    for (const o of [geometry, material, map, normal]) o.addEventListener('dispose', () => freed++);
    root.add(new Mesh(geometry, material), new Mesh(geometry, material));
    disposeLoaded(root);
    expect(freed).toBe(4);
  });
});
