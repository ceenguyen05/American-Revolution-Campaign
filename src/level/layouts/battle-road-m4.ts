import {
  houseRow,
  keepClearOf,
  padsAlong,
  ribbonRing,
  type Circle,
  type LandmarkPlacement,
  type LevelLayout,
  type Point,
} from '../layout';

/**
 * The road back, the M4 crop (location set 5), 990 x 780 m, origin at the crop centre. M12's second
 * stage: Meriam's Corner and Elm Brook, Meriam Hill, Brooks Hill, and about 0.6 km of the Bay Road
 * east. The road's east end stands in for the Lexington heights, Menotomy and Charlestown Neck by
 * dressing alone. Every number is a blockout value from the M12 script's map table (section 1.2,
 * all G); Brooks Hill is the script's folded position (about 200 m east of the Corner).
 *
 * Fronts face +Z (south) at rotY 0. A rotation of r turns the front to (sin r, cos r).
 */
const v = (x: number, z: number): Point => ({ x, z });

/** `p-battle-road`: the Bay Road, west to east. */
const BATTLE_ROAD: readonly Point[] = [
  v(-480, -8),
  v(-300, -45),
  v(-180, -18),
  v(-99, 3),
  v(0, 10),
  v(100, 6),
  v(200, 18),
  v(290, 38),
  v(380, 62),
  v(470, 85),
];

/** Elm Brook runs north to south through the Corner. */
const ELM_BROOK: readonly Point[] = [
  v(-103, -330),
  v(-100, -150),
  v(-99, 3),
  v(-97, 150),
  v(-103, 330),
];

/**
 * Percy's two six-pounders on the rise east of the road (`g-percy-guns`, crew at (308, 2)),
 * muzzles west down the road toward Smith's column. The prop's muzzle is +Z at rotY 0.
 */
const PERCY_GUNS: LandmarkPlacement[] = [
  { id: 'pr_gun_6pdr', x: 308, z: 10, rotY: -Math.PI / 2 + 0.05, pad: 4 },
  { id: 'pr_gun_6pdr', x: 308, z: -6, rotY: -Math.PI / 2 - 0.04, pad: 4 },
];

const FIXED: LandmarkPlacement[] = [
  // The small plank bridge at Meriam's Corner (script (-99, 3)), the road crossing the brook.
  {
    id: 'lm_bridge_elm_brook',
    x: -99,
    z: 3,
    rotY: 0.04,
    bank: true,
    collide: false,
    walk: [{ c: [0, -0.1, 0], h: [3, 0.15, 1.5] }],
  },
  // The Meriam house and its two barns (militia cover, within range of the road and bridge).
  { id: 'lm_farmhouse_ell', x: -60, z: -25, rotY: 0.05, pad: 11 },
  { id: 'bldg_barn', x: -45, z: 32, rotY: Math.PI, pad: 9 },
  { id: 'bldg_barn', x: -84, z: -52, rotY: 0.4, pad: 9 },
  // The shut farmhouse beside the road at `m-house-run` (230, 30), the what-if refuge.
  { id: 'bldg_farmhouse_cape', x: 232, z: 46, rotY: Math.PI, pad: 9 },
  { id: 'bldg_outbuilding_thatch', x: 252, z: 56, rotY: Math.PI, pad: 5 },
  // Menotomy stand-in at the road's east end (`z-menotomy-trigger` (380, 62)): a tavern and shut houses.
  { id: 'bldg_tavern', x: 372, z: 92, rotY: Math.PI, pad: 12 },
  // z 33, not 38: the road militiaman `voice-road` spawns at (400, 40), which was inside the footprint.
  { id: 'bldg_farmhouse_saltbox', x: 402, z: 33, rotY: 0.1, pad: 9 },
  { id: 'bldg_townhouse_brick', x: 338, z: 30, rotY: 0.15, pad: 9 },
  { id: 'bldg_townhouse_brick', x: 418, z: 100, rotY: Math.PI, pad: 9 },
  // Farms between the hills (extras, G).
  { id: 'bldg_farmhouse_saltbox', x: -330, z: -80, rotY: 0.15, pad: 9 },
  { id: 'bldg_farmhouse_cape', x: -200, z: 40, rotY: Math.PI, pad: 9 },
  { id: 'bldg_farmhouse_cape', x: 20, z: 52, rotY: Math.PI, pad: 9 },
  { id: 'lm_farmhouse_ell', x: 150, z: 60, rotY: Math.PI, pad: 11 },
];

const KEEP_OFF: { lines: ReadonlyArray<readonly Point[]>; circles: readonly Circle[] } = {
  lines: [BATTLE_ROAD, ELM_BROOK],
  circles: [
    { x: -99, z: 3, r: 22 },
    { x: 110, z: -45, r: 30 },
    { x: 290, z: 38, r: 24 },
  ],
};

const ROAD_HOUSES = keepClearOf(
  houseRow({
    ids: ['bldg_farmhouse_cape', 'bldg_farmhouse_saltbox', 'bldg_townhouse_brick'],
    points: [v(300, 40), v(380, 62), v(470, 85)],
    every: 48,
    offset: 22,
    sides: [1],
    salt: 'menotomy',
  }),
  { ...KEEP_OFF, existing: FIXED },
  14,
  16,
);

/** Field boulders beyond the Bay Road walls (set-11-props); blockout spots. */
const BOULDERS: readonly LandmarkPlacement[] = [
  { id: 'rk_boulder_a', x: -300, z: -65, rotY: 0.4, pad: 1 },
  { id: 'rk_cluster', x: -210, z: -47, rotY: 1.9, pad: 1 },
  { id: 'rk_boulder_b', x: -380, z: -49, rotY: 0.9, pad: 1 },
  { id: 'rk_boulder_a', x: 240, z: 30, rotY: 2.6, pad: 1 },
];

export const BATTLE_ROAD_M4: LevelLayout = {
  beds: [{ sound: 'snd-woods-day' }],
  terrain: 'set-05-lexington-m4',
  packs: ['set-05-lexington', 'set-11-props'],
  relief: 0.2,
  seed: 'terrain-battle-road-m4',
  water: { level: 0.5 },

  basins: [
    { polygon: ribbonRing(ELM_BROOK, 3.2), depth: 1.1, shelf: 3, bank: 9 },
    // Marsh on both sides of the road's east end (the Charlestown Neck stand-in, `z-neck-end`).
    {
      polygon: [v(436, -30), v(500, -30), v(500, 58), v(436, 44)],
      depth: 1.3,
      shelf: 14,
      bank: 22,
    },
    {
      polygon: [v(436, 122), v(500, 135), v(500, 320), v(436, 320)],
      depth: 1.3,
      shelf: 14,
      bank: 22,
    },
  ],
  knolls: [
    // Meriam Hill (the flank guard walks down it), Brooks Hill (about 18 m high, folded close),
    // and the rise east of the road where Percy halts.
    { x: -255, z: -95, r: 115, height: 15 },
    { x: 110, z: -45, r: 72, height: 14 },
    { x: 300, z: -2, r: 60, height: 5 },
  ],

  landmarks: [...FIXED, ...ROAD_HOUSES, ...BOULDERS, ...PERCY_GUNS],

  walls: [
    // Stone walls along the Bay Road, both sides, west of the Corner and between the hills.
    {
      ids: ['wall_stone_a', 'wall_stone_b', 'wall_stone_c'],
      points: [v(-480, -18), v(-300, -56), v(-190, -30), v(-128, -9)],
    },
    {
      ids: ['wall_stone_b', 'wall_stone_c', 'wall_stone_a'],
      points: [v(-480, 2), v(-300, -34), v(-190, -7)],
    },
    {
      ids: ['wall_stone_c', 'wall_stone_a', 'wall_stone_b'],
      points: [v(-70, 18), v(0, 24), v(100, 20), v(190, 32)],
    },
    {
      ids: ['wall_stone_a', 'wall_stone_c', 'wall_stone_b'],
      points: [v(-70, -8), v(0, -3), v(60, -6)],
    },
    {
      ids: ['wall_stone_c', 'wall_stone_b', 'wall_stone_a'],
      points: [v(120, -4), v(200, 6), v(270, 24)],
    },
  ],
  fences: [
    {
      ids: ['fence_split_rail_a', 'fence_split_rail_b'],
      points: [v(-100, -70), v(-30, -70), v(-30, -34), v(-100, -34)],
    },
    {
      ids: ['fence_split_rail_b', 'fence_split_rail_a'],
      points: [v(-70, 20), v(-20, 20), v(-20, 60), v(-70, 60)],
    },
  ],

  trees: [
    {
      seed: 'orchard',
      species: ['tree_apple_a', 'tree_apple_b'],
      count: 14,
      cx: -40,
      cz: -52,
      rx: 34,
      rz: 20,
      clearance: 4,
      scale: [0.8, 1.05],
      trunk: 0.25,
    },
    {
      seed: 'hill-woods',
      species: ['tree_oak_a', 'tree_oak_b', 'tree_pine_a', 'tree_pine_b'],
      count: 90,
      cx: -255,
      cz: -95,
      rx: 150,
      rz: 110,
      hole: { rx: 45, rz: 40 },
      clearance: 8,
      scale: [0.85, 1.3],
      trunk: 0.4,
    },
    {
      seed: 'field-trees',
      species: ['tree_oak_a', 'tree_oak_b', 'tree_elm_a', 'tree_elm_b'],
      count: 60,
      cx: 0,
      cz: 0,
      rx: 480,
      rz: 360,
      clearance: 8,
      trunk: 0.5,
    },
    {
      seed: 'woodlot',
      species: ['tree_oak_a', 'tree_oak_b', 'tree_pine_a', 'tree_pine_b', 'tree_elm_a'],
      count: 240,
      cx: 0,
      cz: 0,
      rx: 495,
      rz: 385,
      hole: { rx: 320, rz: 140 },
      clearance: 8,
      scale: [0.85, 1.3],
      trunk: 0.4,
    },
  ],

  props: [{ kind: 'lantern', x: -92, z: 8 }],

  pads: [
    // The bridge ends and the road beside the Corner are level.
    { x: -107, z: 3, r: 4, blend: 4 },
    { x: -91, z: 3, r: 4, blend: 4 },
    ...padsAlong([v(-70, 6), v(-20, 9)], 5, 8, 8),
  ],

  roads: [{ points: BATTLE_ROAD, width: 6 }],

  clear: [{ x: -99, z: 3, r: 18 }],
  greens: [],
};
