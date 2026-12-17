import type { LandmarkPlacement, LevelLayout, Point } from '../layout';

/**
 * Lexington, the M2 crop (location set 5), 1030 x 890 m, origin at the crop centre. Used by M11
 * The Green (and M10's second stage, which shares the crop). Every number is a blockout value
 * from the M11 script's landmark table (section 2, all layout G until checked against
 * Doolittle's plate and the Lexington Historical Society survey); the unsourced extras are
 * labelled below. Nothing here claims a surveyed position.
 *
 * Fronts face +Z (south) at rotY 0. A rotation of r turns the front to (sin r, cos r) on the
 * map. Buckman Tavern's door looks toward the Green.
 */
const v = (x: number, z: number): Point => ({ x, z });

/** Field boulders beside the walls and in the pasture corners (set-11-props), blockout spots. */
const BOULDERS: readonly LandmarkPlacement[] = [
  { id: 'rk_boulder_a', x: 60, z: -70, rotY: 0.4, pad: 1 },
  { id: 'rk_cluster', x: -40, z: 40, rotY: 2.1, pad: 1 },
  { id: 'rk_boulder_b', x: 300, z: -40, rotY: 1.0, pad: 1 },
];

export const LEXINGTON_M2: LevelLayout = {
  terrain: 'set-05-lexington-m2',
  packs: ['set-05-lexington', 'set-11-props'],
  // Lexington Green is nearly level; the farmland around it rolls gently. The procedural test map
  // has about 25 m of relief and a stream valley, so a quarter of it, with the Green levelled.
  relief: 0.22,
  seed: 'terrain-lexington-m2',
  // Before dawn: crickets and one far bird, no daytime chorus.
  beds: [{ sound: 'snd-woods-evening' }],

  landmarks: [
    ...BOULDERS,
    // Script: Buckman Tavern across Bedford Street from the Green, about 60 m (MG 3.3); about
    // forty men waited here. Exterior and forecourt only; a lit window or several (intro shot 4).
    { id: 'lm_buckman_tavern', x: 150, z: -72, rotY: -0.55, lit: true, pad: 16 },
    // Script: the 1775 meetinghouse on the south side of the Green (30, 45 in the table; 2 m north here so
    // its front steps clear the west road, which the script's own path crosses at z 53).
    { id: 'lm_lexington_meetinghouse', x: 30, z: 43, rotY: 0, pad: 13 },
    // Script: back-lot houses (A1 `rouse`), circle (30, -105) r 14. Two houses, G.
    { id: 'bldg_farmhouse_cape', x: 16, z: -108, rotY: 0.25, pad: 9 },
    { id: 'bldg_farmhouse_saltbox', x: 46, z: -103, rotY: -0.2, pad: 9 },
    // Script: the player's house, circle (-190, 66) r 12, a what-if cutscene only. A cape with a barn.
    { id: 'bldg_farmhouse_cape', x: -196, z: 56, rotY: 0.35, pad: 9 },
    { id: 'bldg_barn', x: -224, z: 48, rotY: 1.35, pad: 9 },
    // Script: the Hancock-Clarke House is about 0.4 km north-east (MG 3.3), a distant roofline.
    { id: 'lm_hancock_clarke_house', x: 300, z: -280, rotY: -0.45, pad: 12 },
    // Extras, G: farms along the roads so the country reads as lived in. No claim about owners.
    { id: 'lm_farmhouse_ell', x: -118, z: -78, rotY: 0.1, pad: 11 },
    { id: 'bldg_farmhouse_saltbox', x: 262, z: 96, rotY: -0.35, pad: 9 },
    { id: 'bldg_outbuilding_thatch', x: 280, z: 104, rotY: -0.35, pad: 5 },
    { id: 'bldg_farmhouse_cape', x: -310, z: 104, rotY: 0.05, pad: 9 },
    { id: 'bldg_outbuilding_thatch', x: -292, z: 110, rotY: 0.3, pad: 5 },
  ],

  // Script: stone walls where the light infantry pursued the militia. North wall circle
  // (60, -48) r 16 and west wall circle (-22, 28) r 14, both inside zones of the script.
  walls: [
    { ids: ['wall_stone_a', 'wall_stone_b', 'wall_stone_c'], points: [v(14, -58), v(100, -30)] },
    {
      ids: ['wall_stone_b', 'wall_stone_c', 'wall_stone_a'],
      points: [v(-28, 58), v(-21, 28), v(-14, -6)],
    },
  ],

  // Post-and-rail fences: both sides of the east road beyond the sight zone, and the back-lot yard.
  fences: [
    {
      ids: ['fence_split_rail_a', 'fence_split_rail_b'],
      points: [v(330, 52), v(235, 49), v(190, 41), v(152, 32)],
    },
    {
      ids: ['fence_split_rail_b', 'fence_split_rail_a'],
      points: [v(330, 26), v(235, 25), v(192, 18)],
    },
    {
      ids: ['fence_split_rail_a', 'fence_split_rail_b'],
      points: [v(62, -90), v(64, -128), v(-4, -128), v(-6, -90)],
    },
  ],

  trees: [
    // Elms around the common (the Doolittle plates show trees; leaf state is the script's remark).
    {
      seed: 'elms',
      species: ['tree_elm_a', 'tree_elm_b'],
      count: 12,
      cx: 45,
      cz: 9,
      rx: 100,
      rz: 82,
      hole: { rx: 66, rz: 52 },
      clearance: 6,
      trunk: 0.45,
    },
    // Apple orchards beside two farms.
    {
      seed: 'orchard-west',
      species: ['tree_apple_a', 'tree_apple_b'],
      count: 16,
      cx: -150,
      cz: -118,
      rx: 42,
      rz: 30,
      clearance: 4,
      scale: [0.8, 1.05],
      trunk: 0.25,
    },
    {
      seed: 'orchard-east',
      species: ['tree_apple_a', 'tree_apple_b'],
      count: 12,
      cx: 250,
      cz: 130,
      rx: 34,
      rz: 22,
      clearance: 4,
      scale: [0.8, 1.05],
      trunk: 0.25,
    },
    // Hedgerow oaks and elms standing alone in the fields.
    {
      seed: 'field-trees',
      species: ['tree_oak_a', 'tree_oak_b', 'tree_elm_a', 'tree_elm_b'],
      count: 46,
      cx: 0,
      cz: 0,
      rx: 470,
      rz: 400,
      hole: { rx: 120, rz: 100 },
      clearance: 7,
      trunk: 0.5,
    },
    // Woodlots toward the edges of the crop.
    {
      seed: 'woodlot',
      species: ['tree_oak_a', 'tree_oak_b', 'tree_pine_a', 'tree_pine_b', 'tree_elm_a'],
      count: 300,
      cx: 0,
      cz: 0,
      rx: 505,
      rz: 435,
      hole: { rx: 300, rz: 250 },
      clearance: 8,
      scale: [0.85, 1.3],
      trunk: 0.4,
    },
  ],

  props: [
    // The muster ground at the tavern (script intro shots 2 and 3): a bench by the door with
    // the company roll on it, a horse trough, a barrel. Placeholders until the mission-unique
    // pack has the real ones. The brazier there is the tavern model's own.
    { kind: 'bench', x: 150, z: -60, rotY: -0.55 },
    {
      kind: 'roll',
      x: 150,
      z: -60,
      rotY: -0.55,
      marker: 'm-roll',
      prompt: 'Take the company roll',
    },
    { kind: 'trough', x: 158, z: -55, rotY: -0.55 },
    { kind: 'barrel', x: 154, z: -77, rotY: 0 },
    // The musket dropped on the Green (script marker m-musket, shown after the shot).
    {
      kind: 'musket',
      x: 40,
      z: -9,
      rotY: 0.9,
      marker: 'm-musket',
      prompt: 'Take the dropped musket',
    },
  ],

  pads: [
    // The Green: one levelled common, blended into the fields.
    { x: 45, z: 9, r: 52, blend: 38 },
    { x: 150, z: -64, r: 18, blend: 14 },
  ],

  roads: [
    { path: 'p-bay-road-east', width: 5 },
    { path: 'p-bay-road-west', width: 5 },
  ],

  // The common itself keeps trees off, like the muster ground.
  clear: [{ x: 148, z: -62, r: 24 }],
  greens: [[v(5, -55), v(130, -12), v(70, 68), v(-25, 35)]],
};
