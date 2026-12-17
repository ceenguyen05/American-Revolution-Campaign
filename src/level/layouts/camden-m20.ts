import { padsAlong, type Block, type LevelLayout, type Point } from '../layout';

/**
 * Camden, the Carolinas crop m3 (location set 9), 900 x 900 m, origin at the crop centre. M20's
 * one map: the sand Waxhaws Road at x = -150 running the length of the window, high longleaf
 * pines on sand, no buildings, swamp on both flanks. Every number is a blockout value from the M20
 * script's map table (section 1.1, all G; the front is folded to a third of its real width).
 * Nothing here claims a surveyed position.
 *
 * THE SWAMP IS CLOSED (script item 13, "swamps as hard edges so `z-neck` is on the only route"):
 * the flanks are carved basins of black water west of x = -232 and east of x = +170, and an
 * invisible block runs 3 m inside each shore, so the player and the NPCs stop at the water's edge
 * and the sand corridor between is the only ground. The west shore bends in toward the road at the
 * neck (z -190 to -145: the edge is 46 m from the road) and the stragglers' edge at z = -250. The
 * east shore is straight: the Virginia deploy path and the militia's flight to `m-flee` cross that
 * ground, so no east pinch is built. The north and south ends of the corridor are blocked too.
 *
 * PLACEHOLDER KIT: location set 9 (`set-09-carolinas`) is built but holds no trees, so the pines are the
 * Lexington pines and the swamp trees its oaks and elms. Art needs for the real set: longleaf
 * pines with a high canopy, a sand ground variant with wiregrass, gum and cypress with black water,
 * two six-pounders with limbers (none placed), baggage and hospital wagons (carts here).
 */
const v = (x: number, z: number): Point => ({ x, z });

/** The Waxhaws Road, sand, about 6 m wide, the full length of the window (x = -150). */
const ROAD: readonly Point[] = [
  v(-150, -450),
  v(-152, -300),
  v(-150, -170),
  v(-148, 0),
  v(-150, 200),
  v(-150, 450),
];

/** The west shore, north to south: bends in at the stragglers' edge (z -250) and at the neck. */
const WEST_SHORE: readonly Point[] = [
  v(-225, -445),
  v(-222, -420),
  v(-228, -340),
  v(-216, -290),
  v(-214, -250),
  v(-208, -215),
  v(-196, -190),
  v(-194, -165),
  v(-204, -145),
  v(-222, -110),
  v(-232, -60),
  v(-236, 0),
  v(-234, 100),
  v(-230, 200),
  v(-236, 300),
  v(-232, 400),
  v(-228, 445),
];
/** The east shore, north to south. */
const EAST_SHORE: readonly Point[] = [
  v(176, -445),
  v(172, -400),
  v(168, -300),
  v(174, -200),
  v(170, -100),
  v(166, 0),
  v(172, 100),
  v(168, 200),
  v(174, 300),
  v(170, 400),
  v(176, 445),
];

/** A flank basin: the shore line closed out past the window's edge. */
const westBasin = [v(-480, -480), v(-225, -480), ...WEST_SHORE, v(-228, 480), v(-480, 480)];
const eastBasin = [v(480, -480), v(176, -480), ...EAST_SHORE, v(176, 480), v(480, 480)];

/** Move a shore line `by` metres east (the west block) or west (the east block). */
const inland = (line: readonly Point[], by: number): Point[] =>
  line.map((p) => ({ x: p.x + by, z: p.z }));

const BLOCKS: Block[] = [
  { points: inland(WEST_SHORE, 3), half: 1.2, height: 6 },
  { points: inland(EAST_SHORE, -3), half: 1.2, height: 6 },
  // The ends of the corridor, between the swamps (the north block sits behind `m-flee`).
  { points: [v(-225, -447), v(176, -447)], half: 1.2, height: 6 },
  { points: [v(-228, 447), v(176, 447)], half: 1.2, height: 6 },
];

export const CAMDEN_M20: LevelLayout = {
  terrain: 'set-09-carolinas-m3',
  packs: ['set-09-carolinas', 'set-11-props', 'set-05-lexington'],
  // Sand ground, nearly flat.
  relief: 0.12,
  seed: 'terrain-carolinas-m3',
  // A night march through the pines, then dawn.
  beds: [{ sound: 'snd-night-pines' }],
  water: { level: 0.5 },

  basins: [
    { polygon: westBasin, depth: 0.7, shelf: 10, bank: 14 },
    { polygon: eastBasin, depth: 0.7, shelf: 10, bank: 14 },
  ],
  knolls: [
    // Low swells in the sand, so the front is not a billiard table.
    { x: -40, z: -120, r: 90, height: 2 },
    { x: 60, z: 150, r: 110, height: 2 },
  ],

  // The baggage wagon and the hospital wagon at the north edge (script: (-140, -330) and (-170, -345)).
  landmarks: [
    // Singleton's two shown guns "in the center of the front line" (script `m-guns` (-35, -10),
    // crew `g-guns`), muzzles south toward the British at z = +178.
    { id: 'pr_gun_6pdr', x: -44, z: -9, rotY: 0.03, pad: 4 },
    { id: 'pr_gun_6pdr', x: -26, z: -9, rotY: -0.03, pad: 4 },
    { id: 'pr_wagon_open', x: -140, z: -330, rotY: 1.5, pad: 2 },
    { id: 'pr_wagon_covered', x: -170, z: -345, rotY: 1.7, pad: 2 },
  ],
  walls: [],
  fences: [],
  blocks: BLOCKS,

  trees: [
    // The longleaf pines of the corridor: a high canopy over open sand (the front stays clear: see
    // `greens`).
    {
      seed: 'longleaf',
      species: ['tree_pine_a', 'tree_pine_b'],
      count: 260,
      cx: -30,
      cz: 0,
      rx: 200,
      rz: 440,
      clearance: 7,
      scale: [1, 1.5],
      trunk: 0.4,
    },
    // Gum and cypress stand-ins in the swamps, west and east of the corridor.
    {
      seed: 'swamp-west',
      species: ['tree_elm_a', 'tree_oak_b', 'tree_elm_b'],
      count: 70,
      cx: -350,
      cz: 0,
      rx: 110,
      rz: 440,
      clearance: 3,
      scale: [0.8, 1.2],
    },
    {
      seed: 'swamp-east',
      species: ['tree_elm_a', 'tree_oak_b', 'tree_elm_b'],
      count: 70,
      cx: 330,
      cz: 0,
      rx: 140,
      rz: 440,
      clearance: 3,
      scale: [0.8, 1.2],
    },
  ],

  props: [
    // The baggage wagons and the hospital wagon at the north edge (script: (-140, -330) and
    // (-170, -345)); barrels on one, blanket rolls on the road.
    { kind: 'barrel', x: -134, z: -334 },
    { kind: 'barrel', x: -176, z: -338 },
    { kind: 'bundle', x: -158, z: -310 },
    { kind: 'bundle', x: -144, z: -352, rotY: 1 },
  ],

  pads: [
    // The spawn column, the halt, the rally and the road itself are level.
    { x: -150, z: -270, r: 12, blend: 12 },
    { x: -150, z: -200, r: 12, blend: 12 },
    { x: -170, z: -285, r: 16, blend: 12 },
    ...padsAlong(ROAD.slice(0, 4), 4, 6, 7),
  ],

  roads: [{ points: ROAD, width: 6 }],

  // The open sand the two lines stand on (z -30 to 200); the pines open out round it.
  clear: [{ x: -150, z: -270, r: 16 }],
  greens: [[v(-175, -30), v(130, -30), v(130, 200), v(-175, 200)]],
};
