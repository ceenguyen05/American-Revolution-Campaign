import { describe, expect, it } from 'vitest';
import { createRng, randomSeed } from '../../src/core/rng';

const draw = (n: number, next: () => number): number[] => Array.from({ length: n }, next);

describe('Rng', () => {
  it('is locked to a known sequence (changing the algorithm must be deliberate)', () => {
    const r = createRng(42);
    expect(draw(4, () => r.nextUint32())).toEqual([1638748083, 721226348, 1272765990, 2735475515]);
    const ai = createRng(42).fork('ai');
    expect(draw(2, () => ai.nextUint32())).toEqual([1646386563, 4009637189]);
  });

  it('same seed gives the same sequence; different seeds differ', () => {
    const a = createRng('mission-7');
    const b = createRng('mission-7');
    const c = createRng('mission-8');
    const sa = draw(50, () => a.next());
    expect(draw(50, () => b.next())).toEqual(sa);
    expect(draw(50, () => c.next())).not.toEqual(sa);
    // Numeric and string forms of the same seed are the same stream.
    expect(createRng(42).next()).toBe(createRng('42').next());
  });

  it('fork streams do not depend on how much the parent or siblings drew', () => {
    const clean = createRng(7).fork('ballistics');
    const expected = draw(20, () => clean.next());

    const busy = createRng(7);
    draw(1000, () => busy.next()); // parent consumes first
    const ai = busy.fork('ai'); // a sibling is created and used first
    draw(500, () => ai.next());
    const ballistics = busy.fork('ballistics');
    expect(draw(20, () => ballistics.next())).toEqual(expected);
  });

  it('different fork names differ; nested forks are deterministic', () => {
    const r = createRng(7);
    expect(draw(10, () => r.fork('ai').next())).not.toEqual(
      draw(10, () => createRng(7).fork('anim').next()),
    );
    const n1 = createRng(7).fork('ai').fork('squad-3');
    const n2 = createRng(7).fork('ai').fork('squad-3');
    expect(n1.key).toBe('7/ai/squad-3');
    expect(draw(10, () => n1.next())).toEqual(draw(10, () => n2.next()));
  });

  it('fork(name) returns the same live stream each time', () => {
    const r = createRng(1);
    expect(r.fork('ai')).toBe(r.fork('ai'));
  });

  it('snapshot and restore reproduce the sequence, forks included', () => {
    const r = createRng(99);
    draw(13, () => r.next());
    draw(5, () => r.fork('ai').next());
    const snap = JSON.parse(JSON.stringify(r.snapshot()));
    const expectedRoot = draw(10, () => r.next());
    const expectedAi = draw(10, () => r.fork('ai').next());

    const r2 = createRng(99);
    r2.restore(snap);
    expect(draw(10, () => r2.next())).toEqual(expectedRoot);
    expect(draw(10, () => r2.fork('ai').next())).toEqual(expectedAi);
    expect(() => createRng(1).restore(snap)).toThrow(/key mismatch/);
  });

  it('produces sane ranges', () => {
    const r = createRng('ranges');
    const n = 20000;
    let sum = 0;
    let outOfRange = 0;
    let badInts = 0;
    const ints = new Set<number>();
    // Plain counters in the loop: 40,000 `expect` calls took long enough to time out on a
    // loaded machine (E-12c).
    for (let i = 0; i < n; i++) {
      const v = r.next();
      if (!(v >= 0 && v < 1)) outOfRange++;
      sum += v;
      const k = r.int(1, 6);
      if (!(Number.isInteger(k) && k >= 1 && k <= 6)) badInts++;
      ints.add(k);
    }
    expect(outOfRange).toBe(0);
    expect(badInts).toBe(0);
    expect(sum / n).toBeGreaterThan(0.48);
    expect(sum / n).toBeLessThan(0.52);
    expect([...ints].sort()).toEqual([1, 2, 3, 4, 5, 6]);
    expect(r.pick(['x'])).toBe('x');
    expect(() => r.pick([])).toThrow(RangeError);
    expect(Number.isFinite(r.normal())).toBe(true);
  });

  it('randomSeed returns a decimal string', () => {
    expect(randomSeed()).toMatch(/^\d+$/);
  });
});
