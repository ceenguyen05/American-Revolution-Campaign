import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { M7 } from '../../src/missions/data/unreleased';
import type { MapDef } from '../../src/missions/schema';
import { allLayouts, layoutFor } from '../../src/level/layouts';
import {
  DISTRIBUTOR_ID,
  DISTRIBUTOR_SPOTS,
  DISTRIBUTOR_SUMMER,
  DISTRIBUTOR_WINTER,
  HOUSE,
} from '../../src/level/layouts/distributor-m7';
import {
  blockBoxes,
  distance,
  distanceToPolyline,
  scatterTrees,
  type KeepClear,
  type LevelLayout,
  type Point,
} from '../../src/level/layout';
import { levelHeightmap } from '../../src/level/terrain';
import { stagePlans } from '../../src/level/staged';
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

const SUMMER_MAP: MapDef = M7.map;
const WINTER_MAP: MapDef = M7.stages![0]!.map;
const CASES = [
  { name: 'August', layout: DISTRIBUTOR_SUMMER, map: SUMMER_MAP, winter: false },
  { name: 'December', layout: DISTRIBUTOR_WINTER, map: WINTER_MAP, winter: true },
];

const zoneBox = (id: string): { x0: number; x1: number; z0: number; z1: number } => {
  const z = SUMMER_MAP.zones.find((q) => q.id === id)!;
  if (z.shape !== 'box') throw new Error(`${id} is not a box`);
  return {
    x0: z.center.x - z.size.x / 2,
    x1: z.center.x + z.size.x / 2,
    z0: z.center.z - z.size.z / 2,
    z1: z.center.z + z.size.z / 2,
  };
};

/** True when the segment a-b crosses any of the layout's wall blocks. */
function crossesWall(layout: LevelLayout, a: Point, b: Point): boolean {
  for (const blk of layout.blocks ?? []) {
    for (const k of blockBoxes(blk)) {
      // Into the box's frame (rotY is the three.js heading: x' = x cos + z sin, z' = -x sin + z cos).
      const c = Math.cos(k.rotY);
      const s = Math.sin(k.rotY);
      const to = (p: Point): Point => {
        const dx = p.x - k.x;
        const dz = p.z - k.z;
        return { x: dx * c - dz * s, z: dx * s + dz * c };
      };
      const p = to(a);
      const q = to(b);
      let t0 = 0;
      let t1 = 1;
      let hit = true;
      for (const [lo, hi, o, d] of [
        [-k.hx, k.hx, p.x, q.x - p.x],
        [-k.hz, k.hz, p.z, q.z - p.z],
      ] as const) {
        if (Math.abs(d) < 1e-9) {
          if (o < lo || o > hi) hit = false;
        } else {
          const ta = (lo - o) / d;
          const tb = (hi - o) / d;
          t0 = Math.max(t0, Math.min(ta, tb));
          t1 = Math.min(t1, Math.max(ta, tb));
        }
      }
      if (hit && t0 <= t1) return true;
    }
  }
  return false;
}

describe('M7 registry (L-19)', () => {
  it('gives each stage its own layout of the same crop', () => {
    expect(layoutFor(M7.map.terrain, M7.id)).toBe(DISTRIBUTOR_SUMMER);
    expect(layoutFor(M7.map.terrain, M7.id, 'start')).toBe(DISTRIBUTOR_SUMMER);
    expect(layoutFor(M7.map.terrain, M7.id, 'st-tree')).toBe(DISTRIBUTOR_WINTER);
    expect(M7.id).toBe(DISTRIBUTOR_ID);
    expect(stagePlans(M7).map((p) => [p.stage, p.layout])).toEqual([
      ['start', DISTRIBUTOR_SUMMER],
      ['st-tree', DISTRIBUTOR_WINTER],
    ]);
    expect(stagePlans(M7)[1]!.environment?.season).toBe('winter');
  });

  it('leaves the crop default alone: M8 and M9 have their own layouts (L-19)', () => {
    expect(layoutFor('set-04-boston-m2', 'a3-king-street')).not.toBe(DISTRIBUTOR_SUMMER);
    expect(layoutFor('set-04-boston-m2', 'a3-teapot')).not.toBe(DISTRIBUTOR_SUMMER);
    expect(layoutFor('set-04-boston-m2')).toBeNull();
  });

  it('keeps every layout seed and key distinct', () => {
    const all = allLayouts();
    expect(new Set(all.map((l) => l.layout.seed)).size).toBe(all.length);
    expect(new Set(all.map((l) => l.key)).size).toBe(all.length);
  });
});

describe.each(CASES)('M7 $name layout', ({ layout, map, winter }) => {
  it('uses only kit ids the shipped packs list', () => {
    const used = new Set<string>();
    for (const l of layout.landmarks) used.add(l.id);
    for (const r of [...layout.walls, ...layout.fences]) for (const id of r.ids) used.add(id);
    for (const s of layout.trees) for (const id of s.species) used.add(id);
    expect([...used].filter((id) => !KITS.has(id))).toEqual([]);
  });

  it('keeps buildings inside the map, off the roads and the script zones', () => {
    const [w, d] = map.sizeMeters;
    for (const l of layout.landmarks) {
      expect(Math.abs(l.x)).toBeLessThan(w / 2);
      expect(Math.abs(l.z)).toBeLessThan(d / 2);
      if (l.walk) continue;
      for (const r of layout.roads) {
        expect(
          distanceToPolyline(l, r.points as readonly Point[]),
          `${l.id} on a road`,
        ).toBeGreaterThan(5.5);
      }
      for (const z of map.zones) {
        if (z.shape !== 'circle') continue;
        expect(distance(l, z.center), `${l.id} in ${z.id}`).toBeGreaterThan(z.radius * 0.5);
      }
    }
  });

  it('puts no two buildings on top of each other', () => {
    const solid = layout.landmarks.filter((l) => l.collide !== false && !l.walk);
    for (let i = 0; i < solid.length; i++) {
      for (let j = i + 1; j < solid.length; j++) {
        const a = solid[i]!;
        const b = solid[j]!;
        expect(distance(a, b), `${a.id} and ${b.id}`).toBeGreaterThan(7);
      }
    }
  });

  it('shows only markers the mission has', () => {
    const ids = new Set([...SUMMER_MAP.markers, ...WINTER_MAP.markers].map((m) => m.id));
    for (const p of layout.props) if (p.marker) expect(ids.has(p.marker)).toBe(true);
  });

  it('holds the spawn, every zone and the household on dry ground', () => {
    const g = levelHeightmap(layout, map.sizeMeters);
    const L = layout.water!.level;
    expect(g.sampleSurface(map.spawn.position.x, map.spawn.position.z)).toBeGreaterThan(L + 0.5);
    for (const z of [...SUMMER_MAP.zones, ...WINTER_MAP.zones]) {
      if (z.shape !== 'circle') continue;
      expect(g.sampleSurface(z.center.x, z.center.z), `zone ${z.id}`).toBeGreaterThan(L + 0.2);
    }
    for (const a of M7.actors ?? [])
      expect(g.sampleSurface(a.spawn.position.x, a.spawn.position.z), a.id).toBeGreaterThan(
        L + 0.5,
      );
  });

  it('keeps every landmark out of the water, except decks over it', () => {
    const g = levelHeightmap(layout, map.sizeMeters);
    for (const l of layout.landmarks) {
      if (l.walk) continue;
      expect(g.sampleSurface(l.x, l.z), `${l.id} at ${l.x},${l.z}`).toBeGreaterThan(
        layout.water!.level + 0.4,
      );
    }
  });

  it('scatters trees deterministically, off its streets and the house', () => {
    // The same set assemble.ts builds: the layout's circles, the map's zones and the spawn.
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
    for (const s of layout.trees) {
      const run = (): ReturnType<typeof scatterTrees> => {
        const r = new Rng(`level/${layout.terrain}`).fork(s.seed);
        return scatterTrees(s, clear, () => r.next());
      };
      const a = run();
      expect(a).toEqual(run());
      expect(a.length, `${s.seed} fills most of its count`).toBeGreaterThan(s.count * 0.5);
      for (const t of a) {
        if (s.seed === 'liberty-elm') continue;
        expect(t.x < HOUSE.x1 + 4 && t.x > HOUSE.x0 - 4 && t.z < 20 && t.z > -100, s.seed).toBe(
          false,
        );
      }
    }
  });

  it('stays inside the Low preset budget', () => {
    const trees = layout.trees.reduce((n, s) => n + s.count, 0);
    expect(layout.landmarks.length).toBeLessThanOrEqual(120);
    expect(trees).toBeLessThanOrEqual(620);
    expect(layout.props.length).toBeLessThanOrEqual(60);
  });

  it(`dresses the ${winter ? 'bare winter' : 'summer'} scene`, () => {
    const species = layout.trees.flatMap((s) => s.species);
    expect(species.every((id) => id.startsWith('tree_wi_'))).toBe(winter);
    expect(layout.props.some((p) => p.kind === 'effigy')).toBe(!winter);
    expect(layout.ground?.snow ?? 0).toBeGreaterThan(winter ? 0.5 : -1);
    expect(layout.ground === undefined).toBe(!winter);
  });

  it('stands the Liberty Tree on the script elm', () => {
    const elm = layout.trees.find((s) => s.seed === 'liberty-elm')!;
    expect(distance({ x: elm.cx, z: elm.cz }, DISTRIBUTOR_SPOTS.elm)).toBeLessThan(0.1);
    const marker = SUMMER_MAP.markers.find((m) => m.id === 'm-elm')!;
    expect(marker.at).toEqual({ x: -130, y: 0, z: 45 });
  });
});

describe('M7 house', () => {
  const layout = DISTRIBUTOR_SUMMER;
  const front = zoneBox('z-front');
  const safe = zoneBox('z-safe');
  const inside = (p: Point): boolean =>
    p.x > HOUSE.x0 && p.x < HOUSE.x1 && p.z > HOUSE.z0 && p.z < HOUSE.z1;

  it('holds z-front in the front room and z-safe in the back room', () => {
    expect(front.x0).toBeGreaterThan(HOUSE.x0);
    expect(front.x1).toBeLessThan(HOUSE.x1);
    expect(front.z0).toBeGreaterThan(HOUSE.divider);
    expect(front.z1).toBeLessThan(HOUSE.z1);
    expect(safe.x0).toBeGreaterThan(HOUSE.x0);
    expect(safe.x1).toBeLessThan(HOUSE.x1);
    expect(safe.z0).toBeGreaterThan(HOUSE.z0);
    expect(safe.z1).toBeLessThan(HOUSE.divider);
  });

  it('puts the door step outside the front door and the lane behind the back door', () => {
    const door = SUMMER_MAP.zones.find((z) => z.id === 'z-door')!;
    const lane = SUMMER_MAP.zones.find((z) => z.id === 'z-lane')!;
    if (door.shape !== 'circle' || lane.shape !== 'circle') throw new Error('circles expected');
    expect(door.center.z).toBeGreaterThan(HOUSE.z1);
    expect(lane.center.z + lane.radius).toBeLessThan(HOUSE.z0);
    expect(inside(door.center)).toBe(false);
  });

  it('puts the household and the clerk where the script has them', () => {
    for (const id of ['household-w', 'household-b', 'household-s']) {
      const a = M7.actors!.find((x) => x.id === id)!;
      expect(inside(a.spawn.position), id).toBe(true);
    }
    const clerk = M7.actors!.find((x) => x.id === 'clerk')!;
    expect(inside(clerk.spawn.position)).toBe(false);
    expect(inside(M7.map.spawn.position)).toBe(false);
  });

  it('lets the household walk from the front room to z-safe and the player out by both doors', () => {
    const safeMid = { x: 0, z: -49 };
    for (const id of ['household-w', 'household-b', 'household-s']) {
      const a = M7.actors!.find((x) => x.id === id)!;
      expect(crossesWall(layout, a.spawn.position, safeMid), `${id} to the back rooms`).toBe(false);
    }
    // From the spawn through the front door, across the arch, out of the back door to the lane.
    const route = [
      M7.map.spawn.position,
      { x: 0, z: -32 },
      { x: 0, z: -43 },
      { x: 0, z: -56 },
      { x: 0, z: -92 },
    ];
    for (let i = 0; i + 1 < route.length; i++)
      expect(crossesWall(layout, route[i]!, route[i + 1]!), `leg ${i}`).toBe(false);
  });

  it('closes the walls: the front room cannot be crossed to the back room off the arch', () => {
    // Through the divider's stub (x -9), through the side wall, and through the back wall off its door.
    expect(crossesWall(layout, { x: -9, z: -38 }, { x: -9, z: -46 })).toBe(true);
    expect(crossesWall(layout, { x: -6, z: -36 }, { x: -14, z: -36 })).toBe(true);
    expect(crossesWall(layout, { x: 6, z: -50 }, { x: 6, z: -58 })).toBe(true);
  });

  it('keeps the desk prompt on the script marker, and the desk by the west wall', () => {
    const marker = SUMMER_MAP.markers.find((m) => m.id === 'm-desk')!;
    const spot = layout.props.find((p) => p.marker === 'm-desk')!;
    expect(marker.at).toEqual({ x: -8, y: 0, z: -46 });
    expect(spot.prompt).toBeTruthy();
    expect(distance(spot, { x: -8, z: -46 })).toBeLessThan(0.1);
    const desk = layout.props.find((p) => p.kind === 'desk')!;
    expect(inside(desk)).toBe(true);
    expect(desk.x).toBeLessThan(HOUSE.x0 + 1.2);
    expect(desk.z).toBeLessThan(HOUSE.divider);
  });

  it('leaves the yard, the gate and the way to the lane clear of buildings and fence', () => {
    for (const l of layout.landmarks) {
      if (l.walk) continue;
      expect(distance(l, { x: 0, z: -2 }), `${l.id} in the yard`).toBeGreaterThan(30);
    }
    const runs = layout.fences;
    for (const p of [
      { x: 0, z: 16 },
      { x: 0, z: 8 },
      { x: 0, z: -22 },
      { x: 0, z: -92 },
    ])
      for (const r of runs) expect(distanceToPolyline(p, r.points)).toBeGreaterThan(2.2);
    // The crowd's way in and out never runs through a fence.
    for (const path of M7.map.paths) {
      for (let i = 0; i + 1 < path.points.length; i++) {
        const a = path.points[i]!;
        const b = path.points[i + 1]!;
        const n = Math.max(1, Math.ceil(distance(a, b) / 3));
        for (let k = 0; k <= n; k++) {
          const p = { x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n };
          for (const r of runs) expect(distanceToPolyline(p, r.points)).toBeGreaterThan(2.2);
        }
      }
    }
  });

  it('builds the shell from the plan: wall blocks match the wall pieces', () => {
    const walls = layout.props.filter((p) => p.kind.startsWith('wall'));
    expect(walls).toHaveLength(8);
    const blockLength = (layout.blocks ?? []).reduce(
      (n, b) => n + blockBoxes(b).reduce((m, k) => m + 2 * k.hx, 0),
      0,
    );
    const pieceLength = walls.reduce((n, p) => n + (p.len ?? 0), 0);
    expect(blockLength).toBeCloseTo(pieceLength, 5);
  });
});
