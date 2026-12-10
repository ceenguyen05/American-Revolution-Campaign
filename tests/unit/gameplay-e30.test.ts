import { describe, expect, it } from 'vitest';
import { variantForItem } from '../../src/gameplay/weapons/fp/fp-contract';
import { SEX_OUTFIT_VARIANTS } from '../../src/gameplay/mission/player-look';
import { poolsUsed } from '../../src/gameplay/npc/looks';
import { rigForCharacter, rigForSex } from '../../src/gameplay/player/rigs';
import { stagePlans } from '../../src/level/staged';
import { waterBodyBounds } from '../../src/level/layout';
import { levelHeightmap } from '../../src/level/terrain';
import { FRONTIER_M1 } from '../../src/level/layouts/frontier-m1';
import { M15 } from '../../src/missions/data/m15-crossing-the-ice';
import { M19 } from '../../src/missions/data/m19-the-hottest-day';
import { M23 } from '../../src/missions/data/m23-redoubt-10';

describe('E-30 engine asks', () => {
  it('the French-pattern item id wears the charleville gun', () => {
    expect(variantForItem('charleville-musket')).toBe('charleville');
    expect(variantForItem('continental-musket')).toBe('charleville');
  });

  it('the woman rig takes its own clip set; the water-carrier cut is a pool id', () => {
    expect(rigForSex('female')).toEqual({ id: 'hero_f', set: 'loco_base_f' });
    expect(rigForCharacter('hero_m')?.set).toBe('loco_base');
    expect(rigForCharacter('nobody')).toBeNull();
    expect(SEX_OUTFIT_VARIANTS['camp-water-carrier']).toEqual({ female: 'camp-water-carrier-f' });
    const used = poolsUsed(M19, (id) => id.startsWith('camp-water-carrier'));
    expect(used).toContain('camp-water-carrier-f');
  });

  it('M15 and M23 have a layout for stage 2 (the ground swap re-dresses them)', () => {
    expect(stagePlans(M15).map((p) => p.stage)).toEqual(['start', 'trenton']);
    expect(stagePlans(M23).map((p) => p.stage)).toEqual(['start', 'st-field']);
  });

  it('M16 creek: a second water level carved below the ravine floor, plane limited to the creek', () => {
    const body = FRONTIER_M1.waterBodies![0]!;
    const m = levelHeightmap(FRONTIER_M1, [1000, 800]);
    expect(m.sample(-40, -57)).toBeLessThan(body.level);
    // The crossing gap stays dry ground above the surface.
    expect(m.sample(-40, 0)).toBeGreaterThan(body.level);
    const b = waterBodyBounds(body, m)!;
    expect(b.minX).toBeLessThan(-40);
    expect(b.maxX).toBeGreaterThan(-40);
    expect(b.maxX - b.minX).toBeLessThan(30);
    expect(FRONTIER_M1.water).toBeUndefined();
  });
});

import { firearmInLoadout } from '../../src/gameplay/weapons/musket-tuning';

describe('E-30 loadout alias', () => {
  it('charleville-musket in a loadout is the Continental musket', () => {
    expect(firearmInLoadout(['charleville-musket', 'bayonet'])?.id).toBe('continental-musket');
  });
});
