import { describe, expect, it } from 'vitest';
import { Deferred, done } from '../../src/missions/deferred';
import { evaluateCondition, type ConditionFacts } from '../../src/missions/runtime-conditions';
import type { Condition, FlagValue } from '../../src/missions/schema';

function facts(over: Partial<ConditionFacts> = {}, flags: Record<string, FlagValue> = {}) {
  const base: ConditionFacts = {
    flag: (id) => flags[id],
    objective: () => 'hidden',
    choice: () => undefined,
    inZone: () => false,
    actorDead: () => false,
    groupStrength: () => undefined,
    timer: () => undefined,
    dialogueDone: () => false,
    interacted: () => false,
    playerDead: () => false,
    playerMounted: () => false,
    detections: () => 0,
    shotsFired: () => 0,
    rounds: () => 36,
    boatLow: () => false,
    stat: () => 0,
    spotted: () => false,
  };
  return { ...base, ...over };
}

const ev = (c: Condition, f: ConditionFacts) => evaluateCondition(c, f);

describe('mission conditions', () => {
  it('flag: truthy without equals, strict with equals, unset matches equals false', () => {
    const f = facts({}, { a: true, z: 0, e: '', n: 3, s: 'walk', no: false });
    expect(ev({ kind: 'flag', flag: 'a' }, f)).toBe(true);
    expect(ev({ kind: 'flag', flag: 'n' }, f)).toBe(true);
    expect(ev({ kind: 'flag', flag: 's' }, f)).toBe(true);
    expect(ev({ kind: 'flag', flag: 'z' }, f)).toBe(false);
    expect(ev({ kind: 'flag', flag: 'e' }, f)).toBe(false);
    expect(ev({ kind: 'flag', flag: 'no' }, f)).toBe(false);
    expect(ev({ kind: 'flag', flag: 'unset' }, f)).toBe(false);
    expect(ev({ kind: 'flag', flag: 's', equals: 'walk' }, f)).toBe(true);
    expect(ev({ kind: 'flag', flag: 'n', equals: '3' }, f)).toBe(false);
    expect(ev({ kind: 'flag', flag: 'unset', equals: false }, f)).toBe(true);
    expect(ev({ kind: 'flag', flag: 'unset', equals: 0 }, f)).toBe(false);
  });

  it('groupDefeated uses the fraction gone (default all)', () => {
    let left: number | undefined;
    const f = facts({ groupStrength: () => left });
    const all: Condition = { kind: 'groupDefeated', group: 'g' };
    const half: Condition = { kind: 'groupDefeated', group: 'g', fraction: 0.5 };
    expect(ev(all, f)).toBe(false);
    left = 0.6;
    expect([ev(all, f), ev(half, f)]).toEqual([false, false]);
    left = 0.5;
    expect([ev(all, f), ev(half, f)]).toEqual([false, true]);
    left = 0;
    expect([ev(all, f), ev(half, f)]).toEqual([true, true]);
  });

  it('timers, zones, sticky facts and player state', () => {
    const f = facts({
      timer: (id) => (id === 'done' ? 0 : id === 'run' ? 3 : undefined),
      inZone: (z, who) => z === 'z' && who === 'g-1',
      interacted: (t) => t === 'door',
      dialogueDone: (d) => d === 'd-1',
      playerMounted: () => true,
      detections: () => 2,
      shotsFired: () => 1,
      choice: (n) => (n === 'n1' ? null : n === 'n2' ? 'x' : undefined),
      objective: (o) => (o === 'o' ? 'active' : 'hidden'),
    });
    expect(ev({ kind: 'timerElapsed', timer: 'done' }, f)).toBe(true);
    expect(ev({ kind: 'timerElapsed', timer: 'run' }, f)).toBe(false);
    expect(ev({ kind: 'timerElapsed', timer: 'never' }, f)).toBe(false);
    expect(ev({ kind: 'inZone', zone: 'z', who: 'g-1' }, f)).toBe(true);
    expect(ev({ kind: 'inZone', zone: 'z' }, f)).toBe(false);
    expect(ev({ kind: 'interact', target: 'door' }, f)).toBe(true);
    expect(ev({ kind: 'dialogueDone', dialogue: 'd-1' }, f)).toBe(true);
    expect(ev({ kind: 'playerMounted', mounted: true }, f)).toBe(true);
    expect(ev({ kind: 'playerMounted', mounted: false }, f)).toBe(false);
    expect(ev({ kind: 'detected' }, f)).toBe(true);
    expect(ev({ kind: 'playerFired' }, f)).toBe(true);
    expect(ev({ kind: 'playerFired' }, facts())).toBe(false);
    expect(ev({ kind: 'choice', node: 'n2', option: 'x' }, f)).toBe(true);
    expect(ev({ kind: 'choice', node: 'n1', option: 'x' }, f)).toBe(false);
    expect(ev({ kind: 'objective', objective: 'o', state: 'active' }, f)).toBe(true);
    expect(ev({ kind: 'playerDead' }, f)).toBe(false);
    expect(ev({ kind: 'actorDead', actor: 'a' }, f)).toBe(false);
  });

  it('ammoAtMost compares the current cartridge count, inclusive', () => {
    let n = 3;
    const f = facts({ rounds: () => n });
    const c: Condition = { kind: 'ammoAtMost', rounds: 2 };
    expect(ev(c, f)).toBe(false);
    n = 2;
    expect(ev(c, f)).toBe(true);
    n = 0;
    expect(ev(c, f)).toBe(true);
    expect(ev({ kind: 'ammoAtMost', rounds: 0 }, facts())).toBe(false);
  });

  it('all / any / not, including empty lists', () => {
    const f = facts({}, { t: true });
    const T: Condition = { kind: 'flag', flag: 't' };
    const F: Condition = { kind: 'flag', flag: 'f' };
    expect(ev({ kind: 'all', of: [T, T] }, f)).toBe(true);
    expect(ev({ kind: 'all', of: [T, F] }, f)).toBe(false);
    expect(ev({ kind: 'any', of: [F, T] }, f)).toBe(true);
    expect(ev({ kind: 'any', of: [F] }, f)).toBe(false);
    expect(ev({ kind: 'not', of: F }, f)).toBe(true);
    expect(ev({ kind: 'all', of: [] }, f)).toBe(true);
    expect(ev({ kind: 'any', of: [] }, f)).toBe(false);
  });
});

describe('Deferred (synchronous thenable)', () => {
  it('runs callbacks inside resolve, or at once when already settled', () => {
    const seen: string[] = [];
    const d = new Deferred<number>();
    d.then((v) => seen.push(`a${v}`));
    seen.push('before');
    d.resolve(1);
    seen.push('after');
    d.then((v) => seen.push(`b${v}`));
    d.resolve(2);
    expect(seen).toEqual(['before', 'a1', 'after', 'b1']);
    expect(d.settled).toBe(true);
  });

  it('chains, adopts thenables, passes rejections and works with await', async () => {
    const seen: unknown[] = [];
    const d = new Deferred<number>();
    d.then((v) => {
      const inner = new Deferred<string>();
      inner.resolve(`x${v}`);
      return inner;
    }).then((s) => seen.push(s));
    d.resolve(4);
    expect(seen).toEqual(['x4']);

    const r = new Deferred<void>();
    r.then(() => seen.push('no')).then(undefined, (e: unknown) => seen.push(`caught ${String(e)}`));
    r.reject('boom');
    expect(seen).toEqual(['x4', 'caught boom']);

    const t = new Deferred<void>();
    t.then(() => {
      throw new Error('in callback');
    }).then(undefined, (e: unknown) => seen.push((e as Error).message));
    t.resolve();
    expect(seen.at(-1)).toBe('in callback');

    await expect(done()).resolves.toBeUndefined();
    const later = new Deferred<number>();
    setTimeout(() => later.resolve(9), 0);
    expect(await later).toBe(9);
  });
});

describe('mission conditions: flagAtLeast (ADR 0012 S-37)', () => {
  it('compares numeric flags and treats unset or non-numeric flags as 0', () => {
    const f = facts({}, { n: 3, s: 'walk' });
    expect(ev({ kind: 'flagAtLeast', flag: 'n', value: 3 }, f)).toBe(true);
    expect(ev({ kind: 'flagAtLeast', flag: 'n', value: 4 }, f)).toBe(false);
    expect(ev({ kind: 'flagAtLeast', flag: 's', value: 1 }, f)).toBe(false);
    expect(ev({ kind: 'flagAtLeast', flag: 'unset', value: 0 }, f)).toBe(true);
  });
});

describe('mission conditions: boatLow (ADR 0015)', () => {
  it('reads the boat fact, and composes with not', () => {
    expect(ev({ kind: 'boatLow' }, facts())).toBe(false);
    expect(ev({ kind: 'boatLow' }, facts({ boatLow: () => true }))).toBe(true);
    expect(ev({ kind: 'not', of: { kind: 'boatLow' } }, facts({ boatLow: () => true }))).toBe(
      false,
    );
  });
});

describe('mission conditions: stat (ADR 0018)', () => {
  it('is true once the named stat reaches atLeast', () => {
    const counts = { losses: 1, detections: 3, shotsFired: 0, shotsHit: 0 };
    const f = facts({ stat: (name) => counts[name] });
    expect(ev({ kind: 'stat', stat: 'losses', atLeast: 2 }, f)).toBe(false);
    counts.losses = 2;
    expect(ev({ kind: 'stat', stat: 'losses', atLeast: 2 }, f)).toBe(true);
    expect(ev({ kind: 'stat', stat: 'detections', atLeast: 3 }, f)).toBe(true);
    expect(ev({ kind: 'stat', stat: 'shotsFired', atLeast: 1 }, f)).toBe(false);
    expect(ev({ kind: 'not', of: { kind: 'stat', stat: 'shotsHit', atLeast: 1 } }, f)).toBe(true);
  });
});
