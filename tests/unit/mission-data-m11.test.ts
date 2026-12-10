import { describe, expect, it } from 'vitest';
import { M11, SLICE_REGISTRIES } from '../../src/missions/data';
import { captionDurationMs } from '../../src/missions/captions';
import { gradeMission, type MissionStats } from '../../src/missions/grading';
import { validateMission } from '../../src/missions/validate';

const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;

describe('M11 The Green (mission data)', () => {
  const result = validateMission(M11, SLICE_REGISTRIES);

  it('has no validator errors', () => {
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('has only the accepted validator warnings', () => {
    const accepted: string[] = [
      // none accepted: every choice node has a historical option and mixed tones
    ];
    expect(result.warnings.map((w) => `${w.path}: ${w.message}`)).toEqual(accepted);
  });

  it('matches the script numbers', () => {
    expect(M11.id).toBe('a4-lexington-green');
    expect(M11.order).toBe(11);
    expect(M11.stages ?? []).toHaveLength(0);
    expect(M11.segments ?? []).toHaveLength(0);
    expect(M11.choices).toHaveLength(3);
    expect(M11.choices.map((c) => c.options.length)).toEqual([4, 4, 4]);
    expect(M11.outcomes).toHaveLength(8);
    expect(M11.outcomes.filter((o) => o.kind === 'pass')).toHaveLength(3);
    expect(M11.outcomes.filter((o) => o.kind === 'fail')).toHaveLength(2);
    expect(M11.outcomes.filter((o) => o.kind === 'whatif')).toHaveLength(3);
    expect(M11.objectives.filter((o) => o.kind === 'primary')).toHaveLength(4);
    expect(M11.objectives.filter((o) => o.kind === 'optional')).toHaveLength(3);
    expect(M11.failConditions).toHaveLength(2);
    expect(M11.checkpoints).toHaveLength(4);
    expect(M11.cutscenes).toHaveLength(4);
    expect(Object.keys(M11.dialogue)).toHaveLength(23);
    expect(new Set(Object.values(M11.dialogue).flat()).size).toBe(48);
    expect(M11.actors).toHaveLength(15);
    expect(M11.groups).toHaveLength(4);
  });

  it('flags only the neighbor as a loss and never the eight dead', () => {
    const flagged = [...M11.actors, ...M11.groups].filter((x) => x.countsAsLoss);
    expect(flagged.map((x) => x.id)).toEqual(['neighbour']);
  });

  it('names the set pack and the crop id (S-50)', () => {
    expect(M11.map.pack).toBe('set-05-lexington');
    expect(M11.map.terrain).toBe('set-05-lexington-m2');
  });

  it('counts only the hesitation death as a scripted loss (S-49)', () => {
    const loss = M11.triggers.flatMap((t) =>
      t.do.filter((a) => a.do === 'casualty' && a.asLoss).map(() => t.id),
    );
    expect(loss).toEqual(['tr-stunned-loss']);
    const trig = M11.triggers.find((t) => t.id === 'tr-stunned-loss')!;
    expect(trig.do).toEqual([{ do: 'casualty', target: 'neighbour', state: 'dead', asLoss: true }]);
  });

  it('puts the cutscene sounds in cues inside the shots (S-52)', () => {
    const cue = (id: string) => M11.cutscenes.find((c) => c.id === id)!;
    const length = (id: string) => cue(id).shots.reduce((sum, s) => sum + s.seconds, 0);
    expect(cue('c-intro').cues?.map((q) => q.sound)).toEqual(['snd-alarm-gun', 'snd-bell-distant']);
    expect(cue('c-home').cues?.map((q) => q.sound)).toEqual([
      'snd-drum-muster',
      'snd-shot-distant',
      'snd-shot-distant',
      'snd-shot-distant',
      'snd-shot-distant',
    ]);
    for (const c of M11.cutscenes)
      for (const q of c.cues ?? []) {
        expect(q.at).toBeGreaterThanOrEqual(0);
        expect(q.at).toBeLessThan(length(c.id));
      }
  });

  it('gives every caption a tone and every option a summary', () => {
    for (const line of Object.values(M11.dialogue).flat()) expect(line.tone).toBeDefined();
    for (const node of M11.choices) {
      expect(node.hesitate.summary.length).toBeGreaterThan(0);
      for (const o of node.options) expect(o.summary.length).toBeGreaterThan(0);
    }
  });

  it('keeps grading weights at 100 and card labels short', () => {
    expect(M11.grading.metrics.reduce((sum, m) => sum + m.weight, 0)).toBe(100);
    for (const node of M11.choices)
      for (const o of node.options) expect(o.label.length).toBeLessThanOrEqual(60);
  });

  it('keeps the intro captions inside the intro shots', () => {
    const shots = M11.cutscenes.find((c) => c.id === 'c-intro')!.shots;
    const shotSeconds = shots.reduce((sum, s) => sum + s.seconds, 0);
    const captionSeconds = M11.dialogue['d-intro']!.reduce(
      (sum, line) => sum + captionDurationMs(line) / 1000,
      0,
    );
    expect(M11.intro.seconds).toBe(shotSeconds);
    expect(captionSeconds).toBeLessThanOrEqual(shotSeconds);
  });

  it('plays the unattributed shot with no position', () => {
    const shot = M11.triggers.find((t) => t.id === 'tr-shot')!.do.find((a) => a.do === 'playSound');
    expect(shot).toEqual({ do: 'playSound', sound: 'snd-shot-unseen' });
  });

  it('grades the script sample runs', () => {
    const base: MissionStats = {
      primaryTotal: 4,
      primaryDone: 4,
      optionalTotal: 3,
      optionalDone: 0,
      elapsedSeconds: 0,
      shotsFired: 0,
      shotsHit: 0,
      detections: 0,
      losses: 0,
      choiceWeights: [],
    };
    const best = gradeMission(M11.grading, {
      ...base,
      optionalDone: 3,
      choiceWeights: [1, 1, 1],
    });
    expect(best).toEqual({ score: 100, grade: 'S' });
    const historical = gradeMission(M11.grading, { ...base, choiceWeights: [1, 1, 0.75] });
    expect(historical.grade).toBe('A');
    const froze = gradeMission(M11.grading, { ...base, losses: 1, choiceWeights: [0, 0, 0] });
    expect(froze).toEqual({ score: 50, grade: 'C' });
  });

  it('keeps the History Notes card within 200 words', () => {
    const n = M11.historyNotes;
    expect(
      words(n.whatHappened) + n.dramatized.reduce((sum, s) => sum + words(s), 0),
    ).toBeLessThanOrEqual(200);
  });
});
