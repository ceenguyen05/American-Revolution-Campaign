import { describe, expect, it } from 'vitest';
import { PRESET_IDS } from '../../src/core/presets';
import { GPU_BUDGET_MB } from '../../src/render/render-system';

describe('renderer memory budget', () => {
  it('has a budget for every preset and it grows with the preset', () => {
    let last = 0;
    for (const id of PRESET_IDS) {
      const b = GPU_BUDGET_MB[id];
      expect(b, id).toBeGreaterThan(last);
      last = b!;
    }
  });
});
