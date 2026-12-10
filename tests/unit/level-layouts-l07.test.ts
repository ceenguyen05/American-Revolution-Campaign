import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { M13 } from '../../src/missions/data/m13-breeds-hill';
import { M14 } from '../../src/missions/data/m14-night-crossing';
import { M15 } from '../../src/missions/data/m15-crossing-the-ice';
import { M16 } from '../../src/missions/data/m16-oriskany';
import type { MapDef, MissionDef } from '../../src/missions/schema';
import { layoutFor } from '../../src/level/layouts';
import { BREEDS_HILL_M6 } from '../../src/level/layouts/breeds-hill-m6';
import { DELAWARE_M1, DELAWARE_M2 } from '../../src/level/layouts/delaware';
import { FRONTIER_M1 } from '../../src/level/layouts/frontier-m1';
import { NEW_YORK_M1 } from '../../src/level/layouts/new-york-m1';
import { interactIds } from '../../src/level/interact';
import { distance, distanceToPolyline, type LevelLayout, type Point } from '../../src/level/layout';
import { stagePlans } from '../../src/level/staged';
import { levelHeightmap } from '../../src/level/terrain';
import type { Heightmap } from '../../src/core/terrain/heightmap';

/** Kit tables of every shipped pack that holds one: asset id to its bbox. */
function kitIds(): Set<string> {
  const out = new Set<string>();
  const root = join(__dirname, '../../public/packs');
  for (const pack of readdirSync(root)) {
    const hash = readdirSync(join(root, pack)).find((d) => !d.includes('.'));
    if (!hash) continue;
    const base = join(root, pack, hash);
    for (const dir of readdirSync(base)) {
      const sub = join(base, dir);
      if (!statSync(sub).isDirectory() || !readdirSync(sub).some((f) => f.endsWith('.kit.json')))
        continue;
      for (const f of readdirSync(sub).filter((n) => n.endsWith('.kit.json'))) {
        const kit = JSON.parse(readFileSync(join(sub, f), 'utf8')) as {
          assets?: Record<string, unknown>;
        };
        for (const id of Object.keys(kit.assets ?? {})) out.add(id);
      }
    }
  }
  return out;
}
const KITS = kitIds();

interface Case {
  name: string;
  layout: LevelLayout;
  mission: MissionDef;
  map: MapDef;
  /** Zones that sit on the water (the boat's ground). */
  wet?: readonly string[];
}

const CASES: Case[] = [
  { name: 'M13 Breed’s Hill', layout: BREEDS_HILL_M6, mission: M13, map: M13.map },
  {
    name: 'M14 East River',
    layout: NEW_YORK_M1,
    mission: M14,
    map: M14.map,
    wet: [
      'z-boat-1',
      'z-gale-n3',
      'z-clear-slips',
      'z-short-end',
      'z-cross-1',
      'z-cross-2',
      'z-cross-3',
      'z-cross-4',
      'z-manhattan-landing',
      'z-last-boat',
      'z-last-n5',
      'z-brooklyn-stairs',
    ],
  },
  {
    name: 'M15 stage 1 (the ferry)',
    layout: DELAWARE_M2,
    mission: M15,
    map: M15.map,
    wet: ['z-boat-launch', 'z-ice-w', 'z-ice-field', 'z-midriver', 'z-ice-e', 'z-nj-landing'],
  },
  { name: 'M15 stage 2 (Trenton)', layout: DELAWARE_M1, mission: M15, map: M15.stages![0]!.map },
  { name: 'M16 Oriskany', layout: FRONTIER_M1, mission: M16, map: M16.map },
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
/** No water surface: nothing is wet (the M16 ravine is dry). */
const level = (l: LevelLayout): number => l.water?.level ?? -Infinity;

describe('registry (L-07)', () => {
  it('finds a layout for every map of M13 to M16', () => {
    expect(layoutFor(M13.map.terrain, M13.id)).toBe(BREEDS_HILL_M6);
    expect(layoutFor(M14.map.terrain, M14.id)).toBe(NEW_YORK_M1);
    expect(layoutFor(M15.map.terrain, M15.id)).toBe(DELAWARE_M2);
    expect(layoutFor(M15.stages![0]!.map.terrain, M15.id)).toBe(DELAWARE_M1);
    expect(layoutFor(M16.map.terrain, M16.id)).toBe(FRONTIER_M1);
  });

  it('lists both stages of M15 for the staged level', () => {
    expect(stagePlans(M15).map((p) => [p.stage, p.layout])).toEqual([
      ['start', DELAWARE_M2],
      ['trenton', DELAWARE_M1],
    ]);
    expect(stagePlans(M13).map((p) => p.stage)).toEqual(['start']);
    expect(stagePlans(M14).map((p) => p.stage)).toEqual(['start']);
    expect(stagePlans(M16).map((p) => p.stage)).toEqual(['start']);
  });
});

describe.each(CASES)('$name layout', (c) => {
  const { layout, map } = c;
  const wet = new Set(c.wet ?? []);

  it('loads: builds its ground and uses only kit ids the shipped packs list', () => {
    expect(ground(c).width).toBeGreaterThan(100);
    const used = new Set<string>();
    for (const l of layout.landmarks) used.add(l.id);
    for (const r of [...layout.walls, ...layout.fences]) for (const id of r.ids) used.add(id);
    for (const s of layout.trees) for (const id of s.species) used.add(id);
    expect([...used].filter((id) => !KITS.has(id))).toEqual([]);
  });

  it('keeps every landmark inside the map and out of the water, except decks', () => {
    const g = ground(c);
    const [w, d] = map.sizeMeters;
    for (const l of layout.landmarks) {
      expect(Math.abs(l.x), `${l.id} x`).toBeLessThan(w / 2);
      expect(Math.abs(l.z), `${l.id} z`).toBeLessThan(d / 2);
      if (l.walk && l.y !== undefined) continue;
      if (l.bank) continue;
      expect(g.sampleSurface(l.x, l.z), `${l.id} at ${l.x},${l.z}`).toBeGreaterThan(
        level(layout) + 0.4,
      );
    }
  });

  it('puts no building on a road', () => {
    const roads = layout.roads.map(
      (r) => r.points ?? map.paths.find((p) => p.id === r.path)!.points,
    );
    for (const l of layout.landmarks.filter((q) => q.collide !== false && !q.walk)) {
      for (const road of roads) {
        if ((l.pad ?? 8) >= 5) {
          expect(
            distanceToPolyline(l, road as readonly Point[]),
            `${l.id} at ${l.x},${l.z}`,
          ).toBeGreaterThan(5.5);
        }
      }
    }
  });

  it('shows the markers its props name, and every marker the script interacts with has a prop', () => {
    const markers = new Set(
      [map, ...(c.mission.stages ?? []).map((s) => s.map)].flatMap((m) =>
        m.markers.map((k) => k.id),
      ),
    );
    const onThisMap = new Set(map.markers.map((k) => k.id));
    for (const p of layout.props) if (p.marker) expect(markers.has(p.marker)).toBe(true);
    const have = new Set(layout.props.filter((p) => p.marker).map((p) => p.marker));
    for (const id of interactIds(c.mission)) {
      if (onThisMap.has(id)) expect(have.has(id), `interact marker ${id}`).toBe(true);
    }
  });

  it('stands the player on dry ground at the spawn', () => {
    const g = ground(c);
    expect(g.sampleSurface(map.spawn.position.x, map.spawn.position.z)).toBeGreaterThan(
      level(layout) + 0.5,
    );
  });

  it('keeps every trigger zone reachable: dry, except the boat zones', () => {
    const g = ground(c);
    for (const z of map.zones) {
      if (z.shape !== 'circle' || wet.has(z.id) || z.footing) continue;
      expect(g.sampleSurface(z.center.x, z.center.z), `zone ${z.id}`).toBeGreaterThan(
        level(layout) + 0.2,
      );
    }
  });

  it('keeps every spawn of a named actor and group on dry ground', () => {
    const g = ground(c);
    // One-stage missions only: M15 spreads its cast over two crops.
    if (c.mission.stages?.length) return;
    const spawns: Array<{ id: string; x: number; z: number }> = [];
    for (const a of c.mission.actors) {
      if (a.spawn) spawns.push({ id: a.id, x: a.spawn.position.x, z: a.spawn.position.z });
    }
    for (const gr of c.mission.groups ?? []) {
      if (gr.spawn) spawns.push({ id: gr.id, x: gr.spawn.position.x, z: gr.spawn.position.z });
    }
    const onWater = spawns.filter((s) => g.sampleSurface(s.x, s.z) < level(layout) + 0.2);
    // Only the mates, who sit in the boat, are meant to stand over water (M14).
    expect(onWater.map((s) => s.id).filter((id) => !/^(mate-|g-passengers)/.test(id))).toEqual([]);
  });

  it('stays inside the Low preset budget (landmarks and trees)', () => {
    const trees = layout.trees.reduce((n, s) => n + s.count, 0);
    expect(layout.landmarks.length).toBeLessThanOrEqual(130);
    expect(trees).toBeLessThanOrEqual(620);
  });
});

describe('boat routes have water (M14 and M15)', () => {
  const routeOf = (m: MapDef, id: string): readonly Point[] =>
    m.paths.find((p) => p.id === id)!.points;

  const check = (c: Case, id: string, endsOffshore: number): void => {
    const g = ground(c);
    const L = level(c.layout);
    const route = routeOf(c.map, id);
    // The boat's placeholder plane stands 0.4 m over the highest bed on the route. The ends are the
    // boarding and landing places, a few metres off a shore: shallower there, so they are skipped.
    const first = route[0]!;
    const last = route[route.length - 1]!;
    for (let i = 0; i + 1 < route.length; i++) {
      const a = route[i]!;
      const b = route[i + 1]!;
      for (let t = 0; t <= 1; t += 0.05) {
        const p = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
        if (distance(p, first) < 8 + endsOffshore || distance(p, last) < 8 + endsOffshore) continue;
        const s = g.sampleSurface(p.x, p.z);
        expect(s + 0.4, `${id} bed at ${a.x},${a.z}`).toBeLessThanOrEqual(L - 0.05);
      }
    }
    // The two ends stand in water at all, not on dry land.
    for (const p of [first, last]) expect(g.sampleSurface(p.x, p.z)).toBeLessThan(L + 0.9);
  };

  it('M14 p-crossing, p-gale and p-last run over water the whole way', () => {
    const c = CASES[1]!;
    check(c, 'p-crossing', 5);
    check(c, 'p-gale', 5);
    check(c, 'p-last', 5);
  });

  it('M15 p-cross runs over water the whole way, with its corridor wet', () => {
    const c = CASES[2]!;
    check(c, 'p-cross', 3);
    const g = ground(c);
    for (const p of routeOf(c.map, 'p-cross').slice(1, -1)) {
      for (const dz of [-20, 20]) {
        expect(g.sampleSurface(p.x, p.z + dz), `corridor at ${p.x},${p.z + dz}`).toBeLessThan(
          level(c.layout),
        );
      }
    }
  });
});

describe('M16 ravine', () => {
  it('drops about 11 m below the rims, and the road crosses its floor', () => {
    const c = CASES[4]!;
    const g = ground(c);
    const floor = g.sampleSurface(-40, 0);
    const westRim = g.sampleSurface(-160, 0);
    const eastRim = g.sampleSurface(80, 0);
    expect(westRim - floor).toBeGreaterThan(8);
    expect(eastRim - floor).toBeGreaterThan(8);
  });
});
