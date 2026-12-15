import type { Knoll, LevelLayout, Point, PropPlacement } from '../layout';

/**
 * The Cowpens, the Carolinas crop m2 (location set 9), 950 x 950 m, origin at the crop centre.
 * M22's one map: a grazed pasture of widely spaced oak and hickory with no underbrush, the Green
 * River Road running along the fight's axis, two shallow crests with a hollow behind the second,
 * the camp in a swale on the American side. Every number is a blockout value from the M22 script's
 * map table (section 1.1, all G; the British approach is folded from about 400 yards to 250 m).
 * Nothing here claims a surveyed position; the park's lidar is not opened.
 *
 * The map turns the axis onto the diagonal: the road runs along x = z (the Continental line at
 * (-105, -105), the skirmish screen at (55, 55), Tarleton at (225, 225)). The American side is the
 * north-west, the British come from the south-east.
 *
 * PLACEHOLDER KIT: set 9 is built but holds no trees, so the trees are the Lexington and Saratoga oaks (the
 * script wants bare January hardwoods with the evergreens kept; the leaf-off look is art to do).
 * There is no building at the Cowpens in any source opened, so there is none here. Art needs:
 * bare oak and hickory, a grazed-grass ground, a cattle trampled road.
 */
const v = (x: number, z: number): Point => ({ x, z });

/** The Green River Road, the axis of the field, north-west to south-east along the diagonal. */
const ROAD: readonly Point[] = [v(-420, -420), v(-200, -200), v(0, 0), v(200, 200), v(420, 420)];

/** A low crest across the road: a chain of round rises, perpendicular to the diagonal. */
function crest(cx: number, cz: number, half: number, height: number, r = 46): Knoll[] {
  const out: Knoll[] = [];
  const ux = Math.SQRT1_2;
  const uz = -Math.SQRT1_2;
  for (let t = -half; t <= half; t += 15) {
    out.push({ x: Math.round(cx + ux * t), z: Math.round(cz + uz * t), r, height });
  }
  return out;
}

/** The mess fires and the blanket rolls of the camp in the swale (script `m-fire`, `z-start`). */
const CAMP: readonly PropPlacement[] = [
  { kind: 'brazier', x: -210, z: -175 },
  { kind: 'brazier', x: -224, z: -166 },
  { kind: 'brazier', x: -196, z: -186 },
  { kind: 'bundle', x: -206, z: -168, rotY: 0.5 },
  { kind: 'bundle', x: -214, z: -182, rotY: 1.7 },
  { kind: 'bundle', x: -228, z: -176, rotY: 0.2 },
  { kind: 'bundle', x: -198, z: -176, rotY: 2.4 },
  { kind: 'barrel', x: -232, z: -158 },
  { kind: 'barrel', x: -235, z: -154 },
];

export const COWPENS_M22: LevelLayout = {
  beds: [{ sound: 'snd-camp-night' }],
  terrain: 'set-09-carolinas-m2',
  packs: ['set-09-carolinas', 'set-11-props', 'set-08-saratoga', 'set-05-lexington'],
  relief: 0.14,
  seed: 'terrain-carolinas-m2',
  // January in the Carolinas: grazed, dead grass and no snow.
  ground: { dormant: 0.85, snow: 0 },

  knolls: [
    // The first ("military") crest, where the Continentals stand, and the second ("geographical")
    // crest about 50 paces behind it with the hollow behind that.
    ...crest(-105, -105, 90, 0.95),
    ...crest(-142, -142, 70, 0.8),
    // The two small hills either side of the camp's swale.
    { x: -280, z: -95, r: 80, height: 3.2 },
    { x: -150, z: -270, r: 70, height: 3 },
    // The gentle rise the militia line stands on.
    { x: -40, z: 25, r: 60, height: 1.6 },
  ],

  // The two British grasshopper guns in front of the forming line (`g-bguns`, map (150, 150)),
  // muzzles toward the militia on the rise at (-40, 25). The prop is the 6-pounder: there is no
  // 3-pounder art yet.
  landmarks: [
    { id: 'pr_gun_6pdr', x: 154, z: 144, rotY: -2.153, pad: 4 },
    { id: 'pr_gun_6pdr', x: 146, z: 156, rotY: -2.153, pad: 4 },
  ],
  walls: [],
  fences: [],

  trees: [
    // The horses are "tied to trees" closer to the rear of the battle line (`m-horses`).
    {
      seed: 'horse-trees',
      species: ['tree_wi_oak_a', 'tree_wi_oak_b'],
      count: 7,
      cx: -222,
      cz: -118,
      rx: 22,
      rz: 22,
      clearance: 4,
      scale: [0.95, 1.2],
      trunk: 0.5,
    },
    // Widely spaced oak and hickory over the pasture, none on the road or in the fight's band.
    {
      seed: 'pasture-trees',
      species: ['tree_wi_oak_a', 'tree_wi_oak_b'],
      count: 150,
      cx: 0,
      cz: 0,
      rx: 460,
      rz: 460,
      clearance: 14,
      scale: [0.9, 1.3],
      trunk: 0.5,
    },
    // The evergreens kept in January, at the rim of the window.
    {
      seed: 'rim-pines',
      species: ['tree_pine_a', 'tree_pine_b', 'tree_sa_pine_a'],
      count: 60,
      cx: 0,
      cz: 0,
      rx: 465,
      rz: 465,
      hole: { rx: 380, rz: 380 },
      clearance: 10,
      trunk: 0.4,
    },
  ],

  props: [...CAMP],

  pads: [
    // The camp's ground and the militia's line are level enough to stand a company on.
    { x: -200, z: -165, r: 22, blend: 22 },
    { x: -40, z: 25, r: 40, blend: 30 },
  ],

  roads: [{ points: ROAD, width: 6 }],

  // The fight's band along the diagonal stays open pasture, 150 m wide, trees thinly kept off it.
  clear: [-300, -200, -100, 0, 100, 200, 300].map((c) => ({ x: c + 20, z: c + 20, r: 70 })),
  greens: [],
};
