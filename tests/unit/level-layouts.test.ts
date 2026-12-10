import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { M11 } from '../../src/missions/data';
import { layoutFor, layoutIds } from '../../src/level/layouts';
import { LEXINGTON_M2 } from '../../src/level/layouts/lexington-m2';
import { distance, insidePolygon, scatterTrees, type KeepClear } from '../../src/level/layout';
import { Rng } from '../../src/core/rng';

/** Asset ids the shipped Lexington pack's kit tables list (env and env2) and the shared props pack's. */
function kitIds(): Set<string> {
  const root = join(__dirname, '../../public/packs/set-05-lexington');
  const hash = readdirSync(root).find((d) => !d.includes('.'))!;
  const ids = new Set<string>();
  for (const f of ['env/env.kit.json', 'env/env2.kit.json']) {
    const kit = JSON.parse(readFileSync(join(root, hash, f), 'utf8')) as {
      assets: Record<string, unknown>;
    };
    for (const id of Object.keys(kit.assets)) ids.add(id);
  }
  const props = join(__dirname, '../../public/packs/set-11-props');
  const propsHash = readdirSync(props).find((d) => !d.includes('.'))!;
  const kit = JSON.parse(
    readFileSync(join(props, propsHash, 'env-props/env-props.kit.json'), 'utf8'),
  ) as { assets: Record<string, unknown> };
  for (const id of Object.keys(kit.assets)) ids.add(id);
  return ids;
}

describe('Lexington M2 layout', () => {
  it('is found by the terrain id M11 names', () => {
    expect(layoutIds()).toContain('set-05-lexington-m2');
    expect(layoutFor(M11.map.terrain)).toBe(LEXINGTON_M2);
    expect(layoutFor('set-99-nowhere')).toBeNull();
  });

  it('uses only ids the pack kit tables hold', () => {
    const ids = kitIds();
    const used = new Set<string>();
    for (const l of LEXINGTON_M2.landmarks) used.add(l.id);
    for (const r of [...LEXINGTON_M2.walls, ...LEXINGTON_M2.fences])
      for (const id of r.ids) used.add(id);
    for (const s of LEXINGTON_M2.trees) for (const id of s.species) used.add(id);
    const missing = [...used].filter((id) => !ids.has(id));
    expect(missing).toEqual([]);
  });

  it('places the script landmarks where the M11 map table puts them', () => {
    const at = (id: string): { x: number; z: number }[] =>
      LEXINGTON_M2.landmarks.filter((l) => l.id === id);
    expect(at('lm_buckman_tavern')).toHaveLength(1);
    expect([at('lm_buckman_tavern')[0]!.x, at('lm_buckman_tavern')[0]!.z]).toEqual([150, -72]);
    expect([at('lm_lexington_meetinghouse')[0]!.x, at('lm_lexington_meetinghouse')[0]!.z]).toEqual([
      30, 43,
    ]);
    // Only the tavern is lit; the script's meetinghouse is dark.
    expect(LEXINGTON_M2.landmarks.filter((l) => l.lit).map((l) => l.id)).toEqual([
      'lm_buckman_tavern',
    ]);
  });

  it('keeps every building inside the map and off the Green and the roads', () => {
    const [w, d] = M11.map.sizeMeters;
    const green = LEXINGTON_M2.greens[0]!;
    const roads = M11.map.paths.map((p) => p.points);
    for (const l of LEXINGTON_M2.landmarks) {
      expect(Math.abs(l.x)).toBeLessThan(w / 2);
      expect(Math.abs(l.z)).toBeLessThan(d / 2);
      // The script puts the meetinghouse on the south side of the common (M11 section 2).
      if (l.id !== 'lm_lexington_meetinghouse') {
        expect(insidePolygon(l, green), `${l.id} on the Green`).toBe(false);
      }
      for (const road of roads) {
        for (let i = 0; i + 1 < road.length; i++) {
          // distance to the segment must clear the building's pad
          const a = road[i]!;
          const b = road[i + 1]!;
          const t = Math.max(
            0,
            Math.min(
              1,
              ((l.x - a.x) * (b.x - a.x) + (l.z - a.z) * (b.z - a.z)) /
                ((b.x - a.x) ** 2 + (b.z - a.z) ** 2),
            ),
          );
          const dist = distance(l, { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
          expect(dist, `${l.id} on a road`).toBeGreaterThan((l.pad ?? 8) * 0.5 + 2.5);
        }
      }
    }
  });

  it('puts the muster props, the roll and the musket where the script names them', () => {
    const roll = LEXINGTON_M2.props.find((p) => p.marker === 'm-roll')!;
    expect([roll.x, roll.z]).toEqual([150, -60]);
    const musket = LEXINGTON_M2.props.find((p) => p.marker === 'm-musket')!;
    expect([musket.x, musket.z]).toEqual([40, -9]);
    const markers = new Set(M11.map.markers.map((m) => m.id));
    for (const p of LEXINGTON_M2.props) if (p.marker) expect(markers.has(p.marker)).toBe(true);
  });

  it('scatters trees deterministically and none on the Green or in the muster ground', () => {
    const clear: KeepClear = {
      circles: [...LEXINGTON_M2.clear],
      polygons: [...LEXINGTON_M2.greens],
      lines: [],
    };
    for (const s of LEXINGTON_M2.trees) {
      const r1 = new Rng(`level/${LEXINGTON_M2.terrain}`).fork(s.seed);
      const r2 = new Rng(`level/${LEXINGTON_M2.terrain}`).fork(s.seed);
      const a = scatterTrees(s, clear, () => r1.next());
      const b = scatterTrees(s, clear, () => r2.next());
      expect(a).toEqual(b);
      expect(a.length).toBeGreaterThan(s.count * 0.6);
      for (const t of a) {
        expect(insidePolygon(t, LEXINGTON_M2.greens[0]!)).toBe(false);
        expect(distance(t, { x: 148, z: -62 })).toBeGreaterThan(24);
      }
    }
  });
});
