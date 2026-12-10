import { describe, expect, it } from 'vitest';
import { createMemoryProgress, createSessionProgress } from '../../src/ui/menu/progress';
import { BOSTON_HARBOUR, driftAt, flickerAt } from '../../src/ui/title/harbour';
import {
  INFO_PANELS,
  isFrontEntry,
  isInfoPanel,
  titleEntries,
} from '../../src/ui/title/title-model';

describe('titleEntries', () => {
  it('leaves Continue out without progress', () => {
    expect(titleEntries({ hasProgress: false }).map((e) => e.label)).toEqual([
      'Campaign',
      'Settings',
      'How to Play',
      'About',
      'Credits',
    ]);
  });

  it('puts Continue first when there is progress', () => {
    const labels = titleEntries({ hasProgress: true }).map((e) => e.label);
    expect(labels[0]).toBe('Continue');
    expect(labels).toHaveLength(6);
  });

  it('sends How to Play, About and Credits to the front-matter screens, Settings to its panel', () => {
    for (const e of titleEntries({ hasProgress: true })) {
      expect(isFrontEntry(e.id)).toBe(['how-to-play', 'about', 'credits'].includes(e.id));
      expect(isInfoPanel(e.id)).toBe(e.id === 'settings');
    }
    // The three front-matter entries no longer have stub text of their own.
    expect(Object.keys(INFO_PANELS)).toEqual(['settings']);
  });

  it('has no wording that is off limits in the panel text', () => {
    const text = JSON.stringify(INFO_PANELS).toLowerCase();
    for (const word of ['claude', 'anthropic', 'opengame', ' ai '])
      expect(text).not.toContain(word);
  });
});

describe('progress sources', () => {
  const run = {
    missionId: 'a4-midnight-ride',
    outcome: 'pass',
    kind: 'pass' as const,
    grade: 'B' as const,
  };

  it('memory: records, notifies and clears', () => {
    const p = createMemoryProgress();
    let calls = 0;
    const off = p.onChange(() => calls++);
    p.record(run);
    expect(p.get().missions['a4-midnight-ride']!.completed).toBe(true);
    expect(calls).toBe(1);
    off();
    p.clear();
    expect(calls).toBe(1);
    expect(Object.keys(p.get().missions)).toHaveLength(0);
  });

  it('session: survives a reload through the storage and ignores bad data', () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    };
    createSessionProgress(storage).record(run);
    expect(data.size).toBe(1);
    const again = createSessionProgress(storage);
    expect(again.get().missions['a4-midnight-ride']).toMatchObject({
      completed: true,
      bestGrade: 'B',
    });
    again.clear();
    expect(data.size).toBe(0);
    data.set('arc.progress.v1', '{not json');
    expect(Object.keys(createSessionProgress(storage).get().missions)).toHaveLength(0);
    data.set(
      'arc.progress.v1',
      JSON.stringify({
        missions: { x: { completed: true, bestGrade: 'Z', outcomesDiscovered: [1, 'a'] } },
      }),
    );
    expect(createSessionProgress(storage).get().missions['x']).toEqual({
      completed: true,
      outcomesDiscovered: ['a'],
    });
  });

  it('session: keeps working in memory when storage throws', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    const p = createSessionProgress(broken);
    p.record(run);
    expect(p.get().missions['a4-midnight-ride']!.completed).toBe(true);
  });
});

describe('harbour scene data', () => {
  it('drifts slowly and repeats each period', () => {
    const { amplitude, periodSeconds } = BOSTON_HARBOUR.drift;
    expect(driftAt(BOSTON_HARBOUR, 0)).toBeCloseTo(0);
    expect(driftAt(BOSTON_HARBOUR, periodSeconds)).toBeCloseTo(0);
    for (let t = 0; t < periodSeconds; t += 3) {
      expect(Math.abs(driftAt(BOSTON_HARBOUR, t))).toBeLessThanOrEqual(amplitude + 1e-9);
    }
  });

  it('has the two church lanterns and a ship, and flickers around 1 without a random source', () => {
    expect(BOSTON_HARBOUR.silhouettes.some((s) => s.kind === 'steeple')).toBe(true);
    expect(BOSTON_HARBOUR.silhouettes.some((s) => s.kind === 'ship')).toBe(true);
    const high = BOSTON_HARBOUR.lanterns.filter((l) => l.y > 0.15);
    expect(high).toHaveLength(2);
    BOSTON_HARBOUR.lanterns.forEach((l, i) => {
      for (let t = 0; t < 20; t += 0.37) {
        const f = flickerAt(l, i, t);
        expect(f).toBeGreaterThan(0.7);
        expect(f).toBeLessThan(1.3);
        expect(flickerAt(l, i, t)).toBe(f);
      }
    });
  });
});
