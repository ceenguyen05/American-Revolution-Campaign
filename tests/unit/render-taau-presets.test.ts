/**
 * E-12 (2026-12-15): TAAU upscaling is High and Ultra only. Low (FXAA) and Medium (TRAA) keep their pipeline and
 * their render scale; High renders the scene below the output size and lets the resolve rebuild it.
 */
import { describe, expect, it } from 'vitest';
import { PRESETS } from '../../src/core/presets';

describe('render scale and upscaler by preset', () => {
  it('only High and Ultra ask for TAAU', () => {
    expect(Object.values(PRESETS).map((p) => [p.id, p.antiAliasing])).toEqual([
      ['low', 'fxaa'],
      ['medium', 'traa'],
      ['high', 'taau'],
      ['ultra', 'taau'],
    ]);
  });
  it('Low and Medium keep their scale and dynamic range (nothing slower on the baseline)', () => {
    expect(PRESETS.low.resolutionScale).toBe(0.75);
    expect(PRESETS.low.dynamicResolution).toEqual({ min: 0.55, max: 1, targetMs: 16.7 });
    expect(PRESETS.medium.resolutionScale).toBe(0.75);
    expect(PRESETS.medium.dynamicResolution).toEqual({ min: 0.55, max: 1, targetMs: 16.7 });
  });
  it('High starts below the output size and can climb to it; Ultra starts at full size', () => {
    expect(PRESETS.high.resolutionScale).toBeLessThan(1);
    expect(PRESETS.high.dynamicResolution.min).toBeLessThan(PRESETS.high.resolutionScale);
    expect(PRESETS.high.dynamicResolution.max).toBe(1);
    expect(PRESETS.ultra.resolutionScale).toBe(1);
  });
});
