import {
  houseRow,
  keepClearOf,
  type Basin,
  type Block,
  type Circle,
  type LandmarkPlacement,
  type LevelLayout,
  type Point,
  type PropPlacement,
  type Run,
  type TreeScatter,
} from '../layout';

/**
 * M7, The Distributor (`a3-distributor`): Boston's second crop (location set 4, S6b, 900 x 600 m,
 * origin at the crop centre, +x east, -z north). Two dressings of one ground: August (stage 1) and
 * the bare December scene at the Liberty Tree (stage `st-tree`, same crop, winter). Both are
 * keyed to this mission, so M8 and M9 (the same crop in their own frames) are not touched.
 *
 * Every number is a blockout value from docs/missions/m07-the-distributor.md section 1: no source
 * places Oliver's house, the stamp office or the streets between them, so the street plan and the
 * house are inventions that keep the script's zones, markers and paths on open ground. The elm is
 * at the corner of Essex and Orange in the script; Oliver's house stands set back from Essex with
 * its front door south at (0, -30).
 *
 * The house is a walkable shell built from placeholder pieces (props.ts: brick walls with window
 * panes, a plank floor, a ceiling and a gable roof) and invisible collider blocks along the same
 * lines: two rooms, a wide arch between them, the front door south and a back door to the lane.
 * Its plan fits the zones: `z-front` (x -11..11, z -41..-31, inside the walls) is the front room, `z-safe` (x -10..10,
 * z -53..-45) the back room, `z-door` the step outside the door and `z-lane` the lane behind.
 * Replace the shell with a modelled interior when the art pass has one.
 */
const v = (x: number, z: number): Point => ({ x, z });

export const DISTRIBUTOR_ID = 'a3-distributor';

/** Where the script puts things (map-local metres). */
export const DISTRIBUTOR_SPOTS = {
  spawn: v(0, -22),
  winterSpawn: v(-10, 105),
  elm: v(-130, 45),
  house: v(0, -42),
  frontDoor: v(0, -30),
  backDoor: v(0, -54),
  desk: v(-8, -46),
  gate: v(0, 16),
  coachHouse: v(34, -8),
  dock: v(300, 60),
  fortHill: v(345, 170),
} as const;

/** The coach house centre. The script marker `m-coach` stays at (34, -8), 3 m west of it. */
export const COACH_HOUSE_X = 37;

/** The house plan: x -11.6..11.6, z -54..-30, walls 3.2 m high, divider at z -42. */
export const HOUSE = { x0: -11.6, x1: 11.6, z0: -54, z1: -30, divider: -42, wall: 3.2 } as const;
/** Half the width of the front door and of the back door, metres. */
const FRONT_DOOR = 1.4;
const BACK_DOOR = 1.5;
/** The arch between the rooms: open from x -6 to 6 so the household walks through in a line. */
const ARCH = 6;

const STREETS: Record<string, readonly Point[]> = {
  // Essex: the road past the yard gate, the elm's street, and east to Oliver's dock.
  essex: [
    v(-330, 58),
    v(-230, 56),
    v(-132, 56),
    v(-70, 44),
    v(-20, 28),
    v(40, 26),
    v(150, 30),
    v(300, 42),
    v(430, 40),
  ],
  // Orange runs south from the elm.
  orange: [v(-130, 56), v(-120, 110), v(-105, 180), v(-85, 260), v(-60, 305)],
  // Bedford: the street the winter spawn stands on, to Orange.
  bedford: [v(-120, 108), v(-60, 106), v(-10, 105), v(80, 108), v(190, 115)],
  // The carriage drive from the street through the gate to the front door.
  drive: [v(0, 27), v(0, -26)],
  // The back lane behind the house.
  lane: [v(-130, -96), v(-60, -92), v(0, -92), v(70, -92), v(150, -98)],
  dock: [v(300, 42), v(300, 56)],
};

/** The way from the back door to the lane (kept free of trees and buildings). */
const BACK_WAY: readonly Point[] = [v(0, HOUSE.z0 - 2), v(0, -92)];

const STREET_LINES: ReadonlyArray<readonly Point[]> = [
  STREETS['essex']!,
  STREETS['orange']!,
  STREETS['bedford']!,
  STREETS['drive']!,
  STREETS['lane']!,
  STREETS['dock']!,
  BACK_WAY,
];

const TOWN = ['bos_townhouse_brick', 'bos_townhouse_brick_narrow', 'bos_wood_gambrel'] as const;
const BACK = ['bos_wood_gambrel', 'bldg_outbuilding_thatch', 'bos_townhouse_brick_narrow'] as const;

/** Buildings the script names or needs, before the street rows. */
const FIXED: LandmarkPlacement[] = [
  // The coach house (script: `m-coach`, where the timber falls on the night). Stands 3 m east of
  // the marker so the marker lies on its yard side, outside the collider, not inside it.
  { id: 'bldg_outbuilding_thatch', x: COACH_HOUSE_X, z: -8, rotY: -Math.PI / 2, pad: 6 },
  // Oliver's dock: the pier runs south into the slip, a warehouse on the bank.
  {
    id: 'lm_wharf_pier_a',
    x: 300,
    z: 56,
    rotY: -Math.PI / 2,
    y: 1.05,
    collide: false,
    walk: [{ c: [8, -0.1, 0], h: [8, 0.15, 1.8] }],
  },
  { id: 'bos_warehouse', x: 332, z: 60, rotY: 0.1, pad: 9 },
  // The building site on the dock's other side (a warehouse stand-in, not a claim about it).
  { id: 'bos_warehouse', x: 268, z: 56, rotY: -0.15, pad: 9 },
];

const KEEP_OFF: { lines: ReadonlyArray<readonly Point[]>; circles: readonly Circle[] } = {
  lines: STREET_LINES,
  circles: [
    // Oliver's grounds: the yard, the house, the way to the lane.
    { x: 0, z: -4, r: 32 },
    { x: 0, z: -42, r: 28 },
    { x: COACH_HOUSE_X, z: -8, r: 10 },
    // The elm and its corner.
    { x: DISTRIBUTOR_SPOTS.elm.x, z: DISTRIBUTOR_SPOTS.elm.z, r: 16 },
    // The dock and the zone round it.
    { x: DISTRIBUTOR_SPOTS.dock.x, z: DISTRIBUTOR_SPOTS.dock.z, r: 30 },
    // Where the crowd stands and the Sheriff comes from.
    { x: -70, z: 40, r: 10 },
    { x: DISTRIBUTOR_SPOTS.winterSpawn.x, z: DISTRIBUTOR_SPOTS.winterSpawn.z, r: 9 },
  ],
};

const rows = (): LandmarkPlacement[] => [
  ...houseRow({
    ids: TOWN,
    points: STREETS['essex']!,
    every: 38,
    offset: 11,
    sides: [1, -1],
    litEvery: 6,
    salt: 'm7-essex',
  }),
  ...houseRow({
    ids: TOWN,
    points: STREETS['orange']!,
    every: 36,
    offset: 11,
    sides: [1, -1],
    litEvery: 5,
    salt: 'm7-orange',
  }),
  ...houseRow({
    ids: TOWN,
    points: STREETS['bedford']!,
    every: 40,
    offset: 11,
    sides: [1, -1],
    litEvery: 6,
    salt: 'm7-bedford',
  }),
  // Back lots along the lane: outbuildings and small houses.
  ...houseRow({
    ids: BACK,
    points: STREETS['lane']!,
    every: 46,
    offset: 11,
    sides: [1, -1],
    salt: 'm7-lane',
  }),
];

const HOUSES = keepClearOf(rows(), { ...KEEP_OFF, existing: FIXED }, 9.5, 12);

/** The house: four walls, the divider, floor, ceiling and roof (see the header). */
function houseProps(): PropPlacement[] {
  const { x0, x1, z0, z1, divider, wall } = HOUSE;
  const w = x1 - x0;
  const d = z1 - z0;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const half = (a: number, b: number): number => (a + b) / 2;
  const out: PropPlacement[] = [
    // Front wall (south, z -30): two pieces round the door; the plaster faces north into the room.
    {
      kind: 'wall_window',
      x: half(x0, -FRONT_DOOR),
      z: z1,
      rotY: Math.PI,
      len: -FRONT_DOOR - x0,
    },
    {
      kind: 'wall_window',
      x: half(FRONT_DOOR, x1),
      z: z1,
      rotY: Math.PI,
      len: x1 - FRONT_DOOR,
    },
    // Back wall (north, z -54): plaster faces south; a door to the lane.
    { kind: 'wall', x: half(x0, -BACK_DOOR), z: z0, rotY: 0, len: -BACK_DOOR - x0 },
    { kind: 'wall', x: half(BACK_DOOR, x1), z: z0, rotY: 0, len: x1 - BACK_DOOR },
    // Side walls with windows (plaster faces in).
    { kind: 'wall_window', x: x0, z: cz, rotY: Math.PI / 2, len: d },
    { kind: 'wall_window', x: x1, z: cz, rotY: -Math.PI / 2, len: d },
    // The divider, with the arch between its two stubs.
    { kind: 'wall_inner', x: half(x0, -ARCH), z: divider, rotY: 0, len: -ARCH - x0 },
    { kind: 'wall_inner', x: half(ARCH, x1), z: divider, rotY: 0, len: x1 - ARCH },
    // Floor, ceiling, roof.
    { kind: 'slab', x: cx, z: cz, y: -0.1, len: w, wid: d },
    { kind: 'slab', x: cx, z: cz, y: wall, len: w + 0.4, wid: d + 0.4 },
    { kind: 'roof', x: cx, z: cz, y: wall + 0.12, len: w + 0.4, wid: d + 0.4 },
  ];
  return out;
}

/** Furniture and lamps in the house. The desk stands against the west wall of the back room. */
const FURNITURE: PropPlacement[] = [
  // The study desk (`m-desk`, -8, -46): back to the west wall, chair toward the room.
  { kind: 'desk', x: -10.45, z: -46.4, rotY: Math.PI / 2 },
  {
    kind: 'spot',
    x: DISTRIBUTOR_SPOTS.desk.x,
    z: DISTRIBUTOR_SPOTS.desk.z,
    marker: 'm-desk',
    prompt: 'Sit at the desk and write',
  },
  { kind: 'table', x: -8, z: -33.4 },
  { kind: 'trunk', x: 9, z: -51.3, rotY: 0.2 },
  { kind: 'bundle', x: 7.8, z: -51.6 },
  { kind: 'barrel', x: 9.6, z: -48.5 },
  { kind: 'lantern', x: 3.5, z: -46.5 },
  { kind: 'lantern', x: -4.5, z: -37.5 },
];

/** The yard and the street: lamps at the gate and the door, barrels in the coach yard. */
const YARD: PropPlacement[] = [
  { kind: 'lantern', x: -2.6, z: 15.2 },
  { kind: 'lantern', x: 2.6, z: 15.2 },
  { kind: 'lantern', x: -2.4, z: -28.4 },
  { kind: 'lantern', x: 2.4, z: -28.4 },
  { kind: 'barrel', x: 31, z: -3 },
  { kind: 'barrel', x: 32.2, z: -2.2 },
  { kind: 'barrel', x: 294, z: 50 },
  { kind: 'barrel', x: 306, z: 49 },
  { kind: 'bundle', x: 296, z: 52 },
];

/** The effigy on the elm's bough: the first stage only (August 1765). */
const EFFIGY: PropPlacement = {
  kind: 'effigy',
  x: DISTRIBUTOR_SPOTS.elm.x,
  z: DISTRIBUTOR_SPOTS.elm.z,
};

/** Fence: the yard front with a wide gate, and the two sides down to the house. */
const FENCES: readonly Run[] = [
  { ids: ['fence_post_rail'], points: [v(-26, 16), v(-9, 16)] },
  { ids: ['fence_post_rail'], points: [v(9, 16), v(26, 16)] },
  { ids: ['fence_post_rail'], points: [v(-26, 16), v(-26, -28)] },
  { ids: ['fence_post_rail'], points: [v(26, 16), v(26, -28)] },
];

/** Invisible collider lines along the house walls (NPCs and the player are stopped). */
function houseBlocks(): Block[] {
  const { x0, x1, z0, z1, divider } = HOUSE;
  const wall = (points: readonly Point[]): Block => ({ points, half: 0.2, height: 4.2 });
  return [
    wall([v(x0, z1), v(-FRONT_DOOR, z1)]),
    wall([v(FRONT_DOOR, z1), v(x1, z1)]),
    wall([v(x0, z1), v(x0, z0)]),
    wall([v(x1, z1), v(x1, z0)]),
    wall([v(x0, z0), v(-BACK_DOOR, z0)]),
    wall([v(BACK_DOOR, z0), v(x1, z0)]),
    wall([v(x0, divider), v(-ARCH, divider)]),
    wall([v(ARCH, divider), v(x1, divider)]),
  ];
}

/** Oliver's slip: a tidal channel running south from the dock to the crop's edge. */
const SLIP: Basin = {
  polygon: [v(262, 68), v(322, 68), v(326, 310), v(256, 310)],
  depth: 2.6,
  shelf: 26,
  bank: 22,
};

function trees(winter: boolean): TreeScatter[] {
  const lots = winter
    ? ['tree_wi_elm_a', 'tree_wi_oak_a', 'tree_wi_oak_b']
    : ['tree_elm_a', 'tree_elm_b', 'tree_apple_a', 'tree_apple_b', 'tree_oak_a'];
  return [
    // The Liberty Tree: one large elm at the corner of Essex and Orange.
    {
      seed: 'liberty-elm',
      species: [winter ? 'tree_wi_elm_a' : 'tree_elm_a'],
      count: 1,
      cx: DISTRIBUTOR_SPOTS.elm.x,
      cz: DISTRIBUTOR_SPOTS.elm.z,
      rx: 0.4,
      rz: 0.4,
      clearance: 0,
      placed: true,
      scale: [1.7, 1.7],
      trunk: 1.0,
    },
    // Back lots west and east of the house, and the south edge of the crop.
    {
      seed: 'west-lots',
      species: lots,
      count: 24,
      cx: -250,
      cz: -40,
      rx: 150,
      rz: 110,
      clearance: 8,
      scale: [0.85, 1.1],
      trunk: 0.4,
    },
    {
      seed: 'east-lots',
      species: lots,
      count: 20,
      cx: 210,
      cz: -95,
      rx: 130,
      rz: 90,
      clearance: 8,
      scale: [0.85, 1.1],
      trunk: 0.4,
    },
    {
      seed: 'south-lots',
      species: lots,
      count: 22,
      cx: 100,
      cz: 215,
      rx: 190,
      rz: 60,
      clearance: 8,
      scale: [0.85, 1.1],
      trunk: 0.4,
    },
    // Round Fort Hill, in the south-east (its own zone stays open).
    {
      seed: 'fort-hill',
      species: lots,
      count: 10,
      cx: 345,
      cz: 170,
      rx: 80,
      rz: 70,
      hole: { rx: 44, rz: 44 },
      clearance: 8,
      scale: [0.8, 1],
      trunk: 0.4,
    },
  ];
}

function build(winter: boolean): LevelLayout {
  return {
    terrain: 'set-04-boston-m2',
    packs: ['set-04-boston', 'set-05-lexington', 'set-11-props'],
    // Wind off the harbour; the crowd and the fire at the elm are the script's own sounds.
    beds: [{ sound: 'snd-wind-harbour' }],
    relief: 0.1,
    seed: winter ? 'terrain-boston-m2-m7-winter' : 'terrain-boston-m2-m7',
    ...(winter ? { ground: { dormant: 1, snow: 0.7 } } : {}),
    water: { level: 0.5 },
    basins: [SLIP],
    knolls: [
      // Fort Hill, above the south-east shore.
      { x: DISTRIBUTOR_SPOTS.fortHill.x, z: DISTRIBUTOR_SPOTS.fortHill.z, r: 40, height: 12 },
    ],
    landmarks: [...FIXED, ...HOUSES],
    walls: [],
    fences: FENCES,
    trees: trees(winter),
    props: [...houseProps(), ...FURNITURE, ...YARD, ...(winter ? [] : [EFFIGY])],
    pads: [
      // The house and the yard are one level; the elm's corner, the dock and the winter spawn.
      { x: 0, z: -42, r: 19, blend: 10 },
      { x: 0, z: -4, r: 22, blend: 14 },
      { x: DISTRIBUTOR_SPOTS.elm.x, z: DISTRIBUTOR_SPOTS.elm.z, r: 7, blend: 8 },
      { x: DISTRIBUTOR_SPOTS.dock.x, z: 52, r: 12, blend: 10 },
      { x: DISTRIBUTOR_SPOTS.winterSpawn.x, z: DISTRIBUTOR_SPOTS.winterSpawn.z, r: 8, blend: 8 },
    ],
    roads: Object.values(STREETS).map((points) => ({ points, width: 6 })),
    clear: [
      { x: 0, z: -4, r: 28 },
      { x: 0, z: -42, r: 20 },
    ],
    greens: [],
    blocks: houseBlocks(),
  };
}

/** Stage 1: 14 to 17 August 1765, in leaf, the effigy on the elm. */
export const DISTRIBUTOR_SUMMER: LevelLayout = build(false);
/** Stage `st-tree`: 17 December 1765, noon, the bare elm, dead grass and snow on the ground. */
export const DISTRIBUTOR_WINTER: LevelLayout = build(true);
