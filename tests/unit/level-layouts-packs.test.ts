import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { allLayouts } from '../../src/level/layouts';

/** Kit id to the pack whose kit file defines it. */
function kitPacks(): Map<string, string> {
  const out = new Map<string, string>();
  const root = join(__dirname, '../../public/packs');
  const walk = (dir: string): void => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.kit.json')) {
        const pack = relative(root, p).split(sep)[0]!;
        const kit = JSON.parse(readFileSync(p, 'utf8')) as { assets?: Record<string, unknown> };
        for (const id of Object.keys(kit.assets ?? {})) out.set(id, pack);
      }
    }
  };
  walk(root);
  return out;
}
const KITS = kitPacks();
const BUILT = new Set(
  readdirSync(join(__dirname, '../../public/packs')).filter(
    (n) => n.startsWith('set-') || n === 'common',
  ),
);

describe('layout pack lists (L-27)', () => {
  const layouts = allLayouts();

  it('name every pack whose kit a layout places from', () => {
    const bad: string[] = [];
    for (const { key, layout } of layouts) {
      const ids = [
        ...layout.landmarks.map((l) => l.id),
        ...[...layout.walls, ...layout.fences].flatMap((r) => r.ids),
        ...layout.trees.flatMap((t) => t.species),
      ];
      const need = new Set(
        ids.map((id) => KITS.get(id)).filter((p): p is string => p !== undefined),
      );
      for (const sh of layout.ships ?? [])
        need.add(sh.id === 'ship_merchant_transport' ? 'set-06-new-york' : 'set-04-boston');
      const have = new Set(layout.packs ?? []);
      const missing = [...need].filter((p) => !have.has(p));
      if (missing.length) bad.push(`${key}: ${missing.join(', ')}`);
    }
    expect(bad).toEqual([]);
  });

  it('list only packs that are built, or the two declared M2 sets with no assets yet', () => {
    const allowed = new Set([...BUILT, 'set-01-atlantic', 'set-02-philadelphia']);
    for (const { key, layout } of layouts)
      for (const p of layout.packs ?? []) expect(allowed.has(p), `${key}: ${p}`).toBe(true);
  });

  it('put the location set of the crop first', () => {
    for (const { key, layout } of layouts) {
      const own = /^(set-\d\d-[a-z]+)-m\d+$/.exec(layout.terrain)?.[1];
      if (own && layout.packs && layout.packs.includes(own)) expect(layout.packs[0], key).toBe(own);
    }
  });
});
