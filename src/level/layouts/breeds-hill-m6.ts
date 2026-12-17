import {
  houseRow,
  keepClearOf,
  padsAlong,
  type Circle,
  type LandmarkPlacement,
  type LevelLayout,
  type Point,
  type PropPlacement,
  type Run,
} from '../layout';

/**
 * Breed's Hill and the Charlestown peninsula, the M6 crop of location set 4 (`set-04-boston-m6`),
 * 1000 x 1000 m, origin at the crop centre, +x east, -z north. M13 (L-07). Every number is a
 * blockout value from the M13 script's map table (section 1.1, all G): the redoubt at (-90, 120),
 * the breastwork toward the Mystic, the rail fence at x = -260, the beach wall, Bunker Hill folded
 * to (-380, -40), Morton's Hill, Charlestown on the south edge.
 *
 * Kit stand-ins (no pack for this crop's earthworks yet): the redoubt wall and the breastwork use
 * the Saratoga breastwork pieces, the rail fence uses the Frontier rails, and the town uses the
 * Boston frame houses. Replace them when a Breed's Hill earthwork kit exists.
 *
 * Fronts face +Z (south) at rotY 0. A rotation of r turns the front to (sin r, cos r).
 */
const v = (x: number, z: number): Point => ({ x, z });

/** The redoubt: about 45 m a side, centre (-90, 120), one entrance at the rear (west) at (-113, 120). */
const REDOUBT = { cx: -90, cz: 120, half: 22.5 } as const;
const GATE_HALF = 3.5;

/** `p-retreat`: the way out of the rear gate to the west edge (and the Neck beyond the crop). */
const RETREAT: readonly Point[] = [
  v(-113, 120),
  v(-200, 122),
  v(-300, 105),
  v(-380, 80),
  v(-455, 60),
];

/** The lane from Charlestown up to the hill's south side. */
const HILL_LANE: readonly Point[] = [v(40, 300), v(0, 250), v(-40, 200), v(-60, 168)];

/** Charlestown on the south edge: two streets and two lanes (script box centre (100, 375), 300 x 160). */
const TOWN_STREETS: Record<string, readonly Point[]> = {
  north: [v(-50, 330), v(60, 330), v(160, 330), v(250, 330)],
  south: [v(-50, 392), v(60, 392), v(160, 392), v(250, 392)],
  lane_w: [v(40, 300), v(40, 360), v(40, 450)],
  lane_e: [v(170, 300), v(170, 360), v(170, 450)],
};

const ALL_ROADS: ReadonlyArray<readonly Point[]> = [
  ...Object.values(TOWN_STREETS),
  HILL_LANE,
  RETREAT,
];

const BREASTWORK: readonly Point[] = [v(-80, 98), v(-78, 54), v(-75, 10)];
const RAIL_FENCE: readonly Point[] = [v(-250, 28), v(-255, -120), v(-260, -300)];
const BEACH_WALL: readonly Point[] = [v(-260, -300), v(-260, -336)];

const FIXED: LandmarkPlacement[] = [
  // A frame farm west of the hill, set back from the retreat (extras, G).
  { id: 'bldg_farmhouse_cape', x: -330, z: 190, rotY: 0.3, pad: 9 },
  { id: 'bldg_barn', x: -300, z: 215, rotY: Math.PI, pad: 9 },
  { id: 'bldg_farmhouse_saltbox', x: 200, z: -120, rotY: Math.PI, pad: 9 },
  { id: 'bldg_outbuilding_thatch', x: 222, z: -104, rotY: 0.2, pad: 5 },
];

const KEEP_OFF: { lines: ReadonlyArray<readonly Point[]>; circles: readonly Circle[] } = {
  lines: ALL_ROADS,
  circles: [
    { x: -90, z: 120, r: 38 },
    { x: -90, z: 152, r: 16 },
    { x: 40, z: 115, r: 40 },
  ],
};

/** Charlestown's frame houses; the lane houses face the street, a few more behind the south street. */
const TOWN_IDS = ['bos_charlestown_house', 'bos_wood_gambrel'] as const;
const TOWN_ROWS: LandmarkPlacement[] = [
  ...houseRow({
    ids: TOWN_IDS,
    points: TOWN_STREETS['north']!,
    every: 30,
    offset: 11,
    sides: [1, -1],
    salt: 'ct-north',
  }),
  ...houseRow({
    ids: TOWN_IDS,
    points: TOWN_STREETS['south']!,
    every: 30,
    offset: 11,
    sides: [1],
    salt: 'ct-south',
  }),
  ...houseRow({
    ids: TOWN_IDS,
    points: TOWN_STREETS['lane_w']!,
    every: 34,
    offset: 11,
    sides: [1, -1],
    salt: 'ct-lane-w',
  }),
  ...houseRow({
    ids: TOWN_IDS,
    points: TOWN_STREETS['lane_e']!,
    every: 34,
    offset: 11,
    sides: [1, -1],
    salt: 'ct-lane-e',
  }),
];
const TOWN = keepClearOf(TOWN_ROWS, { ...KEEP_OFF, existing: FIXED }, 9.5, 12);

/** Crop patches in the pastures between the fence and the redoubt (knee-high, nothing collides). */
const FIELDS: LandmarkPlacement[] = keepClearOf(
  [
    [-210, -40],
    [-190, -120],
    [-170, -190],
    [-215, -230],
    [-150, 20],
    [-30, -150],
    [20, -90],
    [60, -170],
    [10, -230],
    [130, -60],
    [150, 20],
    [-60, -240],
  ].map(([x, z], i) => ({
    id: i % 2 === 0 ? 'fr_crop_grain' : 'sa_crop_wheat_a',
    x: x!,
    z: z!,
    rotY: i * 0.7,
    collide: false,
  })),
  { lines: [BREASTWORK, RAIL_FENCE, ...ALL_ROADS], circles: KEEP_OFF.circles, existing: FIXED },
  12,
  14,
);

/** One side of the redoubt, as a run of breastwork pieces. */
const side = (a: Point, b: Point, order: 'ab' | 'ba' = 'ab'): Run => ({
  ids:
    order === 'ab'
      ? ['sa_breastwork_a', 'sa_breastwork_b']
      : ['sa_breastwork_b', 'sa_breastwork_a'],
  points: [a, b],
});

const { cx, cz, half } = REDOUBT;
const REDOUBT_WALLS: Run[] = [
  // North wall, east wall (the British objective), south wall (where the company digs).
  side(v(cx - half, cz - half), v(cx + half, cz - half)),
  side(v(cx + half, cz - half), v(cx + half, cz + half), 'ba'),
  side(v(cx + half, cz + half), v(cx - half, cz + half)),
  // West wall with the rear gate left open.
  side(v(cx - half, cz + half), v(cx - half, cz + GATE_HALF), 'ba'),
  side(v(cx - half, cz - GATE_HALF), v(cx - half, cz - half)),
];

export const BREEDS_HILL_M6: LevelLayout = {
  terrain: 'set-04-boston-m6',
  packs: ['set-04-boston', 'set-05-lexington', 'set-03-frontier', 'set-08-saratoga'],
  relief: 0.16,
  seed: 'terrain-breeds-hill-m6',
  // The hill stands over the harbour; it has to serve the night dig and the afternoon.
  beds: [{ sound: 'snd-wind-harbour' }],
  water: { level: 0.5 },

  basins: [
    {
      // The Mystic and its marsh along the north edge, beyond the beach wall.
      polygon: [
        v(-498, -498),
        v(498, -498),
        v(498, -342),
        v(250, -338),
        v(0, -344),
        v(-260, -341),
        v(-498, -334),
      ],
      depth: 2.6,
      shelf: 16,
      bank: 30,
    },
    {
      // The Charles, south-west: the ships' water (`m-ships`).
      polygon: [v(-498, 498), v(-498, 250), v(-420, 300), v(-340, 372), v(-270, 440), v(-215, 498)],
      depth: 2.6,
      shelf: 18,
      bank: 28,
    },
  ],
  knolls: [
    // Breed's Hill: the redoubt stands on its crown.
    { x: -80, z: 110, r: 160, height: 12 },
    // Bunker Hill rise, folded close (the retreat runs toward it).
    { x: -380, z: -40, r: 125, height: 14 },
    // Morton's Hill, north-east, ambient.
    { x: 340, z: -250, r: 100, height: 9 },
    // The slope down to Charlestown.
    { x: 100, z: 250, r: 90, height: 3 },
  ],

  landmarks: [...FIXED, ...TOWN, ...FIELDS],

  walls: [
    ...REDOUBT_WALLS,
    // The breastwork, from the redoubt's north wall toward the Mystic marsh.
    { ids: ['sa_breastwork_b', 'sa_breastwork_a'], points: BREASTWORK },
    // Stark's stone wall on the Mystic beach, the fence's extension.
    { ids: ['wall_stone_a', 'wall_stone_b', 'wall_stone_c'], points: BEACH_WALL },
  ],
  fences: [
    // The rail fence held by Durkee's company (posts, rails, hay).
    { ids: ['fr_rail_fence_a', 'fr_rail_fence_b'], points: RAIL_FENCE },
  ],

  trees: [
    {
      seed: 'pasture-trees',
      species: ['tree_oak_a', 'tree_oak_b', 'tree_elm_a', 'tree_elm_b'],
      count: 36,
      cx: 0,
      cz: -20,
      rx: 470,
      rz: 300,
      clearance: 10,
      scale: [0.8, 1.15],
      trunk: 0.4,
    },
    {
      seed: 'neck-orchard',
      species: ['tree_apple_a', 'tree_apple_b'],
      count: 14,
      cx: -380,
      cz: 190,
      rx: 70,
      rz: 40,
      clearance: 6,
      scale: [0.8, 1.05],
      trunk: 0.3,
    },
    {
      seed: 'town-yards',
      species: ['tree_elm_a', 'tree_elm_b', 'tree_apple_a'],
      count: 26,
      cx: 100,
      cz: 375,
      rx: 160,
      rz: 90,
      clearance: 8,
      scale: [0.8, 1.05],
      trunk: 0.4,
    },
    {
      seed: 'mystic-wood',
      species: ['tree_oak_a', 'tree_oak_b', 'tree_pine_a'],
      count: 40,
      cx: 150,
      cz: -300,
      rx: 330,
      rz: 40,
      clearance: 8,
      trunk: 0.4,
    },
  ],

  props: [
    // The south wall is dug from outside: two spots on it (shown by the script's dig trigger).
    {
      kind: 'bundle',
      x: -100,
      z: 152,
      marker: 'm-dig-1',
      prompt: 'Dig at the south wall',
    } satisfies PropPlacement,
    {
      kind: 'bundle',
      x: -80,
      z: 154,
      marker: 'm-dig-2',
      prompt: 'Dig at the east end of the wall',
    } satisfies PropPlacement,
    // Barrels, fascines and a cart of tools inside and behind the works.
    { kind: 'barrel', x: -102, z: 108 },
    { kind: 'barrel', x: -100, z: 112 },
    { kind: 'barrel', x: -78, z: 134 },
    { kind: 'bundle', x: -96, z: 134 },
    { kind: 'bundle', x: -84, z: 106 },
    { kind: 'trunk', x: -106, z: 128 },
    { kind: 'cart', x: -130, z: 150, rotY: 0.4 },
  ],

  pads: [
    // The redoubt floor and the rear gate, the company's dig ground, the fence's south end.
    { x: -90, z: 120, r: 28, blend: 16 },
    { x: -90, z: 152, r: 14, blend: 10 },
    { x: -250, z: 28, r: 8, blend: 10 },
    ...padsAlong(HILL_LANE, 4, 7, 6),
  ],

  roads: [
    ...Object.values(TOWN_STREETS).map((points) => ({ points, width: 6 })),
    { points: HILL_LANE, width: 5 },
    { points: RETREAT, width: 5 },
  ],

  clear: [
    { x: -90, z: 120, r: 50 },
    { x: -90, z: 152, r: 20 },
    { x: -78, z: 54, r: 48 },
    { x: 40, z: 115, r: 70 },
    { x: -260, z: -135, r: 175 },
    { x: -250, z: 28, r: 26 },
  ],
  greens: [],
};
