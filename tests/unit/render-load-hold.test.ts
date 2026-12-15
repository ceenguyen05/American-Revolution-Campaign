import { describe, expect, it } from 'vitest';
import { LoadHold } from '../../src/render/load-hold';

describe('LoadHold', () => {
  it('draws everything when off', () => {
    const h = new LoadHold(1000);
    expect([0, 1, 2].map((t) => h.skip(t))).toEqual([false, false, false]);
  });
  it('draws one frame per interval', () => {
    const h = new LoadHold(10_000);
    h.set(250, 0);
    expect([0, 100, 249, 250, 400, 500].map((t) => h.skip(t))).toEqual([
      false,
      true,
      true,
      false,
      true,
      false,
    ]);
  });
  it('lifts itself after the maximum and when set to 0', () => {
    const h = new LoadHold(1000);
    h.set(250, 0);
    expect(h.skip(1500)).toBe(false);
    expect(h.active).toBe(false);
    h.set(250, 2000);
    h.set(0, 2001);
    expect(h.skip(2002)).toBe(false);
  });
});
