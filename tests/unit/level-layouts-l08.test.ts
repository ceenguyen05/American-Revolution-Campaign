import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { M17 } from '../../src/missions/data/m17-bemis-heights';
import { M18 } from '../../src/missions/data/m18-winter-camp';
import { M19 } from '../../src/missions/data/m19-the-hottest-day';
import { M20 } from '../../src/missions/data/m20-camden';
import { allLayouts, layoutFor } from '../../src/level/layouts';
import { BEMIS_HEIGHTS_M17 } from '../../src/level/layouts/bemis-heights-m17';
import { CAMDEN_M20 } from '../../src/level/layouts/camden-m20';
import { MONMOUTH_M19 } from '../../src/level/layouts/monmouth-m19';
import { VALLEY_FORGE_M18 } from '../../src/level/layouts/valley-forge-m18';
import {
  blockBoxes,
  distance,
  distanceToPolyline,
  type LevelLayout,
  type Point,
} from '../../src/level/layout';
import { levelHeightmap } from '../../src/level/terrain';
import type { MapDef, MissionDef } from '../../src/missions/schema';

/** Every kit asset id the shipped packs list (all packs load together). */
function kitIds(): Set<string> {
  const out = new Set<string>();
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (name.endsWith('.kit.json')) {
        const kit = JSON.parse(readFileSync(p, 'utf8')) as { assets?: Record<string, unknown> };
        for (const id of Object.keys(kit.assets ?? {})) out.add(id);
      }
    }
  };
  walk(join(__dirname, '../../public/packs'));
  return out;
}
const KITS = kitIds();

interface Case {
  name: string;
  layout: LevelLayout;
  mission: MissionDef;
  map: MapDef;
}
const CASES: Case[] = [
  { name: 'M17 Bemis Heights', layout: BEMIS_HEIGHTS_M17, mission: M17, map: M17.map },
  { name: 'M18 Valley Forge', layout: VALLEY_FORGE_M18, mission: M18, map: M18.map },
  { name: 'M19 Monmouth', layout: MONMOUTH_M19, mission: M19, map: M19.map },
  { name: 'M20 Camden', layout: CAMDEN_M20, mission: M20, map: M20.map },
];

const maps = new Map<LevelLayout, ReturnType<typeof levelHeightmap>>();
const ground = (c: Case): ReturnType<typeof levelHeightmap> => {
  let h = maps.get(c.layout);
  if (!h) {
    h = levelHeightmap(c.layout, c.map.sizeMeters);
    maps.set(c.layout, h);
  }
  return h;
};
const level = (l: LevelLayout): number => l.water?.level ?? 0;

describe('registry (L-08)', () => {
  it('finds a layout for the terrain of M17 to M20', () => {
    for (const c of CASES) {
      expect(layoutFor(c.map.terrain, c.mission.id), c.name).toBe(c.layout);
      expect(c.layout.terrain).toBe(c.map.terrain);
    }
  });
  it('keeps every terrain seed distinct', () => {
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

  it('keeps every landmark and block inside the map', () => {
    const [w, d] = map.sizeMeters;
    for (const l of layout.landmarks) {
      expect(Math.abs(l.x), `${l.id} x`).toBeLessThan(w / 2);
      expect(Math.abs(l.z), `${l.id} z`).toBeLessThan(d / 2);
    }
    for (const b of layout.blocks ?? []) {
      for (const p of b.points) {
        expect(Math.abs(p.x)).toBeLessThanOrEqual(w / 2);
        expect(Math.abs(p.z)).toBeLessThanOrEqual(d / 2);
      }
    }
  });

  it('puts no solid building on a road', () => {
    const roads = layout.roads.map(
      (r) => r.points ?? map.paths.find((p) => p.id === r.path)!.points,
    );
    for (const l of layout.landmarks) {
      if (l.collide === false || (l.pad ?? 8) < 5) continue;
      for (const road of roads) {
        expect(
          distanceToPolyline(l, road as readonly Point[]),
          `${l.id} at ${l.x},${l.z}`,
        ).toBeGreaterThan(5.5);
      }
    }
  });

  it('stands the player on dry ground and keeps circle zones dry', () => {
    // Without water the surface height is only the terrain's; dry means above the water level.
    if (!layout.water) return;
    const g = ground(c);
    const L = level(layout);
    expect(g.sampleSurface(map.spawn.position.x, map.spawn.position.z)).toBeGreaterThan(L + 0.5);
    for (const z of map.zones) {
      if (z.shape !== 'circle') continue;
      expect(g.sampleSurface(z.center.x, z.center.z), `zone ${z.id}`).toBeGreaterThan(L + 0.3);
    }
    for (const m of map.markers) {
      const at = m.at;
      if (typeof at === 'string') continue;
      expect(g.sampleSurface(at.x, at.z), `marker ${m.id}`).toBeGreaterThan(L + 0.2);
    }
  });

  it('names only markers its props use', () => {
    const ids = new Set(map.markers.map((m) => m.id));
    for (const p of layout.props) if (p.marker) expect(ids.has(p.marker), p.marker).toBe(true);
  });
});

describe('M17 Bemis Heights', () => {
  it('leaves the wheat walkable and the Breymann flank gap open', () => {
    const wheat = BEMIS_HEIGHTS_M17.landmarks.filter((l) => l.id.startsWith('sa_crop_wheat'));
    expect(wheat.length).toBeGreaterThan(20);
    expect(wheat.every((l) => l.collide === false)).toBe(true);
    const wall = BEMIS_HEIGHTS_M17.fences.find((f) => f.points.some((p) => p.z === -430))!;
    const gap = M17.map.zones.find((z) => z.id === 'z-gap')!;
    expect(gap.shape).toBe('circle');
    if (gap.shape === 'circle')
      expect(distanceToPolyline(gap.center, wall.points)).toBeGreaterThan(gap.radius);
  });
});

describe('M18 Valley Forge', () => {
  it('has the player hut on the north row and a lane for the parade march', () => {
    const hut = VALLEY_FORGE_M18.landmarks.find((l) => l.x === -190 && l.z === 18);
    expect(hut?.id).toBe('fr_log_cabin');
    const march = M18.map.paths.find((p) => p.id === 'p-company-parade')!;
    for (const l of VALLEY_FORGE_M18.landmarks) {
      expect(distanceToPolyline(l, march.points), `${l.id} at ${l.x},${l.z}`).toBeGreaterThan(5);
    }
  });
  it('keeps the wash on the dry north bank of the creek', () => {
    const c = CASES[1]!;
    const g = ground(c);
    expect(g.sampleSurface(-150, 140)).toBeGreaterThan(level(c.layout) + 0.3);
    expect(g.sampleSurface(-150, 149)).toBeLessThan(level(c.layout) - 0.1);
  });
});

/** The x of a north-south polyline at z, by linear interpolation (the polyline runs in z). */
function xAt(line: readonly Point[], z: number): number {
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i]!;
    const b = line[i + 1]!;
    const lo = Math.min(a.z, b.z);
    const hi = Math.max(a.z, b.z);
    if (z >= lo && z <= hi) return a.x + ((b.x - a.x) * (z - a.z)) / (b.z - a.z || 1);
  }
  return NaN;
}

describe('M19 Monmouth: the block at z-front-of-guns', () => {
  const blocks = MONMOUTH_M19.blocks ?? [];
  // The retreat gap stays open for NPCs: the player-only block (E-29) is not counted here.
  const covers = (z: number): boolean =>
    blocks.some(
      (b) =>
        !b.playerOnly &&
        blockBoxes(b).some((k) => Math.abs(z - k.z) <= k.hx && Math.abs(k.rotY) > 1),
    );

  it('spans the window and covers the zone line but for the retreat gap', () => {
    const zone = M19.map.zones.find((z) => z.id === 'z-front-of-guns')!;
    expect(zone.shape).toBe('box');
    for (let z = -440; z <= 440; z += 4) {
      const open = z > -18 && z < -2;
      expect(covers(z), `z ${z}`).toBe(!open);
    }
  });

  it('lets the retreat and fall-back paths through and keeps every western zone behind it', () => {
    for (const id of ['p-retreat', 'p-fall-back']) {
      const path = M19.map.paths.find((p) => p.id === id)!;
      for (let i = 0; i + 1 < path.points.length; i++) {
        const a = path.points[i]!;
        const b = path.points[i + 1]!;
        if ((a.x + 186) * (b.x + 186) < 0) {
          const t = (-186 - a.x) / (b.x - a.x);
          const z = a.z + (b.z - a.z) * t;
          expect(z, `${id} crosses the line at z ${z}`).toBeGreaterThan(-18);
          expect(z).toBeLessThan(-2);
        }
      }
    }
    for (const id of [
      'z-spring',
      'z-crew',
      'z-crew2',
      'z-wounded-lay',
      'z-aid',
      'z-wagons',
      'z-shade',
    ]) {
      const z = M19.map.zones.find((q) => q.id === id)!;
      if (z.shape === 'circle') expect(z.center.x + z.radius, id).toBeLessThan(-190);
    }
  });

  it('has a bridge deck over the morass channel with dry ends', () => {
    const c = CASES[2]!;
    const g = ground(c);
    const bridge = MONMOUTH_M19.landmarks.find((l) => l.id === 'bridge_north_bridge')!;
    expect(bridge.walk?.length).toBe(1);
    expect(g.sampleSurface(-110, -10)).toBeLessThan(level(c.layout) - 0.2);
    expect(g.sampleSurface(-122, -10)).toBeGreaterThan(level(c.layout) + 0.2);
    expect(g.sampleSurface(-98, -10)).toBeGreaterThan(level(c.layout) + 0.2);
  });
});

describe('M20 Camden: the swamp is closed', () => {
  const c = CASES[3]!;
  const [west, east, north, south] = CAMDEN_M20.blocks!;

  it('runs a block along each shore, three metres inland, and across both ends', () => {
    expect(west!.points.length).toBeGreaterThan(10);
    expect(east!.points.length).toBeGreaterThan(8);
    expect(Math.abs(north!.points[0]!.z)).toBeGreaterThan(440);
    expect(Math.abs(south!.points[0]!.z)).toBeGreaterThan(440);
    // The blocks touch: the ends of the shore lines meet the end blocks.
    expect(distance(west!.points[0]!, north!.points[0]!)).toBeLessThan(5);
    expect(distance(east!.points[0]!, north!.points[north!.points.length - 1]!)).toBeLessThan(5);
    expect(distance(west!.points[west!.points.length - 1]!, south!.points[0]!)).toBeLessThan(5);
    expect(
      distance(east!.points[east!.points.length - 1]!, south!.points[south!.points.length - 1]!),
    ).toBeLessThan(5);
  });

  it('keeps all ground between the blocks dry, so the water is out of reach', () => {
    const g = ground(c);
    for (let z = -430; z <= 430; z += 15) {
      const x0 = xAt(west!.points, z);
      const x1 = xAt(east!.points, z);
      for (let x = x0 + 1; x <= x1 - 1; x += 15) {
        expect(g.sampleSurface(x, z), `${x},${z}`).toBeGreaterThan(level(CAMDEN_M20) + 0.1);
      }
    }
  });

  it('puts the neck, the rally, the stragglers and the road inside, and the neck on the only way', () => {
    for (const m of M20.map.markers) {
      if (typeof m.at === 'string') continue;
      const x0 = xAt(west!.points, m.at.z);
      const x1 = xAt(east!.points, m.at.z);
      expect(m.at.x, m.id).toBeGreaterThan(x0);
      expect(m.at.x, m.id).toBeLessThan(x1);
    }
    // At the neck the west shore stands in to within 50 m of the road.
    expect(-150 - xAt(west!.points, -170)).toBeLessThan(50);
    // Each end of the corridor is closed.
    expect(blockBoxes(north!).length + blockBoxes(south!).length).toBe(2);
  });
});
