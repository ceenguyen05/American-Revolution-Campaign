import type { LandmarkPlacement, LevelLayout, Point, Run } from '../layout';
import { padsAlong } from '../layout';

/**
 * Bemis Heights, the Saratoga crop (location set 8), 800 x 1150 m, origin at the crop centre.
 * M17's one map: the wooded American hill in the south-west, the Barber wheatfields in the south,
 * the Balcarres works in the middle, the Breymann redoubt in the north. Every number is a
 * blockout value from the M17 script's map table (section 1.1, all G; the distances are folded and
 * the Breymann wall is about 60 m where the Park Service gives about 300 yards). Nothing here
 * claims a surveyed position.
 *
 * Placeholders (listed for the art lead): the wheat is the set's two crop tiles on a coarse grid
 * (the script's standing and trampled wheat are mission-unique art), the Breymann wall and the
 * Balcarres works are the set's breastwork pieces, and the tents have no kit yet. The four guns are
 * the common props' 6-pounder (the British field pieces were lighter and the Brunswick ones the
 * same size; no other gun art exists).
 *
 * Fronts face +Z (south) at rotY 0. A rotation of r turns the front to (sin r, cos r).
 */
const v = (x: number, z: number): Point => ({ x, z });

/** The road between the two Barber fields, east to west (script: "the road runs between them"). */
const FIELD_ROAD: readonly Point[] = [v(-340, 240), v(-120, 236), v(60, 232), v(300, 226)];
/** The way north from the hill, past the redoubt hill, to the Breymann wall (`p-arnold`'s line). */
const NORTH_ROAD: readonly Point[] = [
  v(-215, 300),
  v(-185, 170),
  v(-165, 20),
  v(-150, -150),
  v(-150, -320),
  v(-110, -380),
  v(-90, -420),
];

/** The wheat as a coarse grid of the set's two crop tiles, collision off (the player walks through). */
function wheat(cx: number, cz: number, w: number, d: number, step: number): LandmarkPlacement[] {
  const out: LandmarkPlacement[] = [];
  let n = 0;
  for (let z = cz - d / 2 + step / 2; z < cz + d / 2; z += step) {
    for (let x = cx - w / 2 + step / 2; x < cx + w / 2; x += step) {
      out.push({
        id: n % 3 === 2 ? 'sa_crop_wheat_b' : 'sa_crop_wheat_a',
        x: Math.round(x),
        z: Math.round(z),
        rotY: (n % 4) * (Math.PI / 2),
        collide: false,
        pad: 0,
      });
      n++;
    }
  }
  return out;
}

const FIXED: LandmarkPlacement[] = [
  // The Neilson house, an off-map backdrop at the south-east corner (script: stands today).
  { id: 'sa_neilson_house', x: 335, z: 520, rotY: -0.5, pad: 10 },
  { id: 'sa_barn', x: 362, z: 548, rotY: 0.3, pad: 10 },
  { id: 'sa_outbuilding', x: 316, z: 548, rotY: 0.2, pad: 5 },
  // The two Canadian militia cabins beside the Breymann redoubt.
  { id: 'sa_log_cabin', x: -130, z: -440, rotY: 0.2, pad: 6 },
  { id: 'sa_log_cabin', x: -125, z: -412, rotY: -0.3, pad: 6 },
  // Fields' farm buildings in the south-east, behind the British line.
  { id: 'sa_outbuilding', x: 150, z: 330, rotY: 0.1, pad: 5 },
];

/**
 * The field guns (art prop `pr_gun_6pdr`; the muzzle is toward +Z at rotY 0). The British pair in
 * the wheat (script: two of the ten guns, `g-brit-guns` at (30, 240)) faces the American woods to
 * the west; the Breymann pair stands just south of the log wall, muzzles to the hill. Each pair
 * is 14 to 16 m apart, the crews' ground flat (`pad`).
 */
const GUNS: LandmarkPlacement[] = [
  { id: 'pr_gun_6pdr', x: 30, z: 233, rotY: -Math.PI / 2 + 0.04, pad: 4 },
  { id: 'pr_gun_6pdr', x: 30, z: 247, rotY: -Math.PI / 2 - 0.03, pad: 4 },
  { id: 'pr_gun_6pdr', x: -68, z: -423, rotY: 0.03, pad: 4 },
  { id: 'pr_gun_6pdr', x: -52, z: -423, rotY: -0.04, pad: 4 },
];

const WHEAT: LandmarkPlacement[] = [
  // F1 (-10, 290) and F2 (-10, 180), each 140 by 100.
  ...wheat(-10, 290, 140, 100, 24),
  ...wheat(-10, 180, 140, 100, 24),
];

/** The Balcarres redoubt at (70, 0): an enclosed work of about 44 by 34 m, a gap on the south side. */
const BALCARRES: Run = {
  ids: ['sa_breastwork_a', 'sa_breastwork_b'],
  points: [v(60, 17), v(48, 17), v(48, -17), v(92, -17), v(92, 17), v(80, 17)],
};
/** The light infantry redoubt beside it. */
const LIGHT_WORK: Run = {
  ids: ['sa_breastwork_b', 'sa_breastwork_a'],
  points: [v(112, 20), v(112, -8), v(140, -8), v(140, 20)],
};
/** The Breymann wall, `z-redoubt`: from (-90, -430) to (-30, -430), facing south (no earth outside). */
const BREYMANN: Run = {
  ids: ['sa_breastwork_a', 'sa_breastwork_b'],
  points: [v(-91, -430), v(-30, -430), v(-30, -462)],
};

export const BEMIS_HEIGHTS_M17: LevelLayout = {
  beds: [{ sound: 'snd-wheat-rustle' }, { sound: 'snd-woods-day' }],
  terrain: 'set-08-saratoga-m1',
  packs: ['set-08-saratoga', 'set-11-props'],
  relief: 0.3,
  seed: 'terrain-saratoga-m1',

  knolls: [
    // The American hill in the woods (script: "a wooded rise", G), the Balcarres ridge, the
    // Breymann hill, and the rise in front of the redoubt where Learned's men form.
    { x: -235, z: 335, r: 90, height: 8 },
    { x: 70, z: 0, r: 120, height: 11 },
    { x: -60, z: -440, r: 75, height: 6 },
    { x: -90, z: -330, r: 55, height: 4 },
  ],

  landmarks: [...FIXED, ...GUNS, ...WHEAT],

  walls: [],
  fences: [
    // The rail at the woods edge: the one rest the player has (`z-edge`, x -125, z 160 to 320),
    // open at both ends and in the middle so the company can pass.
    { ids: ['sa_rail_fence_a', 'sa_rail_fence_b'], points: [v(-112, 164), v(-112, 222)] },
    { ids: ['sa_rail_fence_b', 'sa_rail_fence_a'], points: [v(-112, 258), v(-112, 318)] },
    // The yard fence of the Neilson house.
    {
      ids: ['sa_post_rail'],
      points: [v(300, 500), v(300, 570), v(372, 574)],
    },
    // The works are breastwork runs filed as fences: instanced, with a 1.2 m collider per piece, so
    // neither is enterable except by the gaps (Balcarres south side, the Breymann open left flank).
    BALCARRES,
    LIGHT_WORK,
    BREYMANN,
  ],

  trees: [
    // The woods round the American hill (the start circle is kept clear by the zones).
    {
      seed: 'hill-woods',
      species: ['tree_sa_oak_a', 'tree_sa_maple_a', 'tree_sa_maple_b', 'tree_sa_pine_a'],
      count: 150,
      cx: -270,
      cz: 300,
      rx: 150,
      rz: 160,
      hole: { rx: 55, rz: 45 },
      clearance: 7,
      scale: [0.85, 1.3],
      trunk: 0.4,
    },
    // The woods between the fields and the redoubt hill, west of the north road.
    {
      seed: 'mid-woods',
      species: ['tree_sa_oak_a', 'tree_sa_maple_a', 'tree_sa_pine_a'],
      count: 140,
      cx: -270,
      cz: -60,
      rx: 130,
      rz: 330,
      clearance: 8,
      trunk: 0.4,
    },
    // The woods east of the Balcarres ridge, off the playable strip.
    {
      seed: 'east-woods',
      species: ['tree_sa_oak_a', 'tree_sa_maple_b', 'tree_sa_pine_a'],
      count: 110,
      cx: 270,
      cz: -40,
      rx: 120,
      rz: 420,
      hole: { rx: 40, rz: 60 },
      clearance: 8,
      trunk: 0.4,
    },
    // The woods behind the Breymann redoubt, where the Germans fled (`z-woods-back`).
    {
      seed: 'north-woods',
      species: ['tree_sa_oak_a', 'tree_sa_maple_a', 'tree_sa_maple_b', 'tree_sa_pine_a'],
      count: 120,
      cx: -40,
      cz: -520,
      rx: 330,
      rz: 90,
      hole: { rx: 70, rz: 28 },
      clearance: 7,
      trunk: 0.4,
    },
    // A few field trees along the road between the Balcarres ridge and the fields.
    {
      seed: 'field-trees',
      species: ['tree_sa_oak_a', 'tree_sa_maple_a'],
      count: 24,
      cx: 70,
      cz: 110,
      rx: 190,
      rz: 110,
      hole: { rx: 80, rz: 40 },
      clearance: 8,
      trunk: 0.4,
    },
  ],

  props: [],

  pads: [
    // The start, the redoubt hill, the inside of the Breymann work and the Balcarres works.
    { x: -230, z: 330, r: 14, blend: 18 },
    { x: -90, z: -330, r: 16, blend: 14 },
    { x: -60, z: -455, r: 18, blend: 12 },
    { x: 70, z: 0, r: 26, blend: 20 },
    ...padsAlong([v(-340, 240), v(-120, 236), v(60, 232)], 5, 7, 8),
  ],

  roads: [
    { points: FIELD_ROAD, width: 6 },
    { points: NORTH_ROAD, width: 5 },
  ],

  // The wheat and the fields stay open ground for trees; the Breymann garrison's tents ground too.
  clear: [
    { x: -60, z: -462, r: 26 },
    { x: 70, z: 0, r: 40 },
  ],
  greens: [[v(-85, 128), v(65, 128), v(65, 342), v(-85, 342)]],
};
