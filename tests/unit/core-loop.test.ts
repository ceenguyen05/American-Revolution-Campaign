import { describe, expect, it } from 'vitest';
import { FIXED_DT, FixedStepAccumulator, MAX_STEPS_PER_FRAME } from '../../src/core/loop';

describe('FixedStepAccumulator', () => {
  it('runs exactly one step per 1/60 s frame despite float rounding', () => {
    const acc = new FixedStepAccumulator();
    let steps = 0;
    for (let i = 0; i < 600; i++) steps += acc.advance(1 / 60, () => {}).steps;
    expect(steps).toBe(600);
    expect(acc.totalSteps).toBe(600);
    expect(acc.alpha).toBeLessThan(1e-6);
  });

  it('accumulates partial frames and reports alpha', () => {
    const acc = new FixedStepAccumulator();
    const r1 = acc.advance(FIXED_DT / 2, () => {});
    expect(r1.steps).toBe(0);
    expect(r1.alpha).toBeCloseTo(0.5, 9);
    const r2 = acc.advance(FIXED_DT * 0.75, () => {});
    expect(r2.steps).toBe(1);
    expect(r2.alpha).toBeCloseTo(0.25, 9);
  });

  it('runs two steps per frame at 30 fps', () => {
    const acc = new FixedStepAccumulator();
    for (let i = 0; i < 30; i++) expect(acc.advance(1 / 30, () => {}).steps).toBe(2);
  });

  it('clamps a long hitch to MAX_STEPS_PER_FRAME and drops whole steps, keeping the fraction', () => {
    const acc = new FixedStepAccumulator();
    const r = acc.advance(1.0 + FIXED_DT * 0.4, () => {});
    expect(r.steps).toBe(MAX_STEPS_PER_FRAME);
    // 1.0 s + 0.4 step = 60.4 steps of time; 5 run, 55 dropped, 0.4 kept.
    expect(r.droppedSeconds).toBeCloseTo(55 * FIXED_DT, 9);
    expect(acc.droppedSeconds).toBeCloseTo(55 * FIXED_DT, 9);
    expect(r.alpha).toBeCloseTo(0.4, 6);
    expect(acc.accumulator).toBeLessThan(FIXED_DT);
    // The next normal frame is back to one step: no spiral.
    expect(acc.advance(FIXED_DT, () => {}).steps).toBe(1);
  });

  it('ignores zero, negative and non-finite time', () => {
    const acc = new FixedStepAccumulator();
    for (const dt of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(acc.advance(dt, () => {}).steps).toBe(0);
    }
    expect(acc.accumulator).toBe(0);
  });

  it('passes FIXED_DT and consecutive step indices to the callback', () => {
    const acc = new FixedStepAccumulator();
    const seen: Array<[number, number]> = [];
    acc.advance(FIXED_DT * 3, (dt, i) => seen.push([dt, i]));
    acc.stepManual(2, (dt, i) => seen.push([dt, i]));
    expect(seen).toEqual([
      [FIXED_DT, 0],
      [FIXED_DT, 1],
      [FIXED_DT, 2],
      [FIXED_DT, 3],
      [FIXED_DT, 4],
    ]);
  });

  it('stepManual runs exactly n steps and leaves the accumulator alone', () => {
    const acc = new FixedStepAccumulator();
    acc.advance(FIXED_DT / 2, () => {});
    expect(acc.stepManual(120, () => {})).toBe(120);
    expect(acc.totalSteps).toBe(120);
    expect(acc.alpha).toBeCloseTo(0.5, 9);
    expect(acc.stepManual(-3, () => {})).toBe(0);
    expect(acc.stepManual(2.9, () => {})).toBe(2);
  });
});
