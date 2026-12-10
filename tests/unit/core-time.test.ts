import { describe, expect, it } from 'vitest';
import {
  CHOICE_FREEZE_IN_SECONDS,
  CHOICE_FREEZE_OUT_SECONDS,
  CHOICE_FREEZE_SCALE,
  MAX_FRAME_SECONDS,
  Ramp,
  TimeChannels,
  easeInOutCubic,
  easeOutCubic,
  linear,
} from '../../src/core/time';

/** Samples a ramp in equal real-time slices. */
function sample(ramp: Ramp, seconds: number, slices: number): number[] {
  const out = [ramp.value];
  for (let i = 0; i < slices; i++) out.push(ramp.advance(seconds / slices));
  return out;
}

describe('easing curves', () => {
  it('start at 0, end at 1', () => {
    for (const e of [linear, easeOutCubic, easeInOutCubic]) {
      expect(e(0)).toBe(0);
      expect(e(1)).toBe(1);
    }
  });
});

describe('Ramp', () => {
  it('eases from the current value to the target and lands exactly on it', () => {
    const r = new Ramp(1);
    r.start(CHOICE_FREEZE_SCALE, CHOICE_FREEZE_IN_SECONDS, easeOutCubic);
    const values = sample(r, CHOICE_FREEZE_IN_SECONDS, 35);
    expect(values[0]).toBe(1);
    expect(values.at(-1)).toBe(CHOICE_FREEZE_SCALE);
    expect(r.done).toBe(true);
    for (let i = 1; i < values.length; i++) expect(values[i]!).toBeLessThanOrEqual(values[i - 1]!);
  });

  it('has an ease-out shape: past the linear midpoint at half time', () => {
    const r = new Ramp(1);
    r.start(0, 1, easeOutCubic);
    r.advance(0.5);
    // easeOutCubic(0.5) = 0.875, so the value is 1 - 0.875 = 0.125 (linear would be 0.5).
    expect(r.value).toBeCloseTo(0.125, 12);
  });

  it('retargets mid-ramp from the current value without a jump', () => {
    const r = new Ramp(1);
    r.start(0, 1, linear);
    r.advance(0.3);
    const before = r.value;
    r.start(1, 1, linear);
    expect(r.value).toBeCloseTo(before, 12);
    r.advance(1);
    expect(r.value).toBe(1);
  });

  it('zero duration jumps straight to the target', () => {
    const r = new Ramp(1);
    r.start(0.5, 0);
    expect(r.value).toBe(0.5);
    expect(r.done).toBe(true);
  });
});

describe('TimeChannels', () => {
  it('runs sim at real speed by default', () => {
    const t = new TimeChannels();
    const f = t.advance(1 / 60);
    expect(f.realDt).toBeCloseTo(1 / 60, 12);
    expect(f.simDt).toBeCloseTo(1 / 60, 12);
    expect(f.simScale).toBe(1);
  });

  it('choice freeze ramps sim to 0.05x in 0.35 s while real time is untouched', () => {
    const t = new TimeChannels();
    t.setChoiceFreeze(true);
    let real = 0;
    let sim = 0;
    for (let i = 0; i < 21; i++) {
      const f = t.advance(1 / 60);
      real += f.realDt;
      sim += f.simDt;
    }
    expect(real).toBeCloseTo(21 / 60, 12);
    expect(t.simScale).toBe(CHOICE_FREEZE_SCALE);
    // Less sim time passed than real time, but more than 0.05x the whole time (it eased in).
    expect(sim).toBeLessThan(real);
    expect(sim).toBeGreaterThan(real * CHOICE_FREEZE_SCALE);
    // Holding: sim advances at exactly 0.05x real.
    const hold = t.advance(1 / 60);
    expect(hold.simDt).toBeCloseTo((1 / 60) * CHOICE_FREEZE_SCALE, 12);
    expect(hold.realDt).toBeCloseTo(1 / 60, 12);
  });

  it('releasing the freeze ramps back to 1x in 0.25 s', () => {
    const t = new TimeChannels();
    const advanceFor = (seconds: number): void => {
      for (let i = 0; i < Math.round(seconds * 60); i++) t.advance(1 / 60);
    };
    t.setChoiceFreeze(true);
    advanceFor(1);
    expect(t.simScale).toBe(CHOICE_FREEZE_SCALE);
    t.setChoiceFreeze(false);
    advanceFor(0.125);
    expect(t.simScale).toBeGreaterThan(CHOICE_FREEZE_SCALE);
    expect(t.simScale).toBeLessThan(1);
    advanceFor(CHOICE_FREEZE_OUT_SECONDS);
    expect(t.simScale).toBe(1);
  });

  it('integrates sim time with the trapezoid rule across a ramp', () => {
    const t = new TimeChannels();
    t.setChoiceFreeze(true);
    const s0 = t.simScale;
    const f = t.advance(0.05);
    expect(f.simDt).toBeCloseTo((0.05 * (s0 + f.simScale)) / 2, 12);
  });

  it('clamps long real frames and ignores bad input', () => {
    const t = new TimeChannels();
    expect(t.advance(5).realDt).toBe(MAX_FRAME_SECONDS);
    expect(t.advance(-1).realDt).toBe(0);
    expect(t.advance(Number.NaN).realDt).toBe(0);
  });

  it('pause stops sim time at once and composes with the freeze', () => {
    const t = new TimeChannels();
    t.setChoiceFreeze(true);
    t.setPaused(true);
    const f = t.advance(0.1);
    expect(f.simDt).toBe(0);
    expect(f.realDt).toBeCloseTo(0.1, 12);
    t.setPaused(false);
    // The freeze ramp kept running in real time during the pause (0.1 s of 0.35 s).
    expect(t.simScale).toBeGreaterThan(CHOICE_FREEZE_SCALE);
    expect(t.simScale).toBeLessThan(1);
  });

  it('setChoiceFreeze is idempotent', () => {
    const t = new TimeChannels();
    t.setChoiceFreeze(true);
    t.advance(0.2);
    const mid = t.simScale;
    t.setChoiceFreeze(true); // must not restart the ramp
    expect(t.simScale).toBe(mid);
  });

  it('debug override scales sim speed', () => {
    const t = new TimeChannels();
    t.setScaleOverride(0.5);
    expect(t.advance(0.1).simDt).toBeCloseTo(0.05, 12);
    t.setScaleOverride(null);
    expect(t.simScale).toBe(1);
  });
});
