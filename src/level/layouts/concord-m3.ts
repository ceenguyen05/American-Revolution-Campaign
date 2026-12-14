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
 * Concord, the M3 crop (location set 5), 1000 x 800 m, origin at the crop centre. M12's first
 * stage: the ridge and Muster Field, the causeway down to the North Bridge, the Concord River,
 * the east bank. Every number is a blockout value from the M12 script's map table (section 1.2,
 * all G), centre-origin metres anchored on the bridge at (117, 55). Nothing here claims a
 * surveyed position; the houses on the ridge are kit stand-ins at the table's houselot points.
 *
 * Fronts face +Z (south) at rotY 0. A rotation of r turns the front to (sin r, cos r).
 */
const v = (x: number, z: number): Point => ({ x, z });

/** The Concord River's centre line, running north to south through the bridge. */
const RIVER: readonly Point[] = [
  v(125, -400),
  v(132, -300),
  v(122, -200),
  v(116, -100),
  v(114, 0),
  v(117, 55),
  v(120, 120),
  v(128, 200),
  v(136, 300),
  v(130, 400),
];

/** The causeway: foot of the ridge to the west end of the bridge (`p-column`'s long leg). */
const CAUSEWAY: readonly Point[] = [v(-83, 55), v(100, 55)];
/** The road strip runs on to the deck (the bridge kit is 18 m, the script gives the span as 100 to 134). */
const CAUSEWAY_ROAD: readonly Point[] = [v(-83, 55), v(109, 55)];
const COLUMN_LANE: readonly Point[] = [v(-100, 20), v(-83, 55)];
const EAST_ROAD: readonly Point[] = [v(126, 55), v(150, 60), v(172, 130), v(190, 250), v(215, 395)];
const RIDGE_LANE: readonly Point[] = [v(-100, 20), v(-150, 4), v(-185, 6), v(-215, 24)];
const MANSE_LANE: readonly Point[] = [v(150, 60), v(160, 20), v(190, -18), v(205, -28)];

const FIXED: LandmarkPlacement[] = [
  // The bridge (timber, loose planks): 18 m deck on the river's line, the deck meeting both banks.
  {
    id: 'bridge_north_bridge',
    x: 117,
    z: 55,
    rotY: 0,
    bank: true,
    collide: false,
    walk: [{ c: [0, -0.1, 0], h: [9, 0.15, 2.2] }],
  },
  // Rev. William Emerson's house (the Old Manse), east of the river, about (205, -40).
  { id: 'lm_old_manse', x: 205, z: -40, rotY: -0.1, pad: 11 },
  // Elisha Jones's house, east of the river, about (190, 165); door to the road on its west.
  { id: 'bldg_farmhouse_saltbox', x: 206, z: 165, rotY: -Math.PI / 2, pad: 9 },
  { id: 'bldg_outbuilding_thatch', x: 222, z: 182, rotY: -1.2, pad: 5 },
  // The ridge houselots (Maj. John Buttrick's and four others, MG 3.4), about (-170, -5),
  // (-200, 20) and (-150, -40). Which house is whose is not claimed.
  { id: 'bldg_farmhouse_saltbox', x: -170, z: -5, rotY: 0.25, pad: 9 },
  { id: 'bldg_farmhouse_cape', x: -200, z: 22, rotY: 0.1, pad: 9 },
  { id: 'bldg_farmhouse_cape', x: -150, z: -42, rotY: 0.35, pad: 9 },
  { id: 'bldg_barn', x: -190, z: -32, rotY: 1.5, pad: 9 },
  { id: 'bldg_outbuilding_thatch', x: -214, z: 8, rotY: 0.2, pad: 5 },
  // Farms along the road to the village (extras, G).
  { id: 'lm_farmhouse_ell', x: 150, z: 215, rotY: Math.PI / 2, pad: 11 },
  { id: 'bldg_farmhouse_cape', x: 232, z: 310, rotY: -1.5, pad: 9 },
  { id: 'bldg_farmhouse_saltbox', x: 105, z: 290, rotY: 1.4, pad: 9 },
  { id: 'bldg_barn', x: 90, z: 312, rotY: 0, pad: 9 },
];

const KEEP_OFF: { lines: ReadonlyArray<readonly Point[]>; circles: readonly Circle[] } = {
  lines: [CAUSEWAY, COLUMN_LANE, EAST_ROAD, RIDGE_LANE, MANSE_LANE, RIVER],
  circles: [
    { x: -90, z: 15, r: 30 },
    { x: 117, z: 55, r: 24 },
    { x: 150, z: 60, r: 16 },
  ],
};

const ROAD_FARMS = keepClearOf(
  houseRow({
    ids: ['bldg_farmhouse_cape', 'bldg_farmhouse_saltbox'],
    points: [v(172, 130), v(190, 250), v(215, 395)],
    every: 90,
    offset: 20,
    sides: [-1],
    salt: 'concord-road',
  }),
  { ...KEEP_OFF, existing: FIXED },
  14,
  16,
);

/** Field boulders by the ridge and east walls (set-11-props); blockout spots. */
const BOULDERS: readonly LandmarkPlacement[] = [
  { id: 'rk_boulder_a', x: -140, z: -40, rotY: 0.6, pad: 1 },
  { id: 'rk_cluster', x: 236, z: 170, rotY: 2.4, pad: 1 },
];

export const CONCORD_M3: LevelLayout = {
  beds: [{ sound: 'snd-brook' }],
  terrain: 'set-05-lexington-m3',
  packs: ['set-05-lexington', 'set-11-props'],
  relief: 0.2,
  seed: 'terrain-concord-m3',
  water: { level: 0.5 },

  basins: [
    {
      // The river: 16 m wide at the bridge (the deck is 18 m), slow, about 2 m deep.
      polygon: ribbonRing(RIVER, 8),
      depth: 1.6,
      shelf: 5,
      bank: 16,
    },
  ],
  knolls: [
    // The ridge the militia held, above the Muster Field (-90, 15).
    { x: -140, z: -12, r: 125, height: 9 },
  ],

  landmarks: [...FIXED, ...ROAD_FARMS, ...BOULDERS],

  walls: [
    // The causeway's low stone wall on its north side (`z-causeway-wall`, centre (0, 49)).
    { ids: ['wall_stone_causeway'], points: [v(-83, 49), v(100, 49)] },
    // Field walls on the ridge (the Muster Field is open pasture).
    {
      ids: ['wall_stone_a', 'wall_stone_b', 'wall_stone_c'],
      points: [v(-125, -30), v(-60, -22), v(-45, 8)],
    },
    {
      ids: ['wall_stone_b', 'wall_stone_c', 'wall_stone_a'],
      points: [v(-70, 62), v(-40, 70), v(40, 72), v(95, 70)],
    },
    {
      ids: ['wall_stone_c', 'wall_stone_a', 'wall_stone_b'],
      points: [v(176, 70), v(214, 120), v(226, 200)],
    },
  ],
  fences: [
    {
      ids: ['fence_split_rail_a', 'fence_split_rail_b'],
      points: [v(-232, 22), v(-232, -14), v(-190, -14)],
    },
    {
      ids: ['fence_split_rail_b', 'fence_split_rail_a'],
      points: [v(222, -22), v(246, -22), v(246, -62)],
    },
  ],

  trees: [
    // Apple trees by the ridge houses and the Manse.
    {
      seed: 'ridge-orchard',
      species: ['tree_apple_a', 'tree_apple_b'],
      count: 14,
      cx: -180,
      cz: 28,
      rx: 40,
      rz: 24,
      clearance: 5,
      scale: [0.8, 1.05],
      trunk: 0.25,
    },
    {
      seed: 'manse-elms',
      species: ['tree_elm_a', 'tree_elm_b'],
      count: 10,
      cx: 205,
      cz: -40,
      rx: 55,
      rz: 40,
      hole: { rx: 14, rz: 12 },
      clearance: 5,
      trunk: 0.45,
    },
    // River willows and elms on both banks.
    {
      seed: 'river-trees',
      species: ['tree_elm_a', 'tree_elm_b', 'tree_oak_b'],
      count: 50,
      cx: 125,
      cz: 0,
      rx: 60,
      rz: 390,
      hole: { rx: 14, rz: 380 },
      clearance: 8,
      trunk: 0.45,
    },
    {
      seed: 'field-trees',
      species: ['tree_oak_a', 'tree_oak_b', 'tree_elm_a', 'tree_elm_b'],
      count: 50,
      cx: 0,
      cz: 0,
      rx: 470,
      rz: 370,
      hole: { rx: 150, rz: 80 },
      clearance: 8,
      trunk: 0.5,
    },
    {
      seed: 'woodlot',
      species: ['tree_oak_a', 'tree_oak_b', 'tree_pine_a', 'tree_pine_b', 'tree_elm_a'],
      count: 240,
      cx: 0,
      cz: 0,
      rx: 500,
      rz: 395,
      hole: { rx: 300, rz: 220 },
      clearance: 8,
      scale: [0.85, 1.3],
      trunk: 0.4,
    },
  ],

  props: [
    // Where Captain Davis and Luther Blanchard fell (shown by the script after the volley).
    { kind: 'spot', x: 82, z: 55, marker: 'm-davis-body', prompt: 'Kneel by Captain Davis' },
    { kind: 'spot', x: 78, z: 52, marker: 'm-blanchard', prompt: 'Kneel by Luther Blanchard' },
    { kind: 'lantern', x: 98, z: 60 },
  ],

  pads: [
    // The Muster Field on the ridge top, and the bridge ends.
    { x: -90, z: 15, r: 22, blend: 28 },
    { x: 102, z: 55, r: 5, blend: 4 },
    { x: 132, z: 56, r: 5, blend: 4 },
    // The causeway is level with the ground it crosses, link by link.
    ...padsAlong([v(-83, 55), v(96, 55)], 6, 7, 9),
    ...padsAlong([v(142, 58), v(150, 60), v(172, 130)], 5, 8, 8),
  ],

  roads: [
    { points: CAUSEWAY_ROAD, width: 9 },
    { points: COLUMN_LANE, width: 5 },
    { points: EAST_ROAD, width: 6 },
    { points: RIDGE_LANE, width: 4 },
    { points: MANSE_LANE, width: 4 },
  ],

  clear: [{ x: -90, z: 15, r: 30 }],
  greens: [
    [v(-80, 25), v(-40, 25), v(30, 22), v(90, 34), v(90, 44), v(30, 36), v(-40, 38), v(-80, 40)],
  ],
};
