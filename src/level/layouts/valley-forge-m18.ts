import {
  keepClearOf,
  padsAlong,
  ribbonRing,
  type LandmarkPlacement,
  type LevelLayout,
  type Point,
} from '../layout';

/**
 * Valley Forge, the Delaware crop m3 (location set 7), 900 x 1000 m, origin at the crop centre.
 * M18's one map: a company's hut street on the Outer Line near the Grand Parade, the issue and
 * the farm, the wash in the creek on the south, the sick hut. Every number is a blockout value
 * from the M18 script's map table (section 1.1, all G; distances folded so no leg takes more than
 * about 65 s). Nothing here claims a surveyed position.
 *
 * PLACEHOLDER KIT: location set 7 (`set-07-delaware`) is not built, so this layout borrows. The
 * huts are the frontier log cabin and crib (14 by 16 ft, close to the 4.3 by 4.9 m the orders
 * give), the earthwork is the Saratoga breastwork, the farm is the Lexington saltbox and barn, and
 * the trees are the Lexington oaks and pines. Art needs for the real set: a Valley Forge hut with
 * a clay-lined chimney and snow roof, stones laid between the huts, a stone farmhouse, snow ground
 * and bare winter trees, stumps for the stripped woodlots.
 *
 * Fronts face +Z (south) at rotY 0. A rotation of r turns the front to (sin r, cos r).
 */
const v = (x: number, z: number): Point => ({ x, z });

/** The company's march from the hut door to the parade (`p-company-parade`). */
const PARADE_PATH: readonly Point[] = [v(-190, 38), v(-170, -10), v(-150, -55)];
/** The creek on the south: the wash is its north bank (zone `z-wash`, centre (-150, 140)). */
const CREEK: readonly Point[] = [
  v(-450, 155),
  v(-300, 152),
  v(-200, 150),
  v(-150, 149),
  v(-60, 153),
  v(100, 146),
  v(300, 152),
  v(450, 150),
];
/** Streets of huts: the company's own, a second brigade street east and a third south. */
const MAIN_STREET: readonly Point[] = [v(-270, 40), v(-50, 40)];
const EAST_STREET: readonly Point[] = [v(60, 40), v(280, 40)];
const SOUTH_STREET: readonly Point[] = [v(-250, 250), v(-40, 250)];
const FARM_LANE: readonly Point[] = [v(-190, 62), v(-205, 90), v(-228, 112)];

/** Two rows of huts facing a street along z = zc, 22 m apart (north row z - 22, south row z + 22). */
function hutStreet(x0: number, x1: number, zc: number, salt: number): LandmarkPlacement[] {
  const out: LandmarkPlacement[] = [];
  let n = salt;
  for (let x = x0; x <= x1; x += 10) {
    for (const side of [-1, 1] as const) {
      const crib = n % 7 === 3;
      out.push({
        id: crib ? 'fr_log_crib' : 'fr_log_cabin',
        x,
        z: zc + side * 22,
        // The north row looks south onto the street, the south row north.
        rotY: side === -1 ? 0 : Math.PI,
        pad: crib ? 4 : 5,
      });
      n++;
    }
  }
  return out;
}

const AVOID = {
  lines: [PARADE_PATH, FARM_LANE, CREEK],
};

// Huts: the rows are filtered against the parade path (a lane through the north row), the farm lane
// and the creek. The player's own hut (-190, 18) is part of the north row.
const MAIN_HUTS = keepClearOf(hutStreet(-250, -70, 40, 0), AVOID, 7, 7);
const EAST_HUTS = keepClearOf(hutStreet(80, 270, 40, 2), AVOID, 7, 7);
const SOUTH_HUTS = keepClearOf(hutStreet(-240, -50, 250, 5), AVOID, 7, 7);

const FIXED: LandmarkPlacement[] = [
  // The sick hut (script: (-120, 80); a nurse stands at the door), a log hut south of the street.
  { id: 'fr_log_cabin', x: -120, z: 84, rotY: 0, pad: 6 },
  // The farm, past the Outer Line on the south-west (script: a stone farmhouse, a barn, a fence and
  // a yard at (-230, 120); `z-farm` centre (-228, 112) r 14). Door to the lane on its north-east.
  { id: 'de_frame_house_b', x: -240, z: 122, rotY: 0.5, pad: 10 },
  { id: 'bldg_barn', x: -266, z: 130, rotY: 1.5, pad: 10 },
  { id: 'de_outbuilding', x: -218, z: 134, rotY: 0.2, pad: 5 },
  // A second farm on the east edge (extras, G).
  { id: 'de_cape_house', x: 340, z: -160, rotY: -0.4, pad: 9 },
  { id: 'bldg_barn', x: 366, z: -146, rotY: 0.9, pad: 9 },
];

export const VALLEY_FORGE_M18: LevelLayout = {
  beds: [{ sound: 'snd-camp-fire' }, { sound: 'snd-creek-ice' }],
  terrain: 'set-07-delaware-m3',
  packs: [
    'set-07-delaware',
    'set-11-props',
    'set-03-frontier',
    'set-05-lexington',
    'set-08-saratoga',
  ],
  relief: 0.2,
  seed: 'terrain-delaware-m3',
  // The February camp: trampled dead grass with only a thin, broken snow cover.
  ground: { dormant: 1, snow: 0.3 },
  water: { level: 0.5 },

  basins: [
    {
      // The creek, half ice: 10 m wide and shallow, so the wash on its north bank is not wet.
      polygon: ribbonRing(CREEK, 5),
      depth: 0.9,
      shelf: 3,
      bank: 8,
    },
  ],
  knolls: [
    // The rise the Outer Line runs along (west edge) and a low rise east of the parade.
    { x: -420, z: -20, r: 170, height: 7 },
    { x: 180, z: -120, r: 100, height: 4 },
  ],

  landmarks: [...MAIN_HUTS, ...EAST_HUTS, ...SOUTH_HUTS, ...FIXED],

  walls: [],
  fences: [
    // The Outer Line earthwork on the west edge, x = -430 (backdrop; breastwork pieces).
    {
      ids: ['sa_breastwork_a', 'sa_breastwork_b'],
      points: [v(-430, -380), v(-428, -120), v(-432, 120), v(-430, 380)],
    },
    // The farm yard fence.
    {
      ids: ['fence_split_rail_a', 'fence_split_rail_b'],
      // Open on the north side where the lane comes in.
      points: [v(-208, 106), v(-206, 142), v(-284, 148), v(-284, 104), v(-244, 101)],
    },
  ],

  trees: [
    // The woodlots with stumps, backdrop (script: (-330, 200) and (300, 100), about 100 by 60): the
    // woods were stripped for huts and fuel, so only a few trees stand.
    {
      seed: 'lot-west',
      species: ['tree_wi_oak_a', 'tree_wi_oak_b'],
      count: 14,
      cx: -330,
      cz: 200,
      rx: 60,
      rz: 36,
      clearance: 6,
      scale: [0.6, 0.9],
      trunk: 0.4,
    },
    {
      seed: 'lot-east',
      species: ['tree_wi_oak_a', 'tree_wi_oak_b', 'tree_pine_a'],
      count: 14,
      // East of the hut streets (they end at x 280), so no crown stands behind a roof.
      cx: 345,
      cz: 100,
      rx: 38,
      rz: 36,
      clearance: 6,
      scale: [0.6, 0.9],
      trunk: 0.4,
    },
    // The standing woods beyond the camp, round the edge of the window.
    {
      seed: 'edge-woods',
      species: ['tree_wi_oak_a', 'tree_wi_oak_b', 'tree_pine_a', 'tree_pine_b'],
      count: 200,
      cx: 0,
      cz: 0,
      rx: 450,
      rz: 495,
      hole: { rx: 330, rz: 400 },
      clearance: 8,
      scale: [0.85, 1.3],
      trunk: 0.4,
    },
    // Scattered trees between the streets and along the creek.
    {
      seed: 'creek-trees',
      species: ['tree_wi_elm_a', 'tree_wi_oak_b'],
      count: 30,
      cx: 0,
      cz: 150,
      rx: 440,
      rz: 36,
      // Only past the camp's width: a crown behind the hut rows reads as a tree on a roof.
      hole: { rx: 300, rz: 60 },
      clearance: 10,
      trunk: 0.45,
    },
  ],

  props: [
    // The wash: a place at the creek (script: marker `m-wash`, the line of drying shirts).
    { kind: 'spot', x: -150, z: 140, marker: 'm-wash', prompt: 'Help with the wash' },
    // The mess fire outside the hut door (`z-hut-fire`).
    { kind: 'brazier', x: -182, z: 46 },
  ],

  pads: [
    // The hut street, the issue, the farm yard and the parade ground are level.
    ...padsAlong([v(-260, 40), v(-60, 40)], 7, 9, 9),
    { x: -140, z: 52, r: 8, blend: 8 },
    { x: -228, z: 112, r: 16, blend: 12 },
    { x: -130, z: -70, r: 60, blend: 30 },
    ...padsAlong([v(-190, 38), v(-170, -10), v(-150, -55)], 6, 8, 8),
  ],

  roads: [
    { points: MAIN_STREET, width: 8 },
    { points: EAST_STREET, width: 8 },
    { points: SOUTH_STREET, width: 8 },
    { points: PARADE_PATH, width: 4 },
    { points: FARM_LANE, width: 4 },
  ],

  clear: [
    { x: -130, z: -70, r: 130 },
    { x: -150, z: 140, r: 24 },
  ],
  // The Grand Parade, a wide cleared field (box (-130, -70), 220 by 90).
  greens: [[v(-240, -115), v(-20, -115), v(-20, -25), v(-240, -25)]],
};
