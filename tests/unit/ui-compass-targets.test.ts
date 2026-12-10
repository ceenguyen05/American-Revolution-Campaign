import { describe, expect, it } from 'vitest';
import { distanceText, targetBearing } from '../../src/ui/hud/compass-targets';

describe('compass targets', () => {
  it('a target due north of a north-facing player is dead ahead', () => {
    const b = targetBearing(0, 0, 0, 0, -100);
    expect(b.rel).toBeCloseTo(0);
    expect(b.dist).toBeCloseTo(100);
  });
  it('east is to the right of a north-facing player', () => {
    expect(targetBearing(0, 0, 0, 50, 0).rel).toBeCloseTo(90);
  });
  it('turning toward the target brings it to the middle', () => {
    expect(targetBearing(90, 0, 0, 50, 0).rel).toBeCloseTo(0);
  });
  it('west is to the left, wrapping through north', () => {
    expect(targetBearing(350, 0, 0, -10, -10).rel).toBeCloseTo(-35, 0);
  });
  it('formats the distance', () => {
    expect(distanceText(124.4)).toBe('124 m');
    expect(distanceText(1500)).toBe('1.5 km');
  });
});
