import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from 'three/webgpu';
import {
  LEAF_PAINTS,
  bakedPaint,
  leafPalette,
  leafSpecies,
  repaintLeaves,
  tintImpostor,
} from '../../src/render/env/leaf-paint';

function mapleScene(): Group {
  const g = new Group();
  for (const name of ['autumn_maple_orange', 'autumn_maple_red', 'autumn_maple_yellow']) {
    const m = new MeshBasicMaterial();
    m.name = `env_tree_leaf__${name}`;
    const p = LEAF_PAINTS[name]!;
    m.color.setRGB(p[0], p[1], p[2]);
    g.add(new Mesh(new BoxGeometry(1, 1, 1), m));
  }
  return g;
}

describe('leaf paint impostor tint', () => {
  it('a baked-red maple in summer keeps no red cast: red is cut by its real ratio, not a 0.3 floor', () => {
    const r = repaintLeaves(mapleScene(), 'tree_sa_maple_a', 'summer')!;
    expect(r).not.toBeNull();
    // Baked reds are 0.62 to 0.95, summer green has red 0.07 to 0.11: the multiplier is well under 0.3.
    expect(r.tint[0]).toBeLessThan(0.3);
    // Green and blue are lifted.
    expect(r.tint[1]).toBeGreaterThan(1);
    expect(r.tint[1]).toBeGreaterThan(r.tint[0] * 5);
  });

  it('the tinted impostor multiplies a baked red leaf into the summer paint', () => {
    const r = repaintLeaves(mapleScene(), 'tree_sa_maple_a', 'summer')!;
    const imp = new Group();
    const mat = new MeshBasicMaterial();
    imp.add(new Mesh(new BoxGeometry(1, 1, 1), mat));
    const out = tintImpostor(imp, r.tint);
    const c = (out.children[0] as Mesh<BoxGeometry, MeshBasicMaterial>).material.color;
    // A baked texel of the mean autumn red, tinted, ends up green-dominant.
    const baked = [0.62, 0.047, 0.018];
    const after = [baked[0]! * c.r, baked[1]! * c.g, baked[2]! * c.b];
    expect(after[1]).toBeGreaterThan(after[0]!);
    // The source impostor is not touched.
    expect(mat.color.r).toBe(1);
  });
});

describe('elm and apple leaf paints (env_tree_leaf2)', () => {
  it('reads the leaf2 material names and the new species', () => {
    expect(bakedPaint('env_tree_leaf2__summer_elm_a')).toBe('summer_elm_a');
    expect(bakedPaint('env_tree_leaf__autumn_maple_red')).toBe('autumn_maple_red');
    expect(bakedPaint('env_tree_bark')).toBeNull();
    expect(leafSpecies('tree_elm_a_leaf')).toBe('elm');
    expect(leafSpecies('tree_apple_b')).toBe('apple');
  });

  it('gives each season its own paint, and none for winter', () => {
    expect(leafPalette('elm', 'summer')).toEqual([
      LEAF_PAINTS.summer_elm_a,
      LEAF_PAINTS.summer_elm_b,
    ]);
    expect(leafPalette('elm', 'spring')).toEqual([
      LEAF_PAINTS.spring_elm_a,
      LEAF_PAINTS.spring_elm_b,
    ]);
    expect(leafPalette('elm', 'autumn')).toEqual([
      LEAF_PAINTS.autumn_elm_gold,
      LEAF_PAINTS.autumn_elm_yellow,
    ]);
    expect(leafPalette('apple', 'autumn')).toEqual([
      LEAF_PAINTS.autumn_apple_yellow,
      LEAF_PAINTS.autumn_apple_orange,
    ]);
    expect(leafPalette('apple', 'winter')).toBeNull();
  });

  it('repaints an elm built from leaf2 materials', () => {
    const g = new Group();
    for (const name of ['summer_elm_a', 'summer_elm_b']) {
      const m = new MeshBasicMaterial();
      m.name = 'env_tree_leaf2__' + name;
      g.add(new Mesh(new BoxGeometry(1, 1, 1), m));
    }
    const r = repaintLeaves(g, 'tree_elm_a_leaf', 'autumn')!;
    expect(r).not.toBeNull();
    expect(r.colours).toHaveLength(2);
    // Summer green to autumn gold: red goes up a lot, blue stays low.
    expect(r.tint[0]).toBeGreaterThan(5);
  });
});
