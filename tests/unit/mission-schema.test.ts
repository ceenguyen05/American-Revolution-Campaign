import { describe, expect, it } from 'vitest';
import { validateMission } from '../../src/missions/validate';
import {
  computeScore,
  gradeMission,
  isBetterGrade,
  metricValue,
  scoreToGrade,
  type MissionStats,
} from '../../src/missions/grading';
import { toCatalogEntry, type MissionDef } from '../../src/missions/schema';
import { sampleMission } from './fixtures/sample-mission';

const messages = (m: MissionDef) => validateMission(m).errors.map((e) => `${e.path}: ${e.message}`);

describe('validateMission', () => {
  it('accepts the sample mission with no errors or warnings', () => {
    const r = validateMission(sampleMission());
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.ok).toBe(true);
  });

  it('requires at least 2 choice points with 3–4 options', () => {
    const m = sampleMission();
    m.choices[1]!.options.pop();
    m.choices[1]!.options.pop();
    expect(messages(m)).toContain('choices[1]: needs 3–4 options');
    m.choices.pop();
    expect(messages(m).some((e) => e.includes('needs at least 2 choice points'))).toBe(true);
  });

  it('rejects dangling references', () => {
    const m = sampleMission();
    m.objectives[0]!.onComplete = [{ do: 'startChoice', node: 'nope' }];
    m.failConditions[1]!.when = { kind: 'actorDead', actor: 'ghost' };
    const errs = messages(m);
    expect(errs).toContain('objectives[0].onComplete[0]: unknown choice node "nope"');
    expect(errs).toContain('failConditions[1].when: unknown actor "ghost"');
  });

  it('flags unreachable outcomes and never-started choices', () => {
    const m = sampleMission();
    m.outcomes.push({ id: 'orphan', kind: 'fail', title: 'Orphan', summary: 'Never happens.' });
    m.objectives[0]!.onComplete = [{ do: 'checkpoint', checkpoint: 'cp-road' }];
    const errs = messages(m);
    expect(errs).toContain('outcomes[4]: outcome "orphan" is unreachable');
    expect(errs).toContain('choices[0]: choice "ch-patrol" is never started');
  });

  it('checks references inside nested conditions', () => {
    const m = sampleMission();
    m.triggers.push({
      id: 'tr-nested',
      when: {
        kind: 'all',
        of: [{ kind: 'not', of: { kind: 'choice', node: 'ch-patrol', option: 'fly' } }],
      },
      do: [],
    });
    expect(messages(m)).toContain('triggers[1].when.of[0].of: unknown option "fly" in "ch-patrol"');
  });

  it('rejects duplicate ids and a bad id prefix', () => {
    const m = sampleMission();
    m.id = 'a3-sample-ride';
    m.checkpoints.push({ id: 'cp-road', label: 'Again' });
    const errs = messages(m);
    expect(errs.some((e) => e.startsWith('id:'))).toBe(true);
    expect(errs).toContain('checkpoints[1]: duplicate id "cp-road"');
  });

  it('enforces intro length, target minutes and https sources', () => {
    const m = sampleMission();
    m.intro.seconds = 90;
    m.targetMinutes = [5, 30];
    m.historyNotes.sources = [{ title: 'x', url: 'http://example.com' }];
    const errs = messages(m);
    expect(errs).toContain('intro.seconds: must be 15–60');
    expect(errs.some((e) => e.startsWith('targetMinutes'))).toBe(true);
    expect(errs).toContain('historyNotes.sources[0].url: must be an https URL');
  });

  it('accepts optional history-note limits and checks them like other visible text (DATA-01)', () => {
    const m = sampleMission();
    m.historyNotes.limits = ['The number who fired first is not known.'];
    expect(messages(m)).toEqual([]);
    m.historyNotes.limits = ['', 'A tapestry of claims.'];
    const errs = messages(m);
    expect(errs).toContain('historyNotes.limits[0]: must not be empty');
    expect(errs).toContain('historyNotes.limits[1]: banned phrase "tapestry"');
    m.historyNotes.limits = [];
    expect(messages(m)).toContain('historyNotes.limits: omit the field instead of an empty list');
  });

  it('blocks banned phrases and emoji in visible text', () => {
    const m = sampleMission();
    m.dialogue['d-intro']![0]!.text = 'Let us delve into this.';
    m.objectives[1]!.text = 'Warn the town \u{1F525}';
    const errs = messages(m);
    expect(errs).toContain('dialogue.d-intro[0].text: banned phrase "delve"');
    expect(errs).toContain('objectives[1].text: contains emoji');
  });

  it('warns (not errors) on map size outside the target', () => {
    const m = sampleMission();
    m.map.sizeMeters = [4000, 4000];
    const r = validateMission(m);
    expect(r.warnings.some((w) => w.path === 'map.sizeMeters')).toBe(true);
  });

  it('builds a catalog entry', () => {
    const m = sampleMission();
    const e = toCatalogEntry(m, async () => m);
    expect(e).toMatchObject({
      id: 'a4-sample-ride',
      sexChoice: true,
      outcomeCount: 4,
      dateLabel: 'April 18, 1775',
    });
  });
});

describe('grading', () => {
  const base: MissionStats = {
    primaryTotal: 2,
    primaryDone: 2,
    optionalTotal: 2,
    optionalDone: 1,
    elapsedSeconds: 400,
    shotsFired: 0,
    shotsHit: 0,
    detections: 0,
    losses: 0,
    choiceWeights: [1, 1],
  };
  const grading = sampleMission().grading;

  it('normalises metrics', () => {
    expect(metricValue({ metric: 'optional', weight: 1 }, base)).toBe(0.5);
    expect(metricValue({ metric: 'choices', weight: 1 }, { ...base, choiceWeights: [-1, 1] })).toBe(
      0.5,
    );
    expect(
      metricValue({ metric: 'time', weight: 1, parSeconds: 300, maxSeconds: 500 }, base),
    ).toBeCloseTo(0.5);
    expect(metricValue({ metric: 'accuracy', weight: 1 }, base)).toBe(1);
    expect(
      metricValue({ metric: 'stealth', weight: 1, maxDetections: 4 }, { ...base, detections: 1 }),
    ).toBe(0.75);
  });

  it('scores and grades a strong run', () => {
    // (3*1 + 1*0.5 + 2*1 + 1*1) / 7 = 0.9286
    expect(computeScore(grading, base)).toBe(92.9);
    expect(gradeMission(grading, base)).toEqual({ score: 92.9, grade: 'S' });
  });

  it('applies thresholds and caps', () => {
    const t = grading.thresholds;
    expect(scoreToGrade(74.9, t)).toBe('B');
    expect(scoreToGrade(39, t)).toBe('D');
    expect(scoreToGrade(95, t, 'B')).toBe('B');
    expect(scoreToGrade(50, t, 'B')).toBe('C');
  });

  it('compares grades', () => {
    expect(isBetterGrade('A', 'B')).toBe(true);
    expect(isBetterGrade('C', 'B')).toBe(false);
    expect(isBetterGrade('D', undefined)).toBe(true);
  });
});
