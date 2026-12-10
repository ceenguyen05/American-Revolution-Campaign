// gen_set_specs.mjs: writes specs/env/sets.json (ART-17), the buildings and field props of the two later location sets,
// set-03-frontier (Pennsylvania and Virginia backcountry, Laurel Highlands, Mohawk Valley ravine: M1, M3, M4, M5, M6, M16)
// and set-08-saratoga (Barber wheatfields, Balcarres and Breymann works, Neilson farm: M17). ART-11 types are derived from
// specs/env/assets.json; new generators (log cabin, stockade, breastwork, abatis, standing grain) live in common/envkit2.py.
// Dimensions are estimates from building types and published descriptions (G in docs/research/maps-and-geography.md), not surveys.
// Usage: node assets-src/pipelines/tools/gen_set_specs.mjs   (idempotent)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SPECS = path.join(HERE, '..', 'specs', 'env');
const base = JSON.parse(readFileSync(path.join(SPECS, 'assets.json'), 'utf8')).assets;
const derive = (src, over) => ({ ...structuredClone(base[src]), ...over });

const A = {};
const cabin = (set, over) => ({
  kind: 'logcabin', budget: 'logcabin', set,
  W: 6.1, D: 4.9, courses: 9, logD: 0.26, sill: 0.32, notch: 0.3,
  door: { u: -1.0, w: 0.95, h: 1.85 },
  windows: [{ wall: 'back', u: 0.9, w: 0.55, h: 0.6, z: 1.15 }, { wall: 'left', u: 0.0, w: 0.55, h: 0.6, z: 1.15 }],
  chimney: true, lods: 3, seed: 5, ...over,
});

// ------------------------------------------------------------------ set-03-frontier (key env-frontier/)
A.fr_log_cabin = cabin('frontier', { title: 'Round-log cabin, 20 by 16 ft, saddle-notched corners, plank door, riven-board roof, fieldstone gable chimney (backcountry homestead type; the Walk, the Road South, Great Meadows, Oriskany)' });
A.fr_log_crib = cabin('frontier', { title: 'Small log outbuilding: corn crib or stable, no chimney, one low door', W: 4.2, D: 3.6, courses: 7, windows: [], chimney: false, door: { u: 0.0, w: 0.9, h: 1.6 }, seed: 6 });
A.fr_stockade_a = { kind: 'stockade', budget: 'stockade', set: 'frontier', title: 'Log stockade panel, 6 m, pointed upright logs about 11 ft, two rails behind (Fort Necessity and Pennsylvania frontier posts)', L: 6.0, H: 3.4, seed: 3, lods: 3 };
A.fr_stockade_gate = { kind: 'stockade', budget: 'stockade', set: 'frontier', title: 'Stockade gate: two tall posts, a lintel, two plank leaves, short returns each side (anchor for the door)', L: 6.0, H: 3.4, gate: true, gap: 3.2, seed: 4, lods: 3 };
A.fr_shed = derive('bldg_outbuilding_thatch', { title: 'Outbuilding, boards and thatch (frontier shed, hay barrack, wood house)', set: 'frontier' });
A.fr_farmhouse = derive('bldg_farmhouse_cape', { title: 'Frame farmhouse, Cape type, clapboard (Shenandoah and Cumberland valley farm)', set: 'frontier' });
A.fr_rail_fence_a = derive('fence_split_rail_a', { set: 'frontier', title: 'Split-rail worm fence panel, 3 m (alternate with _b)' });
A.fr_rail_fence_b = derive('fence_split_rail_b', { set: 'frontier', title: 'Split-rail worm fence panel, 3 m, mirrored' });
A.fr_post_rail = derive('fence_post_rail', { set: 'frontier', title: 'Post-and-rail fence panel, 3 m' });
A.fr_crop_grain = { kind: 'crop', budget: 'crop', set: 'frontier', title: 'Standing grain patch, 8 by 8 m (valley field, rye or wheat in July), crossed cards', W: 8.0, D: 8.0, height: 1.05, seed: 21, lods: 3 };

// ------------------------------------------------------------------ set-08-saratoga (key env-saratoga/)
A.sa_neilson_house = derive('bldg_farmhouse_saltbox', {
  title: 'Neilson farmhouse type: small frame house, clapboard, central chimney, one and a half storeys (Saratoga; layout from the type, not measured)',
  set: 'saratoga', wall: 'clapboard__weathered_grey', trim: 'weathered_grey',
});
A.sa_barn = derive('bldg_barn', { title: 'Farm barn, vertical boards, double doors (Barber and Neilson farms)', set: 'saratoga' });
A.sa_outbuilding = derive('bldg_outbuilding_thatch', { title: 'Farm outbuilding, boards and thatch', set: 'saratoga' });
A.sa_log_cabin = cabin('saratoga', { title: 'Round-log cabin, farm worker or settler type (Saratoga farms; log buildings are recorded on the Bemis Heights ground)', seed: 7 });
A.sa_breastwork_a = { kind: 'breastwork', budget: 'breastwork', set: 'saratoga', title: 'Log and earth breastwork, 6 m, five courses of logs between stakes, earth bank behind (Balcarres and Breymann works; the log face toward -Y)', L: 6.0, H: 1.5, bank: 2.6, seed: 9, lods: 3 };
A.sa_breastwork_b = { kind: 'breastwork', budget: 'breastwork', set: 'saratoga', title: 'Log and earth breastwork, 4 m, a little higher', L: 4.0, H: 1.7, bank: 2.8, seed: 10, lods: 3 };
A.sa_abatis = { kind: 'abatis', budget: 'abatis', set: 'saratoga', title: 'Abatis band, 8 m: felled trunks with the branched crowns toward the enemy (in front of the redoubts)', L: 8.0, trunks: 8, seed: 15, lods: 2 };
A.sa_crop_wheat_a = { kind: 'crop', budget: 'crop', set: 'saratoga', title: 'Standing wheat patch, 10 by 10 m, ripe straw (Barber wheatfield, 7 October)', W: 10.0, D: 10.0, height: 1.1, seed: 31, lods: 3 };
A.sa_crop_wheat_b = { kind: 'crop', budget: 'crop', set: 'saratoga', title: 'Standing wheat patch, 6 by 12 m, paler stubble-and-straw mix', W: 6.0, D: 12.0, height: 0.95, seed: 33, paints: ['wheat_pale', 'wheat_gold'], lods: 3 };
A.sa_rail_fence_a = derive('fence_split_rail_a', { set: 'saratoga', title: 'Split-rail worm fence panel, 3 m (alternate with _b)' });
A.sa_rail_fence_b = derive('fence_split_rail_b', { set: 'saratoga', title: 'Split-rail worm fence panel, 3 m, mirrored' });
A.sa_post_rail = derive('fence_post_rail', { set: 'saratoga', title: 'Post-and-rail fence panel, 3 m' });

// ------------------------------------------------------------------ set-09-carolinas (key env-carolinas/), ART-20
// Backcountry of the Carolinas and the Piedmont (M20 Camden, M21 Kings Mountain, M22 Cowpens): round-log cabins and farm buildings,
// split-rail fences, a few frame outbuildings, rough log works. Trees and rocks are in set-11-props; no new tree work. Same builders as the frontier set.
A.cb_log_cabin_a = cabin('carolinas', { title: 'Round-log cabin, single pen, 19 by 15 ft, saddle-notched corners, riven-board roof, fieldstone gable chimney (Carolina and Piedmont backcountry homestead type)', W: 5.8, D: 4.7, courses: 9, seed: 11 });
A.cb_log_cabin_b = cabin('carolinas', { title: 'Large round-log house, two pens under one roof, 28 by 16 ft, central door, two windows, fieldstone gable chimney (a better-off backcountry farm; design estimate)', W: 8.6, D: 4.9, courses: 10, logD: 0.27, door: { u: 0.0, w: 0.95, h: 1.9 }, windows: [{ wall: 'back', u: -2.0, w: 0.55, h: 0.6, z: 1.2 }, { wall: 'back', u: 2.0, w: 0.55, h: 0.6, z: 1.2 }, { wall: 'left', u: 0.0, w: 0.55, h: 0.6, z: 1.2 }], seed: 12 });
A.cb_log_cabin_c = cabin('carolinas', { title: 'Small tenant cabin, 15 by 14 ft, low walls, one shuttered opening, stick-and-mud look not modelled (clay chinking is a texture to do)', W: 4.6, D: 4.2, courses: 8, windows: [{ wall: 'back', u: 0.0, w: 0.5, h: 0.55, z: 1.1 }], seed: 13 });
A.cb_log_barn = { ...cabin('carolinas', { title: 'Round-log barn, 30 by 22 ft, hewn-pole roof of riven boards, one wide door, no chimney, no windows (backcountry farm barn)', W: 9.0, D: 6.8, courses: 11, logD: 0.28, windows: [], chimney: false, door: { u: 0.0, w: 2.1, h: 2.2 }, roofPitch: 28, seed: 14 }), budget: 'logcabin' };
A.cb_log_stable = cabin('carolinas', { title: 'Round-log stable, 20 by 14 ft, wide door, no chimney (horse and cow stable)', W: 6.1, D: 4.4, courses: 8, windows: [], chimney: false, door: { u: -0.8, w: 1.7, h: 1.9 }, seed: 17 });
A.cb_log_crib = cabin('carolinas', { title: 'Small log corn crib, no chimney, one low door', W: 4.2, D: 3.0, courses: 7, windows: [], chimney: false, door: { u: 0.0, w: 0.9, h: 1.5 }, seed: 15 });
A.cb_smokehouse = cabin('carolinas', { title: 'Log smokehouse, 11 by 11 ft, one small door, no windows, no chimney (meat house)', W: 3.4, D: 3.4, courses: 8, windows: [], chimney: false, door: { u: 0.0, w: 0.8, h: 1.55 }, seed: 16 });
A.cb_frame_house = derive('bldg_farmhouse_cape', { title: 'Frame farmhouse, Cape type, weathered clapboard (a settled Piedmont farm; rarer than the log houses)', set: 'carolinas', wall: 'clapboard__weathered_brown', trim: 'weathered_grey' });
A.cb_barn = derive('bldg_barn', { title: 'Frame barn, vertical boards, double doors (settled Piedmont farm)', set: 'carolinas' });
A.cb_outbuilding = derive('bldg_outbuilding_thatch', { title: 'Farm outbuilding, boards and thatch (wood house, hay barrack, dairy)', set: 'carolinas' });
A.cb_stockade_a = { kind: 'stockade', budget: 'stockade', set: 'carolinas', title: 'Rough log stockade panel, 6 m, pointed upright logs, two rails behind (cow pen, station and militia post)', L: 6.0, H: 3.0, seed: 23, lods: 3 };
A.cb_stockade_gate = { kind: 'stockade', budget: 'stockade', set: 'carolinas', title: 'Rough stockade gate with short returns (anchor for the door)', L: 6.0, H: 3.0, gate: true, gap: 3.0, seed: 24, lods: 3 };
A.cb_breastwork_a = { kind: 'breastwork', budget: 'breastwork', set: 'carolinas', title: 'Log breastwork, 6 m, felled logs piled four high between stakes, low earth bank behind (a hasty line of logs; the log face toward -Y)', L: 6.0, H: 1.3, bank: 1.8, seed: 29, lods: 3 };
A.cb_rail_fence_a = derive('fence_split_rail_a', { set: 'carolinas', title: 'Split-rail worm fence panel, 3 m (alternate with _b)' });
A.cb_rail_fence_b = derive('fence_split_rail_b', { set: 'carolinas', title: 'Split-rail worm fence panel, 3 m, mirrored' });
A.cb_post_rail = derive('fence_post_rail', { set: 'carolinas', title: 'Post-and-rail fence panel, 3 m' });
A.cb_wall_stone_a = derive('wall_stone_a', { set: 'carolinas', title: 'Dry-laid fieldstone field wall segment, 4 m' });
A.cb_wall_stone_b = derive('wall_stone_b', { set: 'carolinas', title: 'Dry-laid fieldstone field wall segment, 4 m, second layout' });

const out = {
  $comment: 'ART-17 set specs, written by tools/gen_set_specs.mjs (do not hand edit). Same format as landmarks.json. set: frontier (pack set-03-frontier, key env-frontier/) saratoga (pack set-08-saratoga, key env-saratoga/) or carolinas (pack set-09-carolinas, key env-carolinas/). The trees of both sets are in trees.json.',
  version: 1,
  flatMaterials: {},
  assets: A,
};
const file = path.join(SPECS, 'sets.json');
const text = `${JSON.stringify(out, null, 1)}\n`;
if (!existsSync(file) || readFileSync(file, 'utf8') !== text) { writeFileSync(file, text); console.log('wrote', file, Object.keys(A).length, 'assets'); } else console.log('unchanged', file);
