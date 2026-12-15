import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { layoutFor } from '../../src/level/layouts';
import type { LandmarkPlacement } from '../../src/level/layout';
import type { MapDef, MissionDef } from '../../src/missions/schema';
import * as released from '../../src/missions/data/index';
import * as unreleased from '../../src/missions/data/unreleased';

/** Kit asset id to its model-space bounding box, from the newest build of each pack. */
function kitBoxes(): Map<string, { min: number[]; max: number[] }> {
  const out = new Map<string, { min: number[]; max: number[] }>();
  const root = join(__dirname, '../../public/packs');
  if (!existsSync(root)) return out;
  const walk = (dir: string): void => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.kit.json')) {
        const kit = JSON.parse(readFileSync(p, 'utf8')) as {
          assets?: Record<string, { bbox?: { min: number[]; max: number[] } }>;
        };
        for (const [id, a] of Object.entries(kit.assets ?? {}))
          if (a.bbox && !out.has(id)) out.set(id, a.bbox);
      }
    }
  };
  for (const pack of readdirSync(root)) {
    const builds = readdirSync(join(root, pack))
      .map((h) => ({ h, t: statSync(join(root, pack, h)).mtimeMs }))
      .sort((a, b) => b.t - a.t);
    if (builds[0]) walk(join(root, pack, builds[0].h));
  }
  return out;
}

const BOXES = kitBoxes();

/** Depth of a point inside a placed building's footprint box; <= 0 means outside. */
function depthInside(l: LandmarkPlacement, px: number, pz: number): number {
  if (l.collide === false || l.walk) return 0;
  const b = BOXES.get(l.id);
  if (!b) return 0;
  const r = l.rotY ?? 0;
  const c = Math.cos(r);
  const s = Math.sin(r);
  const dx = px - l.x;
  const dz = pz - l.z;
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  const cx = (b.min[0]! + b.max[0]!) / 2;
  const cz = (b.min[2]! + b.max[2]!) / 2;
  const ox = Math.abs(lx - cx) - (b.max[0]! - b.min[0]!) / 2;
  const oz = Math.abs(lz - cz) - (b.max[2]! - b.min[2]!) / 2;
  return -Math.max(ox, oz);
}

/**
 * Look-at points that name the building itself (compass off, no interact): a point inside its
 * own box is the intent. Anything not listed here must stand outside every building.
 */
const LOOK_AT = new Set(['m-store', 'm-coach', 'm-steeple', 'm-meetinghouse', 'm-gun-mud']);

function zoneCentre(map: MapDef, id: string): { x: number; z: number } | undefined {
  const z = map.zones.find((q) => q.id === id);
  if (!z) return undefined;
  if (z.shape !== 'polygon') return z.center;
  const n = z.points.length || 1;
  return {
    x: z.points.reduce((a, p) => a + p.x, 0) / n,
    z: z.points.reduce((a, p) => a + p.z, 0) / n,
  };
}

function allMissions(): MissionDef[] {
  const out = new Map<string, MissionDef>();
  for (const mod of [released, unreleased])
    for (const v of Object.values(mod))
      for (const d of Array.isArray(v) ? v : [v])
        if (d && typeof d === 'object' && 'outcomes' in d && 'id' in d)
          out.set((d as MissionDef).id, d as MissionDef);
  return [...out.values()];
}

describe('mission markers and spawns against building colliders', () => {
  const defs = allMissions();
  it('covers all 24 missions', () => expect(defs.length).toBe(24));

  it('no marker, actor or group spawn stands inside a building box (look-at points aside)', () => {
    if (BOXES.size === 0) return; // packs not built in this checkout
    const bad: string[] = [];
    for (const d of defs) {
      const maps: Array<[string, MapDef]> = [
        ['start', d.map],
        ...(d.stages ?? []).map((s): [string, MapDef] => [s.id, s.map]),
      ];
      for (const [stage, map] of maps) {
        const layout = layoutFor(map.terrain, d.id, stage === 'start' ? undefined : stage);
        if (!layout) continue;
        const pts: Array<[string, number, number]> = [];
        for (const m of map.markers) {
          const at = typeof m.at === 'string' ? zoneCentre(map, m.at) : m.at;
          if (at && !LOOK_AT.has(m.id)) pts.push([`marker ${m.id}`, at.x, at.z]);
        }
        for (const a of d.actors)
          if ((a.stage ?? 'start') === stage && !a.spawn.absoluteY)
            pts.push([`actor ${a.id}`, a.spawn.position.x, a.spawn.position.z]);
        for (const g of d.groups)
          if ((g.stage ?? 'start') === stage && !g.spawn.absoluteY)
            pts.push([`group ${g.id}`, g.spawn.position.x, g.spawn.position.z]);
        for (const [label, x, z] of pts)
          for (const l of layout.landmarks) {
            const depth = depthInside(l, x, z);
            if (depth > 0.05)
              bad.push(
                `${d.id} ${stage} ${label} (${x}, ${z}) inside ${l.id} by ${depth.toFixed(1)} m`,
              );
          }
      }
    }
    expect(bad).toEqual([]);
  });
});
