import { describe, expect, it } from 'vitest';
import { M12, SLICE_REGISTRIES } from '../../src/missions/data';
import { captionDurationMs } from '../../src/missions/captions';
import { gradeMission, type MissionStats } from '../../src/missions/grading';
import { collectScript, validateMission } from '../../src/missions/validate';

const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;

describe('M12 The Bridge and the Road Back (mission data)', () => {
  const result = validateMission(M12, SLICE_REGISTRIES);

  it('has no validator errors', () => {
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('has only the accepted validator warnings', () => {
    const accepted: string[] = [
      // ADR 0012 S-34: the sources do not say what anyone did for the wounded man, so no option
      // at N3 is historical. Accepted; the History Notes say the hatchet story is contested.
      'choices[2]: no option is marked historical',
    ];
    expect(result.warnings.map((w) => `${w.path}: ${w.message}`)).toEqual(accepted);
  });

  it('matches the script numbers', () => {
    expect(M12.id).toBe('a4-north-bridge');
    expect(M12.order).toBe(12);
    expect(M12.act).toBe(4);
    expect(M12.stages).toHaveLength(1);
    expect(M12.segments).toHaveLength(1);
    expect(M12.choices.map((c) => c.options.length)).toEqual([4, 4, 3, 4, 4]);
    expect(M12.outcomes).toHaveLength(7);
    expect(M12.outcomes.filter((o) => o.kind === 'pass')).toHaveLength(2);
    expect(M12.outcomes.filter((o) => o.kind === 'fail')).toHaveLength(2);
    expect(M12.outcomes.filter((o) => o.kind === 'whatif')).toHaveLength(3);
    expect(M12.objectives.filter((o) => o.kind === 'primary')).toHaveLength(6);
    expect(M12.objectives.filter((o) => o.kind === 'optional')).toHaveLength(5);
    expect(M12.failConditions).toHaveLength(2);
    expect(M12.checkpoints).toHaveLength(9);
    expect(M12.cutscenes).toHaveLength(8);
    expect(Object.keys(M12.dialogue)).toHaveLength(48);
    expect(new Set(Object.values(M12.dialogue).flat()).size).toBe(122);
    expect(M12.actors).toHaveLength(19);
    expect(M12.groups).toHaveLength(10);
    expect(M12.triggers).toHaveLength(36);
  });

  it('names the set pack and the crop ids (S-50)', () => {
    expect(M12.map.pack).toBe('set-05-lexington');
    expect(M12.map.terrain).toBe('set-05-lexington-m3');
    expect(M12.stages?.[0]?.map.pack).toBe('set-05-lexington');
    expect(M12.stages?.[0]?.map.terrain).toBe('set-05-lexington-m4');
  });

  it('gives each role its cartridge count and the redcoat segment its own card (S-27)', () => {
    expect(M12.role.rounds).toBe(17);
    const seg = M12.segments![0]!;
    expect(seg.role.rounds).toBe(36);
    expect(seg.role.side).toBe('british');
    expect(seg.card.place.name).toBe("Meriam's Corner, Concord");
    expect(M12.stages![0]!.card).toBeUndefined();
  });

  it('reads cartridges only through ammoAtMost, never through flags (S-27)', () => {
    const conditions = collectScript(M12).conditions.map(([c]) => c);
    expect(
      conditions
        .filter((c) => c.kind === 'ammoAtMost')
        .map((c) => c.rounds)
        .sort(),
    ).toEqual([0, 9]);
    const flags = collectScript(M12)
      .actions.flatMap(([a]) => (a.do === 'setFlag' ? [a.flag] : []))
      .join(' ');
    expect(flags).not.toMatch(/rounds-(low|empty)/);
  });

  it('opens Percy, Menotomy and the Neck with a showCard (S-32)', () => {
    const cards = collectScript(M12).actions.flatMap(([a]) => (a.do === 'showCard' ? [a] : []));
    expect(cards.map((c) => c.card.place.name)).toEqual([
      'East of Lexington',
      'Menotomy (now Arlington)',
      'Charlestown Neck',
    ]);
    for (const c of cards) {
      expect(c.seconds).toBeLessThanOrEqual(10);
      expect((c.text ?? '').length).toBeLessThanOrEqual(160);
    }
  });

  it('marks no death as a loss: no scripted death here is the player\u2019s doing', () => {
    const asLoss = collectScript(M12).actions.filter(([a]) => a.do === 'casualty' && a.asLoss);
    expect(asLoss).toEqual([]);
  });

  it('flags only the four file-mates as losses; the historical dead never count', () => {
    const flagged = [...M12.actors, ...M12.groups].filter((x) => x.countsAsLoss).map((x) => x.id);
    expect(flagged.sort()).toEqual(['acton-1', 'acton-2', 'pte-jones', 'pte-roberts']);
    const deaths = collectScript(M12)
      .actions.flatMap(([a]) => (a.do === 'casualty' && a.state === 'dead' ? [a.target] : []))
      .sort();
    expect(deaths).toEqual(['davis', 'g-bridge-guard', 'g-light-column', 'hosmer']);
  });

  it('keeps the N3 wounded man free of any violence option (S-34)', () => {
    const n3 = M12.choices.find((c) => c.id === 'n-wounded')!;
    expect(n3.options.map((o) => o.id)).toEqual(['water', 'musket', 'carry']);
    expect(n3.options.some((o) => o.historical)).toBe(false);
    expect(M12.outcomes.some((o) => o.id === 'o-pass-struck')).toBe(false);
  });

  it('makes N4 `stay` a presence option: no rounds change hands (S-36)', () => {
    const n4 = M12.choices.find((c) => c.id === 'n-rounds')!;
    const stay = n4.options.find((o) => o.id === 'stay')!;
    expect(n4.options.some((o) => o.id === 'share')).toBe(false);
    expect(stay.label).toBe('Stay with wounded Roberts and cover him');
    expect(stay.do).toContainEqual({
      do: 'setBehavior',
      target: 'pte-roberts',
      behavior: 'follow:player',
    });
    expect(M12.dialogue['d-rounds-stay']!.map((x) => x.text).join(' ')).not.toMatch(/six/i);
  });

  it('puts the cutscene sounds in cues inside the shots (S-52)', () => {
    const cutscene = (id: string) => M12.cutscenes.find((c) => c.id === id)!;
    const length = (id: string) => cutscene(id).shots.reduce((sum, s) => sum + s.seconds, 0);
    expect(cutscene('c-intro').cues).toEqual([{ at: 6, sound: 'snd-bell-concord' }]);
    expect(cutscene('c-percy').cues?.map((q) => q.sound)).toEqual([
      'snd-guns-percy',
      'snd-huzza-flank',
    ]);
    expect(cutscene('c-standoff').cues?.map((q) => q.sound)).toEqual(['snd-bell-concord']);
    expect(cutscene('c-menotomy').cues?.map((q) => q.sound)).toEqual(['snd-shot-distant']);
    for (const c of M12.cutscenes)
      for (const q of c.cues ?? []) {
        expect(q.at).toBeGreaterThanOrEqual(0);
        expect(q.at).toBeLessThan(length(c.id));
      }
    // Percy's sounds are cues, not trigger actions that would play before the cutscene.
    const percy = M12.triggers.find((t) => t.id === 'tr-percy')!;
    expect(percy.do.some((a) => a.do === 'playSound')).toBe(false);
  });

  it('keeps every cutscene dialogue inside its shots', () => {
    for (const c of M12.cutscenes) {
      if (!c.dialogue) continue;
      const shots = c.shots.reduce((sum, s) => sum + s.seconds, 0);
      const captions = M12.dialogue[c.dialogue]!.reduce(
        (sum, line) => sum + captionDurationMs(line) / 1000,
        0,
      );
      expect(captions, c.id).toBeLessThanOrEqual(shots);
    }
    const intro = M12.cutscenes.find((c) => c.id === 'c-intro')!;
    expect(M12.intro.seconds).toBe(intro.shots.reduce((sum, s) => sum + s.seconds, 0));
  });

  it('never waits on a cutscene dialogue (the engine plays it, not the script)', () => {
    const cutsceneDialogues = new Set(
      M12.cutscenes.flatMap((c) => (c.dialogue ? [c.dialogue] : [])),
    );
    const read = collectScript(M12)
      .conditions.flatMap(([c]) => (c.kind === 'dialogueDone' ? [c.dialogue] : []))
      .filter((d) => cutsceneDialogues.has(d));
    expect(read).toEqual([]);
  });

  it('gives every caption a tone and every option a summary', () => {
    for (const line of Object.values(M12.dialogue).flat()) expect(line.tone).toBeDefined();
    for (const node of M12.choices) {
      expect(node.hesitate.summary.length).toBeGreaterThan(0);
      for (const o of node.options) expect(o.summary.length).toBeGreaterThan(0);
    }
  });

  it('keeps grading weights at 100 and card labels at 60 characters or fewer', () => {
    expect(M12.grading.metrics.reduce((sum, m) => sum + m.weight, 0)).toBe(100);
    for (const node of M12.choices)
      for (const o of node.options) expect(o.label.length).toBeLessThanOrEqual(60);
  });

  it('grades the script sample runs', () => {
    const base: MissionStats = {
      primaryTotal: 6,
      primaryDone: 6,
      optionalTotal: 5,
      optionalDone: 0,
      elapsedSeconds: 560,
      shotsFired: 0,
      shotsHit: 0,
      detections: 0,
      losses: 0,
      choiceWeights: [],
    };
    const clean = gradeMission(M12.grading, {
      ...base,
      optionalDone: 5,
      choiceWeights: [1, 1, 1, 1, 1],
    });
    expect(clean).toEqual({ score: 100, grade: 'S' });
    const good = gradeMission(M12.grading, {
      ...base,
      optionalDone: 3,
      elapsedSeconds: 640,
      choiceWeights: [1, 1, 0.5, 0.25, 1],
    });
    expect(good.grade).toBe('A');
    const ordinary = gradeMission(M12.grading, {
      ...base,
      optionalDone: 2,
      elapsedSeconds: 700,
      losses: 1,
      choiceWeights: [1, 0, 0, 0, -0.5],
    });
    expect(ordinary.grade).toBe('B');
    const froze = gradeMission(M12.grading, {
      ...base,
      optionalDone: 0,
      elapsedSeconds: 900,
      losses: 2,
      choiceWeights: [-0.25, 0, -0.25, -0.25, -0.5],
    });
    expect(froze.grade).toBe('D');
  });

  it('keeps the History Notes card within 200 words', () => {
    const n = M12.historyNotes;
    expect(
      words(n.whatHappened) + n.dramatized.reduce((sum, s) => sum + words(s), 0),
    ).toBeLessThanOrEqual(200);
  });
});
