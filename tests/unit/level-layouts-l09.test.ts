import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { M21, M22, M23, M24 } from '../../src/missions/data/unreleased';
import type { MapDef, MissionDef } from '../../src/missions/schema';
import { allLayouts, layoutFor } from '../../src/level/layouts';
import { COWPENS_M22 } from '../../src/level/layouts/cowpens-m22';
import { EVACUATION_DAY_M24 } from '../../src/level/layouts/evacuation-day-m24';
import {
  KINGS_MOUNTAIN_M21,
  RIDGE_LENGTH,
  ridgePoint,
} from '../../src/level/layouts/kings-mountain-m21';
import { YORKTOWN_FIELD_M23 } from '../../src/level/layouts/yorktown-field-m23';
import { YORKTOWN_M23 } from '../../src/level/layouts/yorktown-m23';
import {
  blockBoxes,
  distance,
  distanceToPolyline,
  insidePolygon,
  scatterTrees,
  type KeepClear,
  type LevelLayout,
  type Point,
} from '../../src/level/layout';
import { knollHeight, levelHeightmap, signedDistance } from '../../src/level/terrain';
import { stagePlans } from '../../src/level/staged';
import { Rng } from '../../src/core/rng';
import type { Heightmap } from '../../src/core/terrain/heightmap';

/** Kit tables of every shipped pack that holds one: asset id to its bbox. */
function kitTable(): Set<string> {
  const out = new Set<string>();
  const root = join(__dirname, '../../public/packs');
  const walk = (dir: string): void => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.kit.json')) {
        const kit = JSON.parse(readFileSync(p, 'utf8')) as { assets?: Record<string, unknown> };
        for (const id of Object.keys(kit.assets ?? {})) out.add(id);
      }
    }
  };
  walk(root);
  return out;
}

const KITS = kitTable();

interface Case {
  name: string;
  layout: LevelLayout;
  mission: MissionDef;
  map: MapDef;
  /** Paths that only NPCs walk (they steer without colliders), allowed to cross a run. */
  npcPaths?: readonly string[];
}

const CASES: Case[] = [
  {
    name: 'M21 Kings Mountain',
    layout: KINGS_MOUNTAIN_M21,
    mission: M21,
    map: M21.map,
    npcPaths: ['p-prov-back'],
  },
  { name: 'M22 Cowpens', layout: COWPENS_M22, mission: M22, map: M22.map },
  { name: 'M23 stage 1 (Redoubts)', layout: YORKTOWN_M23, mission: M23, map: M23.map },
  {
    name: 'M23 stage 2 (Surrender Field)',
    layout: YORKTOWN_FIELD_M23,
    mission: M23,
    map: M23.stages![0]!.map,
  },
  { name: 'M24 Evacuation Day', layout: EVACUATION_DAY_M24, mission: M24, map: M24.map },
];

const heightmaps = new Map<LevelLayout, Heightmap>();
const ground = (c: Case): Heightmap => {
  let h = heightmaps.get(c.layout);
  if (!h) {
    h = levelHeightmap(c.layout, c.map.sizeMeters);
    heightmaps.set(c.layout, h);
  }
  return h;
};
const level = (l: LevelLayout): number => l.water?.level ?? 0;
const zone = (map: MapDef, id: string): { x: number; z: number; r: number } => {
  const z = map.zones.find((q) => q.id === id)!;
  if (z.shape !== 'circle') throw new Error(`${id} is not a circle`);
  return { x: z.center.x, z: z.center.z, r: z.radius };
};

describe('registry (L-09)', () => {
  it('finds a layout for every map of M21 to M24', () => {
    expect(layoutFor(M21.map.terrain, M21.id)).toBe(KINGS_MOUNTAIN_M21);
    expect(layoutFor(M22.map.terrain, M22.id)).toBe(COWPENS_M22);
    expect(layoutFor(M23.map.terrain, M23.id)).toBe(YORKTOWN_M23);
    expect(layoutFor(M23.stages![0]!.map.terrain, M23.id)).toBe(YORKTOWN_FIELD_M23);
    expect(layoutFor(M24.map.terrain, M24.id)).toBe(EVACUATION_DAY_M24);
  });

  it('lists the stages of M23 in order for the staged level', () => {
    expect(stagePlans(M23).map((p) => [p.stage, p.layout])).toEqual([
      ['start', YORKTOWN_M23],
      ['st-field', YORKTOWN_FIELD_M23],
    ]);
    expect(stagePlans(M21).map((p) => p.stage)).toEqual(['start']);
  });

  it('has a distinct terrain seed and crop id for each layout', () => {
    const all = allLayouts();
    expect(new Set(all.map((l) => l.layout.seed)).size).toBe(all.length);
    expect(new Set(all.map((l) => l.key)).size).toBe(all.length);
  });
});

describe.each(CASES)('$name layout', (c) => {
  const { layout, map } = c;

  it('uses only kit ids the shipped packs list', () => {
    const used = new Set<string>();
    for (const l of layout.landmarks) used.add(l.id);
    for (const r of [...layout.walls, ...layout.fences]) for (const id of r.ids) used.add(id);
    for (const s of layout.trees) for (const id of s.species) used.add(id);
    expect([...used].filter((id) => !KITS.has(id))).toEqual([]);
  });

  it('keeps every landmark inside the map and clear of roads', () => {
    const [w, d] = map.sizeMeters;
    for (const l of layout.landmarks) {
      expect(Math.abs(l.x), `${l.id} x`).toBeLessThan(w / 2);
      expect(Math.abs(l.z), `${l.id} z`).toBeLessThan(d / 2);
      if (l.walk || (l.pad ?? 8) < 5) continue;
      for (const r of layout.roads) {
        expect(
          distanceToPolyline(l, r.points as readonly Point[]),
          `${l.id} on a road`,
        ).toBeGreaterThan(5.5);
      }
    }
  });

  it('puts no two buildings on top of each other', () => {
    const solid = layout.landmarks.filter((l) => l.collide !== false && !l.walk);
    for (let i = 0; i < solid.length; i++) {
      for (let j = i + 1; j < solid.length; j++) {
        const a = solid[i]!;
        const b = solid[j]!;
        const need = ((a.pad ?? 8) + (b.pad ?? 8)) * 0.5;
        expect(distance(a, b), `${a.id} and ${b.id} at ${a.x},${a.z}`).toBeGreaterThan(
          Math.min(need, 7),
        );
      }
    }
  });

  it('shows only markers the mission has', () => {
    const ids = new Set(map.markers.map((m) => m.id));
    for (const p of layout.props) if (p.marker) expect(ids.has(p.marker)).toBe(true);
  });

  it('stands the player on dry ground at the spawn', () => {
    if (!layout.water) return;
    const g = ground(c);
    expect(g.sampleSurface(map.spawn.position.x, map.spawn.position.z)).toBeGreaterThan(
      level(layout) + 0.5,
    );
  });

  it('keeps zones dry', () => {
    if (!layout.water) return;
    const g = ground(c);
    for (const z of map.zones) {
      if (z.shape !== 'circle' || z.footing) continue;
      expect(g.sampleSurface(z.center.x, z.center.z), `zone ${z.id}`).toBeGreaterThan(
        level(layout) + 0.2,
      );
    }
  });

  it('keeps every landmark out of the water, except decks over it', () => {
    if (!layout.water) return;
    const g = ground(c);
    for (const l of layout.landmarks) {
      if (l.walk) continue;
      expect(g.sampleSurface(l.x, l.z), `${l.id} at ${l.x},${l.z} in water`).toBeGreaterThan(
        level(layout) + 0.4,
      );
    }
  });

  it('holds land above the water outside its basins (no puddle lakes)', () => {
    if (!layout.basins) return;
    const g = ground(c);
    const L = level(layout);
    const rng = new Rng(`probe/${layout.seed}`);
    const [w, d] = map.sizeMeters;
    for (let i = 0; i < 400; i++) {
      const p = { x: (rng.next() - 0.5) * (w - 4), z: (rng.next() - 0.5) * (d - 4) };
      const nearBasin = layout.basins.some((b) => signedDistance(p, b.polygon) > -(b.bank + 6));
      if (!nearBasin) expect(g.sampleSurface(p.x, p.z)).toBeGreaterThan(L + 0.5);
    }
  });

  it('keeps every path clear of wall and fence runs, except NPC-only paths', () => {
    const runs = [...layout.walls, ...layout.fences];
    for (const path of map.paths) {
      if (c.npcPaths?.includes(path.id)) continue;
      for (let i = 0; i + 1 < path.points.length; i++) {
        const a = path.points[i]!;
        const b = path.points[i + 1]!;
        const n = Math.max(1, Math.ceil(distance(a, b) / 3));
        for (let k = 0; k <= n; k++) {
          const p = { x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n };
          for (const r of runs) {
            expect(
              distanceToPolyline(p, r.points),
              `${path.id} at ${p.x.toFixed(0)},${p.z.toFixed(0)} crosses a run`,
            ).toBeGreaterThan(2.2);
          }
        }
      }
    }
  });

  it('scatters trees deterministically and off its streets, markers and greens', () => {
    const clear: KeepClear = {
      circles: [...layout.clear],
      polygons: [...layout.greens],
      lines: layout.roads.flatMap((r) =>
        r.points ? [{ points: r.points, half: r.width / 2 + 3 }] : [],
      ),
    };
    for (const s of layout.trees) {
      const run = (): ReturnType<typeof scatterTrees> => {
        const r = new Rng(`level/${layout.terrain}`).fork(s.seed);
        return scatterTrees(s, clear, () => r.next());
      };
      const a = run();
      expect(a).toEqual(run());
      expect(a.length, `${s.seed} fills most of its count`).toBeGreaterThan(s.count * 0.5);
      for (const t of a) for (const g of layout.greens) expect(insidePolygon(t, g)).toBe(false);
    }
  });

  it('stays inside the Low preset budget (draws and colliders)', () => {
    const trees = layout.trees.reduce((n, s) => n + s.count, 0);
    const pieces = [...layout.walls, ...layout.fences].reduce((n, r) => {
      let len = 0;
      for (let i = 0; i + 1 < r.points.length; i++) len += distance(r.points[i]!, r.points[i + 1]!);
      return n + len / 4;
    }, 0);
    expect(layout.landmarks.length).toBeLessThanOrEqual(120);
    expect(trees).toBeLessThanOrEqual(620);
    expect(pieces).toBeLessThanOrEqual(420);
  });

  it('has no slope the controller cannot walk (45 degrees) outside its carved banks', () => {
    const g = ground(c);
    const [w, d] = map.sizeMeters;
    let steep = 0;
    let n = 0;
    for (let x = -w / 2 + 8; x < w / 2 - 8; x += 6) {
      for (let z = -d / 2 + 8; z < d / 2 - 8; z += 6) {
        n++;
        const h = g.sampleSurface(x, z);
        const dx = Math.abs(g.sampleSurface(x + 3, z) - h) / 3;
        const dz = Math.abs(g.sampleSurface(x, z + 3) - h) / 3;
        // Water banks are meant to be steep; count only land cells well away from the water.
        if (layout.water && h < level(layout) + 3) continue;
        if (Math.hypot(dx, dz) > Math.tan((40 * Math.PI) / 180)) steep++;
      }
    }
    expect(steep / n).toBeLessThan(0.01);
  });
});

describe('M21 Kings Mountain', () => {
  const c = CASES[0]!;

  it('puts the ridge on its 54 degree bearing, 550 m long, from the south-western summit', () => {
    expect(RIDGE_LENGTH).toBe(550);
    // The script's table: t 270 o 85 is the spawn, t 270 o 62 the foot, t 500 o 0 the clearing.
    const near = (p: Point, q: Point): number => distance(p, q);
    expect(near(ridgePoint(270, 85), { x: 46, z: 72 })).toBeLessThan(1.5);
    expect(near(ridgePoint(270, 62), { x: 32, z: 53 })).toBeLessThan(1.5);
    expect(near(ridgePoint(500, 0), { x: 182, z: -132 })).toBeLessThan(1.5);
    expect(near(ridgePoint(270, 0), { x: -4, z: 3 })).toBeLessThan(1.5);
    expect(near(ridgePoint(0, 0), { x: -222, z: 162 })).toBeLessThan(0.5);
  });

  it('raises the crest 17 m or more over the ground 100 m out, the summit highest', () => {
    const g = ground(c);
    const crest = (t: number): number => {
      const p = ridgePoint(t, 0);
      return g.sampleSurface(p.x, p.z);
    };
    const flank = (t: number, o: number): number => {
      const p = ridgePoint(t, o);
      return g.sampleSurface(p.x, p.z);
    };
    for (const t of [60, 150, 270, 380]) {
      expect(crest(t) - flank(t, 100), `t ${t} SE`).toBeGreaterThanOrEqual(17);
      expect(crest(t) - flank(t, -100), `t ${t} NW`).toBeGreaterThanOrEqual(15);
    }
    expect(crest(60)).toBeGreaterThan(crest(380) + 1);
    // The spawn is on near-level ground at the foot of the climb.
    expect(Math.abs(flank(270, 85) - flank(270, 100))).toBeLessThan(2.5);
  });

  it('climbs to the rock band at a walkable grade (under 35 degrees on the Patriot route)', () => {
    const g = ground(c);
    for (const pid of ['p-fall']) {
      const pts = M21.map.paths.find((p) => p.id === pid)!.points;
      for (let i = 0; i + 1 < pts.length; i++) {
        const a = pts[i]!;
        const b = pts[i + 1]!;
        const run = distance(a, b);
        const rise = Math.abs(g.sampleSurface(b.x, b.z) - g.sampleSurface(a.x, a.z));
        expect(Math.atan2(rise, run), `${pid} leg ${i}`).toBeLessThan((35 * Math.PI) / 180);
      }
    }
  });

  it('closes the crest to the Patriot with a band of rocks and a block, short of the clearing end', () => {
    const rocks = KINGS_MOUNTAIN_M21.landmarks.filter(
      (l) =>
        l.id.startsWith('rk_') && distanceToPolyline(l, KINGS_MOUNTAIN_M21.blocks![0]!.points) < 25,
    );
    const block = KINGS_MOUNTAIN_M21.blocks![0]!;
    expect(blockBoxes(block).length).toBeGreaterThanOrEqual(2);
    const crestZone = M21.map.zones.find((z) => z.id === 'z-crest')!;
    if (crestZone.shape !== 'box') throw new Error('z-crest is a box');
    expect(KINGS_MOUNTAIN_M21.walls).toEqual([]);
    expect(rocks.length).toBeGreaterThanOrEqual(30);
    for (const p of [...rocks, ...block.points]) {
      // The Loyalist line's crest box is 18 m wide: the band stands outside it.
      expect(distance(p, crestZone.center), 'band inside the crest box').toBeGreaterThan(9);
    }
    // The segment spawn on the crest at t 450 is not boxed in, and the Patriot zones are outside.
    const seg = M21.segments![0]!.spawn.position;
    expect(distanceToPolyline(seg, block.points)).toBeGreaterThan(30);
    for (const id of ['z-slope-high', 'z-slope-low', 'z-foot', 'z-spring-2', 'z-ne-view']) {
      const z = zone(M21.map, id);
      expect(distanceToPolyline(z, block.points), id).toBeGreaterThan(z.r - 2);
    }
    // The band ends at t 400, the block with it.
    const far = Math.max(...rocks.map((r) => distance(r, ridgePoint(60, 13))));
    expect(far).toBeLessThan(345);
  });

  it('draws the wagons across the camp end and leaves the clearing open', () => {
    const camp = zone(M21.map, 'z-camp');
    // The wagons are the set-11 army wagons now (landmarks), no longer placeholder carts.
    const carts = KINGS_MOUNTAIN_M21.landmarks.filter((p) => p.id.startsWith('pr_wagon_'));
    expect(KINGS_MOUNTAIN_M21.props.some((p) => p.kind === 'cart')).toBe(false);
    expect(carts.length).toBeGreaterThanOrEqual(3);
    for (const p of carts) expect(distance(p, camp)).toBeLessThan(camp.r + 40);
    const clearing = zone(M21.map, 'z-clearing');
    const g = ground(c);
    // The clearing is levelled: flat to within a metre over its radius.
    const h0 = g.sampleSurface(clearing.x, clearing.z);
    for (const [dx, dz] of [
      [20, 0],
      [-20, 0],
      [0, 20],
      [0, -20],
    ] as const) {
      expect(Math.abs(g.sampleSurface(clearing.x + dx, clearing.z + dz) - h0)).toBeLessThan(1);
    }
  });
});

describe('M22 Cowpens', () => {
  const c = CASES[1]!;

  it('runs the road along the fight diagonal through the Continental line and the screen', () => {
    const road = COWPENS_M22.roads[0]!.points!;
    for (const p of [
      { x: -105, z: -105 },
      { x: 55, z: 55 },
      { x: 225, z: 225 },
    ]) {
      expect(distanceToPolyline(p, road)).toBeLessThan(1);
    }
  });

  it('raises the two shallow crests across the road, the first behind the militia', () => {
    const sum = (x: number, z: number): number =>
      COWPENS_M22.knolls!.reduce((s, k) => s + knollHeight(k, x, z), 0);
    // Along the crest line (perpendicular to the diagonal), 0 and 60 m off the road.
    const first = (t: number): number => sum(-105 + Math.SQRT1_2 * t, -105 - Math.SQRT1_2 * t);
    const second = (t: number): number => sum(-142 + Math.SQRT1_2 * t, -142 - Math.SQRT1_2 * t);
    expect(first(0)).toBeGreaterThan(2);
    expect(first(50)).toBeGreaterThan(1.5);
    expect(second(0)).toBeGreaterThan(1.5);
    // Both are low: under 5 m of added relief. No kit building anywhere.
    expect(first(0)).toBeLessThan(5);
    expect(COWPENS_M22.landmarks.filter((l) => l.id !== 'pr_gun_6pdr')).toHaveLength(0);
    // A hollow behind the second crest stays in the scattering of zones.
    const hollow = zone(M22.map, 'z-hollow');
    expect(distance(hollow, { x: -142, z: -142 })).toBeLessThan(40);
    void c;
  });

  it('lights the mess fire where the script puts it and ties the horses among trees', () => {
    const fire = zone(M22.map, 'z-fire');
    const braziers = COWPENS_M22.props.filter((p) => p.kind === 'brazier');
    expect(braziers.some((b) => distance(b, fire) < 3)).toBe(true);
    const horse = M22.map.markers.find((m) => m.id === 'm-horses')!;
    const at = horse.at as { x: number; z: number };
    const trees = COWPENS_M22.trees.find((t) => t.seed === 'horse-trees')!;
    expect(distance({ x: trees.cx, z: trees.cz }, at)).toBeLessThan(15);
  });
});

describe('M23 Redoubt 10', () => {
  const c = CASES[2]!;
  const L = level(YORKTOWN_M23);

  it('builds Redoubt 10 as a 30 m square with the parapet climb and the rear gate open', () => {
    const runs = YORKTOWN_M23.fences;
    const near = (p: Point): number =>
      Math.min(...runs.map((r) => distanceToPolyline(p, r.points)));
    // The parapet (east face) and the rear gate stand open: nothing within 4 m of their centres.
    expect(near({ x: 15, z: -260 })).toBeGreaterThan(4);
    expect(near({ x: -15, z: -270 })).toBeGreaterThan(4);
    // The faces are closed elsewhere: the north, south and east wall mid-points.
    expect(near({ x: 0, z: -275 })).toBeLessThan(0.5);
    expect(near({ x: 0, z: -245 })).toBeLessThan(0.5);
    expect(near({ x: 15, z: -272 })).toBeLessThan(0.5);
    // The work's centre is inside and open.
    const work = zone(M23.map, 'z-work');
    expect(near(work)).toBeGreaterThan(12);
    // The abatis has its cut passage right where the approach comes in (`z-abatis`).
    const abatis = YORKTOWN_M23.fences.filter((r) => r.ids[0]!.startsWith('ys_abatis'));
    expect(abatis.length).toBeGreaterThanOrEqual(2);
    const gate = zone(M23.map, 'z-abatis');
    for (const r of abatis) expect(distanceToPolyline(gate, r.points)).toBeGreaterThan(5);
  });

  it('builds Redoubt 9 as a pentagon of about 94 m perimeter with an abatis and a break toward the French', () => {
    const r9 = zone(M23.map, 'z-r9-work');
    const works = YORKTOWN_M23.fences.filter(
      (r) => r.points.every((p) => distance(p, r9) < 18) && r.ids[0]!.startsWith('ys_parapet'),
    );
    expect(works.length).toBeGreaterThanOrEqual(5);
    let perimeter = 0;
    for (const r of works)
      for (let i = 0; i + 1 < r.points.length; i++)
        perimeter += distance(r.points[i]!, r.points[i + 1]!);
    // Five faces of 18.8 m less the 6 m break: about 88 m (the script's 94 m perimeter is a G).
    expect(perimeter).toBeGreaterThan(80);
    expect(perimeter).toBeLessThan(100);
    const abatisZone = zone(M23.map, 'z-r9-abatis');
    const abatis = YORKTOWN_M23.fences.filter(
      (r) => r.ids[0]!.startsWith('ys_abatis') && r.points.some((p) => distance(p, r9) < 40),
    );
    expect(abatis.length).toBe(2);
    for (const r of abatis) expect(distanceToPolyline(abatisZone, r.points)).toBeGreaterThan(3);
  });

  it('shows the York River on the north edge and keeps the Laurens route dry', () => {
    const g = ground(c);
    expect(g.sampleSurface(0, -390)).toBeLessThan(L);
    expect(g.sampleSurface(-300, -390)).toBeLessThan(L);
    const route = M23.map.paths.find((p) => p.id === 'p-laurens')!.points;
    for (const p of route) expect(g.sampleSurface(p.x, p.z)).toBeGreaterThan(L + 0.8);
    // Redoubt 10 stands on a bluff above the river.
    expect(g.sampleSurface(0, -260)).toBeGreaterThan(g.sampleSurface(0, -330) + 0.5);
  });

  it('digs the ditch in front of the east face and keeps the siege lines apart from the starts', () => {
    const ditch = YORKTOWN_M23.knolls!.filter((k) => k.height < 0);
    expect(ditch.length).toBeGreaterThanOrEqual(4);
    const z = zone(M23.map, 'z-ditch');
    expect(Math.min(...ditch.map((k) => distance(k, z)))).toBeLessThan(8);
    const start = zone(M23.map, 'z-start');
    for (const r of YORKTOWN_M23.fences) {
      if (r.ids[0]!.startsWith('ys_abatis')) continue;
      expect(distanceToPolyline(start, r.points)).toBeGreaterThan(8);
    }
    const fr = zone(M23.map, 'z-fr-start');
    for (const r of YORKTOWN_M23.fences) {
      expect(distanceToPolyline(fr, r.points)).toBeGreaterThan(14);
    }
  });
});

describe('M23 Surrender Field', () => {
  const c = CASES[3]!;

  it('keeps the road corridor open: no building, run or tree within 90 m of Surrender Road', () => {
    const road = YORKTOWN_FIELD_M23.roads[0]!.points!;
    for (const l of YORKTOWN_FIELD_M23.landmarks) {
      expect(distanceToPolyline(l, road), l.id).toBeGreaterThan(90);
    }
    for (const r of YORKTOWN_FIELD_M23.fences) {
      for (const p of r.points) expect(distanceToPolyline(p, road)).toBeGreaterThan(90);
    }
    const clear: KeepClear = {
      circles: [...YORKTOWN_FIELD_M23.clear],
      polygons: [...YORKTOWN_FIELD_M23.greens],
      lines: [{ points: road, half: 10 }],
    };
    for (const s of YORKTOWN_FIELD_M23.trees) {
      const rng = new Rng(`level/${YORKTOWN_FIELD_M23.terrain}`).fork(s.seed);
      for (const t of scatterTrees(s, clear, () => rng.next())) {
        expect(distanceToPolyline(t, road), `${s.seed} tree on the road side`).toBeGreaterThan(90);
      }
    }
  });

  it('follows the British column route and stands level', () => {
    const route = M23.stages![0]!.map.paths.find((p) => p.id === 'p-field-brit')!.points;
    const road = YORKTOWN_FIELD_M23.roads[0]!.points!;
    for (const p of route) expect(distanceToPolyline(p, road)).toBeLessThan(1);
    const g = ground(c);
    const hs = route.map((p) => g.sampleSurface(p.x, p.z));
    expect(Math.max(...hs) - Math.min(...hs)).toBeLessThan(4);
  });
});

describe('M24 Evacuation Day', () => {
  const c = CASES[4]!;
  const L = level(EVACUATION_DAY_M24);

  it('puts the script landmarks where its map table puts them', () => {
    const one = (id: string): { x: number; z: number } =>
      EVACUATION_DAY_M24.landmarks.find((l) => l.id === id)!;
    expect(distance(one('bldg_tavern'), { x: 35, z: -175 })).toBeLessThan(1);
    // Fraunces Tavern and the City Hall move a few metres off their table points, off the streets.
    expect(distance(one('ny_fraunces_tavern'), { x: 110, z: 135 })).toBeLessThan(20);
    expect(distance(one('ny_city_hall'), { x: 90, z: -95 })).toBeLessThan(20);
    // The flagstaff stands at the post and the ladder beside it (the `m-ladder` marker is 6 m off).
    const staff = EVACUATION_DAY_M24.props.find((p) => p.kind === 'flagstaff')!;
    expect(distance(staff, { x: -20, z: 210 })).toBeLessThan(1);
    const ladder = EVACUATION_DAY_M24.props.find((p) => p.kind === 'ladder')!;
    const m = M24.map.markers.find((q) => q.id === 'm-ladder')!.at as { x: number; z: number };
    expect(distance(ladder, m)).toBeLessThan(4);
  });

  it('leaves the lane to the staff open: no building on or beside it', () => {
    const lane = M24.map.zones.find((z) => z.id === 'z-lane')!;
    if (lane.shape !== 'polygon') throw new Error('z-lane is a polygon');
    const ring = lane.points.map((p) => ({ x: p.x, z: p.z }));
    const march = M24.map.paths.find((p) => p.id === 'p-broadway')!.points;
    for (const l of EVACUATION_DAY_M24.landmarks) {
      expect(insidePolygon(l, ring), `${l.id} at ${l.x},${l.z} in the lane`).toBe(false);
      expect(
        distanceToPolyline(l, march),
        `${l.id} at ${l.x},${l.z} too near the march`,
      ).toBeGreaterThan(14);
    }
  });

  it('keeps every play zone clear of buildings and the fort walls open at the lane', () => {
    for (const z of M24.map.zones) {
      if (z.shape !== 'circle') continue;
      for (const l of EVACUATION_DAY_M24.landmarks) {
        if (l.walk || l.id.startsWith('lm_headstones')) continue;
        expect(distance(l, z.center), `${l.id} inside ${z.id}`).toBeGreaterThan(
          Math.min(z.radius, 14) * 0.6,
        );
      }
    }
    // Both gates stand open where the paths and the Loyalist family go.
    const walls = EVACUATION_DAY_M24.fences;
    const near = (p: Point): number =>
      Math.min(...walls.map((r) => distanceToPolyline(p, r.points)));
    expect(near({ x: -20, z: 195 })).toBeGreaterThan(8);
    expect(near({ x: -65, z: 243 })).toBeGreaterThan(5);
    // The staff and the trunk marker are inside the walls, the post circle is walkable.
    expect(near({ x: -20, z: 210 })).toBeGreaterThan(8);
    expect(near({ x: -55, z: 225 })).toBeGreaterThan(6);
  });

  it('shows the harbour and the Hudson, the boats offshore, the quay and the steps dry', () => {
    const g = ground(c);
    for (const id of ['m-boats', 'm-boats-away']) {
      const m = M24.map.markers.find((q) => q.id === id)!.at as { x: number; z: number };
      expect(g.sampleSurface(m.x, m.z), id).toBeLessThan(L - 0.5);
    }
    // The Hudson beyond the quay, west of the shore.
    expect(g.sampleSurface(-285, 20)).toBeLessThan(L - 0.5);
    for (const id of ['z-queue', 'z-clerk', 'z-other', 'z-gang', 'z-steps', 'z-post']) {
      const z = zone(M24.map, id);
      expect(g.sampleSurface(z.x, z.z), id).toBeGreaterThan(L + 0.4);
    }
    // The quay piers reach into the water: their far ends are over it, their inland ends on land.
    const piers = EVACUATION_DAY_M24.landmarks.filter(
      (l) => l.id.startsWith('ny_wharf') || l.id === 'ny_quay',
    );
    expect(piers.length).toBe(3);
    for (const p of piers) {
      expect(g.sampleSurface(p.x, p.z)).toBeGreaterThan(L + 0.4);
      expect(g.sampleSurface(p.x - 12, p.z)).toBeLessThan(L - 0.3);
    }
  });

  it('keeps Broadway level and the Common open', () => {
    const g = ground(c);
    const march = M24.map.paths.find((p) => p.id === 'p-broadway')!.points;
    const hs = march.map((p) => g.sampleSurface(p.x, p.z));
    // Folded Broadway climbs gently: no step of more than 1.5 m between neighbouring points.
    for (let i = 0; i + 1 < hs.length; i++) expect(Math.abs(hs[i + 1]! - hs[i]!)).toBeLessThan(1.5);
    const common = { x: 40, z: -400 };
    for (const l of EVACUATION_DAY_M24.landmarks) expect(distance(l, common)).toBeGreaterThan(60);
  });

  it('dresses the burned district with huts and cellar holes only, none near the quay crowd', () => {
    const huts = EVACUATION_DAY_M24.landmarks.filter((l) => l.id.startsWith('ny_hut_canvas'));
    expect(huts.length).toBeGreaterThanOrEqual(5);
    const quay = zone(M24.map, 'z-quay-crowd');
    for (const h of huts) {
      expect(h.x).toBeGreaterThan(-200);
      expect(distance(h, quay)).toBeGreaterThan(quay.r);
    }
    expect(EVACUATION_DAY_M24.knolls!.filter((k) => k.height < 0).length).toBeGreaterThanOrEqual(6);
  });
});
