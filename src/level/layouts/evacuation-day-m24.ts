import {
  houseRow,
  keepClearOf,
  padsAlong,
  type Circle,
  type Knoll,
  type LandmarkPlacement,
  type LevelLayout,
  type Point,
  type PropPlacement,
  type Run,
} from '../layout';

/**
 * Lower Manhattan in 1783, the New York crop m2 (location set 6), 550 x 1000 m, origin at the crop
 * centre, north up. M24's one map: Cape's Tavern and the Common's edge in the north, Wall Street
 * with the City Hall and the ruined Trinity churchyard, the burned district on the west with the
 * Hudson quay (the Loyalist segment), Bowling Green, Fraunces Tavern at Pearl and Broad, Fort
 * George with its flagstaff and the Battery in the south, the harbour beyond. Every number is a
 * blockout value from the M24 script's map table (section 1.1, all G; Broadway is folded to about
 * 0.6 of its length); the street plan is the script's, not the Ratzer survey. Nothing here claims
 * a surveyed position.
 *
 * Where the script's point and a street would collide the building moved a few metres: the City
 * Hall stands north of Wall Street at (92, -110) where the table has (90, -95), and Fraunces Tavern
 * at (118, 137) beside Broad Street where it has (110, 135).
 *
 * Kit: location set 6 (`ny_*`): row houses, gambrel and gentry houses along the streets that did not
 * burn, the City Hall and Fraunces Tavern, Trinity Church as a burned shell, canvas huts, standing
 * chimneys, burnt foundations and cellar holes in the burned district, the empty plinth and its
 * iron rail on Bowling Green, Fort George's dismantled walls with the dismounted guns under them,
 * and the Hudson quay and wharves. Cape's Tavern is still the Lexington tavern, and the churchyard
 * stones are the Boston headstones. Art needs: a transport ship at the quay (beyond the west edge,
 * with a gangway at (-262, -27)) and a flag.
 *
 * Fronts face +Z (south) at rotY 0. A rotation of r turns the front to (sin r, cos r).
 */
const v = (x: number, z: number): Point => ({ x, z });

/** The march and the lane's centre line (`p-broadway`), and its continuation north to the Common. */
const BROADWAY: readonly Point[] = [
  v(20, -160),
  v(5, -110),
  v(-10, -90),
  v(-10, 0),
  v(-10, 95),
  v(-20, 190),
  v(-20, 210),
];
const BROADWAY_NORTH: readonly Point[] = [v(70, -500), v(48, -330), v(28, -215), v(20, -160)];
/** Washington's and Clinton's ride (`p-procession`). */
const PROCESSION: readonly Point[] = [v(62, 176), v(20, 176), v(-18, 175)];

const WALL_STREET: readonly Point[] = [v(-10, -90), v(60, -90), v(190, -90)];
const BROAD_STREET: readonly Point[] = [v(100, -90), v(100, 20), v(100, 150)];
const PEARL_STREET: readonly Point[] = [v(60, 150), v(150, 150), v(230, 150)];
/** The Bowery and Chatham Street, backdrop, branching north-east off the Common. */
const BOWERY: readonly Point[] = [v(48, -330), v(120, -420), v(190, -500)];

/** Every play zone as a circle (boxes by their circumscribed circle), kept clear of buildings. */
const ZONES: readonly Circle[] = [
  { x: 20, z: -160, r: 22 },
  { x: 50, z: -140, r: 28 },
  { x: 70, z: -150, r: 12 },
  { x: -10, z: -90, r: 28 },
  { x: -10, z: -30, r: 28 },
  { x: -10, z: 95, r: 28 },
  { x: -55, z: 0, r: 32 },
  { x: -90, z: 140, r: 27 },
  { x: -20, z: 210, r: 40 },
  { x: -70, z: 245, r: 12 },
  { x: -15, z: 170, r: 17 },
  { x: -170, z: 20, r: 16 },
  { x: -215, z: 5, r: 22 },
  { x: -195, z: 14, r: 12 },
  { x: -235, z: -25, r: 16 },
  { x: -235, z: 40, r: 14 },
  { x: -165, z: -60, r: 14 },
  { x: -262, z: -27, r: 12 },
  { x: -245, z: 10, r: 46 },
];

const STREET_LINES = [
  BROADWAY,
  BROADWAY_NORTH,
  WALL_STREET,
  BROAD_STREET,
  PEARL_STREET,
  PROCESSION,
];

const FIXED: LandmarkPlacement[] = [
  // Cape's Tavern, Broadway (the column halts opposite and below it), front to the street.
  { id: 'bldg_tavern', x: 35, z: -175, rotY: -Math.PI / 2, pad: 9 },
  // The City Hall on Wall Street, front to the street.
  { id: 'ny_city_hall', x: 92, z: -110, rotY: 0, pad: 10 },
  // Fraunces Tavern, Pearl Street at Broad, front to Pearl.
  { id: 'ny_fraunces_tavern', x: 118, z: 137, rotY: 0, pad: 8 },
  // Trinity Church, the burned shell, its front to Broadway (east); the churchyard stones stand
  // between it and the street.
  { id: 'ny_ruin_trinity', x: -88, z: -72, rotY: Math.PI / 2, pad: 12 },
  { id: 'lm_headstones_copps_a', x: -52, z: -74, rotY: 0.1, pad: 3 },
  { id: 'lm_headstones_copps_b', x: -60, z: -66, rotY: -0.15, pad: 3 },
  { id: 'lm_headstones_copps_a', x: -68, z: -78, rotY: 0.3, pad: 3 },
  // Two wharf warehouses that survived the fires, on the Hudson front, doors to the water.
  { id: 'ny_warehouse_brick', x: -228, z: 112, rotY: -Math.PI / 2, pad: 8 },
  { id: 'ny_warehouse_wood', x: -226, z: 140, rotY: -Math.PI / 2, pad: 8 },
  // Bowling Green: the pedestal stands empty (the statue came down on 9 July 1776), its iron rail
  // round it. East of the march lane, clear of the march and the play circle.
  { id: 'ny_plinth', x: 11, z: 96, rotY: 0, pad: 3 },
  // Fort George's guns, dismounted under the south wall, muzzles to the harbour.
  { id: 'ny_gun_dismounted', x: -46, z: 255, rotY: Math.PI, pad: 2 },
  { id: 'ny_gun_dismounted', x: -28, z: 256, rotY: Math.PI - 0.1, pad: 2 },
  { id: 'ny_gun_dismounted', x: -6, z: 255, rotY: Math.PI + 0.1, pad: 2 },
  // The Hudson quay: the clerk's quay (the gangway zone is at its inland end), a second landing and
  // a long wharf to the south. Decks at the shore height, running west into the water.
  {
    id: 'ny_quay',
    x: -266,
    z: -27,
    rotY: Math.PI,
    y: 1.35,
    collide: false,
    walk: [{ c: [11, -0.1, 0], h: [11, 0.15, 2.7] }],
  },
  {
    id: 'ny_wharf_b',
    x: -266,
    z: 40,
    rotY: Math.PI,
    y: 1.35,
    collide: false,
    walk: [{ c: [4.5, -0.1, 0], h: [4.5, 0.15, 1.3] }],
  },
  {
    id: 'ny_wharf_a',
    x: -266,
    z: 82,
    rotY: Math.PI,
    y: 1.35,
    collide: false,
    walk: [{ c: [8, -0.1, 0], h: [8, 0.15, 1.8] }],
  },
];

// Houses along the streets that were not burned: Broadway's east side from Wall Street to the
// fort, both sides of Wall Street and Broad Street, the north side of Pearl Street, and the
// houses east of the fort that the riders come from behind.
const AVOID = { lines: STREET_LINES, circles: ZONES };
const ROW_IDS = ['ny_row_house_a', 'ny_gambrel_house', 'ny_row_house_b', 'ny_row_house_c'] as const;

const EAST_BROADWAY = keepClearOf(
  houseRow({
    ids: ROW_IDS,
    points: [v(-10, -72), v(-10, 78)],
    every: 19,
    offset: 40,
    sides: [1],
    salt: 'broadway-east',
    litEvery: 0,
  }),
  { ...AVOID, existing: FIXED },
  22,
  14,
);
const WALL_ROWS = keepClearOf(
  houseRow({
    ids: ROW_IDS,
    points: [v(150, -90), v(190, -90)],
    every: 18,
    offset: 16,
    sides: [1, -1],
    salt: 'wall-street',
  }),
  { ...AVOID, existing: [...FIXED, ...EAST_BROADWAY] },
  7,
  12,
);
const BROAD_ROWS = keepClearOf(
  houseRow({
    ids: ROW_IDS,
    points: [v(100, -64), v(100, 118)],
    every: 20,
    offset: 16,
    sides: [1, -1],
    salt: 'broad-street',
  }),
  { ...AVOID, existing: [...FIXED, ...EAST_BROADWAY, ...WALL_ROWS] },
  7,
  12,
);
const PEARL_ROWS = keepClearOf(
  houseRow({
    ids: ROW_IDS,
    points: [v(130, 150), v(230, 150)],
    every: 19,
    offset: 15,
    sides: [-1, 1],
    salt: 'pearl-street',
  }),
  { ...AVOID, existing: [...FIXED, ...EAST_BROADWAY, ...WALL_ROWS, ...BROAD_ROWS] },
  7,
  12,
);
/** Houses on the Broadway's west side north of the burned district and behind the fort. */
const NORTH_ROWS = keepClearOf(
  houseRow({
    ids: ROW_IDS,
    points: [v(28, -215), v(20, -160)],
    every: 20,
    offset: 22,
    sides: [-1],
    salt: 'broadway-north',
  }),
  { ...AVOID, existing: [...FIXED] },
  10,
  12,
);

/** Cellar holes where the houses stood: shallow dips across the burned lots. */
const CELLARS: Knoll[] = [
  [-150, -60],
  [-122, -32],
  [-122, -104],
  [-130, 40],
  [-100, 60],
  [-68, -50],
  [-148, 4],
  [-120, 74],
].map(([x, z]) => ({ x: x!, z: z!, r: 5, height: -0.9 }));

/** What the burned district keeps clear: the streets, the play zones and Trinity's shell. */
const BURNED_AVOID = {
  lines: [...STREET_LINES, WALL_STREET],
  circles: [...ZONES, { x: -86, z: -72, r: 16 }],
};

/** Canvas huts in the burned district: on a loose grid away from the quay and the crowds. */
function burnedHuts(): LandmarkPlacement[] {
  const grid: LandmarkPlacement[] = [];
  let n = 0;
  for (let x = -150; x <= -62; x += 31) {
    for (let z = -98; z <= 84; z += 29) {
      const j = ((x * 7 + z * 13) % 11) / 11;
      grid.push({
        id: n % 2 === 0 ? 'ny_hut_canvas_a' : 'ny_hut_canvas_b',
        x: Math.round(x + j * 6),
        z: Math.round(z - j * 5),
        rotY: Math.round((n % 4) * 0.4 * 100) / 100,
        pad: 4,
      });
      n++;
    }
  }
  const kept = keepClearOf(grid, BURNED_AVOID, 20, 22);
  return kept
    .filter((_, i) => i % 2 === 0)
    .map((h, i) => ({ ...h, id: i % 2 === 0 ? 'ny_hut_canvas_a' : 'ny_hut_canvas_b' }));
}

/** Burnt foundations with a chimney stack standing at one end, and two roofless house shells. */
function burnedLots(huts: readonly LandmarkPlacement[]): LandmarkPlacement[] {
  const lots: LandmarkPlacement[] = [
    [-140, -35],
    [-112, -8],
    [-146, 22],
    [-92, 40],
    [-130, 62],
    [-110, -62],
    [-80, 22],
  ].map(([x, z], i) => ({
    id: i % 2 === 0 ? 'ny_foundation_a' : 'ny_foundation_b',
    x: x!,
    z: z!,
    rotY: i % 3 === 0 ? 0 : Math.PI / 2,
    pad: 3,
    collide: false,
  }));
  const foundations = keepClearOf(lots, { ...BURNED_AVOID, existing: huts }, 16, 14);
  const stacks: LandmarkPlacement[] = foundations.map((f, i) => ({
    id: i % 2 === 0 ? 'ny_chimney_stack_a' : 'ny_chimney_stack_b',
    x: f.x + (f.rotY === 0 ? 3.6 : 0),
    z: f.z + (f.rotY === 0 ? -1 : 3.2),
    rotY: f.rotY === 0 ? Math.PI / 2 : 0,
    pad: 2,
  }));
  const shells = keepClearOf(
    [
      { id: 'ny_ruin_house_a', x: -105, z: 92, rotY: 0.2, pad: 6 },
      { id: 'ny_ruin_house_b', x: -150, z: -88, rotY: -0.3, pad: 6 },
    ],
    { ...BURNED_AVOID, existing: [...huts, ...foundations] },
    14,
    10,
  );
  return [...foundations, ...stacks, ...shells];
}
const BURNED_HUTS = burnedHuts();

/** Fort George's dismantled walls: 80 by 70 m, with a north gate and a west sally gate. */
const FORT_X0 = -65;
const FORT_X1 = 15;
const FORT_Z0 = 195;
const FORT_Z1 = 265;
const WALL_A = ['ny_fort_wall', 'ny_fort_wall', 'ny_fort_wall_breach'] as const;
const WALL_B = ['ny_fort_wall', 'ny_fort_wall_breach', 'ny_fort_wall'] as const;
const FORT_WALLS: Run[] = [
  // North wall, open between x -34 and -6 for the lane to the staff.
  { ids: WALL_A, points: [v(FORT_X0, FORT_Z0), v(-34, FORT_Z0)] },
  { ids: WALL_B, points: [v(-6, FORT_Z0), v(FORT_X1, FORT_Z0)] },
  // East and south walls.
  { ids: WALL_A, points: [v(FORT_X1, FORT_Z0), v(FORT_X1, FORT_Z1)] },
  { ids: WALL_B, points: [v(FORT_X1, FORT_Z1), v(FORT_X0, FORT_Z1)] },
  // West wall, open between z 236 and 250 toward the water stairs.
  { ids: WALL_A, points: [v(FORT_X0, FORT_Z1), v(FORT_X0, 250)] },
  { ids: WALL_B, points: [v(FORT_X0, 236), v(FORT_X0, FORT_Z0)] },
];

/** The iron rail round the empty plinth, walked counter-clockwise so its front is outside. */
const PLINTH_RAIL: Run = {
  ids: ['ny_iron_rail'],
  points: [v(15, 92), v(7, 92), v(7, 100), v(15, 100), v(15, 92)],
};

const PROPS: readonly PropPlacement[] = [
  // The staff stands bare in the fort and a ladder leans against it (the script's `m-ladder`).
  { kind: 'flagstaff', x: -20, z: 210 },
  { kind: 'ladder', x: -17, z: 207.5, rotY: Math.PI },
  // The Loyalist family's goods at `m-trunk`: a cart, trunks and bundles.
  { kind: 'cart', x: -56, z: 228, rotY: 0.3 },
  { kind: 'trunk', x: -53, z: 222, rotY: 0.4 },
  { kind: 'trunk', x: -58, z: 223, rotY: 1.2 },
  { kind: 'bundle', x: -51, z: 226, rotY: 0.2 },
  { kind: 'bundle', x: -60, z: 231, rotY: 1.9 },
  // The Battery's barrels and the stairs.
  { kind: 'barrel', x: -76, z: 252 },
  { kind: 'barrel', x: -79, z: 255 },
  // The register at the quay: tables and goods (the segment, a different day).
  { kind: 'bench', x: -235, z: -22, rotY: Math.PI / 2 },
  { kind: 'bench', x: -235, z: 43, rotY: Math.PI / 2 },
  { kind: 'trunk', x: -223, z: -12, rotY: 0.3 },
  { kind: 'trunk', x: -221, z: 12, rotY: -0.5 },
  { kind: 'bundle', x: -218, z: 4, rotY: 1.3 },
  { kind: 'bundle', x: -226, z: 22, rotY: 0.7 },
  { kind: 'barrel', x: -250, z: -2 },
  { kind: 'barrel', x: -250, z: 6 },
];

/** The North River and the harbour: the west strip beyond the quay and everything south of the Battery. */
const HARBOUR: readonly Point[] = [
  v(-340, -520),
  v(-272, -520),
  v(-272, -100),
  v(-272, 60),
  v(-266, 200),
  v(-238, 254),
  v(-170, 270),
  v(-90, 278),
  v(-20, 285),
  v(60, 262),
  v(140, 228),
  v(215, 190),
  v(268, 142),
  v(340, 110),
  v(340, 560),
  v(-340, 560),
];

export const EVACUATION_DAY_M24: LevelLayout = {
  beds: [{ sound: 'snd-wind-harbour' }, { sound: 'snd-crowd-murmur' }],
  terrain: 'set-06-new-york-m2',
  packs: ['set-06-new-york', 'set-04-boston', 'set-05-lexington'],
  relief: 0.08,
  seed: 'terrain-new-york-m2',
  water: { level: 0.5 },
  // The merchant transport (`ship_merchant_transport`, about 34 m, bow +X at rotY 0): moored off the
  // south side of the Hudson quay, bow out to sea (rotY pi), her starboard side 1.5 m from the quay
  // edge. A backdrop: the quay's deck is the way aboard in the script, the gangway zone stays inland.
  ships: [{ id: 'ship_merchant_transport', x: -296, z: -18, rotY: Math.PI, y: 0.5 }],

  basins: [{ polygon: HARBOUR, depth: 3, shelf: 14, bank: 10 }],
  knolls: [...CELLARS],

  landmarks: [
    ...FIXED,
    ...EAST_BROADWAY,
    ...WALL_ROWS,
    ...BROAD_ROWS,
    ...PEARL_ROWS,
    ...NORTH_ROWS,
    ...BURNED_HUTS,
    ...burnedLots(BURNED_HUTS),
  ],

  walls: [],
  fences: [...FORT_WALLS, PLINTH_RAIL],

  trees: [
    // The Common's edge in the north: elms and oaks, open in the middle.
    {
      seed: 'common-trees',
      species: ['tree_elm_a', 'tree_elm_b', 'tree_oak_a'],
      count: 34,
      cx: 40,
      cz: -400,
      rx: 220,
      rz: 100,
      hole: { rx: 70, rz: 60 },
      clearance: 10,
      trunk: 0.45,
    },
    // A few elms along the streets and on the Battery's walk.
    {
      seed: 'street-elms',
      species: ['tree_elm_a', 'tree_elm_b'],
      count: 14,
      cx: 60,
      cz: -20,
      rx: 190,
      rz: 230,
      clearance: 14,
      trunk: 0.4,
    },
    {
      seed: 'battery-elms',
      species: ['tree_elm_b', 'tree_elm_a', 'tree_oak_b'],
      count: 8,
      cx: -100,
      cz: 255,
      rx: 80,
      rz: 14,
      clearance: 12,
      trunk: 0.4,
    },
  ],

  props: [...PROPS],

  pads: [
    // Broadway is level with its own ground link by link, as are the fort and the quay.
    ...padsAlong(BROADWAY, 7, 9, 9),
    ...padsAlong(BROADWAY_NORTH, 7, 9, 12),
    { x: -25, z: 230, r: 34, blend: 14 },
    { x: -235, z: 5, r: 36, blend: 18 },
    { x: -10, z: 95, r: 22, blend: 10 },
  ],

  roads: [
    { points: BROADWAY, width: 13 },
    { points: BROADWAY_NORTH, width: 12 },
    { points: WALL_STREET, width: 9 },
    { points: BROAD_STREET, width: 8 },
    { points: PEARL_STREET, width: 9 },
    { points: BOWERY, width: 7 },
  ],

  // Bowling Green and the Common are open ground.
  clear: [
    { x: -10, z: 95, r: 30 },
    { x: 40, z: -420, r: 60 },
  ],
  greens: [[v(-34, 95), v(-22, 77), v(2, 77), v(14, 95), v(2, 113), v(-22, 113)]],
};
