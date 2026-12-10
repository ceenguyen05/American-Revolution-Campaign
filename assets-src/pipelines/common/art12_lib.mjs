// ART-12 shared helpers: spec and library loading for the landmark, tree and sky steps.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { ASSETS_SRC, SPECS_DIR, readJson } from './state.mjs';

export const SHARED = path.join(ASSETS_SRC, 'out', 'shared', 'env');
export const TIERS = ['512', '1k', '2k'];
// ART-17: leaf and wheat cards (54_tree_textures, material tree_leaf) live outside every pack; a set that uses them copies the files.
export const LEAF = path.join(ASSETS_SRC, 'out', 'shared', 'env-leaf');
// ART-19: snow and river ice (66_winter_textures, set-07-delaware) live in their own folder, copied by the set build like the leaf cards.
export const WINTER = path.join(ASSETS_SRC, 'out', 'shared', 'env-winter');
/** Source file of a library texture: the shared ART-11/12 folder, else the leaf folder, else the winter folder. */
export function texFile(tier, name) {
  const a = path.join(SHARED, 'tex', tier, `${name}.ktx2`);
  if (existsSync(a)) return a;
  const l = path.join(LEAF, 'tex', tier, `${name}.ktx2`);
  if (existsSync(l)) return l;
  const w = path.join(WINTER, 'tex', tier, `${name}.ktx2`);
  return existsSync(w) ? w : a;
}

export function loadSpecs() {
  const lm = readJson(path.join(SPECS_DIR, 'env', 'landmarks.json'));
  const setsFile = path.join(SPECS_DIR, 'env', 'sets.json'); // ART-17
  if (existsSync(setsFile)) { const st = readJson(setsFile); lm.assets = { ...lm.assets, ...st.assets }; lm.flatMaterials = { ...lm.flatMaterials, ...(st.flatMaterials ?? {}) }; }
  const propsFile = path.join(SPECS_DIR, 'env', 'props.json'); // ART-18: set-11-props (winter trees, rocks, corduroy road)
  if (existsSync(propsFile)) { const pr = readJson(propsFile); lm.assets = { ...lm.assets, ...pr.assets }; }
  const delFile = path.join(SPECS_DIR, 'env', 'delaware.json'); // ART-19: set-07-delaware (Trenton, ferry, winter props)
  if (existsSync(delFile)) { const de = readJson(delFile); lm.assets = { ...lm.assets, ...de.assets }; lm.flatMaterials = { ...lm.flatMaterials, ...(de.flatMaterials ?? {}) }; }
  const nyFile = path.join(SPECS_DIR, 'env', 'newyork.json'); // ART-21: set-06-new-york (Brooklyn ferry shore, lower Manhattan, burned district)
  if (existsSync(nyFile)) { const ny = readJson(nyFile); lm.assets = { ...lm.assets, ...ny.assets }; lm.flatMaterials = { ...lm.flatMaterials, ...(ny.flatMaterials ?? {}) }; }
  const ysFile = path.join(SPECS_DIR, 'env', 'yorktown.json'); // ART-22: set-10-yorktown (siege works, camp, Tidewater farm, river bluff)
  if (existsSync(ysFile)) { const ys = readJson(ysFile); lm.assets = { ...lm.assets, ...ys.assets }; lm.flatMaterials = { ...lm.flatMaterials, ...(ys.flatMaterials ?? {}) }; }
  const treesFile = path.join(SPECS_DIR, 'env', 'trees.json');
  const trees = existsSync(treesFile) ? readJson(treesFile) : { assets: {}, flatMaterials: {} };
  return { assets: { ...lm.assets, ...trees.assets }, flat: { ...lm.flatMaterials, ...(trees.flatMaterials ?? {}) }, landmarks: lm, trees };
}

export function loadLibrary() {
  const env = readJson(path.join(SHARED, 'env-materials.json'));
  const treeFile = path.join(SHARED, 'tree-materials.json');
  const trees = existsSync(treeFile) ? readJson(treeFile) : { materials: {} };
  const leafFile = path.join(LEAF, 'leaf-materials.json');
  const leaf = existsSync(leafFile) ? readJson(leafFile) : { materials: {} };
  const winterFile = path.join(WINTER, 'winter-materials.json'); // not in `files`: adding it would make every existing asset re-optimize
  const winter = existsSync(winterFile) ? readJson(winterFile) : { materials: {} };
  return { materials: { ...env.materials, ...trees.materials, ...leaf.materials, ...winter.materials }, paints: env.paints, files: [path.join(SHARED, 'env-materials.json'), ...(existsSync(treeFile) ? [treeFile] : []), ...(existsSync(leafFile) ? [leafFile] : [])] };
}
