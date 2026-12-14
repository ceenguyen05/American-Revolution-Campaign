import type {
  Basin,
  LandmarkPlacement,
  LevelLayout,
  Point,
  PropPlacement,
  Run,
  TreeScatter,
} from '../layout';

/**
 * M3, The Road South (`a1-road-south`): crop `set-03-frontier-m3` of location set 3, 1000 x 700 m,
 * origin at the crop centre, +x east, -z north. The Waggon-Road runs north to south along x = 0
 * with the wagon at the north end (0, -300); the creek ford crosses it at (0, -205) (two deep
 * reaches and a wading ford between them, as in M1); the store stands west of the road at
 * (-38, -112); the camp is at a spring east of it at (60, 20), the party's halt at (10, 52); the
 * claim is at the south-west, a log cabin and a corn patch, at (-60, 262).
 *
 * Every number is a blockout value from docs/missions/m03-road-south.md section 1 (all G): the
 * diary names no ford in the Valley and no store. The party that passes at dusk is people on foot
 * on the road, and nothing is built for them. The store is the Frontier farmhouse turned to face the
 * road; the camp is a few canvas tents, a fire and a horse line (a picket rail). The wagon is a
 * placeholder prop (a cover over a bed on four wheels) until the art pass has the Conestoga.
 */
const v = (x: number, z: number): Point => ({ x, z });

export const ROAD_SOUTH_ID = 'a1-road-south';
export const ROAD_SOUTH_TERRAIN = 'set-03-frontier-m3';

export const ROAD_SPOTS = {
  wagon: v(0, -300),
  ford: v(0, -205),
  stuckCart: v(6, -214),
  store: v(-30, -110),
  camp: v(60, 20),
  halt: v(10, 52),
  claim: v(-60, 262),
} as const;

export const WATER_LEVEL = 0.5;
export const FORD_HALF = 12;
const HALF_CREEK = 8;
const CREEK_Z = -205;

/** The road: north to south, the camp spur, the way up to the claim. */
const ROAD: readonly Point[] = [
  v(0, -350),
  v(0, -300),
  v(0, -205),
  v(0, -110),
  v(0, -75),
  v(0, 0),
  v(10, 52),
  v(0, 160),
  v(-20, 260),
  v(-30, 350),
];
const CAMP_SPUR: readonly Point[] = [v(0, 8), v(30, 16), v(52, 20)];
const CLAIM_LANE: readonly Point[] = [v(-20, 255), v(-48, 258), v(-62, 262)];

const creek = (x0: number, x1: number): Basin => ({
  polygon: [
    v(x0, CREEK_Z - HALF_CREEK),
    v(x1, CREEK_Z - HALF_CREEK),
    v(x1, CREEK_Z + HALF_CREEK),
    v(x0, CREEK_Z + HALF_CREEK),
  ],
  depth: 2,
  shelf: 6,
  bank: 12,
});

const BASINS: Basin[] = [
  creek(-520, -FORD_HALF),
  creek(FORD_HALF, 520),
  {
    polygon: [
      v(-FORD_HALF - 2, CREEK_Z - HALF_CREEK),
      v(FORD_HALF + 2, CREEK_Z - HALF_CREEK),
      v(FORD_HALF + 2, CREEK_Z + HALF_CREEK),
      v(-FORD_HALF - 2, CREEK_Z + HALF_CREEK),
    ],
    depth: 0.4,
    shelf: 3,
    bank: 5,
  },
  // The spring at the camp: a small pool.
  {
    polygon: [v(78, 32), v(84, 34), v(86, 40), v(81, 45), v(75, 42), v(74, 36)],
    depth: 0.5,
    shelf: 2,
    bank: 3,
  },
];

const FIXED: LandmarkPlacement[] = [
  // The store: a frame house turned to face the road (east).
  { id: 'fr_farmhouse', x: -38, z: -112, rotY: Math.PI / 2, lit: false, pad: 9 },
  // The claim: a log cabin facing east, a crib, and the corn patch behind.
  { id: 'fr_log_cabin', x: -76, z: 268, rotY: Math.PI / 2, pad: 7 },
  { id: 'fr_log_crib', x: -90, z: 246, rotY: 0.3, pad: 5 },
  { id: 'fr_crop_grain', x: -96, z: 290, rotY: 0.2, collide: false },
  { id: 'fr_crop_grain', x: -78, z: 300, rotY: 1.1, collide: false },
  { id: 'fr_crop_grain', x: -112, z: 270, rotY: 0.7, collide: false },
  // Boulders by the ford and the road.
  { id: 'rk_boulder_a', x: -24, z: -196, rotY: 0.4, pad: 1 },
  { id: 'rk_boulder_b', x: 30, z: -214, rotY: 2.1, pad: 1 },
  { id: 'rk_cluster', x: 96, z: -120, rotY: 1.3, pad: 1 },
  { id: 'rk_boulder_a', x: -120, z: 60, rotY: 3.0, pad: 1 },
  { id: 'rk_boulder_b', x: 140, z: 180, rotY: 0.9, pad: 1 },
];

const FENCES: readonly Run[] = [
  // The claim's field fence and the store's yard.
  {
    ids: ['fr_rail_fence_a', 'fr_rail_fence_b'],
    points: [v(-130, 252), v(-130, 312), v(-70, 312)],
  },
  { ids: ['fr_rail_fence_b', 'fr_rail_fence_a'], points: [v(-46, -92), v(-46, -128)] },
];

const PROPS: PropPlacement[] = [
  // The wagon at the north end, nose to the south, and the family cart at the ford.
  { kind: 'wagon', x: 0, z: -306, rotY: Math.PI / 2 },
  { kind: 'bundle', x: 3.2, z: -296 },
  { kind: 'cart', x: 9, z: -217.5, rotY: 0.5 },
  { kind: 'spot', x: 6, z: -214, marker: 'm-stuck', prompt: 'Help with the cart' },
  // The store: a hitching rail and barrels at the door.
  { kind: 'rail', x: -22, z: -104, rotY: Math.PI / 2 },
  { kind: 'rail', x: -22, z: -118, rotY: Math.PI / 2 },
  { kind: 'barrel', x: -33.4, z: -104 },
  { kind: 'barrel', x: -33.4, z: -102.4 },
  { kind: 'trunk', x: -33.2, z: -119, rotY: 0.3 },
  // The camp: tents, a fire, a picket line, two more wagons.
  { kind: 'fire', x: 62, z: 22 },
  { kind: 'log', x: 56, z: 28, rotY: 0.3 },
  { kind: 'log', x: 69, z: 28, rotY: -0.4 },
  { kind: 'tent', x: 46, z: 10, rotY: 0.2 },
  { kind: 'tent', x: 72, z: 6, rotY: -0.3 },
  { kind: 'tent', x: 74, z: 34, rotY: 0.1 },
  { kind: 'wagon', x: 44, z: 34, rotY: 0.4 },
  { kind: 'wagon', x: 52, z: -2, rotY: -0.2 },
  { kind: 'rail', x: 88, z: 12, rotY: 0 },
  { kind: 'rail', x: 91, z: 12, rotY: 0 },
  { kind: 'rail', x: 94, z: 12, rotY: 0 },
  { kind: 'barrel', x: 56, z: 14 },
  { kind: 'bundle', x: 66, z: 15 },
  // The claim: a cart, a barrel, the agent's table.
  { kind: 'table', x: -58, z: 254, rotY: 0.3 },
  { kind: 'barrel', x: -66, z: 280 },
];

function trees(): TreeScatter[] {
  const wood = ['tree_fr_oak_a', 'tree_fr_oak_b', 'tree_fr_chestnut', 'tree_fr_pine_a'];
  const lot = (
    seed: string,
    count: number,
    cx: number,
    cz: number,
    rx: number,
    rz: number,
    extra: Partial<TreeScatter> = {},
  ): TreeScatter => ({
    seed,
    species: wood,
    count,
    cx,
    cz,
    rx,
    rz,
    clearance: 9,
    scale: [0.85, 1.3],
    trunk: 0.5,
    ...extra,
  });
  return [
    lot('west-woods', 110, -330, 0, 150, 340),
    lot('east-woods', 110, 330, 0, 150, 340),
    lot('north-lots', 60, 0, -300, 190, 45, { hole: { rx: 20, rz: 40 } }),
    lot('south-lots', 60, 20, 290, 200, 50),
    lot('road-edge', 60, 0, 0, 230, 320, { hole: { rx: 110, rz: 120 } }),
  ];
}

export const ROAD_SOUTH_M3: LevelLayout = {
  terrain: ROAD_SOUTH_TERRAIN,
  packs: ['set-03-frontier', 'set-11-props'],
  relief: 0.1,
  seed: 'terrain-frontier-m3',
  // October frost: the grass is going over.
  ground: { dormant: 0.35, snow: 0 },
  water: { level: WATER_LEVEL },
  basins: BASINS,
  landmarks: FIXED,
  walls: [],
  fences: FENCES,
  trees: trees(),
  props: PROPS,
  pads: [
    { x: 60, z: 20, r: 22, blend: 14 },
    { x: -34, z: -110, r: 14, blend: 10 },
    { x: -70, z: 262, r: 16, blend: 12 },
    { x: 0, z: -300, r: 8, blend: 8 },
  ],
  roads: [
    { points: ROAD, width: 5 },
    { points: CAMP_SPUR, width: 3 },
    { points: CLAIM_LANE, width: 3 },
  ],
  clear: [
    { x: 60, z: 20, r: 36 },
    { x: -34, z: -110, r: 22 },
    { x: -66, z: 262, r: 40 },
  ],
  beds: [
    { sound: 'snd-ford-water', at: 'm-ford' },
    { sound: 'snd-camp-fire', at: 'm-camp' },
    { sound: 'snd-woods-day' },
  ],
  greens: [],
};
