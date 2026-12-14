import {
  ribbonRing,
  type Knoll,
  type LandmarkPlacement,
  type LevelLayout,
  type Point,
  type PropPlacement,
  type Run,
  type TreeScatter,
  type WaterBody,
} from '../layout';

/**
 * M4, Rain on the Great Meadows (`a2-great-meadows`), two crops of location set 3.
 *
 * Stage 1, the Glen (`set-03-frontier-m4`, 630 x 630 m, 0.40 km2): a wet trail from the south-west
 * edge (-290, 250) to the Half King's camp (-20, 70), north-east along the slope to the ledge
 * (60, -70) above the ravine, which runs east-north-east from the ledge to its far end at
 * (250, -110); the road east is at (300, 0). The ravine is a chain of overlapping pits about
 * 7 m deep and 70 m across, and its floor is covered by a tall canopy of trees (about 1.3 to 1.7
 * times natural size), so no camera looking out from the ledge sees bare ground in it: the neutral
 * card after the volley (`c-glen-card`) must not show the ravine floor, and a unit test checks that
 * its three shots do not (tests/unit/level-layouts-l14.test.ts).
 *
 * Stage `st-meadows` (`set-03-frontier-m5`, 775 x 775 m, 0.60 km2): the Great Meadows, flat open
 * grass. The stockade stands at the centre (an octagon 16 m across, seven panels and a gate), the
 * storehouse inside it at (4, -3), the outer trench a ring 26 m from the centre carved 0.8 m deep
 * with 0.2 m of water standing in it (a local water body; the script's rise to 0.5 m is a runtime
 * change the level cannot do yet), a run to the west, the south-west hillside at (-250, 140) and
 * the south-east woods at (58, 52). The table and the rum cask are the markers' props.
 *
 * Every number is a blockout value from docs/missions/m04-great-meadows.md section 1 (all G). The
 * Half King's camp is plain on purpose: fires, felled logs and bundles, no dwelling (no source
 * describes one). Nothing here shows a body, a wound or a death.
 */
const v = (x: number, z: number): Point => ({ x, z });

export const GREAT_MEADOWS_ID = 'a2-great-meadows';
export const GLEN_TERRAIN = 'set-03-frontier-m4';
export const MEADOWS_TERRAIN = 'set-03-frontier-m5';
export const MEADOWS_STAGE = 'st-meadows';

export const GLEN_SPOTS = {
  camp: v(-20, 70),
  ledge: v(60, -70),
  rimStart: v(85, -72),
  rimEnd: v(265, -114),
  road: v(300, 0),
} as const;

/** The ravine's floor: the chain of pits between the two ends, the width in metres at the rim. */
export const RAVINE = { from: GLEN_SPOTS.rimStart, to: GLEN_SPOTS.rimEnd, pits: 9, r: 48 } as const;

const ravinePits = (): Knoll[] =>
  Array.from({ length: RAVINE.pits }, (_, i) => {
    const t = i / (RAVINE.pits - 1);
    return {
      x: RAVINE.from.x + (RAVINE.to.x - RAVINE.from.x) * t,
      z: RAVINE.from.z + (RAVINE.to.z - RAVINE.from.z) * t,
      r: RAVINE.r,
      height: -3.4,
    };
  });

const TRAIL: readonly Point[] = [
  v(-290, 250),
  v(-200, 200),
  v(-120, 150),
  v(-60, 100),
  v(-20, 70),
  v(20, 20),
  v(48, -40),
  v(60, -70),
];
const ROAD_EAST: readonly Point[] = [v(70, -60), v(180, -20), v(300, 0), v(330, 20)];

const GLEN_LANDMARKS: LandmarkPlacement[] = [
  // The ledge: three slabs along the lip and boulders under it.
  { id: 'rk_ledge', x: 58, z: -82, rotY: -0.4, pad: 1 },
  { id: 'rk_ledge', x: 68, z: -62, rotY: -0.9, pad: 1 },
  { id: 'rk_ledge', x: 66, z: -94, rotY: 0.2, pad: 1 },
  { id: 'rk_boulder_a', x: 76, z: -78, rotY: 1.3, pad: 1 },
  { id: 'rk_boulder_b', x: 80, z: -56, rotY: 2.2, pad: 1 },
  // A small rock shelter by the camp, three boulders leaning together.
  { id: 'rk_cluster', x: -52, z: 42, rotY: 0.6, pad: 1 },
  { id: 'rk_boulder_a', x: -48, z: 48, rotY: 2.8, pad: 1 },
  // Along the trail.
  { id: 'rk_boulder_b', x: -150, z: 170, rotY: 1.1, pad: 1 },
  { id: 'rk_cluster', x: -90, z: 118, rotY: 3.3, pad: 1 },
  { id: 'rk_boulder_a', x: 120, z: -10, rotY: 0.2, pad: 1 },
];

const GLEN_PROPS: PropPlacement[] = [
  // The Half King's camp: three fires, logs and bundles. Nothing built.
  { kind: 'fire', x: -22, z: 66 },
  { kind: 'fire', x: -8, z: 78 },
  { kind: 'fire', x: -34, z: 80 },
  { kind: 'log', x: -28, z: 60, rotY: 0.3 },
  { kind: 'log', x: -14, z: 70, rotY: 1.2 },
  { kind: 'log', x: -30, z: 88, rotY: -0.2 },
  { kind: 'log', x: -4, z: 84, rotY: 0.9 },
  { kind: 'bundle', x: -26, z: 72 },
  { kind: 'bundle', x: -12, z: 62 },
  { kind: 'bundle', x: -38, z: 70 },
  // The ledge and the prisoners' place carry the markers' prompts.
  { kind: 'spot', x: 70, z: -60, marker: 'm-prisoners', prompt: 'Stay with the prisoners' },
];

function glenTrees(): TreeScatter[] {
  const wood = ['tree_fr_oak_a', 'tree_fr_oak_b', 'tree_fr_chestnut', 'tree_fr_pine_a'];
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
    clearance: 8,
    scale: [0.85, 1.3],
    trunk: 0.5,
    ...extra,
  });
  return [
    // The canopy that fills the ravine: tall old trees, close, so its floor cannot be seen into.
    lot('ravine-canopy', 230, 175, -93, 112, 46, {
      scale: [1.35, 1.7],
      clearance: 2,
      species: ['tree_fr_oak_a', 'tree_fr_oak_b', 'tree_fr_chestnut'],
    }),
    lot('ravine-rim-north', 60, 175, -150, 140, 30, { scale: [1.2, 1.5] }),
    lot('ravine-rim-south', 60, 175, -35, 140, 30, { scale: [1.2, 1.5] }),
    lot('west-woods', 70, -170, 0, 140, 290, { hole: { rx: 40, rz: 40 } }),
    lot('south-woods', 50, 0, 240, 280, 70),
    lot('east-woods', 30, 270, 90, 70, 200),
    lot('north-woods', 30, 0, -250, 260, 60),
  ];
}

export const GLEN_M4: LevelLayout = {
  terrain: GLEN_TERRAIN,
  packs: ['set-03-frontier', 'set-11-props'],
  relief: 0.12,
  seed: 'terrain-frontier-m4',
  knolls: ravinePits(),
  landmarks: GLEN_LANDMARKS,
  walls: [],
  fences: [],
  trees: glenTrees(),
  props: GLEN_PROPS,
  pads: [
    { x: -20, z: 70, r: 20, blend: 14 },
    { x: 60, z: -66, r: 9, blend: 8 },
  ],
  roads: [
    { points: TRAIL, width: 2.5 },
    { points: ROAD_EAST, width: 3 },
  ],
  clear: [
    { x: -20, z: 70, r: 28 },
    { x: 66, z: -60, r: 14 },
  ],
  greens: [],
};

// ---------------------------------------------------------------------------------------------
// Stage st-meadows
// ---------------------------------------------------------------------------------------------

/** The stockade: an octagon 16 m across. */
export const STOCKADE = { r: 8, sides: 8 } as const;
/** The outer trench: a ring this far from the centre, dug `TRENCH_DEPTH` below the meadow. */
export const TRENCH = { r: 26, half: 2.4, depth: 0.75, water: 0.2 } as const;

const octagon = (): Point[] =>
  Array.from({ length: STOCKADE.sides }, (_, i) => {
    const a = (i / STOCKADE.sides) * Math.PI * 2 + Math.PI / 8;
    return v(Math.cos(a) * STOCKADE.r, Math.sin(a) * STOCKADE.r);
  });

const STOCKADE_PTS = octagon();
/** The last side of the ring is the gate. */
const gate = (): LandmarkPlacement => {
  const a = STOCKADE_PTS[STOCKADE_PTS.length - 1]!;
  const b = STOCKADE_PTS[0]!;
  return {
    id: 'fr_stockade_gate',
    x: (a.x + b.x) / 2,
    z: (a.z + b.z) / 2,
    rotY: -Math.atan2(b.z - a.z, b.x - a.x),
    pad: 4,
  };
};

const trenchRing = (): Point[] =>
  Array.from({ length: 33 }, (_, i) => {
    const a = (i / 32) * Math.PI * 2 + 1.2;
    return v(Math.cos(a) * TRENCH.r, Math.sin(a) * TRENCH.r);
  });

/** The trench holds its water: the surface 0.6 m under the meadow, the bed 0.8 m under it. */
const TRENCH_WATER: WaterBody = {
  level: -(TRENCH.depth - TRENCH.water),
  basins: [
    {
      polygon: ribbonRing(trenchRing(), TRENCH.half),
      depth: TRENCH.water,
      shelf: 1,
      bank: 1,
    },
  ],
};

/** The run beside the camp, west of the fort. */
const RUN_LINE: readonly Point[] = [
  v(-70, -350),
  v(-80, -220),
  v(-66, -100),
  v(-62, -20),
  v(-70, 60),
  v(-62, 130),
  v(-30, 250),
  v(0, 350),
];
const RUN_WATER: WaterBody = {
  level: -1.05,
  basins: [{ polygon: ribbonRing(RUN_LINE, 2), depth: 0.5, shelf: 2, bank: 4 }],
};

const MEADOW_WALLS: readonly Run[] = [
  // Seven panels; the eighth side is the gate.
  { ids: ['fr_stockade_a'], points: STOCKADE_PTS },
];

const MEADOW_LANDMARKS: LandmarkPlacement[] = [
  gate(),
  // The storehouse inside the stockade, 4 m across.
  { id: 'fr_log_crib', x: 4, z: -3, rotY: 0.3, pad: 3 },
  { id: 'rk_boulder_a', x: -230, z: 120, rotY: 0.4, pad: 1 },
  { id: 'rk_cluster', x: -270, z: 160, rotY: 1.9, pad: 1 },
  { id: 'rk_boulder_b', x: 90, z: 70, rotY: 2.6, pad: 1 },
];

const MEADOW_PROPS: PropPlacement[] = [
  // Inside the fort: the table (shown at the parley) with its candle, the rum cask, a swivel gun.
  { kind: 'table', x: 6, z: -6.6, rotY: 0.2, marker: 'm-table', prompt: 'Go to the table' },
  { kind: 'lantern', x: 7.4, z: -5.4, marker: 'm-table' },
  { kind: 'barrel', x: 2, z: 2, marker: 'm-cask', prompt: 'Take the rum' },
  { kind: 'gun', x: -4, z: -4.5, rotY: 0.6 },
  { kind: 'barrel', x: 5.5, z: 3.5 },
  { kind: 'bundle', x: 1.5, z: -4 },
  // The trench: spoil heaped on the outside and the line's gear beside it.
  { kind: 'bundle', x: -27.5, z: 7 },
  { kind: 'bundle', x: -26.5, z: 14 },
  { kind: 'barrel', x: -24, z: 3.5 },
  { kind: 'barrel', x: 24.5, z: -9 },
  { kind: 'trunk', x: 22, z: 12, rotY: 0.5 },
  { kind: 'spot', x: -24, z: 10, marker: 'm-trench', prompt: 'Take your place in the trench' },
];

function meadowTrees(): TreeScatter[] {
  const wood = ['tree_fr_oak_a', 'tree_fr_oak_b', 'tree_fr_chestnut', 'tree_fr_pine_a'];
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
    // The wooded hillside to the south-west and the woods to the south-east (60 yards off).
    lot('sw-hillside', 150, -250, 140, 100, 110),
    lot('se-woods', 110, 58, 52, 80, 74, { hole: { rx: 34, rz: 34 } }),
    lot('se-woods-far', 80, 130, 150, 90, 120),
    // The ring of woods round the open meadow.
    lot('north-ring', 70, 0, -330, 330, 40),
    lot('east-ring', 70, 330, -60, 40, 300),
    lot('west-ring', 50, -340, -150, 30, 190),
    lot('south-ring', 40, 0, 345, 300, 25),
  ];
}

export const MEADOWS_M5: LevelLayout = {
  terrain: MEADOWS_TERRAIN,
  packs: ['set-03-frontier', 'set-11-props'],
  // Open flat grass, the ground at 0 m; the hillside is the only rise.
  relief: 0,
  seed: 'terrain-frontier-m5',
  knolls: [{ x: -250, z: 140, r: 110, height: 14 }],
  waterBodies: [TRENCH_WATER, RUN_WATER],
  landmarks: MEADOW_LANDMARKS,
  walls: MEADOW_WALLS,
  fences: [],
  trees: meadowTrees(),
  props: MEADOW_PROPS,
  pads: [],
  roads: [{ points: [v(-390, 0), v(-250, -20), v(-120, -30), v(-40, -10)], width: 3 }],
  clear: [{ x: 0, z: 0, r: 60 }],
  beds: [{ sound: 'snd-trench-water', at: 'm-trench' }],
  greens: [],
};
