import { describe, expect, it } from 'vitest';
import { Bone, Group, Mesh, Object3D } from 'three/webgpu';
import { freezeStatic, thawStatic } from '../../src/render/freeze-static';

function tree(): { root: Group; a: Mesh; b: Mesh } {
  const root = new Group();
  const mid = new Group();
  const a = new Mesh();
  const b = new Mesh();
  mid.position.set(3, 0, 4);
  a.position.set(1, 2, 0);
  mid.add(a, b);
  root.add(mid);
  return { root, a, b };
}

describe('freezeStatic', () => {
  it('settles world matrices once and stops recomposing', () => {
    const { root, a } = tree();
    const n = freezeStatic(root);
    expect(n).toBe(4);
    const e = a.matrixWorld.elements;
    expect([e[12], e[13], e[14]]).toEqual([4, 2, 4]);
    let composed = 0;
    const base = a.updateMatrix.bind(a);
    a.updateMatrix = () => {
      composed++;
      base();
    };
    root.updateMatrixWorld(true);
    root.updateMatrixWorld(true);
    expect(composed).toBe(0);
    expect(a.matrixWorldNeedsUpdate).toBe(false);
  });

  it('ignores moves until thawed', () => {
    const { root, a } = tree();
    freezeStatic(root);
    a.position.x = 50;
    root.updateMatrixWorld(true);
    expect(a.matrixWorld.elements[12]).toBe(4);
    thawStatic(root);
    root.updateMatrixWorld(true);
    expect(a.matrixWorld.elements[12]).toBe(53);
  });

  it('keeps dynamic subtrees and bones live', () => {
    const root = new Group();
    const live = new Group();
    live.userData.dynamic = true;
    const child = new Object3D();
    live.add(child);
    const bone = new Bone();
    root.add(live, bone, new Mesh());
    expect(freezeStatic(root)).toBe(2);
    expect(live.matrixAutoUpdate).toBe(true);
    expect(child.matrixAutoUpdate).toBe(true);
    expect(bone.matrixAutoUpdate).toBe(true);
  });

  it('counts only nodes it changed', () => {
    const { root } = tree();
    expect(freezeStatic(root)).toBe(4);
    expect(freezeStatic(root)).toBe(0);
  });
});
