// gen_newyork_specs.mjs: writes specs/env/newyork.json (ART-21), the assets of pack set-06-new-york: the Brooklyn ferry shore of
// August 1776 (M14) and lower Manhattan of November 1783 (M24). Brick and clapboard row houses, a gentry house, Fraunces Tavern type,
// the Corporation House, the City Hall, warehouses, shipyard shed, market shed, wharves and the Hudson quay; the burned district
// (house shells, a church shell, standing chimneys, burnt foundations, canvas huts); the empty plinth and iron railing of Bowling Green;
// a dismounted gun and breached Fort George wall. Houses and the like build with common/envkit.py and envkit2.py, the ruins, huts,
// plinth, rail and gun with common/envkit5.py (65_newyork_build.py). Dimensions are estimates from building types and published
// descriptions (G in docs/research/maps-and-geography.md), not surveys; the Ratzer plan has not been opened.
// Run: node assets-src/pipelines/tools/gen_newyork_specs.mjs  (idempotent, same input -> same file)
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SPECS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'specs', 'env');
const SET = 'newyork';
const bays = (n, a, b) => Array.from({ length: n }, (_, i) => +(a + ((b - a) * i) / (n - 1)).toFixed(3));
const roof = (o = {}) => ({ mat: 'shingle', thick: 0.09, eave: 0.34, rake: 0.2, ...o });
const house = (o) => ({ ...(o.budget === 'barn' && String(o.wall).startsWith('boards') ? { battens: { pitch: 0.55, w: 0.08 }, rafterTails: true } : {}), kind: 'house', budget: 'building', set: SET, lods: 3, trim: 'lime_white', cornerBoards: false, ...o });
const stoop = (x, D) => ({ t: 'box', c: [x, -D / 2 - 0.55, 0.3], s: [1.7, 1.1, 0.6], mat: 'stone', maxLod: 1 });
const row = (o) => house({
  zb: 0.7, profile: { kind: 'gable', zf: 9.0, zr: 11.4, ridgeY: 0 }, roof: roof({ eave: 0.3, rake: 0.15 }),
  chimneys: [{ x: -2.7, y: 0, w: 1.4, d: 1.2, top: 1 }, { x: 2.7, y: 0, w: 1.4, d: 1.2, top: 1 }],
  ...o,
});
const assets = {
  ny_row_house_a: row({
    title: 'Brick row house, three bays, two and a half storeys over a stone basement, stoop, side-hall door (lower Manhattan and Brooklyn townhouse type, design estimate)',
    W: 7.4, D: 11, wall: 'brick', belts: [{ z: 3.4, h: 0.2, paint: 'lime_white' }], extras: [stoop(-2.4, 11)],
    front: { cols: [0.17, 0.5, 0.83], door: 0, doorW: 1.1, doorH: 2.25, winW: 0.95, sash: '12x12', storeys: [{ z: 1.1, h: 1.9, sash: '12x12' }, { z: 3.9, h: 1.8, sash: '12x12' }, { z: 6.3, h: 1.4, sash: '9x6' }] },
    back: { cols: [0.2, 0.5, 0.8], winW: 0.9, sash: '6x6', storeys: [{ z: 1.1, h: 1.8 }, { z: 3.9, h: 1.7 }, { z: 6.3, h: 1.3 }] },
    left: { cols: [0.3, 0.7], winW: 0.9, sash: '6x6', storeys: [{ z: 1.1, h: 1.6 }] },
    right: { cols: [0.3, 0.7], winW: 0.9, sash: '6x6', storeys: [{ z: 1.1, h: 1.6 }] },
  }),
  ny_row_house_b: row({
    title: 'Brick row house, four bays, two and a half storeys, centre-left door with a pediment, stoop (a better-off townhouse, design estimate)',
    W: 9.2, D: 11.4, wall: 'brick', pediment: true, belts: [{ z: 3.5, h: 0.22, paint: 'lime_white' }], extras: [stoop(-1.5, 11.4)],
    profile: { kind: 'gable', zf: 9.4, zr: 11.9, ridgeY: 0 }, chimneys: [{ x: -3.7, y: 0, w: 1.5, d: 1.2, top: 1 }, { x: 3.7, y: 0, w: 1.5, d: 1.2, top: 1 }],
    front: { cols: [0.12, 0.37, 0.63, 0.88], door: 1, doorW: 1.15, doorH: 2.3, winW: 1, sash: '12x12', storeys: [{ z: 1.1, h: 2, sash: '12x12' }, { z: 4.0, h: 1.9, sash: '12x12' }, { z: 6.5, h: 1.4, sash: '9x6' }] },
    back: { cols: [0.15, 0.4, 0.65, 0.88], winW: 0.9, sash: '6x6', storeys: [{ z: 1.1, h: 1.8 }, { z: 4.0, h: 1.7 }, { z: 6.5, h: 1.3 }] },
    left: { cols: [0.3, 0.7], winW: 0.9, sash: '6x6', storeys: [{ z: 1.1, h: 1.6 }] },
    right: { cols: [0.3, 0.7], winW: 0.9, sash: '6x6', storeys: [{ z: 1.1, h: 1.6 }] },
  }),
  ny_row_house_c: row({
    title: 'Narrow clapboard house, two bays, two and a half storeys, painted (artisan house, design estimate)',
    W: 6.2, D: 9.4, wall: 'clapboard__yellow_ochre', trim: 'weathered_grey', cornerBoards: true, zb: 0.5, profile: { kind: 'gable', zf: 7.0, zr: 9.4, ridgeY: 0 },
    chimneys: [{ x: -2.1, y: 0, w: 1.3, d: 1.1, top: 0.9 }, { x: 2.1, y: 0, w: 1.3, d: 1.1, top: 0.9 }],
    front: { cols: [0.25, 0.75], door: 0, doorW: 1, doorH: 2.1, winW: 0.9, sash: '9x6', storeys: [{ z: 0.9, h: 1.6, sash: '9x6' }, { z: 3.4, h: 1.5, sash: '6x6' }, { z: 5.6, h: 1.2, sash: '6x6' }] },
    back: { cols: [0.3, 0.7], winW: 0.9, sash: '6x6', storeys: [{ z: 0.9, h: 1.5 }, { z: 3.4, h: 1.4 }] },
    left: { cols: [0.5], winW: 0.9, sash: '6x6', storeys: [{ z: 0.9, h: 1.4 }] },
    right: { cols: [0.5], winW: 0.9, sash: '6x6', storeys: [{ z: 0.9, h: 1.4 }] },
  }),
  ny_gentry_house: house({
    title: 'Georgian brick house, five bays, pedimented door, gardens behind (a merchant house such as the Rapalje house; design estimate, not the surveyed building)',
    W: 11.2, D: 9, zb: 0.7, profile: { kind: 'gable', zf: 7.3, zr: 10, ridgeY: 0 }, wall: 'brick', roof: roof({ rake: 0.22 }), pediment: true,
    chimneys: [{ x: -4.3, y: 0, w: 1.7, d: 1.3, top: 1 }, { x: 4.3, y: 0, w: 1.7, d: 1.3, top: 1 }], belts: [{ z: 3.45, h: 0.22, paint: 'lime_white' }],
    front: { cols: bays(5, 0.1, 0.9), door: 2, doorW: 1.1, doorH: 2.3, winW: 1, sash: '12x12', storeys: [{ z: 1.05, h: 2, sash: '12x12' }, { z: 4.1, h: 1.9, sash: '9x6' }] },
    back: { cols: bays(5, 0.1, 0.9), winW: 1, sash: '12x12', storeys: [{ z: 1.05, h: 2 }, { z: 4.1, h: 1.9 }] },
    left: { cols: [0.3, 0.7], winW: 0.9, sash: '6x6', storeys: [{ z: 1.05, h: 1.8 }] },
    right: { cols: [0.3, 0.7], winW: 0.9, sash: '6x6', storeys: [{ z: 1.05, h: 1.8 }] },
  }),
  ny_gambrel_house: house({
    title: 'Wood gambrel house, clapboard, painted (waterfront and village house)',
    W: 9.6, D: 8.4, zb: 0.45, profile: { kind: 'gambrel', zf: 5, knee: [0.9, 2], zr: 8.4, ridgeY: 0 }, wall: 'clapboard__lime_white', trim: 'weathered_grey', roof: roof({ eave: 0.38, rake: 0.3 }), cornerBoards: true,
    chimney: { x: 0, y: 0, w: 2.2, d: 1.8, top: 0.9 },
    front: { cols: [0.15, 0.5, 0.85], door: 1, doorW: 1, doorH: 2.05, winW: 0.95, sash: '9x6', storeys: [{ z: 0.9, h: 1.5, sash: '9x6' }, { z: 3.2, h: 1.35, sash: '6x6' }] },
    back: { cols: [0.2, 0.8], winW: 0.95, sash: '6x6', storeys: [{ z: 0.9, h: 1.4 }, { z: 3.2, h: 1.3 }] },
    left: { cols: [0.35, 0.7], winW: 0.95, sash: '6x6', storeys: [{ z: 0.9, h: 1.4 }] },
    right: { cols: [0.35, 0.7], winW: 0.95, sash: '6x6', storeys: [{ z: 0.9, h: 1.4 }] },
  }),
  ny_frame_house: house({
    title: 'Two-storey frame house, weathered clapboard, gable roof (Brooklyn village house)',
    W: 9.6, D: 7.2, zb: 0.4, profile: { kind: 'gable', zf: 5.2, zr: 7.5, ridgeY: 0 }, wall: 'clapboard__weathered_grey', trim: 'weathered_brown', roof: roof({ eave: 0.36, rake: 0.28 }), cornerBoards: true,
    chimney: { x: 0, y: 0, w: 2.1, d: 1.7, top: 0.9 },
    front: { cols: [0.14, 0.34, 0.5, 0.66, 0.86], door: 2, doorW: 0.95, doorH: 2.05, winW: 0.9, sash: '6x6', doorMat: 'boards__stain_brown', storeys: [{ z: 0.85, h: 1.55 }, { z: 3.0, h: 1.4 }] },
    back: { cols: [0.3, 0.7], winW: 0.9, sash: '6x6', storeys: [{ z: 0.85, h: 1.5 }, { z: 3.0, h: 1.4 }] },
    left: { cols: [0.5], winW: 0.9, sash: '6x6', storeys: [{ z: 0.85, h: 1.4 }] },
    right: { cols: [0.5], winW: 0.9, sash: '6x6', storeys: [{ z: 0.85, h: 1.4 }] },
  }),
  ny_fraunces_tavern: house({
    title: 'Georgian brick tavern, five bays, three storeys, pedimented door, belt course (the Fraunces Tavern type at Pearl and Broad; design estimate from the building type, not the surveyed fabric, which was altered after 1783)',
    budget: 'tavern', W: 14.4, D: 10.8, zb: 0.7, profile: { kind: 'gable', zf: 9.3, zr: 12.0, ridgeY: 0 }, wall: 'brick', roof: roof({ eave: 0.34, rake: 0.22 }), pediment: true,
    chimneys: [{ x: -5.6, y: 0, w: 1.8, d: 1.4, top: 1 }, { x: 5.6, y: 0, w: 1.8, d: 1.4, top: 1 }], belts: [{ z: 3.5, h: 0.22, paint: 'lime_white' }, { z: 6.2, h: 0.16, paint: 'lime_white' }],
    front: { cols: bays(5, 0.1, 0.9), door: 2, doorW: 1.25, doorH: 2.35, winW: 1, sash: '12x12', storeys: [{ z: 1.1, h: 2, sash: '12x12' }, { z: 3.95, h: 1.8, sash: '12x12' }, { z: 6.45, h: 1.45, sash: '9x6' }] },
    back: { cols: bays(5, 0.1, 0.9), winW: 1, sash: '6x6', storeys: [{ z: 1.1, h: 1.9 }, { z: 3.95, h: 1.7 }, { z: 6.45, h: 1.4 }] },
    left: { cols: [0.3, 0.7], winW: 0.95, sash: '6x6', storeys: [{ z: 1.1, h: 1.7 }, { z: 3.95, h: 1.6 }] },
    right: { cols: [0.3, 0.7], winW: 0.95, sash: '6x6', storeys: [{ z: 1.1, h: 1.7 }, { z: 3.95, h: 1.6 }] },
  }),
  ny_corporation_house: {
    kind: 'hall', budget: 'building', set: SET, lods: 3,
    title: 'Two-storey stone tavern, hip roof, about 18 m square, door set far into the road (the Corporation House at the Brooklyn ferry; a type from the script and a published description, not a survey)',
    W: 18, D: 16, zb: 0.5, profile: { kind: 'hip', zf: 6.6, zr: 9.6 }, wall: 'stone', trim: 'lime_white', cornerBoards: false, roof: roof({ eave: 0.45, rake: 0 }), foundation: true,
    chimneys: [],
    front: { cols: bays(6, 0.1, 0.9), door: 2, doorW: 1.3, doorH: 2.3, winW: 1, sash: '12x12', storeys: [{ z: 1.0, h: 2, sash: '12x12' }, { z: 3.8, h: 1.8, sash: '9x6' }] },
    back: { cols: bays(6, 0.1, 0.9), winW: 1, sash: '6x6', storeys: [{ z: 1.0, h: 1.9 }, { z: 3.8, h: 1.7 }] },
    left: { cols: [0.2, 0.5, 0.8], winW: 1, sash: '6x6', storeys: [{ z: 1.0, h: 1.9 }, { z: 3.8, h: 1.7 }] },
    right: { cols: [0.2, 0.5, 0.8], winW: 1, sash: '6x6', storeys: [{ z: 1.0, h: 1.9 }, { z: 3.8, h: 1.7 }] },
  },
  ny_city_hall: {
    kind: 'hall', budget: 'landmark', set: SET, lods: 3,
    title: 'Public hall, brick with stone trim, hip roof and cupola, two and a half storeys, central door (stand-in for the City Hall on Wall Street; the real building is not described closely in any source opened, so this is a civic-hall type)',
    W: 21, D: 13, zb: 0.8, profile: { kind: 'hip', zf: 9.0, zr: 11.6 }, wall: 'brick', trim: 'lime_white', cornerBoards: false, roof: roof({ eave: 0.5, rake: 0 }), foundation: true,
    belts: [{ z: 3.9, h: 0.26, paint: 'lime_white' }],
    front: { cols: [0.08, 0.2, 0.32, 0.68, 0.8, 0.92], winW: 1.05, sash: '12x12', storeys: [{ z: 1.2, h: 2.1, sash: '12x12' }, { z: 4.5, h: 2.1, sash: '12x12' }], list: [{ t: 'door', u: 10.5, w: 1.9, h: 3.1 }, { t: 'win', u: 10.5, w: 1.3, h: 1.9, z: 4.6, sash: '12x12' }] },
    back: { cols: bays(7, 0.08, 0.92), winW: 1, sash: '6x6', storeys: [{ z: 1.2, h: 2 }, { z: 4.5, h: 2 }] },
    left: { cols: [0.25, 0.5, 0.75], winW: 1, sash: '6x6', storeys: [{ z: 1.2, h: 2 }, { z: 4.5, h: 2 }] },
    right: { cols: [0.25, 0.5, 0.75], winW: 1, sash: '6x6', storeys: [{ z: 1.2, h: 2 }, { z: 4.5, h: 2 }] },
    cupola: { x: 0, y: 0, z: 11.5, s: [2.6, 2.6, 2.2] },
  },
  ny_warehouse_brick: house({
    title: 'Brick wharf warehouse, two storeys, loading doors and hoist door toward the street, shingle gable roof (counting-house and store type)',
    budget: 'barn', W: 14, D: 9.4, zb: 0.4, profile: { kind: 'gable', zf: 6.0, zr: 8.4, ridgeY: 0 }, wall: 'brick', roof: roof({ eave: 0.4, rake: 0.3 }), cornerBoards: false,
    front: { list: [{ t: 'barndoor', u: 3.6, w: 2.2, h: 3 }, { t: 'barndoor', u: 10.4, w: 2.2, h: 3 }, { t: 'win', u: 7, w: 1, h: 1.4, z: 1.6, sash: '6x6' }, { t: 'win', u: 3.6, w: 1.1, h: 1.6, z: 3.9, sash: '9x6' }, { t: 'win', u: 7, w: 1.1, h: 1.6, z: 3.9, sash: '9x6' }, { t: 'win', u: 10.4, w: 1.1, h: 1.6, z: 3.9, sash: '9x6' }], doorMat: 'boards__weathered_brown', recess: 0.1 },
    back: { list: [{ t: 'barndoor', u: 7, w: 2.2, h: 3 }], doorMat: 'boards__weathered_brown', recess: 0.1 },
  }),
  ny_warehouse_wood: house({
    title: 'Wharf warehouse, vertical boards, double doors toward the water',
    budget: 'barn', W: 13.4, D: 8.6, zb: 0.3, profile: { kind: 'gable', zf: 4.4, zr: 7.6, ridgeY: 0 }, wall: 'boards__weathered_grey', trim: 'weathered_grey', roof: roof({ thick: 0.1, eave: 0.4, rake: 0.3 }),
    front: { list: [{ t: 'barndoor', u: 4.2, w: 2.2, h: 3 }, { t: 'barndoor', u: 9.2, w: 2.2, h: 3 }, { t: 'win', u: 6.7, w: 0.9, h: 1.2, z: 3.2, sash: '4x4' }], doorMat: 'boards__weathered_brown', recess: 0.1 },
    back: { list: [{ t: 'barndoor', u: 6.7, w: 2.2, h: 3 }], doorMat: 'boards__weathered_brown', recess: 0.1 },
  }),
  ny_shipyard_shed: house({
    title: 'Shipyard shed, vertical boards, low walls and a wide door at each end of the long side (rigging and sail loft; dark, no lights)',
    budget: 'barn', W: 16, D: 7.2, zb: 0.3, profile: { kind: 'gable', zf: 3.7, zr: 5.8, ridgeY: 0 }, wall: 'boards__weathered_brown', trim: 'weathered_brown', roof: roof({ eave: 0.4, rake: 0.3 }),
    front: { list: [{ t: 'barndoor', u: 4, w: 2.6, h: 2.8 }, { t: 'barndoor', u: 12, w: 2.6, h: 2.8 }], doorMat: 'boards__weathered_brown', recess: 0.1 },
    back: { list: [{ t: 'barndoor', u: 8, w: 2.6, h: 2.8 }], doorMat: 'boards__weathered_brown', recess: 0.1 },
  }),
  ny_market_shed: house({
    title: 'Market and slaughterhouse shed, vertical boards, two wide doors, rough shingle roof (the Brooklyn market of the script)',
    budget: 'barn', W: 12, D: 8, zb: 0.3, profile: { kind: 'gable', zf: 3.4, zr: 6.4, ridgeY: 0 }, wall: 'boards__weathered_grey', trim: 'weathered_grey', roof: roof({ eave: 0.4, rake: 0.3 }),
    front: { list: [{ t: 'barndoor', u: 3.5, w: 2.6, h: 2.7 }, { t: 'barndoor', u: 8.5, w: 2.6, h: 2.7 }], doorMat: 'boards__weathered_brown', recess: 0.1 },
  }),
  ny_outbuilding: house({
    title: 'Outbuilding, boards and thatch (shed, wood house, privy yard)',
    budget: 'barn', W: 5, D: 4, zb: 0.25, profile: { kind: 'gable', zf: 2.2, zr: 3.7, ridgeY: 0 }, wall: 'boards__weathered_grey', trim: 'weathered_grey', roof: { mat: 'thatch', thick: 0.28, eave: 0.45, rake: 0.3 },
    front: { list: [{ t: 'door', u: 1.5, w: 1, h: 1.7 }], doorMat: 'boards__stain_brown' },
  }),
  ny_wharf_a: { kind: 'wharf', budget: 'wharf', set: SET, lods: 3, title: 'Plank wharf, 16 m by 3.6 m on timber piles, kerb logs and bollards (deck at z 0, boat berth anchor at the end)', L: 16, W: 3.6, seed: 51 },
  ny_wharf_b: { kind: 'wharf', budget: 'wharf', set: SET, lods: 3, title: 'Short plank landing, 9 m by 2.6 m (ferry slip, boat landing)', L: 9, W: 2.6, seed: 57 },
  ny_quay: { kind: 'wharf', budget: 'quay', set: SET, lods: 3, title: 'Broad plank quay, 22 m by 5.4 m, bollards, berth at the end (the Hudson quay of 1783; a transport ship lies off its end)', L: 22, W: 5.4, seed: 63 },
  ny_post_rail: { kind: 'postrail', budget: 'fence', set: SET, lods: 2, title: 'Post-and-rail fence panel, 3 m (yard and garden fences)', L: 3 },
  ny_wall_stone: { kind: 'wall', budget: 'wall', set: SET, lods: 3, title: 'Dry-laid fieldstone wall segment, 4 m (garden and lot wall)', L: 4, width: 0.75, height: 0.95, stoneW: [0.55, 0.9], courses: [0.3, 0.28, 0.26], seed: 71 },
};

// ------------------------------------------------------------ the burned district (1783), shells and remains
Object.assign(assets, {
  ny_ruin_house_a: { kind: 'ruin', budget: 'ruin', set: SET, lods: 3, title: 'Burned brick house shell, two storeys, gable walls standing, jagged tops, one chimney standing, charred beams, rubble (burned district; design estimate)', W: 9.6, D: 7.6, H: 6.0, t: 0.46, wall: 'brick', gableAxis: 'x', rise: 2.2, bay: 2.6, door: 4.8, rows: [[0.9, 2.1], [3.5, 4.7]], chimney: { wall: 'right', w: 1.9, d: 1.1, top: 1.4 }, beams: 4, rubble: 14, seed: 111 },
  ny_ruin_house_b: { kind: 'ruin', budget: 'ruin', set: SET, lods: 3, title: 'Burned three-storey row house shell, party walls and front standing in part, rear fallen, chimney standing (burned district)', W: 7.4, D: 10, H: 8.2, t: 0.46, wall: 'brick', gableAxis: 'x', rise: 2.4, bay: 2.4, door: 1.7, rows: [[1.0, 2.2], [3.9, 5.2], [6.3, 7.5]], chimney: { wall: 'left', w: 1.6, d: 1.1, top: 1.5 }, beams: 5, rubble: 16, jag: 0.5, seed: 117 },
  ny_ferry_house_ruin: { kind: 'ruin', budget: 'ruin', set: SET, lods: 3, title: 'Gutted stone house with stepped gable ends, three storeys, roofless (the stone ferry-house site at the Brooklyn landing, burned 1748: "a three-story rectangular building with stepped gables" in an early print, LPC; whether the script keeps a ruin or a replacement is the level builder\'s choice)', W: 12, D: 8.6, H: 8.4, t: 0.7, wall: 'stone', gableAxis: 'x', rise: 3.0, stepped: true, bay: 3.0, door: 6, rows: [[1.0, 2.2], [3.9, 5.2], [6.3, 7.5]], beams: 3, rubble: 12, jag: 0.3, seed: 123 },
  ny_ruin_trinity: { kind: 'ruin', budget: 'ruinbig', set: SET, lods: 3, title: 'Burned church shell: long nave walls with tall window gaps, front gable standing, west tower stump, roofless (Trinity Church, burned 21 September 1776 and "still lay in ruin" in 1783; shell and window rhythm are a design estimate, the fabric is not confirmed by a source opened)', W: 15, D: 28, H: 9.0, t: 0.9, wall: 'stone', gableAxis: 'y', rise: 5.0, bay: 4.4, door: 7.5, rows: [[1.6, 5.8]], tower: { w: 5.2, h: 13 }, beams: 6, rubble: 26, jag: 0.45, seed: 131 },
  ny_chimney_stack_a: { kind: 'chimney', budget: 'chimney', set: SET, lods: 3, title: 'Standing brick chimney stack with open hearth, one storey, 5.2 m (the "chimneys and cellar holes" of the burned lots)', W: 2.0, D: 1.3, H: 5.2, open: 1.15, openH: 1.0, seed: 141 },
  ny_chimney_stack_b: { kind: 'chimney', budget: 'chimney', set: SET, lods: 3, title: 'Standing brick chimney stack with wide hearth, two storeys, 6.8 m', W: 2.5, D: 1.4, H: 6.8, open: 1.4, openH: 1.1, seed: 147 },
  ny_foundation_a: { kind: 'foundation', budget: 'foundation', set: SET, lods: 3, title: 'Burnt house lot: broken stone foundation ring, ash floor, hearth stone, charred joists, 6.2 by 5 m (cellar hole in the script\'s words; flush with the ground, walkable)', W: 6.2, D: 5.0, seed: 151 },
  ny_foundation_b: { kind: 'foundation', budget: 'foundation', set: SET, lods: 3, title: 'Burnt house lot, longer plan 8.2 by 4.6 m', W: 8.2, D: 4.6, seed: 157 },
  ny_hut_canvas_a: { kind: 'hut', budget: 'hut', set: SET, lods: 3, title: 'Refugee hut: canvas ridge tent against a ruined brick wall stub, open end, crates and bedding (Riker: huts "made by stretching canvass from the ruined walls of the burnt districts")', L: 3.4, W: 3.2, H: 2.1, seed: 161 },
  ny_hut_canvas_b: { kind: 'hut', budget: 'hut', set: SET, lods: 3, title: 'Refugee hut: one canvas pitch from the ground up to a ruined brick wall, stakes, a crate', L: 3.6, W: 3.0, H: 2.1, lean: true, canvas: 'plaster__weathered_grey', seed: 167 },
});

// ------------------------------------------------------------ Bowling Green and Fort George
Object.assign(assets, {
  ny_plinth: { kind: 'plinth', budget: 'plinth', set: SET, lods: 3, title: 'Empty stone pedestal, 2.6 m square and 3.6 m high, stumps of the iron fixings on top (Bowling Green after the statue of George III was toppled on 9 July 1776; proportions are a design estimate)', size: 2.6, H: 3.6, seed: 171 },
  ny_iron_rail: { kind: 'ironrail', budget: 'rail', set: SET, lods: 3, title: 'Iron railing panel, 3 m, on a stone kerb, stone post with ball cap at x = 0 (the Bowling Green fence type; tiles along +X)', L: 3.0, H: 1.25 },
  ny_gun_dismounted: { kind: 'gun', budget: 'gun', set: SET, lods: 3, title: 'Gun barrel on timber blocks, off its carriage, 2.6 m, muzzle toward +X (the "cannon dismounted under the walls" of Fort George, Riker; also the abandoned gun at the Brooklyn road; a 4 to 6 pounder, design estimate)', L: 2.6, r: 0.2 },
  ny_fort_wall: { kind: 'wall', budget: 'fortwall', set: SET, lods: 3, title: 'Fort George curtain wall segment, 4 m, stone-faced rampart 2.2 m high and 2.2 m thick, dry-laid, dismantled crest (design estimate)', L: 4, width: 2.2, height: 2.2, stoneW: [0.7, 1.1], courses: [0.5, 0.46, 0.42, 0.38], seed: 181, seg: 6 },
  ny_fort_wall_breach: { kind: 'wall', budget: 'fortwall', set: SET, lods: 3, title: 'Fort George curtain wall segment with a breach (gap 1.4 to 2.6 m for a walk-through)', L: 4, width: 2.2, height: 2.2, stoneW: [0.7, 1.1], courses: [0.5, 0.46, 0.42, 0.38], gap: [1.4, 2.6], seed: 187, seg: 6 },
});
const doc = { $comment: 'ART-21 specs for pack set-06-new-york, written by tools/gen_newyork_specs.mjs (do not hand edit). Same format as landmarks.json. Built by 65_newyork_build.py (envkit/envkit2 for buildings, wharves, fences, walls; envkit5 for ruins, chimneys, foundations, huts, plinth, railing and gun). Metres, Z up.', version: 1, flatMaterials: {}, assets };
writeFileSync(path.join(SPECS, 'newyork.json'), `${JSON.stringify(doc, null, 1)}\n`);
console.log(`newyork.json: ${Object.keys(assets).length} assets`);
