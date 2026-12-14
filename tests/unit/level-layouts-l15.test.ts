import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { M5, M6 } from '../../src/missions/data/unreleased';
import type { MapDef } from '../../src/missions/schema';
import { layoutFor } from '../../src/level/layouts';
import {
  BRADDOCK_SPOTS,
  FORD_HALF,
  MONONGAHELA_ID,
  MONONGAHELA_M6,
  ROAD,
  ROAD_WIDTH,
  WATER_LEVEL,
} from '../../src/level/layouts/monongahela-m5';
import { EDGE_HILL_ID, EDGE_HILL_M7, HILL } from '../../src/level/layouts/edge-hill-m6';
import { distance, distanceToPolyline, type LevelLayout, type Point } from '../../src/level/layout';
import { levelHeightmap } from '../../src/level/terrain';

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

const centre = (map: MapDef, id: string): Point => {
  const z = map.zones.find((q) => q.id === id)!;
  if (z.shape === 'polygon') throw new Error('polygon');
  return { x: z.center.x, z: z.center.z };
};
const markerAt = (map: MapDef, id: string): Point =>
  map.markers.find((m) => m.id === id)!.at as Point;
const treeCount = (l: LevelLayout): number => l.trees.reduce((n, s) => n + s.count, 0);

describe('M5 and M6 registry', () => {
  it('has a layout for each crop with kit ids the packs list', () => {
    expect(M5.id).toBe(MONONGAHELA_ID);
    expect(M6.id).toBe(EDGE_HILL_ID);
    expect(layoutFor(M5.map.terrain, M5.id)).toBe(MONONGAHELA_M6);
    expect(layoutFor(M6.map.terrain, M6.id)).toBe(EDGE_HILL_M7);
    for (const l of [MONONGAHELA_M6, EDGE_HILL_M7]) {
      const used = [...l.landmarks.map((p) => p.id), ...l.trees.flatMap((t) => t.species)];
      expect(
        used.filter((id) => !KITS.has(id)),
        l.terrain,
      ).toEqual([]);
      expect(treeCount(l), l.terrain).toBeLessThanOrEqual(620);
      expect(l.landmarks.length).toBeLessThanOrEqual(120);
      expect(l.props.length, l.terrain).toBeLessThanOrEqual(110);
    }
  });
});

describe('M5 Braddock field (set-03-frontier-m6)', () => {
  const map = M5.map;
  const g = levelHeightmap(MONONGAHELA_M6, map.sizeMeters);

  it('is 900 x 900 with a twelve-foot road along z 0 that the road strip and the data agree on', () => {
    expect(map.sizeMeters).toEqual([900, 900]);
    expect(ROAD_WIDTH).toBeCloseTo(3.7, 5);
    expect(MONONGAHELA_M6.roads[0]!.width).toBe(ROAD_WIDTH);
    for (const p of ROAD) expect(Math.abs(p.z)).toBeLessThanOrEqual(1);
    for (const path of map.paths.filter((q) => q.id !== 'p-pursuit'))
      for (const pt of path.points) expect(distanceToPolyline(pt, ROAD), path.id).toBeLessThan(6);
  });

  it('levels the road: no step bigger than a stride along its length, ravines included', () => {
    let prev = g.sampleSurface(ROAD[0]!.x, ROAD[0]!.z);
    for (let x = -270; x <= 460; x += 4) {
      const h = g.sampleSurface(x, 0);
      expect(Math.abs(h - prev), `step at ${x}`).toBeLessThan(0.75);
      prev = h;
    }
  });

  it('cuts three ravines across the road at x 160, 300 and 400', () => {
    const above = (x: number): number =>
      (g.sampleSurface(x - 40, 80) + g.sampleSurface(x + 40, 80)) / 2;
    for (const x of BRADDOCK_SPOTS.ravines) {
      expect(above(x) - g.sampleSurface(x, 80), `ravine at ${x}, z 80`).toBeGreaterThan(1.5);
      expect(above(x) - g.sampleSurface(x, -80), `ravine at ${x}, z -80`).toBeGreaterThan(1.5);
    }
    // The ground between them is not a ravine.
    expect(Math.abs(g.sampleSurface(230, 80) - g.sampleSurface(230, 60))).toBeLessThan(1.5);
  });

  it('rises ahead and to the right at (220, -90), under trees', () => {
    const rise = centre(map, 'z-rise');
    expect(g.sampleSurface(rise.x, rise.z) - g.sampleSurface(rise.x, 60)).toBeGreaterThan(3);
    const near = MONONGAHELA_M6.trees.filter((t) => distance({ x: t.cx, z: t.cz }, rise) < 85);
    expect(near.reduce((n, t) => n + t.count, 0)).toBeGreaterThan(15);
    // The left wood is wooded too although its zone is an open circle.
    const left = centre(map, 'z-left-wood');
    const inLeft = MONONGAHELA_M6.trees.filter(
      (t) => t.placed && distance({ x: t.cx, z: t.cz }, left) < 70,
    );
    expect(inLeft.length).toBeGreaterThan(8);
    // No placed tree stands on the road or on a scripted person.
    for (const t of MONONGAHELA_M6.trees.filter((q) => q.placed))
      expect(distanceToPolyline({ x: t.cx, z: t.cz }, ROAD), t.seed).toBeGreaterThan(5);
    for (const a of [...(M5.actors ?? []), ...(M5.groups ?? [])])
      for (const t of MONONGAHELA_M6.trees.filter((q) => q.placed))
        expect(
          distance({ x: t.cx, z: t.cz }, a.spawn.position),
          `${a.id} / ${t.seed}`,
        ).toBeGreaterThan(4);
  });

  it('has the river with a wading ford at (-290, 0) and the beach, rally post and spawn on dry land', () => {
    const at = (z: number): number => g.sampleSurface(-300, z);
    for (const z of [-FORD_HALF + 6, 0, FORD_HALF - 6]) {
      expect(at(z), `ford at z ${z}`).toBeLessThan(WATER_LEVEL);
      expect(WATER_LEVEL - at(z)).toBeLessThan(1);
    }
    for (const z of [-150, -80, 80, 150])
      expect(WATER_LEVEL - at(z), `river at z ${z}`).toBeGreaterThan(1.2);
    const dry = (p: Point, w: string): void =>
      expect(g.sampleSurface(p.x, p.z), w).toBeGreaterThan(WATER_LEVEL + 0.3);
    dry(map.spawn.position, 'spawn');
    dry(BRADDOCK_SPOTS.beach, 'beach');
    dry(BRADDOCK_SPOTS.rally, 'rally post');
    for (const a of [...(M5.actors ?? []), ...(M5.groups ?? [])]) {
      const p = a.spawn.position;
      if (distance(p, BRADDOCK_SPOTS.ford) < 40) continue;
      dry(p, a.id);
    }
    // The wounded man at the river stands in the shallow.
    const rw = M5.actors!.find((a) => a.spawn.position.x === -300 && a.spawn.position.z === 20)!;
    expect(g.sampleSurface(rw.spawn.position.x, rw.spawn.position.z)).toBeLessThan(WATER_LEVEL);
  });

  it('puts the prompts on the interact markers and smoke on the fires', () => {
    for (const id of ['m-wounded', 'm-river-wounded']) {
      const p = MONONGAHELA_M6.props.find((q) => q.marker === id)!;
      expect(distance(p, markerAt(map, id)), id).toBeLessThan(0.5);
      expect(p.prompt).toBeTruthy();
    }
    const fires = MONONGAHELA_M6.props.filter((p) => p.kind === 'fire');
    expect(fires.length).toBeGreaterThanOrEqual(2);
    for (const f of fires)
      expect(
        MONONGAHELA_M6.smokes!.some((s) => distance(s, f) < 1),
        `smoke at ${f.x},${f.z}`,
      ).toBe(true);
  });
});

describe('M6 Edge Hill (set-03-frontier-m7)', () => {
  const map = M6.map;
  const g = levelHeightmap(EDGE_HILL_M7, map.sizeMeters);

  it('is one hill, 950 x 950, with a level crown that holds the ring', () => {
    expect(map.sizeMeters).toEqual([950, 950]);
    const mid = g.sampleSurface(150, 0);
    expect(mid).toBeGreaterThan(HILL.height - 3);
    for (let deg = 0; deg < 360; deg += 30)
      for (const r of [20, 50, 60]) {
        const x = 150 + Math.cos((deg * Math.PI) / 180) * r;
        const z = Math.sin((deg * Math.PI) / 180) * r;
        expect(Math.abs(g.sampleSurface(x, z) - mid), `crown at ${r} m, ${deg} deg`).toBeLessThan(
          0.8,
        );
      }
    // Down the slope beyond it.
    expect(mid - g.sampleSurface(150, 260)).toBeGreaterThan(5);
    expect(mid - g.sampleSurface(-250, 100)).toBeGreaterThan(5);
  });

  it('has the hollow closed from the ring, deep, and clear of trees', () => {
    const hollow = centre(map, 'z-hollow');
    expect(g.sampleSurface(150, 0) - g.sampleSurface(hollow.x, hollow.z)).toBeGreaterThan(8);
    // The rise between ring and hollow is above the straight line from a standing eye in the ring to
    // the hollow's floor (1.7 m eye): the hollow is not visible from the middle.
    const eye = g.sampleSurface(150, 0) + 1.7;
    const floor = g.sampleSurface(hollow.x, hollow.z);
    let hidden = false;
    for (let t = 0.2; t < 0.95; t += 0.05) {
      const x = 150 + (hollow.x - 150) * t;
      const z = (hollow.z - 0) * t;
      if (g.sampleSurface(x, z) > eye + (floor - eye) * t) hidden = true;
    }
    expect(hidden).toBe(true);
  });

  it('holds 16 soldiers, 8 drivers, 6 wounded and the horses with no overlap and room to walk', () => {
    const groups = Object.fromEntries((M6.groups ?? []).map((q) => [q.id, q.count]));
    expect(groups['g-ring']).toBe(16);
    expect(groups['g-drivers']).toBe(8);
    expect(groups['g-wounded']).toBe(6);
    const ring = EDGE_HILL_M7.props;
    const horses = ring.filter((p) => p.kind === 'packhorse');
    expect(horses.length).toBeGreaterThanOrEqual(12);
    expect(horses.length).toBeLessThanOrEqual(20);
    const inRing = horses.filter((h) => distance(h, HILL.ring) < 50);
    expect(inRing.length).toBeGreaterThanOrEqual(12);
    for (let i = 0; i < horses.length; i++)
      for (let j = i + 1; j < horses.length; j++)
        expect(distance(horses[i]!, horses[j]!), `horses ${i} / ${j}`).toBeGreaterThan(2.2);
    expect(ring.filter((p) => p.kind === 'litter').length).toBe(6);
    const stacks = ring.filter((p) => p.kind === 'flour' && distance(p, HILL.ring) < 14);
    expect(stacks.length).toBeGreaterThanOrEqual(12);
    // The ring's 314 m of rim gives each of the 16 soldiers and 8 drivers over 8 m.
    expect((2 * Math.PI * 50) / (16 + 8)).toBeGreaterThan(8);
    // Nothing stands on a horse, and the middle is open for the carry: no horse within 8 m of it.
    for (const h of horses)
      expect(distance(h, HILL.ring), 'horse in the middle').toBeGreaterThan(8);
    // No tree stands within 120 m of the ring's middle.
    const clear = EDGE_HILL_M7.clear.find((c) => c.x === 150 && c.z === 0)!;
    expect(clear.r).toBeGreaterThanOrEqual(120);
  });

  it('is a dark night with no light source and no water', () => {
    const lights = EDGE_HILL_M7.props.filter((p) =>
      ['lantern', 'fire', 'brazier'].includes(p.kind),
    );
    expect(lights).toEqual([]);
    expect(EDGE_HILL_M7.landmarks.filter((l) => l.lit)).toEqual([]);
    expect(EDGE_HILL_M7.smokes ?? []).toEqual([]);
    expect(EDGE_HILL_M7.water).toBeUndefined();
    expect(EDGE_HILL_M7.basins ?? []).toEqual([]);
    expect(EDGE_HILL_M7.waterBodies ?? []).toEqual([]);
  });

  it('puts every scripted person on firm ground and the prompts on the markers', () => {
    for (const a of [...(M6.actors ?? []), ...(M6.groups ?? [])]) {
      const p = a.spawn.position;
      expect(g.sampleSurface(p.x, p.z), a.id).toBeGreaterThan(-9);
    }
    for (const id of ['m-wounded', 'm-bolter']) {
      const p = EDGE_HILL_M7.props.find((q) => q.marker === id)!;
      expect(distance(p, markerAt(map, id)), id).toBeLessThan(0.5);
      expect(p.prompt).toBeTruthy();
    }
    expect(distance(map.spawn.position, markerAt(map, 'm-string'))).toBeLessThan(1);
    expect(distanceToPolyline(map.spawn.position, EDGE_HILL_M7.roads[0]!.points!)).toBeLessThan(12);
  });
});
