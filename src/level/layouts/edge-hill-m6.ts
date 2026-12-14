import {
  padsAlong,
  type Knoll,
  type LandmarkPlacement,
  type LevelLayout,
  type Point,
  type PropPlacement,
  type TreeScatter,
} from '../layout';

/**
 * M6, Edge Hill (`a2-edge-hill`): crop `set-03-frontier-m7` of location set 3, 950 x 950 m, origin
 * at the crop centre, +x east, -z north: one hill. The road runs east to west along the ridge
 * (z 0); the convoy comes in from the east edge, the player spawns at (255, 8) with the string.
 * The crown of the hill is a level top about 130 m across (the ring is about 100 m across at
 * (150, 0), `z-ring` r 50); the gap is at (110, -30); the hidden hollow for the sally lies
 * north-east at (230, -120), a bowl below a low rise so that the ring cannot see into it; the trees
 * where the fighters stand are south at (150, 120). All G (docs/missions/m06-edge-hill.md).
 *
 * Ring dressing: flour-bag stacks form a breastwork round the middle of the ring (the wounded are
 * laid inside it and covered with bags), litters for the six wounded, packhorses standing in the
 * ring (the string at the east edge too), felled timber and stumps along the ridge and the woods
 * round the hill.
 *
 * It is a night with no fires: there is not one lantern, fire, brazier, lit window or emissive
 * piece anywhere in this layout (a test checks), and nothing smokes. The cutscene and the sky give
 * the light. No water anywhere on the map: no basin, no creek.
 */
const v = (x: number, z: number): Point => ({ x, z });

export const EDGE_HILL_ID = 'a2-edge-hill';
export const EDGE_HILL_TERRAIN = 'set-03-frontier-m7';

export const HILL = {
  ring: v(150, 0),
  gap: v(110, -30),
  hollow: v(230, -120),
  trees: v(150, 120),
  /** The level crown's radius, metres. */
  crown: 66,
  height: 12,
} as const;

export const ROAD: readonly Point[] = [
  v(470, 0),
  v(440, 0),
  v(300, 0),
  v(180, 0),
  v(60, 0),
  v(-100, 0),
  v(-250, 0),
  v(-470, 0),
];

const KNOLLS: Knoll[] = [
  // The hill: a broad cosine rise, its crown flattened by the pad below.
  { x: 150, z: 0, r: 190, height: HILL.height },
  // A spur along the ridge each way.
  { x: 320, z: 0, r: 110, height: 5 },
  { x: -40, z: 0, r: 110, height: 5 },
  // The hollow: a bowl in the slope, and a low rise on the ring's side that closes it from view.
  { x: 230, z: -120, r: 55, height: -7 },
  { x: 205, z: -78, r: 34, height: 4.5 },
];

/** Where each stack, litter and horse of the ring goes: relative to the middle. */
const MID = HILL.ring;
const polar = (r: number, deg: number): Point => ({
  x: MID.x + Math.cos((deg * Math.PI) / 180) * r,
  z: MID.z + Math.sin((deg * Math.PI) / 180) * r,
});

/** The bag breastwork: eighteen stacks on a circle of 12 m round the middle, a gap to the east. */
const stacks = (): PropPlacement[] =>
  Array.from({ length: 18 }, (_, i) => i)
    .filter((i) => i !== 0 && i !== 1)
    .map((i) => {
      const deg = i * 20;
      const p = polar(12, deg);
      return { kind: 'flour', x: p.x, z: p.z, rotY: -((deg + 90) * Math.PI) / 180 };
    });

/** Packhorses: fourteen in the ring, a few more in the string at the east edge. */
const horses = (): PropPlacement[] => [
  ...Array.from({ length: 14 }, (_, i): PropPlacement => {
    const deg = i * (360 / 14) + 8;
    const p = polar(20 + (i % 2) * 5, deg);
    return { kind: 'packhorse', x: p.x, z: p.z, rotY: ((deg * Math.PI) / 180) % (Math.PI * 2) };
  }),
  { kind: 'packhorse', x: 262, z: 11, rotY: Math.PI / 2 },
  { kind: 'packhorse', x: 268, z: 11, rotY: Math.PI / 2 },
  { kind: 'packhorse', x: 274, z: 11, rotY: Math.PI / 2 },
];

const PROPS: PropPlacement[] = [
  ...stacks(),
  ...horses(),
  // Six litters inside the breastwork, in two rows.
  ...[0, 1, 2, 3, 4, 5].map((i): PropPlacement => ({
    kind: 'litter',
    x: MID.x - 4 + (i % 3) * 3.6 - 3,
    z: MID.z - 1.5 + Math.floor(i / 3) * 2.2,
    rotY: 0.1 * (i % 2),
  })),
  // A few more bags beside the wounded and the road.
  { kind: 'flour', x: 188, z: 17, rotY: 0.3 },
  { kind: 'flour', x: 262, z: 14, rotY: 0.1 },
  { kind: 'flour', x: 247, z: 12, rotY: -0.2 },
  { kind: 'bundle', x: 192, z: 22 },
  { kind: 'barrel', x: 176, z: 18 },
  // Prompts on the interact markers.
  { kind: 'spot', x: 190, z: 20, marker: 'm-wounded', prompt: 'Help the wounded soldier' },
  { kind: 'spot', x: 190, z: -30, marker: 'm-bolter', prompt: 'Catch the horse' },
  // Felled timber and stumps along the ridge and the slope.
  { kind: 'log', x: 60, z: 7, rotY: 0.2 },
  { kind: 'log', x: 98, z: -9, rotY: 2.8 },
  { kind: 'log', x: 215, z: 9, rotY: 1.1 },
  { kind: 'log', x: 330, z: -8, rotY: 0.4 },
  { kind: 'log', x: -20, z: 9, rotY: 1.9 },
  { kind: 'stump', x: 70, z: -6 },
  { kind: 'stump', x: 118, z: 12 },
  { kind: 'stump', x: 230, z: -9 },
  { kind: 'stump', x: 350, z: 7 },
  { kind: 'stump', x: -10, z: -8 },
];

const LANDMARKS: LandmarkPlacement[] = [
  // Boulders on the slope and at the hollow's rim.
  { id: 'rk_boulder_a', x: 244, z: -92, rotY: 0.5, pad: 1 },
  { id: 'rk_cluster', x: 205, z: -140, rotY: 1.4, pad: 1 },
  { id: 'rk_boulder_b', x: 110, z: 70, rotY: 2.2, pad: 1 },
  { id: 'rk_boulder_a', x: 300, z: 60, rotY: 3.1, pad: 1 },
  { id: 'rk_boulder_b', x: 20, z: -60, rotY: 0.8, pad: 1 },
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
    scale: [0.95, 1.4],
    trunk: 0.5,
    ...extra,
  });
  return [
    // Tall forest all round, off the crown and its ring of zones.
    lot('forest-south', 160, 100, 280, 420, 150),
    lot('forest-north', 150, 60, -300, 420, 140),
    lot('forest-east', 90, 400, 0, 60, 360),
    lot('forest-west', 80, -400, 0, 60, 380),
    // The woods where the fighters stand, south of the hill, round their zone.
    lot('fighters-wood', 70, 150, 130, 110, 60),
    // Trees on the ridge, off the road.
    lot('ridge', 40, 100, 0, 360, 70, { clearance: 6 }),
  ];
}

export const EDGE_HILL_M7: LevelLayout = {
  terrain: EDGE_HILL_TERRAIN,
  packs: ['set-03-frontier', 'set-11-props'],
  relief: 0.06,
  seed: 'terrain-frontier-m7',
  knolls: KNOLLS,
  landmarks: LANDMARKS,
  walls: [],
  fences: [],
  trees: trees(),
  props: PROPS,
  pads: [
    // The crown: one level top, blended over 50 m into the slope.
    { x: 150, z: 0, r: HILL.crown, blend: 50 },
    // The road is levelled outside the crown (inside it the crown pad already is level).
    ...padsAlong(ROAD, 4, 10, 6).filter(
      (q) => Math.hypot(q.x - HILL.ring.x, q.z - HILL.ring.z) > HILL.crown + 10,
    ),
  ],
  roads: [{ points: ROAD, width: 4.5 }],
  clear: [{ x: 150, z: 0, r: 125 }],
  // The player's string stands at `m-string` (255, 8), nose west, trailing east along the road. The
  // fourth horse breaks from it when the data shows `m-bolter` and is led back when it is hidden.
  packhorses: [
    {
      x: 262,
      z: 8,
      heading: (3 * Math.PI) / 2,
      count: 8,
      bolter: { marker: 'm-bolter', index: 3 },
    },
  ],
  beds: [{ sound: 'snd-night-hill' }],
  greens: [],
};
