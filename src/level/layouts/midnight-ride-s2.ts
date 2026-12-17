import {
  houseRow,
  keepClearOf,
  ribbonRing,
  type Circle,
  type LandmarkPlacement,
  type LevelLayout,
  type Point,
} from '../layout';

/** M10 The Midnight Ride, id as in `src/missions/data/m10-midnight-ride.ts`. */
export const MIDNIGHT_RIDE_ID = 'a4-midnight-ride';

/**
 * M10's second stage: the ride and Lexington. Location set 5, crop M2 (Lexington Green) with the
 * three ride tiles (Charlestown Neck, Medford, Menotomy) stitched along its south edge into one
 * 1030 x 1206 m map. The crop id is shared with M11, but this script frames the crop differently
 * (the Green at (61, -157), the Buckman Tavern 64 m south of it across the Bay Road, the Clarke
 * house far to the north-east), so the layout is keyed to the mission. Every figure is a blockout
 * value from the M10 script's map table (section 1.2, all G), converted from its south-west-corner
 * offsets; the ride tiles' dressing is an invention that keeps the data's zones, markers and
 * paths clear. See `lexington-m2.ts` for M11's own framing of the same crop.
 *
 * The Bay Road runs west along the south edge of the Green; the Clarke house lane joins it from
 * the north-east; the ride road is the straight line of the three ride paths (z = 445), joined to
 * the Bay Road by a link road along the east edge.
 */
const v = (x: number, z: number): Point => ({ x, z });

export const GREEN_CENTRE = v(61, -157);

const BAY_ROAD: readonly Point[] = [
  v(520, -113),
  v(385, -113),
  v(250, -118),
  v(150, -121),
  v(70, -120),
  v(-20, -123),
  v(-120, -125),
  v(-215, -123),
  v(-300, -125),
  v(-345, -125),
  v(-430, -130),
];
const CLARKE_LANE: readonly Point[] = [
  v(335, -413),
  v(312, -350),
  v(250, -272),
  v(182, -192),
  v(125, -126),
];
const RIDE_ROAD: readonly Point[] = [
  v(515, 445),
  v(215, 445),
  v(140, 445),
  v(-135, 445),
  v(-200, 445),
  v(-515, 445),
];
const LINK_ROAD: readonly Point[] = [v(505, 445), v(512, 200), v(520, -113)];
const LANES: ReadonlyArray<readonly Point[]> = [
  [v(35, 445), v(35, 423)],
  [v(-60, 445), v(-60, 466)],
  [v(-100, 445), v(-100, 478)],
  [v(-300, 445), v(-300, 462)],
];

const FARMS = ['bldg_farmhouse_cape', 'bldg_farmhouse_saltbox', 'bldg_townhouse_brick'] as const;

const FIXED: LandmarkPlacement[] = [
  // Script: Buckman Tavern across the Bay Road from the Green, 64 m south of its centre, lit
  // (the chamber where Hancock's trunk stands is upstairs); the door faces the Green.
  { id: 'lm_buckman_tavern', x: 85, z: -93, rotY: Math.PI, lit: true, pad: 16 },
  // The meetinghouse stands at the south end of the common.
  { id: 'lm_lexington_meetinghouse', x: 28, z: -140, rotY: 0, pad: 13 },
  // Script: the Hancock-Clarke house about 0.4 km north-east of the Green; door south, onto the
  // lane (`z-clarke-door`, 335 -413). Lit: Munroe's guard and the household are up.
  { id: 'lm_hancock_clarke_house', x: 338, z: -425, rotY: -0.15, lit: true, pad: 12 },
  { id: 'bldg_outbuilding_thatch', x: 366, z: -440, rotY: -0.15, pad: 5 },
  // Farms along the Bay Road and the Clarke lane (extras, G).
  { id: 'lm_farmhouse_ell', x: -120, z: -90, rotY: 0.1, pad: 11 },
  { id: 'bldg_farmhouse_saltbox', x: 235, z: -150, rotY: -0.3, pad: 9 },
  { id: 'bldg_farmhouse_cape', x: -250, z: -90, rotY: 0.05, pad: 9 },
  { id: 'bldg_barn', x: -276, z: -84, rotY: 1.4, pad: 9 },
  { id: 'bldg_farmhouse_cape', x: 190, z: -270, rotY: -0.5, pad: 9 },
  { id: 'bldg_farmhouse_saltbox', x: 410, z: -80, rotY: 0.2, pad: 9 },
  // Old burying ground north-west of the Green (script table, about (5, -273)).
  { id: 'lm_headstones_lex_a', x: 0, z: -270, rotY: 0.2, pad: 0 },
  { id: 'lm_headstones_lex_b', x: 14, z: -276, rotY: -0.3, pad: 0 },
  { id: 'lm_headstones_lex_a', x: 6, z: -284, rotY: 0.9, pad: 0 },
  { id: 'lm_headstones_lex_b', x: -10, z: -262, rotY: 0.1, pad: 0 },
  // Script: Captain Hall's door in Medford, (35, 420); the door faces south onto the lane.
  { id: 'bldg_farmhouse_saltbox', x: 35, z: 413, rotY: 0, pad: 9 },
  // `m-farm-r2` (-60, 470), `m-r2-lane` (-100, 480): houses south of the road, door to the north.
  { id: 'bldg_farmhouse_cape', x: -60, z: 477, rotY: Math.PI, pad: 9 },
  { id: 'bldg_farmhouse_saltbox', x: -100, z: 487, rotY: Math.PI, pad: 9 },
  // `m-farm-r3` (-300, 465).
  { id: 'bldg_farmhouse_cape', x: -300, z: 472, rotY: Math.PI, lit: true, pad: 9 },
  // Menotomy: a tavern on the road (the set pack's tavern), windows lit after midnight.
  { id: 'bldg_tavern', x: -390, z: 470, rotY: Math.PI, lit: true, pad: 12 },
  // Medford: the brook bridge on the ride road (R2).
  {
    id: 'lm_bridge_elm_brook',
    x: 178,
    z: 445,
    rotY: 0,
    bank: true,
    collide: false,
    walk: [{ c: [0, -0.1, 0], h: [3, 0.15, 1.5] }],
  },
];

const KEEP_OFF: { lines: ReadonlyArray<readonly Point[]>; circles: readonly Circle[] } = {
  lines: [BAY_ROAD, CLARKE_LANE, RIDE_ROAD, LINK_ROAD, ...LANES],
  circles: [
    { x: 335, z: -413, r: 26 },
    { x: 61, z: -157, r: 55 },
    { x: 178, z: 445, r: 14 },
    { x: -355, z: -123, r: 60 },
    { x: 270, z: 462, r: 18 },
    { x: 320, z: 430, r: 50 },
  ],
};

/** Medford and Menotomy: houses along the ride road, either side, in the two village stretches. */
const VILLAGE = houseRow({
  ids: FARMS,
  points: [v(135, 445), v(-135, 445)],
  every: 36,
  offset: 20,
  sides: [1, -1],
  litEvery: 4,
  salt: 'medford',
});
const VILLAGE_W = houseRow({
  ids: FARMS,
  points: [v(-205, 445), v(-470, 445)],
  every: 44,
  offset: 20,
  sides: [1, -1],
  litEvery: 3,
  salt: 'menotomy',
});
const ROW_HOUSES = keepClearOf(
  [...VILLAGE, ...VILLAGE_W],
  { ...KEEP_OFF, existing: FIXED },
  12,
  14,
);

/** Field boulders beyond the Bay Road walls (set-11-props); blockout spots. */
const BOULDERS: readonly LandmarkPlacement[] = [
  { id: 'rk_boulder_a', x: -215, z: -146, rotY: 0.3, pad: 1 },
  { id: 'rk_cluster', x: -130, z: -100, rotY: 1.7, pad: 1 },
  { id: 'rk_boulder_b', x: 385, z: -136, rotY: 2.2, pad: 1 },
  { id: 'rk_boulder_a', x: 330, z: -92, rotY: 0.8, pad: 1 },
];

export const MIDNIGHT_RIDE_S2: LevelLayout = {
  terrain: 'set-05-lexington-m2',
  packs: ['set-05-lexington', 'set-11-props'],
  relief: 0.22,
  seed: 'terrain-midnight-ride-s2',
  // The ride is at night.
  beds: [{ sound: 'snd-night-pines' }],
  water: { level: 0.5 },

  basins: [
    {
      // Charlestown Neck (R1): marsh both sides of the road, an 85 m strip of dry ground (the chase paths cross it).
      polygon: [v(238, 310), v(480, 310), v(480, 395), v(238, 395)],
      depth: 1.4,
      shelf: 14,
      bank: 22,
    },
    {
      polygon: [v(238, 480), v(480, 480), v(480, 580), v(238, 580)],
      depth: 1.4,
      shelf: 14,
      bank: 22,
    },
    {
      // Medford: the brook the ride road crosses (R2).
      polygon: ribbonRing([v(178, 250), v(178, 445), v(178, 600)], 3),
      depth: 1.1,
      shelf: 3,
      bank: 8,
    },
  ],

  landmarks: [...FIXED, ...ROW_HOUSES, ...BOULDERS],

  walls: [
    // Stone walls along the Bay Road, west of the Green and east of the village.
    {
      ids: ['wall_stone_a', 'wall_stone_b', 'wall_stone_c'],
      points: [v(-70, -134), v(-215, -132), v(-300, -134)],
    },
    {
      ids: ['wall_stone_b', 'wall_stone_c', 'wall_stone_a'],
      points: [v(-70, -116), v(-215, -114), v(-300, -116)],
    },
    {
      ids: ['wall_stone_c', 'wall_stone_a', 'wall_stone_b'],
      points: [v(200, -126), v(385, -121), v(500, -122)],
    },
    {
      ids: ['wall_stone_a', 'wall_stone_c', 'wall_stone_b'],
      points: [v(200, -104), v(385, -104), v(500, -104)],
    },
    // The pasture where the patrol holds Revere (`z-pasture` (-355, -123)): a wall on its north side.
    {
      ids: ['wall_stone_b', 'wall_stone_a', 'wall_stone_c'],
      points: [v(-410, -170), v(-355, -178), v(-300, -172)],
    },
  ],
  fences: [
    {
      ids: ['fence_split_rail_a', 'fence_split_rail_b'],
      points: [v(21, 423), v(48, 423), v(48, 405), v(21, 405)],
    },
  ],

  trees: [
    {
      seed: 'elms',
      species: ['tree_elm_a', 'tree_elm_b'],
      count: 12,
      cx: 61,
      cz: -157,
      rx: 100,
      rz: 80,
      hole: { rx: 62, rz: 48 },
      clearance: 6,
      trunk: 0.45,
    },
    {
      seed: 'orchard',
      species: ['tree_apple_a', 'tree_apple_b'],
      count: 14,
      cx: -230,
      cz: -150,
      rx: 38,
      rz: 26,
      clearance: 4,
      scale: [0.8, 1.05],
      trunk: 0.25,
    },
    {
      seed: 'field-trees',
      species: ['tree_oak_a', 'tree_oak_b', 'tree_elm_a', 'tree_elm_b'],
      count: 60,
      cx: 0,
      cz: -150,
      rx: 500,
      rz: 420,
      hole: { rx: 110, rz: 90 },
      clearance: 8,
      trunk: 0.5,
    },
    {
      seed: 'woodlot-north',
      species: ['tree_oak_a', 'tree_oak_b', 'tree_pine_a', 'tree_pine_b', 'tree_elm_a'],
      count: 200,
      cx: 0,
      cz: -320,
      rx: 505,
      rz: 280,
      hole: { rx: 330, rz: 140 },
      clearance: 8,
      scale: [0.85, 1.3],
      trunk: 0.4,
    },
    // The ride tiles: elms and oaks in the hedgerows along the road, wooded edges.
    {
      seed: 'ride-trees',
      species: ['tree_oak_a', 'tree_oak_b', 'tree_elm_a', 'tree_elm_b', 'tree_pine_b'],
      count: 90,
      cx: 0,
      cz: 445,
      rx: 500,
      rz: 140,
      hole: { rx: 300, rz: 70 },
      clearance: 9,
      trunk: 0.45,
    },
    {
      seed: 'ride-wood',
      species: ['tree_oak_a', 'tree_pine_a', 'tree_pine_b', 'tree_oak_b'],
      count: 110,
      cx: 0,
      cz: 490,
      rx: 505,
      rz: 110,
      hole: { rx: 380, rz: 60 },
      clearance: 10,
      scale: [0.85, 1.25],
      trunk: 0.4,
    },
  ],

  props: [
    // The chamber and the trunk (script beat 7): hidden until the runtime shows the marker.
    { kind: 'spot', x: 83, z: -104, marker: 'm-chamber', prompt: 'Go up to the chamber' },
    { kind: 'trunk', x: 88.5, z: -104, marker: 'm-trunk', prompt: "Take Hancock's trunk" },
    // The Clarke house yard: a cart and three bundles to load (script O-O4).
    { kind: 'cart', x: 325, z: -413, rotY: 0.3 },
    { kind: 'bundle', x: 340, z: -408, marker: 'm-bundle-1', prompt: 'Carry the bundle of linen' },
    { kind: 'bundle', x: 342, z: -413, marker: 'm-bundle-2', prompt: 'Carry the bundle of silver' },
    { kind: 'bundle', x: 338, z: -416, marker: 'm-bundle-3', prompt: 'Carry the bundle of papers' },
    { kind: 'lantern', x: 328, z: -418 },
    { kind: 'lantern', x: 80, z: -98 },
  ],

  pads: [
    // The Green and the tavern ground, the Clarke yard.
    { x: GREEN_CENTRE.x, z: GREEN_CENTRE.z, r: 46, blend: 34 },
    { x: 85, z: -90, r: 18, blend: 14 },
    { x: 335, z: -415, r: 18, blend: 14 },
    // Level the bridge approaches over the brook.
    { x: 170, z: 445, r: 4, blend: 4 },
    { x: 186, z: 445, r: 4, blend: 4 },
  ],

  roads: [
    { points: BAY_ROAD, width: 5 },
    { points: CLARKE_LANE, width: 4 },
    { points: RIDE_ROAD, width: 5 },
    { points: LINK_ROAD, width: 4 },
    ...LANES.map((points) => ({ points, width: 3 })),
  ],

  clear: [
    { x: 85, z: -93, r: 22 },
    { x: 335, z: -415, r: 28 },
    { x: 270, z: 462, r: 16 },
  ],
  greens: [[v(10, -190), v(95, -205), v(118, -160), v(92, -128), v(20, -128), v(0, -156)]],
};
