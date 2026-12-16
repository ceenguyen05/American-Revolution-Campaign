import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, type BufferGeometry } from 'three/webgpu';
import { disposeGraph } from '../../src/render/dispose-graph';
import { makeProp } from '../../src/level/props';
import type { PropKind } from '../../src/level/layout';

/**
 * L-47: taking a level down frees what it uploaded. `removeFromParent()` alone left every prop
 * geometry on the GPU (about 100 geometries a swap in M15); the level's disposer now goes through
 * `disposeGraph`, and props are built only under the level's group, so nothing is built outside it.
 */
function watch(root: Group): { disposed: Set<BufferGeometry>; all: Set<BufferGeometry> } {
  const all = new Set<BufferGeometry>();
  const disposed = new Set<BufferGeometry>();
  root.traverse((o) => {
    const g = (o as Mesh).geometry as BufferGeometry | undefined;
    if (!g || all.has(g)) return;
    all.add(g);
    g.addEventListener('dispose', () => disposed.add(g));
  });
  return { disposed, all };
}

describe('disposeGraph on a level group', () => {
  it('disposes every geometry of the real props and detaches the group', () => {
    const scene = new Group();
    const level = new Group();
    scene.add(level);
    const kinds: PropKind[] = ['bench', 'barrel', 'cart', 'gun', 'lantern', 'musket'];
    for (const kind of kinds) level.add(makeProp(kind, 4, 3));
    expect(level.children.length).toBeGreaterThan(0);
    const { disposed, all } = watch(level);
    expect(all.size).toBeGreaterThan(0);
    const n = disposeGraph(level);
    expect(n).toBe(all.size);
    expect(disposed.size).toBe(all.size);
    expect(level.parent).toBeNull();
    expect(scene.children).toHaveLength(0);
  });

  it('counts a shared geometry once and leaves materials alone', () => {
    const shared = new BoxGeometry(1, 1, 1);
    const material = new MeshBasicMaterial();
    let materialDisposed = false;
    material.addEventListener('dispose', () => (materialDisposed = true));
    const level = new Group();
    level.add(new Mesh(shared, material), new Mesh(shared, material));
    expect(disposeGraph(level)).toBe(1);
    expect(materialDisposed).toBe(false);
  });
});

describe('the level disposer', () => {
  const source = readFileSync('src/level/assemble.ts', 'utf8');
  it('takes the group down through disposeGraph, not removeFromParent alone', () => {
    expect(source).toContain("import { disposeGraph } from '../render/dispose-graph';");
    expect(source).toContain('disposers.push(() => disposeGraph(group));');
    expect(source).not.toContain('disposers.push(() => group.removeFromParent());');
  });

  it('adds every prop under the group (none built outside it to leak)', () => {
    const calls = source.split('makeProp(').length - 1;
    expect(calls).toBe(1); // the one call
    const at = source.indexOf('const obj = makeProp(');
    expect(source.indexOf('group.add(obj)', at)).toBeGreaterThan(at);
    expect(readFileSync('src/level/props.ts', 'utf8')).not.toMatch(/scene\.add\(|document\./);
  });
});
