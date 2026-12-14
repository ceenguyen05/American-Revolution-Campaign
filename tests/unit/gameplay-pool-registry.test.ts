/**
 * Character pools and the registries: every shared pool the common pack carries can be named
 * by a script, and every character a mission uses is drawn from a pool or a stand-in.
 */
import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { STAND_IN_POOLS } from '../../src/gameplay/npc/looks';
import { M10, M11, M12 } from '../../src/missions/data';
import { M1, M2, M3, M4, M5, M6, M7, M8, M9 } from '../../src/missions/data/unreleased';
import { M13 } from '../../src/missions/data/m13-breeds-hill';
import { M14 } from '../../src/missions/data/m14-night-crossing';
import { M15 } from '../../src/missions/data/m15-crossing-the-ice';
import { M16 } from '../../src/missions/data/m16-oriskany';
import { M17 } from '../../src/missions/data/m17-bemis-heights';
import { M18 } from '../../src/missions/data/m18-winter-camp';
import { M19 } from '../../src/missions/data/m19-the-hottest-day';
import { M20 } from '../../src/missions/data/m20-camden';
import { M21 } from '../../src/missions/data/m21-the-ridge';
import { M22 } from '../../src/missions/data/m22-cowpens';
import { M23 } from '../../src/missions/data/m23-redoubt-10';
import { M24 } from '../../src/missions/data/m24-evacuation-day';

const REGISTRY_MODULES = import.meta.glob<Record<string, unknown>>(
  '../../src/missions/data/registries*.ts',
  { eager: true },
);
const COMMON = resolve('public/packs/common');
// ART-26: the shared pools are split between the starter (common) and the cast pack
const poolIds = (): string[] =>
  ['common', 'cast-m10', 'cast'].flatMap((pack) => {
    const root = resolve('public/packs', pack);
    const dir = existsSync(root) ? readdirSync(root)[0] : undefined;
    return dir ? readdirSync(resolve(root, dir, 'pools')) : [];
  });
/** Pools that are a player outfit (with its per-sex cut), not a character archetype. */
const OUTFIT_POOLS = new Set(['camp-water-carrier', 'camp-water-carrier-f']);
/** Characters no pool covers yet (no nation-specific kit, no child body). */
const NO_POOL = new Set(['native-man', 'native-woman', 'hero_m']);
/** Nation-named Native characters (`oneida-man`, `seneca-man`...): no pool until art has sourced kit (ADR 0011). */
const NATION_CHARACTER =
  /^(native|oneida|seneca|mohawk|cayuga|onondaga|tuscarora|cherokee|shawnee|mingo|delaware|lenape|catawba)-(man|woman)$/;

describe('character pools and registries', () => {
  it.skipIf(!existsSync(COMMON))('every shared pool is a registered character', () => {
    // every id a mission registry names (characters and outfits: a role outfit's pool is its cut)
    const reg = new Set<string>();
    for (const mod of Object.values(REGISTRY_MODULES))
      for (const v of Object.values(mod))
        if (Array.isArray(v)) for (const id of v) if (typeof id === 'string') reg.add(id);
    const missing = poolIds().filter((p) => !OUTFIT_POOLS.has(p) && !reg.has(p));
    expect(missing).toEqual([]);
  });

  it.skipIf(!existsSync(COMMON))('every character a mission uses has a pool or a stand-in', () => {
    const pools = new Set(poolIds());
    const bare: string[] = [];
    for (const m of [
      M1,
      M2,
      M3,
      M4,
      M5,
      M6,
      M7,
      M8,
      M9,
      M10,
      M11,
      M12,
      M13,
      M14,
      M15,
      M16,
      M17,
      M18,
      M19,
      M20,
      M21,
      M22,
      M23,
      M24,
    ]) {
      const used = new Set([
        ...m.actors.map((a) => a.character),
        ...m.groups.map((g) => g.character),
      ]);
      for (const c of used)
        if (!pools.has(c) && !STAND_IN_POOLS[c] && !NO_POOL.has(c) && !NATION_CHARACTER.test(c))
          bare.push(`${m.id}:${c}`);
    }
    expect(bare).toEqual([]);
  });

  it.skipIf(!existsSync(COMMON))(
    'M1 to M12 and the Act V to VI casts need no stand-in at all',
    () => {
      const pools = new Set(poolIds());
      const standing: string[] = [];
      for (const m of [
        M1,
        M2,
        M3,
        M4,
        M5,
        M6,
        M7,
        M8,
        M9,
        M10,
        M11,
        M12,
        M13,
        M14,
        M15,
        M16,
        M17,
        M18,
        M19,
        M20,
        M21,
        M22,
        M23,
        M24,
      ])
        for (const c of new Set([
          ...m.actors.map((a) => a.character),
          ...m.groups.map((g) => g.character),
        ]))
          if (!pools.has(c) && STAND_IN_POOLS[c]) standing.push(`${m.id}:${c}`);
      // Only the two Hessian ranks still wear another pool.
      expect(
        standing.every((x) => /hessian-(officer|gunner)$/.test(x)),
        standing.join(', '),
      ).toBe(true);
    },
  );

  it('stand-in targets are real pools', () => {
    if (!existsSync(COMMON)) return;
    const pools = new Set(poolIds());
    for (const t of Object.values(STAND_IN_POOLS)) expect(pools.has(t), t).toBe(true);
  });
});
