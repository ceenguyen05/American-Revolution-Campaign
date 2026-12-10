import { describe, expect, it } from 'vitest';
import { DynamicResolution } from '../../src/render/dynamic-res';

const LOW = { targetMs: 22, min: 0.6, max: 1, initial: 0.75 };

/** Feeds `seconds` of frames at a fixed frame time; returns the scales after each change. */
function feed(dr: DynamicResolution, frameMs: number, seconds: number): number[] {
  const changes: number[] = [];
  const dt = frameMs / 1000;
  for (let t = 0; t < seconds; t += dt) if (dr.update(frameMs, dt)) changes.push(dr.scale);
  return changes;
}

describe('DynamicResolution', () => {
  it('starts at the initial scale, clamped to the range', () => {
    expect(new DynamicResolution(LOW).scale).toBe(0.75);
    expect(new DynamicResolution({ ...LOW, initial: 2 }).scale).toBe(1);
    expect(new DynamicResolution({ targetMs: 22, min: 0.6, max: 1 }).scale).toBe(1);
  });

  it('steps down by 0.05 at most every 0.5 s while frames are slow, stopping at the floor', () => {
    const dr = new DynamicResolution(LOW);
    const changes = feed(dr, 40, 1.2);
    expect(changes).toEqual([0.7, 0.65]);
    feed(dr, 40, 10);
    expect(dr.scale).toBe(0.6);
  });

  it('steps up while frames are fast, stopping at the ceiling', () => {
    const dr = new DynamicResolution(LOW);
    expect(feed(dr, 10, 1.2)).toEqual([0.8, 0.85]);
    feed(dr, 10, 10);
    expect(dr.scale).toBe(1);
  });

  it('holds inside the band between 85% and 105% of the target', () => {
    const dr = new DynamicResolution(LOW);
    expect(feed(dr, 22 * 0.9, 5)).toEqual([]);
    expect(feed(dr, 22 * 1.04, 5)).toEqual([]);
    expect(dr.scale).toBe(0.75);
  });

  it('never drifts off the 0.05 grid', () => {
    const dr = new DynamicResolution(LOW);
    feed(dr, 40, 1.6);
    feed(dr, 10, 1.6);
    for (const s of [dr.scale]) expect(Math.round(s * 100) / 100).toBe(s);
  });

  it('does not let one long hitch drag the scale down', () => {
    const dr = new DynamicResolution(LOW);
    feed(dr, 20, 1); // settled inside the band
    dr.update(2000, 2); // a two-second shader-compile stall
    expect(feed(dr, 20, 0.6)).toEqual([]);
    expect(dr.scale).toBe(0.75);
  });

  it('ignores bad input and does nothing when disabled', () => {
    const dr = new DynamicResolution(LOW);
    expect(dr.update(Number.NaN, 0.016)).toBe(false);
    expect(dr.update(16, 0)).toBe(false);
    expect(dr.update(-5, 0.016)).toBe(false);
    dr.enabled = false;
    expect(feed(dr, 60, 5)).toEqual([]);
    expect(dr.scale).toBe(0.75);
  });

  it('reset and configure keep the scale in range', () => {
    const dr = new DynamicResolution(LOW);
    dr.reset(0.333);
    expect(dr.scale).toBe(0.6);
    dr.configure({ min: 0.8 });
    expect(dr.scale).toBe(0.8);
    expect(dr.averageMs).toBeNull();
  });
});
