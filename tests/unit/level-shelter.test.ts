import { describe, expect, it, vi } from 'vitest';
import {
  createShelterReporter,
  insideShelter,
  isSheltered,
  type ShelterBox,
} from '../../src/level/shelter';

const house: ShelterBox = { x: 10, y: 3, z: 20, hx: 5, hy: 3, hz: 3, rotY: 0 };

describe('rain cover (L-10)', () => {
  it('is inside the footprint below the roof line and outside it elsewhere', () => {
    expect(insideShelter({ x: 12, y: 1.6, z: 21 }, house)).toBe(true);
    expect(insideShelter({ x: 16, y: 1.6, z: 20 }, house)).toBe(false);
    expect(insideShelter({ x: 10, y: 6.5, z: 20 }, house)).toBe(false);
  });

  it('follows the heading: a quarter turn swaps the long axis', () => {
    const turned = { ...house, rotY: Math.PI / 2 };
    expect(insideShelter({ x: 10, y: 3, z: 24 }, turned)).toBe(true);
    expect(insideShelter({ x: 14, y: 3, z: 20 }, turned)).toBe(false);
    expect(isSheltered({ x: 10, y: 3, z: 24 }, [house])).toBe(false);
  });

  it('calls the engine hook once per change, and quietly does nothing without one', () => {
    const setShelter = vi.fn();
    const r = createShelterReporter({ setShelter });
    r.update(false);
    r.update(true);
    r.update(true);
    r.update(false);
    expect(setShelter.mock.calls).toEqual([[true], [false]]);
    expect(r.hooked).toBe(true);
    const bare = createShelterReporter({});
    expect(() => bare.update(true)).not.toThrow();
    expect(bare.hooked).toBe(false);
  });
});
