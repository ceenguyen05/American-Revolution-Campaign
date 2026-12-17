import { describe, expect, it } from 'vitest';
import { ACTS, OUTLINE } from '../../src/ui/menu/outline';
import {
  betterGrade,
  buildSelectModel,
  catalogById,
  EMPTY_PROGRESS,
  hasAnyProgress,
  recordRun,
  type CatalogInfo,
  type ProgressSnapshot,
} from '../../src/ui/menu/select-model';

const info = (id: string, title: string, outcomeCount = 5): CatalogInfo => ({
  id,
  title,
  dateLabel: 'a date',
  place: 'a place',
  roleTitle: 'a role',
  outcomeCount,
});

/** The slice: M10, M11, M12 have data. */
const SLICE = catalogById([
  info('a4-midnight-ride', 'The Midnight Ride'),
  info('a4-lexington-green', 'The Green', 4),
  info('a4-north-bridge', 'The Bridge and the Road Back', 6),
]);

const done = (...ids: string[]): ProgressSnapshot => ({
  missions: Object.fromEntries(
    ids.map((id) => [
      id,
      { completed: true, outcomesDiscovered: ['pass'], bestGrade: 'B' as const },
    ]),
  ),
});

describe('outline', () => {
  it('lists the 24 approved missions, 3/3/3/5/5/5 by act, in order', () => {
    expect(OUTLINE).toHaveLength(24);
    expect(OUTLINE.map((m) => m.order)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
    expect(ACTS.map((a) => OUTLINE.filter((m) => m.act === a.act).length)).toEqual([
      3, 3, 3, 5, 5, 5,
    ]);
    expect(new Set(OUTLINE.map((m) => m.id)).size).toBe(24);
  });

  it('carries the three slice ids as missions 10, 11 and 12', () => {
    const ids = OUTLINE.filter((m) => m.order >= 10 && m.order <= 12).map((m) => m.id);
    expect(ids).toEqual(['a4-midnight-ride', 'a4-lexington-green', 'a4-north-bridge']);
  });
});

describe('buildSelectModel (D-29 slice unlocks)', () => {
  it('groups all 24 missions under six acts', () => {
    const model = buildSelectModel(OUTLINE, SLICE);
    expect(model.rows).toHaveLength(24);
    expect(model.acts.map((a) => a.rows.length)).toEqual([3, 3, 3, 5, 5, 5]);
    expect(model.acts.map((a) => a.built)).toEqual([0, 0, 0, 3, 0, 0]);
  });

  it('opens M10 from the start and keeps M11 and M12 locked', () => {
    const m = buildSelectModel(OUTLINE, SLICE);
    const state = (id: string) => m.byId.get(id)!.state;
    expect(state('a4-midnight-ride')).toBe('available');
    expect(m.byId.get('a4-midnight-ride')!.action).toBe('Play');
    expect(state('a4-lexington-green')).toBe('locked');
    expect(m.byId.get('a4-lexington-green')!.action).toBeNull();
    expect(m.byId.get('a4-lexington-green')!.status).toBe('Finish The Midnight Ride to unlock');
    expect(state('a4-north-bridge')).toBe('locked');
    expect(m.byId.get('a4-north-bridge')!.status).toBe('Finish The Green to unlock');
  });

  it('lists every other mission as In production and not playable', () => {
    const m = buildSelectModel(OUTLINE, SLICE);
    const rest = m.rows.filter((r) => !SLICE.has(r.id));
    expect(rest).toHaveLength(21);
    for (const r of rest) {
      expect(r.state).toBe('in-production');
      expect(r.status).toBe('In production');
      expect(r.playable).toBe(false);
      expect(r.action).toBeNull();
      expect(r.dataPresent).toBe(false);
    }
  });

  it('unlocks M11 once M10 is finished, then M12 once M11 is', () => {
    const afterOne = buildSelectModel(OUTLINE, SLICE, done('a4-midnight-ride'));
    expect(afterOne.byId.get('a4-midnight-ride')!.action).toBe('Replay');
    expect(afterOne.byId.get('a4-lexington-green')!.state).toBe('available');
    expect(afterOne.byId.get('a4-north-bridge')!.state).toBe('locked');
    const afterTwo = buildSelectModel(
      OUTLINE,
      SLICE,
      done('a4-midnight-ride', 'a4-lexington-green'),
    );
    expect(afterTwo.byId.get('a4-north-bridge')!.state).toBe('available');
    expect(afterTwo.rows.filter((r) => r.state === 'in-production')).toHaveLength(21);
  });

  it('does not unlock M12 by finishing M10 alone, nor by a finished M12', () => {
    const skip = buildSelectModel(OUTLINE, SLICE, done('a4-north-bridge'));
    expect(skip.byId.get('a4-midnight-ride')!.state).toBe('available');
    expect(skip.byId.get('a4-lexington-green')!.state).toBe('locked');
  });

  it('applies the normal rule once earlier missions have data (N unlocks N+1 from mission 1)', () => {
    const full = catalogById(OUTLINE.map((o) => info(o.id, o.title)));
    const none = buildSelectModel(OUTLINE, full);
    expect(none.rows.filter((r) => r.playable).map((r) => r.order)).toEqual([1]);
    const three = buildSelectModel(OUTLINE, full, done(...OUTLINE.slice(0, 3).map((o) => o.id)));
    expect(three.rows.filter((r) => r.state === 'available').map((r) => r.order)).toEqual([4]);
  });

  it('bridges a gap: the next mission with data follows the closest earlier one', () => {
    const sparse = catalogById([info('a1-the-walk', 'The Walk'), info('a4-midnight-ride', 'M10')]);
    expect(buildSelectModel(OUTLINE, sparse).byId.get('a4-midnight-ride')!.state).toBe('locked');
    const after = buildSelectModel(OUTLINE, sparse, done('a1-the-walk'));
    expect(after.byId.get('a4-midnight-ride')!.state).toBe('available');
  });

  it('shows the data title, date, place and role when data exists, the outline otherwise', () => {
    const m = buildSelectModel(OUTLINE, SLICE);
    const ride = m.byId.get('a4-midnight-ride')!;
    expect([ride.title, ride.dateLabel, ride.place, ride.roleTitle]).toEqual([
      'The Midnight Ride',
      'a date',
      'a place',
      'a role',
    ]);
    const walk = m.byId.get('a1-the-walk')!;
    expect(walk.title).toBe('The Walk');
    expect(walk.dateLabel).toBe('September 1737');
  });

  it('reports best grade and outcomes discovered', () => {
    const progress: ProgressSnapshot = {
      missions: {
        'a4-midnight-ride': {
          completed: true,
          bestGrade: 'A',
          outcomesDiscovered: ['pass', 'whatif'],
        },
      },
    };
    const ride = buildSelectModel(OUTLINE, SLICE, progress).byId.get('a4-midnight-ride')!;
    expect(ride.bestGrade).toBe('A');
    expect(ride.outcomesDiscovered).toBe(2);
    expect(ride.outcomeCount).toBe(5);
    expect(ride.outcomesLabel).toBe('2 of 5 outcomes found');
    const fresh = buildSelectModel(OUTLINE, SLICE).byId.get('a4-midnight-ride')!;
    expect(fresh.bestGrade).toBeNull();
    expect(fresh.outcomesLabel).toBe('5 outcomes to find');
    expect(buildSelectModel(OUTLINE, SLICE).byId.get('a1-the-walk')!.outcomesLabel).toBe('');
  });

  it('points Continue at the first unfinished playable mission, else the last playable', () => {
    expect(buildSelectModel(OUTLINE, SLICE).next?.id).toBe('a4-midnight-ride');
    expect(buildSelectModel(OUTLINE, SLICE, done('a4-midnight-ride')).next?.id).toBe(
      'a4-lexington-green',
    );
    const all = done('a4-midnight-ride', 'a4-lexington-green', 'a4-north-bridge');
    expect(buildSelectModel(OUTLINE, SLICE, all).next?.id).toBe('a4-north-bridge');
    expect(buildSelectModel(OUTLINE, catalogById([])).next).toBeNull();
  });
});

describe('recordRun', () => {
  const pass = { missionId: 'a4-midnight-ride', outcome: 'pass', kind: 'pass' as const };

  it('completes on a pass and keeps the better grade', () => {
    let p = recordRun(EMPTY_PROGRESS, { ...pass, grade: 'C' });
    expect(p.missions['a4-midnight-ride']).toMatchObject({ completed: true, bestGrade: 'C' });
    p = recordRun(p, { ...pass, grade: 'A' });
    p = recordRun(p, { ...pass, grade: 'D' });
    expect(p.missions['a4-midnight-ride']!.bestGrade).toBe('A');
  });

  it('does not complete on a fail or a what-if, but records the outcome', () => {
    let p = recordRun(EMPTY_PROGRESS, {
      missionId: 'a4-midnight-ride',
      outcome: 'caught',
      kind: 'fail',
    });
    expect(p.missions['a4-midnight-ride']!.completed).toBe(false);
    p = recordRun(p, { missionId: 'a4-midnight-ride', outcome: 'turned', kind: 'whatif' });
    expect(p.missions['a4-midnight-ride']).toMatchObject({
      completed: false,
      outcomesDiscovered: ['caught', 'turned'],
    });
    expect(p.missions['a4-midnight-ride']!.bestGrade).toBeUndefined();
  });

  it('never loses a completion, counts each outcome once, and does not mutate the input', () => {
    const base = recordRun(EMPTY_PROGRESS, { ...pass, grade: 'B' });
    const frozen = JSON.stringify(base);
    const next = recordRun(base, { missionId: 'a4-midnight-ride', outcome: 'pass', kind: 'fail' });
    expect(next.missions['a4-midnight-ride']!.completed).toBe(true);
    expect(next.missions['a4-midnight-ride']!.outcomesDiscovered).toEqual(['pass']);
    expect(JSON.stringify(base)).toBe(frozen);
  });

  it('finishing M10 unlocks M11 through the model', () => {
    const p = recordRun(EMPTY_PROGRESS, { ...pass, grade: 'B' });
    expect(buildSelectModel(OUTLINE, SLICE, p).byId.get('a4-lexington-green')!.state).toBe(
      'available',
    );
    expect(hasAnyProgress(p)).toBe(true);
    expect(hasAnyProgress(EMPTY_PROGRESS)).toBe(false);
  });
});

describe('betterGrade', () => {
  it('orders S best to D worst and tolerates missing grades', () => {
    expect(betterGrade('C', 'A')).toBe('A');
    expect(betterGrade('S', 'D')).toBe('S');
    expect(betterGrade(undefined, 'B')).toBe('B');
    expect(betterGrade('B', undefined)).toBe('B');
    expect(betterGrade(undefined, undefined)).toBeUndefined();
  });
});

describe('the full campaign (all 24 released)', () => {
  const ALL = catalogById(OUTLINE.map((o) => info(o.id, o.title)));
  const inOrder = [...OUTLINE].sort((a, b) => a.order - b.order).map((o) => o.id);
  const states = (p: ProgressSnapshot): string[] => {
    const model = buildSelectModel(OUTLINE, ALL, p);
    return inOrder.map((id) => model.byId.get(id)!.state);
  };

  it('opens only the first mission on a new profile, none "in production"', () => {
    const s = states(EMPTY_PROGRESS);
    expect(s[0]).toBe('available');
    expect(s.slice(1).every((x) => x === 'locked')).toBe(true);
  });

  it('continues across every act boundary', () => {
    for (const passed of [3, 6, 9, 14, 19]) {
      const model = buildSelectModel(OUTLINE, ALL, done(...inOrder.slice(0, passed)));
      expect(model.next?.order, `after ${passed}`).toBe(passed + 1);
      expect(model.next?.act).toBeGreaterThan(model.byId.get(inOrder[passed - 1]!)!.act);
    }
  });

  it('keeps a mission passed before the earlier acts had data, and the one after it', () => {
    const model = buildSelectModel(OUTLINE, ALL, done('a4-midnight-ride'));
    expect(model.byId.get('a4-midnight-ride')!.action).toBe('Replay');
    expect(model.byId.get('a4-lexington-green')!.state).toBe('available');
    expect(model.byId.get('a4-north-bridge')!.state).toBe('locked');
    expect(model.next?.id).toBe('a1-the-walk');
  });
});
