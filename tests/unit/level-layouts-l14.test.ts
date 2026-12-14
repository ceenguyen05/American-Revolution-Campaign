import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { M3, M4 } from '../../src/missions/data/unreleased';
import type { MapDef } from '../../src/missions/schema';
import { layoutFor } from '../../src/level/layouts';
import {
  FORD_HALF,
  ROAD_SOUTH_ID,
  ROAD_SOUTH_M3,
  ROAD_SPOTS,
  WATER_LEVEL,
} from '../../src/level/layouts/road-south-m3';
import {
  GLEN_M4,
  GLEN_SPOTS,
  GREAT_MEADOWS_ID,
  MEADOWS_M5,
  MEADOWS_STAGE,
  RAVINE,
  STOCKADE,
  TRENCH,
} from '../../src/level/layouts/great-meadows-m4';
import {
  distance,
  distanceToPolyline,
  scatterTrees,
  type KeepClear,
  type LevelLayout,
  type Point,
} from '../../src/level/layout';
import { levelHeightmap } from '../../src/level/terrain';
import { Rng } from '../../src/core/rng';

function kitTable(): Set<string> {
  const out = new Set<string>();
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
  walk(join(__dirname, '../../public/packs'));
  return out;
}
const KITS = kitTable();
const MEADOWS_MAP: MapDef = M4.stages!.find((s) => s.id === MEADOWS_STAGE)!.map;

const centre = (map: MapDef, id: string): Point => {
  const z = map.zones.find((q) => q.id === id)!;
  if (z.shape === 'polygon') throw new Error('polygon');
  return { x: z.center.x, z: z.center.z };
};
const markerAt = (map: MapDef, id: string): Point =>
  map.markers.find((m) => m.id === id)!.at as Point;

/** The trees assemble.ts would place: the layout's circles, the map's zones, the spawn and roads. */
function placedTrees(layout: LevelLayout, map: MapDef): Array<{ x: number; z: number; s: number }> {
  const clear: KeepClear = {
    circles: [
      ...layout.clear,
      ...map.zones.flatMap((z) =>
        z.shape === 'circle' ? [{ x: z.center.x, z: z.center.z, r: z.radius }] : [],
      ),
      { x: map.spawn.position.x, z: map.spawn.position.z, r: 10 },
    ],
    polygons: [...layout.greens],
    lines: layout.roads.flatMap((r) =>
      r.points ? [{ points: r.points, half: r.width / 2 + 3 }] : [],
    ),
  };
  const out: Array<{ x: number; z: number; s: number }> = [];
  for (const sc of layout.trees) {
    const r = new Rng(`level/${layout.terrain}`).fork(sc.seed);
    for (const t of scatterTrees(sc, clear, () => r.next()))
      out.push({ x: t.x, z: t.z, s: (t as { scale?: number }).scale ?? 1 });
  }
  return out;
}

describe('M3 and M4 registry', () => {
  it('has a layout for every crop', () => {
    expect(M3.id).toBe(ROAD_SOUTH_ID);
    expect(layoutFor(M3.map.terrain, M3.id)).toBe(ROAD_SOUTH_M3);
    expect(M4.id).toBe(GREAT_MEADOWS_ID);
    expect(layoutFor(M4.map.terrain, M4.id)).toBe(GLEN_M4);
    expect(layoutFor(MEADOWS_MAP.terrain, M4.id, MEADOWS_STAGE)).toBe(MEADOWS_M5);
  });

  it('uses only kit ids the shipped packs list', () => {
    for (const l of [ROAD_SOUTH_M3, GLEN_M4, MEADOWS_M5]) {
      const used = [
        ...l.landmarks.map((p) => p.id),
        ...l.walls.flatMap((r) => r.ids),
        ...l.fences.flatMap((r) => r.ids),
        ...l.trees.flatMap((t) => t.species),
      ];
      expect(
        used.filter((id) => !KITS.has(id)),
        l.terrain,
      ).toEqual([]);
    }
  });

  it('stays inside the Low preset budget', () => {
    for (const l of [ROAD_SOUTH_M3, GLEN_M4, MEADOWS_M5]) {
      expect(
        l.trees.reduce((n, s) => n + s.count, 0),
        l.terrain,
      ).toBeLessThanOrEqual(620);
      expect(l.landmarks.length, l.terrain).toBeLessThanOrEqual(120);
      expect(l.props.length, l.terrain).toBeLessThanOrEqual(80);
    }
  });
});

describe('M3 The Road South', () => {
  const map = M3.map;
  const g = levelHeightmap(ROAD_SOUTH_M3, map.sizeMeters);

  it('puts the wagon, the cart and the interact prompts where the data has them', () => {
    const wagon = ROAD_SOUTH_M3.props.find((p) => p.kind === 'wagon')!;
    expect(distance(wagon, ROAD_SPOTS.wagon)).toBeLessThan(8);
    const stuck = ROAD_SOUTH_M3.props.find((p) => p.marker === 'm-stuck')!;
    expect(distance(stuck, markerAt(map, 'm-stuck'))).toBeLessThan(0.5);
    expect(stuck.prompt).toBeTruthy();
    const store = ROAD_SOUTH_M3.landmarks.find((l) => l.id === 'fr_farmhouse')!;
    // The store's door (east face) is a few metres from the keeper.
    const keeper = M3.actors!.find((a) => a.id === 'keeper')!.spawn.position;
    expect(distance(store, keeper)).toBeLessThan(10);
    expect(distance(store, keeper)).toBeGreaterThan(4);
  });

  it('holds the spawn, the zones, the cast and the party on dry ground', () => {
    const dry = (p: Point, what: string): void =>
      expect(g.sampleSurface(p.x, p.z), what).toBeGreaterThan(WATER_LEVEL + 0.3);
    dry(map.spawn.position, 'spawn');
    for (const z of map.zones) if (z.shape === 'circle' && z.id !== 'z-ford') dry(z.center, z.id);
    for (const a of M3.actors ?? []) dry(a.spawn.position, a.id);
    for (const grp of M3.groups ?? []) dry(grp.spawn.position, grp.id);
  });

  it('lays a wading ford where the road crosses the creek, deep water either side', () => {
    const ford = ROAD_SPOTS.ford;
    const at = (x: number): number => g.sampleSurface(x, ford.z);
    for (const x of [-FORD_HALF + 3, 0, FORD_HALF - 3]) {
      expect(at(x), `ford at ${x}`).toBeLessThan(WATER_LEVEL);
      expect(WATER_LEVEL - at(x)).toBeLessThan(1);
    }
    for (const x of [-120, -40, 40, 120]) expect(WATER_LEVEL - at(x)).toBeGreaterThan(1.2);
    expect(distanceToPolyline(ford, ROAD_SOUTH_M3.roads[0]!.points!)).toBeLessThan(1);
  });

  it('keeps the camp and the claim built, the party unbuilt', () => {
    const camp = ROAD_SOUTH_M3.props.filter((p) => distance(p, ROAD_SPOTS.camp) < 40);
    expect(camp.some((p) => p.kind === 'tent')).toBe(true);
    expect(camp.some((p) => p.kind === 'fire')).toBe(true);
    expect(ROAD_SOUTH_M3.landmarks.some((l) => l.id === 'fr_log_cabin')).toBe(true);
    // The halt stays open ground: nothing within 6 m of it.
    for (const p of ROAD_SOUTH_M3.props)
      expect(distance(p, ROAD_SPOTS.halt), p.kind).toBeGreaterThan(6);
    for (const l of ROAD_SOUTH_M3.landmarks)
      expect(distance(l, ROAD_SPOTS.halt), l.id).toBeGreaterThan(8);
  });
});

describe('M4 The Glen (map 1)', () => {
  const map = M4.map;
  const g = levelHeightmap(GLEN_M4, map.sizeMeters);
  const trees = placedTrees(GLEN_M4, map);

  it('has the ravine between the ledge and its far end, deep and wide', () => {
    const axis = [RAVINE.from, RAVINE.to];
    const rim = g.sampleSurface(60, -30);
    for (const t of [0.2, 0.5, 0.8]) {
      const p = {
        x: RAVINE.from.x + (RAVINE.to.x - RAVINE.from.x) * t,
        z: RAVINE.from.z + (RAVINE.to.z - RAVINE.from.z) * t,
      };
      expect(rim - g.sampleSurface(p.x, p.z), `depth at t ${t}`).toBeGreaterThan(5);
    }
    expect(distanceToPolyline(GLEN_SPOTS.ledge, axis)).toBeGreaterThan(20);
    expect(distance(centre(map, 'z-ravine-end'), GLEN_SPOTS.rimEnd)).toBeLessThan(25);
  });

  it('keeps the camp, the ledge and the actors on land with the camp plain', () => {
    for (const id of ['z-indian-camp', 'z-ledge'])
      expect(g.sampleSurface(centre(map, id).x, centre(map, id).z)).toBeDefined();
    const kinds = new Set(
      GLEN_M4.props.filter((p) => distance(p, GLEN_SPOTS.camp) < 40).map((p) => p.kind),
    );
    expect([...kinds].sort()).toEqual(['bundle', 'fire', 'log']);
  });

  it('never shows the ravine floor in the neutral card (c-glen-card)', () => {
    const card = M4.cutscenes.find((c) => c.id === 'c-glen-card')!;
    expect(card.shots.length).toBe(3);
    const floor = (p: Point): boolean =>
      p.x > RAVINE.from.x + 10 &&
      p.x < RAVINE.to.x - 10 &&
      distanceToPolyline(p, [RAVINE.from, RAVINE.to]) < 28;
    const groundAt = (x: number, z: number): number => g.sampleSurface(x, z);
    // A crown covers a ray if it passes through a sphere over the tree (0.62 of 20 m, radius 0.38).
    const covered = (a: V3, b: V3): boolean =>
      trees.some((t) => {
        const H = 20 * t.s;
        const c = { x: t.x, y: groundAt(t.x, t.z) + 0.62 * H, z: t.z };
        const R = 0.38 * H;
        const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
        const f = { x: a.x - c.x, y: a.y - c.y, z: a.z - c.z };
        const A = d.x * d.x + d.y * d.y + d.z * d.z;
        const B = 2 * (f.x * d.x + f.y * d.y + f.z * d.z);
        const C = f.x * f.x + f.y * f.y + f.z * f.z - R * R;
        const disc = B * B - 4 * A * C;
        if (disc < 0) return false;
        const s = Math.sqrt(disc);
        const t1 = (-B - s) / (2 * A);
        const t2 = (-B + s) / (2 * A);
        return (t1 >= 0 && t1 <= 1) || (t2 >= 0 && t2 <= 1) || (t1 < 0 && t2 > 1);
      });
    let exposed = 0;
    let looked = 0;
    for (const shot of card.shots) {
      const from = shot.from as V3;
      const look = shot.lookAt as V3;
      const fwd = norm({ x: look.x - from.x, y: look.y - from.y, z: look.z - from.z });
      const right = norm({ x: fwd.z, y: 0, z: -fwd.x });
      const up = { x: 0, y: 1, z: 0 };
      // A wide frame: 100 degrees across, 64 down, so a wider lens than the game's does not slip past.
      for (let i = -4; i <= 4; i++) {
        for (let j = -3; j <= 3; j++) {
          const yaw = ((i / 4) * (50 * Math.PI)) / 180;
          const pitch = ((j / 3) * (32 * Math.PI)) / 180;
          const dir = norm({
            x: fwd.x + right.x * Math.tan(yaw) + up.x * Math.tan(pitch),
            y: fwd.y + up.y * Math.tan(pitch),
            z: fwd.z + right.z * Math.tan(yaw) + up.z * Math.tan(pitch),
          });
          let hit: V3 | null = null;
          for (let t = 1; t < 700; t += 2) {
            const p = { x: from.x + dir.x * t, y: from.y + dir.y * t, z: from.z + dir.z * t };
            if (Math.abs(p.x) > 315 || Math.abs(p.z) > 315) break;
            if (p.y <= groundAt(p.x, p.z)) {
              hit = p;
              break;
            }
          }
          if (!hit || !floor(hit)) continue;
          looked++;
          if (!covered(from, hit)) exposed++;
        }
      }
    }
    // Some rays do land in the ravine; every one of them runs through a crown first.
    expect(exposed, `${exposed} of ${looked} rays reach bare ravine floor`).toBe(0);
  });
});

interface V3 {
  x: number;
  y: number;
  z: number;
}
function norm(v: V3): V3 {
  const l = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / l, y: v.y / l, z: v.z / l };
}

describe('M4 The Meadows (stage st-meadows)', () => {
  const map = MEADOWS_MAP;
  const g = levelHeightmap(MEADOWS_M5, map.sizeMeters);

  it('is flat open meadow with the stockade, the storehouse and the markers inside the trench', () => {
    for (const [x, z] of [
      [0, 0],
      [10, 10],
      [30, -30],
      [-100, 100],
    ] as const)
      expect(Math.abs(g.sampleSurface(x, z)), `ground at ${x},${z}`).toBeLessThan(0.3);
    expect(STOCKADE.r * 2).toBe(16);
    const store = MEADOWS_M5.landmarks.find((l) => l.id === 'fr_log_crib')!;
    expect(distance(store, markerAt(map, 'm-store'))).toBeLessThan(1);
    expect(Math.hypot(store.x, store.z)).toBeLessThan(STOCKADE.r - 1);
    const panels = MEADOWS_M5.walls[0]!.points;
    expect(panels.length).toBe(STOCKADE.sides);
    expect(MEADOWS_M5.landmarks.some((l) => l.id === 'fr_stockade_gate')).toBe(true);
    for (const id of ['m-table', 'm-cask', 'm-trench']) {
      const p = MEADOWS_M5.props.find((q) => q.marker === id)!;
      expect(distance(p, markerAt(map, id)), id).toBeLessThan(2);
      expect(p.prompt).toBeTruthy();
    }
  });

  it('digs the trench a ring 26 m out, under the meadow, with the water under its lip', () => {
    const mid = g.sampleSurface(0, TRENCH.r);
    expect(mid).toBeLessThan(-TRENCH.depth + 0.25);
    expect(mid).toBeGreaterThan(-TRENCH.depth - 0.25);
    const water = MEADOWS_M5.waterBodies![0]!;
    expect(water.level).toBeCloseTo(-(TRENCH.depth - TRENCH.water), 5);
    // The ring passes the player's place in the trench, and stays clear of the fort.
    const post = centre(map, 'z-trench');
    expect(Math.abs(Math.hypot(post.x, post.z) - TRENCH.r)).toBeLessThan(2);
    expect(g.sampleSurface(post.x, post.z)).toBeLessThan(-0.3);
    expect(g.sampleSurface(STOCKADE.r + 6, 0)).toBeGreaterThan(-0.15);
  });

  it('has the hillside, the woods and the French approach lanes in place', () => {
    const sw = centre(map, 'z-sw-woods');
    expect(g.sampleSurface(sw.x, sw.z)).toBeGreaterThan(5);
    const se = centre(map, 'z-se-woods');
    const trees = placedTrees(MEADOWS_M5, map);
    const near = trees.filter((t) => distance(t, se) < 85).length;
    expect(near).toBeGreaterThan(20);
    // The meadow round the fort stays open to 60 m.
    expect(trees.filter((t) => Math.hypot(t.x, t.z) < 55).length).toBe(0);
  });
});
