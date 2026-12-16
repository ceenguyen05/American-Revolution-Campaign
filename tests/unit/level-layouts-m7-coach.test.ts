import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { M7 } from '../../src/missions/data/unreleased';
import { DISTRIBUTOR_SUMMER, DISTRIBUTOR_WINTER } from '../../src/level/layouts/distributor-m7';

/** Bounding box of the coach house model, from the newest Lexington pack kit. */
function coachBox(): { min: number[]; max: number[] } | null {
  const root = join(__dirname, '../../public/packs/set-05-lexington');
  if (!existsSync(root)) return null;
  for (const h of readdirSync(root).filter((d) => !d.includes('.'))) {
    const f = join(root, h, 'env/env.kit.json');
    if (!existsSync(f)) continue;
    const kit = JSON.parse(readFileSync(f, 'utf8')) as {
      assets: Record<string, { bbox: { min: number[]; max: number[] } }>;
    };
    const a = kit.assets['bldg_outbuilding_thatch'];
    if (a) return a.bbox;
  }
  return null;
}

describe('M7 coach house marker (BT triage)', () => {
  const marker = M7.map.markers.find((m) => m.id === 'm-coach')!;
  const at = marker.at as { x: number; z: number };

  it.each([
    ['summer', DISTRIBUTOR_SUMMER],
    ['winter', DISTRIBUTOR_WINTER],
  ])('%s: the marker stands outside the coach house box, within 4 m of it', (_name, layout) => {
    const l = layout.landmarks.find((q) => q.id === 'bldg_outbuilding_thatch');
    expect(l).toBeDefined();
    const box = coachBox();
    if (!box) return; // packs not built in this checkout
    const r = l!.rotY ?? 0;
    const c = Math.cos(r);
    const s = Math.sin(r);
    const dx = at.x - l!.x;
    const dz = at.z - l!.z;
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    const ox = Math.abs(lx - (box.min[0]! + box.max[0]!) / 2) - (box.max[0]! - box.min[0]!) / 2;
    const oz = Math.abs(lz - (box.min[2]! + box.max[2]!) / 2) - (box.max[2]! - box.min[2]!) / 2;
    const outside = Math.max(ox, oz);
    expect(outside).toBeGreaterThanOrEqual(-0.05);
    expect(outside).toBeLessThan(4);
  });
});
