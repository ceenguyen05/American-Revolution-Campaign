import { describe, expect, it } from 'vitest';
import {
  compassMarks,
  HALF_WINDOW_DEG,
  headingDegrees,
  quantizeHeading,
  STRIP_MARGIN_DEG,
  stripShiftDeg,
  windName,
} from '../../src/ui/hud/compass-model';

describe('compass heading', () => {
  it('reads 0 as north and grows clockwise (ADR 0003 section 7)', () => {
    expect(headingDegrees(0)).toBe(0);
    expect(headingDegrees(Math.PI / 2)).toBeCloseTo(90, 9);
    expect(headingDegrees(Math.PI)).toBeCloseTo(180, 9);
    expect(headingDegrees(-Math.PI / 2)).toBeCloseTo(270, 9);
  });

  it('wraps and survives bad input', () => {
    expect(headingDegrees(Math.PI * 2)).toBe(0);
    expect(headingDegrees(Math.PI * 2 * 5 + Math.PI / 2)).toBeCloseTo(90, 6);
    expect(headingDegrees(NaN)).toBe(0);
    expect(headingDegrees(Infinity)).toBe(0);
    for (let h = -20; h < 20; h += 0.37) {
      const d = headingDegrees(h);
      expect(d).toBeGreaterThanOrEqual(0);
      expect(d).toBeLessThan(360);
    }
  });

  it('quantizes so tiny turns write nothing and 360 folds to 0', () => {
    expect(quantizeHeading(10.1)).toBe(quantizeHeading(10.05));
    expect(quantizeHeading(359.99)).toBe(0);
    expect(quantizeHeading(10.13)).toBeCloseTo(10.25, 9);
  });

  it('names the sixteen winds', () => {
    expect(windName(0)).toBe('N');
    expect(windName(22.5)).toBe('NNE');
    expect(windName(90)).toBe('E');
    expect(windName(200)).toBe('SSW');
    expect(windName(359)).toBe('N');
    expect(windName(-90)).toBe('W');
  });
});

describe('compass strip', () => {
  const marks = compassMarks();

  it('covers the margin on both sides and is ordered', () => {
    expect(marks[0]?.deg).toBe(-STRIP_MARGIN_DEG);
    expect(marks[marks.length - 1]?.deg).toBe(360 + STRIP_MARGIN_DEG);
    for (let i = 1; i < marks.length; i++) {
      expect((marks[i]?.deg ?? 0) - (marks[i - 1]?.deg ?? 0)).toBe(5);
    }
  });

  it('puts the letters where they belong, on every copy of the circle', () => {
    const letters = (deg: number): string | undefined =>
      marks.find((m) => m.deg === deg && m.kind === 'cardinal')?.label;
    expect(letters(0)).toBe('N');
    expect(letters(360)).toBe('N');
    expect(letters(90)).toBe('E');
    expect(letters(180)).toBe('S');
    expect(letters(270)).toBe('W');
    expect(letters(-90)).toBe('W');
    expect(marks.find((m) => m.deg === 45)?.label).toBe('NE');
    expect(marks.filter((m) => m.kind === 'cardinal').length).toBe(7);
  });

  it('grades the ticks: major every 15 degrees, minor between', () => {
    expect(marks.find((m) => m.deg === 15)?.kind).toBe('major');
    expect(marks.find((m) => m.deg === 20)?.kind).toBe('minor');
    expect(marks.find((m) => m.deg === 30)?.kind).toBe('major');
  });

  it('keeps the heading under the pointer for every heading', () => {
    // Mark at degree h sits (h + margin) from the strip start; the strip slides left by shift.
    for (const h of [0, 33.5, 90, 180, 271.25, 359.75]) {
      const underPointer = h + STRIP_MARGIN_DEG - stripShiftDeg(h);
      expect(underPointer).toBe(HALF_WINDOW_DEG);
    }
  });

  it('always has marks across the whole window, including at the wrap', () => {
    for (const h of [0, 1, 359, 359.75]) {
      const lo = h - HALF_WINDOW_DEG;
      const hi = h + HALF_WINDOW_DEG;
      expect(marks[0]!.deg).toBeLessThanOrEqual(lo);
      expect(marks[marks.length - 1]!.deg).toBeGreaterThanOrEqual(hi);
    }
  });
});
