import type { LandmarkPlacement, LevelLayout, Point, Run } from '../layout';

/**
 * Surrender Field, the Yorktown crop m2 (location set 10), 800 x 625 m, origin at the crop centre.
 * M23's stage 2, a bounded cutscene stage: a level meadow with Surrender Road (the York-Hampton
 * Road) running north to south through it, the British column coming down it from the north, the
 * Americans standing on its east side and the French on its west (Hatch and Thacher both put them
 * so). Every number is a blockout value from the M23 script's section 1.1 (G); the lines are
 * folded from more than a mile to about 400 m. Nothing here claims a surveyed position.
 *
 * Kept open on purpose: no building, wall or tree stands within 90 m of the road, so the lines of
 * three armies have the ground. A rail fence runs along the road's far edges outside that band and
 * a farm stands at the north-east corner as a backdrop.
 *
 * Kit: the farm and the rail fences are set 10 (`ys_*`); the trees are the Lexington and Saratoga hardwoods.
 */
const v = (x: number, z: number): Point => ({ x, z });

/** Surrender Road, the stage's `p-field-brit` run out to both edges. */
const ROAD: readonly Point[] = [v(0, -312), v(0, -290), v(0, -60), v(0, 120), v(0, 312)];

const FARM: LandmarkPlacement[] = [
  { id: 'ys_farmhouse', x: 305, z: -240, rotY: -Math.PI / 2, pad: 11 },
  { id: 'ys_barn', x: 335, z: -215, rotY: 1.5, pad: 9 },
  { id: 'ys_outbuilding', x: 330, z: -260, rotY: 0.2, pad: 5 },
];

/** Rail fences along the meadow's far edges, 150 m or more from the road. */
const EDGE_FENCES: Run[] = [
  {
    ids: ['ys_rail_fence_a', 'ys_rail_fence_b'],
    points: [v(-250, -150), v(-250, 30), v(-250, 200)],
  },
  { ids: ['ys_rail_fence_b', 'ys_rail_fence_a'], points: [v(250, -120), v(250, 40), v(250, 210)] },
];

export const YORKTOWN_FIELD_M23: LevelLayout = {
  beds: [{ sound: 'snd-wind-harbour' }],
  terrain: 'set-10-yorktown-m2',
  packs: ['set-10-yorktown', 'set-08-saratoga', 'set-05-lexington'],
  relief: 0.1,
  seed: 'terrain-yorktown-m2',

  landmarks: FARM,
  walls: [],
  fences: EDGE_FENCES,

  trees: [
    // The tree line round the meadow's edge, none over the middle (`hole`).
    {
      seed: 'edge-trees',
      species: ['tree_sa_oak_a', 'tree_sa_maple_a', 'tree_oak_a', 'tree_pine_a'],
      count: 170,
      cx: 0,
      cz: 0,
      rx: 400,
      rz: 312,
      hole: { rx: 290, rz: 225 },
      clearance: 8,
      trunk: 0.4,
    },
    // A few shade trees by the farm.
    {
      seed: 'farm-trees',
      species: ['tree_elm_a', 'tree_apple_a', 'tree_oak_b'],
      count: 8,
      cx: 305,
      cz: -240,
      rx: 50,
      rz: 40,
      hole: { rx: 22, rz: 20 },
      clearance: 6,
      trunk: 0.4,
    },
  ],

  knolls: [],
  props: [],
  pads: [{ x: 0, z: 120, r: 20, blend: 20 }],
  roads: [{ points: ROAD, width: 7 }],
  clear: [{ x: 0, z: 0, r: 120 }],
  greens: [[v(-110, -310), v(110, -310), v(110, 310), v(-110, 310)]],
};
