import {
  type Basin,
  type LandmarkPlacement,
  type LevelLayout,
  type Point,
  type PropPlacement,
  type TreeScatter,
} from '../layout';

/**
 * M1, The Walk (`a1-the-walk`): crop `set-03-frontier-m2` of location set 3, 900 x 700 m, origin at
 * the crop centre, +x east, -z north. The Lehigh runs east to west along z = 0 with the ford at the
 * origin (shallow, a wading depth); the walkers come up from the south edge along `p-in` to the
 * south landing (0, 48), cross, and go on north-north-east along the blazed line to (78, -195). The
 * town is on the north bank in the west at (-230, -110), the fire at (-238, -98); the way home
 * runs from the ford's north landing through the elder's place at (-120, -70).
 *
 * Every number is a blockout value from docs/missions/m01-the-walk.md section 1 (all G). No source
 * describes a Lenape town of 1737 near the Lehigh, so the town is kept plain on purpose: a cleared
 * and trodden space with a cooking fire, felled logs to sit on and a few bundles, and the woods
 * round it. No dwelling, drying frame, hide or carved piece is drawn, because none
 * would come from a source (docs/research/native-nations.md). The scene has no Moravian or
 * colonial building anywhere (the Moravians reached the Lehigh in 1741).
 *
 * Trees are the Frontier oaks and chestnut, which wear the mission's season (autumn); pines stay.
 * The fire's smoke needs an engine emitter (none exists): the fire prop has a flame only.
 */
const v = (x: number, z: number): Point => ({ x, z });

export const WALK_ID = 'a1-the-walk';

export const WALK_SPOTS = {
  town: v(-230, -110),
  fire: v(-238, -98),
  ford: v(0, 0),
  northLanding: v(0, -45),
  southLanding: v(0, 48),
  blaze: v(42, -108),
  elder: v(-120, -70),
  neighbour: v(-215, -125),
} as const;

/** The Lehigh's surface, metres. */
export const RIVER_LEVEL = 0.5;
/** Half the river's width. */
const HALF_RIVER = 15;
/** Half the ford: the river bed here is a wading depth, not a channel. */
export const FORD_HALF = 12;

const STREAMS: Record<string, readonly Point[]> = {
  // The path the walkers take from the south edge to the south landing.
  in: [v(30, 340), v(24, 230), v(8, 120), v(0, 48)],
  // Across the ford and north along the blazed line to the marked path.
  across: [v(0, 48), v(0, 0), v(0, -45), v(45, -112), v(78, -195), v(105, -270), v(130, -335)],
  // The way home: the north landing, the elder's place, the town.
  home: [v(0, -45), v(-60, -58), v(-120, -70), v(-180, -92), v(-228, -106)],
};

const river = (x0: number, x1: number): Basin => ({
  polygon: [v(x0, -HALF_RIVER), v(x1, -HALF_RIVER), v(x1, HALF_RIVER), v(x0, HALF_RIVER)],
  depth: 2.2,
  shelf: 9,
  bank: 14,
});

/** The two reaches of deep water and the shallow between them. */
const BASINS: Basin[] = [
  river(-470, -FORD_HALF),
  river(FORD_HALF, 470),
  {
    polygon: [
      v(-FORD_HALF - 2, -HALF_RIVER),
      v(FORD_HALF + 2, -HALF_RIVER),
      v(FORD_HALF + 2, HALF_RIVER),
      v(-FORD_HALF - 2, HALF_RIVER),
    ],
    depth: 0.4,
    shelf: 4,
    bank: 6,
  },
];

/** Boulders on the banks and in the shallows at the ford (set-11-props). */
const BOULDERS: readonly LandmarkPlacement[] = [
  { id: 'rk_boulder_a', x: -26, z: -22, rotY: 0.4, pad: 1 },
  { id: 'rk_boulder_b', x: 28, z: 24, rotY: 2.1, pad: 1 },
  { id: 'rk_cluster', x: 60, z: -24, rotY: 1.3, pad: 1 },
  { id: 'rk_boulder_a', x: -88, z: 25, rotY: 3.0, pad: 1 },
  { id: 'rk_boulder_b', x: 150, z: 26, rotY: 0.9, pad: 1 },
  { id: 'rk_cluster', x: -170, z: -26, rotY: 2.4, pad: 1 },
  { id: 'rk_boulder_a', x: 230, z: -25, rotY: 5.2, pad: 1 },
  { id: 'rk_boulder_b', x: 20, z: -160, rotY: 1.1, pad: 1 },
];

const PROPS: PropPlacement[] = [
  // The town: one fire, felled logs round it, a few bundles. Nothing built.
  { kind: 'fire', x: -238, z: -98 },
  { kind: 'log', x: -245, z: -91, rotY: 0.2 },
  { kind: 'log', x: -231, z: -91, rotY: -0.3 },
  { kind: 'log', x: -246, z: -105, rotY: 1.5 },
  { kind: 'log', x: -230, z: -106, rotY: -1.3 },
  { kind: 'bundle', x: -244, z: -99 },
  { kind: 'bundle', x: -232, z: -99.5 },
  { kind: 'bundle', x: -222, z: -112 },
  // Prompts on the mission's interact markers.
  { kind: 'spot', x: 42, z: -108, marker: 'm-blaze', prompt: 'Look at the marked trees' },
  { kind: 'spot', x: -215, z: -125, marker: 'm-neighbour', prompt: 'Speak with your neighbour' },
  { kind: 'spot', x: -120, z: -70, marker: 'm-elder', prompt: 'Help the old man' },
];

function trees(): TreeScatter[] {
  const wood = [
    'tree_fr_oak_a',
    'tree_fr_oak_b',
    'tree_fr_chestnut',
    'tree_fr_pine_a',
    'tree_fr_pine_b',
  ];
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
    species: wood,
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
    // The blazed trees: three oaks round (42, -108) that the script's marked trees stand for.
    {
      seed: 'blaze-a',
      species: ['tree_fr_oak_a'],
      count: 1,
      cx: 40,
      cz: -112,
      rx: 0.4,
      rz: 0.4,
      clearance: 0,
      placed: true,
      scale: [1.1, 1.1],
      trunk: 0.6,
    },
    {
      seed: 'blaze-b',
      species: ['tree_fr_oak_b'],
      count: 1,
      cx: 46,
      cz: -104,
      rx: 0.4,
      rz: 0.4,
      clearance: 0,
      placed: true,
      scale: [1.1, 1.1],
      trunk: 0.6,
    },
    // North woods, the blazed line's side, and the south woods past the meadow.
    lot('north-woods', 120, 0, -250, 430, 95),
    lot('south-woods', 90, 0, 285, 430, 65),
    // The town's woods: all round the clearing, open in the middle.
    lot('town-woods', 90, -290, -80, 160, 200, { hole: { rx: 52, rz: 52 } }),
    lot('east-banks', 60, 300, 0, 140, 330, { hole: { rx: 60, rz: 40 } }),
  ];
}

export const WALK_M1: LevelLayout = {
  terrain: 'set-03-frontier-m2',
  packs: ['set-03-frontier', 'set-11-props'],
  relief: 0.15,
  seed: 'terrain-frontier-m2',
  water: { level: RIVER_LEVEL },
  basins: BASINS,
  landmarks: [...BOULDERS],
  walls: [],
  fences: [],
  trees: trees(),
  props: PROPS,
  pads: [
    // The town's ground: trodden flat round the fire.
    { x: -234, z: -102, r: 24, blend: 16 },
  ],
  roads: [
    { points: STREAMS['in']!, width: 3.5 },
    { points: STREAMS['across']!, width: 3.5 },
    { points: STREAMS['home']!, width: 3 },
  ],
  clear: [
    { x: -232, z: -106, r: 40 },
    { x: 0, z: 0, r: 20 },
  ],
  beds: [
    { sound: 'snd-ford-water', at: 'm-ford' },
    { sound: 'snd-camp-fire', at: 'm-fire' },
    { sound: 'snd-woods-day' },
  ],
  greens: [],
};
