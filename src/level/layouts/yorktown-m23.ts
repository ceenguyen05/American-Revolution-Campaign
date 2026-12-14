import { padsAlong, distance } from '../layout';
import type { Knoll, LandmarkPlacement, LevelLayout, Point, PropPlacement, Run } from '../layout';

/**
 * Yorktown, the Redoubts crop m1 (location set 10), 1000 x 800 m, origin at the crop centre. M23's
 * stage 1: the York River along the north edge, Redoubt 10 on the bluff at (0, -260), Redoubt 9
 * about 280 m to the south-west at (-215, -75), the allied first siege line on the east, the
 * second line between, the British main line 380 m to the west. Every number is a blockout value
 * from the M23 script's map table (section 1.1, all G; both approaches are folded). Nothing here
 * claims a surveyed position.
 *
 * The works are the set 10 earth parapets and abatis (`ys_*`): Redoubt 10 a 30 m square with the
 * parapet's east face open for the climb (script `z-parapet`) and a rear gate on the west
 * (`m-rear`, (-18, -270)), a fraise at the foot of its outer slope and a palisade in the ditch
 * (both opened where the sappers cut); Redoubt 9 a five-sided work of about 94 m perimeter with the
 * face that looks at the French approach opened (the French breach is a cutscene-free fight, no
 * scripted wall). The abatis rings have the passages the sappers cut. The ditch is a shallow dip in
 * the ground. The siege lines are parapet runs, backdrop, with a gun battery on the allied line,
 * canvas camps behind both lines, the ambulance wagon and the York River bluff along the north
 * edge. Trees are the Saratoga and Lexington hardwoods (Virginia pine is still to do).
 *
 * Fronts face +Z (south) at rotY 0. A rotation of r turns the front to (sin r, cos r). A run's
 * front (a parapet's outer face) is to the right of travel on the map, so a work walked
 * counter-clockwise (north face westward) shows its fascines outward; `offset` is negative to
 * move a piece toward its front.
 */
const v = (x: number, z: number): Point => ({ x, z });

const R10 = v(0, -260);
const R9 = v(-215, -75);

/** Redoubt 10: 30 m square, east face open at the parapet (z -266 to -254), rear gate west. */
const PARAPET_AB = ['ys_parapet_a', 'ys_parapet_b'] as const;
const PARAPET_BA = ['ys_parapet_b', 'ys_parapet_a'] as const;
const R10_WORKS: Run[] = [
  // North face (walked west) and south face (walked east): the outer slope faces out.
  { ids: PARAPET_AB, points: [v(15, -275), v(-15, -275)] },
  { ids: PARAPET_BA, points: [v(-15, -245), v(15, -245)] },
  // East face in two pieces (walked north) with the climb between.
  { ids: PARAPET_AB, points: [v(15, -245), v(15, -254)] },
  { ids: PARAPET_BA, points: [v(15, -266), v(15, -275)] },
  // West face (walked south), open at the rear gate (z -273 to -263).
  { ids: PARAPET_AB, points: [v(-15, -263), v(-15, -245)] },
];

/** The fraise at the foot of the outer slope (2 m out), cut where the parapet is open. */
const R10_FRAISE: Run[] = R10_WORKS.map((r) => ({
  ids: ['ys_fraise'],
  points: r.points,
  offset: -2,
}));

/** The palisade set in the ditch before the east face, opened for the sappers' passage. */
const R10_PALISADE: Run[] = [
  { ids: ['ys_palisade'], points: [v(27, -268), v(27, -276)] },
  { ids: ['ys_palisade'], points: [v(27, -244), v(27, -252)] },
];

/** The abatis east of Redoubt 10 (x 45), with the passage the sappers cut (z -260 to -242). */
const R10_ABATIS: Run[] = [
  { ids: ['ys_abatis_a', 'ys_abatis_b'], points: [v(45, -260), v(45, -300)] },
  { ids: ['ys_abatis_b', 'ys_abatis_a'], points: [v(45, -200), v(45, -242)] },
];

/** A point on a circle, angle in degrees measured from +x toward +z. */
function onCircle(c: Point, r: number, deg: number): Point {
  const a = (deg * Math.PI) / 180;
  return v(
    Math.round((c.x + Math.cos(a) * r) * 10) / 10,
    Math.round((c.z + Math.sin(a) * r) * 10) / 10,
  );
}

/** Redoubt 9: a pentagon of radius 16, the edge facing the French approach left half open. */
function redoubtNine(): Run[] {
  const toward = 52; // degrees from the work toward the abatis and the French start
  const verts = [0, 1, 2, 3, 4].map((k) => onCircle(R9, 16, toward - 36 + 72 * k));
  const runs: Run[] = [];
  for (let k = 0; k < 5; k++) {
    const a = verts[k]!;
    const b = verts[(k + 1) % 5]!;
    const ids = k % 2 === 0 ? PARAPET_AB : PARAPET_BA;
    // The vertices run clockwise, so each face is walked from b to a to put its slope outside.
    if (k === 0) {
      // The face toward the approach: two short pieces, a 6 m break between them.
      const lerp = (t: number): Point => v(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t);
      runs.push({ ids, points: [lerp(0.34), a] }, { ids, points: [b, lerp(0.66)] });
    } else {
      runs.push({ ids, points: [b, a] });
    }
  }
  return runs;
}

/** The abatis ring of Redoubt 9, 35 m out, with a passage 20 degrees wide toward the approach. */
function abatisNine(): Run[] {
  const arc = (from: number, to: number): Point[] => {
    const pts: Point[] = [];
    for (let d = from; d <= to + 0.1; d += 18) pts.push(onCircle(R9, 35, d));
    return pts;
  };
  // Walked counter-clockwise (the arcs reversed): the crowns point out toward the enemy.
  return [
    { ids: ['ys_abatis_a', 'ys_abatis_b'], points: arc(-30, 40).reverse() },
    { ids: ['ys_abatis_b', 'ys_abatis_a'], points: arc(64, 134).reverse() },
  ];
}

/** The allied first siege line, east, from its right end by the start south (backdrop). */
const FIRST_LINE: Run[] = [
  { ids: PARAPET_AB, points: [v(230, -125), v(240, -40)] },
  { ids: PARAPET_BA, points: [v(244, -4), v(250, 60), v(256, 200), v(250, 330)] },
];
/** The allied gun battery in that line (two embrasures a piece), 36 m, front to the west. */
const BATTERY: Run = { ids: ['ys_battery_parapet'], points: [v(240, -40), v(244, -4)] };
/** The second line, between: walked toward the French start so its slope faces the British. */
const SECOND_LINE: Run = {
  ids: PARAPET_BA,
  points: [v(122, -190), v(85, -90), v(20, 10), v(-40, 66), v(-100, 84)],
};
/** The British main line, 380 m west of Redoubt 10 (never reached by the player), facing east. */
const BRITISH_LINE: Run = {
  ids: ['ys_parapet_a', 'ys_parapet_b', 'ys_parapet_b'],
  points: [v(-360, 130), v(-368, 30), v(-376, -60), v(-380, -150), v(-384, -200), v(-388, -250)],
};

/** Field guns standing in the battery's embrasures (every 9 m piece has them at 2.5 and 6.5 m). */
function batteryGuns(): LandmarkPlacement[] {
  const [a, b] = BATTERY.points as [Point, Point];
  const len = distance(a, b);
  const ux = (b.x - a.x) / len;
  const uz = (b.z - a.z) / len;
  const rotY = -Math.atan2(uz, ux);
  const out: LandmarkPlacement[] = [];
  for (let piece = 0; piece * 9 + 9 <= len + 2.25; piece++) {
    for (const cut of [2.5, 6.5]) {
      const at = piece * 9 + cut;
      // Two metres behind the line (the banquette side, to the left of travel), muzzle through the cut.
      out.push({
        id: 'ys_fieldgun',
        x: Math.round((a.x + ux * at + uz * 2) * 10) / 10,
        z: Math.round((a.z + uz * at - ux * 2) * 10) / 10,
        rotY: Math.round(rotY * 100) / 100,
        pad: 2,
      });
    }
  }
  return out;
}

/** Wall tents in two files behind the allied line, doors to the west (the line they march from). */
function alliedCamp(): LandmarkPlacement[] {
  const out: LandmarkPlacement[] = [];
  let n = 0;
  for (const x of [282, 304]) {
    for (let z = -60; z <= 280; z += 28) {
      const j = ((x * 5 + z * 3) % 7) / 7;
      out.push({
        id: n % 9 === 4 ? 'ys_tent_marquee' : 'ys_tent_ridge',
        x: x + Math.round(j * 4),
        z: z + Math.round(j * 6),
        rotY: -Math.PI / 2,
        pad: 4,
      });
      n++;
    }
  }
  return out;
}

/** The French bell tents, south-west of Redoubt 9 behind the second line's end. */
function frenchCamp(): LandmarkPlacement[] {
  const out: LandmarkPlacement[] = [];
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 6; i++) {
      out.push({ id: 'ys_tent_bell', x: -250 + i * 12 + row * 4, z: 150 + row * 14, pad: 4 });
    }
  }
  return out;
}

/**
 * The York River bluff: overlapping strips of one piece along the north shore, set back and forth a
 * little so the run reads as an eroded bank and not a wall (mixed heights made a battlement).
 */
function riverBluff(): LandmarkPlacement[] {
  const out: LandmarkPlacement[] = [];
  let n = 0;
  for (let x = -143; x <= 143; x += 13) {
    out.push({
      id: 'ys_bluff_a',
      x,
      z: -346 - ((n * 7) % 5) * 0.7,
      rotY: Math.PI + (((n * 3) % 5) - 2) * 0.04,
      pad: 0,
      collide: false,
    });
    n++;
  }
  return out;
}

/** The ditch in front of Redoubt 10 (x 28), a dip along the east face. */
const DITCH: Knoll[] = [-276, -268, -260, -252, -244].map((z) => ({
  x: 29,
  z,
  r: 7,
  height: -0.7,
}));

/** The York River's ring: the whole north edge, shore about 90 m north of the bluff work. */
const RIVER: readonly Point[] = [
  v(-560, -352),
  v(-300, -354),
  v(-100, -358),
  v(60, -354),
  v(200, -348),
  v(560, -342),
  v(560, -520),
  v(-560, -520),
];

const PROPS: readonly PropPlacement[] = [
  // The ambulance behind the second line (script `z-ambulance`): the wagon is a landmark.
  { kind: 'bundle', x: 104, z: -198, rotY: 0.8 },
  { kind: 'bundle', x: 118, z: -210, rotY: 2.1 },
  { kind: 'trunk', x: 112, z: -196, rotY: 1.1 },
  // Powder and shot at the right end of the first line.
  { kind: 'barrel', x: 226, z: -118 },
  { kind: 'barrel', x: 229, z: -113 },
  { kind: 'barrel', x: 222, z: -112 },
];

const LANDMARKS: LandmarkPlacement[] = [
  // The ambulance wagon (script `z-ambulance`), off the zone's centre so the wounded can lie beside it.
  { id: 'ys_wagon_covered', x: 120, z: -214, rotY: 0.4, pad: 4 },
  { id: 'ys_wagon_open', x: 296, z: -92, rotY: -Math.PI / 2, pad: 4 },
  { id: 'ys_wagon_open', x: 296, z: 150, rotY: -Math.PI / 2 + 0.1, pad: 4 },
  ...batteryGuns(),
  ...alliedCamp(),
  ...frenchCamp(),
  ...riverBluff(),
];

export const YORKTOWN_M23: LevelLayout = {
  beds: [{ sound: 'snd-wind-harbour' }],
  terrain: 'set-10-yorktown-m1',
  packs: ['set-10-yorktown', 'set-08-saratoga', 'set-05-lexington'],
  relief: 0.16,
  seed: 'terrain-yorktown-m1',
  water: { level: 0.5 },

  basins: [
    {
      // The York River: steep cut bank below the bluff, 12 m of rise from the shore.
      polygon: RIVER,
      depth: 3,
      shelf: 8,
      bank: 12,
    },
  ],
  knolls: [
    // The bluff Redoubt 10 stands on, Redoubt 9's low rise and the ridge the British line follows.
    { x: 0, z: -265, r: 95, height: 5 },
    { x: -215, z: -80, r: 60, height: 2.4 },
    { x: -385, z: -150, r: 95, height: 4 },
    ...DITCH,
  ],

  landmarks: LANDMARKS,
  walls: [],
  fences: [
    ...R10_WORKS,
    ...R10_FRAISE,
    ...R10_PALISADE,
    ...R10_ABATIS,
    ...redoubtNine(),
    ...abatisNine(),
    ...FIRST_LINE,
    BATTERY,
    SECOND_LINE,
    BRITISH_LINE,
  ],

  trees: [
    // Woods behind the British line and east of the first line, and the south edge of the window.
    {
      seed: 'west-woods',
      species: ['tree_sa_oak_a', 'tree_sa_maple_a', 'tree_sa_maple_b', 'tree_sa_pine_a'],
      count: 90,
      cx: -455,
      cz: 40,
      rx: 60,
      rz: 330,
      clearance: 8,
      trunk: 0.4,
    },
    {
      seed: 'east-woods',
      species: ['tree_oak_a', 'tree_oak_b', 'tree_sa_maple_a', 'tree_pine_a'],
      count: 90,
      cx: 440,
      cz: 40,
      rx: 65,
      rz: 330,
      clearance: 8,
      trunk: 0.4,
    },
    {
      seed: 'south-woods',
      species: ['tree_sa_oak_a', 'tree_oak_a', 'tree_pine_a', 'tree_pine_b'],
      count: 90,
      cx: 0,
      cz: 365,
      rx: 480,
      rz: 40,
      clearance: 8,
      trunk: 0.4,
    },
    // The ground between the works and the lines: a few fruit and shade trees, mostly open.
    {
      seed: 'field-trees',
      species: ['tree_oak_a', 'tree_oak_b', 'tree_apple_a'],
      count: 30,
      cx: 20,
      cz: 40,
      rx: 330,
      rz: 250,
      clearance: 16,
      trunk: 0.45,
    },
  ],

  props: [...PROPS],

  pads: [
    // The two works' insides, the start at the first line, the ambulance.
    { x: R10.x, z: R10.z, r: 18, blend: 12 },
    { x: R9.x, z: R9.z, r: 17, blend: 12 },
    { x: 220, z: -145, r: 14, blend: 12 },
    { x: 110, z: -205, r: 12, blend: 10 },
    ...padsAlong([v(200, -165), v(120, -205)], 5, 8, 8),
  ],

  roads: [],

  // The open ground round both works and along the lines stays clear of trees.
  clear: [
    { x: 0, z: -260, r: 70 },
    { x: -215, z: -75, r: 70 },
    { x: 230, z: -145, r: 40 },
  ],
  greens: [],
};
