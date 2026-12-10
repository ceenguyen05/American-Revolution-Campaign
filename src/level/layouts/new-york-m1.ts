import type { NpcBoatDef } from '../../gameplay/boat/npc-boats';
import {
  houseRow,
  keepClearOf,
  padsAlong,
  type Circle,
  type LandmarkPlacement,
  type LevelLayout,
  type Point,
  type PropPlacement,
} from '../layout';

/**
 * The East River at the Brooklyn ferry, the M1 crop of location set 6 (`set-06-new-york-m1`),
 * 1000 x 600 m, origin at the crop centre, +x east, -z north. M14 (L-07). Every number is a
 * blockout value from the M14 script's map table (section 1.2, all G): Brooklyn on the east edge
 * with Ferry Road and Front Street, the Manhattan landing on the west, a 700 m river between.
 *
 * Shore plan: the river is one basin from the Brooklyn shore (x = 352, the stairs head) to the
 * Manhattan shore (x = -350). Two short timber landings (spits) flank the boat's slip on the
 * Brooklyn side, so the crews at (340, 22) stand on land; a spit at the Manhattan landing carries
 * the officer at (-340, -55). `p-crossing` starts 7 m off the Brooklyn shore and ends 5 m off the
 * Manhattan one.
 *
 * Kit: location set 6 (`ny_*`): frame and gambrel farmhouses on the Brooklyn side, row houses and
 * brick warehouses on the Manhattan side, the burned stone ferry house as a ruin, the Corporation
 * House, the Rapalje gentry house, the market shed, timber wharves and the dismounted gun in the
 * road mud. Trees come from the Lexington kit (set 5).
 *
 * Fronts face +Z (south) at rotY 0. A rotation of r turns the front to (sin r, cos r).
 */
const v = (x: number, z: number): Point => ({ x, z });

/** Ferry Road: from the stairs head east into Brooklyn. */
const FERRY_ROAD: readonly Point[] = [v(352, 5), v(420, 5), v(500, 5)];
/** Front Street, the last street above the waterline (north to south). */
const FRONT_STREET: readonly Point[] = [
  v(366, -290),
  v(366, -150),
  v(366, -30),
  v(366, 60),
  v(366, 160),
  v(370, 290),
];
/** Manhattan's shore street (west edge). */
const SHORE_STREET: readonly Point[] = [
  v(-404, -290),
  v(-404, -150),
  v(-402, 0),
  v(-404, 150),
  v(-404, 290),
];

const BROOKLYN_IDS = ['ny_gambrel_house', 'ny_frame_house', 'ny_frame_house'] as const;
const MANHATTAN_IDS = [
  'ny_gambrel_house',
  'ny_row_house_b',
  'ny_row_house_a',
  'ny_warehouse_wood',
] as const;

const FIXED: LandmarkPlacement[] = [
  // Stone ferry-house site (burned 1748), (368, 30): the ruined shell, front to the river (G; the
  // script asks the level builder to flag ruin or replacement, the ruin is the choice made).
  { id: 'ny_ferry_house_ruin', x: 372, z: 32, rotY: -Math.PI / 2, pad: 9 },
  // Corporation House, about 18 m a side, set into the road, (400, -10); front to Ferry Road.
  { id: 'ny_corporation_house', x: 400, z: -14, rotY: 0, pad: 12 },
  // Rapalje house with gardens down to the river, (385, -45); front to the water (west).
  { id: 'ny_gentry_house', x: 388, z: -48, rotY: -Math.PI / 2, pad: 9 },
  // The market and slaughterhouses, (415, 60), empty at night.
  { id: 'ny_market_shed', x: 418, z: 66, rotY: 0, pad: 9 },
  { id: 'ny_outbuilding', x: 448, z: 80, rotY: 0.3, pad: 5 },
  { id: 'ny_outbuilding', x: 392, z: 86, rotY: -0.2, pad: 5 },
  // The abandoned gun in the road mud (`m-gun-mud`), barrel off its carriage.
  { id: 'ny_gun_dismounted', x: 420, z: 20, rotY: 0.5, pad: 2 },
  // Brooklyn timber slips: two short piers on the spits' outer ends (decks walkable).
  {
    id: 'ny_wharf_b',
    x: 352,
    z: 21,
    rotY: Math.PI,
    y: 1.05,
    collide: false,
    walk: [{ c: [4.5, -0.1, 0], h: [4.5, 0.15, 1.3] }],
  },
  {
    id: 'ny_wharf_b',
    x: 352,
    z: -21,
    rotY: Math.PI,
    y: 1.05,
    collide: false,
    walk: [{ c: [4.5, -0.1, 0], h: [4.5, 0.15, 1.3] }],
  },
  // Manhattan: wharves with their finger piers, shipyard sheds behind them (dark, no lights).
  {
    id: 'ny_wharf_a',
    x: -352,
    z: -150,
    rotY: 0,
    y: 1.05,
    collide: false,
    walk: [{ c: [8, -0.1, 0], h: [8, 0.15, 1.8] }],
  },
  {
    id: 'ny_wharf_a',
    x: -352,
    z: 70,
    rotY: 0,
    y: 1.05,
    collide: false,
    walk: [{ c: [8, -0.1, 0], h: [8, 0.15, 1.8] }],
  },
  {
    id: 'ny_wharf_b',
    x: -352,
    z: 200,
    rotY: 0,
    y: 1.05,
    collide: false,
    walk: [{ c: [4.5, -0.1, 0], h: [4.5, 0.15, 1.3] }],
  },
  { id: 'ny_shipyard_shed', x: -378, z: -140, rotY: Math.PI / 2, pad: 9 },
  { id: 'ny_warehouse_brick', x: -378, z: 80, rotY: Math.PI / 2, pad: 9 },
  { id: 'ny_shipyard_shed', x: -380, z: -210, rotY: Math.PI / 2, pad: 9 },
  { id: 'ny_warehouse_wood', x: -380, z: 210, rotY: Math.PI / 2, pad: 9 },
];

const KEEP_OFF: { lines: ReadonlyArray<readonly Point[]>; circles: readonly Circle[] } = {
  lines: [FERRY_ROAD, FRONT_STREET, SHORE_STREET],
  circles: [
    { x: 362, z: 14, r: 10 },
    { x: 356, z: 20, r: 8 },
    { x: 356, z: -10, r: 8 },
    { x: 420, z: 20, r: 8 },
    { x: -345, z: -50, r: 24 },
    { x: -352, z: -58, r: 12 },
  ],
};

const BROOKLYN = keepClearOf(
  [
    ...houseRow({
      ids: BROOKLYN_IDS,
      points: [v(430, 5), v(500, 5)],
      every: 34,
      offset: 12,
      sides: [1, -1],
      salt: 'ferry',
    }),
    ...houseRow({
      ids: BROOKLYN_IDS,
      points: FRONT_STREET,
      every: 34,
      offset: 12,
      sides: [1],
      from: 0,
      salt: 'front',
    }),
  ],
  { ...KEEP_OFF, existing: FIXED },
  9.5,
  13,
).filter((l) => l.x > 358);

const MANHATTAN = keepClearOf(
  houseRow({
    ids: MANHATTAN_IDS,
    points: SHORE_STREET,
    every: 36,
    offset: 12,
    sides: [1, -1],
    salt: 'manhattan',
  }),
  { ...KEEP_OFF, existing: FIXED },
  9.5,
  13,
).filter((l) => l.x < -362);

/** M14's `p-crossing`, the player's route (the mission's path, repeated here for the other boats). */
const P_CROSSING: readonly Point[] = [
  v(345, 5),
  v(200, -8),
  v(60, -25),
  v(-100, -42),
  v(-345, -60),
];

/**
 * The rest of the embarkation on the river (E-34): two loaded boats pulling for Manhattan either
 * side of the player's and an empty one coming back to the Brooklyn slip. They push off when the
 * calm begins (`phase-b`) and are gone when the fog closes in for the last load (`phase-c`).
 */
const RIVER_TRAFFIC: NpcBoatDef[] = [
  {
    id: 'ferry-north',
    profile: 'troop-boat-m14',
    route: P_CROSSING,
    offset: 55,
    speed: 1.1,
    crew: 8,
    passengers: 24,
    side: 'continental',
    goFlag: 'phase-b',
    delay: 10,
    removeFlag: 'phase-c',
  },
  {
    id: 'ferry-south',
    profile: 'troop-boat-m14',
    route: P_CROSSING,
    offset: -60,
    speed: 1.15,
    crew: 8,
    passengers: 26,
    side: 'continental',
    goFlag: 'phase-b',
    delay: 22,
    removeFlag: 'phase-c',
  },
  {
    id: 'ferry-back',
    profile: 'troop-boat-m14',
    route: [...P_CROSSING].reverse(),
    offset: 110,
    speed: 1.4,
    crew: 8,
    side: 'continental',
    goFlag: 'phase-b',
    delay: 4,
    removeFlag: 'phase-c',
  },
];

export const NEW_YORK_M1: LevelLayout = {
  terrain: 'set-06-new-york-m1',
  packs: ['set-06-new-york', 'set-05-lexington'],
  relief: 0.1,
  seed: 'terrain-new-york-m1',
  water: { level: 0.5 },
  npcBoats: RIVER_TRAFFIC,

  basins: [
    {
      // The East River, 700 m on the corridor. The Brooklyn shore runs at x = 352 with two timber
      // spits (z -30..-12 and 12..30) either side of the slip; the Manhattan shore at x = -350 with
      // a spit at the landing (z -57..-30) that carries the officer.
      polygon: [
        v(352, -400),
        v(352, -30),
        v(334, -30),
        v(334, -12),
        v(352, -12),
        v(352, 12),
        v(334, 12),
        v(334, 30),
        v(352, 30),
        v(352, 400),
        v(-350, 400),
        v(-350, -30),
        v(-332, -30),
        v(-332, -57),
        v(-350, -57),
        v(-350, -400),
      ],
      depth: 2.6,
      shelf: 9,
      bank: 14,
    },
  ],
  knolls: [
    // Columbia Heights, the backdrop rising at the east edge (Fort Stirling stood on it).
    { x: 545, z: 20, r: 190, height: 18 },
    // The Manhattan rise beyond the shipyards.
    { x: -520, z: -60, r: 160, height: 10 },
  ],

  landmarks: [...FIXED, ...BROOKLYN, ...MANHATTAN],

  walls: [],
  fences: [
    // Garden fence behind the Rapalje house, down to the river.
    {
      ids: ['ny_post_rail'],
      points: [v(372, -66), v(372, -30)],
    },
  ],

  trees: [
    {
      seed: 'brooklyn-elms',
      species: ['tree_elm_a', 'tree_elm_b', 'tree_oak_a', 'tree_apple_a'],
      count: 34,
      cx: 430,
      cz: 10,
      rx: 120,
      rz: 270,
      clearance: 9,
      scale: [0.8, 1.1],
      trunk: 0.4,
    },
    {
      seed: 'manhattan-elms',
      species: ['tree_elm_a', 'tree_elm_b', 'tree_oak_b'],
      count: 20,
      cx: -440,
      cz: 0,
      rx: 55,
      rz: 270,
      clearance: 9,
      scale: [0.8, 1.1],
      trunk: 0.4,
    },
  ],

  props: [
    // The man afraid of the water and the sick Maryland man: prompt carriers on their markers.
    {
      kind: 'spot',
      x: 356,
      z: 20,
      marker: 'm-levy',
      prompt: 'Steady the frightened levy',
    } satisfies PropPlacement,
    {
      kind: 'spot',
      x: 356,
      z: -10,
      marker: 'm-maryland',
      prompt: 'Help the sick Maryland man',
    } satisfies PropPlacement,
    // Stacked baggage and barrels at the stairs.
    { kind: 'bundle', x: 360, z: -3 },
    { kind: 'bundle', x: 362, z: 9 },
    { kind: 'trunk', x: 364, z: -2 },
    { kind: 'barrel', x: 358, z: 26 },
    { kind: 'barrel', x: 359, z: -22 },
  ],

  pads: [
    // The stairs head, the slip spits, Ferry Road's first stretch and the Manhattan spit.
    { x: 360, z: 5, r: 6, blend: 4 },
    { x: 342, z: 21, r: 5, blend: 3 },
    { x: 342, z: -21, r: 5, blend: 3 },
    { x: -341, z: -45, r: 6, blend: 4 },
    ...padsAlong([v(364, 5), v(420, 5)], 5, 8, 8),
  ],

  roads: [
    { points: FERRY_ROAD, width: 6 },
    { points: FRONT_STREET, width: 5 },
    { points: SHORE_STREET, width: 5 },
  ],

  clear: [
    { x: 356, z: 5, r: 28 },
    { x: -345, z: -50, r: 24 },
  ],
  greens: [],
};
