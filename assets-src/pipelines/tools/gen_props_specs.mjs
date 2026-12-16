// gen_props_specs.mjs: writes specs/env/props.json (ART-18), the shared prop kit of pack set-11-props:
// bare winter trees (M15 Delaware and any December or January map), a rock family, and the log corduroy road.
// Trees reuse the ART-12 bare twig cards and bark scans (no new textures); rocks use the fieldstone scan, the road
// uses the rough-timber scan. Builders: common/envkit2.py (rock, corduroy) and common/treegen.py.
// Run: node assets-src/pipelines/tools/gen_props_specs.mjs  (idempotent, same input -> same file)
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SPECS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'specs', 'env');
const tree = (o) => ({ kind: 'tree', budget: 'tree', set: 'props', lods: 2, bark: 'bark_oak', cards: ['bare_a', 'bare_b'], state: 'bare', droop: 0.4, wander: 0.45, tropism: 0.08, secondaries: 5, tertiary: 3, ...o });
const assets = {
  tree_wi_oak_a: tree({ species: 'oak', title: 'White oak bare in December, open-grown spreading crown, twig sprays only', seed: 211, height: 15, crown: 8, clear: 2.5, trunkR: 0.52, forkR: 0.36, primaries: 8, elev: [12, 48], droop: 0.5, wander: 0.5, tropism: 0.07, cardCount: 250, cardSize: [2.2, 1.7], lod1: { cardCount: 54, cardScale: 1.9 } }),
  tree_wi_oak_b: tree({ species: 'oak', title: 'Red oak bare in winter, taller and more upright', seed: 223, height: 18, crown: 6.2, clear: 3.8, trunkR: 0.46, forkR: 0.3, primaries: 7, elev: [28, 62], droop: 0.3, wander: 0.35, tropism: 0.1, cardCount: 225, cardSize: [2.08, 1.63], lod1: { cardCount: 50, cardScale: 1.9 } }),
  tree_wi_elm_a: tree({ species: 'elm', title: 'American elm bare in winter, vase-shaped, drooping outer twigs', seed: 237, height: 20, crown: 7.2, clear: 5, trunkR: 0.46, forkR: 0.38, primaries: 5, elev: [52, 72], droop: 0.85, wander: 0.25, tropism: 0.02, vase: true, cards: ['bare_b', 'bare_a'], cardCount: 260, cardSize: [1.95, 1.56], lod1: { cardCount: 56, cardScale: 1.9 } }),
};
const rock = (o) => ({ kind: 'rock', budget: 'rock', set: 'props', lods: 3, ...o });
Object.assign(assets, {
  rk_boulder_a: rock({ title: 'Rounded granite boulder, 1.7 by 1.4 m, weathered, a third sunk in the ground (field boulder)', size: [1.7, 1.4, 1.1], cuts: 4, depth: [0.7, 0.92], noise: 0.04, seed: 301 }),
  rk_boulder_b: rock({ title: 'Angular boulder, 1.2 by 1.1 m and 1.5 m high, split faces (ridge fieldstone)', size: [1.2, 1.1, 1.5], cuts: 9, depth: [0.5, 0.72], noise: 0.025, seed: 307, flatBottom: 0.45 }),
  rk_ledge: rock({ title: 'Flat-topped ledge outcrop, 3 by 1.8 m, 0.8 m high (ridge crest rock band)', size: [3, 1.8, 0.8], cuts: 7, depth: [0.55, 0.8], noise: 0.03, flatTop: 0.7, seed: 311 }),
  rk_cluster: { kind: 'rock', budget: 'rockcluster', set: 'props', lods: 3, title: 'Rock cluster: one 1 m stone with five smaller stones around it, about 2.8 by 2.4 m (scree and outcrop litter)', cluster: 5, size: [1.1, 0.95, 0.75], span: [2.8, 2.4], cuts: 7, depth: [0.52, 0.75], noise: 0.04, seed: 317 },
});
const co = (o) => ({ kind: 'corduroy', budget: 'corduroy', set: 'props', lods: 3, W: 3.6, logR: 0.1, ...o });
Object.assign(assets, {
  co_road_a: co({ title: 'Corduroy road, intact: 6 m of split-pole logs laid crosswise on two stringers over a mud bed, 3.6 m wide (swamp and wet-ground road)', L: 6, pitch: 0.2, seed: 401 }),
  co_road_b: co({ title: 'Corduroy road, worn: 6 m with gaps, shifted and sunk logs and mud over the stringers', L: 6, pitch: 0.2, worn: 0.18, seed: 409 }),
  co_road_end: co({ title: 'Corduroy road end: 3 m of logs sinking into mud, spaced wider toward the open end', L: 3, pitch: 0.2, taper: true, seed: 419 }),
});
const wg = (o) => ({ kind: 'wagon', budget: 'wagon', set: 'props', lods: 3, ...o });
Object.assign(assets, {
  pr_wagon_covered: wg({ title: 'Army baggage wagon with a canvas cover on bows, four wheels, tongue toward -Y (baggage and hospital wagons of the Carolina armies; design estimate)', cover: true, seed: 431 }),
  pr_wagon_open: wg({ title: 'Army wagon, open, loaded with crates and two barrels (supply wagon; design estimate)', cover: false, seed: 433 }),
  pr_limber: { kind: 'limber', budget: 'limber', set: 'props', lods: 3, title: 'Field-gun limber: two 1.3 m wheels, ammunition chest with iron straps, pintle hook at the rear, pole with splinter bar to the front (the grasshopper three-pounders at Cowpens and the guns of Camden; design estimate)', wheel: 0.66, seed: 439 },
});
// ART-25: the M6 (Edge Hill, Bushy Run 1763) props: flour stacks, a litter, a packhorse flour load. Built by common/envkit7.py.
Object.assign(assets, {
  pr_flour_stack_a: { buildScript: '69_props_detail_build.py', kind: 'flourstack', budget: 'flourstack', set: 'props', lods: 3, title: "Stack of flour bags, four courses (Bouquet's convoy, Bushy Run 1763: the wounded were covered with flour bags; design estimate)", rows: 4, seed: 441 },
  pr_flour_stack_b: { buildScript: '69_props_detail_build.py', kind: 'flourstack', budget: 'flourstack', set: 'props', lods: 3, title: 'Small stack of flour bags, three courses (design estimate)', rows: 3, seed: 443 },
  pr_litter: { kind: 'litter', budget: 'litter', set: 'props', lods: 3, title: 'Hand litter for the wounded: two poles, a blanket bed, a rolled coat (design estimate)', seed: 449 },
  pr_flour_pack: { buildScript: '69_props_detail_build.py', kind: 'flourpack', budget: 'flourpack', set: 'props', lods: 3, title: 'Packhorse flour load: pack saddle with a sack slung on each side and one on top (design estimate; origin at the horse back)', seed: 457 },
});
// ART-37: the split field gun of the gun drill (carriage, barrel and two wheels as separate nodes under each LOD node). Built by 68_fieldgun_build.py with common/envkit8.py.
Object.assign(assets, {
  pr_gun_6pdr: { kind: 'fieldgun_split', budget: 'fieldgun', set: 'props', lods: 3, buildScript: '68_fieldgun_build.py', title: 'Six-pounder field gun with a recoil-capable barrel: bronze tube 1.6 m with trunnions on a static carriage (axletree, bracket cheeks, sloped trail, spade) and two 1.3 m spoked wheels; the LOD node is the carriage and its children are the barrel (origin on the trunnion axis) and the two wheels (origin on the hubs); muzzle toward -Y (glTF +Z) (gun drill; Light 6-pdr size is a type estimate)', wheel: 0.66, seed: 463 },
});
const doc = { $comment: 'ART-18 prop kit specs for pack set-11-props, written by tools/gen_props_specs.mjs (do not hand edit). Same format as landmarks.json. Rocks and the corduroy road build with common/envkit3.py, the wagons with common/envkit6.py and the limber with common/envkit7.py (53_env2_build.py), the winter trees with common/treegen.py (56_tree_build.py). Metres, Z up.', version: 1, flatMaterials: {}, assets };
writeFileSync(path.join(SPECS, 'props.json'), `${JSON.stringify(doc, null, 1)}\n`);
console.log(`props.json: ${Object.keys(assets).length} assets`);
