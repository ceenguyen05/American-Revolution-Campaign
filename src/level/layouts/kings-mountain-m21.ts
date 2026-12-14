import type { Block, Knoll, LandmarkPlacement, LevelLayout, Point, PropPlacement } from '../layout';

/**
 * Kings Mountain, the Carolinas crop m1 (location set 9), 880 x 680 m, origin at the crop centre.
 * M21's one map: a rocky wooded ridge 550 m long on a bearing of 54 degrees, the south-east slope
 * the column climbs, the broad north-eastern end with Ferguson's camp and the clearing. Every
 * number is a blockout value from the M21 script's map table (section 1.1, all G): `t` metres from
 * the south-western end along the crest and `o` metres out from it on the south-east side, then
 * turned into map metres here. Nothing claims a surveyed position and the ridge is not folded.
 *
 * PARTLY PLACEHOLDER KIT: set 9 (`set-09-carolinas`) is built but holds no trees or wagons, so the rest borrows. The trees are
 * the Saratoga and Lexington oaks, maples and pines (the Piedmont oak-pine kit and the October
 * colour shift are art to do); the wagons are the placeholder cart. The rock family is placed from
 * `set-11-props`: a dense irregular line of ledges, clusters and boulders on the crest edge (no breastwork stood there), more boulders on the slope.
 * Art needs: a stony crest decal, steep-face meshes, three wagons and baggage, two springs, hickory
 * and chestnut. The ridge is the heightmap's own shaping (a chain of knolls) until the 3DEP crop is in.
 *
 * Level-side limit (script section 14 item 8): the Patriot role cannot walk up onto the bare crest.
 * The rock line and a tall invisible block run along the south-east edge of the crest from
 * `t` 60 to 400; NPCs steer without colliders, so the Provincials still charge down and back up.
 * It stops short of the clearing end so the Loyalist segment (spawn at `t` 450) is not boxed in.
 */
const v = (x: number, z: number): Point => ({ x, z });

/** Bearing of the crest, degrees clockwise from north. */
const BEARING = 54;
const U = { x: Math.sin((BEARING * Math.PI) / 180), z: -Math.cos((BEARING * Math.PI) / 180) };
/** Unit vector out from the crest on the south-east side. */
const W = { x: -U.z, z: U.x };
/** The south-western end of the ridge (the Centennial Monument summit), map metres. */
export const RIDGE_START: Point = v(-222, 162);
export const RIDGE_LENGTH = 550;

/** Map point at `t` along the crest and `o` out from it (south-east positive). */
export function ridgePoint(t: number, o: number): Point {
  return v(
    Math.round((RIDGE_START.x + U.x * t + W.x * o) * 10) / 10,
    Math.round((RIDGE_START.z + U.z * t + W.z * o) * 10) / 10,
  );
}

/**
 * The ridge as a chain of round rises, two chains either side of the crest line. The summit end is
 * the highest, the north-east end a little lower and broader (the camp and the clearing).
 */
function ridgeKnolls(): Knoll[] {
  const out: Knoll[] = [];
  for (let t = 0; t <= RIDGE_LENGTH + 30; t += 25) {
    const summit = Math.max(0, 1 - t / 160);
    const taper = Math.min(1, Math.max(0, (t - 380) / 170));
    const height = 3.6 * (1 + 0.3 * summit - 0.25 * taper);
    for (const o of [-11, 11]) {
      const p = ridgePoint(t, o);
      out.push({ x: p.x, z: p.z, r: 78, height: Math.round(height * 100) / 100 });
    }
  }
  return out;
}

/** The crest's south-east edge, the line the rock band and the block follow. */
const BAND: readonly Point[] = [ridgePoint(60, 13), ridgePoint(230, 13), ridgePoint(400, 13)];

/** The Loyalist wagons drawn across the north-eastern end, as the set-11 army wagons (they block, as a breast-work does). */
const WAGON_LANDMARKS: readonly LandmarkPlacement[] = [
  { id: 'pr_wagon_open', ...ridgePoint(520, -34), rotY: 0.9, pad: 2 },
  { id: 'pr_wagon_covered', ...ridgePoint(522, -14), rotY: 0.6, pad: 2 },
  { id: 'pr_wagon_open', ...ridgePoint(520, 8), rotY: 0.3, pad: 2 },
  { id: 'pr_wagon_covered', ...ridgePoint(514, 30), rotY: 0.1, pad: 2 },
];

/** The Loyalist wagons drawn across the north-eastern end (Campbell: "a strong breast-work"). */
const WAGONS: readonly PropPlacement[] = [
  // Baggage on the ground behind them.
  { kind: 'barrel', ...ridgePoint(500, -22) },
  { kind: 'barrel', ...ridgePoint(503, -19) },
  { kind: 'bundle', ...ridgePoint(498, 2), rotY: 0.4 },
  { kind: 'bundle', ...ridgePoint(496, 6), rotY: 1.2 },
  { kind: 'trunk', ...ridgePoint(494, -4), rotY: 0.2 },
];

/**
 * The crest's rock line: no breastwork stood here (the historian's ruling), so the south-east edge
 * is an irregular, dense run of ledges, clusters and boulders from `t` 60 to 400, 6 to 10 m apart
 * and 13 to 19 m out from the crest. Steps, offsets and turns come from a fixed hash, so the line
 * is the same every build.
 */
const hash = (n: number): number => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const CREST_LINE: readonly LandmarkPlacement[] = (() => {
  const out: LandmarkPlacement[] = [];
  const ids = ['rk_ledge', 'rk_cluster', 'rk_boulder_a', 'rk_ledge', 'rk_boulder_b'];
  let t = 60;
  for (let i = 0; t <= 400; i++) {
    const id = ids[Math.floor(hash(i + 1) * ids.length)]!;
    out.push({
      id,
      ...ridgePoint(t, 13 + hash(i + 40) * 6),
      // Ledges lie along the 54 degree bearing; the rest turn any way.
      rotY: id === 'rk_ledge' ? 0.628 + (hash(i + 80) - 0.5) * 0.5 : hash(i + 80) * Math.PI * 2,
      pad: 1,
    });
    t += 6 + hash(i + 120) * 4;
  }
  return out;
})();

/** The first cover on the slope (set-11-props), t along and o out from the crest. */
const SLOPE_ROCKS: readonly LandmarkPlacement[] = [
  { id: 'rk_boulder_a', ...ridgePoint(120, 42), rotY: 0.5, pad: 1 },
  { id: 'rk_boulder_b', ...ridgePoint(180, 58), rotY: 1.4, pad: 1 },
  { id: 'rk_cluster', ...ridgePoint(250, 36), rotY: 2.2, pad: 1 },
  { id: 'rk_boulder_a', ...ridgePoint(310, 64), rotY: 3.0, pad: 1 },
  { id: 'rk_boulder_b', ...ridgePoint(370, 44), rotY: 0.2, pad: 1 },
];

const CREST_BLOCK: Block = { points: BAND.map((p) => v(p.x - W.x * 1, p.z - W.z * 1)), half: 1.4 };

export const KINGS_MOUNTAIN_M21: LevelLayout = {
  beds: [{ sound: 'snd-woods-drip' }],
  terrain: 'set-09-carolinas-m1',
  packs: ['set-09-carolinas', 'set-11-props', 'set-08-saratoga', 'set-05-lexington'],
  relief: 0.2,
  seed: 'terrain-carolinas-m1',

  knolls: ridgeKnolls(),
  landmarks: [...CREST_LINE, ...SLOPE_ROCKS, ...WAGON_LANDMARKS],
  walls: [],
  fences: [],
  blocks: [CREST_BLOCK],

  trees: [
    // The slope woods: scattered large trees and boulders at the first cover (script `z-slope-low`).
    {
      seed: 'slope-woods',
      species: ['tree_sa_oak_a', 'tree_sa_maple_a', 'tree_oak_a', 'tree_oak_b', 'tree_pine_a'],
      count: 220,
      cx: 20,
      cz: 40,
      rx: 330,
      rz: 220,
      clearance: 6,
      scale: [0.9, 1.35],
      trunk: 0.45,
    },
    // The woods along the crest, up on the plateau, thinner than the slope.
    {
      seed: 'crest-woods',
      species: ['tree_sa_oak_a', 'tree_oak_b', 'tree_sa_maple_b', 'tree_pine_b'],
      count: 90,
      cx: -10,
      cz: 0,
      rx: 250,
      rz: 90,
      clearance: 7,
      trunk: 0.45,
    },
    // The ravine and the north and north-east base, where the other columns formed.
    {
      seed: 'north-base',
      species: ['tree_sa_oak_a', 'tree_sa_maple_a', 'tree_sa_maple_b', 'tree_oak_a', 'tree_pine_a'],
      count: 150,
      cx: 100,
      cz: -200,
      rx: 330,
      rz: 130,
      clearance: 7,
      trunk: 0.45,
    },
    // The ground behind the start, the hitching side.
    {
      seed: 'south-edge',
      species: ['tree_sa_oak_a', 'tree_oak_a', 'tree_pine_a', 'tree_pine_b'],
      count: 70,
      cx: 40,
      cz: 250,
      rx: 380,
      rz: 90,
      clearance: 8,
      scale: [0.9, 1.3],
    },
  ],

  props: [...WAGONS],

  pads: [
    // The start, level under the column forming, and the clearing where the surrender took place.
    { x: 46, z: 72, r: 11, blend: 16 },
    { x: 182, z: -132, r: 34, blend: 26 },
  ],

  roads: [],

  // Open ground for trees: the camp and the clearing, the wagons' arc.
  clear: [
    { x: 182, z: -132, r: 48 },
    { x: 174, z: -126, r: 50 },
    { x: ridgePoint(515, 0).x, z: ridgePoint(515, 0).z, r: 46 },
  ],
  greens: [],
};
