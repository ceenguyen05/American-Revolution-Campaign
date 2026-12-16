// gen_delaware_specs.mjs: writes specs/env/delaware.json (ART-19), the assets of pack set-07-delaware (Trenton, the McKonkey's Ferry
// landings and the frozen river): stone, brick and frame houses of a New Jersey river town in snow, the barracks, a church, outbuildings,
// the Assunpink bridge, fences and walls, a Durham boat with its oar, ice floes and snow drifts. Houses and the like build with
// common/envkit.py and envkit2.py, the boat, floes and drifts with common/envkit4.py (64_delaware_build.py). Winter look: roofs use
// the procedural `snow` material (66_winter_textures.mjs); trees and rocks come from set-11-props.
// Run: node assets-src/pipelines/tools/gen_delaware_specs.mjs  (idempotent, same input -> same file)
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SPECS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'specs', 'env');
const SET = 'delaware';
const snowRoof = (o = {}) => ({ mat: 'snow', thick: 0.1, eave: 0.38, rake: 0.28, ...o });
const bays = (n, a, b) => Array.from({ length: n }, (_, i) => +(a + ((b - a) * i) / (n - 1)).toFixed(3));
const house = (o) => ({ ...(o.budget === 'barn' && String(o.wall).startsWith('boards') ? { battens: { pitch: 0.55, w: 0.08 }, rafterTails: true } : {}), kind: 'house', budget: 'building', set: SET, lods: 3, trim: 'lime_white', cornerBoards: false, ...o });
const assets = {
  de_stone_house_a: house({
    title: 'Georgian stone house, five bays, two and a half storeys, snow on the roof (Trenton town house, design estimate)',
    W: 12.2, D: 8.6, zb: 0.55, profile: { kind: 'gable', zf: 6.4, zr: 9.4, ridgeY: 0 }, wall: 'stone', roof: snowRoof(),
    chimneys: [{ x: -4.9, y: 0, w: 1.7, d: 1.3, top: 1 }, { x: 4.9, y: 0, w: 1.7, d: 1.3, top: 1 }],
    front: { cols: bays(5, 0.1, 0.9), door: 2, doorW: 1.1, doorH: 2.3, winW: 1, sash: '12x12', storeys: [{ z: 1.05, h: 2, sash: '12x12' }, { z: 3.85, h: 1.6, sash: '9x6' }] },
    back: { cols: bays(5, 0.1, 0.9), winW: 1, sash: '12x12', storeys: [{ z: 1.05, h: 2 }, { z: 3.85, h: 1.6 }] },
    left: { cols: [0.3, 0.7], winW: 0.9, sash: '6x6', storeys: [{ z: 1.05, h: 1.8 }] },
    right: { cols: [0.3, 0.7], winW: 0.9, sash: '6x6', storeys: [{ z: 1.05, h: 1.8 }] },
  }),
  de_stone_house_b: house({
    title: 'Small stone house, three bays, two storeys, snow on the roof (Trenton lot house, design estimate)',
    W: 9.4, D: 7.6, zb: 0.5, profile: { kind: 'gable', zf: 5.6, zr: 8.1, ridgeY: 0 }, wall: 'stone', roof: snowRoof({ eave: 0.34 }),
    chimneys: [{ x: -3.6, y: 0, w: 1.5, d: 1.2, top: 0.95 }, { x: 3.6, y: 0, w: 1.5, d: 1.2, top: 0.95 }],
    front: { cols: [0.2, 0.5, 0.8], door: 1, doorW: 1.05, doorH: 2.2, winW: 1, sash: '9x6', storeys: [{ z: 1.0, h: 1.9, sash: '9x6' }, { z: 3.5, h: 1.5, sash: '6x6' }] },
    back: { cols: [0.25, 0.75], winW: 0.95, sash: '6x6', storeys: [{ z: 1.0, h: 1.8 }, { z: 3.5, h: 1.5 }] },
    left: { cols: [0.5], winW: 0.9, sash: '6x6', storeys: [{ z: 1.0, h: 1.7 }] },
    right: { cols: [0.5], winW: 0.9, sash: '6x6', storeys: [{ z: 1.0, h: 1.7 }] },
  }),
  de_brick_house: house({
    title: 'Georgian brick house, five bays, belt course, snow on the roof (Trenton merchant house, design estimate)',
    W: 10.8, D: 8.4, zb: 0.6, profile: { kind: 'gable', zf: 6.4, zr: 9.0, ridgeY: 0 }, wall: 'brick', roof: snowRoof({ eave: 0.34, rake: 0.22 }),
    chimneys: [{ x: -4.2, y: 0, w: 1.7, d: 1.3, top: 1 }, { x: 4.2, y: 0, w: 1.7, d: 1.3, top: 1 }],
    belts: [{ z: 3.3, h: 0.22, paint: 'lime_white' }],
    front: { cols: bays(5, 0.1, 0.9), door: 2, doorW: 1.1, doorH: 2.3, winW: 1, sash: '12x12', storeys: [{ z: 1.05, h: 2, sash: '12x12' }, { z: 3.95, h: 1.7, sash: '9x6' }] },
    back: { cols: bays(5, 0.1, 0.9), winW: 1, sash: '12x12', storeys: [{ z: 1.05, h: 2 }, { z: 3.95, h: 1.7 }] },
    left: { cols: [0.3, 0.7], winW: 0.9, sash: '6x6', storeys: [{ z: 1.05, h: 1.8 }] },
    right: { cols: [0.3, 0.7], winW: 0.9, sash: '6x6', storeys: [{ z: 1.05, h: 1.8 }] },
  }),
  de_frame_house_a: house({
    title: 'Two-storey frame house, painted clapboard (yellow ochre), snow on the roof (Trenton King Street house type, design estimate)',
    W: 10.6, D: 7.4, zb: 0.45, profile: { kind: 'gable', zf: 5.3, zr: 7.6, ridgeY: 0 }, wall: 'clapboard__yellow_ochre', trim: 'lime_white', cornerBoards: true, roof: snowRoof(),
    chimneys: [{ x: -4.1, y: 0, w: 1.6, d: 1.3, top: 0.95 }, { x: 4.1, y: 0, w: 1.6, d: 1.3, top: 0.95 }],
    front: { cols: bays(5, 0.1, 0.9), door: 2, doorW: 1, doorH: 2.1, winW: 0.95, sash: '9x6', storeys: [{ z: 0.9, h: 1.6, sash: '9x6' }, { z: 3.1, h: 1.45, sash: '6x6' }] },
    back: { cols: [0.2, 0.5, 0.8], winW: 0.9, sash: '6x6', storeys: [{ z: 0.9, h: 1.5 }, { z: 3.1, h: 1.4 }] },
    left: { cols: [0.35, 0.68], winW: 0.9, sash: '6x6', storeys: [{ z: 0.9, h: 1.5 }, { z: 3.1, h: 1.4 }] },
    right: { cols: [0.35, 0.68], winW: 0.9, sash: '6x6', storeys: [{ z: 0.9, h: 1.5 }, { z: 3.1, h: 1.4 }] },
  }),
  de_frame_house_b: house({
    title: 'Two-storey frame house, weathered clapboard, snow on the roof (river-town house, design estimate)',
    W: 9.6, D: 7.0, zb: 0.4, profile: { kind: 'gable', zf: 5.1, zr: 7.3, ridgeY: 0 }, wall: 'clapboard__weathered_grey', trim: 'weathered_brown', cornerBoards: true, roof: snowRoof({ rake: 0.26 }),
    chimney: { x: 0, y: 0, w: 2.1, d: 1.7, top: 0.9 },
    front: { cols: [0.14, 0.34, 0.5, 0.66, 0.86].map((v, i) => v), door: 2, doorW: 0.95, doorH: 2.05, winW: 0.9, sash: '6x6', doorMat: 'boards__stain_brown', storeys: [{ z: 0.85, h: 1.55 }, { z: 3.0, h: 1.4 }] },
    back: { cols: [0.3, 0.7], winW: 0.9, sash: '6x6', storeys: [{ z: 0.85, h: 1.5 }, { z: 3.0, h: 1.4 }] },
    left: { cols: [0.5], winW: 0.9, sash: '6x6', storeys: [{ z: 0.85, h: 1.4 }] },
    right: { cols: [0.5], winW: 0.9, sash: '6x6', storeys: [{ z: 0.85, h: 1.4 }] },
  }),
  de_cape_house: house({
    title: 'Cape house, one and a half storeys, clapboard, snow on the roof (farm and village)',
    W: 9, D: 7, zb: 0.4, profile: { kind: 'gable', zf: 3.35, zr: 5.6, ridgeY: 0 }, wall: 'clapboard__weathered_brown', trim: 'weathered_grey', roof: snowRoof({ eave: 0.35 }),
    chimney: { x: 0, y: 0, w: 2.2, d: 1.8, top: 0.9 },
    front: { cols: [0.12, 0.31, 0.5, 0.69, 0.88], door: 2, doorW: 0.95, doorH: 2, winW: 0.9, sash: '6x6', doorMat: 'boards__stain_brown', storeys: [{ z: 0.85, h: 1.5 }] },
    back: { cols: [0.3, 0.7], winW: 0.9, sash: '6x6', storeys: [{ z: 0.85, h: 1.4 }] },
    left: { cols: [0.5], winW: 0.9, sash: '4x4', storeys: [{ z: 0.9, h: 1.3 }] },
    right: { cols: [0.5], winW: 0.9, sash: '4x4', storeys: [{ z: 0.9, h: 1.3 }] },
  }),
  de_ferry_inn: house({
    title: "Stone ferry-house, seven bays, two and a half storeys, snow on the roof (McKonkey's Ferry landing; the real building is not described in any source opened, so this is a river-ferry type)",
    W: 14.2, D: 8.8, zb: 0.55, profile: { kind: 'gable', zf: 6.4, zr: 9.5, ridgeY: 0 }, wall: 'stone', roof: snowRoof(),
    chimneys: [{ x: -5.6, y: 0, w: 1.8, d: 1.4, top: 1 }, { x: 5.6, y: 0, w: 1.8, d: 1.4, top: 1 }],
    front: { cols: bays(7, 0.08, 0.92), door: 3, doorW: 1.1, doorH: 2.3, winW: 1, sash: '9x6', storeys: [{ z: 1.05, h: 1.95, sash: '9x6' }, { z: 3.85, h: 1.6, sash: '6x6' }] },
    back: { cols: bays(5, 0.1, 0.9), winW: 1, sash: '6x6', storeys: [{ z: 1.05, h: 1.9 }, { z: 3.85, h: 1.6 }] },
    left: { cols: [0.3, 0.7], winW: 0.9, sash: '6x6', storeys: [{ z: 1.05, h: 1.8 }] },
    right: { cols: [0.3, 0.7], winW: 0.9, sash: '6x6', storeys: [{ z: 1.05, h: 1.8 }] },
  }),
  de_barracks: house({
    title: 'Long stone barracks, two and a half storeys, eleven bays, four chimneys, snow on the roof (Trenton barracks type, 1758; dimensions estimated)',
    budget: 'landmark', W: 34, D: 9.6, zb: 0.6, profile: { kind: 'gable', zf: 6.8, zr: 9.6, ridgeY: 0 }, wall: 'stone', roof: snowRoof({ eave: 0.4, rake: 0.3 }),
    chimneys: [-14, -5, 5, 14].map((x) => ({ x, y: 0, w: 1.8, d: 1.4, top: 1 })),
    front: { cols: bays(11, 0.05, 0.95), door: 5, doorW: 1.2, doorH: 2.4, winW: 1, sash: '9x6', storeys: [{ z: 1.1, h: 2, sash: '9x6' }, { z: 4.0, h: 1.7, sash: '6x6' }] },
    back: { cols: bays(11, 0.05, 0.95), winW: 1, sash: '6x6', storeys: [{ z: 1.1, h: 2 }, { z: 4.0, h: 1.7 }] },
    left: { cols: [0.3, 0.7], winW: 0.9, sash: '6x6', storeys: [{ z: 1.1, h: 1.8 }] },
    right: { cols: [0.3, 0.7], winW: 0.9, sash: '6x6', storeys: [{ z: 1.1, h: 1.8 }] },
  }),
  de_church: {
    kind: 'hall', budget: 'building', set: SET, lods: 3,
    title: "Plain Georgian church, clapboard, hip roof and small cupola, snow on the roof (stand-in for St. Michael's, Trenton; the fabric is not confirmed by a source opened)",
    W: 13.4, D: 10.2, zb: 0.5, profile: { kind: 'hip', zf: 6.8, zr: 9.8 }, wall: 'clapboard__lime_white', trim: 'weathered_grey', roof: snowRoof({ eave: 0.45, rake: 0 }), foundation: true,
    front: { cols: [0.14, 0.32, 0.68, 0.86], winW: 1.05, sash: '12x12', storeys: [{ z: 0.95, h: 2.1 }, { z: 4.2, h: 1.9 }], list: [{ t: 'door', u: 6.7, w: 1.6, h: 2.7 }] },
    back: { cols: [0.14, 0.32, 0.5, 0.68, 0.86], winW: 1.05, sash: '12x12', storeys: [{ z: 0.95, h: 2.1 }, { z: 4.2, h: 1.9 }] },
    left: { cols: [0.2, 0.5, 0.8], winW: 1.05, sash: '12x12', storeys: [{ z: 0.95, h: 2.1 }, { z: 4.2, h: 1.9 }] },
    right: { cols: [0.2, 0.5, 0.8], winW: 1.05, sash: '12x12', storeys: [{ z: 0.95, h: 2.1 }, { z: 4.2, h: 1.9 }] },
    cupola: { x: 0, y: 0, z: 9.7, s: [2.4, 2.4, 2.1] },
  },
  de_outbuilding: house({
    title: 'Outbuilding, vertical boards, snow on the roof (shed, wood house, smokehouse)', budget: 'barn',
    W: 5, D: 4, zb: 0.25, profile: { kind: 'gable', zf: 2.2, zr: 3.7, ridgeY: 0 }, wall: 'boards__weathered_grey', trim: 'weathered_grey', roof: snowRoof({ thick: 0.2, eave: 0.45, rake: 0.3 }),
    front: { list: [{ t: 'door', u: 1.5, w: 1, h: 1.7 }], doorMat: 'boards__stain_brown' },
  }),
  de_stable: house({
    title: 'Stable or small barn, vertical boards, double doors, snow on the roof', budget: 'barn',
    W: 9.6, D: 7.2, zb: 0.3, profile: { kind: 'gable', zf: 3.0, zr: 5.9, ridgeY: 0 }, wall: 'boards__weathered_brown', trim: 'weathered_brown', roof: snowRoof({ eave: 0.4, rake: 0.3 }),
    front: { list: [{ t: 'barndoor', u: 4.8, w: 2.4, h: 2.6 }], doorMat: 'boards__weathered_brown', recess: 0.1 },
    back: { list: [{ t: 'barndoor', u: 4.8, w: 2.4, h: 2.6 }], doorMat: 'boards__weathered_brown', recess: 0.1 },
  }),
  de_bridge_assunpink: { kind: 'bridge', budget: 'bridge', set: SET, lods: 3, title: 'Assunpink Creek bridge stand-in: plank deck, stringers, three timber bents, rails, 16 m (the Trenton bridge is usually called the stone bridge; this is the timber bridge kit)', L: 16, W: 5.2, seed: 7 },
  de_rail_fence_a: { kind: 'splitrail', budget: 'fence', set: SET, lods: 2, title: 'Split-rail worm fence panel, 3 m (alternate with _b)', L: 3, amp: 0.4, rails: 5 },
  de_rail_fence_b: { kind: 'splitrail', budget: 'fence', set: SET, lods: 2, title: 'Split-rail worm fence panel, 3 m, second layout', L: 3, amp: 0.36, rails: 5, seed: 9 },
  de_post_rail: { kind: 'postrail', budget: 'fence', set: SET, lods: 2, title: 'Post-and-rail fence panel, 3 m (lot fences on King and Queen Streets)', L: 3 },
  de_wall_stone: { kind: 'wall', budget: 'wall', set: SET, lods: 3, title: 'Dry-laid fieldstone wall segment, 4 m', L: 4, width: 0.75, height: 0.95, stoneW: [0.55, 0.9], courses: [0.3, 0.28, 0.26], seed: 13 },
};
Object.assign(assets, {
  de_durham_boat: { kind: 'durham', budget: 'durham', set: SET, lods: 3, title: 'Durham boat: pointed, flat-floored river freight boat, 18 by 2.4 m, rocker and flared sides, gunwale cap, nine thwarts, thole pins at the three oar positions and a steering sweep (the M15 boat; hull lines are a design estimate from published descriptions, not a survey). Origin midships on the waterline, bow +Z, starboard +X, empty freeboard 0.5 m, draft 0.28 m', L: 18, B: 2.4, freeboard: 0.5, sheer: 0.55, draft: 0.28, rocker: 0.5, thwartZ: 0.32, oarPairs: [-1.8, -0.6, 0.6] },
  de_oar: { kind: 'oar', budget: 'oar', set: SET, lods: 3, title: 'Oar for the Durham boat: 5.2 m, pivot (thole) at the origin, handle toward -X, blade toward +X', L: 5.2, inboard: 1.5, r: 0.04, blade: 1.05, bladeW: 0.17 },
  de_floe_a: { kind: 'floe', budget: 'floe', set: SET, lods: 3, title: 'Ice floe, 5.2 by 3.8 m, snow-dusted top just above the water, broken edge', size: [5.2, 3.8], thick: 0.4, rise: 0.12, seed: 501 },
  de_floe_b: { kind: 'floe', budget: 'floe', set: SET, lods: 3, title: 'Ice floe, 3.2 by 2.6 m', size: [3.2, 2.6], thick: 0.34, rise: 0.1, seed: 509 },
  de_floe_c: { kind: 'floe', budget: 'floe', set: SET, lods: 3, title: 'Large ice plate, 9 by 6.5 m, thicker, ridged edge', size: [9, 6.5], thick: 0.5, rise: 0.14, seed: 521 },
  de_drift_long: { kind: 'drift', budget: 'drift', set: SET, lods: 3, title: 'Long snow drift, 7 m, three lobes (against a wall or fence)', size: [7, 1.8, 0.75], lobes: 3, skew: 0.3, seed: 601 },
  de_drift_round: { kind: 'drift', budget: 'drift', set: SET, lods: 3, title: 'Round snow mound, 2.8 m (stump, cart, stacked stores)', size: [2.8, 2.4, 0.95], seed: 607, noise: 0.09 },
  de_bank_snow: { kind: 'drift', budget: 'drift', set: SET, lods: 3, title: 'Snow-covered river bank edge, 9 m, three lobes, steeper on the river side (-Z); lay along the bank line', size: [9, 2.6, 1.0], lobes: 3, skew: 0.6, seed: 613, noise: 0.1 },
});
const doc = { $comment: 'ART-19 specs for pack set-07-delaware, written by tools/gen_delaware_specs.mjs (do not hand edit). Same format as landmarks.json. Built by 64_delaware_build.py (envkit/envkit2 for buildings, bridge, fences, walls; envkit4 for the boat, oar, floes, drifts). Metres, Z up. Snow and river ice are the procedural winter materials of 66_winter_textures.mjs.', version: 1, flatMaterials: {}, assets };
writeFileSync(path.join(SPECS, 'delaware.json'), `${JSON.stringify(doc, null, 1)}\n`);
console.log(`delaware.json: ${Object.keys(assets).length} assets`);
