import {
  houseRow,
  keepClearOf,
  type Circle,
  type LandmarkPlacement,
  type LevelLayout,
  type Point,
  type PropPlacement,
} from '../layout';

/**
 * Boston North End and Charlestown, the M1 crop (location set 4), 820 x 1170 m, origin at the crop
 * centre, +x east, -z north. M10's first stage (the errands, the crossing, Charlestown).
 *
 * Every number is a blockout value from the M10 script's map table (section 1.2, all G until the
 * lidar crop and a survey layout are in), converted from the table's south-west-corner offsets
 * (E, N) with x = E - 410 and z = 585 - N. The streets are not in the script beyond its two
 * patrol loops, so the street plan is an invention that keeps those loops and the zones in the
 * data on streets; no claim about the 1775 street plan is made. Houses are kit stand-ins:
 * no house on the map is a claim about who lived there, except the two the script names (the
 * Revere House and Old North Church).
 *
 * Water: the harbour and the Charles are one basin between the two shores, with the route of the
 * player's boat inside it, at least 12 m from either shore at its two ends. A second basin is the
 * cove below the Common, where the army's boats lie (`p-transport-lights`).
 */
const v = (x: number, z: number): Point => ({ x, z });

/** Where the script puts things (map-local metres). */
export const BOSTON_SPOTS = {
  spawn: v(240, 385),
  warren: v(246, 389),
  friend: v(280, 245),
  steeple: v(298, 219),
  reverehouse: v(364, 507),
  launch: v(230, 25),
  landing: v(-125, -365),
  larkin: v(-260, -415),
} as const;

/** Streets: the two patrol loops the data walks, and the lanes joining them. */
const STREETS: Record<string, readonly Point[]> = {
  hanover: [v(150, 585), v(200, 490), v(240, 392), v(268, 300), v(270, 285)],
  square: [v(240, 392), v(300, 447), v(350, 497), v(364, 520)],
  connector: [v(270, 205), v(250, 175), v(230, 155)],
  wharf: [v(250, 65), v(240, 48)],
  west: [v(240, 392), v(160, 402), v(80, 417), v(0, 432), v(-90, 445)],
  cross: [v(268, 300), v(190, 302), v(100, 306), v(20, 318)],
  // Charlestown: from the landing up Main Street to the Salem road.
  main: [v(-125, -372), v(-180, -388), v(-260, -418), v(-300, -458), v(-350, -515)],
  lane: [v(-200, -392), v(-192, -462), v(-168, -540)],
  back: [v(-260, -418), v(-330, -380), v(-400, -360)],
};

/** The patrol loops are streets too (the data names them as paths). */
const PATROL_1: readonly Point[] = [v(270, 285), v(350, 285), v(350, 205), v(270, 205)];
const PATROL_2: readonly Point[] = [v(230, 155), v(290, 115), v(250, 65), v(190, 95)];

const ALL_STREETS: ReadonlyArray<readonly Point[]> = [
  ...Object.values(STREETS),
  PATROL_1,
  PATROL_2,
];

const TOWN = ['bos_townhouse_brick', 'bos_townhouse_brick_narrow', 'bos_wood_gambrel'] as const;
const CHARLESTOWN = ['bos_charlestown_house', 'bos_wood_gambrel'] as const;

/** Fixed buildings first (the script's places), then the rows, which keep clear of both. */
const FIXED: LandmarkPlacement[] = [
  // Script: the Revere House on North Square, door at the `m-revere-door` marker (364, 507); the
  // door faces south onto the square, the marker 2.7 m outside it.
  { id: 'lm_revere_house', x: 364, z: 500, rotY: 0, lit: true, pad: 9 },
  // Script: Old North Church, steeple at the `m-steeple` marker (298, 219); the tallest thing in
  // town. Door to the west (Salem Street). The block's four streets are the first patrol loop.
  { id: 'lm_old_north_church', x: 298, z: 219, rotY: -Math.PI / 2, lit: true, pad: 14 },
  // Script: Copp's Hill burying ground above the north shore (the script's eyeline across the
  // river), (183, 63); gate on its south side.
  { id: 'lm_burying_gate', x: 183, z: 118, rotY: Math.PI, pad: 3 },
  { id: 'lm_headstones_copps_a', x: 170, z: 78, rotY: 0.2, pad: 0 },
  { id: 'lm_headstones_copps_b', x: 190, z: 84, rotY: -0.3, pad: 0 },
  { id: 'lm_headstones_copps_a', x: 204, z: 70, rotY: 0.7, pad: 0 },
  { id: 'lm_headstones_copps_b', x: 158, z: 95, rotY: 0.1, pad: 0 },
  { id: 'lm_headstones_copps_a', x: 182, z: 100, rotY: 3.0, pad: 0 },
  { id: 'lm_headstones_copps_b', x: 214, z: 96, rotY: 0.4, pad: 0 },
  // Wharves on the north shore: finger piers running north into the water, `z-wharf` (220, 65).
  // The deck stands about a metre above the water (kit collider slab, walkable).
  {
    id: 'lm_wharf_pier_a',
    x: 224,
    z: 44,
    rotY: Math.PI / 2,
    y: 1.05,
    collide: false,
    walk: [{ c: [8, -0.1, 0], h: [8, 0.15, 1.8] }],
  },
  {
    id: 'lm_wharf_pier_b',
    x: 252,
    z: 44,
    rotY: Math.PI / 2,
    y: 1.05,
    collide: false,
    walk: [{ c: [4.5, -0.1, 0], h: [4.5, 0.15, 1.3] }],
  },
  // Warehouses behind the wharf.
  { id: 'bos_warehouse', x: 205, z: 62, rotY: 1.3, pad: 9 },
  { id: 'bos_warehouse', x: 150, z: 62, rotY: 0.2, pad: 9 },
  // Charlestown: a pier at the landing, running south into the water.
  {
    id: 'lm_wharf_pier_b',
    x: -100,
    z: -366,
    rotY: -Math.PI / 2,
    y: 1.05,
    collide: false,
    walk: [{ c: [4.5, -0.1, 0], h: [4.5, 0.15, 1.3] }],
  },
  // Script: Larkin's house stands behind the horse at (-260, -415), its front turned to it, lit (the deacon is up for the ride).
  { id: 'bos_charlestown_house', x: -250, z: -428, rotY: -0.65, lit: true, pad: 8 },
];

const KEEP_OFF: { lines: ReadonlyArray<readonly Point[]>; circles: readonly Circle[] } = {
  lines: ALL_STREETS,
  circles: [
    { x: BOSTON_SPOTS.spawn.x, z: BOSTON_SPOTS.spawn.z, r: 9 },
    { x: BOSTON_SPOTS.friend.x, z: BOSTON_SPOTS.friend.z, r: 6 },
    { x: BOSTON_SPOTS.launch.x, z: BOSTON_SPOTS.launch.z, r: 20 },
    { x: BOSTON_SPOTS.landing.x, z: BOSTON_SPOTS.landing.z, r: 24 },
  ],
};

const ROWS: LandmarkPlacement[] = [
  ...houseRow({
    ids: TOWN,
    points: STREETS['hanover']!,
    every: 30,
    offset: 11,
    sides: [1, -1],
    litEvery: 5,
    salt: 'hanover',
  }),
  ...houseRow({
    ids: TOWN,
    points: STREETS['square']!,
    every: 30,
    offset: 11,
    sides: [1, -1],
    litEvery: 4,
    salt: 'square',
  }),
  ...houseRow({
    ids: TOWN,
    points: STREETS['west']!,
    every: 36,
    offset: 11,
    sides: [1, -1],
    litEvery: 6,
    salt: 'west',
  }),
  ...houseRow({
    ids: TOWN,
    points: STREETS['cross']!,
    every: 36,
    offset: 11,
    sides: [1, -1],
    litEvery: 5,
    salt: 'cross',
  }),
  // Around the church block and the wharf loop: outside edges only.
  ...houseRow({
    ids: TOWN,
    points: PATROL_1,
    every: 32,
    offset: 11,
    sides: [-1],
    litEvery: 4,
    salt: 'p1',
  }),
  ...houseRow({
    ids: TOWN,
    points: PATROL_2,
    every: 34,
    offset: 11,
    sides: [1, -1],
    litEvery: 5,
    salt: 'p2',
  }),
  ...houseRow({
    ids: TOWN,
    points: STREETS['connector']!,
    every: 36,
    offset: 11,
    sides: [1, -1],
    salt: 'conn',
  }),
  // Charlestown, north of the river.
  ...houseRow({
    ids: CHARLESTOWN,
    points: STREETS['main']!,
    every: 34,
    offset: 11,
    sides: [1, -1],
    litEvery: 7,
    salt: 'main',
  }),
  ...houseRow({
    ids: CHARLESTOWN,
    points: STREETS['lane']!,
    every: 38,
    offset: 11,
    sides: [1, -1],
    salt: 'lane',
  }),
  ...houseRow({
    ids: CHARLESTOWN,
    points: STREETS['back']!,
    every: 40,
    offset: 11,
    sides: [-1],
    salt: 'back',
  }),
];

const HOUSES = keepClearOf(ROWS, { ...KEEP_OFF, existing: FIXED }, 9.5, 12);

export const BOSTON_M1: LevelLayout = {
  terrain: 'set-04-boston-m1',
  packs: ['set-04-boston', 'set-05-lexington'],
  // Streets and quays are level; Copp's Hill is a knoll of its own.
  relief: 0.12,
  seed: 'terrain-boston-m1',
  water: { level: 0.5 },
  // HMS Somerset in the ferry way (script map table, about 400, 730 in the south-west-corner frame;
  // the exact point and her heading on her cable are G). The boat's route and the patrol loop pass
  // clear of her hull (about 70 m overall).
  ships: [{ x: -10, z: -145, rotY: Math.PI - 0.2, y: 0.5 }],

  basins: [
    {
      // The harbour and the Charles: between the Boston shore (south) and the Charlestown shore
      // (north), open to the east and west past the crop. Route ends sit 12 m inside the shores.
      polygon: [
        v(-445, -300),
        v(-300, -334),
        v(-200, -352),
        v(-130, -357),
        v(-30, -355),
        v(100, -344),
        v(250, -334),
        v(445, -322),
        v(445, 20),
        v(300, 30),
        v(230, 37),
        v(160, 40),
        v(60, 42),
        v(-100, 32),
        v(-250, 22),
        v(-445, 4),
      ],
      depth: 3.2,
      shelf: 30,
      bank: 25,
    },
    {
      // The cove below the Common (south-west), where the transports lie.
      polygon: [v(-445, 430), v(-345, 448), v(-290, 515), v(-310, 590), v(-445, 590)],
      depth: 2.4,
      shelf: 24,
      bank: 20,
    },
  ],
  knolls: [
    // Copp's Hill, above the north shore.
    { x: 183, z: 82, r: 62, height: 8 },
    // Breed's rise behind Charlestown (a gentle swell here, not the hill of M13).
    { x: -200, z: -500, r: 110, height: 6 },
  ],

  landmarks: [...FIXED, ...HOUSES],

  walls: [
    // The burying ground's low wall, north and east sides.
    {
      ids: ['wall_stone_a', 'wall_stone_b', 'wall_stone_c'],
      points: [v(145, 104), v(145, 66), v(228, 66)],
    },
  ],
  fences: [],

  trees: [
    // A few elms in the yards of the west end and Charlestown's back lots.
    {
      seed: 'west-elms',
      species: ['tree_elm_a', 'tree_elm_b', 'tree_apple_a', 'tree_apple_b'],
      count: 26,
      cx: -120,
      cz: 360,
      rx: 220,
      rz: 160,
      clearance: 8,
      scale: [0.8, 1.05],
      trunk: 0.4,
    },
    {
      seed: 'north-elms',
      species: ['tree_elm_a', 'tree_elm_b', 'tree_oak_a'],
      count: 34,
      cx: -230,
      cz: -480,
      rx: 190,
      rz: 90,
      clearance: 8,
      scale: [0.85, 1.15],
      trunk: 0.4,
    },
    {
      seed: 'hill-elms',
      species: ['tree_elm_b', 'tree_oak_b'],
      count: 7,
      cx: 183,
      cz: 82,
      rx: 38,
      rz: 30,
      clearance: 7,
      trunk: 0.4,
    },
  ],

  props: [
    // `m-revere-door`: the prompt carrier at the door (script: boots and surtout).
    {
      kind: 'spot',
      x: 364,
      z: 507,
      marker: 'm-revere-door',
      prompt: 'Go in for your boots and coat',
    } satisfies PropPlacement,
    // Hand lanterns at the wharf and on the church block (the script's night street).
    { kind: 'lantern', x: 236, z: 50 },
    { kind: 'lantern', x: 266, z: 276 },
    { kind: 'lantern', x: 342, z: 212 },
    { kind: 'lantern', x: 354, z: 492 },
  ],

  pads: [
    // The wharf and the launch, the spawn and the church block.
    { x: 228, z: 54, r: 14, blend: 12 },
    { x: 240, z: 390, r: 10, blend: 12 },
    { x: 298, z: 219, r: 16, blend: 14 },
    { x: -125, z: -372, r: 18, blend: 14 },
  ],

  roads: [
    ...Object.values(STREETS).map((points) => ({ points, width: 6 })),
    { path: 'p-patrol-1', width: 6 },
    { path: 'p-patrol-2', width: 6 },
  ],

  clear: [
    { x: 240, z: 385, r: 10 },
    { x: 228, z: 40, r: 22 },
    { x: -125, z: -365, r: 24 },
  ],
  greens: [],
};
