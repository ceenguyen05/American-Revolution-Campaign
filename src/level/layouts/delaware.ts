import type { NpcBoatDef } from '../../gameplay/boat/npc-boats';
import {
  distanceToPolyline,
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
 * The Delaware crops of location set 7, both M15 (L-07). Origin at the crop centre, +x east,
 * -z north. Every number is a blockout value from the M15 script's map tables (section 1.1, all G).
 *
 * Stage 1, `set-07-delaware-m2` (700 x 500 m): the ferry. The river runs north to south, 290 m
 * from the Pennsylvania bank (x = -143, west) to the New Jersey bank (x = 147, east); the boat
 * route `p-cross` starts 3 m off the west bank and ends 7 m off the east one. No docks: sloping
 * roads go down to the water (TR). A small cove west of the river carries the flat ferry boat at
 * the ramp, (-150, 100).
 *
 * Stage 2, `set-07-delaware-m1` (700 x 1000 m): Trenton. King Street (x = -40) and Queen Street
 * (x = 40) run south from the high ground at the head of the town to the Assunpink Creek (z = 330);
 * Second Street (z = -40) crosses them; the Pennington Road comes in from the north-north-west.
 *
 * Buildings, fences, the Assunpink bridge, floes and drifts are the set-07 kit (`de_*`); the church
 * stands in for St. Michael's and the bridge is the timber kit (the real one is described as stone).
 * Winter trees are the set-11 bare oaks and elm, with the leaf-on pines.
 *
 * Fronts face +Z (south) at rotY 0. A rotation of r turns the front to (sin r, cos r).
 */
const v = (x: number, z: number): Point => ({ x, z });

// ---------------------------------------------------------------------------
// Stage 1: the ferry
// ---------------------------------------------------------------------------

const PA_ROAD: readonly Point[] = [v(-345, 62), v(-300, 45), v(-250, 30), v(-190, 4), v(-146, -20)];
const NJ_ROAD: readonly Point[] = [v(147, 30), v(200, 28), v(260, 20), v(345, 2)];

const FERRY_FIXED: LandmarkPlacement[] = [
  // Farmsteads set back from the river on both banks (extras, G): the bank dressing is not claimed
  // by the script, so these only give the crop its settled look.
  { id: 'de_frame_house_b', x: -318, z: -120, rotY: 0.3, pad: 10 },
  { id: 'de_outbuilding', x: -296, z: -96, rotY: -0.2, pad: 7 },
  { id: 'de_stone_house_b', x: -312, z: 168, rotY: Math.PI, pad: 9 },
  { id: 'de_frame_house_a', x: 292, z: -150, rotY: -0.4, pad: 10 },
  { id: 'de_stable', x: 318, z: -128, rotY: 0.5, pad: 7 },
  { id: 'de_cape_house', x: 300, z: 150, rotY: Math.PI, pad: 9 },
  // The ferry house on the Pennsylvania bank above the ramp, front to the river.
  { id: 'de_ferry_inn', x: -208, z: 132, rotY: Math.PI / 2, pad: 11 },
];

// Floes, drifts and the shore boats are decoration: no collider and no footprint (an empty `walk`
// with an absolute `y` is the layout's way to stand a thing on the water), so the boat and the
// player pass through them.
const WATER_Y = 0.5;
const P_CROSS: readonly Point[] = [v(-140, -20), v(-70, -12), v(0, 2), v(70, 16), v(140, 30)];

/** Small deterministic generator (mulberry32) so the ice and drifts never move between loads. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Ice plates scattered on the river: a loose field everywhere, thick in the crossing's ice zones. */
function riverIce(): LandmarkPlacement[] {
  const next = seeded(0xd31a);
  const out: LandmarkPlacement[] = [];
  const ids = ['de_floe_a', 'de_floe_b', 'de_floe_c', 'de_floe_a', 'de_floe_b'] as const;
  const patches: ReadonlyArray<{ x0: number; x1: number; z0: number; z1: number; n: number }> = [
    { x0: -122, x1: 132, z0: -240, z1: 240, n: 20 },
    { x0: -128, x1: -80, z0: -45, z1: 15, n: 5 },
    { x0: -60, x1: 0, z0: -60, z1: 70, n: 8 },
    { x0: 80, x1: 130, z0: 0, z1: 45, n: 5 },
  ];
  for (const p of patches) {
    for (let i = 0; i < p.n; i++) {
      const x = p.x0 + next() * (p.x1 - p.x0);
      const z = p.z0 + next() * (p.z1 - p.z0);
      const id = ids[Math.floor(next() * ids.length)]!;
      const rotY = Math.round(next() * 628) / 100;
      // The boat's route stays open water, with a few plates a stroke or two off its line.
      if (distanceToPolyline({ x, z }, P_CROSS) < (id === 'de_floe_c' ? 9 : 5)) continue;
      out.push({
        id,
        x: Math.round(x * 10) / 10,
        z: Math.round(z * 10) / 10,
        rotY,
        y: WATER_Y,
        collide: false,
        walk: [],
      });
    }
  }
  return out;
}

/** Snow banked along both banks and drifted in the farm fields (decoration, no collider). */
function bankSnow(): LandmarkPlacement[] {
  const next = seeded(0xb4a7);
  const out: LandmarkPlacement[] = [];
  for (const side of [-1, 1] as const) {
    // The bank line is x = -143 (Pennsylvania) and x = 147 (New Jersey); the snow stands just above it.
    const x = side === -1 ? -150 : 155;
    for (let z = -240; z <= 240; z += 20) {
      // Leave the ramp, the launch and the landing open.
      if (side === -1 && (Math.abs(z + 20) < 16 || (z > 55 && z < 130))) continue;
      if (side === 1 && Math.abs(z - 30) < 14) continue;
      out.push({
        id: 'de_bank_snow',
        x: x + Math.round((next() - 0.5) * 4 * 10) / 10,
        z,
        rotY: Math.PI / 2 + (next() - 0.5) * 0.3,
        collide: false,
      });
    }
  }
  const drifts = ['de_drift_long', 'de_drift_round'] as const;
  for (let i = 0; i < 14; i++) {
    const west = i % 2 === 0;
    out.push({
      id: drifts[Math.floor(next() * 2)]!,
      x: Math.round((west ? -330 + next() * 150 : 175 + next() * 150) * 10) / 10,
      z: Math.round((-235 + next() * 470) * 10) / 10,
      rotY: Math.round(next() * 628) / 100,
      collide: false,
    });
  }
  return out;
}

/** Glover's Durham boats drawn up along the Pennsylvania bank, bow south (no collider). */
const SHORE_BOATS: LandmarkPlacement[] = [
  { id: 'de_durham_boat', x: -139, z: -68, rotY: 0.05, y: WATER_Y, collide: false, walk: [] },
  { id: 'de_durham_boat', x: -138, z: -96, rotY: -0.04, y: WATER_Y, collide: false, walk: [] },
];

/**
 * Glover's other boats on the river (E-34): three loaded Durham boats going over beside the
 * player's, a lane north and two south of `p-cross`, and one empty boat pulling back for the next
 * load. They set off after the player's company has formed (`n1-done`, set on every branch of
 * the ferry-ramp choice) and rest on their oars at the New Jersey bank. Counts are G: the sources
 * give no tally of the boats (see the M15 notes).
 */
const FERRY_TRAFFIC: NpcBoatDef[] = [
  {
    id: 'glover-1',
    profile: 'durham-m15',
    route: P_CROSS,
    offset: 42,
    speed: 0.95,
    crew: 6,
    passengers: 22,
    side: 'continental',
    goFlag: 'n1-done',
    delay: 3,
  },
  {
    id: 'glover-2',
    profile: 'durham-m15',
    route: P_CROSS,
    offset: -38,
    speed: 1.0,
    crew: 6,
    passengers: 24,
    side: 'continental',
    goFlag: 'n1-done',
    delay: 12,
  },
  {
    id: 'glover-3',
    profile: 'durham-m15',
    route: P_CROSS,
    offset: 95,
    speed: 0.9,
    crew: 6,
    passengers: 20,
    side: 'continental',
    goFlag: 'n1-done',
    delay: 20,
  },
  {
    // Empty, pulling back west for the next load: the route runs the other way.
    id: 'glover-back',
    profile: 'durham-m15',
    route: [...P_CROSS].reverse(),
    offset: 75,
    speed: 1.2,
    crew: 6,
    side: 'continental',
    goFlag: 'n1-done',
    delay: 25,
  },
];

/**
 * The field guns are the art prop `pr_gun_6pdr` (set-11-props; muzzle toward +Z at rotY 0).
 * Knox's guns waiting for the flats: the stuck gun at the ramp (m-gun) and two more on the slope.
 */
const KNOX_GUNS: LandmarkPlacement[] = [
  { id: 'pr_gun_6pdr', x: -176, z: 86, rotY: Math.PI / 2, pad: 4 },
  { id: 'pr_gun_6pdr', x: -214, z: 56, rotY: Math.PI / 2 + 0.2, pad: 4 },
  { id: 'pr_gun_6pdr', x: -214, z: 66, rotY: Math.PI / 2 - 0.1, pad: 4 },
];

export const DELAWARE_M2: LevelLayout = {
  terrain: 'set-07-delaware-m2',
  packs: ['set-07-delaware', 'set-11-props', 'set-03-frontier'],
  relief: 0.1,
  seed: 'terrain-delaware-m2',
  // December: dead grass under a thick snow cover.
  ground: { dormant: 1, snow: 0.95 },
  water: { level: 0.5 },

  basins: [
    {
      // The river between the banks, with the ramp cove on the Pennsylvania side.
      polygon: [
        v(-143, -300),
        v(147, -300),
        v(147, 300),
        v(-143, 300),
        v(-143, 130),
        v(-158, 116),
        v(-162, 98),
        v(-160, 84),
        v(-146, 70),
        v(-143, 66),
      ],
      depth: 3,
      shelf: 10,
      bank: 22,
    },
  ],
  knolls: [
    // Bluffs behind both banks.
    { x: -310, z: -150, r: 105, height: 9 },
    { x: -300, z: 190, r: 90, height: 6 },
    { x: 310, z: 115, r: 110, height: 8 },
    { x: 290, z: -160, r: 90, height: 6 },
  ],

  landmarks: [...FERRY_FIXED, ...SHORE_BOATS, ...KNOX_GUNS, ...riverIce(), ...bankSnow()],
  npcBoats: FERRY_TRAFFIC,

  walls: [
    // A field wall beside each pasture.
    { ids: ['de_wall_stone'], points: [v(-330, -30), v(-290, -30)] },
    { ids: ['de_wall_stone'], points: [v(280, 182), v(330, 182)] },
  ],
  fences: [
    // A pasture fence on the Pennsylvania slope and one on the Jersey bank.
    {
      ids: ['de_rail_fence_a', 'de_rail_fence_b'],
      points: [v(-330, -80), v(-290, -80), v(-290, -40), v(-330, -40)],
    },
    {
      ids: ['de_rail_fence_b', 'de_rail_fence_a'],
      points: [v(280, 120), v(330, 120), v(330, 170), v(280, 170)],
    },
  ],

  trees: [
    {
      seed: 'pa-woods',
      species: ['tree_wi_oak_a', 'tree_wi_oak_b', 'tree_fr_pine_a'],
      count: 80,
      cx: -280,
      cz: -140,
      rx: 120,
      rz: 110,
      clearance: 9,
      scale: [0.85, 1.25],
      trunk: 0.4,
    },
    {
      seed: 'pa-south',
      species: ['tree_wi_oak_a', 'tree_fr_pine_b', 'tree_fr_pine_a'],
      count: 40,
      cx: -270,
      cz: 190,
      rx: 110,
      rz: 55,
      clearance: 9,
      trunk: 0.4,
    },
    {
      seed: 'nj-woods',
      species: ['tree_wi_oak_b', 'tree_wi_oak_a', 'tree_fr_pine_a'],
      count: 70,
      cx: 280,
      cz: 130,
      rx: 120,
      rz: 100,
      clearance: 9,
      scale: [0.85, 1.25],
      trunk: 0.4,
    },
    {
      seed: 'nj-north',
      species: ['tree_wi_oak_a', 'tree_fr_pine_a', 'tree_fr_pine_b'],
      count: 50,
      cx: 280,
      cz: -170,
      rx: 120,
      rz: 70,
      clearance: 9,
      trunk: 0.4,
    },
  ],

  props: [
    // Carts and barrels on the Pennsylvania slope where the army waits (nothing here is claimed).
    { kind: 'cart', x: -222, z: 4, rotY: -0.4 },
    { kind: 'barrel', x: -198, z: 70 },
    { kind: 'barrel', x: -196, z: 74 },
    { kind: 'bundle', x: -236, z: 12 },
    // Fires on the Jersey bank where the army forms.
    { kind: 'brazier', x: 244, z: 8 },
    { kind: 'brazier', x: 272, z: 36 },
    // L-35: the camp. The Pennsylvania company's ground north of the road (tents, two fires with
    // their logs), the baggage and boat gear stacked at the launch, and the column's fires on the
    // Jersey side. Kept off the road, the zones' centres and the boat's line; merged props, so
    // each piece is a draw or two.
    { kind: 'tent', x: -272, z: 10, rotY: 0.3 },
    { kind: 'tent', x: -254, z: 6, rotY: -0.2 },
    { kind: 'tent', x: -236, z: 9, rotY: 0.1 },
    { kind: 'fire', x: -262, z: 15 },
    { kind: 'log', x: -265, z: 18, rotY: 0.4 },
    { kind: 'log', x: -259, z: 18, rotY: -0.5 },
    { kind: 'fire', x: -244, z: 14 },
    { kind: 'log', x: -247, z: 17, rotY: 1.2 },
    { kind: 'wagon', x: -232, z: 54, rotY: 0.6 },
    { kind: 'barrel', x: -156, z: 6 },
    { kind: 'barrel', x: -154, z: 9 },
    { kind: 'barrel', x: -158, z: 10 },
    { kind: 'bundle', x: -152, z: 4, rotY: 0.5 },
    { kind: 'trunk', x: -160, z: 3, rotY: 0.2 },
    { kind: 'stump', x: -194, z: 22 },
    { kind: 'fire', x: 262, z: -8 },
    { kind: 'log', x: 259, z: -5, rotY: 0.8 },
    { kind: 'wagon', x: 282, z: 52, rotY: -0.4 },
    { kind: 'bundle', x: 266, z: 40 },
  ],

  pads: [
    // The company's ground, the ramp and the launch, the Jersey landing and the column's ground.
    { x: -250, z: 30, r: 16, blend: 14 },
    { x: -178, z: 88, r: 8, blend: 8 },
    { x: -156, z: -20, r: 4, blend: 3 },
    { x: 160, z: 30, r: 6, blend: 6 },
    { x: 260, z: 20, r: 20, blend: 14 },
  ],

  roads: [
    { points: PA_ROAD, width: 5 },
    { points: NJ_ROAD, width: 5 },
    { points: [v(-190, 4), v(-178, 50), v(-170, 90)], width: 4 },
  ],

  clear: [
    { x: -250, z: 30, r: 30 },
    { x: -170, z: 90, r: 20 },
    { x: -150, z: -20, r: 14 },
    { x: 150, z: 30, r: 16 },
    { x: 260, z: 20, r: 28 },
  ],
  greens: [],
};

// ---------------------------------------------------------------------------
// Stage 2: Trenton
// ---------------------------------------------------------------------------

const PENNINGTON: readonly Point[] = [
  v(-62, -500),
  v(-45, -380),
  v(-20, -330),
  v(-30, -285),
  v(-40, -240),
];
const KING: readonly Point[] = [v(-40, -240), v(-40, -60), v(-40, 140), v(-40, 340)];
const QUEEN: readonly Point[] = [v(40, -285), v(40, -60), v(40, 140), v(40, 340)];
const SECOND: readonly Point[] = [v(-180, -40), v(0, -40), v(180, -40)];
const ASSUNPINK: readonly Point[] = [v(-400, 330), v(0, 330), v(400, 330)];

const TOWN_IDS = [
  'de_stone_house_a',
  'de_stone_house_b',
  'de_brick_house',
  'de_frame_house_a',
  'de_frame_house_b',
  'de_cape_house',
] as const;

const TRENTON_FIXED: LandmarkPlacement[] = [
  // The Stacy Potts house, Rall's headquarters, King Street, (-55, -155); front to the street.
  { id: 'de_frame_house_a', x: -58, z: -155, rotY: Math.PI / 2, pad: 11 },
  // St. Michael's Church (closed in the Revolution), Rall's rally point, (65, -95); a plain
  // Georgian church stands in, front to Queen Street (G).
  { id: 'de_church', x: 70, z: -95, rotY: -Math.PI / 2, pad: 12 },
  // The shut house for N2's `house`, door at (-62, -120): a cape house, door to King Street.
  { id: 'de_cape_house', x: -72, z: -122, rotY: Math.PI / 2, pad: 9 },
  // The tanyard on King Street behind the Virginians' fence (G).
  { id: 'de_outbuilding', x: -84, z: -206, rotY: Math.PI / 2, pad: 5 },
  // The Hessian outpost on the Pennington Road: a shed and a stable (folded to 150 m from town).
  { id: 'de_outbuilding', x: -4, z: -346, rotY: -0.5, pad: 6 },
  { id: 'de_stable', x: -48, z: -318, rotY: 0.4, pad: 7 },
  // The long barracks on the east side of town, front to the south (extras, G).
  { id: 'de_barracks', x: 130, z: 112, rotY: 0, pad: 18 },
  // The Assunpink bridges at the foot of King and Queen Streets (seen, not crossed; counts G).
  {
    id: 'de_bridge_assunpink',
    x: -40,
    z: 330,
    rotY: Math.PI / 2,
    bank: true,
    collide: false,
    walk: [{ c: [0, -0.1, 0], h: [8, 0.15, 2.6] }],
  },
  {
    id: 'de_bridge_assunpink',
    x: 40,
    z: 330,
    rotY: Math.PI / 2,
    bank: true,
    collide: false,
    walk: [{ c: [0, -0.1, 0], h: [8, 0.15, 2.6] }],
  },
];

const TRENTON_KEEP: { lines: ReadonlyArray<readonly Point[]>; circles: readonly Circle[] } = {
  lines: [PENNINGTON, KING, QUEEN, SECOND],
  circles: [
    // The script's fight zones: the two guns, the line across King at Second, the cut-off
    // company, the aid wall, the surrender orchard and the column's ground.
    { x: -42, z: -170, r: 12 },
    { x: -30, z: -20, r: 14 },
    { x: 20, z: -35, r: 14 },
    { x: -80, z: -100, r: 8 },
    { x: 130, z: -30, r: 40 },
    { x: 90, z: -110, r: 20 },
    { x: 0, z: -285, r: 75 },
  ],
};

const TRENTON_ROWS: LandmarkPlacement[] = [
  ...houseRow({
    ids: TOWN_IDS,
    points: KING,
    every: 34,
    offset: 13,
    sides: [1, -1],
    from: 20,
    salt: 'king',
  }),
  ...houseRow({
    ids: TOWN_IDS,
    points: QUEEN,
    every: 34,
    offset: 13,
    sides: [1, -1],
    from: 20,
    salt: 'queen',
  }),
  ...houseRow({
    ids: TOWN_IDS,
    points: SECOND,
    every: 36,
    offset: 12,
    sides: [1, -1],
    salt: 'second',
  }),
];

const TRENTON_HOUSES = keepClearOf(
  TRENTON_ROWS.filter((l) => l.z > -250 && l.z < 296),
  { ...TRENTON_KEEP, existing: TRENTON_FIXED },
  9.5,
  14,
);

/** Drifts in the yards and the north fields, and snow banked along the Assunpink (no collider). */
function townSnow(): LandmarkPlacement[] {
  const next = seeded(0x7e17);
  const out: LandmarkPlacement[] = [];
  const spots: readonly Point[] = [
    v(-100, 60),
    v(-132, 118),
    v(100, 58),
    v(134, 156),
    v(-112, 204),
    v(92, 228),
    v(-66, 270),
    v(-150, -150),
    v(150, -170),
    v(-110, -300),
    v(115, -330),
    v(-185, -20),
  ];
  const drifts = ['de_drift_long', 'de_drift_round'] as const;
  for (const p of spots) {
    out.push({
      id: drifts[Math.floor(next() * 2)]!,
      x: p.x,
      z: p.z,
      rotY: Math.round(next() * 628) / 100,
      collide: false,
    });
  }
  // The creek's north bank, either side of the two bridges.
  for (let x = -330; x <= 330; x += 22) {
    if (Math.abs(Math.abs(x) - 40) < 14) continue;
    out.push({
      id: 'de_bank_snow',
      x: x + Math.round((next() - 0.5) * 30) / 10,
      z: 313,
      rotY: Math.round((next() - 0.5) * 30) / 100,
      collide: false,
    });
  }
  return out;
}

// The two Hessian guns (z-hessian-guns), muzzles up King Street to the north, and the American
// batteries at the head of the streets (markers m-forrest, m-knox-guns, m-ham-guns), firing south.
// The gun drill (E-19) works these.
const TRENTON_GUNS: LandmarkPlacement[] = [
  { id: 'pr_gun_6pdr', x: -48, z: -176, rotY: Math.PI + 0.2, pad: 4 },
  { id: 'pr_gun_6pdr', x: -36, z: -166, rotY: Math.PI - 0.15, pad: 4 },
  { id: 'pr_gun_6pdr', x: -88, z: -302, rotY: -0.1, pad: 4 },
  { id: 'pr_gun_6pdr', x: -17, z: -292, rotY: 0.05, pad: 4 },
  { id: 'pr_gun_6pdr', x: 68, z: -302, rotY: 0.12, pad: 4 },
];

export const DELAWARE_M1: LevelLayout = {
  beds: [{ sound: 'snd-sleet-wind' }],
  terrain: 'set-07-delaware-m1',
  packs: ['set-07-delaware', 'set-11-props', 'set-05-lexington'],
  relief: 0.08,
  seed: 'terrain-delaware-m1',
  ground: { dormant: 1, snow: 1 },
  water: { level: 0.5 },

  basins: [
    // The Assunpink Creek along the south end, 16 m wide.
    { polygon: ribbonRing(ASSUNPINK, 8), depth: 1.8, shelf: 7, bank: 16 },
  ],
  knolls: [
    // The high ground at the head of King and Queen Streets (Knox's guns, the later monument).
    { x: 0, z: -300, r: 130, height: 8 },
  ],

  landmarks: [...TRENTON_FIXED, ...TRENTON_HOUSES, ...TRENTON_GUNS, ...townSnow()],

  walls: [
    // A lot wall on the west edge of town, clear of King Street and its houses.
    { ids: ['de_wall_stone'], points: [v(-130, 150), v(-74, 150)] },
  ],
  fences: [
    // The tanyard fence on King Street, where the Virginians fired from.
    { ids: ['de_rail_fence_a', 'de_rail_fence_b'], points: [v(-70, -226), v(-70, -186)] },
    // Lot fences at the head of the streets, either side of King.
    { ids: ['de_post_rail', 'de_rail_fence_a'], points: [v(-62, -242), v(-62, -186)] },
    { ids: ['de_rail_fence_b', 'de_post_rail'], points: [v(-18, -242), v(-18, -186)] },
  ],

  trees: [
    {
      seed: 'north-woods',
      species: ['tree_wi_oak_a', 'tree_wi_oak_b', 'tree_pine_a', 'tree_pine_b', 'tree_wi_elm_a'],
      count: 120,
      cx: 0,
      cz: -430,
      rx: 330,
      rz: 65,
      clearance: 10,
      scale: [0.85, 1.25],
      trunk: 0.4,
    },
    {
      seed: 'town-yards',
      species: ['tree_wi_elm_a', 'tree_wi_oak_a', 'tree_apple_a'],
      count: 40,
      cx: 0,
      cz: 40,
      rx: 240,
      rz: 270,
      clearance: 11,
      scale: [0.8, 1.1],
      trunk: 0.4,
    },
    {
      // The orchard on the east side of town, the surrender ground.
      seed: 'orchard',
      species: ['tree_apple_a', 'tree_apple_b'],
      count: 30,
      cx: 130,
      cz: -30,
      rx: 44,
      rz: 36,
      clearance: 4,
      scale: [0.8, 1.05],
      trunk: 0.3,
    },
    {
      seed: 'south-woods',
      species: ['tree_wi_oak_a', 'tree_wi_oak_b', 'tree_wi_elm_a'],
      count: 40,
      cx: 0,
      cz: 440,
      rx: 330,
      rz: 50,
      clearance: 9,
      trunk: 0.4,
    },
  ],

  props: [
    { kind: 'barrel', x: -56, z: -142 },
    { kind: 'bundle', x: 100, z: -104 },
    { kind: 'bundle', x: 82, z: -116 },
    // L-35: the guns' crews and the town's litter: shot and powder by each battery, a cart in the
    // lane at the Hessian guns, fires at the head of the streets, barrels at the doors.
    { kind: 'barrel', x: -92, z: -296 },
    { kind: 'barrel', x: -84, z: -299 },
    { kind: 'barrel', x: -12, z: -286 },
    { kind: 'barrel', x: 64, z: -296 },
    { kind: 'bundle', x: -22, z: -288, rotY: 0.6 },
    { kind: 'brazier', x: -30, z: -305 },
    { kind: 'brazier', x: 40, z: -305 },
    { kind: 'cart', x: -70, z: -180, rotY: 1.1 },
    { kind: 'barrel', x: -80, z: -140 },
    { kind: 'trunk', x: 104, z: -84, rotY: 0.4 },
    { kind: 'log', x: 80, z: -86, rotY: 0.2 },
    { kind: 'fire', x: 96, z: -82 },
  ],

  pads: [
    // The head of the town, the two street spines and the cross street are levelled with the
    // heights they cross.
    { x: 0, z: -285, r: 22, blend: 20 },
    ...padsAlong(KING, 5, 8, 8),
    ...padsAlong(QUEEN, 5, 8, 8),
  ],

  roads: [
    { points: PENNINGTON, width: 5 },
    { points: KING, width: 7 },
    { points: QUEEN, width: 7 },
    { points: SECOND, width: 6 },
  ],

  clear: [
    { x: -45, z: -380, r: 20 },
    { x: -20, z: -330, r: 28 },
    { x: -60, z: -400, r: 14 },
    { x: 90, z: -110, r: 22 },
    { x: 0, z: -285, r: 70 },
  ],
  greens: [],
};
