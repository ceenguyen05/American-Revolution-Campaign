import {
  houseRow,
  keepClearOf,
  type Block,
  type Circle,
  type LandmarkPlacement,
  type LevelLayout,
  type Point,
  type PropPlacement,
  type TreeScatter,
} from '../layout';
import { shell, type Door } from './shell';

/**
 * M8, King Street (`a3-king-street`): Boston's second crop (location set 4, S6b, 900 x 600 m, origin
 * at the crop centre, +x east, -z north) again, in M8's own frame: King Street runs east to west
 * along z = 0 from the Town House at its head (west), the Custom House on its north side about 60 m
 * east of the Main Guard, Dock Square to the north-east. Two dressings keyed to this mission:
 * the snowy night of 5 March 1770 (start, and the segment of the spinning bee at the north-west
 * house) and the courtroom (stage `st-trial`: the Town House with its interior open).
 *
 * Every number is a blockout value from docs/missions/m08-king-street.md section 1 (all tagged G
 * there): no source places the Custom House, the Main Guard, the lane or the courtroom on this
 * crop, and the script's zones are bigger than a 1770 courtroom, so the hall is scaled up to hold
 * them. The Custom House and houses are kit pieces; the bee's house and the Town House are
 * walkable placeholder shells (shell.ts); the courtroom furniture is made props.
 */
const v = (x: number, z: number): Point => ({ x, z });

export const KING_STREET_ID = 'a3-king-street';
export const KING_STREET_STAGE = 'st-trial';

/** Where the script puts things (map-local metres). */
export const KING_STREET_SPOTS = {
  customHouse: v(58, -17),
  sentryDoor: v(60, -10),
  mainGuard: v(-40, 14),
  openDoor: v(20, -40),
  watchHouse: v(150, 60),
  beeCircle: v(-262, -150),
  beeDoor: v(-250, -138),
  sailors: v(230, -110),
} as const;

/** The bee's house: one room, the door in the south wall near the east end. */
export const BEE_HOUSE = { x0: -276, x1: -246, z0: -160, z1: -140, door: -250 } as const;
/** The Town House: a hall at the head of King Street; the courtroom in stage `st-trial`. */
export const TOWN_HOUSE = { x0: -128, x1: -96, z0: -30, z1: 30 } as const;
/** The partition between the court and the lobby where the clerk's door opens (z 17.5). */
export const LOBBY_Z = 17.5;
/** The courtroom's wall height, metres (the bee's house keeps the 3.2 m default). */
export const COURT_HEIGHT = 5;

const STREETS: Record<string, readonly Point[]> = {
  // King Street, from the Town House east to Dock Square and on.
  king: [
    v(-92, 0),
    v(-40, 0),
    v(20, 0),
    v(100, -2),
    v(160, -40),
    v(215, -100),
    v(260, -130),
    v(340, -170),
  ],
  // From the bee's house past the north side of the Town House to King Street.
  bee: [
    v(-250, -136),
    v(-240, -110),
    v(-220, -80),
    v(-180, -52),
    v(-110, -46),
    v(-70, -30),
    v(-52, -8),
    v(-40, 0),
  ],
  // The lane up the east side of the Custom House, to the wharves.
  lane: [v(68, -10), v(63, -48), v(60, -90)],
  // The lane to the open door.
  door: [v(20, -2), v(20, -36)],
  // The way to the watch house.
  watch: [v(100, -2), v(128, 28), v(150, 54)],
};

const TOWN = ['bos_townhouse_brick', 'bos_townhouse_brick_narrow', 'bos_wood_gambrel'] as const;

/** Buildings the script names, before the street rows. */
const FIXED: LandmarkPlacement[] = [
  // The Custom House door is the sentry's post; the front faces King Street (south).
  { id: 'bos_townhouse_brick', x: 58, z: -17, rotY: 0, lit: true, pad: 8 },
  // The Main Guard, across the way from the Town House; its front faces the street (north).
  { id: 'bos_wood_gambrel', x: -40, z: 23, rotY: Math.PI, lit: true, pad: 8 },
  // The house with the open door the wounded man is carried to (end of the lane).
  { id: 'bos_townhouse_brick_narrow', x: 20, z: -46, rotY: 0, lit: true, pad: 7 },
  // The watch house, front to the north.
  { id: 'bos_wood_gambrel', x: 150, z: 67, rotY: Math.PI, lit: true, pad: 8 },
  // Warehouses round Dock Square (open ground at the sailors' corner).
  { id: 'bos_warehouse', x: 290, z: -88, rotY: -0.6, pad: 9 },
  { id: 'bos_warehouse', x: 262, z: -172, rotY: 0.2, pad: 9 },
];

const KEEP_OFF: { lines: ReadonlyArray<readonly Point[]>; circles: readonly Circle[] } = {
  lines: Object.values(STREETS),
  circles: [
    // The crowd's ring and the Custom House square.
    { x: 50, z: 0, r: 30 },
    { x: 60, z: -10, r: 6 },
    { x: 62, z: -48, r: 8 },
    { x: 20, z: -40, r: 6 },
    { x: 150, z: 60, r: 8 },
    { x: -40, z: 14, r: 8 },
    // The bee's house and the Town House with its yard.
    { x: -261, z: -150, r: 26 },
    { x: -112, z: 0, r: 42 },
    // Dock Square.
    { x: 230, z: -110, r: 30 },
  ],
};

const rows = (): LandmarkPlacement[] => [
  ...houseRow({
    ids: TOWN,
    points: STREETS['king']!,
    every: 36,
    offset: 11,
    sides: [1, -1],
    litEvery: 4,
    salt: 'm8-king',
  }),
  ...houseRow({
    ids: TOWN,
    points: STREETS['bee']!,
    every: 44,
    offset: 11,
    sides: [1, -1],
    litEvery: 5,
    salt: 'm8-bee',
  }),
];

const HOUSES = keepClearOf(rows(), { ...KEEP_OFF, existing: FIXED }, 9.5, 12);

const door = (at: number, half: number): Door => ({ at, half });

/** Street lamps along King Street (night) and the fire at the Main Guard. */
const STREET_PROPS: PropPlacement[] = [
  { kind: 'lantern', x: -70, z: 3 },
  { kind: 'lantern', x: -20, z: -3 },
  { kind: 'lantern', x: 20, z: 3 },
  { kind: 'lantern', x: 70, z: 3 },
  { kind: 'lantern', x: 98, z: 3 },
  { kind: 'lantern', x: -43, z: 17 },
  { kind: 'lantern', x: -37, z: 17 },
  { kind: 'brazier', x: -44, z: 10 },
  { kind: 'barrel', x: 52, z: -11.4 },
  { kind: 'barrel', x: 53.2, z: -11.9 },
  { kind: 'barrel', x: 234, z: -96 },
  { kind: 'barrel', x: 225, z: -122 },
  { kind: 'cart', x: 205, z: -112, rotY: 0.5 },
];

/** The bee: spinning wheels round the circle, benches, a table and a fire. */
const BEE_PROPS: PropPlacement[] = [
  { kind: 'wheel', x: -267, z: -153, rotY: 0.9 },
  { kind: 'wheel', x: -258, z: -155, rotY: -0.7 },
  { kind: 'wheel', x: -263, z: -145, rotY: 2.8 },
  { kind: 'bench', x: -270, z: -147, rotY: Math.PI / 2 },
  { kind: 'bench', x: -255, z: -147, rotY: Math.PI / 2 },
  { kind: 'table', x: -252, z: -156 },
  { kind: 'brazier', x: -272, z: -157 },
  { kind: 'bundle', x: -250, z: -143 },
  { kind: 'lantern', x: -259, z: -149 },
  { kind: 'lantern', x: -267, z: -158 },
];

/** The courtroom: bench, witness stand, benches for the witnesses and the gallery. */
const COURT_PROPS: PropPlacement[] = [
  // The bench (m-bench's centre, -104 -24) with the chairs behind it.
  { kind: 'table', x: -109, z: -27.5 },
  { kind: 'table', x: -104, z: -27.5 },
  { kind: 'table', x: -99, z: -27.5 },
  // The witness stand (-100, -18): a three-sided rail.
  { kind: 'rail', x: -100, z: -16.3, rotY: 0 },
  { kind: 'rail', x: -98.5, z: -18, rotY: Math.PI / 2 },
  { kind: 'rail', x: -101.5, z: -18, rotY: Math.PI / 2 },
  // The witnesses' bench (-122, -8).
  { kind: 'bench', x: -122, z: -9, rotY: Math.PI / 2 },
  { kind: 'bench', x: -122, z: -6.5, rotY: Math.PI / 2 },
  // The gallery (-112, 4): four rows of two.
  ...[-4, 0, 4, 8, 12].flatMap((z) => [
    { kind: 'bench', x: -117, z, rotY: 0 } as PropPlacement,
    { kind: 'bench', x: -107, z, rotY: 0 } as PropPlacement,
  ]),
  // The bar: a low rail across the court between the bench and the gallery, open at the aisle.
  { kind: 'rail', x: -125, z: -13, rotY: 0 },
  { kind: 'rail', x: -122, z: -13, rotY: 0 },
  { kind: 'rail', x: -102, z: -13, rotY: 0 },
  { kind: 'rail', x: -99, z: -13, rotY: 0 },
  // The jury box: two rows of benches at the east wall.
  { kind: 'bench', x: -98.5, z: -4, rotY: Math.PI / 2 },
  { kind: 'bench', x: -98.5, z: -1, rotY: Math.PI / 2 },
  { kind: 'bench', x: -101.5, z: -4, rotY: Math.PI / 2 },
  { kind: 'bench', x: -101.5, z: -1, rotY: Math.PI / 2 },
  { kind: 'lantern', x: -125, z: -27 },
  { kind: 'lantern', x: -99, z: -27 },
  { kind: 'lantern', x: -125, z: 12 },
  { kind: 'lantern', x: -99, z: 12 },
  // The lobby behind the partition: the clerk's table and a brazier.
  { kind: 'table', x: -122, z: 24 },
  { kind: 'brazier', x: -100, z: 26 },
  // The prompts (the pieces above are the furniture).
  { kind: 'spot', x: -122, z: -8, marker: 'm-bench', prompt: 'Hear the other witnesses' },
  { kind: 'spot', x: -100, z: -18, marker: 'm-stand', prompt: 'Take the stand' },
];

function trees(winter: boolean): TreeScatter[] {
  const lots = winter
    ? ['tree_wi_elm_a', 'tree_wi_oak_a', 'tree_wi_oak_b']
    : ['tree_elm_a', 'tree_elm_b', 'tree_apple_a', 'tree_oak_a'];
  const lot = (
    seed: string,
    count: number,
    cx: number,
    cz: number,
    rx: number,
    rz: number,
  ): TreeScatter => ({
    seed,
    species: lots,
    count,
    cx,
    cz,
    rx,
    rz,
    clearance: 8,
    scale: [0.85, 1.1],
    trunk: 0.4,
  });
  return [
    lot('north-lots', 20, -60, -120, 180, 60),
    lot('south-lots', 24, 20, 150, 240, 80),
    lot('west-lots', 16, -300, -30, 90, 70),
    lot('east-lots', 14, 330, 40, 80, 120),
  ];
}

function build(court: boolean): LevelLayout {
  const bee = shell({
    ...BEE_HOUSE,
    windows: true,
    doors: { south: [door(BEE_HOUSE.door, 1.4)] },
  });
  const hall = shell({
    ...TOWN_HOUSE,
    windows: true,
    ridgeAlongZ: true,
    // The court is a large room (32 x 60 m): a 3.2 m ceiling reads as a cellar, so it is 5 m.
    ...(court ? { height: COURT_HEIGHT } : {}),
    // The court enters at the south end; the street side has the hall's east door on King Street.
    doors: court ? { south: [door(-112, 2.5)] } : { east: [door(0, 2.5)] },
  });
  // The courtroom proper is divided from the lobby by a partition with a doorway.
  const partition = (): { props: PropPlacement[]; blocks: Block[] } => {
    const { x0, x1 } = TOWN_HOUSE;
    const spans: Array<[number, number]> = [
      [x0, -114.5],
      [-109.5, x1],
    ];
    return {
      props: [
        ...spans.map(([a, b]): PropPlacement => ({
          kind: 'wall_inner',
          x: (a + b) / 2,
          z: LOBBY_Z,
          rotY: 0,
          len: b - a,
          hgt: COURT_HEIGHT,
        })),
        // The lintel over the doorway.
        {
          kind: 'wall_inner',
          x: (spans[0]![1] + spans[1]![0]) / 2,
          z: LOBBY_Z,
          rotY: 0,
          len: spans[1]![0] - spans[0]![1],
          y: 3,
          hgt: COURT_HEIGHT - 3,
        },
      ],
      blocks: spans.map(([a, b]): Block => ({
        points: [v(a, LOBBY_Z), v(b, LOBBY_Z)],
        half: 0.2,
        height: COURT_HEIGHT + 1,
      })),
    };
  };
  const inner = court ? partition() : { props: [], blocks: [] };
  const blocks: Block[] = [...hall.blocks, ...inner.blocks, ...(court ? [] : bee.blocks)];
  const winter = !court;
  return {
    terrain: 'set-04-boston-m2',
    packs: ['set-04-boston', 'set-05-lexington', 'set-11-props'],
    relief: 0.1,
    seed: court ? 'terrain-boston-m2-m8-court' : 'terrain-boston-m2-m8',
    ...(winter ? { ground: { dormant: 1, snow: 0.9 } } : {}),
    landmarks: [...FIXED, ...HOUSES],
    walls: [],
    fences: [],
    trees: trees(winter),
    props: [
      ...hall.props,
      ...inner.props,
      ...(court ? COURT_PROPS : [...bee.props, ...BEE_PROPS, ...STREET_PROPS]),
    ],
    pads: [
      { x: -112, z: 0, r: 38, blend: 12 },
      { x: -261, z: -150, r: 22, blend: 12 },
      { x: 50, z: -2, r: 26, blend: 14 },
    ],
    roads: Object.entries(STREETS).map(([id, points]) => ({
      points,
      width: id === 'king' ? 8 : 5,
    })),
    clear: [
      { x: -112, z: 0, r: 40 },
      { x: -261, z: -150, r: 24 },
    ],
    greens: [],
    beds: court
      ? [{ sound: 'snd-courtroom-murmur', at: 'z-gallery' }]
      : [
          { sound: 'snd-spinning-wheel', at: 'z-circle' },
          { sound: 'snd-fire-crackle', at: 'm-mainguard' },
        ],
    blocks,
  };
}

/** Start: the night of 5 March 1770 (and the bee's house), snow on the ground. */
export const KING_STREET_NIGHT: LevelLayout = build(false);
/** Stage `st-trial`: the courtroom in the Town House, October 1770, no snow. */
export const KING_STREET_COURT: LevelLayout = build(true);
