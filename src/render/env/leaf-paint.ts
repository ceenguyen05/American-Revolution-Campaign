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
};

/** Spring is the summer green lifted toward yellow (fresh leaf). */
const SPRING_GAIN: Rgb = [1.6, 1.45, 1.2];

const PREFIX = 'env_tree_leaf__';

export type LeafSpecies = 'oak' | 'chestnut' | 'maple';

/** The leaf species of a kit tree id (`tree_fr_oak_a` is `oak`), or null (pines, elms, apples). */
export function leafSpecies(id: string): LeafSpecies | null {
  const m = /(?:^|_)(oak|chestnut|maple)(?:_|$)/.exec(id);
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

export function isSeason(v: unknown): v is LeafSeason {
  return v === 'spring' || v === 'summer' || v === 'autumn' || v === 'winter';
}

/** Name of a leaf material's baked paint (`env_tree_leaf__summer_oak_a` is `summer_oak_a`), or null. */
export function bakedPaint(materialName: string): string | null {
  return materialName.startsWith(PREFIX) ? materialName.slice(PREFIX.length) : null;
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
    Math.min(3, Math.max(0.3, ratio[0]! / n)),
    Math.min(3, Math.max(0.3, ratio[1]! / n)),
    Math.min(3, Math.max(0.3, ratio[2]! / n)),
  ];
  return { scene: clone, colours, tint };
}

/**
 * A clone of an impostor scene with its materials tinted (crossed-quad impostor). The tint is
 * normalised so its brightest channel is 1: the impostor's own light stays, only the hue moves.
 */
export function tintImpostor(scene: Object3D, tint: Rgb): Object3D {
  const clone = scene.clone(true);
  const peak = Math.max(tint[0], tint[1], tint[2]);
  const k: Rgb = [tint[0] / peak, tint[1] / peak, tint[2] / peak];
  clone.traverse((o) => {
    const mesh = o as unknown as { material?: Material };
    if (!mesh.material) return;
    const next = mesh.material.clone() as ColoredMaterial;
    next.color?.setRGB(k[0], k[1], k[2]);
    mesh.material = next;
  });
  return clone;
}
