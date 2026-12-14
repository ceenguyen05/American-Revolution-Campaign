import {
  houseRow,
  keepClearOf,
  type Basin,
  type Circle,
  type LandmarkPlacement,
  type LevelLayout,
  type Point,
  type PropPlacement,
  type SolidBox,
  type TreeScatter,
} from '../layout';

/**
 * M9, A Teapot Tonight (`a3-teapot`), two crops of Boston in the mission's own frames.
 *
 * Stage 1, the letter (April 1773, `set-04-boston-m2`, S6b, 900 x 600 m): a street from the west
 * edge to a representative's door and the printer's shop on it.
 *
 * Stage `st-wharf` (16 December 1773, `set-04-boston-m3`, S6c, 700 x 700 m, 0.49 km2): the street
 * from Old South along z = -40 to the wharf head at (20, 0), the wharf east to (170, 0), and three
 * ships alongside: the Beaver (60, -22), the Dartmouth (140, -22) on the north side and the
 * Eleanor (100, 24) on the south. The harbour is the water east of the shore at x about 26.
 *
 * Every number is a blockout value from docs/missions/m09-a-teapot-tonight.md section 1 (all
 * tagged G there). No ship model exists yet: each ship is a placeholder hull prop (props.ts) with
 * absolute-height collider boxes (layout `boxes`): a walkable deck, a gangway to the quay and
 * invisible rails. The quay, the deck and the gangways stand within a step of each other so the
 * player walks aboard. Replace the hulls with the ship kit when it exists; the colliders and the
 * marker positions stay.
 */
const v = (x: number, z: number): Point => ({ x, z });

export const TEAPOT_ID = 'a3-teapot';
export const TEAPOT_WHARF_TERRAIN = 'set-04-boston-m3';

const TOWN = ['bos_townhouse_brick', 'bos_townhouse_brick_narrow', 'bos_wood_gambrel'] as const;
const BACK = ['bos_wood_gambrel', 'bldg_outbuilding_thatch', 'bos_townhouse_brick_narrow'] as const;

// ---------------------------------------------------------------------------------------------
// Stage 1: the letter
// ---------------------------------------------------------------------------------------------

const LETTER_STREETS: Record<string, readonly Point[]> = {
  // The printer's street, from the west edge, past the spawn, to the representative's door.
  cornhill: [v(-330, 88), v(-220, 88), v(-120, 88), v(-30, 84), v(30, 58), v(62, 10), v(78, -52)],
  back: [v(-330, 20), v(-200, 24), v(-100, 20), v(0, 10)],
  east: [v(30, 58), v(140, 70), v(260, 80)],
  north: [v(62, 10), v(120, -30), v(200, -60)],
};

const LETTER_FIXED: LandmarkPlacement[] = [
  // The printer's shop: front on the street, the marker a step in front of the door.
  { id: 'bos_townhouse_brick_narrow', x: -120, z: 75.6, rotY: 0, lit: true, pad: 7 },
  // The representative's house at the street's end, front south, the door at (80, -60).
  { id: 'bos_townhouse_brick', x: 80, z: -66, rotY: 0, lit: true, pad: 8 },
];

const LETTER_KEEP_OFF: { lines: ReadonlyArray<readonly Point[]>; circles: readonly Circle[] } = {
  lines: Object.values(LETTER_STREETS),
  circles: [
    // The crowd of the street and the two doors.
    { x: -110, z: 70, r: 40 },
    { x: 80, z: -60, r: 6 },
    { x: -150, z: 90, r: 8 },
  ],
};

const letterRows = (): LandmarkPlacement[] => [
  ...houseRow({
    ids: TOWN,
    points: LETTER_STREETS['cornhill']!,
    every: 34,
    offset: 11,
    sides: [1, -1],
    litEvery: 5,
    salt: 'm9-cornhill',
  }),
  ...houseRow({
    ids: BACK,
    points: LETTER_STREETS['back']!,
    every: 42,
    offset: 11,
    sides: [1, -1],
    salt: 'm9-back',
  }),
  ...houseRow({
    ids: TOWN,
    points: LETTER_STREETS['east']!,
    every: 38,
    offset: 11,
    sides: [1, -1],
    salt: 'm9-east',
  }),
  ...houseRow({
    ids: TOWN,
    points: LETTER_STREETS['north']!,
    every: 38,
    offset: 11,
    sides: [1, -1],
    salt: 'm9-north',
  }),
];

const LETTER_HOUSES = keepClearOf(
  letterRows(),
  { ...LETTER_KEEP_OFF, existing: LETTER_FIXED },
  9.5,
  12,
);

const LETTER_PROPS: PropPlacement[] = [
  { kind: 'lantern', x: -2, z: 82 },
  { kind: 'lantern', x: -128, z: 83 },
  { kind: 'lantern', x: 76, z: -56 },
  { kind: 'barrel', x: -114, z: 84 },
  { kind: 'bundle', x: -122, z: 83.4 },
  { kind: 'cart', x: -60, z: 92, rotY: 0.2 },
  { kind: 'spot', x: -120, z: 82, marker: 'm-printer', prompt: 'Leave a copy at the shop' },
  { kind: 'spot', x: 80, z: -60, marker: 'm-rep-door', prompt: 'Knock at the door' },
];

function letterTrees(): TreeScatter[] {
  const lots = ['tree_elm_a', 'tree_elm_b', 'tree_apple_a', 'tree_apple_b', 'tree_oak_a'];
  const lot = (
    seed: string,
    count: number,
    cx: number,
    cz: number,
    rx: number,
    rz: number,
  ): TreeScatter => ({
    seed,
    species: lots,
    count,
    cx,
    cz,
    rx,
    rz,
    clearance: 8,
    scale: [0.85, 1.1],
    trunk: 0.4,
  });
  return [
    lot('letter-north', 22, -120, -110, 220, 70),
    lot('letter-south', 20, 40, 190, 250, 60),
    lot('letter-east', 14, 330, -20, 80, 150),
  ];
}

export const TEAPOT_LETTER: LevelLayout = {
  terrain: 'set-04-boston-m2',
  packs: ['set-04-boston', 'set-05-lexington'],
  relief: 0.1,
  seed: 'terrain-boston-m2-m9',
  landmarks: [...LETTER_FIXED, ...LETTER_HOUSES],
  walls: [],
  fences: [],
  trees: letterTrees(),
  props: LETTER_PROPS,
  pads: [
    { x: 80, z: -56, r: 14, blend: 10 },
    { x: -120, z: 84, r: 12, blend: 10 },
  ],
  roads: Object.values(LETTER_STREETS).map((points) => ({ points, width: 6 })),
  clear: [{ x: -110, z: 70, r: 36 }],
  greens: [],
};

// ---------------------------------------------------------------------------------------------
// Stage st-wharf: Griffin's Wharf at night, in rain
// ---------------------------------------------------------------------------------------------

/** Top of the quay, absolute metres (the water stands at 0.5). */
export const QUAY_TOP = 1.1;
/** Top of the ships' decks: a short step above the quay. */
export const DECK_TOP = 1.35;
/** The quay: x 14 to 178 (the head on the shore), z -15 to 15. */
export const QUAY = { x0: 14, x1: 178, half: 15 } as const;

export interface ShipSpec {
  id: 'beaver' | 'dartmouth' | 'eleanor';
  x: number;
  z: number;
  len: number;
  wid: number;
  /** The wharf side faces +z (north ships) or -z (the south ship, turned half a circle). */
  side: 1 | -1;
  /** World x of the gangway. */
  gangway: number;
}

export const SHIPS: readonly ShipSpec[] = [
  { id: 'beaver', x: 60, z: -22, len: 32, wid: 12, side: 1, gangway: 60 },
  { id: 'dartmouth', x: 140, z: -22, len: 34, wid: 12, side: 1, gangway: 130 },
  { id: 'eleanor', x: 100, z: 24, len: 34, wid: 12, side: -1, gangway: 100 },
];

const RAIL_HALF = 0.25;
const RAIL_TOP = DECK_TOP + 3;

function shipBoxes(s: ShipSpec): SolidBox[] {
  const hl = s.len / 2;
  const hw = s.wid / 2;
  const out: SolidBox[] = [
    // The deck.
    { x: s.x, z: s.z, hx: hl, hz: hw, y0: 0.3, y1: DECK_TOP },
  ];
  const rail = (x0: number, x1: number, z: number): void => {
    if (x1 - x0 > 0.3)
      out.push({
        x: (x0 + x1) / 2,
        z,
        hx: (x1 - x0) / 2,
        hz: RAIL_HALF,
        y0: DECK_TOP,
        y1: RAIL_TOP,
      });
  };
  const farZ = s.z - s.side * (hw - RAIL_HALF);
  const nearZ = s.z + s.side * (hw - RAIL_HALF);
  rail(s.x - hl, s.x + hl, farZ);
  rail(s.x - hl, s.gangway - 1.5, nearZ);
  rail(s.gangway + 1.5, s.x + hl, nearZ);
  for (const x of [s.x - hl + RAIL_HALF, s.x + hl - RAIL_HALF])
    out.push({ x, z: s.z, hx: RAIL_HALF, hz: hw, y0: DECK_TOP, y1: RAIL_TOP });
  // The gangway: from the quay edge to the deck, a little lower than both ends.
  const quayEdge = s.z < 0 ? -QUAY.half : QUAY.half;
  const hullEdge = s.z + s.side * hw;
  const mid = (quayEdge + hullEdge) / 2;
  out.push({
    x: s.gangway,
    z: mid,
    hx: 1.2,
    hz: Math.abs(hullEdge - quayEdge) / 2 + 0.6,
    y0: 0.6,
    y1: 1.25,
  });
  return out;
}

function shipProps(s: ShipSpec): PropPlacement[] {
  const quayEdge = s.z < 0 ? -QUAY.half : QUAY.half;
  const hullEdge = s.z + s.side * (s.wid / 2);
  const gapLocal = s.side === 1 ? s.gangway - s.x : -(s.gangway - s.x);
  return [
    {
      kind: 'hull',
      x: s.x,
      z: s.z,
      y: DECK_TOP,
      abs: true,
      len: s.len,
      wid: s.wid,
      gap: gapLocal,
      rotY: s.side === 1 ? 0 : Math.PI,
    },
    {
      kind: 'plank',
      x: s.gangway,
      z: (quayEdge + hullEdge) / 2,
      y: 1.25,
      abs: true,
      len: 2.4,
      wid: Math.abs(hullEdge - quayEdge) + 1.2,
    },
    { kind: 'lantern', x: s.x - s.len * 0.3, z: s.z, y: DECK_TOP, abs: true },
    { kind: 'lantern', x: s.x + s.len * 0.3, z: s.z, y: DECK_TOP, abs: true },
  ];
}

const WHARF_STREETS: Record<string, readonly Point[]> = {
  // Old South to the wharf head (the script's p-march).
  old: [v(-340, -40), v(-285, -40), v(-160, -40), v(-60, -30), v(0, -8), v(20, 0)],
  // The shore road south from the head, past the customs watcher.
  shore: [v(20, 0), v(16, 40), v(10, 100), v(0, 170), v(-20, 250)],
  // A cross street.
  cross: [v(-120, -200), v(-120, -40), v(-110, 60), v(-60, 130), v(-10, 200)],
  north: [v(-60, -30), v(-40, -90), v(0, -170), v(30, -250)],
};

const WHARF_FIXED: LandmarkPlacement[] = [
  // Old South's meeting house (a spire at the crop's west edge; the Old North church is the
  // stand-in until it has its own model): the front faces the street.
  { id: 'lm_old_north_church', x: -300, z: -80, rotY: 0, pad: 14 },
  // Warehouses on the shore at the head and along the road.
  { id: 'bos_warehouse', x: -8, z: -52, rotY: 0.15, pad: 9 },
  { id: 'bos_warehouse', x: 42, z: -48, rotY: -0.1, pad: 9 },
  { id: 'bos_warehouse', x: -18, z: 112, rotY: Math.PI / 2, pad: 9 },
];

const WHARF_KEEP_OFF: { lines: ReadonlyArray<readonly Point[]>; circles: readonly Circle[] } = {
  lines: Object.values(WHARF_STREETS),
  circles: [
    { x: -285, z: -40, r: 18 },
    { x: 20, z: 0, r: 14 },
    { x: 10, z: 70, r: 22 },
    { x: -20, z: 50, r: 30 },
    { x: -300, z: -80, r: 22 },
  ],
};

const wharfRows = (): LandmarkPlacement[] => [
  ...houseRow({
    ids: TOWN,
    points: WHARF_STREETS['old']!,
    every: 34,
    offset: 11,
    sides: [1, -1],
    litEvery: 4,
    salt: 'm9-old',
  }),
  ...houseRow({
    ids: TOWN,
    points: WHARF_STREETS['cross']!,
    every: 38,
    offset: 11,
    sides: [1, -1],
    litEvery: 5,
    salt: 'm9-cross',
  }),
  ...houseRow({
    ids: BACK,
    points: WHARF_STREETS['shore']!,
    every: 44,
    offset: 12,
    sides: [-1],
    salt: 'm9-shore',
  }),
];

const WHARF_HOUSES = keepClearOf(
  wharfRows(),
  { ...WHARF_KEEP_OFF, existing: WHARF_FIXED },
  9.5,
  12,
);

/** The harbour: everything east of the shore line, the quay and the ships standing in it. */
const HARBOUR: Basin = {
  polygon: [
    v(30, -352),
    v(28, -120),
    v(24, -20),
    v(24, 20),
    v(28, 120),
    v(30, 352),
    v(352, 352),
    v(352, -352),
  ],
  depth: 3.2,
  shelf: 28,
  bank: 20,
};

const QUAY_LEN = QUAY.x1 - QUAY.x0;
const QUAY_CX = (QUAY.x0 + QUAY.x1) / 2;

const CHEST_AT: ReadonlyArray<[string, number, number]> = [
  ['m-chest-1', 132, -22],
  ['m-chest-2', 146, -22],
  ['m-chest-3', 140, -27],
];

const WHARF_PROPS: PropPlacement[] = [
  { kind: 'quay', x: QUAY_CX, z: 0, y: QUAY_TOP, abs: true, len: QUAY_LEN, wid: QUAY.half * 2 },
  ...SHIPS.flatMap(shipProps),
  // The three stacks the player breaks open, on the Dartmouth's deck.
  ...CHEST_AT.map(([marker, x, z]): PropPlacement => ({
    kind: 'chests',
    x,
    z,
    y: DECK_TOP,
    abs: true,
    rotY: x * 0.07,
    marker,
    prompt: 'Break open the chests',
  })),
  // Cargo on the other decks and along the quay.
  { kind: 'chests', x: 54, z: -22, y: DECK_TOP, abs: true, rotY: 0.3 },
  { kind: 'chests', x: 106, z: 23, y: DECK_TOP, abs: true, rotY: 1.1 },
  { kind: 'chests', x: 118, z: -8, y: QUAY_TOP, abs: true, rotY: 0.4 },
  { kind: 'barrel', x: 46, z: 9, y: QUAY_TOP, abs: true },
  { kind: 'barrel', x: 47.2, z: 9.6, y: QUAY_TOP, abs: true },
  { kind: 'barrel', x: 88, z: -11, y: QUAY_TOP, abs: true },
  { kind: 'bundle', x: 74, z: 10, y: QUAY_TOP, abs: true },
  { kind: 'trunk', x: 158, z: 10, y: QUAY_TOP, abs: true, rotY: 0.3 },
  { kind: 'cart', x: 36, z: -8, y: QUAY_TOP, abs: true, rotY: 1.6 },
  // Lanterns on the quay (few: Low preset), the head of the wharf and the shore.
  { kind: 'lantern', x: 24, z: 12, y: QUAY_TOP, abs: true },
  { kind: 'lantern', x: 24, z: -12, y: QUAY_TOP, abs: true },
  { kind: 'lantern', x: 90, z: 13.5, y: QUAY_TOP, abs: true },
  { kind: 'lantern', x: 124, z: -13.5, y: QUAY_TOP, abs: true },
  { kind: 'lantern', x: 172, z: 0, y: QUAY_TOP, abs: true },
  { kind: 'lantern', x: 8, z: 66 },
  { kind: 'lantern', x: -276, z: -44 },
];

function wharfTrees(): TreeScatter[] {
  const lots = ['tree_wi_elm_a', 'tree_wi_oak_a', 'tree_wi_oak_b'];
  const lot = (
    seed: string,
    count: number,
    cx: number,
    cz: number,
    rx: number,
    rz: number,
  ): TreeScatter => ({
    seed,
    species: lots,
    count,
    cx,
    cz,
    rx,
    rz,
    clearance: 8,
    scale: [0.85, 1.1],
    trunk: 0.4,
  });
  return [
    lot('wharf-north', 18, -170, -190, 160, 90),
    lot('wharf-south', 18, -170, 190, 160, 90),
    lot('wharf-west', 10, -300, 60, 40, 120),
  ];
}

export const TEAPOT_WHARF: LevelLayout = {
  terrain: TEAPOT_WHARF_TERRAIN,
  packs: ['set-04-boston', 'set-05-lexington', 'set-11-props'],
  relief: 0.1,
  seed: 'terrain-boston-m3-m9',
  ground: { dormant: 1, snow: 0 },
  water: { level: 0.5 },
  basins: [HARBOUR],
  landmarks: [...WHARF_FIXED, ...WHARF_HOUSES],
  walls: [],
  fences: [],
  trees: wharfTrees(),
  props: WHARF_PROPS,
  pads: [
    { x: 14, z: 0, r: 14, blend: 10 },
    { x: -285, z: -40, r: 16, blend: 10 },
  ],
  roads: Object.values(WHARF_STREETS).map((points) => ({ points, width: 6 })),
  clear: [{ x: 20, z: 0, r: 16 }],
  beds: [
    { sound: 'snd-ship-creak', at: 'm-ship-a' },
    { sound: 'snd-lap-water', at: 'm-wharf-head' },
  ],
  greens: [],
  boxes: [
    // The quay (its surface at QUAY_TOP; the underside below the waterline).
    { x: QUAY_CX, z: 0, hx: QUAY_LEN / 2, hz: QUAY.half, y0: 0.2, y1: QUAY_TOP },
    ...SHIPS.flatMap(shipBoxes),
  ],
};
