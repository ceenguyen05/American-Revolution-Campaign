import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { M1 } from '../../src/missions/data/unreleased';
import { layoutFor } from '../../src/level/layouts';
import {
  FORD_HALF,
  RIVER_LEVEL,
  WALK_ID,
  WALK_M1,
  WALK_SPOTS,
} from '../../src/level/layouts/walk-m1';
import { distance, distanceToPolyline, type Point } from '../../src/level/layout';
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
const MAP = M1.map;
const g = levelHeightmap(WALK_M1, MAP.sizeMeters);
const centre = (id: string): Point => {
  const z = MAP.zones.find((q) => q.id === id)!;
  if (z.shape === 'polygon') throw new Error('polygon');
  return { x: z.center.x, z: z.center.z };
};

describe('M1 The Walk layout (L-20)', () => {
  it('is the layout of the mission crop', () => {
    expect(M1.id).toBe(WALK_ID);
    expect(MAP.terrain).toBe('set-03-frontier-m2');
    expect(layoutFor(MAP.terrain, M1.id)).toBe(WALK_M1);
    expect(layoutFor('set-03-frontier-m1')).not.toBe(WALK_M1);
  });

  it('uses only kit ids the shipped packs list', () => {
    const used = new Set<string>();
    for (const l of WALK_M1.landmarks) used.add(l.id);
    for (const s of WALK_M1.trees) for (const id of s.species) used.add(id);
    expect([...used].filter((id) => !KITS.has(id))).toEqual([]);
  });

  it('puts the script spots where the data has them', () => {
    expect(distance(WALK_SPOTS.fire, centre('z-fire'))).toBeLessThan(0.1);
    expect(distance(WALK_SPOTS.town, centre('z-town'))).toBeLessThan(0.1);
    expect(distance(WALK_SPOTS.northLanding, centre('z-ford'))).toBeLessThan(25);
    for (const id of ['m-blaze', 'm-neighbour', 'm-elder']) {
      const m = MAP.markers.find((q) => q.id === id)!.at as Point;
      const p = WALK_M1.props.find((q) => q.marker === id)!;
      expect(distance(p, m), id).toBeLessThan(0.5);
      expect(p.prompt).toBeTruthy();
    }
    const fire = WALK_M1.props.find((p) => p.kind === 'fire')!;
    expect(distance(fire, WALK_SPOTS.fire)).toBeLessThan(1);
  });

  it('draws no dwelling in the town: a fire, logs and bundles only', () => {
    const kinds = new Set(
      WALK_M1.props
        .filter((p) => distance(p, WALK_SPOTS.town) < 45 && !p.marker)
        .map((p) => p.kind),
    );
    expect([...kinds].sort()).toEqual(['bundle', 'fire', 'log']);
    for (const l of WALK_M1.landmarks)
      expect(distance(l, WALK_SPOTS.town), l.id).toBeGreaterThan(60);
    expect(WALK_M1.landmarks.every((l) => l.id.startsWith('rk_'))).toBe(true);
  });

  it('keeps the town, the actors and the landings on dry ground', () => {
    const dry = (p: Point, what: string): void =>
      expect(g.sampleSurface(p.x, p.z), what).toBeGreaterThan(RIVER_LEVEL + 0.3);
    dry(MAP.spawn.position, 'player spawn');
    for (const id of ['z-town', 'z-fire', 'z-mid', 'z-south', 'z-north']) dry(centre(id), id);
    dry(WALK_SPOTS.southLanding, 'south landing');
    dry(WALK_SPOTS.northLanding, 'north landing');
    for (const a of M1.actors ?? []) dry(a.spawn.position, a.id);
    for (const grp of M1.groups ?? []) dry(grp.spawn.position, grp.id);
  });

  it('lays a shallow wading ford with deep water either side', () => {
    const at = (x: number): number => g.sampleSurface(x, 0);
    // Wading: under the surface, but less than a metre.
    for (const x of [-FORD_HALF + 3, 0, FORD_HALF - 3]) {
      expect(at(x), `ford at ${x}`).toBeLessThan(RIVER_LEVEL);
      expect(RIVER_LEVEL - at(x), `ford depth at ${x}`).toBeLessThan(1);
    }
    // Deep water in the reaches, so the crossing is only at the ford.
    for (const x of [-120, -40, 40, 120])
      expect(RIVER_LEVEL - at(x), `reach at ${x}`).toBeGreaterThan(1.2);
  });

  it('runs the walkers path over the ford and the roads clear of the town', () => {
    for (const r of WALK_M1.roads) expect(r.points!.length).toBeGreaterThan(1);
    const across = WALK_M1.roads[1]!.points!;
    expect(distanceToPolyline(WALK_SPOTS.ford, across)).toBeLessThan(1);
    const home = WALK_M1.roads[2]!.points!;
    expect(distanceToPolyline(WALK_SPOTS.elder, home)).toBeLessThan(2);
    expect(distance(home[home.length - 1]!, WALK_SPOTS.town)).toBeLessThan(15);
  });

  it('stays inside the Low preset budget and the winter ground is off', () => {
    const trees = WALK_M1.trees.reduce((n, s) => n + s.count, 0);
    expect(trees).toBeLessThanOrEqual(620);
    expect(WALK_M1.landmarks.length).toBeLessThanOrEqual(120);
    expect(WALK_M1.props.length).toBeLessThanOrEqual(60);
    expect(WALK_M1.ground).toBeUndefined();
    expect(M1.environment.season).toBe('autumn');
  });
});
