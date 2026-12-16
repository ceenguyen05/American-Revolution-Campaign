// gen_yorktown_specs.mjs: writes specs/env/yorktown.json (ART-22), the assets of pack set-10-yorktown (M23: the Redoubts crop with Redoubt 10 on the
// York River bluff, Redoubt 9, the allied siege lines, and Surrender Field): earth parapets with fascine or gabion facing, a corner piece, a battery
// parapet with embrasures, fraise, palisade, abatis, gabion rows and fascine stacks; canvas tents, a field gun, army wagons; Tidewater farm buildings
// and a shell-damaged brick house; rail and post fences; the river bluff strip. Houses and the like build with common/envkit.py and envkit2.py, the
// ruin with envkit5.py, the rest with envkit6.py (67_yorktown_build.py). Dimensions are estimates from works types and published descriptions
// (G in docs/research/maps-and-geography.md), not surveys; the park plans and the Berthier and Bauman engineer plans have not been opened.
// Run: node assets-src/pipelines/tools/gen_yorktown_specs.mjs  (idempotent, same input -> same file)
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SPECS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'specs', 'env');
const SET = 'yorktown';
const bays = (n, a, b) => Array.from({ length: n }, (_, i) => +(a + ((b - a) * i) / (n - 1)).toFixed(3));
const roof = (o = {}) => ({ mat: 'shingle', thick: 0.09, eave: 0.4, rake: 0.3, ...o });
const house = (o) => ({ ...(o.budget === 'barn' && String(o.wall).startsWith('boards') ? { battens: { pitch: 0.55, w: 0.08 }, rafterTails: true } : {}), kind: 'house', budget: 'building', set: SET, lods: 3, trim: 'lime_white', cornerBoards: true, ...o });
const assets = {
  // ---- siege works
  ys_parapet_a: { kind: 'earthwork', budget: 'earthwork', set: SET, lods: 3, title: 'Earth parapet section, 6 m along +X: 2.2 m high, steep brush-fascine facing on the outside (-Y), flat top, banquette inside (+Y) (a siege redoubt or battery wall; type from the sources, not a survey; tiles along +X, ground is terrain)', L: 6, H: 2.2, facing: 'fascine', seed: 301 },
  ys_parapet_b: { kind: 'earthwork', budget: 'earthwork', set: SET, lods: 3, title: 'Earth parapet section, 6 m, gabion facing (two courses of wicker baskets) on the outside', L: 6, H: 2.2, facing: 'gabion', seed: 307 },
  ys_parapet_corner: { kind: 'earthwork', budget: 'earthwork', set: SET, lods: 3, title: 'Earth parapet salient corner, two legs of 5 m meeting at 90 degrees, turning toward +Y (the corner of a square redoubt; the start leg runs along +X, the second leg runs along +Y from x = 5)', L: 5, H: 2.2, facing: 'fascine', bend: 90, seed: 311 },
  ys_battery_parapet: { kind: 'earthwork', budget: 'earthwork', set: SET, lods: 3, title: 'Battery parapet, 9 m, two embrasures cut to a 1.05 m sill at x = 2.5 and 6.5 (gun battery of the allied lines; the gun stands on the +Y side)', L: 9, H: 2.2, facing: 'fascine', embrasures: [2.5, 6.5], seed: 313 },
  ys_fraise: { kind: 'fraise', budget: 'fraise', set: SET, lods: 3, title: 'Fraise panel, 6 m: sharpened stakes laid nearly flat on a rail and pointing outward (-Y) from the foot of the parapet (the sappers cut passages through it; Olney stepped "between two palisades")', L: 6, seed: 317 },
  ys_palisade: { kind: 'stockade', budget: 'stockade', set: SET, lods: 3, title: 'Palisade panel, 6 m, pointed upright pales 2.4 m high, two rails behind (set in the ditch before the parapet)', L: 6, H: 2.4, logR: 0.11, seed: 321 },
  ys_abatis_a: { kind: 'abatis', budget: 'abatis', set: SET, lods: 2, title: 'Abatis band, 8 m: felled trunks with the branched crowns toward the enemy (in front of Redoubts 9 and 10, about 25 paces from the parapet)', L: 8, trunks: 8, seed: 325 },
  ys_abatis_b: { kind: 'abatis', budget: 'abatis', set: SET, lods: 2, title: 'Abatis band, 5 m, shorter and denser', L: 5, trunks: 6, seed: 331 },
  ys_gabion_row: { kind: 'gabion', budget: 'gabion', set: SET, lods: 3, title: 'Gabion row, 6 m: wicker baskets 0.6 m wide and 0.9 m high filled with earth (a sap head, a battery cheek, a traverse)', L: 6, rows: 1, seed: 337 },
  ys_gabion_wall: { kind: 'gabion', budget: 'gabion', set: SET, lods: 3, title: 'Gabion wall, 6 m, two courses (1.8 m high)', L: 6, rows: 2, seed: 341 },
  ys_fascine_stack: { kind: 'fascines', budget: 'fascines', set: SET, lods: 3, title: 'Stack of fascines, 3 m bundles in four rows (siege stores behind the trench)', L: 3, rows: 4, seed: 347 },
  // ---- camp
  ys_tent_ridge: { kind: 'tent', budget: 'tent', set: SET, lods: 3, title: 'Canvas wall tent, 3.4 by 3.8 m, ridge pole, door flaps tied open at -Y (the Continental and militia tent of the siege camps)', type: 'ridge', W: 3.4, L: 3.8, H: 2.3, seed: 351 },
  ys_tent_marquee: { kind: 'tent', budget: 'tent', set: SET, lods: 3, title: 'Large canvas marquee, 5 by 8 m, 3.4 m ridge (an ambulance or hospital tent, a headquarters tent)', type: 'ridge', W: 5, L: 8, wall: 1.3, H: 3.4, door: 1.6, seed: 353 },
  ys_tent_bell: { kind: 'tent', budget: 'tent', set: SET, lods: 3, title: 'Round bell tent, 4.6 m across, 3.2 m high (French camp; the type, not a count)', type: 'bell', r: 2.3, H: 3.2, canvas: 'plaster__lime_white', seed: 357 },
  ys_fieldgun: { kind: 'fieldgun', budget: 'fieldgun', set: SET, lods: 3, title: 'Light field gun on its carriage: iron barrel, trail and two spoked wheels of 1.3 m; muzzle toward -Y (glTF +Z) (a 3 to 6 pounder, design estimate; the battery and the field-gun crews)', wheel: 0.66, seed: 361 },
  ys_wagon_covered: { kind: 'wagon', budget: 'wagon', set: SET, lods: 3, title: 'Army baggage wagon with a canvas cover on bows, four wheels, tongue toward -Y (the ammunition and baggage wagons; design estimate)', cover: true, seed: 367 },
  ys_wagon_open: { kind: 'wagon', budget: 'wagon', set: SET, lods: 3, title: 'Army wagon, open, loaded with crates and two barrels (supply wagon)', cover: false, seed: 371 },
  // ---- Tidewater farm and village
  ys_farmhouse: house({
    title: 'Tidewater farmhouse, one and a half storeys, weathered clapboard, brick gable chimneys, five bays (the type of the Moore house and the farms on Surrender Field; design estimate, not a survey)',
    W: 11.2, D: 7.4, zb: 0.45, profile: { kind: 'gable', zf: 4.0, zr: 6.6, ridgeY: 0 }, wall: 'clapboard__weathered_grey', trim: 'lime_white', roof: roof({ rake: 0.3 }),
    chimneys: [{ x: -5.2, y: 0, w: 1.7, d: 1.4, top: 1.1 }, { x: 5.2, y: 0, w: 1.7, d: 1.4, top: 1.1 }],
    front: { cols: bays(5, 0.12, 0.88), door: 2, doorW: 1.05, doorH: 2.1, winW: 0.95, sash: '9x6', storeys: [{ z: 0.9, h: 1.6, sash: '9x6' }] },
    back: { cols: [0.2, 0.5, 0.8], winW: 0.9, sash: '6x6', storeys: [{ z: 0.9, h: 1.5 }] },
    left: { cols: [0.5], winW: 0.9, sash: '6x6', storeys: [{ z: 0.9, h: 1.4 }, { z: 3.4, h: 0.9, sash: '4x4' }] },
    right: { cols: [0.5], winW: 0.9, sash: '6x6', storeys: [{ z: 0.9, h: 1.4 }, { z: 3.4, h: 0.9, sash: '4x4' }] },
  }),
  ys_brick_house: house({
    title: 'Georgian brick house, five bays, two storeys over a basement, belt course, pedimented door (the Nelson house type at Yorktown; design estimate, not the surveyed building)',
    cornerBoards: false, W: 12.6, D: 9.4, zb: 0.8, profile: { kind: 'gable', zf: 7.6, zr: 10.4, ridgeY: 0 }, wall: 'brick', roof: roof({ eave: 0.36, rake: 0.22 }), pediment: true,
    chimneys: [{ x: -4.9, y: 0, w: 1.8, d: 1.4, top: 1.1 }, { x: 4.9, y: 0, w: 1.8, d: 1.4, top: 1.1 }], belts: [{ z: 3.5, h: 0.22, paint: 'lime_white' }],
    front: { cols: bays(5, 0.1, 0.9), door: 2, doorW: 1.15, doorH: 2.35, winW: 1, sash: '12x12', storeys: [{ z: 1.1, h: 2, sash: '12x12' }, { z: 4.2, h: 2, sash: '12x12' }] },
    back: { cols: bays(5, 0.1, 0.9), winW: 1, sash: '12x12', storeys: [{ z: 1.1, h: 2 }, { z: 4.2, h: 1.9 }] },
    left: { cols: [0.3, 0.7], winW: 0.95, sash: '6x6', storeys: [{ z: 1.1, h: 1.8 }, { z: 4.2, h: 1.7 }] },
    right: { cols: [0.3, 0.7], winW: 0.95, sash: '6x6', storeys: [{ z: 1.1, h: 1.8 }, { z: 4.2, h: 1.7 }] },
  }),
  ys_kitchen: house({
    title: 'Detached kitchen: small frame building with a big brick end chimney, one door (Tidewater farm and town yard)',
    budget: 'barn', W: 5.6, D: 4.6, zb: 0.3, profile: { kind: 'gable', zf: 2.7, zr: 4.5, ridgeY: 0 }, wall: 'clapboard__weathered_brown', trim: 'weathered_grey', roof: roof({ eave: 0.35, rake: 0.25 }),
    chimney: { x: 2.4, y: 0, w: 1.8, d: 1.5, top: 1.0 },
    front: { cols: [0.3], door: 0, doorW: 0.95, doorH: 1.9, winW: 0.8, sash: '4x4', storeys: [{ z: 0.9, h: 1.0 }], doorMat: 'boards__stain_brown' },
  }),
  ys_tobacco_barn: house({
    title: 'Tobacco barn, vertical boards, wide shed roof with deep eaves, one big door on each long side (Tidewater tobacco house; for the crop stubble fields)',
    budget: 'barn', cornerBoards: false, W: 13.6, D: 8.4, zb: 0.35, profile: { kind: 'gable', zf: 4.4, zr: 7.0, ridgeY: 0 }, wall: 'boards__weathered_brown', trim: 'weathered_brown', roof: roof({ eave: 0.7, rake: 0.4 }),
    front: { list: [{ t: 'barndoor', u: 6.8, w: 2.6, h: 3 }], doorMat: 'boards__weathered_brown', recess: 0.1 },
    back: { list: [{ t: 'barndoor', u: 6.8, w: 2.6, h: 3 }], doorMat: 'boards__weathered_brown', recess: 0.1 },
  }),
  ys_barn: house({
    title: 'English barn, vertical boards, braced double doors on both long sides (farm barn)',
    budget: 'barn', cornerBoards: false, W: 12.2, D: 9.2, zb: 0.3, profile: { kind: 'gable', zf: 3.4, zr: 7.2, ridgeY: 0 }, wall: 'boards__weathered_brown', trim: 'weathered_brown', roof: roof(),
    front: { list: [{ t: 'barndoor', u: 6.1, w: 2.6, h: 2.8 }], doorMat: 'boards__weathered_brown', recess: 0.1 },
    back: { list: [{ t: 'barndoor', u: 6.1, w: 2.6, h: 2.8 }], doorMat: 'boards__weathered_brown', recess: 0.1 },
  }),
  ys_outbuilding: house({
    title: 'Farm outbuilding, boards and thatch (shed, hay barrack, wood house)',
    budget: 'barn', cornerBoards: false, W: 5, D: 4, zb: 0.25, profile: { kind: 'gable', zf: 2.2, zr: 3.7, ridgeY: 0 }, wall: 'boards__weathered_grey', trim: 'weathered_grey', roof: { mat: 'thatch', thick: 0.28, eave: 0.45, rake: 0.3 },
    front: { list: [{ t: 'door', u: 1.5, w: 1, h: 1.7 }], doorMat: 'boards__stain_brown' },
  }),
  ys_ruin_house: { kind: 'ruin', budget: 'ruin', set: SET, lods: 3, title: 'Brick house shell-damaged by the bombardment: one gable fallen to a stump, window gaps, chimney standing, rubble (Yorktown town; the siege guns shattered many of its houses; design estimate)', W: 11, D: 8, H: 7.0, t: 0.46, wall: 'brick', gableAxis: 'x', rise: 2.4, bay: 2.8, door: 5.5, rows: [[1.0, 2.2], [4.0, 5.3]], chimney: { wall: 'right', w: 1.9, d: 1.1, top: 1.4 }, beams: 3, rubble: 14, jag: 0.55, seed: 381 },
  // ---- fences and the bluff
  ys_rail_fence_a: { kind: 'splitrail', budget: 'fence', set: SET, lods: 2, title: 'Split-rail worm fence panel, 3 m (alternate with _b; the road fences of Surrender Field)', L: 3, amp: 0.4, rails: 5 },
  ys_rail_fence_b: { kind: 'splitrail', budget: 'fence', set: SET, lods: 2, title: 'Split-rail worm fence panel, 3 m, second layout', L: 3, amp: 0.36, rails: 5, seed: 9 },
  ys_post_rail: { kind: 'postrail', budget: 'fence', set: SET, lods: 2, title: 'Post-and-rail fence panel, 3 m', L: 3 },
  ys_bluff_a: { kind: 'bluff', budget: 'bluff', set: SET, lods: 3, title: 'York River bluff strip, 14 m along X, foot at z 0, 7 m high, eroded face toward -Y (Hatch: "the rest of the position has been destroyed by erosion of the cliffs"; backdrop piece for the north edge of the Redoubts crop)', L: 14, H: 7, depth: 3.5, seed: 391 },
  ys_bluff_b: { kind: 'bluff', budget: 'bluff', set: SET, lods: 3, title: 'York River bluff strip, 14 m, 9 m high, steeper', L: 14, H: 9, depth: 3.2, seed: 397 },
};
const doc = { $comment: 'ART-22 specs for pack set-10-yorktown, written by tools/gen_yorktown_specs.mjs (do not hand edit). Same format as landmarks.json. Built by 67_yorktown_build.py (envkit/envkit2 for buildings, fences, stockade, abatis; envkit5 ruin; envkit6 earthworks, fraise, gabions, fascines, tents, field gun, wagon, bluff). Metres, Z up.', version: 1, flatMaterials: {}, assets };
writeFileSync(path.join(SPECS, 'yorktown.json'), `${JSON.stringify(doc, null, 1)}\n`);
console.log(`yorktown.json: ${Object.keys(assets).length} assets`);
