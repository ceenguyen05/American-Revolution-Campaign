/**
 * Leaf-season paints (E-28). The frontier and Saratoga tree glbs carry their leaf cards as
 * `env_tree_leaf__<paint>` materials: one neutral grey leaf atlas, painted by the material's
 * `baseColorFactor` (specs/env/trees.json `factorPaints`, linear RGB). A mission's season
 * (`environment.season`) can therefore re-colour a tree without a new asset: this module picks
 * the paints for a species and season and swaps the leaf materials on a clone of the loaded
 * scene (geometry and every other material stay shared with the cache).
 *
 * Limits: `winter` has no bare-crown asset yet, so it keeps the baked paint. The crossed-quad
 * impostor is tinted by the ratio of the new paint to the baked one (an approximation; the
 * ring atlas keeps its baked colour).
 */
import type { Material, Object3D } from 'three/webgpu';

export type LeafSeason = 'spring' | 'summer' | 'autumn' | 'winter';
export type Rgb = readonly [number, number, number];

/** Paint name -> linear base colour factor (mirrors specs/env/trees.json `factorPaints`). */
export const LEAF_PAINTS: Readonly<Record<string, Rgb>> = {
  summer_oak_a: [0.07, 0.15, 0.028],
  summer_oak_b: [0.11, 0.19, 0.035],
  summer_chestnut_a: [0.055, 0.13, 0.026],
  summer_chestnut_b: [0.09, 0.17, 0.034],
  autumn_oak_a: [0.42, 0.136, 0.03],
  autumn_oak_b: [0.6, 0.26, 0.044],
  autumn_maple_red: [0.62, 0.047, 0.018],
  autumn_maple_orange: [0.93, 0.2, 0.022],
  autumn_maple_yellow: [0.95, 0.56, 0.062],
  // ART-25 (`env_tree_leaf2__`, specs/env/trees.json `tree_leaf2` factorPaints): elm and apple.
  summer_elm_a: [0.085, 0.17, 0.03],
  summer_elm_b: [0.105, 0.19, 0.036],
  summer_apple_a: [0.05, 0.14, 0.04],
  summer_apple_b: [0.07, 0.165, 0.046],
  autumn_elm_gold: [0.8, 0.52, 0.05],
  autumn_elm_yellow: [0.9, 0.64, 0.07],
  autumn_apple_yellow: [0.72, 0.5, 0.06],
  autumn_apple_orange: [0.62, 0.26, 0.04],
  spring_elm_a: [0.13, 0.23, 0.032],
  spring_elm_b: [0.15, 0.25, 0.036],
  spring_apple_a: [0.1, 0.2, 0.05],
  spring_apple_b: [0.12, 0.22, 0.055],
};

/** Spring is the summer green lifted toward yellow (fresh leaf). */
const SPRING_GAIN: Rgb = [1.6, 1.45, 1.2];

/** Leaf-card material prefixes: the oak, chestnut and maple atlas, and the elm and apple one (ART-25). */
const PREFIXES = ['env_tree_leaf__', 'env_tree_leaf2__'] as const;

export type LeafSpecies = 'oak' | 'chestnut' | 'maple' | 'elm' | 'apple';

/** The leaf species of a kit tree id (`tree_fr_oak_a` is `oak`), or null (pines, elms, apples). */
export function leafSpecies(id: string): LeafSpecies | null {
  const m = /(?:^|_)(oak|chestnut|maple|elm|apple)(?:_|$)/.exec(id);
  return m ? (m[1] as LeafSpecies) : null;
}

function mulRgb(c: Rgb, g: Rgb): Rgb {
  return [Math.min(1, c[0] * g[0]), Math.min(1, c[1] * g[1]), Math.min(1, c[2] * g[2])];
}

/**
 * The paint colours a species wears in a season, in material order (leaf material i takes
 * colour i modulo the length). Null when the season has no leaf paint (winter).
 */
export function leafPalette(species: LeafSpecies, season: LeafSeason): Rgb[] | null {
  const p = LEAF_PAINTS;
  if (species === 'elm' || species === 'apple') {
    // The leaf2 atlas carries its own paint for each season (no summer-times-gain spring).
    const pick = (season2: string, a: string, b: string): Rgb[] => [
      p[`${season2}_${species}_${a}`]!,
      p[`${season2}_${species}_${b}`]!,
    ];
    switch (season) {
      case 'summer':
        return pick('summer', 'a', 'b');
      case 'spring':
        return pick('spring', 'a', 'b');
      case 'autumn':
        return species === 'elm'
          ? pick('autumn', 'gold', 'yellow')
          : pick('autumn', 'yellow', 'orange');
      default:
        return null;
    }
  }
  const summer: Rgb[] =
    species === 'chestnut'
      ? [p.summer_chestnut_a!, p.summer_chestnut_b!]
      : [p.summer_oak_a!, p.summer_oak_b!];
  switch (season) {
    case 'summer':
      return summer;
    case 'spring':
      return summer.map((c) => mulRgb(c, SPRING_GAIN));
    case 'autumn':
      if (species === 'maple')
        return [p.autumn_maple_red!, p.autumn_maple_orange!, p.autumn_maple_yellow!];
      return species === 'chestnut'
        ? [p.autumn_oak_b!, p.autumn_oak_a!]
        : [p.autumn_oak_a!, p.autumn_oak_b!];
    default:
      return null;
  }
}

/** Name of a leaf material's baked paint (`env_tree_leaf__summer_oak_a` is `summer_oak_a`), or null. */
export function bakedPaint(materialName: string): string | null {
  for (const prefix of PREFIXES)
    if (materialName.startsWith(prefix)) return materialName.slice(prefix.length);
  return null;
}

interface ColoredMaterial extends Material {
  color?: { r: number; g: number; b: number; setRGB(r: number, g: number, b: number): unknown };
}

export interface LeafRepaint {
  scene: Object3D;
  /** Paint colour of each repainted leaf material, in the order used. */
  colours: Rgb[];
  /** Mean ratio of the new colour to the baked one, per channel (for the impostor). */
  tint: Rgb;
}

/**
 * The impostor's baked texture is the tree rendered with its baked paint, so new paint over baked
 * paint, per channel, is exactly the multiplier that turns it into the new tree. The bounds only
 * guard a near-zero baked channel. They used to be [0.3, 3]: a red maple (0.62, 0.047, 0.018)
 * turned summer green needs 0.11 on red, and the 0.3 floor left a red cast on every far tree.
 */
const RATIO_MIN = 0.02;
const RATIO_MAX = 8;
function clampRatio(v: number): number {
  return Math.min(RATIO_MAX, Math.max(RATIO_MIN, v));
}

/**
 * A clone of `scene` whose leaf materials wear the species' paints for `season`. Null when
 * the tree has no leaf-card materials, the species has no palette, or the season has none.
 * The input scene and its materials are not modified.
 */
export function repaintLeaves(scene: Object3D, id: string, season: LeafSeason): LeafRepaint | null {
  const species = leafSpecies(id);
  if (!species) return null;
  const palette = leafPalette(species, season);
  if (!palette) return null;
  const clone = scene.clone(true);
  const swapped = new Map<Material, Material>();
  const names: string[] = [];
  const colours: Rgb[] = [];
  const ratio = [0, 0, 0];
  clone.traverse((o) => {
    const mesh = o as unknown as { material?: Material | Material[] };
    const mats = mesh.material;
    if (!mats) return;
    const list = Array.isArray(mats) ? mats : [mats];
    const out = list.map((m) => {
      const baked = bakedPaint(m.name);
      if (baked === null) return m;
      let next = swapped.get(m);
      if (!next) {
        if (!names.includes(m.name)) names.push(m.name);
        next = m.clone();
        swapped.set(m, next);
      }
      return next;
    });
    mesh.material = Array.isArray(mats) ? out : out[0]!;
  });
  if (swapped.size === 0) return null;
  // Order by name so a/b stay a/b whatever the node order, then paint.
  names.sort();
  for (const [orig, next] of swapped) {
    const c = (next as ColoredMaterial).color;
    if (!c) continue;
    const i = names.indexOf(orig.name);
    const colour = palette[i % palette.length]!;
    const old = LEAF_PAINTS[bakedPaint(orig.name) ?? ''] ?? null;
    c.setRGB(colour[0], colour[1], colour[2]);
    colours.push(colour);
    if (old) for (let k = 0; k < 3; k++) ratio[k]! += colour[k]! / Math.max(0.01, old[k]!);
  }
  const n = Math.max(1, colours.length);
  const tint: Rgb = [
    clampRatio(ratio[0]! / n),
    clampRatio(ratio[1]! / n),
    clampRatio(ratio[2]! / n),
  ];
  return { scene: clone, colours, tint };
}

/**
 * A clone of an impostor scene with its materials tinted (crossed-quad impostor). The tint is the
 * exact new-over-baked paint ratio (see `clampRatio`), so hue and brightness both follow the paint.
 */
export function tintImpostor(scene: Object3D, tint: Rgb): Object3D {
  const clone = scene.clone(true);
  const k = tint;
  clone.traverse((o) => {
    const mesh = o as unknown as { material?: Material };
    if (!mesh.material) return;
    const next = mesh.material.clone() as ColoredMaterial;
    next.color?.setRGB(k[0], k[1], k[2]);
    mesh.material = next;
  });
  return clone;
}
