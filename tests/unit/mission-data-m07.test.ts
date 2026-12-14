import { describe, expect, it } from 'vitest';
import * as indexExports from '../../src/missions/data';
import { SLICE_SOUNDS } from '../../src/missions/data/registries';
import { A3_REGISTRIES, A3_SOUNDS } from '../../src/missions/data/registries-a3';
import { M7 } from '../../src/missions/data/m07-the-distributor';
import { UNRELEASED_MISSIONS } from '../../src/missions/data/unreleased';
import { captionDurationMs } from '../../src/missions/captions';
import { gradeMission, type MissionStats } from '../../src/missions/grading';
import type { MissionDef } from '../../src/missions/schema';
import { collectScript, validateMission, visibleText } from '../../src/missions/validate';

const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;
const lines = Object.values(M7.dialogue).flat();
const allText = visibleText(M7).map(([t]) => t);
/** Text the player meets in play: captions, cards, choices, outcomes. The History Notes may name what the game leaves out. */
const playText = visibleText(M7)
  .filter(([, p]) => !p.startsWith('historyNotes'))
  .map(([t]) => t);
const shotSeconds = (id: string): number =>
  M7.cutscenes.find((c) => c.id === id)!.shots.reduce((sum, s) => sum + s.seconds, 0);

describe('M7 The Distributor (mission data)', () => {
  const result = validateMission(M7, A3_REGISTRIES);

  it('has no validator errors and no warnings (N2 marks the likeliest reading as historical)', () => {
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    // No source says what Oliver did at his door; `bar` is marked as the likeliest reading, and the
    // History Notes say it is not a recorded act.
    expect(result.warnings).toEqual([]);
    expect(M7.historyNotes.limits!.join('\n')).toContain(
      'is the likeliest reading, and no source records what Oliver or his household did',
    );
  });

  it('matches the script numbers', () => {
    expect(M7.id).toBe('a3-distributor');
    expect(M7.order).toBe(7);
    expect(M7.act).toBe(3);
    expect(M7.targetMinutes).toEqual([10, 12]);
    expect(M7.stages).toHaveLength(1);
    expect(M7.segments).toBeUndefined();
    expect(M7.choices.map((c) => c.options.length)).toEqual([4, 4, 3, 3]);
    expect(M7.outcomes).toHaveLength(6);
    expect(M7.outcomes.filter((o) => o.kind === 'pass')).toHaveLength(3);
    expect(M7.outcomes.filter((o) => o.kind === 'fail')).toHaveLength(1);
    expect(M7.outcomes.filter((o) => o.kind === 'whatif')).toHaveLength(2);
    expect(M7.objectives.filter((o) => o.kind === 'primary')).toHaveLength(4);
    expect(M7.objectives.filter((o) => o.kind === 'optional')).toHaveLength(3);
    expect(M7.failConditions).toHaveLength(1);
    expect(M7.checkpoints).toHaveLength(5);
    expect(M7.cutscenes).toHaveLength(4);
    expect(M7.actors).toHaveLength(6);
    expect(M7.groups).toHaveLength(3);
  });

  it('names the set pack and the one S6b crop for both stages, 0.54 km2 each (S-50)', () => {
    expect(M7.map.pack).toBe('set-04-boston');
    expect(M7.map.terrain).toBe('set-04-boston-m2');
    expect(M7.map.sizeMeters).toEqual([900, 600]);
    const winter = M7.stages![0]!;
    expect(winter.map.pack).toBe(M7.map.pack);
    expect(winter.map.terrain).toBe(M7.map.terrain);
    expect(winter.environment).toMatchObject({ season: 'winter', startHour: 12 });
    expect(winter.card!.date.label).toBe('December 17, 1765, noon');
    expect(M7.environment.season).toBe('summer');
  });

  it('plays Andrew Oliver, a fixed man, with no weapon', () => {
    expect(M7.role.historicalFigure).toBe('oliver-andrew');
    expect(M7.role.sex).toBe('male');
    expect(M7.role.loadout).toEqual([]);
    expect(M7.role.rounds).toBeUndefined();
    const { actions } = collectScript(M7);
    expect(actions.some(([a]) => a.do === 'weaponLock' || a.do === 'setAlertness')).toBe(false);
    expect(lines.some((x) => x.speaker === 'player' && /fire|shoot/i.test(x.text))).toBe(false);
  });

  it('is registered for tests and the pending list, not exported to the app (ADR 0014)', () => {
    expect(UNRELEASED_MISSIONS.map((m) => m.id)).toContain('a3-distributor');
    const exported = Object.values(indexExports).filter(
      (x): x is MissionDef => typeof x === 'object' && x !== null && 'historyNotes' in x,
    );
    expect(exported.map((m) => m.id)).not.toContain(M7.id);
  });

  it('adds its names beside the slice lists and never inside them', () => {
    for (const id of A3_SOUNDS) expect(SLICE_SOUNDS as readonly string[]).not.toContain(id);
    for (const id of A3_SOUNDS) expect(A3_REGISTRIES.sounds).toContain(id);
    expect(A3_REGISTRIES.characters).toContain('civilian-gentleman');
  });

  describe('sourced wording and the neutral-wording rule (ADR 0022)', () => {
    it('has no Native actor, group, role or camp, and says so by naming no nation', () => {
      const cast = [...M7.actors, ...M7.groups];
      expect(cast.filter((x) => x.side === 'native')).toEqual([]);
      expect(cast.filter((x) => x.camp !== undefined)).toEqual([]);
      expect(M7.role.side).not.toBe('native');
      const text = allText.join('\n');
      expect(text).not.toMatch(/\bMohawk|\bIndians?\b|\bwarriors?\b|\bsavages?\b/i);
    });

    it('names Ebenezer McIntosh as the only man of the crowd and gives him no line', () => {
      expect(lines.filter((x) => x.speaker === 'mcintosh')).toEqual([]);
      const named = M7.actors.filter((a) => a.historicalFigure !== undefined);
      expect(named.map((a) => a.historicalFigure)).toEqual(['mcintosh-ebenezer']);
      expect(playText.join('\n')).not.toMatch(/Loyal Nine/);
    });

    it('never says who gave an order and never has the Governor or the Council act', () => {
      const text = allText.join('\n');
      expect(text).not.toMatch(/ordered|commanded/i);
      for (const a of M7.actors) expect(a.id).not.toMatch(/bernard|hutchinson|governor|council/i);
    });

    it('leaves out what no source has: delegation, guard, stamped paper, the Act read aloud, a burnt house', () => {
      const text = playText.join('\n');
      expect(text).not.toMatch(/delegation|guard|papers\b|Castle William|burnt down|burned down/i);
      expect(text).toContain('damaged, not burned');
    });

    it("speaks Oliver's recorded words only in narrator lines with a source", () => {
      const attested = lines.filter((x) => x.attested);
      for (const line of attested) expect(line.speaker, line.text).toBe('narrator');
      const sourceUrls = new Set(M7.historyNotes.sources.map((s) => s.url));
      for (const line of attested) expect(sourceUrls.has(line.attested!.url), line.text).toBe(true);
      for (const q of [
        'a single man against a whole People',
        'not being able to afford me any help',
        'to be excused from executing the Office of Distributor of the Stamps',
        'secure them for the Crown',
        'Despairing of protection, and finding his family in terror and great distress',
      ]) {
        const hit = attested.find((x) => x.text.includes(q));
        expect(hit, q).toBeDefined();
        expect(hit!.attested!.url).toContain('boston1775.blogspot.com');
      }
      // Baldwin's and Rowe's own spelling is kept.
      const quoted = attested.map((x) => x.text).join('\n');
      for (const q of ['alday', 'hangd myself', 'askd liberty to take it dow', 'sun sett']) {
        expect(quoted).toContain(q);
      }
      // The players' own invented lines carry no attestation.
      for (const line of lines)
        if (line.speaker !== 'narrator') expect(line.attested, line.text).toBeUndefined();
    });

    it("prints the oath line as the game's own and the History Notes say so", () => {
      const oath = M7.dialogue['d-n4-oath']!;
      expect(oath[0]!.text).toContain('The words of the oath are not recorded');
      expect(oath[1]!.speaker).toBe('player');
      const notes = [...M7.historyNotes.dramatized, ...(M7.historyNotes.limits ?? [])].join('\n');
      expect(notes).toContain('The words of the oath are not recorded');
      expect(notes).toContain('The Sheriff');
    });
  });

  it('keeps the harm rule live: fc-harm reads the sheltered test, not a flag', () => {
    const fc = M7.failConditions[0]!;
    expect(fc.outcome).toBe('o-fail-harmed');
    expect(JSON.stringify(fc.when)).toContain('"flag":"windows"');
    expect(JSON.stringify(fc.when)).toContain('z-safe');
    expect(JSON.stringify(fc.when)).toContain('z-lane');
    expect(JSON.stringify(fc.when)).not.toContain('sheltered');
    expect(M7.actors.filter((a) => a.countsAsLoss).map((a) => a.id)).toEqual([
      'household-w',
      'household-b',
      'household-s',
    ]);
  });

  it('puts the what-ifs at N1 `door` and N4 `refuse`, ends them with no grade, and marks the documented options', () => {
    const door = M7.choices[0]!.options.find((o) => o.id === 'door')!;
    expect(door.tone).toBe('dark');
    expect(door.do).toContainEqual({ do: 'endMission', outcome: 'o-wi-door' });
    const refuse = M7.choices[3]!.options.find((o) => o.id === 'refuse')!;
    expect(refuse.do).toContainEqual({ do: 'endMission', outcome: 'o-wi-refuse' });
    expect(M7.outcomes.find((o) => o.id === 'o-wi-door')!.kind).toBe('whatif');
    expect(M7.outcomes.find((o) => o.id === 'o-wi-refuse')!.kind).toBe('whatif');
    expect(M7.choices.map((c) => c.options.filter((o) => o.historical).map((o) => o.id))).toEqual([
      ['excused'],
      ['bar'],
      ['waterhouse'],
      ['oath'],
    ]);
    expect(M7.outcomes.find((o) => o.id === 'o-pass-paper')!.gradeCap).toBe('B');
    expect(M7.outcomes.find((o) => o.id === 'o-pass-late')!.gradeCap).toBe('C');
    for (const node of M7.choices)
      for (const o of node.options) expect(o.label.length).toBeLessThanOrEqual(60);
  });

  it('weighs restraint and the family, not which door: bar and back score the same, the window scores worst', () => {
    const n2 = M7.choices[1]!;
    const w = (id: string) => n2.options.find((o) => o.id === id)!.gradeWeight;
    expect(w('bar')).toBe(w('back'));
    expect(w('speak')).toBeGreaterThan(w('window'));
    expect(w('window')).toBe(-1);
    expect(n2.options.find((o) => o.id === 'window')!.do).toContainEqual({
      do: 'setFlag',
      flag: 'provoked',
      value: true,
    });
  });

  it('opens with a 42 s intro and shows a card before each beat', () => {
    expect(M7.intro.seconds).toBe(42);
    expect(shotSeconds('c-intro')).toBe(42);
    const start = M7.triggers.find((t) => t.id === 'tr-start')!;
    expect(start.do[0]).toMatchObject({ do: 'showCard', seconds: 4 });
    const dusk = M7.triggers.find((t) => t.id === 'tr-dusk')!;
    const kinds = dusk.do.map((a) => a.do);
    expect(kinds.indexOf('showCard')).toBeLessThan(kinds.indexOf('cutscene'));
    const tree = M7.triggers.find((t) => t.id === 'tr-tree')!;
    const treeKinds = tree.do.map((a) => a.do);
    expect(treeKinds.indexOf('showCard')).toBeLessThan(treeKinds.indexOf('enterStage'));
    const card = tree.do.find((a) => a.do === 'showCard');
    expect(card && card.do === 'showCard' ? card.text!.length : 999).toBeLessThanOrEqual(160);
  });

  it('keeps every cutscene dialogue inside its shots and every cue inside its cutscene', () => {
    for (const c of M7.cutscenes) {
      if (c.dialogue) {
        const captions = M7.dialogue[c.dialogue]!.reduce(
          (sum, line) => sum + captionDurationMs(line) / 1000,
          0,
        );
        expect(captions, c.id).toBeLessThanOrEqual(shotSeconds(c.id));
      }
      for (const q of c.cues ?? []) expect(q.at).toBeLessThan(shotSeconds(c.id));
    }
  });

  it('gives every caption a tone, shouted lines a delivery and every option a summary', () => {
    for (const line of lines) expect(line.tone).toBeDefined();
    const shouted = lines.filter((x) => x.delivery === 'shout').map((x) => x.text);
    expect(shouted).toEqual(["This is the King's office. You have no right here!"]);
    for (const node of M7.choices) {
      expect(node.hesitate.summary.length).toBeGreaterThan(0);
      for (const o of node.options) expect(o.summary.length).toBeGreaterThan(0);
    }
    const ids = new Set(M7.actors.map((a) => a.id));
    for (const line of lines)
      if (line.speaker !== 'narrator' && line.speaker !== 'player')
        expect(ids.has(line.speaker), line.speaker).toBe(true);
  });

  it('grades by conduct: objectives, optional and choices only, no time, no kill score', () => {
    expect(M7.grading.metrics.map((m) => [m.metric, m.weight])).toEqual([
      ['objectives', 40],
      ['optional', 20],
      ['choices', 40],
    ]);
    const base: MissionStats = {
      primaryTotal: 4,
      primaryDone: 4,
      optionalTotal: 3,
      optionalDone: 0,
      elapsedSeconds: 660,
      shotsFired: 0,
      shotsHit: 0,
      detections: 0,
      losses: 0,
      choiceWeights: [],
    };
    const run = (s: Partial<MissionStats>, cap?: Parameters<typeof gradeMission>[2]) =>
      gradeMission(M7.grading, { ...base, ...s }, cap);
    expect(run({ optionalDone: 3, choiceWeights: [1, 0.75, 1, 1] })).toEqual({
      score: 98.8,
      grade: 'S',
    });
    expect(run({ optionalDone: 2, choiceWeights: [0.25, 0.75, 0.5, 0.25] }).grade).toBe('A');
    expect(run({ optionalDone: 1, choiceWeights: [0, 0.25, -0.75, 0.25] }, 'C').grade).toBe('C');
    expect(run({ primaryDone: 2, optionalDone: 0, choiceWeights: [-1, -1, -0.75, -1] }).grade).toBe(
      'D',
    );
  });

  it('keeps the History Notes card within 200 words, with limits and https sources', () => {
    const n = M7.historyNotes;
    expect(
      words(n.whatHappened) + n.dramatized.reduce((sum, s) => sum + words(s), 0),
    ).toBeLessThanOrEqual(200);
    expect(n.limits).toHaveLength(12);
    expect(n.sources).toHaveLength(7);
    for (const s of n.sources) expect(s.url).toMatch(/^https:\/\//);
    expect(new Set(n.sources.map((s) => s.url)).size).toBe(n.sources.length);
    expect(n.sources.some((s) => /wikipedia/i.test(s.url))).toBe(false);
    const limits = (n.limits ?? []).join('\n');
    expect(limits).toContain('Founders Online');
    expect(limits).toContain('neither page could be read');
  });

  it('carries no tool or AI name and no design-document wording in any player-visible text', () => {
    for (const [text, path] of visibleText(M7)) {
      expect(text, path).not.toMatch(/\b(claude|anthropic|opengame)\b/i);
      expect(text, path).not.toMatch(/\bAI\b/);
      expect(text, path).not.toMatch(/`|\bsection \d|\bthe sheet\b|\bsearch summar|\bADR\b/i);
    }
  });
});
