import { describe, expect, it } from 'vitest';
import * as indexExports from '../../src/missions/data';
import { SLICE_SOUNDS } from '../../src/missions/data/registries';
import { A6_REGISTRIES, A6_SOUNDS } from '../../src/missions/data/registries-a6';
import { M24 } from '../../src/missions/data/m24-evacuation-day';
import { UNRELEASED_MISSIONS } from '../../src/missions/data/unreleased';
import { captionDurationMs } from '../../src/missions/captions';
import { gradeMission, type MissionStats } from '../../src/missions/grading';
import type { MissionDef } from '../../src/missions/schema';
import { collectScript, validateMission, visibleText } from '../../src/missions/validate';

const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;
const lines = Object.values(M24.dialogue).flat();
const allText = visibleText(M24).map(([t]) => t);

describe('M24 Evacuation Day (mission data)', () => {
  const result = validateMission(M24, A6_REGISTRIES);

  it('has no validator errors', () => {
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('has only the accepted validator warnings', () => {
    const accepted: string[] = [
      // ADR 0017 D-36: the woman with a bundle is dramatized, not sourced, so no option at N2
      // is `historical`. The History Notes say so.
      'choices[1]: no option is marked historical',
    ];
    expect(result.warnings.map((w) => `${w.path}: ${w.message}`)).toEqual(accepted);
  });

  it('matches the script numbers', () => {
    expect(M24.id).toBe('a6-evacuation');
    expect(M24.order).toBe(24);
    expect(M24.act).toBe(6);
    expect(M24.targetMinutes).toEqual([10, 14]);
    expect(M24.stages).toBeUndefined();
    expect(M24.segments).toHaveLength(1);
    expect(M24.choices.map((c) => c.options.length)).toEqual([3, 3, 3]);
    expect(M24.outcomes).toHaveLength(5);
    expect(M24.outcomes.filter((o) => o.kind === 'pass')).toHaveLength(1);
    expect(M24.outcomes.filter((o) => o.kind === 'fail')).toHaveLength(3);
    expect(M24.outcomes.filter((o) => o.kind === 'whatif')).toHaveLength(1);
    expect(M24.objectives.filter((o) => o.kind === 'primary')).toHaveLength(5);
    expect(M24.objectives.filter((o) => o.kind === 'optional')).toHaveLength(3);
    expect(M24.failConditions).toHaveLength(3);
    expect(M24.checkpoints).toHaveLength(5);
    expect(M24.cutscenes).toHaveLength(10);
    expect(Object.keys(M24.dialogue)).toHaveLength(36);
    expect(lines).toHaveLength(85);
    expect(M24.actors).toHaveLength(17);
    expect(M24.groups).toHaveLength(11);
  });

  it('names the set pack, the crop and the 0.55 km2 window (S-50)', () => {
    expect(M24.map.pack).toBe('set-06-new-york');
    expect(M24.map.terrain).toBe('set-06-new-york-m2');
    expect(M24.map.sizeMeters[0] * M24.map.sizeMeters[1]).toBe(550_000);
  });

  it('is playable only as written: a light infantry private, then a free boatman, no rounds', () => {
    expect(M24.role.sex).toBe('male');
    expect(M24.role.side).toBe('patriot');
    expect(M24.role.rounds).toBe(0);
    const seg = M24.segments![0]!;
    expect(seg.role.rounds).toBe(0);
    expect(seg.role.side).toBe('loyalist');
    expect(seg.card.date.label).toBe('Late November 1783');
    const conditions = collectScript(M24).conditions.map(([c]) => c.kind);
    expect(conditions).not.toContain('playerFired');
    expect(conditions).not.toContain('ammoAtMost');
    expect(conditions).not.toContain('playerDead');
  });

  it('is registered for tests and the pending list, not exported to the app (ADR 0014)', () => {
    expect(UNRELEASED_MISSIONS.map((m) => m.id)).toContain('a6-evacuation');
    const exported = Object.values(indexExports).filter(
      (x): x is MissionDef => typeof x === 'object' && x !== null && 'historyNotes' in x,
    );
    expect(exported.map((m) => m.id)).not.toContain(M24.id);
  });

  it('adds its names beside the slice lists and never inside them', () => {
    for (const id of A6_SOUNDS) expect(SLICE_SOUNDS as readonly string[]).not.toContain(id);
    expect(A6_REGISTRIES.sounds).toContain('snd-guns-thirteen');
    expect(A6_REGISTRIES.characters).toContain('continental-private');
    expect(A6_REGISTRIES.sounds).toContain('snd-drum-muster');
  });

  describe('Native content (ADR 0022, Tier A)', () => {
    it('has no Native actor, group, role or camp', () => {
      const cast = [...M24.actors, ...M24.groups];
      expect(cast.filter((x) => x.side === 'native')).toEqual([]);
      expect(cast.filter((x) => x.camp !== undefined)).toEqual([]);
      expect(M24.role.side).not.toBe('native');
      expect(M24.segments!.every((s) => s.role.side !== 'native')).toBe(true);
    });

    it('prints no language-form self-name and no loaded word', () => {
      const text = allText.join('\n');
      for (const name of ['Lunaapeew', 'Eelünaapéewi', 'Onyota', 'Kanien', 'Skaru'])
        expect(text).not.toContain(name);
      expect(text).not.toMatch(/\bwarriors?\b/i);
      expect(text).not.toMatch(/\bTories\b/);
      // "Indians" only inside a nation's own official name.
      const stripped = text
        .replace(/Delaware Tribe of Indians/g, '')
        .replace(/Oneida Indian Nation/g, '');
      expect(stripped).not.toMatch(/\bIndians?\b/);
    });

    it('says nothing a source does not: no "fought on both sides", no "illegal", no invitation claim', () => {
      // The History Notes limits explain why the words are left out, so they may name them.
      const text = visibleText(M24)
        .filter(([, p]) => !p.startsWith('historyNotes.limits'))
        .map(([t]) => t)
        .join('\n');
      expect(text).not.toMatch(/illegal/i);
      expect(text).not.toMatch(/fought on both sides/i);
      // The only mention of an invitation is the sentence that says the game does not make it.
      const invited = allText.filter((t) => /invited/i.test(t));
      expect(invited).toHaveLength(1);
      expect(invited[0]).toMatch(/The game does not say that no Native nation was invited/);
    });

    it('never claims a nation reviewed anything: the one mention is a denial', () => {
      const hits = visibleText(M24).filter(([t]) => /review|approv|endors|consult/i.test(t));
      expect(hits.map(([, p]) => p)).toEqual(['historyNotes.limits[18]']);
      expect(hits[0]![0]).toMatch(/none of the nations was contacted or reviewed the cards/);
    });

    it('keeps the three Tier A cutscenes narrator-only and quoting the nations or the Park Service', () => {
      for (const id of ['d-gnaden', 'd-paris', 'd-land']) {
        const speakers = new Set(M24.dialogue[id]!.map((x) => x.speaker));
        expect([...speakers]).toEqual(['narrator']);
      }
      const gnaden = M24.dialogue['d-gnaden']!;
      expect(gnaden[0]!.text).toContain('slaughtered 96 Lenape elders, men, women, children');
      expect(gnaden[1]!.text).toContain("This is the Delaware Nation's account.");
      expect(M24.dialogue['d-paris']![1]!.text).toContain('No Native nation signed it.');
      expect(M24.dialogue['d-paris']![1]!.text).toContain(
        'neither the English nor the Americans had made provisions for their Six Nations allies.',
      );
      // Each attributed line carries its source, and every source is in the History Notes.
      const sourceUrls = new Set(M24.historyNotes.sources.map((s) => s.url));
      for (const id of ['d-gnaden', 'd-paris', 'd-land'])
        for (const line of M24.dialogue[id]!)
          if (line.attested) expect(sourceUrls.has(line.attested.url), line.text).toBe(true);
    });

    it('ends on the land card, so the last words are the nations’ own', () => {
      const epilogue = M24.triggers.find((t) => t.id === 'tr-epilogue')!;
      const order = epilogue.do.flatMap((a) =>
        a.do === 'cutscene' ? [a.cutscene] : a.do === 'endMission' ? ['END'] : [],
      );
      expect(order).toEqual([
        'c-nova',
        'c-gnaden',
        'c-newburgh',
        'c-paris',
        'c-fraunces',
        'c-annapolis',
        'c-land',
        'END',
      ]);
    });

    it('rechecks the Moraviantown gloss: "Ontario" is a geographic note, said so in the limits', () => {
      const gnaden3 = M24.dialogue['d-gnaden']![2]!.text;
      expect(gnaden3).toContain('Delaware Nation at Moraviantown (Ontario)');
      const note = M24.historyNotes.limits!.find((t) => t.startsWith('The Native content'))!;
      expect(note).toMatch(/does not print the province, so "Ontario" is a geographic note/);
    });
  });

  it('gives no real person a line', () => {
    const real = new Set(['knox', 'washington', 'clinton', 'suite-1', 'suite-2']);
    for (const line of lines) expect(real.has(line.speaker), line.text).toBe(false);
    for (const id of real) expect(M24.actors.find((a) => a.id === id)!.essential).toBe(true);
    expect(M24.actors.find((a) => a.id === 'washington')!.historicalFigure).toBe(
      'washington-george',
    );
  });

  it('keeps every spoken caption by a named composite in the cast and every quoted source in the notes', () => {
    const ids = new Set(M24.actors.map((a) => a.id));
    for (const line of lines)
      if (line.speaker !== 'narrator' && line.speaker !== 'player')
        expect(ids.has(line.speaker), line.speaker).toBe(true);
    const sourceUrls = new Set(M24.historyNotes.sources.map((s) => s.url));
    for (const line of lines)
      if (line.attested) expect(sourceUrls.has(line.attested.url), line.text).toBe(true);
    expect(lines.filter((x) => x.attested)).toHaveLength(20);
  });

  it('keeps the Black Loyalist segment free of the Book’s labels and of bondage', () => {
    const text = allText.join('\n');
    // The labels appear only in the History Notes limit that explains why they are left out.
    const outside = visibleText(M24)
      .filter(([, p]) => p !== 'historyNotes.limits[6]')
      .map(([t]) => t)
      .join('\n');
    expect(outside).not.toMatch(/\bwench\b|\bfellow\b/i);
    expect(text).not.toMatch(/\bslaves\b/i);
    expect(M24.dialogue['d-entered']![0]!.text).toContain('Left his owner in 1776');
    expect(M24.failConditions.every((f) => !/bondage|owner/i.test(f.message))).toBe(true);
  });

  it('makes N1 `crowd` and `kin` deadlines: 45 s and 50 s timers that fail the mission', () => {
    const { actions } = collectScript(M24);
    const timers = Object.fromEntries(
      actions.flatMap(([a]) => (a.do === 'startTimer' ? [[a.timer, a.seconds]] : [])),
    );
    expect(timers['t-crowd']).toBe(45);
    expect(timers['t-kin']).toBe(50);
    expect(timers['t-ship']).toBe(240);
    expect(M24.failConditions.map((f) => [f.id, f.outcome])).toEqual([
      ['fc-crush', 'o-fail-crush'],
      ['fc-arrest', 'o-fail-arrest'],
      ['fc-missed', 'o-fail-missed'],
    ]);
    const n1 = M24.choices[0]!;
    expect(n1.options.map((o) => o.id)).toEqual(['step', 'crowd', 'kin']);
    expect(n1.options.map((o) => o.gradeWeight)).toEqual([1, 0, -0.25]);
  });

  it('keeps `witness` a walk and `o-vouch` an optional objective (not an option)', () => {
    const n3 = M24.choices[2]!;
    expect(n3.options.map((o) => o.id)).toEqual(['record', 'witness', 'other']);
    expect(n3.options.map((o) => o.gradeWeight)).toEqual([1, 0, -0.25]);
    expect(M24.objectives.find((o) => o.id === 'o-vouch')!.kind).toBe('optional');
  });

  it('puts the what-if at N2 `place` and ends it with no grade', () => {
    const place = M24.choices[1]!.options.find((o) => o.id === 'place')!;
    expect(place.tone).toBe('dark');
    expect(place.historical).toBeUndefined();
    expect(place.do).toContainEqual({ do: 'endMission', outcome: 'o-wi-place' });
    expect(M24.outcomes.find((o) => o.id === 'o-wi-place')!.kind).toBe('whatif');
  });

  it('opens the epilogue with five date cards of 4 s and an empty line (S-32)', () => {
    const cards = collectScript(M24).actions.flatMap(([a]) => (a.do === 'showCard' ? [a] : []));
    expect(cards.map((c) => c.card.date.start)).toEqual([
      '1782-03-08',
      '1783-03-15',
      '1783-09-03',
      '1783-12-04',
      '1783-12-23',
    ]);
    expect(cards.map((c) => c.card.place.name)).toEqual([
      'Gnadenhutten, Ohio',
      'Newburgh, New York',
      'Paris, France',
      'Fraunces Tavern, New York',
      'The State House, Annapolis, Maryland',
    ]);
    for (const c of cards) {
      expect(c.seconds).toBe(4);
      expect(c.text).toBeUndefined();
    }
  });

  it('puts the cutscene sounds in cues inside the shots (S-52)', () => {
    const cutscene = (id: string) => M24.cutscenes.find((c) => c.id === id)!;
    const length = (id: string) => cutscene(id).shots.reduce((sum, s) => sum + s.seconds, 0);
    expect(cutscene('c-colors').cues?.map((q) => q.sound)).toEqual([
      'snd-guns-thirteen',
      'snd-oars-water',
    ]);
    for (const c of M24.cutscenes)
      for (const q of c.cues ?? []) {
        expect(q.at).toBeGreaterThanOrEqual(0);
        expect(q.at).toBeLessThan(length(c.id));
      }
    const colors = M24.triggers.find((t) => t.id === 'tr-colors')!;
    expect(colors.do.some((a) => a.do === 'playSound' && a.sound === 'snd-guns-thirteen')).toBe(
      false,
    );
  });

  it('keeps every cutscene dialogue inside its shots, and the Tier A cutscenes figure-free', () => {
    for (const c of M24.cutscenes) {
      if (!c.dialogue) continue;
      const shots = c.shots.reduce((sum, s) => sum + s.seconds, 0);
      const captions = M24.dialogue[c.dialogue]!.reduce(
        (sum, line) => sum + captionDurationMs(line) / 1000,
        0,
      );
      expect(captions, c.id).toBeLessThanOrEqual(shots);
    }
    const intro = M24.cutscenes.find((c) => c.id === 'c-intro')!;
    expect(M24.intro.seconds).toBe(intro.shots.reduce((sum, s) => sum + s.seconds, 0));
    expect(M24.intro.seconds).toBe(46);
    const length = (id: string) =>
      M24.cutscenes.find((c) => c.id === id)!.shots.reduce((sum, s) => sum + s.seconds, 0);
    expect([length('c-gnaden'), length('c-paris'), length('c-land')]).toEqual([34, 21, 77]);
  });

  it('gives every caption a tone, every `to` a listener and every option a summary', () => {
    for (const line of lines) expect(line.tone).toBeDefined();
    for (const node of M24.choices) {
      expect(node.hesitate.summary.length).toBeGreaterThan(0);
      for (const o of node.options) expect(o.summary.length).toBeGreaterThan(0);
    }
    expect(lines.filter((x) => x.to !== undefined).length).toBeGreaterThan(30);
  });

  it('keeps grading weights at 100 and card labels at 60 characters or fewer', () => {
    expect(M24.grading.metrics.reduce((sum, m) => sum + m.weight, 0)).toBe(100);
    expect(M24.grading.metrics.map((m) => [m.metric, m.weight])).toEqual([
      ['objectives', 35],
      ['optional', 20],
      ['choices', 45],
    ]);
    for (const node of M24.choices)
      for (const o of node.options) expect(o.label.length).toBeLessThanOrEqual(60);
  });

  it('grades the script worked examples (section 7.2)', () => {
    const base: MissionStats = {
      primaryTotal: 5,
      primaryDone: 5,
      optionalTotal: 3,
      optionalDone: 0,
      elapsedSeconds: 480,
      shotsFired: 0,
      shotsHit: 0,
      detections: 0,
      losses: 0,
      choiceWeights: [],
    };
    const run = (s: Partial<MissionStats>) => gradeMission(M24.grading, { ...base, ...s });
    expect(run({ optionalDone: 3, choiceWeights: [1, 1, 1] })).toEqual({ score: 100, grade: 'S' });
    expect(run({ optionalDone: 2, choiceWeights: [1, 1, 1] }).grade).toBe('S');
    expect(run({ optionalDone: 1, choiceWeights: [1, 1, 1] }).grade).toBe('A');
    expect(run({ optionalDone: 2, choiceWeights: [1, 1, 0] }).grade).toBe('A');
    expect(run({ optionalDone: 1, choiceWeights: [0, 0, 0] }).grade).toBe('B');
    expect(run({ choiceWeights: [0, 0, -0.25] }).grade).toBe('C');
    expect(run({ primaryDone: 4, choiceWeights: [-0.25, 0, -0.25] }).grade).toBe('C');
    expect(run({ choiceWeights: [-0.25, -0.25, -0.25] }).grade).toBe('C');
    expect(run({ primaryDone: 3, choiceWeights: [-0.25, -0.25, -0.25] }).grade).toBe('D');
    expect(run({ choiceWeights: [1, 1, 1] }).grade).toBe('A');
  });

  it('keeps the History Notes card within 200 words, with limits and https sources', () => {
    const n = M24.historyNotes;
    expect(
      words(n.whatHappened) + n.dramatized.reduce((sum, s) => sum + words(s), 0),
    ).toBeLessThanOrEqual(200);
    expect(n.limits).toHaveLength(19);
    expect(n.sources).toHaveLength(31);
    for (const s of n.sources) expect(s.url).toMatch(/^https:\/\//);
    expect(new Set(n.sources.map((s) => s.url)).size).toBe(n.sources.length);
  });

  it('carries no tool or AI name and no design-document wording in any player-visible text', () => {
    for (const [text, path] of visibleText(M24)) {
      expect(text, path).not.toMatch(/\b(claude|anthropic|opengame)\b/i);
      expect(text, path).not.toMatch(/\bAI\b/);
      expect(text, path).not.toMatch(/`|\bsection \d|\bthe sheet\b|\bsearch summar|\bADR\b/i);
    }
  });
});
