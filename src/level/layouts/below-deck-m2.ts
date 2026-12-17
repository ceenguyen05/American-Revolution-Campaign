import type {
  Basin,
  LandmarkPlacement,
  LevelLayout,
  Point,
  PropPlacement,
  SolidBox,
  TreeScatter,
} from '../layout';

/**
 * M2, Eight Weeks Below Deck (`a1-below-deck`): two small set pieces.
 *
 * Map 1 (`set-01-atlantic-m1`, 60 x 24 m, bounded): the merchant ship's between-decks and weather
 * deck, with the sea round her. The ground is flat at `SHIP_FLOOR` (the water level plus the land
 * margin) and is the hold's floor. The hold is the west half (x -26 to 3, 2.3 m between the floor
 * and the deck above), the hatch and a stair at x 3 to 7, the weather deck over the whole ship, and
 * the pump at (23, -4). Hull sides, deck, stair, rails and mast are placeholder pieces (props.ts)
 * with absolute-height colliders (layout `boxes`). The stair is eight 0.3 m steps; the deck, the
 * hold and the stair meet within a step of each other, so the player walks from hold to deck.
 *
 * Map 2 (stage `st-anchor`, `set-02-philadelphia-m1`, 700 x 1000 m): the Delaware at Philadelphia
 * in the early morning. The player's ship lies at (150, 0) with a walkable deck and rails (10 m abeam; everything on deck stands within 4 m of her centreline); the
 * German ship (150, -42), the convict ship (150, 46) and a small West Indian vessel (150, 112) lie
 * round her as hulls only, never walkable. The Market Street wharf is a distant backdrop at the
 * west edge, built from the Boston kit as a stand-in (no Philadelphia kit exists yet).
 *
 * Every number is a blockout value from docs/missions/m02-below-deck.md section 1 (all tagged G).
 * Nobody is armed. No guard or person is staged on the convict ship, which is a hull and nothing
 * else (script change 9).
 */
const v = (x: number, z: number): Point => ({ x, z });

export const BELOW_DECK_ID = 'a1-below-deck';
export const SHIP_TERRAIN = 'set-01-atlantic-m1';
export const ANCHORAGE_TERRAIN = 'set-02-philadelphia-m1';

/** The sea's surface and the flat ground inside the ship (the hold floor), metres. */
export const SEA_LEVEL = 0.5;
export const SHIP_FLOOR = 1.4;
/** Headroom in the hold and the deck above it. */
export const HOLD_HEIGHT = 2.3;
export const DECK_THICK = 0.2;
export const SHIP_DECK = SHIP_FLOOR + HOLD_HEIGHT + DECK_THICK;

/** The ship on map 1: x -26 to 29, half a beam of 6.5 m; the hatch and the stair x 3 to 7. */
export const SHIP = { x0: -26, x1: 29, half: 6.5, hatch0: 3, hatch1: 7, hatchHalf: 1.5 } as const;
const STEPS = 8;

const RAIL_HALF = 0.25;

/** A box on map 1 from the hold floor to a height. */
const column = (
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  y0: number,
  y1: number,
): SolidBox => ({
  x: (x0 + x1) / 2,
  z: (z0 + z1) / 2,
  hx: (x1 - x0) / 2,
  hz: (z1 - z0) / 2,
  y0,
  y1,
});

/**
 * A box nobody is put on top of: physics still holds it, but the men's floor (walk surfaces)
 * ignores it. Without this the deck over the hold, being the highest top there, lifted the
 * whole cast out of the hold and onto the weather deck above the player.
 */
const solid = (b: SolidBox): SolidBox => ({ ...b, walk: false });

function shipBoxes(): SolidBox[] {
  const { x0, x1, half, hatch0, hatch1, hatchHalf } = SHIP;
  const out: SolidBox[] = [
    // Sides and ends, from under the waterline to above the rail.
    solid(column(x0, x1, -half - 0.5, -half, 0.3, SHIP_DECK + 3)),
    solid(column(x0, x1, half, half + 0.5, 0.3, SHIP_DECK + 3)),
    solid(column(x0 - 0.5, x0, -half, half, 0.3, SHIP_DECK + 3)),
    solid(column(x1, x1 + 0.5, -half, half, 0.3, SHIP_DECK + 3)),
    // The deck over the hold: the player can stand on it, and it is the hold's ceiling.
    solid(column(x0, hatch0, -half, half, SHIP_DECK - DECK_THICK, SHIP_DECK)),
    // Aft of the hatch the deck is solid down to the keel: the hold ends at the stair.
    column(hatch1, x1, -half, half, 0.3, SHIP_DECK),
    // Either side of the hatch.
    column(hatch0, hatch1, hatchHalf, half, 0.3, SHIP_DECK),
    column(hatch0, hatch1, -half, -hatchHalf, 0.3, SHIP_DECK),
    // The hatch coamings.
    column(hatch0, hatch1, hatchHalf - 0.1, hatchHalf, SHIP_DECK, SHIP_DECK + 0.6),
    column(hatch0, hatch1, -hatchHalf, -hatchHalf + 0.1, SHIP_DECK, SHIP_DECK + 0.6),
    // The mainmast, standing on the deck, and the mast in the hold.
    column(13.6, 14.4, -0.4, 0.4, SHIP_DECK, SHIP_DECK + 4),
    column(-3.4, -2.6, -0.4, 0.4, SHIP_FLOOR - 0.3, SHIP_DECK - DECK_THICK),
  ];
  // The stair: eight steps of 0.3125 m rising east from the hold floor to the deck.
  const run = (hatch1 - hatch0) / STEPS;
  const rise = (SHIP_DECK - SHIP_FLOOR) / STEPS;
  for (let i = 0; i < STEPS; i++) {
    const a = hatch0 + i * run;
    out.push(column(a, a + run, -hatchHalf, hatchHalf, 0.3, SHIP_FLOOR + rise * (i + 1)));
  }
  return out;
}

function shipProps(): PropPlacement[] {
  const { x0, x1, half, hatch0, hatch1 } = SHIP;
  const cx = (x0 + x1) / 2;
  const len = x1 - x0;
  const low = -1;
  const sideH = SHIP_DECK - low;
  const props: PropPlacement[] = [
    // Hull sides and ends from below the waterline to the deck, with the bulwark above.
    ...[-half, half].flatMap((z): PropPlacement[] => [
      { kind: 'timber', x: cx, z, y: low, abs: true, len, wid: sideH },
      { kind: 'timber', x: cx, z, y: SHIP_DECK, abs: true, len, wid: 1.1 },
    ]),
    ...[x0, x1].flatMap((x): PropPlacement[] => [
      { kind: 'timber', x, z: 0, y: low, abs: true, len: half * 2, wid: sideH, rotY: Math.PI / 2 },
      {
        kind: 'timber',
        x,
        z: 0,
        y: SHIP_DECK,
        abs: true,
        len: half * 2,
        wid: 1.1,
        rotY: Math.PI / 2,
      },
    ]),
    // The hold's floor and the weather deck (boards), the hatch left open.
    {
      kind: 'slab',
      x: (x0 + hatch0) / 2,
      z: 0,
      y: SHIP_FLOOR - 0.1,
      abs: true,
      len: hatch0 - x0,
      wid: half * 2,
    },
    {
      kind: 'slab',
      x: (x0 + hatch0) / 2,
      z: 0,
      y: SHIP_DECK - 0.12,
      abs: true,
      len: hatch0 - x0,
      wid: half * 2,
    },
    {
      kind: 'slab',
      x: (hatch1 + x1) / 2,
      z: 0,
      y: SHIP_DECK - 0.12,
      abs: true,
      len: x1 - hatch1,
      wid: half * 2,
    },
    ...[1, -1].map((s): PropPlacement => ({
      kind: 'slab',
      x: (hatch0 + hatch1) / 2,
      z: (s * (SHIP.hatchHalf + half)) / 2,
      y: SHIP_DECK - 0.12,
      abs: true,
      len: hatch1 - hatch0,
      wid: half - SHIP.hatchHalf,
    })),
    // The hatch coamings.
    ...[1, -1].map((s): PropPlacement => ({
      kind: 'timber',
      x: (hatch0 + hatch1) / 2,
      z: s * SHIP.hatchHalf,
      y: SHIP_DECK,
      abs: true,
      len: hatch1 - hatch0,
      wid: 0.5,
    })),
    // Masts: one in the hold coming up through the deck, one on the weather deck.
    { kind: 'mast', x: -3, z: 0, y: SHIP_FLOOR, abs: true, len: 26 },
    { kind: 'mast', x: 14, z: 0, y: SHIP_DECK, abs: true, len: 22 },
    { kind: 'pump', x: 23, z: -4.5, y: SHIP_DECK, abs: true },
    { kind: 'spot', x: 23, z: -4, marker: 'm-pump', prompt: 'Work the pump' },
  ];
  // The steps (the treads only).
  const run = (hatch1 - hatch0) / STEPS;
  const rise = (SHIP_DECK - SHIP_FLOOR) / STEPS;
  for (let i = 0; i < STEPS; i++) {
    props.push({
      kind: 'slab',
      x: hatch0 + (i + 0.5) * run,
      z: 0,
      y: SHIP_FLOOR + rise * (i + 1) - 0.12,
      abs: true,
      len: run,
      wid: SHIP.hatchHalf * 2,
    });
  }
  // Berths down both sides of the hold, the family's table, the water cask, the cook area.
  for (const s of [1, -1])
    for (let x = -23.5; x < -5; x += 3.4)
      props.push({ kind: 'bunk', x, z: s * 5.95, y: SHIP_FLOOR, abs: true, len: 2.4, wid: 0.9 });
  props.push(
    { kind: 'table', x: -14, z: -0.5, y: SHIP_FLOOR, abs: true, rotY: Math.PI / 2 },
    {
      kind: 'barrel',
      x: -19,
      z: -5.9,
      y: SHIP_FLOOR,
      abs: true,
      marker: 'm-cask',
      prompt: 'Take water',
    },
    { kind: 'barrel', x: -21, z: -5.7, y: SHIP_FLOOR, abs: true },
    { kind: 'barrel', x: -22.6, z: -5.1, y: SHIP_FLOOR, abs: true },
    { kind: 'bundle', x: -24.5, z: 1.4, y: SHIP_FLOOR, abs: true },
    { kind: 'bundle', x: -24.2, z: -2.2, y: SHIP_FLOOR, abs: true },
    { kind: 'trunk', x: -23.8, z: 3.6, y: SHIP_FLOOR, abs: true, rotY: 0.2 },
    // The cook area at the foot of the stair: a fire box and kettle, a few barrels.
    { kind: 'brazier', x: 0.6, z: -4.3, y: SHIP_FLOOR, abs: true },
    { kind: 'barrel', x: 1.6, z: -5.3, y: SHIP_FLOOR, abs: true },
    { kind: 'barrel', x: 0.2, z: 5.2, y: SHIP_FLOOR, abs: true },
    { kind: 'lantern', x: -14, z: 3.2, y: SHIP_FLOOR, abs: true },
    { kind: 'lantern', x: -6, z: -3, y: SHIP_FLOOR, abs: true },
    // The weather deck: casks, a coil of line, a lantern at the stern.
    { kind: 'barrel', x: 19, z: 4.6, y: SHIP_DECK, abs: true },
    { kind: 'barrel', x: 20.2, z: 5.1, y: SHIP_DECK, abs: true },
    { kind: 'roll', x: 25.5, z: 3.5, y: SHIP_DECK, abs: true },
    { kind: 'lantern', x: 27, z: 0, y: SHIP_DECK, abs: true },
    { kind: 'spot', x: -12, z: -5, marker: 'm-child', prompt: "Look after the neighbour's child" },
  );
  return props;
}

/** The sea round the ship on map 1: strips outside her sides and ends. */
const SEA: Basin[] = [
  { polygon: [v(-32, -13), v(32, -13), v(32, -7.1), v(-32, -7.1)], depth: 3, shelf: 1.5, bank: 1 },
  { polygon: [v(-32, 7.1), v(32, 7.1), v(32, 13), v(-32, 13)], depth: 3, shelf: 1.5, bank: 1 },
  {
    polygon: [v(-32, -7.1), v(-26.6, -7.1), v(-26.6, 7.1), v(-32, 7.1)],
    depth: 3,
    shelf: 1.5,
    bank: 1,
  },
  {
    polygon: [v(29.6, -7.1), v(32, -7.1), v(32, 7.1), v(29.6, 7.1)],
    depth: 3,
    shelf: 1.5,
    bank: 1,
  },
];

export const BELOW_DECK_SHIP: LevelLayout = {
  terrain: SHIP_TERRAIN,
  packs: ['set-01-atlantic'],
  relief: 0,
  seed: 'terrain-atlantic-m1',
  water: { level: SEA_LEVEL },
  basins: SEA,
  landmarks: [],
  walls: [],
  fences: [],
  trees: [],
  props: shipProps(),
  pads: [],
  roads: [],
  clear: [],
  beds: [{ sound: 'snd-ship-timbers' }],
  greens: [],
  boxes: shipBoxes(),
};

// ---------------------------------------------------------------------------------------------
// Map 2: the anchorage
// ---------------------------------------------------------------------------------------------

export const ANCHOR_DECK = 1.9;

export interface Vessel {
  id: 'ulster' | 'german' | 'convict' | 'west-indian';
  x: number;
  z: number;
  len: number;
  wid: number;
}

export const VESSELS: readonly Vessel[] = [
  { id: 'ulster', x: 150, z: 0, len: 40, wid: 10 },
  { id: 'german', x: 150, z: -42, len: 40, wid: 12 },
  { id: 'convict', x: 150, z: 46, len: 36, wid: 11 },
  { id: 'west-indian', x: 150, z: 112, len: 22, wid: 7 },
];

/** The player's ship: a deck, rails round it and a hatch's worth of cargo. */
function ulsterBoxes(): SolidBox[] {
  const s = VESSELS[0]!;
  const hl = s.len / 2;
  const hw = s.wid / 2;
  const top = ANCHOR_DECK + 3;
  return [
    { x: s.x, z: s.z, hx: hl, hz: hw, y0: 0.3, y1: ANCHOR_DECK },
    { x: s.x, z: s.z - hw + RAIL_HALF, hx: hl, hz: RAIL_HALF, y0: ANCHOR_DECK, y1: top },
    { x: s.x, z: s.z + hw - RAIL_HALF, hx: hl, hz: RAIL_HALF, y0: ANCHOR_DECK, y1: top },
    { x: s.x - hl + RAIL_HALF, z: s.z, hx: RAIL_HALF, hz: hw, y0: ANCHOR_DECK, y1: top },
    { x: s.x + hl - RAIL_HALF, z: s.z, hx: RAIL_HALF, hz: hw, y0: ANCHOR_DECK, y1: top },
  ];
}

const ANCHORAGE_PROPS: PropPlacement[] = [
  ...VESSELS.map((s): PropPlacement => ({
    kind: 'hull',
    x: s.x,
    z: s.z,
    y: ANCHOR_DECK,
    abs: true,
    len: s.len,
    wid: s.wid,
    rotY: s.id === 'german' ? Math.PI : 0,
  })),
  // The buyers' table on the player's deck, the master's chair side and the buyers' side.
  { kind: 'table', x: 146, z: 2, y: ANCHOR_DECK, abs: true, rotY: Math.PI / 2 },
  { kind: 'spot', x: 146, z: 2, marker: 'm-table', prompt: "Go to the buyers' table" },
  { kind: 'barrel', x: 138, z: -4, y: ANCHOR_DECK, abs: true },
  { kind: 'barrel', x: 139.2, z: -4.2, y: ANCHOR_DECK, abs: true },
  { kind: 'trunk', x: 160, z: 3, y: ANCHOR_DECK, abs: true, rotY: 0.4 },
  { kind: 'bundle', x: 141, z: 4.2, y: ANCHOR_DECK, abs: true },
  { kind: 'bundle', x: 142.2, z: 4.4, y: ANCHOR_DECK, abs: true },
  // Cargo on the German ship's deck, a lantern at each bow.
  { kind: 'chests', x: 146, z: -42, y: ANCHOR_DECK, abs: true, rotY: 0.3 },
  { kind: 'barrel', x: 154, z: -43, y: ANCHOR_DECK, abs: true },
  // The Market Street wharf, far off at the west edge.
  { kind: 'barrel', x: -296, z: -6 },
  { kind: 'barrel', x: -297.3, z: -5.4 },
  { kind: 'cart', x: -303, z: 14, rotY: 1.6 },
  { kind: 'bundle', x: -294, z: 8 },
  // L-38: the quay's cargo: casks and bales in stacks at each pier head, a cart and chests, timber and
  // planks stacked at the warehouses. Merged props, a draw or two each.
  { kind: 'barrel', x: -299, z: -49 },
  { kind: 'barrel', x: -297.8, z: -49.5 },
  { kind: 'barrel', x: -299.2, z: -47.6 },
  { kind: 'chests', x: -296, z: -46, rotY: 0.3 },
  { kind: 'cart', x: -306, z: -38, rotY: 1.4 },
  { kind: 'bundle', x: -298, z: 19 },
  { kind: 'bundle', x: -297, z: 20.2 },
  { kind: 'trunk', x: -300, z: 25, rotY: 0.2 },
  { kind: 'barrel', x: -296, z: 64 },
  { kind: 'barrel', x: -297.4, z: 64.8 },
  { kind: 'chests', x: -299, z: 68, rotY: -0.4 },
  { kind: 'cart', x: -306, z: 60, rotY: 1.7 },
  { kind: 'timber', x: -306, z: -26, rotY: Math.PI / 2 },
  { kind: 'timber', x: -306, z: 42, rotY: Math.PI / 2 },
  { kind: 'plank', x: -304, z: 90, rotY: 0.2 },
  { kind: 'barrel', x: -298, z: 108 },
  { kind: 'barrel', x: -296.6, z: 109.2 },
  { kind: 'bundle', x: -300, z: 112 },
  { kind: 'log', x: -308, z: 120, rotY: 0.3 },
  { kind: 'brazier', x: -303, z: 2 },
];

/**
 * Merchant ships riding at anchor beyond the berths, bows to the tide (the river runs north to
 * south), hulls only and never walkable. The kit's ship is about 34 m on the gundeck, so these read as
 * the other transports of the fleet; the four near vessels stay the placeholder hulls the script's
 * people stand on.
 */
const ANCHORED = [
  { id: 'ship_merchant_transport', x: 238, z: -150, rotY: Math.PI / 2 },
  { id: 'ship_merchant_transport', x: 268, z: -20, rotY: Math.PI / 2 + 0.06 },
  { id: 'ship_merchant_transport', x: 252, z: 150, rotY: -Math.PI / 2 },
  { id: 'ship_merchant_transport', x: 300, z: 290, rotY: Math.PI / 2 - 0.08 },
  { id: 'ship_merchant_transport', x: 230, z: -330, rotY: -Math.PI / 2 + 0.05 },
].map((p) => ({ ...p, y: SEA_LEVEL }));

const WHARF_FIXED: LandmarkPlacement[] = [
  // The wharf itself, running out over the water from the quay at (-300, 0).
  { id: 'lm_wharf_pier_a', x: -292, z: 0, rotY: 0, y: 1.05, collide: false },
  { id: 'lm_wharf_pier_b', x: -292, z: 22, rotY: 0, y: 1.05, collide: false },
  { id: 'lm_wharf_pier_a', x: -292, z: -48, rotY: 0, y: 1.05, collide: false },
  { id: 'lm_wharf_pier_b', x: -292, z: 66, rotY: 0, y: 1.05, collide: false },
  { id: 'lm_wharf_pier_a', x: -292, z: 110, rotY: 0, y: 1.05, collide: false },
  // Brick fronts along the quay street and two warehouses at the water.
  ...[-110, -80, -50, 50, 80, 110].map((z): LandmarkPlacement => ({
    id: z % 3 === 0 ? 'bos_townhouse_brick' : 'bos_townhouse_brick_narrow',
    x: -326,
    z,
    rotY: Math.PI / 2,
    lit: false,
    pad: 7,
  })),
  { id: 'bos_warehouse', x: -318, z: -32, rotY: Math.PI / 2, pad: 9 },
  { id: 'bos_warehouse', x: -318, z: 34, rotY: Math.PI / 2, pad: 9 },
  { id: 'bos_warehouse', x: -318, z: -150, rotY: Math.PI / 2, pad: 9 },
  { id: 'bos_warehouse', x: -318, z: 150, rotY: Math.PI / 2, pad: 9 },
  ...[-210, -180, 180, 210].map((z): LandmarkPlacement => ({
    id: z % 60 === 0 ? 'bos_townhouse_brick' : 'bos_townhouse_brick_narrow',
    x: -326,
    z,
    rotY: Math.PI / 2,
    lit: false,
    pad: 7,
  })),
];

/** The Delaware: all the water east of the quay line. */
const RIVER: Basin = {
  polygon: [v(-286, -504), v(354, -504), v(354, 504), v(-286, 504)],
  depth: 4,
  shelf: 24,
  bank: 20,
};

const ANCHORAGE_TREES: TreeScatter[] = [
  {
    seed: 'quay-back',
    species: ['tree_elm_a', 'tree_elm_b', 'tree_oak_a'],
    count: 12,
    cx: -338,
    cz: -150,
    rx: 10,
    rz: 330,
    clearance: 12,
    scale: [0.85, 1.1],
    trunk: 0.4,
  },
];

export const BELOW_DECK_ANCHORAGE: LevelLayout = {
  terrain: ANCHORAGE_TERRAIN,
  // The Philadelphia kit does not exist yet: the Boston brick houses and piers stand in, and the
  // New York merchant transport (set 6) is the ships riding at anchor farther out.
  packs: ['set-04-boston', 'set-05-lexington', 'set-06-new-york'],
  relief: 0.08,
  seed: 'terrain-philadelphia-m1',
  water: { level: SEA_LEVEL },
  ships: ANCHORED,
  basins: [RIVER],
  landmarks: WHARF_FIXED,
  walls: [],
  fences: [],
  trees: ANCHORAGE_TREES,
  props: ANCHORAGE_PROPS,
  pads: [{ x: -318, z: 0, r: 30, blend: 16 }],
  roads: [{ points: [v(-340, -140), v(-336, 0), v(-340, 140)], width: 6 }],
  clear: [{ x: -318, z: 0, r: 30 }],
  beds: [{ sound: 'snd-gulls-river' }, { sound: 'snd-lap-water', at: 'z-anchor-deck' }],
  greens: [],
  boxes: ulsterBoxes(),
};
