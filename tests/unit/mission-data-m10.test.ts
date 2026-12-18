import { describe, expect, it } from 'vitest';
import { M10, SLICE_REGISTRIES } from '../../src/missions/data';
import { validateMission } from '../../src/missions/validate';

const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;

describe('M10 The Midnight Ride (mission data)', () => {
  const result = validateMission(M10, SLICE_REGISTRIES);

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
    expect(1 + (M10.stages?.length ?? 0)).toBe(2); // Boston map plus the Lexington stage
    expect(M10.id).toBe('a4-midnight-ride');
    expect(M10.choices).toHaveLength(5);
    expect(M10.outcomes).toHaveLength(10);
    expect(M10.outcomes.filter((o) => o.kind === 'pass')).toHaveLength(3);
    expect(M10.outcomes.filter((o) => o.kind === 'fail')).toHaveLength(3);
    expect(M10.outcomes.filter((o) => o.kind === 'whatif')).toHaveLength(4);
    expect(M10.objectives.filter((o) => o.kind === 'primary')).toHaveLength(8);
    expect(M10.objectives.filter((o) => o.kind === 'optional')).toHaveLength(5);
    expect(M10.failConditions).toHaveLength(3);
    expect(M10.checkpoints).toHaveLength(7);
    // 111 script lines plus 6 road lines (v01 to v06); c04 and c05 appear in two dialogues, so count distinct line objects
    expect(new Set(Object.values(M10.dialogue).flat()).size).toBe(117);
  });

  it('names the set packs and the crop ids (S-50)', () => {
    expect(M10.map.pack).toBe('set-04-boston');
    expect(M10.map.terrain).toBe('set-04-boston-m1');
    expect(M10.stages?.[0]?.map.pack).toBe('set-05-lexington');
    expect(M10.stages?.[0]?.map.terrain).toBe('set-05-lexington-m2');
  });

  it('puts the cutscene sounds in cues inside the shots (S-52)', () => {
    const intro = M10.cutscenes.find((c) => c.id === 'c-intro')!;
    const length = intro.shots.reduce((sum, s) => sum + s.seconds, 0);
    expect(intro.cues).toEqual([{ at: 6, sound: 'snd-bell-distant' }]);
    for (const cue of M10.cutscenes.flatMap((c) => c.cues ?? [])) {
      expect(cue.at).toBeGreaterThanOrEqual(0);
      expect(cue.at).toBeLessThan(length);
    }
    const release = M10.triggers.find((t) => t.id === 'tr-release')!;
    expect(release.do).toContainEqual({ do: 'playSound', sound: 'snd-alarm-gun' });
  });

  it('gives every caption a tone and every option a summary', () => {
    for (const line of Object.values(M10.dialogue).flat()) expect(line.tone).toBeDefined();
    for (const node of M10.choices)
      for (const o of node.options) expect(o.summary.length).toBeGreaterThan(0);
  });

  it('keeps grading weights at 100 and card labels short', () => {
    expect(M10.grading.metrics.reduce((sum, m) => sum + m.weight, 0)).toBe(100);
    for (const node of M10.choices)
      for (const o of node.options) expect(o.label.length).toBeLessThanOrEqual(60);
  });

  it('keeps the History Notes card within 200 words', () => {
    const n = M10.historyNotes;
    expect(
      words(n.whatHappened) + n.dramatized.reduce((sum, s) => sum + words(s), 0),
    ).toBeLessThanOrEqual(200);
  });
});
