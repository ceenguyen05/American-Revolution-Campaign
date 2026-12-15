import { describe, expect, it } from 'vitest';
import type { MissionResult } from '../../src/missions/runtime-api';
import type { ChoiceNodeDef } from '../../src/missions/schema';
import {
  accuracyPercent,
  formatClock,
  outcomeChoiceRows,
  outcomeHeading,
  outcomeText,
  outcomeStatRows,
} from '../../src/ui/mission/outcome-model';

function result(extra: Partial<MissionResult> = {}): MissionResult {
  return {
    missionId: 'a4-sample-ride',
    outcome: 'pass',
    kind: 'pass',
    title: 'The Alarm Is Raised',
    summary: 'You got through.',
    elapsedSeconds: 605,
    stats: {
      primaryTotal: 3,
      primaryDone: 3,
      optionalTotal: 2,
      optionalDone: 1,
      elapsedSeconds: 605,
      shotsFired: 4,
      shotsHit: 3,
      detections: 1,
      losses: 0,
      choiceWeights: [1, 0],
    },
    choices: [
      { node: 'ch-patrol', option: 'ride', summary: 'You got through.' },
      { node: 'ch-house', option: null, summary: 'You froze.' },
    ],
    choicesDiscovered: ['ch-patrol:ride', 'ch-house:hesitate'],
    ...extra,
  };
}

describe('outcome text', () => {
  it('formats the clock as m:ss', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(59.6)).toBe('1:00');
    expect(formatClock(605)).toBe('10:05');
    expect(formatClock(-4)).toBe('0:00');
    expect(formatClock(Number.NaN)).toBe('0:00');
  });

  it('headings by outcome kind', () => {
    expect(outcomeHeading('pass')).toBe('Mission complete');
    expect(outcomeHeading('fail')).toBe('Mission failed');
    expect(outcomeHeading('whatif')).toBe('A different history');
  });

  it('accuracy is null with no shots and never above 100', () => {
    expect(accuracyPercent({ shotsFired: 0, shotsHit: 0 })).toBeNull();
    expect(accuracyPercent({ shotsFired: 4, shotsHit: 3 })).toBe(75);
    expect(accuracyPercent({ shotsFired: 2, shotsHit: 5 })).toBe(100);
  });

  it('stat rows skip what does not apply', () => {
    const rows = outcomeStatRows(result({ score: 81.4 }));
    expect(rows.map((r) => r.label)).toEqual([
      'Time',
      'Objectives',
      'Optional',
      'Shots',
      'Times spotted',
      'Losses',
      'Score',
    ]);
    expect(rows.find((r) => r.label === 'Shots')?.value).toBe('4 fired, 3 hit (75%)');
    const bare = outcomeStatRows(
      result({
        stats: { ...result().stats, optionalTotal: 0, shotsFired: 0, shotsHit: 0 },
      }),
    );
    expect(bare.map((r) => r.label)).toEqual(['Time', 'Objectives', 'Times spotted', 'Losses']);
  });

  it('pairs choices with the prompt and label seen this session', () => {
    const seen = new Map<string, ChoiceNodeDef>([
      [
        'ch-patrol',
        {
          id: 'ch-patrol',
          prompt: 'A patrol blocks the road.',
          options: [
            {
              id: 'ride',
              label: 'Ride around them',
              tone: 'heroic',
              gradeWeight: 1,
              summary: '',
              do: [],
            },
          ],
          hesitate: { summary: '', gradeWeight: 0, do: [] },
        },
      ],
    ]);
    const rows = outcomeChoiceRows(result(), seen);
    expect(rows[0]).toEqual({
      prompt: 'A patrol blocks the road.',
      pick: 'Ride around them',
      summary: 'You got through.',
    });
    // Not seen this session (restored from a save): the summary stands alone.
    expect(rows[1]).toEqual({ prompt: null, pick: 'Hesitated', summary: 'You froze.' });
  });

  it('does not say the same thing twice on a failure screen', () => {
    const summary = 'The column reached the Green before you did.';
    const longer =
      'The column reached the Green before you did, and the company stood without you.';
    expect(outcomeText(summary, longer)).toEqual({ summary: longer, fail: null });
    expect(outcomeText(longer, summary)).toEqual({ summary: longer, fail: null });
    expect(outcomeText(summary)).toEqual({ summary, fail: null });
    const other = 'A second patrol stopped you within minutes of the first.';
    expect(outcomeText(summary, other)).toEqual({ summary, fail: other });
  });
});
