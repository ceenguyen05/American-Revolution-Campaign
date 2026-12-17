import {
  ribbonRing,
  type Circle,
  type LandmarkPlacement,
  type LevelLayout,
  type Point,
  type PropPlacement,
} from '../layout';

/**
 * The Oriskany ravine, the M1 crop of location set 3 (`set-03-frontier-m1`), 1000 x 800 m, origin
 * at the crop centre, +x east, -z north. M16 (L-07). Every number is a blockout value from the M16
 * script's map table (section 1.1, all G): the militia camp on the east edge, the old military
 * road along z = 0, the ravine band x -100 to 20 about 11 m deep with its creek at x = -40, the
 * hillside circle at (110, -60) and the woods road toward the fort on the far side.
 *
 * Ground: the ravine is a carved channel from the pit chain below (no map-wide water level). The
 * creek is a local `waterBodies` entry (E-30) at its own level, -14.2 m, 0.7 m under the ravine
 * floor at x = -40 (the floor measures -13.5 at z = 0): two short basins (z -110 to -3 and 3 to 110)
 * with a 6 m ground gap at the corduroy crossing (-40, 0), so the road strip lies on dry ground
 * between the two reaches. The pit chain makes the floor rise toward the rims (about -10 at
 * z = -150 and -11 at z = 150), which is why the creek stops at z = +-110. The corduroy crossing
 * is laid from `set-11-props` (intact and worn sections, a sinking end at each side), 24 m along
 * the road over the gap; a few fieldstone boulders sit on the rims and the hillside.
 *
 * The Oriska village is NOT on the map (the script cites its source on that); the farm at the north
 * edge is the settled valley look, no one lives there in the script.
 *
 * Kit stand-ins: the Frontier cabin, shed, rails, crops and trees; the Saratoga barn. Dense
 * old-growth woods are the Frontier trees at Low budget (about 470).
 *
 * Fronts face +Z (south) at rotY 0. A rotation of r turns the front to (sin r, cos r).
 */
const v = (x: number, z: number): Point => ({ x, z });

/** The old military road, east to west. */
const MILITARY_ROAD: readonly Point[] = [
  v(500, 0),
  v(380, 2),
  v(260, 0),
  v(140, -2),
  v(45, 0),
  v(-40, 0),
  v(-100, 0),
  v(-250, -6),
  v(-500, -10),
];
/** `p-word`: the woods road to the fort (the last 200 m). */
const WOODS_ROAD: readonly Point[] = [v(-290, -70), v(-390, -50), v(-480, -30)];

/** A tree trunk as a collider only: a stand-in's walkable box in place of the crown's footprint. */
const trunk = (id: string, x: number, z: number): LandmarkPlacement => ({
  id,
  x,
  z,
  rotY: 0,
  collide: false,
  walk: [{ c: [0, 2, 0], h: [0.7, 2, 0.7] }],
});

const FIXED: LandmarkPlacement[] = [
  // The valley farm at the north edge (400, -90): a frame house, barn and crib, no one at home.
  { id: 'fr_farmhouse', x: 400, z: -90, rotY: Math.PI, pad: 10 },
  { id: 'sa_barn', x: 432, z: -66, rotY: -0.4, pad: 10 },
  { id: 'fr_log_crib', x: 372, z: -64, rotY: 0.3, pad: 6 },
  { id: 'fr_crop_grain', x: 350, z: -140, rotY: 0.2, collide: false },
  { id: 'fr_crop_grain', x: 392, z: -154, rotY: 1.2, collide: false },
  { id: 'fr_crop_grain', x: 440, z: -138, rotY: 0.7, collide: false },
  // The grove at the crown of the hillside (`m-tree` (110, -70)): three trunks to take cover behind.
  trunk('tree_fr_chestnut', 110, -70),
  trunk('tree_fr_oak_a', 100, -80),
  trunk('tree_fr_oak_b', 122, -66),
];

/**
 * The corduroy crossing (set-11-props): each piece runs 6 m along its own +X, so an end piece turned
 * by pi at the west side points its sinking end away from the road. Pieces lie on the ground, so the
 * floor slope is read at each origin (flat enough this close to the creek); the road strip runs on.
 */
const CORDUROY: readonly LandmarkPlacement[] = [
  { id: 'co_road_end', x: -49, z: 0, rotY: Math.PI, collide: false },
  { id: 'co_road_b', x: -49, z: 0, rotY: 0, collide: false },
  { id: 'co_road_a', x: -43, z: 0, rotY: 0, collide: false },
  { id: 'co_road_b', x: -37, z: 0, rotY: 0, collide: false },
  { id: 'co_road_end', x: -31, z: 0, rotY: 0, collide: false },
];

/** Fieldstone on the rims and the hillside (set-11-props). */
const BOULDERS: readonly LandmarkPlacement[] = [
  { id: 'rk_boulder_a', x: 96, z: -24, rotY: 0.7, pad: 1 },
  { id: 'rk_cluster', x: 128, z: -92, rotY: 2.0, pad: 1 },
  { id: 'rk_boulder_b', x: -72, z: 38, rotY: 1.2, pad: 1 },
  { id: 'rk_boulder_a', x: -18, z: -34, rotY: 3.4, pad: 1 },
];

const CAMP: Circle = { x: 260, z: 10, r: 55 };

export const FRONTIER_M1: LevelLayout = {
  terrain: 'set-03-frontier-m1',
  packs: ['set-03-frontier', 'set-11-props', 'set-08-saratoga'],
  relief: 0.2,
  seed: 'terrain-frontier-m1',
  // A summer morning in the woods.
  beds: [{ sound: 'snd-woods-day' }],

  // The ravine: a chain of 28 overlapping pits (r 60, spaced 30 m) along the creek line x = -40 sums to a
  // uniform 11 m drop between rims at x = -100 and 20, with no water surface and no step at the rim.
  knolls: [
    ...Array.from({ length: 28 }, (_, i) => ({ x: -40, z: -405 + i * 30, r: 60, height: -5.5 })),
    // The hillside east of the ravine where the circle forms, about 12 m high.
    { x: 110, z: -60, r: 85, height: 12 },
    // The north and south rims, cover for the crown's Native groups and the Loyalists.
    { x: -50, z: -190, r: 90, height: 4 },
    { x: -50, z: 190, r: 90, height: 4 },
  ],

  // E-30: the marsh creek. Level and carve are measured against the pit chain's floor (see above).
  waterBodies: [
    {
      level: -14.2,
      basins: [
        {
          polygon: ribbonRing([v(-40, -110), v(-40, -57), v(-40, -3)], 2.5),
          depth: 0.6,
          shelf: 2,
          bank: 5,
        },
        {
          polygon: ribbonRing([v(-40, 3), v(-40, 57), v(-40, 110)], 2.5),
          depth: 0.6,
          shelf: 2,
          bank: 5,
        },
      ],
    },
  ],

  landmarks: [...FIXED, ...CORDUROY, ...BOULDERS],

  walls: [],
  fences: [
    // The farm's garden.
    {
      ids: ['fr_rail_fence_a', 'fr_rail_fence_b'],
      points: [v(372, -112), v(432, -112), v(432, -92), v(372, -92)],
    },
    // A rail fence beside the camp's wagon park.
    { ids: ['fr_rail_fence_b', 'fr_rail_fence_a'], points: [v(300, -34), v(300, -8)] },
  ],

  trees: [
    {
      seed: 'east-forest',
      species: ['tree_fr_oak_a', 'tree_fr_oak_b', 'tree_fr_chestnut', 'tree_fr_pine_a'],
      count: 150,
      cx: 330,
      cz: 0,
      rx: 180,
      rz: 380,
      clearance: 9,
      scale: [0.85, 1.3],
      trunk: 0.5,
    },
    {
      seed: 'east-rim',
      species: ['tree_fr_oak_a', 'tree_fr_oak_b', 'tree_fr_pine_a', 'tree_fr_pine_b'],
      count: 70,
      cx: 90,
      cz: 0,
      rx: 75,
      rz: 385,
      clearance: 9,
      scale: [0.85, 1.3],
      trunk: 0.5,
    },
    {
      seed: 'ravine-slopes',
      species: ['tree_fr_oak_a', 'tree_fr_chestnut', 'tree_fr_pine_b', 'tree_fr_pine_a'],
      count: 80,
      cx: -40,
      cz: 0,
      rx: 80,
      rz: 390,
      clearance: 9,
      scale: [0.85, 1.35],
      trunk: 0.5,
    },
    {
      seed: 'west-forest',
      species: [
        'tree_fr_oak_a',
        'tree_fr_oak_b',
        'tree_fr_chestnut',
        'tree_fr_pine_a',
        'tree_fr_pine_b',
      ],
      count: 170,
      cx: -300,
      cz: 0,
      rx: 195,
      rz: 385,
      clearance: 9,
      scale: [0.85, 1.35],
      trunk: 0.5,
    },
  ],

  props: [
    // The three sweep checks (`m-look-1..3`): prompt carriers on their markers.
    {
      kind: 'spot',
      x: 170,
      z: 0,
      marker: 'm-look-1',
      prompt: 'Look along the road ahead',
    } satisfies PropPlacement,
    {
      kind: 'spot',
      x: 150,
      z: -45,
      marker: 'm-look-2',
      prompt: 'Look at the north side of the road',
    } satisfies PropPlacement,
    {
      kind: 'spot',
      x: 140,
      z: 50,
      marker: 'm-look-3',
      prompt: 'Look at the south side of the road',
    } satisfies PropPlacement,
    // The camp: cooking fires and parked wagons (15 in the script: 7 here, 8 at the rim park).
    { kind: 'fire', x: 246, z: -6 },
    { kind: 'fire', x: 270, z: -10 },
    { kind: 'fire', x: 278, z: 22 },
    { kind: 'fire', x: 240, z: 30 },
    { kind: 'fire', x: 262, z: 40 },
    { kind: 'cart', x: 232, z: -20, rotY: 1.4 },
    { kind: 'cart', x: 288, z: -18, rotY: 1.7 },
    { kind: 'cart', x: 290, z: 34, rotY: 1.5 },
    { kind: 'cart', x: 228, z: 42, rotY: 1.3 },
    { kind: 'cart', x: 252, z: -26, rotY: 1.6 },
    { kind: 'cart', x: 300, z: 6, rotY: 1.4 },
    { kind: 'cart', x: 224, z: 10, rotY: 1.5 },
    { kind: 'barrel', x: 250, z: 14 },
    { kind: 'barrel', x: 254, z: 17 },
    { kind: 'bundle', x: 268, z: 28 },
    { kind: 'bundle', x: 236, z: 4 },
    { kind: 'cart', x: 44, z: 9, rotY: 1.6 },
    { kind: 'cart', x: 52, z: 11, rotY: 1.5 },
    { kind: 'cart', x: 60, z: 9, rotY: 1.7 },
    { kind: 'cart', x: 68, z: 11, rotY: 1.5 },
    { kind: 'cart', x: 76, z: 9, rotY: 1.6 },
    { kind: 'cart', x: 84, z: 11, rotY: 1.4 },
    { kind: 'cart', x: 92, z: 9, rotY: 1.6 },
    { kind: 'cart', x: 100, z: 11, rotY: 1.5 },
  ],

  pads: [
    // The camp's ground and the road's lip on the east rim.
    { x: 260, z: 10, r: 30, blend: 18 },
    { x: 400, z: -90, r: 14, blend: 12 },
  ],

  roads: [
    { points: MILITARY_ROAD, width: 5 },
    { points: WOODS_ROAD, width: 3.5 },
  ],

  clear: [
    CAMP,
    { x: 110, z: -60, r: 40 },
    { x: 60, z: 8, r: 50 },
    { x: -130, z: 0, r: 20 },
    { x: -380, z: -50, r: 30 },
    { x: 400, z: -90, r: 24 },
  ],
  greens: [],
};
