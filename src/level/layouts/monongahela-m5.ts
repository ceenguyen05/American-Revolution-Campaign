import {
  padsAlong,
  type Basin,
  type Knoll,
  type LandmarkPlacement,
  type LevelLayout,
  type Point,
  type PropPlacement,
  type TreeScatter,
} from '../layout';

/**
 * M5, The Flying Column (`a2-monongahela`): crop `set-03-frontier-m6` of location set 3, 900 x 900 m,
 * origin at the crop centre, +x east, -z north. Braddock's field of 9 July 1755 as the script
 * builds it from Orme's journal and Sargent's survey (all G, docs/missions/m05-flying-column.md
 * section 1): the Monongahela along x = -300 with the second ford at (-290, 0) and the baggage on
 * the beach at (-260, 40); the open walnut bottom to x 130; the denser second bottom to the hill line
 * at x 430; the road east along z = 0, 3.7 m (twelve feet, Orme) wide, levelled through the ground;
 * trees close on the left (south); three ravines at x 160, 300 and 400 (folded closer than
 * Sargent's survey), each a north-south gully the road dips through; two rising grounds covered with
 * trees ahead and to the right at (220, -90); the rally post across the river at (-410, -150).
 *
 * The Native fighters stand in the ravines and the trees at 25 to 55 m, mostly unseen, so the
 * gullies and the woods on the left are real cover and the zones that name them keep trees out of
 * their own centres but not off their edges; the rising grounds and the left wood take placed trees
 * (they ignore the keep-clear set) so they read as wooded. Nothing is drawn for any person or camp.
 */
const v = (x: number, z: number): Point => ({ x, z });

export const MONONGAHELA_ID = 'a2-monongahela';
export const MONONGAHELA_TERRAIN = 'set-03-frontier-m6';

export const BRADDOCK_SPOTS = {
  ford: v(-290, 0),
  beach: v(-260, 40),
  head: v(110, 0),
  rise: v(220, -90),
  rally: v(-410, -150),
  ravines: [160, 300, 400],
} as const;

export const WATER_LEVEL = 0.5;
/** The road is twelve feet wide (Orme). */
export const ROAD_WIDTH = 3.7;
/** The shallow of the ford runs this far either side of z 0. */
export const FORD_HALF = 34;
const RIVER_X = -300;
const RIVER_HALF = 22;

export const ROAD: readonly Point[] = [
  v(-270, 0),
  v(-200, 0),
  v(-120, 1),
  v(-40, 0),
  v(40, 0),
  v(110, 0),
  v(160, 0),
  v(220, 1),
  v(300, 0),
  v(400, 0),
  v(470, 0),
];

const reach = (z0: number, z1: number): Basin => ({
  polygon: [
    v(RIVER_X - RIVER_HALF, z0),
    v(RIVER_X + RIVER_HALF, z0),
    v(RIVER_X + RIVER_HALF, z1),
    v(RIVER_X - RIVER_HALF, z1),
  ],
  depth: 2.4,
  shelf: 10,
  bank: 14,
});

const BASINS: Basin[] = [
  reach(-470, -FORD_HALF),
  reach(FORD_HALF, 470),
  {
    polygon: [
      v(RIVER_X - RIVER_HALF, -FORD_HALF - 2),
      v(RIVER_X + RIVER_HALF, -FORD_HALF - 2),
      v(RIVER_X + RIVER_HALF, FORD_HALF + 2),
      v(RIVER_X - RIVER_HALF, FORD_HALF + 2),
    ],
    depth: 0.4,
    shelf: 4,
    bank: 6,
  },
];

/** A gully running north to south through a chain of overlapping pits. */
const GULLY_DEPTH = -3.6;
const gully = (x: number, half: number): Knoll[] =>
  Array.from({ length: Math.floor((half * 2) / 14) + 1 }, (_, i) => ({
    x,
    z: -half + i * 14,
    r: 24,
    height: GULLY_DEPTH,
  }));

const KNOLLS: Knoll[] = [
  // The whole bottom stands a few metres above the river, so the gullies cut below the road's
  // ground without reaching the dry-land floor (the ground may not fall under the river's margin).
  { x: 150, z: 0, r: 700, height: 6 },
  ...BRADDOCK_SPOTS.ravines.flatMap((x) => gully(x, 160)),
  // The two rising grounds.
  { x: 200, z: -108, r: 56, height: 8 },
  { x: 248, z: -70, r: 46, height: 7 },
  // The hill line at the east edge.
  { x: 470, z: -60, r: 90, height: 9 },
  { x: 470, z: 80, r: 90, height: 9 },
];

/** Deterministic wood: `n` placed trees inside a circle, off the listed points. */
function placedWood(
  seed: string,
  cx: number,
  cz: number,
  r: number,
  n: number,
  species: readonly string[],
  avoid: readonly Point[],
): TreeScatter[] {
  const out: TreeScatter[] = [];
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const next = (): number => {
    h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  for (let i = 0; out.length < n && i < n * 20; i++) {
    const a = next() * Math.PI * 2;
    const d = Math.sqrt(next()) * r;
    const p = v(cx + Math.cos(a) * d, cz + Math.sin(a) * d);
    if (Math.abs(p.z) < 7) continue;
    if (avoid.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 5)) continue;
    out.push({
      seed: `${seed}-${out.length}`,
      species: [species[Math.floor(next() * species.length)]!],
      count: 1,
      cx: p.x,
      cz: p.z,
      rx: 0.4,
      rz: 0.4,
      clearance: 0,
      placed: true,
      scale: [0.9 + next() * 0.4, 0.9 + next() * 0.4],
      trunk: 0.5,
    });
  }
  return out;
}

const WOOD = ['tree_fr_oak_a', 'tree_fr_oak_b', 'tree_fr_chestnut', 'tree_fr_pine_a'];

/** Where the script puts people, so no placed tree stands on one. */
const SPAWNS: readonly Point[] = [
  v(240, 40),
  v(180, 100),
  v(300, 40),
  v(110, 10),
  v(70, 8),
  v(70, -4),
];

function trees(): TreeScatter[] {
  const lot = (
    seed: string,
    count: number,
    cx: number,
    cz: number,
    rx: number,
    rz: number,
    extra: Partial<TreeScatter> = {},
  ): TreeScatter => ({
    seed,
    species: WOOD,
    count,
    cx,
    cz,
    rx,
    rz,
    clearance: 9,
    scale: [0.85, 1.3],
    trunk: 0.5,
    ...extra,
  });
  return [
    // The open walnut bottom: a few big trees standing apart.
    lot('walnut-bottom', 28, -50, 0, 180, 300, {
      species: ['tree_fr_oak_a', 'tree_fr_oak_b', 'tree_fr_chestnut'],
      scale: [1.15, 1.5],
    }),
    // The second bottom, denser, to the hill line; the left (south) side close to the road.
    lot('second-bottom-south', 90, 290, 62, 150, 52, { clearance: 4 }),
    lot('second-bottom-north', 60, 290, -150, 150, 120),
    lot('hill-line', 120, 460, 0, 60, 420),
    lot('far-south', 90, 0, 380, 380, 70),
    lot('far-north', 70, 0, -400, 380, 60),
    lot('west-bank', 40, -400, 100, 60, 330),
    ...placedWood('rises', 222, -90, 80, 22, WOOD, SPAWNS),
    ...placedWood('left-wood', 120, 80, 68, 14, WOOD, SPAWNS),
  ];
}

const LANDMARKS: LandmarkPlacement[] = [
  // Boulders on the banks and at the gully lips.
  { id: 'rk_boulder_a', x: 150, z: -34, rotY: 0.6, pad: 1 },
  { id: 'rk_boulder_b', x: 168, z: 38, rotY: 2.0, pad: 1 },
  { id: 'rk_cluster', x: 290, z: -42, rotY: 1.3, pad: 1 },
  { id: 'rk_boulder_a', x: 412, z: 40, rotY: 3.2, pad: 1 },
  { id: 'rk_boulder_b', x: -240, z: -46, rotY: 0.2, pad: 1 },
  { id: 'rk_boulder_a', x: -352, z: 74, rotY: 1.8, pad: 1 },
];

const PROPS: PropPlacement[] = [
  // The baggage on the beach: wagons, casks, bundles, two cooking fires.
  { kind: 'wagon', x: -250, z: 52, rotY: 0.2 },
  { kind: 'wagon', x: -236, z: 36, rotY: -0.3 },
  { kind: 'wagon', x: -262, z: 68, rotY: 0.5 },
  { kind: 'cart', x: -232, z: 58, rotY: 1.4 },
  { kind: 'cart', x: -246, z: 24, rotY: 0.9 },
  { kind: 'barrel', x: -258, z: 44 },
  { kind: 'barrel', x: -256.8, z: 45.2 },
  { kind: 'barrel', x: -240, z: 48 },
  { kind: 'bundle', x: -268, z: 38 },
  { kind: 'bundle', x: -266.6, z: 39.6 },
  { kind: 'trunk', x: -244, z: 62, rotY: 0.3 },
  { kind: 'tent', x: -228, z: 46, rotY: 0.1 },
  { kind: 'fire', x: -270, z: 54 },
  { kind: 'fire', x: -222, z: 30 },
  { kind: 'log', x: -274, z: 58, rotY: 0.4 },
  // The head of the column: a gun halted in the road, and two spare carts.
  { kind: 'gun', x: 124, z: -6, rotY: Math.PI / 2 },
  { kind: 'cart', x: 60, z: 6, rotY: Math.PI / 2 },
  // Prompts on the interact markers.
  { kind: 'spot', x: 70, z: 8, marker: 'm-wounded', prompt: 'Help the wounded officer' },
  { kind: 'spot', x: -300, z: 20, marker: 'm-river-wounded', prompt: 'Help the wounded man' },
  // The rally post across the river: a staff and a fire.
  { kind: 'flagstaff', x: -410, z: -150 },
  { kind: 'fire', x: -402, z: -146 },
  { kind: 'log', x: -396, z: -154, rotY: 0.5 },
  { kind: 'bundle', x: -414, z: -144 },
  { kind: 'barrel', x: -405, z: -158 },
];

export const MONONGAHELA_M6: LevelLayout = {
  terrain: MONONGAHELA_TERRAIN,
  packs: ['set-03-frontier', 'set-11-props'],
  relief: 0.08,
  seed: 'terrain-frontier-m6',
  water: { level: WATER_LEVEL },
  basins: BASINS,
  knolls: KNOLLS,
  landmarks: LANDMARKS,
  walls: [],
  fences: [],
  trees: trees(),
  props: PROPS,
  pads: [
    // The road is levelled along its length (it dips through each ravine on its own slope).
    ...padsAlong(ROAD, 4, 10, 6),
    { x: -250, z: 45, r: 24, blend: 14 },
    { x: -410, z: -150, r: 14, blend: 10 },
  ],
  roads: [{ points: ROAD, width: ROAD_WIDTH }],
  clear: [
    { x: -250, z: 45, r: 36 },
    { x: -410, z: -150, r: 16 },
  ],
  beds: [
    { sound: 'snd-ford-water', at: 'm-ford' },
    { sound: 'snd-camp-fire', at: 'z-beach' },
    { sound: 'snd-woods-day' },
  ],
  greens: [],
  smokes: [
    { x: -270, z: 54, y: 0.8 },
    { x: -222, z: 30, y: 0.8, rate: 0.28 },
    { x: -402, z: -146, y: 0.8, rate: 0.28 },
  ],
};
