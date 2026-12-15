import {
  keepClearOf,
  padsAlong,
  ribbonRing,
  type LandmarkPlacement,
  type LevelLayout,
  type Point,
} from '../layout';

/**
 * Monmouth, the Delaware crop m4 (location set 7), 900 x 900 m, origin at the crop centre. M19's
 * one map, west to east: the spring and the pines, Perrine's ridge with the gun line, the West
 * Morass and its wooden bridge, the rise where Washington met Lee, the Hedgerow. Every number is a
 * blockout value from the M19 script's map table (section 1.1, all G; the distances are folded
 * and invented, the script says so). Nothing here claims a surveyed position.
 *
 * PLACEHOLDER KIT: location set 7 (`set-07-delaware`) is not built, so this layout borrows from the
 * Lexington and frontier kits (farmhouses, rail fences, apple and oak trees, the plank bridge).
 * Art needs for the real set: a summer foliage kit and a hedgerow, a wagon, a tent for the aid
 * station, a cornfield. The three six-pounders are the art prop `pr_gun_6pdr` (set-11-props), set
 * 4 to 5 m east of each crew's centre so the crew stands at the trail and the muzzle points east
 * over the fence line; the gun drill (E-19) works the piece (docs/research/gun-drill-spec.md).
 *
 * THE LEVEL-SIDE LIMIT (`z-front-of-guns`): an invisible block runs along x = -186 across the whole
 * window, east of the guns, with an open gap where the retreat path crosses it (z -18 to -2: the
 * script's `p-retreat` and `p-fall-back` walk through the guns' line, and NPCs share the physics
 * world with the player). The player can walk through that gap too; a player-only gate would close
 * it (engine need: collision filter or a gate the mission can open). Fence runs mark the line over
 * the script's 200 m (z -90 to 110), trees close it beyond.
 *
 * Fronts face +Z (south) at rotY 0. A rotation of r turns the front to (sin r, cos r).
 */
const v = (x: number, z: number): Point => ({ x, z });

/** The West Morass: wet ground along x = -110 (zone box -150 to -70, 420 m); the channel is 16 m. */
const MORASS: readonly Point[] = [
  v(-106, -225),
  v(-112, -150),
  v(-108, -70),
  v(-110, -10),
  v(-112, 70),
  v(-106, 150),
  v(-110, 225),
];
/** The road from the east to the bridge, and the road on west over the ridge to the pines. */
const ROAD_EAST: readonly Point[] = [
  v(240, -22),
  v(105, -32),
  v(-10, -29),
  v(-70, -14),
  v(-96, -10),
];
const ROAD_WEST: readonly Point[] = [v(-124, -10), v(-200, -10), v(-300, -12), v(-390, -25)];
const PINE_TRACK: readonly Point[] = [v(-266, -5), v(-300, 10), v(-345, 15)];

/** The block's gap (the retreat crosses here). */
const GAP: readonly [number, number] = [-18, -2];
const BLOCK_X = -186;

const FIXED: LandmarkPlacement[] = [
  // The bridge, over the morass channel (script `z-bridge`, box (-110, -10), 30 by 8; the kit's
  // plank bridge is 18 m, so the channel is 16 m wide and its wet margins carry the rest).
  {
    id: 'bridge_north_bridge',
    x: -110,
    z: -10,
    rotY: 0,
    bank: true,
    collide: false,
    walk: [{ c: [0, -0.1, 0], h: [9, 0.15, 2.2] }],
  },
  // The Parsonage on the northern edge and the Tennent Meeting House (backdrop, G).
  { id: 'bldg_farmhouse_saltbox', x: 170, z: -330, rotY: -0.4, pad: 9 },
  { id: 'bldg_outbuilding_thatch', x: 188, z: -318, rotY: 0.3, pad: 5 },
  { id: 'bldg_meetinghouse', x: -40, z: -372, rotY: 0.2, pad: 12 },
  // The Sutphin farm by the cider orchard (backdrop) and a farm on the south edge.
  { id: 'bldg_farmhouse_cape', x: 305, z: 130, rotY: -1.3, pad: 9 },
  { id: 'bldg_barn', x: 330, z: 140, rotY: 0.2, pad: 9 },
  { id: 'bldg_farmhouse_saltbox', x: 150, z: 380, rotY: 0.1, pad: 9 },
  { id: 'bldg_barn', x: 176, z: 392, rotY: 1.5, pad: 9 },
];

/** The cornfield (box (230, 200), 140 by 120): the frontier grain tile, backdrop, no collision. */
const CORN: LandmarkPlacement[] = [];
for (let z = 150; z <= 250; z += 25) {
  for (let x = 180; x <= 280; x += 25) {
    CORN.push({
      id: 'fr_crop_grain',
      x,
      z,
      rotY: ((x + z) % 4) * (Math.PI / 2),
      collide: false,
      pad: 0,
    });
  }
}

const KEEP_OFF = { lines: [ROAD_EAST, ROAD_WEST, PINE_TRACK, MORASS] };
const SCATTERED = keepClearOf(
  [
    { id: 'bldg_outbuilding_thatch', x: -330, z: 180, rotY: 0.4, pad: 5 },
    { id: 'bldg_outbuilding_thatch', x: -310, z: -170, rotY: -0.3, pad: 5 },
    { id: 'bldg_farmhouse_cape', x: 40, z: 190, rotY: 0.1, pad: 9 },
  ],
  { ...KEEP_OFF, existing: FIXED },
  14,
  12,
);

// The three guns of the script (crews `g-crew1` at (-224, 15), `g-crew2` at (-223, -45) and
// `g-crew3` at (-220, 75)). The prop's muzzle points to +Z at rotY 0, so rotY PI/2 faces east.
const GUNS: LandmarkPlacement[] = [
  { id: 'pr_gun_6pdr', x: -219, z: 15, rotY: Math.PI / 2, pad: 4 },
  { id: 'pr_gun_6pdr', x: -218, z: -45, rotY: Math.PI / 2 + 0.06, pad: 4 },
  { id: 'pr_gun_6pdr', x: -215, z: 75, rotY: Math.PI / 2 - 0.05, pad: 4 },
];

export const MONMOUTH_M19: LevelLayout = {
  beds: [{ sound: 'snd-woods-day' }],
  terrain: 'set-07-delaware-m4',
  packs: ['set-07-delaware', 'set-05-lexington', 'set-03-frontier', 'set-11-props'],
  relief: 0.22,
  seed: 'terrain-delaware-m4',
  water: { level: 0.5 },

  basins: [
    {
      // The morass: a channel with broad wet margins (a long shelf and a gentle bank).
      polygon: ribbonRing(MORASS, 8),
      depth: 1.0,
      shelf: 12,
      bank: 24,
    },
  ],
  knolls: [
    // Perrine's ridge, crest at x = -222, three swells along the gun line.
    { x: -225, z: -70, r: 85, height: 9 },
    { x: -225, z: 10, r: 85, height: 10 },
    { x: -225, z: 85, r: 85, height: 9 },
    // The rise where Washington met Lee, and Comb's Hill (backdrop, 330 m south).
    { x: -10, z: -30, r: 40, height: 3 },
    { x: -70, z: 320, r: 70, height: 13 },
  ],

  landmarks: [...FIXED, ...GUNS, ...SCATTERED, ...CORN],

  walls: [],
  fences: [
    // The line in front of the guns over the script's 200 m (z -90 to 110), open at the gap.
    {
      ids: ['fence_split_rail_a', 'fence_split_rail_b'],
      points: [v(BLOCK_X + 2, -92), v(BLOCK_X + 2, GAP[0])],
    },
    {
      ids: ['fence_split_rail_b', 'fence_split_rail_a'],
      points: [v(BLOCK_X + 2, GAP[1]), v(BLOCK_X + 2, 112)],
    },
    // The Hedgerow's rail fences, east of the rise (zone box (105, -30), 14 by 200; backdrop).
    {
      ids: ['fence_split_rail_a', 'fence_split_rail_b'],
      points: [v(98, -128), v(98, -34)],
    },
    {
      ids: ['fence_split_rail_b', 'fence_split_rail_a'],
      points: [v(112, -128), v(112, -34)],
    },
    {
      ids: ['fence_split_rail_a', 'fence_split_rail_b'],
      points: [v(98, -26), v(98, 70)],
    },
    {
      ids: ['fence_split_rail_b', 'fence_split_rail_a'],
      points: [v(112, -26), v(112, 70)],
    },
  ],

  blocks: [
    // North of the gap and south of it: the whole window west of the guns is the player's.
    { points: [v(BLOCK_X, -445), v(BLOCK_X, GAP[0])], half: 1.2, height: 6 },
    { points: [v(BLOCK_X, GAP[1]), v(BLOCK_X, 445)], half: 1.2, height: 6 },
    // The gap itself: NPCs retreat through it, the player is held back (playerOnly).
    { points: [v(BLOCK_X, GAP[0]), v(BLOCK_X, GAP[1])], half: 1.2, height: 6, playerOnly: true },
  ],

  trees: [
    // The pine woods behind the ridge (box (-380, -60), 120 by 260), the stragglers' shade.
    {
      seed: 'pines',
      species: ['tree_pine_a', 'tree_pine_b', 'tree_oak_a'],
      count: 150,
      cx: -380,
      cz: -40,
      rx: 70,
      rz: 150,
      hole: { rx: 26, rz: 26 },
      clearance: 7,
      scale: [0.9, 1.4],
      trunk: 0.4,
    },
    // Woodlots west of the ridge, round the spawn.
    {
      seed: 'west-woods',
      species: ['tree_oak_a', 'tree_oak_b', 'tree_pine_a', 'tree_elm_a'],
      count: 110,
      cx: -300,
      cz: 0,
      rx: 150,
      rz: 430,
      hole: { rx: 100, rz: 150 },
      clearance: 8,
      scale: [0.85, 1.3],
      trunk: 0.4,
    },
    // The tree line that closes the block beyond the fences (z beyond +-110).
    {
      seed: 'block-line-north',
      species: ['tree_oak_a', 'tree_oak_b', 'tree_pine_a'],
      count: 60,
      cx: BLOCK_X,
      cz: -290,
      rx: 9,
      rz: 180,
      clearance: 2,
      scale: [1, 1.4],
    },
    {
      seed: 'block-line-south',
      species: ['tree_oak_a', 'tree_oak_b', 'tree_pine_a'],
      count: 60,
      cx: BLOCK_X,
      cz: 300,
      rx: 9,
      rz: 190,
      clearance: 2,
      scale: [1, 1.4],
    },
    // The morass margins: willows and elms.
    {
      seed: 'morass-trees',
      species: ['tree_elm_a', 'tree_elm_b', 'tree_oak_b'],
      count: 60,
      cx: -110,
      cz: 0,
      rx: 38,
      rz: 220,
      hole: { rx: 14, rz: 215 },
      clearance: 6,
    },
    // The Hedgerow's trees: a ragged line along x = 105.
    {
      seed: 'hedgerow',
      species: ['tree_apple_a', 'tree_apple_b', 'tree_elm_b'],
      count: 36,
      cx: 105,
      cz: -30,
      rx: 4,
      rz: 100,
      clearance: 1,
      scale: [0.8, 1.1],
    },
    // The orchards: the Parsonage's (170, -330) and the Sutphin cider orchard (300, 90).
    {
      seed: 'parsonage-orchard',
      species: ['tree_apple_a', 'tree_apple_b'],
      count: 24,
      cx: 170,
      cz: -330,
      rx: 45,
      rz: 45,
      hole: { rx: 14, rz: 14 },
      clearance: 5,
      scale: [0.8, 1.05],
      trunk: 0.25,
    },
    {
      seed: 'sutphin-orchard',
      species: ['tree_apple_a', 'tree_apple_b'],
      count: 24,
      cx: 300,
      cz: 90,
      rx: 45,
      rz: 45,
      clearance: 5,
      scale: [0.8, 1.05],
      trunk: 0.25,
    },
    // Field trees east of the rise and the far woods round the window.
    {
      seed: 'field-trees',
      species: ['tree_oak_a', 'tree_oak_b', 'tree_elm_a'],
      count: 40,
      cx: 100,
      cz: 0,
      rx: 330,
      rz: 400,
      hole: { rx: 160, rz: 100 },
      clearance: 8,
      trunk: 0.5,
    },
  ],

  props: [
    // The spring behind the ridge (zone `z-spring`, `z-start`): a trough to fill from.
    { kind: 'trough', x: -268, z: -6, rotY: 0.4 },
    // The ammunition wagons (`z-wagons`) are carts; the wounded lie on bundles of blankets
    // (`z-wounded-lay`); the aid station has a bench and barrels (`z-aid`).
    { kind: 'cart', x: -262, z: 62, rotY: 1.6 },
    { kind: 'cart', x: -270, z: 71, rotY: 1.4 },
    { kind: 'bundle', x: -262, z: 25 },
    { kind: 'bundle', x: -258, z: 29, rotY: 1 },
    { kind: 'bundle', x: -266, z: 29, rotY: 2 },
    { kind: 'bench', x: -275, z: -40, rotY: 1.57 },
    { kind: 'barrel', x: -280, z: -34 },
    { kind: 'barrel', x: -281, z: -46 },
  ],

  pads: [
    // The spring and the gun crews' ground, the bridge ends and the road beside them are level.
    { x: -266, z: -10, r: 10, blend: 12 },
    { x: -222, z: 15, r: 7, blend: 8 },
    { x: -221, z: -45, r: 7, blend: 8 },
    { x: -220, z: 75, r: 7, blend: 8 },
    { x: -126, z: -10, r: 5, blend: 5 },
    { x: -94, z: -10, r: 5, blend: 5 },
    ...padsAlong([v(-124, -10), v(-200, -10)], 4, 6, 8),
  ],

  roads: [
    { points: ROAD_EAST, width: 6 },
    { points: ROAD_WEST, width: 6 },
    { points: PINE_TRACK, width: 3 },
  ],

  clear: [
    { x: -222, z: 15, r: 12 },
    { x: -221, z: -45, r: 12 },
    { x: -220, z: 75, r: 12 },
    { x: -10, z: -30, r: 24 },
  ],
  greens: [],
};
