import { describe, expect, it } from 'vitest';
import { DynamicResolution } from '../../src/render/dynamic-res';

const LOW = { targetMs: 16.7, min: 0.6, max: 1, initial: 0.75 };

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
    expect(new DynamicResolution({ targetMs: 16.7, min: 0.6, max: 1 }).scale).toBe(1);
  });

  it('steps down while frames are slow, stopping at the floor', () => {
    const dr = new DynamicResolution(LOW);
    const changes = feed(dr, 20, 1.5);
    expect(changes.length).toBeGreaterThanOrEqual(1);
    expect(changes[0]).toBeLessThan(0.75);
    feed(dr, 40, 10);
    expect(dr.scale).toBe(0.6);
  });

  it('cuts harder for a bigger miss and reaches the right scale in about a second', () => {
    const slow = new DynamicResolution({ ...LOW, initial: 1 });
    feed(slow, 50, 1.2); // 3x over the target
    const mild = new DynamicResolution({ ...LOW, initial: 1 });
    feed(mild, 19, 1.2); // a little over
    expect(slow.scale).toBeLessThan(mild.scale);
    expect(slow.scale).toBeLessThanOrEqual(0.7);
  });

  it('holds on target: a 60 Hz lock (16.7 ms frames) neither falls nor rises before the hold', () => {
    const dr = new DynamicResolution(LOW);
    expect(feed(dr, 16.7, 1.5)).toEqual([]);
    expect(dr.scale).toBe(0.75);
  });

  it('probes up after a clean hold, one step at a time, to the ceiling', () => {
    const dr = new DynamicResolution(LOW);
    const changes = feed(dr, 16.7, 6);
    expect(changes[0]).toBe(0.8);
    expect(changes.every((s, i) => i === 0 || s > changes[i - 1]!)).toBe(true);
    feed(dr, 16.7, 40);
    expect(dr.scale).toBe(1);
  });

  it('waits longer after a probe that failed, so an edge scene settles instead of flipping', () => {
    const dr = new DynamicResolution(LOW);
    const before = dr.probeWaitSeconds;
    feed(dr, 16.7, 3); // probe up to 0.8
    expect(dr.scale).toBe(0.8);
    feed(dr, 22, 1); // that scale cannot hold 60: back down
    expect(dr.scale).toBeLessThan(0.8);
    expect(dr.probeWaitSeconds).toBeGreaterThan(before);
    const flips = feed(dr, 16.7, 6);
    expect(flips.length).toBeLessThanOrEqual(1);
  });

  it('forgives a failed probe after a long stable stretch', () => {
    const dr = new DynamicResolution(LOW);
    feed(dr, 16.7, 3);
    feed(dr, 22, 1);
    expect(dr.probeWaitSeconds).toBeGreaterThan(2);
    feed(dr, 16.7, 40);
    expect(dr.probeWaitSeconds).toBe(2);
  });

  it('never drifts off the 0.05 grid', () => {
    const dr = new DynamicResolution(LOW);
    feed(dr, 40, 1.6);
    feed(dr, 10, 4);
    for (const s of [dr.scale]) expect(Math.round(s * 100) / 100).toBe(s);
  });

  it('does not let one long hitch drag the scale down', () => {
    const dr = new DynamicResolution(LOW);
    feed(dr, 16.7, 1); // on target
    dr.update(2000, 2); // a two-second shader-compile stall
    expect(feed(dr, 16.7, 0.6)).toEqual([]);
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

describe('DynamicResolution on a CPU-bound frame', () => {
  it('does not cut the scale when the main thread alone needs more than the target', () => {
    const dr = new DynamicResolution(LOW);
    const dt = 0.025;
    for (let t = 0; t < 5; t += dt) dr.update(25, dt, 22);
    expect(dr.scale).toBe(0.75);
  });

  it('still cuts when the CPU is fast and the frame is slow (the GPU is the limit)', () => {
    const dr = new DynamicResolution(LOW);
    const dt = 0.025;
    for (let t = 0; t < 5; t += dt) dr.update(25, dt, 6);
    expect(dr.scale).toBeLessThan(0.75);
  });
});
