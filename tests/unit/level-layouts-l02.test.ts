import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { M10, M11, M12 } from '../../src/missions/data';
import type { MapDef, MissionDef } from '../../src/missions/schema';
import { allLayouts, layoutFor } from '../../src/level/layouts';
import { BATTLE_ROAD_M4 } from '../../src/level/layouts/battle-road-m4';
import { BOSTON_M1, BOSTON_SPOTS } from '../../src/level/layouts/boston-m1';
import { CONCORD_M3 } from '../../src/level/layouts/concord-m3';
import { LEXINGTON_M2 } from '../../src/level/layouts/lexington-m2';
import { MIDNIGHT_RIDE_S2 } from '../../src/level/layouts/midnight-ride-s2';
import {
  distance,
  distanceToPolyline,
  houseRow,
  insidePolygon,
  keepClearOf,
  padsAlong,
  ribbonRing,
  scatterTrees,
  type KeepClear,
  type LevelLayout,
  type Point,
} from '../../src/level/layout';
import { stagePlans } from '../../src/level/staged';
import {
  SHORE_ABOVE_WATER,
  knollHeight,
  levelHeightmap,
  shapeHeights,
  signedDistance,
} from '../../src/level/terrain';
import { createTestHeightmap } from '../../src/core/terrain/procedural';
import type { Heightmap } from '../../src/core/terrain/heightmap';
import { Rng } from '../../src/core/rng';

/** Kit tables of every shipped pack that holds one: asset id to its bbox. */
function kitTable(): Map<string, { min: number[]; max: number[]; colliders: unknown[] }> {
  const out = new Map<string, { min: number[]; max: number[]; colliders: unknown[] }>();
  const root = join(__dirname, '../../public/packs');
  for (const pack of ['set-04-boston', 'set-05-lexington', 'set-11-props']) {
    const hash = readdirSync(join(root, pack)).find((d) => !d.includes('.'))!;
    const base = join(root, pack, hash);
    const files =
      pack === 'set-04-boston'
        ? ['env-boston/env-boston.kit.json']
        : pack === 'set-11-props'
          ? ['env-props/env-props.kit.json']
          : ['env/env.kit.json', 'env/env2.kit.json'];
    for (const f of files) {
      const kit = JSON.parse(readFileSync(join(base, f), 'utf8')) as {
        assets: Record<string, { bbox: { min: number[]; max: number[] }; colliders?: unknown[] }>;
      };
      for (const [id, a] of Object.entries(kit.assets)) {
        out.set(id, { min: a.bbox.min, max: a.bbox.max, colliders: a.colliders ?? [] });
      }
    }
  }
  return out;
}

const KITS = kitTable();

interface Case {
  name: string;
  layout: LevelLayout;
  mission: MissionDef;
  map: MapDef;
}

const CASES: Case[] = [
  { name: 'M10 stage 1 (Boston)', layout: BOSTON_M1, mission: M10, map: M10.map },
  { name: 'M10 stage 2 (ride)', layout: MIDNIGHT_RIDE_S2, mission: M10, map: M10.stages![0]!.map },
  { name: 'M12 stage 1 (Concord)', layout: CONCORD_M3, mission: M12, map: M12.map },
  {
    name: 'M12 stage 2 (road back)',
    layout: BATTLE_ROAD_M4,
    mission: M12,
    map: M12.stages![0]!.map,
  },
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

/** Zones and markers the script puts on or over the water (the crossing). */
const WET_ZONES = new Set([
  'z-boat',
  'z-somerset-deck',
  'z-n1-trigger',
  'z-sweep-2',
  'z-charlestown-landing',
]);

describe('registry (L-02)', () => {
  it('finds a layout for every map of M10 and M12, and keeps M11 on the crop layout', () => {
    expect(layoutFor(M10.map.terrain, M10.id)).toBe(BOSTON_M1);
    expect(layoutFor(M10.stages![0]!.map.terrain, M10.id)).toBe(MIDNIGHT_RIDE_S2);
    expect(layoutFor(M12.map.terrain, M12.id)).toBe(CONCORD_M3);
    expect(layoutFor(M12.stages![0]!.map.terrain, M12.id)).toBe(BATTLE_ROAD_M4);
    // The crop id alone, and M11's own mission, get the crop layout.
    expect(layoutFor('set-05-lexington-m2')).toBe(LEXINGTON_M2);
    expect(layoutFor(M11.map.terrain, M11.id)).toBe(LEXINGTON_M2);
    expect(layoutFor('set-99-nowhere', M10.id)).toBeNull();
  });

  it('lists every stage with a layout, in order, for the staged level', () => {
    expect(stagePlans(M10).map((p) => [p.stage, p.layout])).toEqual([
      ['start', BOSTON_M1],
      ['s-ride', MIDNIGHT_RIDE_S2],
    ]);
    expect(stagePlans(M12).map((p) => [p.stage, p.layout])).toEqual([
      ['start', CONCORD_M3],
      ['st-meriam', BATTLE_ROAD_M4],
    ]);
    expect(stagePlans(M11).map((p) => p.stage)).toEqual(['start']);
    // The ride stage starts at its own hour.
    expect(stagePlans(M10)[1]!.hour).toBe(23);
  });

  it('has a distinct terrain seed for each layout', () => {
    const seeds = allLayouts().map((l) => l.layout.seed);
    expect(new Set(seeds).size).toBe(seeds.length);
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

  it('keeps every landmark inside the map', () => {
    const [w, d] = map.sizeMeters;
    for (const l of layout.landmarks) {
      expect(Math.abs(l.x), `${l.id} x`).toBeLessThan(w / 2);
      expect(Math.abs(l.z), `${l.id} z`).toBeLessThan(d / 2);
    }
  });

  it('puts no building on a road or on another building', () => {
    const roads = layout.roads.map(
      (r) => r.points ?? map.paths.find((p) => p.id === r.path)!.points,
    );
    const solid = layout.landmarks.filter((l) => l.collide !== false && !l.walk);
    for (const l of solid) {
      for (const road of roads) {
        const dist = distanceToPolyline(l, road as readonly Point[]);
        // Headstones and the like are small; the rest stand clear of the road's edge.
        if ((l.pad ?? 8) >= 5)
          expect(dist, `${l.id} at ${l.x},${l.z} on a road`).toBeGreaterThan(5.5);
      }
    }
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

  it('shows the markers its props name', () => {
    const markers = new Set([...M10.map.markers, ...M10.stages![0]!.map.markers].map((m) => m.id));
    const all = new Set(
      [...M12.map.markers, ...M12.stages![0]!.map.markers, ...markers].map((m) =>
        typeof m === 'string' ? m : m.id,
      ),
    );
    for (const p of layout.props) if (p.marker) expect(all.has(p.marker)).toBe(true);
  });

  it('stands the player on dry ground at the spawn', () => {
    const g = ground(c);
    const h = g.sampleSurface(map.spawn.position.x, map.spawn.position.z);
    expect(h).toBeGreaterThan(level(layout) + 0.5);
  });

  it('keeps every landmark out of the water, except decks over it', () => {
    const g = ground(c);
    for (const l of layout.landmarks) {
      if (l.walk) continue;
      expect(g.sampleSurface(l.x, l.z), `${l.id} at ${l.x},${l.z} in water`).toBeGreaterThan(
        level(layout) + 0.4,
      );
    }
  });

  it('keeps zones and markers dry, except the crossing', () => {
    const g = ground(c);
    for (const z of map.zones) {
      if (z.shape !== 'circle' || WET_ZONES.has(z.id) || z.footing) continue;
      expect(g.sampleSurface(z.center.x, z.center.z), `zone ${z.id}`).toBeGreaterThan(
        level(layout) + 0.2,
      );
    }
  });

  it('carves its basins below the water and holds land above it', () => {
    if (!layout.basins) return;
    const g = ground(c);
    const L = level(layout);
    for (const b of layout.basins) {
      let wet = 0;
      let n = 0;
      // A coarse walk over the ring's bounding box.
      const xs = b.polygon.map((p) => p.x);
      const zs = b.polygon.map((p) => p.z);
      const half = map.sizeMeters.map((s) => s / 2 - 2) as [number, number];
      for (
        let x = Math.max(Math.min(...xs), -half[0]);
        x < Math.min(Math.max(...xs), half[0]);
        x += 9
      ) {
        for (
          let z = Math.max(Math.min(...zs), -half[1]);
          z < Math.min(Math.max(...zs), half[1]);
          z += 9
        ) {
          if (signedDistance({ x, z }, b.polygon) > b.shelf * 0.7) {
            n++;
            if (g.sampleSurface(x, z) < L - 0.3) wet++;
          }
        }
      }
      if (n > 0) expect(wet / n, 'deep inside the ring is below the surface').toBeGreaterThan(0.97);
    }
    // Outside every basin's bank the land never dips under the surface (no puddle lakes).
    const rng = new Rng(`probe/${layout.seed}`);
    const [w, d] = map.sizeMeters;
    for (let i = 0; i < 400; i++) {
      const p = { x: (rng.next() - 0.5) * (w - 4), z: (rng.next() - 0.5) * (d - 4) };
      const nearBasin = layout.basins.some((b) => signedDistance(p, b.polygon) > -(b.bank + 6));
      if (!nearBasin) expect(g.sampleSurface(p.x, p.z)).toBeGreaterThan(L + 0.5);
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
      const a = scatterTrees(
        s,
        clear,
        (() => {
          const r = new Rng(`level/${layout.terrain}`).fork(s.seed);
          return () => r.next();
        })(),
      );
      const b = scatterTrees(
        s,
        clear,
        (() => {
          const r = new Rng(`level/${layout.terrain}`).fork(s.seed);
          return () => r.next();
        })(),
      );
      expect(a).toEqual(b);
      expect(a.length, `${s.seed} fills most of its count`).toBeGreaterThan(s.count * 0.5);
      for (const t of a) for (const g of layout.greens) expect(insidePolygon(t, g)).toBe(false);
    }
  });

  it('stays inside the Low preset budget (draws and colliders)', () => {
    const trees = layout.trees.reduce((n, s) => n + s.count, 0);
    expect(layout.landmarks.length).toBeLessThanOrEqual(120);
    expect(trees).toBeLessThanOrEqual(620);
  });
});

describe('M10 stage 1: Boston', () => {
  const c = CASES[0]!;
  const L = level(BOSTON_M1);

  it('places the script landmarks where its map table puts them', () => {
    const one = (id: string): { x: number; z: number } =>
      BOSTON_M1.landmarks.find((l) => l.id === id)!;
    expect([one('lm_revere_house').x, one('lm_revere_house').z]).toEqual([364, 500]);
    expect([one('lm_old_north_church').x, one('lm_old_north_church').z]).toEqual([298, 219]);
    expect(BOSTON_SPOTS.reverehouse).toEqual({ x: 364, z: 507 });
    // The Revere House door marker is within reach of the house front (2.7 m south of it).
    const door = M10.map.markers.find((m) => m.id === 'm-revere-door')!;
    expect(door.at).toEqual({ x: 364, y: 0, z: 507 });
    const asset = KITS.get('lm_revere_house')!;
    expect(500 + asset.max[2]!).toBeLessThan(507);
    expect(507 - (500 + asset.max[2]!)).toBeLessThan(3.5);
    // Both lit: the Revere House and the church; some townhouses along the streets too.
    const lit = BOSTON_M1.landmarks.filter((l) => l.lit).map((l) => l.id);
    expect(lit).toContain('lm_revere_house');
    expect(lit.length).toBeGreaterThanOrEqual(8);
  });

  it('has water for the whole boat route, and the ends are 12 m inside the shores', () => {
    const g = ground(c);
    const route = M10.map.paths.find((p) => p.id === 'p-boat-route')!.points;
    let top = -Infinity;
    for (let i = 0; i + 1 < route.length; i++) {
      const a = route[i]!;
      const b = route[i + 1]!;
      for (let t = 0; t <= 1; t += 0.05) {
        top = Math.max(top, g.sampleSurface(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t));
      }
    }
    // The boat's own placeholder plane stands 0.4 m over the highest bed on its route: it must
    // lie under the real surface, or it would show above it.
    expect(top + 0.4).toBeLessThanOrEqual(L - 0.05);
    const big = BOSTON_M1.basins![0]!;
    for (const p of [route[0]!, route[route.length - 1]!]) {
      expect(signedDistance(p, big.polygon)).toBeGreaterThan(11.5);
    }
    // The corridor (20 m either side) is water too, away from the two shores the route starts and ends at.
    for (const p of route.slice(1, -1)) {
      for (const [dx, dz] of [
        [20, 0],
        [-20, 0],
        [0, 20],
        [0, -20],
      ] as const) {
        expect(g.sampleSurface(p.x + dx, p.z + dz)).toBeLessThan(L);
      }
    }
  });

  it('has about a third of the crop under water, and the north bank dry', () => {
    const g = ground(c);
    let wet = 0;
    let n = 0;
    for (let x = -405; x < 405; x += 15) {
      for (let z = -580; z < 580; z += 15) {
        n++;
        if (g.sampleSurface(x, z) < L) wet++;
      }
    }
    expect(wet / n).toBeGreaterThan(0.26);
    expect(wet / n).toBeLessThan(0.42);
    // Charlestown landing zone and Larkin's door stand on dry land.
    expect(g.sampleSurface(-125, -380)).toBeGreaterThan(L + 0.5);
    expect(g.sampleSurface(-260, -415)).toBeGreaterThan(L + 0.5);
  });

  it('piers stand over the water with walkable decks from the kit colliders', () => {
    const piers = BOSTON_M1.landmarks.filter((l) => l.id.startsWith('lm_wharf_pier'));
    expect(piers.length).toBeGreaterThanOrEqual(3);
    for (const p of piers) {
      const kit = KITS.get(p.id)!.colliders as Array<{ c: number[]; h: number[] }>;
      expect(p.walk).toEqual(kit.map((k) => ({ c: k.c, h: k.h })));
      expect(p.y).toBeGreaterThan(L);
    }
  });

  it("has a Copp's Hill that rises above the shore", () => {
    const g = ground(c);
    expect(g.sampleSurface(183, 82)).toBeGreaterThan(g.sampleSurface(183, 50) + 3);
  });
});

describe('M12 stages', () => {
  it('puts the bridge, causeway wall and ridge houses where the script does', () => {
    const bridge = CONCORD_M3.landmarks.find((l) => l.id === 'bridge_north_bridge')!;
    expect([bridge.x, bridge.z]).toEqual([117, 55]);
    expect(bridge.bank).toBe(true);
    const kit = KITS.get('bridge_north_bridge')!.colliders as Array<{ c: number[]; h: number[] }>;
    expect(bridge.walk).toEqual(kit.map((k) => ({ c: k.c, h: k.h })));
    const wall = CONCORD_M3.walls.find((w) => w.ids.includes('wall_stone_causeway'))!;
    expect(wall.points[0]!.z).toBe(49);
    expect(wall.points[1]!.x).toBe(100);
    const manse = CONCORD_M3.landmarks.find((l) => l.id === 'lm_old_manse')!;
    expect([manse.x, manse.z]).toEqual([205, -40]);
    for (const at of [
      [-170, -5],
      [-200, 22],
      [-150, -42],
    ]) {
      expect(
        CONCORD_M3.landmarks.some((l) => l.x === at[0] && l.z === at[1]),
        `a ridge house at ${at}`,
      ).toBe(true);
    }
  });

  it('has the river under the bridge and dry banks at its two ends', () => {
    const c = CASES[2]!;
    const g = ground(c);
    const L = level(CONCORD_M3);
    expect(g.sampleSurface(117, 55)).toBeLessThan(L - 0.8);
    expect(g.sampleSurface(104, 55)).toBeGreaterThan(L + 0.3);
    expect(g.sampleSurface(131, 55)).toBeGreaterThan(L + 0.3);
    // The causeway runs level enough to march along: no step above 0.25 m per metre.
    let worst = 0;
    for (let x = -83; x < 100; x += 1) {
      worst = Math.max(worst, Math.abs(g.sampleSurface(x + 1, 55) - g.sampleSurface(x, 55)));
    }
    expect(worst).toBeLessThan(0.25);
    // The ridge top stands above the causeway.
    expect(g.sampleSurface(-90, 15)).toBeGreaterThan(g.sampleSurface(-40, 55) + 1.5);
  });

  it("puts Elm Brook under the road at Meriam's Corner, the road crossing by the bridge", () => {
    const c = CASES[3]!;
    const g = ground(c);
    const L = level(BATTLE_ROAD_M4);
    const bridge = BATTLE_ROAD_M4.landmarks.find((l) => l.id === 'lm_bridge_elm_brook')!;
    expect([bridge.x, bridge.z]).toEqual([-99, 3]);
    expect(g.sampleSurface(-99, 3)).toBeLessThan(L - 0.3);
    expect(g.sampleSurface(-110, 3)).toBeGreaterThan(L + 0.3);
    expect(g.sampleSurface(-88, 3)).toBeGreaterThan(L + 0.3);
    // Brooks Hill is higher than Meriam Hill's road and the militia ground on it is dry.
    expect(g.sampleSurface(110, -45)).toBeGreaterThan(g.sampleSurface(100, 6) + 5);
  });
});

describe('M10 stage 2: the ride', () => {
  const c = CASES[1]!;

  it('puts the tavern, the Clarke house and the markers where the M10 data puts them', () => {
    const tavern = MIDNIGHT_RIDE_S2.landmarks.find((l) => l.id === 'lm_buckman_tavern')!;
    expect([tavern.x, tavern.z]).toEqual([85, -93]);
    expect(tavern.lit).toBe(true);
    // The chamber and trunk props sit on the data's markers.
    const at = (id: string): { x: number; z: number } =>
      M10.stages![0]!.map.markers.find((m) => m.id === id)!.at as { x: number; z: number };
    for (const id of ['m-chamber', 'm-trunk', 'm-bundle-1', 'm-bundle-2', 'm-bundle-3']) {
      const prop = MIDNIGHT_RIDE_S2.props.find((p) => p.marker === id)!;
      expect([prop.x, prop.z], id).toEqual([at(id).x, at(id).z]);
      expect(prop.prompt, id).toBeTruthy();
    }
    // Hall's door faces the lane within reach.
    const hall = at('m-hall-door');
    const house = MIDNIGHT_RIDE_S2.landmarks.find((l) => l.x === 35 && l.z === 413)!;
    expect(distance(hall, { x: house.x, z: house.z + KITS.get(house.id)!.max[2]! })).toBeLessThan(
      3.5,
    );
  });

  it('keeps the ride road dry end to end and the Neck marsh to either side', () => {
    const g = ground(c);
    const L = level(MIDNIGHT_RIDE_S2);
    for (let x = -500; x <= 500; x += 5) {
      // The brook at Medford is crossed by the bridge.
      if (Math.abs(x - 178) < 8) continue;
      expect(g.sampleSurface(x, 445), `road at x ${x}`).toBeGreaterThan(L + 0.3);
    }
    expect(g.sampleSurface(330, 340)).toBeLessThan(L - 0.3);
    expect(g.sampleSurface(330, 540)).toBeLessThan(L - 0.3);
    // The chase paths cross the Neck on dry ground.
    for (const id of ['p-neck-chase-1', 'p-neck-chase-2', 'p-neck-cut']) {
      for (const p of M10.stages![0]!.map.paths.find((q) => q.id === id)!.points) {
        expect(g.sampleSurface(p.x, p.z), id).toBeGreaterThan(L + 0.3);
      }
    }
  });
});

describe('layout builders', () => {
  it('ribbonRing is a closed ring around the line, half a width either side', () => {
    const ring = ribbonRing(
      [
        { x: 0, z: 0 },
        { x: 0, z: 10 },
        { x: 0, z: 20 },
      ],
      4,
    );
    expect(ring).toHaveLength(6);
    expect(insidePolygon({ x: 0, z: 10 }, ring)).toBe(true);
    expect(insidePolygon({ x: 3, z: 10 }, ring)).toBe(true);
    expect(insidePolygon({ x: 5, z: 10 }, ring)).toBe(false);
    expect(signedDistance({ x: 0, z: 10 }, ring)).toBeCloseTo(4, 3);
  });

  it('padsAlong lays pads from the first point to the last', () => {
    const pads = padsAlong(
      [
        { x: 0, z: 0 },
        { x: 100, z: 0 },
      ],
      7,
      10,
      10,
    );
    expect(pads[0]).toEqual({ x: 0, z: 0, r: 7, blend: 10 });
    expect(pads[pads.length - 1]!.x).toBe(100);
    expect(pads).toHaveLength(11);
  });

  it('houseRow is stable, spaced, and turns each front to the street', () => {
    const street = [
      { x: 0, z: 0 },
      { x: 0, z: 200 },
    ];
    const a = houseRow({ ids: ['a', 'b'], points: street, every: 20, offset: 10, sides: [1, -1] });
    const b = houseRow({ ids: ['a', 'b'], points: street, every: 20, offset: 10, sides: [1, -1] });
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThanOrEqual(16);
    for (const h of a) {
      // The front's direction (sin r, cos r) points from the house to the street's line (x = 0).
      const toStreet = -Math.sign(h.x);
      expect(Math.sign(Math.sin(h.rotY!))).toBe(toStreet);
      expect(Math.abs(h.x)).toBeGreaterThan(8);
      expect(Math.abs(h.x)).toBeLessThan(12);
    }
  });

  it('keepClearOf drops what stands on a line, a circle or a neighbour', () => {
    const placed = keepClearOf(
      [
        { id: 'a', x: 0, z: 0 },
        { id: 'b', x: 3, z: 0 },
        { id: 'c', x: 50, z: 0 },
        { id: 'd', x: 100, z: 0 },
        { id: 'e', x: 100, z: 40 },
      ],
      {
        lines: [
          [
            { x: 48, z: -20 },
            { x: 52, z: 20 },
          ],
        ],
        circles: [{ x: 100, z: 40, r: 5 }],
      },
      8,
      11,
    );
    expect(placed.map((p) => p.id)).toEqual(['a', 'd']);
  });
});

describe('ground shaping', () => {
  const base = createTestHeightmap({ seed: 'l02-shape', samples: 401 });

  it('a knoll adds its height at the centre and nothing past its radius', () => {
    const k = { x: 0, z: 0, r: 60, height: 8 };
    expect(knollHeight(k, 0, 0)).toBeCloseTo(8, 6);
    expect(knollHeight(k, 60, 0)).toBe(0);
    expect(knollHeight(k, 30, 0)).toBeCloseTo(4, 6);
    const flat = shapeHeights(base, 0.1, []);
    const hill = shapeHeights(base, 0.1, [], { knolls: [k] });
    expect(hill.sample(0, 0) - flat.sample(0, 0)).toBeCloseTo(8, 1);
    expect(hill.sample(100, 100)).toBeCloseTo(flat.sample(100, 100), 4);
  });

  it('a basin is under the surface inside, at the shore at its edge, and land holds a floor', () => {
    const ring = [
      { x: -40, z: -40 },
      { x: 40, z: -40 },
      { x: 40, z: 40 },
      { x: -40, z: 40 },
    ];
    const g = shapeHeights(base, 1, [], {
      waterLevel: 0.5,
      basins: [{ polygon: ring, depth: 3, shelf: 20, bank: 20 }],
    });
    expect(g.sample(0, 0)).toBeCloseTo(0.5 - 3, 1);
    expect(g.sample(39, 0)).toBeGreaterThan(0.5 - 0.4);
    expect(Math.abs(g.sample(41, 0) - (0.5 + SHORE_ABOVE_WATER))).toBeLessThan(0.6);
    // Nowhere outside the bank dips under the surface, whatever the test map's valleys do.
    for (let x = -190; x <= 190; x += 10) {
      for (let z = -190; z <= 190; z += 10) {
        if (signedDistance({ x, z }, ring) < -22) expect(g.sample(x, z)).toBeGreaterThan(0.5);
      }
    }
  });

  it('scales a shipped layout the way the assembler asks (relief, pads, basins, knolls)', () => {
    // Boston's grid is the crop plus a margin; the same layout and size give the same ground.
    const a = levelHeightmap(BOSTON_M1, [820, 1170]);
    expect(a.width).toBeGreaterThan(1170);
    expect(a.sampleSurface(240, 385)).toBeGreaterThan(1);
  });
});
