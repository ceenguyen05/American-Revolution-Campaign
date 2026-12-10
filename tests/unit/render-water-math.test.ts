import { describe, expect, it } from 'vitest';
import {
  WAVES,
  foamBand,
  fresnelSchlick,
  normalWeight,
  shoreAlpha,
  transmittance,
  waveHeight,
  waveSlope,
} from '../../src/render/water/water-math';

describe('water math (E-12c)', () => {
  it('the wave table is unit directions with small, ordered amplitudes', () => {
    for (const w of WAVES) {
      expect(Math.hypot(w.dx, w.dz)).toBeCloseTo(1, 9);
      expect(w.length).toBeGreaterThan(0.5);
    }
    const total = WAVES.reduce((s, w) => s + w.amp, 0);
    expect(total).toBeLessThan(0.12);
    for (let i = 1; i < WAVES.length; i++)
      expect(WAVES[i]!.length).toBeLessThan(WAVES[i - 1]!.length);
  });

  it('height is bounded by the amplitude sum, scales, and moves with time', () => {
    const total = WAVES.reduce((s, w) => s + w.amp, 0);
    let moved = false;
    for (let k = 0; k < 500; k++) {
      const x = (k * 13.7) % 200;
      const z = (k * 7.1) % 200;
      const h = waveHeight(x, z, 3.3);
      expect(Math.abs(h)).toBeLessThanOrEqual(total + 1e-12);
      expect(waveHeight(x, z, 3.3, 2)).toBeCloseTo(h * 2, 12);
      if (Math.abs(waveHeight(x, z, 4.3) - h) > 1e-4) moved = true;
    }
    expect(moved).toBe(true);
  });

  it('slope is the derivative of height (what the shader uses for its normals)', () => {
    const e = 1e-4;
    for (const [x, z, t] of [
      [0, 0, 0],
      [12.3, -4.5, 2.2],
      [-90.1, 33.3, 17],
    ] as const) {
      const s = waveSlope(x, z, t);
      const nx = (waveHeight(x + e, z, t) - waveHeight(x - e, z, t)) / (2 * e);
      const nz = (waveHeight(x, z + e, t) - waveHeight(x, z - e, t)) / (2 * e);
      expect(s.dhdx).toBeCloseTo(nx, 5);
      expect(s.dhdz).toBeCloseTo(nz, 5);
    }
  });

  it('Fresnel: 2 % head on, near 1 at grazing, monotonic', () => {
    expect(fresnelSchlick(1)).toBeCloseTo(0.02, 9);
    expect(fresnelSchlick(0)).toBeCloseTo(1, 9);
    let prev = 2;
    for (let c = 0; c <= 1.0001; c += 0.1) {
      const f = fresnelSchlick(c);
      expect(f).toBeLessThanOrEqual(prev);
      prev = f;
    }
  });

  it('depth: absorption, soft shore edge and foam band', () => {
    expect(transmittance(0, 0.5)).toBe(1);
    expect(transmittance(4, 0.5)).toBeCloseTo(Math.exp(-2), 12);
    expect(transmittance(-3, 0.5)).toBe(1);
    expect(shoreAlpha(0)).toBe(0);
    expect(shoreAlpha(-1)).toBe(0);
    expect(shoreAlpha(0.18)).toBe(1);
    expect(shoreAlpha(0.09)).toBeCloseTo(0.5, 9);
    expect(foamBand(0)).toBe(1);
    expect(foamBand(0.3)).toBe(0);
    expect(foamBand(2)).toBe(0);
  });

  it('wave normals fade out with distance', () => {
    expect(normalWeight(0)).toBe(1);
    expect(normalWeight(40)).toBe(1);
    expect(normalWeight(220)).toBe(0);
    expect(normalWeight(130)).toBeGreaterThan(0);
    expect(normalWeight(130)).toBeLessThan(1);
  });
});
