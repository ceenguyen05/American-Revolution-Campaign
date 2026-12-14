import { existsSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { poolSourceFor } from '../../src/gameplay/npc/looks';
import { M10, M11, M12 } from '../../src/missions/data';

/** Pool ids the shipped packs hold (every pack's `pools/` folder). */
function builtPools(): Set<string> {
  const out = new Set<string>();
  const root = 'public/packs';
  if (!existsSync(root)) return out;
  for (const pack of readdirSync(root)) {
    for (const hash of existsSync(`${root}/${pack}`) ? readdirSync(`${root}/${pack}`) : []) {
      const dir = `${root}/${pack}/${hash}/pools`;
      if (existsSync(dir)) for (const p of readdirSync(dir)) out.add(p);
    }
  }
  return out;
}

describe('stand-in pools', () => {
  it('a real pool wins over a stand-in, and a missing one falls back', () => {
    const has = (id: string): boolean => id === 'militia-man' || id === 'redcoat-line-infantry';
    expect(poolSourceFor('redcoat-line-infantry', has)).toBe('redcoat-line-infantry');
    expect(poolSourceFor('hessian-officer', (id) => id === 'hessian-musketeer')).toBe(
      'hessian-musketeer',
    );
    expect(poolSourceFor('hessian-gunner', has)).toBeNull();
    expect(poolSourceFor('native-man', has)).toBeNull();
  });

  it('every character of the slice missions has a pool or a stand-in in the shipped packs', () => {
    const built = builtPools();
    if (built.size === 0) return;
    const bare: string[] = [];
    for (const m of [M10, M11, M12]) {
      for (const c of new Set([...m.actors, ...m.groups].map((x) => x.character)))
        if (poolSourceFor(c, (id) => built.has(id)) === null) bare.push(`${m.id}:${c}`);
    }
    expect(bare).toEqual([]);
  });
});
