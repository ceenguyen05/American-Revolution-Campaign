import { describe, expect, it } from 'vitest';
import { CapsuleGeometry, MeshStandardNodeMaterial, Scene } from 'three/webgpu';
import {
  SHOE_COLOR,
  SHOE_TOP,
  STOCKING_COLOR,
  STOCKING_TOP,
  legMark,
  paintLegs,
} from '../../src/gameplay/npc/placeholder-legs';
import { NpcView } from '../../src/gameplay/npc/npc-view';

describe('placeholder bodies wear stockings and shoes', () => {
  it('marks the feet as shoe, the calves as stocking and the rest as none', () => {
    expect(legMark(0)).toBe(2);
    expect(legMark(SHOE_TOP)).toBe(2);
    expect(legMark(SHOE_TOP + 0.01)).toBe(1);
    expect(legMark(STOCKING_TOP)).toBe(1);
    expect(legMark(STOCKING_TOP + 0.01)).toBe(0);
    expect(legMark(1.6)).toBe(0);
  });

  it('the body capsule has its sole at the height the material measures from', () => {
    const half = 0.25 + 1.2 / 2;
    const g = new CapsuleGeometry(0.25, 1.2, 3, 8);
    g.computeBoundingBox();
    expect(g.boundingBox!.min.y).toBeCloseTo(-half, 5);
    // The zones sit inside the body: the stocking stops under the knee, well under the waist.
    expect(STOCKING_TOP).toBeLessThan(0.6);
    expect(SHOE_TOP).toBeLessThan(STOCKING_TOP);
  });

  it('the shoe is darker than the stocking, and the material gets a colour node', () => {
    const lum = (hex: number): number =>
      0.2126 * ((hex >> 16) & 255) + 0.7152 * ((hex >> 8) & 255) + 0.0722 * (hex & 255);
    expect(lum(SHOE_COLOR)).toBeLessThan(lum(STOCKING_COLOR) / 4);
    const m = new MeshStandardNodeMaterial();
    expect(m.colorNode).toBeFalsy();
    paintLegs(m, -0.85);
    expect(m.colorNode).toBeTruthy();
  });

  it('the NPC view builds its body with the painted material, still one draw', () => {
    const scene = new Scene();
    const view = new NpcView(scene, {});
    const bodies = scene.children.find((c) => (c as { isInstancedMesh?: boolean }).isInstancedMesh);
    expect(bodies).toBeTruthy();
    const geo = (bodies as unknown as { geometry: CapsuleGeometry }).geometry;
    expect(geo.getAttribute('color')).toBeTruthy();
    const mat = (bodies as unknown as { material: MeshStandardNodeMaterial }).material;
    expect(mat.colorNode).toBeTruthy();
    view.dispose();
  });
});
