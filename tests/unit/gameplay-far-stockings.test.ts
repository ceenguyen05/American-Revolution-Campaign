import { describe, expect, it } from 'vitest';
import { addFarStockings } from '../../src/gameplay/npc/pool-dress';

const piece = (name: string) => ({ source: { name } });

describe('far stockings in the joined cloth', () => {
  it('lends LOD1 stockings (both material pieces) to the far LODs that have none', () => {
    const cloth = new Map([
      [2, [piece('o_LOD2_coat')]],
      [1, [piece('o_LOD1_coat'), piece('o_LOD1_stockings_1'), piece('o_LOD1_stockings_2')]],
      [3, [piece('o_LOD3_coat')]],
    ]);
    addFarStockings(cloth);
    const names = (lod: number) => cloth.get(lod)!.map((p) => p.source.name);
    expect(names(1)).toHaveLength(3);
    expect(names(2)).toEqual(['o_LOD2_coat', 'o_LOD1_stockings_1', 'o_LOD1_stockings_2']);
    expect(names(3)).toEqual(['o_LOD3_coat', 'o_LOD1_stockings_1', 'o_LOD1_stockings_2']);
    expect((cloth.get(3)![1] as { borrowed?: boolean }).borrowed).toBe(true);
  });

  it('adds nothing to an outfit that has its own', () => {
    const cloth = new Map([
      [1, [piece('o_LOD1_stockings')]],
      [2, [piece('o_LOD2_stockings')]],
    ]);
    addFarStockings(cloth);
    expect(cloth.get(2)).toHaveLength(1);
  });
});
