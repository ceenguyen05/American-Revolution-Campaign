import { describe, expect, it } from 'vitest';
import * as released from '../../src/missions/data/index';
import * as unreleased from '../../src/missions/data/unreleased';
import type { ChoiceNodeDef, MissionDef } from '../../src/missions/schema';
import {
  outcomeChoiceRows,
  outcomeHeading,
  outcomeStatRows,
  outcomeText,
} from '../../src/ui/mission/outcome-model';
import { explore, probeFail, type Exploration } from './fixtures/route-explorer';

/**
 * L-44: routes through the five most branching missions of M13 to M24 (by choice nodes and
 * options: M14, M17, M15, M23, M16), plus a lighter pass over the rest of that range.
 *
 * Each mission is played through the real MissionRuntime with a fake world and a patient, perfect
 * player (see fixtures/route-explorer.ts). The search takes every option of every choice, and the
 * hesitation, on at least one route. For every route: it ends in a declared outcome (no soft lock,
 * no idle stretch), the ending feeds the outcome screen's text models without a hole, and the
 * choice record matches the picks. Per mission: the endings the explorer must reach, and the ones
 * it cannot (a fail by death, a swamped boat, a meter) are named so a change in either shows up.
 */
const ALL = new Map<string, MissionDef>();
for (const mod of [released, unreleased])
  for (const v of Object.values(mod))
    for (const d of Array.isArray(v) ? v : [v])
      if (d && typeof d === 'object' && 'outcomes' in d && 'id' in d)
        ALL.set((d as MissionDef).id, d as MissionDef);

const mission = (id: string): MissionDef => {
  const d = ALL.get(id);
  if (!d) throw new Error(`no mission ${id}`);
  return d;
};

const cache = new Map<string, Exploration>();
function run(id: string): Exploration {
  let e = cache.get(id);
  if (!e) {
    e = explore(mission(id), { mode: 'coverage' });
    cache.set(id, e);
  }
  return e;
}

function allPairs(d: MissionDef): string[] {
  return d.choices.flatMap((n) => [...n.options.map((o) => `${n.id}:${o.id}`), `${n.id}:hesitate`]);
}

/** Per mission: endings the explorer reaches, and the fail endings only combat or a meter reach. */
const BRANCHING: Record<string, { reached: string[]; notReached: string[] }> = {
  'a4-night-crossing': {
    reached: ['o-pass-ashore', 'o-pass-full', 'o-wi-deserted', 'o-wi-lantern'],
    notReached: ['o-fail-missed', 'o-fail-swamped'],
  },
  'a5-bemis-heights': {
    reached: ['o-pass-redoubt', 'o-wi-behind', 'o-wi-lowered'],
    notReached: ['o-fail-killed'],
  },
  'a5-trenton': {
    reached: ['o-pass-trenton', 'o-wi-refuse'],
    notReached: ['o-fail-broken', 'o-fail-killed'],
  },
  'a6-redoubts': {
    reached: ['o-pass-redoubt', 'o-wi-shot'],
    notReached: ['o-fail-killed', 'o-fail-left'],
  },
  'a5-oriskany': {
    reached: ['o-pass-full', 'o-pass-late', 'o-pass-run'],
    notReached: ['o-fail-killed', 'o-fail-taken'],
  },
};

/** The rest of M13 to M24: the explorer must at least finish every route it starts. */
const OTHERS = [
  'a4-breeds-hill',
  'a5-valley-forge',
  'a5-monmouth',
  'a6-camden',
  'a6-kings-mountain',
  'a6-cowpens',
  'a6-evacuation',
];

function seenNodes(d: MissionDef): Map<string, ChoiceNodeDef> {
  return new Map(d.choices.map((n) => [n.id, n]));
}

function checkRoutes(id: string): void {
  const d = mission(id);
  const e = run(id);
  const seen = seenNodes(d);
  const declared = new Set(d.outcomes.map((o) => o.id));
  for (const r of e.routes) {
    const where = `${id} [${r.picks.join(' > ')}]`;
    expect(r.stuck, where).toBeNull();
    expect(declared.has(r.outcome ?? ''), `${where} ends in ${r.outcome}`).toBe(true);
    const res = r.result!;
    expect(res.choices.length, where).toBe(r.picks.length);
    expect(
      res.choices.map((c) => c.option),
      where,
    ).toEqual(r.picks);
    // The outcome screen's text models take the result with no hole in it.
    expect(outcomeHeading(res.kind).length).toBeGreaterThan(0);
    for (const row of outcomeStatRows(res)) {
      expect(row.label, where).toBeTruthy();
      expect(row.value, where).not.toMatch(/NaN|undefined|null/);
    }
    for (const row of outcomeChoiceRows(res, seen)) {
      expect(row.pick, where).not.toBe('Chosen'); // every option id resolves to its label
      expect(row.summary.trim().length, where).toBeGreaterThan(0);
    }
    const t = outcomeText(res.summary, res.failMessage);
    expect(t.summary.trim().length, where).toBeGreaterThan(0);
    if (res.kind === 'pass') {
      expect(res.grade, where).toBeTruthy();
      expect(res.score, where).toBeGreaterThanOrEqual(0);
    } else {
      expect(res.grade, where).toBeUndefined();
    }
  }
}

describe('branching missions: every option, every route ends (L-44)', () => {
  for (const [id, want] of Object.entries(BRANCHING)) {
    describe(id, () => {
      it('takes every option of every choice, and the hesitation, on some route', () => {
        const e = run(id);
        expect(e.capped).toBe(false);
        expect(allPairs(mission(id)).filter((p) => !e.taken.has(p))).toEqual([]);
      });

      it('reaches its endings and ends every route in a declared outcome', () => {
        const e = run(id);
        expect([...e.outcomes].sort()).toEqual(want.reached);
        const d = mission(id);
        expect(
          d.outcomes
            .map((o) => o.id)
            .filter((o) => !e.outcomes.has(o))
            .sort(),
        ).toEqual(want.notReached);
        checkRoutes(id);
      });

      it('runs every route inside the mission length, in mission time', () => {
        const d = mission(id);
        for (const r of run(id).routes) {
          // A what-if can end the mission at once; a pass takes the script's own time.
          if (r.kind === 'pass') expect(r.seconds).toBeGreaterThan(30);
          expect(r.seconds).toBeLessThan(d.targetMinutes[1] * 60 * 1.5);
        }
      });
    });
  }
});

describe('the rest of M13 to M24: no route stalls and every ending feeds the outcome screen', () => {
  for (const id of OTHERS) {
    it(id, () => {
      const e = run(id);
      expect(e.routes.length).toBeGreaterThan(0);
      checkRoutes(id);
    });
  }
});

/**
 * Fail conditions the probe reaches. The others need a pick or a flag the default route does not
 * take (M14 `fc-swamped` waits on the heavy load, M16 `fc-taken` on breaking from the circle).
 */
const FAILS: Record<string, string[]> = {
  'a4-night-crossing': ['fc-last-missed'],
  'a5-bemis-heights': ['fc-killed'],
  'a5-trenton': ['fc-broken', 'fc-killed'],
  'a6-redoubts': ['fc-killed', 'fc-left', 'fc-left-fr'],
  'a5-oriskany': ['fc-killed'],
  'a4-breeds-hill': ['fc-killed', 'fc-taken-redoubt', 'fc-taken-run'],
};

describe('fail endings: a fail condition ends the mission in its own outcome (L-44)', () => {
  for (const [id, want] of Object.entries(FAILS)) {
    it(id, () => {
      const d = mission(id);
      const reached: string[] = [];
      for (const f of d.failConditions) {
        const r = probeFail(d, f.id);
        if (r.outcome !== f.outcome) continue;
        reached.push(f.id);
        expect(r.kind, f.id).toBe('fail');
        // Two fail conditions can share an outcome; either message is the right one.
        const messages = d.failConditions
          .filter((x) => x.outcome === f.outcome)
          .map((x) => x.message);
        expect(messages, f.id).toContain(r.result!.failMessage);
        expect(
          outcomeText(r.result!.summary, r.result!.failMessage).summary.length,
          f.id,
        ).toBeGreaterThan(0);
      }
      expect(reached.sort()).toEqual(want);
    });
  }
});
