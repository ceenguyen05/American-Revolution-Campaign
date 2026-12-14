import { describe, expect, it } from 'vitest';
import * as indexExports from '../../src/missions/data';
import { SLICE_SOUNDS } from '../../src/missions/data/registries';
import { A3_OUTFITS, A3_REGISTRIES, A3_SOUNDS } from '../../src/missions/data/registries-a3';
import { M9 } from '../../src/missions/data/m09-a-teapot-tonight';
import { UNRELEASED_MISSIONS } from '../../src/missions/data/unreleased';
import { captionDurationMs } from '../../src/missions/captions';
import { gradeMission, type MissionStats } from '../../src/missions/grading';
import type { MissionDef } from '../../src/missions/schema';
import { collectScript, validateMission, visibleText } from '../../src/missions/validate';

const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;
const lines = Object.values(M9.dialogue).flat();
const allText = visibleText(M9).map(([t]) => t);
/** Text the player meets in play: captions, cards, choices, outcomes. The History Notes may name what the game leaves out. */
const playText = visibleText(M9)
  .filter(([, p]) => !p.startsWith('historyNotes'))
  .map(([t]) => t);
const shotSeconds = (id: string): number =>
  M9.cutscenes.find((c) => c.id === id)!.shots.reduce((sum, s) => sum + s.seconds, 0);

describe('M9 A Teapot Tonight (mission data)', () => {
  const result = validateMission(M9, A3_REGISTRIES);

  it('has no validator errors and no warnings (every node has a documented option)', () => {
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.warnings).toEqual([]);
  });

  it('matches the script numbers', () => {
    expect(M9.id).toBe('a3-teapot');
    expect(M9.order).toBe(9);
    expect(M9.act).toBe(3);
    expect(M9.targetMinutes).toEqual([12, 15]);
    expect(M9.stages).toHaveLength(1);
    expect(M9.segments!.map((s) => s.id)).toEqual(['seg-messenger']);
    expect(M9.choices.map((c) => c.options.length)).toEqual([3, 3, 4, 3]);
    expect(M9.outcomes).toHaveLength(6);
    expect(M9.outcomes.filter((o) => o.kind === 'pass')).toHaveLength(3);
    expect(M9.outcomes.filter((o) => o.kind === 'fail')).toHaveLength(2);
    expect(M9.outcomes.filter((o) => o.kind === 'whatif')).toHaveLength(1);
    expect(M9.objectives.filter((o) => o.kind === 'primary')).toHaveLength(3);
    expect(M9.objectives.filter((o) => o.kind === 'optional')).toHaveLength(4);
    expect(M9.failConditions).toHaveLength(2);
    expect(M9.checkpoints).toHaveLength(4);
    expect(M9.cutscenes.map((c) => c.id)).toEqual(['c-intro', 'c-oldsouth', 'c-end', 'c-nations']);
  });

  it('uses the S6b crop for the letter and the S6c crop for the wharf, each within its budget', () => {
    expect(M9.map.pack).toBe('set-04-boston');
    expect(M9.map.terrain).toBe('set-04-boston-m2');
    expect(M9.map.sizeMeters).toEqual([900, 600]);
    const wharf = M9.stages![0]!;
    expect(wharf.map.pack).toBe('set-04-boston');
    expect(wharf.map.terrain).toBe('set-04-boston-m3');
    const [w, h] = wharf.map.sizeMeters;
    expect((w * h) / 1e6).toBeLessThanOrEqual(0.5);
    expect(wharf.environment).toMatchObject({ weather: 'rain', season: 'winter' });
    expect(wharf.card!.date.label).toBe('December 16, 1773, a quarter to six');
    expect(M9.environment.season).toBe('spring');
  });

  it('plays a free Black messenger, then a tradesman in the party, and nobody carries a weapon', () => {
    const messenger = M9.segments![0]!.role;
    expect(messenger.historicalFigure).toBeUndefined();
    expect(messenger.sex).toBe('choice');
    expect(M9.role.historicalFigure).toBeUndefined();
    expect(M9.role.title).toContain('shipwright');
    for (const role of [M9.role, messenger]) {
      expect(role.loadout).toEqual([]);
      expect(role.rounds).toBeUndefined();
      expect(role.side).toBe('civilian');
    }
    const { actions } = collectScript(M9);
    expect(actions.some(([a]) => a.do === 'weaponLock' || a.do === 'setAlertness')).toBe(false);
    expect(actions.flatMap(([a]) => (a.do === 'switchRole' ? [a.segment] : []))).toEqual([
      'seg-messenger',
      'main',
    ]);
    expect(A3_OUTFITS).toContain(M9.role.outfit);
  });

  it('is registered for tests and the pending list, not exported to the app (ADR 0014)', () => {
    expect(UNRELEASED_MISSIONS.map((m) => m.id)).toContain('a3-teapot');
    const exported = Object.values(indexExports).filter(
      (x): x is MissionDef => typeof x === 'object' && x !== null && 'historyNotes' in x,
    );
    expect(exported.map((m) => m.id)).not.toContain(M9.id);
  });

  it('adds its names beside the slice lists and never inside them', () => {
    for (const id of A3_SOUNDS) expect(SLICE_SOUNDS as readonly string[]).not.toContain(id);
    for (const id of [
      'snd-rain-street',
      'snd-ship-creak',
      'snd-chest-break',
      'snd-tea-splash',
      'snd-lock-break',
    ])
      expect(A3_SOUNDS as readonly string[]).toContain(id);
    expect(A3_REGISTRIES.characters).toContain('tea-party-man');
    expect(A3_REGISTRIES.outfits).toContain('tea-party-disguise');
  });

  describe('Native content, the petitioners and sourced wording (ADR 0022, D-49)', () => {
    it("has no Native actor, group, role or camp; the disguise is a colonists' costume", () => {
      const cast = [...M9.actors, ...M9.groups];
      expect(cast.filter((x) => x.side === 'native')).toEqual([]);
      expect(cast.filter((x) => x.camp !== undefined)).toEqual([]);
      for (const r of [M9.role, M9.segments![0]!.role]) expect(r.side).not.toBe('native');
      const text = playText.join('\n');
      expect(text).not.toMatch(/\bfeathers?\b|headdress|war ?paint|\bsavages?\b|\bwarriors?\b/i);
      const costume = M9.historyNotes.limits!.join('\n');
      expect(costume).toContain('never makes it a Native role');
    });

    it('closes with the present-tense nations card in every ending, after the end cutscene', () => {
      const ends = M9.triggers.filter((t) => t.id.startsWith('tr-end-'));
      expect(ends).toHaveLength(3);
      for (const t of ends) {
        const kinds = t.do.map((a) => (a.do === 'cutscene' ? a.cutscene : a.do));
        expect(kinds.indexOf('c-end')).toBeLessThan(kinds.indexOf('c-nations'));
        expect(kinds.indexOf('c-nations')).toBeLessThan(kinds.indexOf('endMission'));
      }
      const card = M9.dialogue['d-nations']!.map((x) => x.text).join('\n');
      for (const name of [
        "Kanien'kehá:ka",
        'Saint Regis Mohawk Tribe',
        'Mohawk Council of Kahnawà:ke',
        'Oneida Indian Nation',
        'Onondaga Nation',
        'Absentee-Shawnee Tribe',
      ])
        expect(card, name).toContain(name);
      expect(card).toContain('No source opened puts a Native person at Old South');
      expect(card).toContain('are present today');
      expect(M9.dialogue['d-nations']!.every((x) => x.speaker === 'narrator')).toBe(true);
    });

    it('gives the petitioners no invented words: they are named and quoted in narrator lines only', () => {
      const seg = M9.dialogue['d-seg-start']!;
      expect(seg[0]!.text).toContain(
        'Peter Bestes, Sambo Freeman, Felix Holbrook and Chester Joie',
      );
      expect(seg[1]!.text).toContain(
        'The divine spirit of freedom, seems to fire every humane breast on this continent',
      );
      expect(seg.every((x) => x.speaker === 'narrator')).toBe(true);
      const ids = M9.actors.map((a) => a.id).join(' ');
      expect(ids).not.toMatch(/bestes|freeman|holbrook|joie|prince|dexter/i);
      expect(M9.actors.filter((a) => a.historicalFigure !== undefined)).toEqual([]);
      // Prince and Dexter appear in narrator captions only.
      const hits = lines.filter((x) => /Prince|Dexter/.test(x.text));
      expect(hits).toHaveLength(2);
      for (const h of hits) expect(h.speaker).toBe('narrator');
      expect(M9.dialogue['d-delivered']!.some((x) => /You are not Prince/.test(x.text))).toBe(true);
    });

    it("never gives a slogan beyond the Park Service's cry, and labels Samuel Adams's line as tradition", () => {
      const shouted = lines.filter((x) => x.delivery === 'shout');
      expect(shouted.map((x) => x.text)).toEqual(['Boston Harbor, a teapot tonight!']);
      expect(shouted[0]!.attested!.url).toContain('nps.gov');
      const at = lines.findIndex((x) => /This meeting can do nothing further/.test(x.text));
      const adams = lines[at]!;
      expect(adams.speaker).toBe('narrator');
      // The caption splitter puts the note on the tradition in the line after the quotation.
      const note = lines[at + 1]!.text;
      expect(note).toContain('takes it as tradition');
      expect(note).toContain('no contemporary record');
    });

    it('attests wording with a source that is in the History Notes, and invents nothing else as attested', () => {
      const attested = lines.filter((x) => x.attested);
      const sourceUrls = new Set(M9.historyNotes.sources.map((s) => s.url));
      for (const x of attested) expect(sourceUrls.has(x.attested!.url), x.text).toBe(true);
      const quoted = attested.map((x) => x.text).join('\n');
      for (const q of [
        'concealing their identities with cloaks and soot for their faces',
        'Nearly 5,000 people, a third of Boston',
        'through the freezing December rain',
        'no resistance from the ships',
        'A single lock has been accidentally broken during the action',
        'the stillest night ensued that Boston had enjoyed for many months',
        'called out of the Council Chamber, and very politely presented with the pamphlet by Newton',
        'coerced the Oneidas into ceding a section of their territory, including lands encompassing Oriska',
        'a line the Haudenosaunee assert is the final line',
        'violates the 1768 Treaty of Fort Stanwix',
        'did not recognize the authority of the Six Nations to cede the territory',
        'there are three federally-recognized tribes of the Shawnee People',
      ]) {
        expect(quoted, q).toContain(q);
      }
      for (const x of lines)
        if (x.speaker !== 'narrator' && x.speaker !== 'player')
          expect(x.attested, x.text).toBeUndefined();
      // Only the one cry carries a player attestation.
      expect(lines.filter((x) => x.speaker === 'player' && x.attested)).toHaveLength(1);
    });

    it('puts no Black person and no Native person at Old South or the wharf, and says so', () => {
      const notes = M9.historyNotes.dramatized.join('\n');
      expect(notes).toContain('No source places a Black Bostonian at Old South or the wharf');
      expect(notes).toContain('none places a Native person there');
    });
  });

  it('puts the what-if at N2 `warn` and the cargo fail at N3 `smash`; every node has a documented option', () => {
    const warn = M9.choices[1]!.options.find((o) => o.id === 'warn')!;
    expect(warn.tone).toBe('dark');
    expect(warn.do).toContainEqual({ do: 'endMission', outcome: 'o-wi-warn' });
    expect(M9.outcomes.find((o) => o.id === 'o-wi-warn')!.kind).toBe('whatif');
    const smash = M9.choices[2]!.options.find((o) => o.id === 'smash')!;
    expect(smash.do).toContainEqual({ do: 'setFlag', flag: 'damaged', value: true });
    const fc = M9.failConditions.find((f) => f.id === 'fc-cargo')!;
    expect(fc.outcome).toBe('o-fail-cargo');
    expect(JSON.stringify(fc.when)).toContain('"flag":"damaged"');
    expect(M9.choices.map((c) => c.options.filter((o) => o.historical).map((o) => o.id))).toEqual([
      ['deliver'],
      ['cry'],
      ['tell'],
      ['report'],
    ]);
    expect(M9.outcomes.find((o) => o.id === 'o-pass-printer')!.gradeCap).toBe('B');
    expect(M9.outcomes.find((o) => o.id === 'o-pass-held')!.gradeCap).toBe('C');
    for (const node of M9.choices)
      for (const o of node.options) expect(o.label.length).toBeLessThanOrEqual(60);
  });

  it("keeps the naming rule a game rule: the customs watcher spots, and the data says it is the game's", () => {
    const fc = M9.failConditions.find((f) => f.id === 'fc-named')!;
    expect(fc.outcome).toBe('o-fail-named');
    const json = JSON.stringify(fc.when);
    expect(json).toContain('"kind":"spotted"');
    expect(json).toContain('customs-man');
    expect(M9.actors.find((a) => a.id === 'customs-man')!.side).toBe('loyalist');
    expect(M9.historyNotes.limits!.join('\n')).toContain('A game rule');
    expect(fc.message).toContain('No source says');
  });

  it('weighs the letter and the lock: deliver and report score best, hold and silence worst', () => {
    const w = (n: number, id: string) =>
      M9.choices[n]!.options.find((o) => o.id === id)!.gradeWeight;
    expect(w(0, 'deliver')).toBe(1);
    expect(w(0, 'deliver')).toBeGreaterThan(w(0, 'printer'));
    expect(w(0, 'hold')).toBe(-1);
    expect(w(2, 'tell')).toBe(1);
    expect(w(2, 'boy')).toBe(1);
    expect(w(2, 'pocket')).toBeLessThan(0);
    expect(w(3, 'report')).toBe(1);
    expect(w(3, 'silent')).toBeLessThan(0);
    const obj = (id: string) => M9.objectives.find((o) => o.id === id)!;
    expect(JSON.stringify(obj('o-letter').failWhen)).toContain('"flag":"held"');
  });

  it('opens with a 36 s intro on a segment, and the wharf follows stage then role then cutscene', () => {
    expect(M9.intro.seconds).toBe(36);
    expect(shotSeconds('c-intro')).toBe(36);
    const start = M9.triggers.find((t) => t.id === 'tr-start')!;
    expect(start.do[0]).toEqual({ do: 'switchRole', segment: 'seg-messenger' });
    const wharf = M9.triggers.find((t) => t.id === 'tr-wharf')!;
    const kinds = wharf.do.map((a) => (a.do === 'cutscene' ? a.cutscene : a.do));
    expect(kinds.indexOf('enterStage')).toBeLessThan(kinds.indexOf('switchRole'));
    expect(kinds.indexOf('switchRole')).toBeLessThan(kinds.indexOf('c-oldsouth'));
  });

  it('keeps every cutscene dialogue inside its shots and every cue inside its cutscene', () => {
    for (const c of M9.cutscenes) {
      if (c.dialogue) {
        const captions = M9.dialogue[c.dialogue]!.reduce(
          (sum, line) => sum + captionDurationMs(line) / 1000,
          0,
        );
        expect(captions, c.id).toBeLessThanOrEqual(shotSeconds(c.id));
      }
      for (const q of c.cues ?? []) expect(q.at).toBeLessThan(shotSeconds(c.id));
    }
  });

  it('gives every caption a tone and every option a summary, and every speaker is on the cast', () => {
    for (const line of lines) expect(line.tone).toBeDefined();
    for (const node of M9.choices) {
      expect(node.hesitate.summary.length).toBeGreaterThan(0);
      for (const o of node.options) expect(o.summary.length).toBeGreaterThan(0);
    }
    const ids = new Set(M9.actors.map((a) => a.id));
    for (const line of lines)
      if (line.speaker !== 'narrator' && line.speaker !== 'player')
        expect(ids.has(line.speaker), line.speaker).toBe(true);
  });

  it('grades by conduct: objectives, optional and choices only, no time, no kill score', () => {
    expect(M9.grading.metrics.map((m) => [m.metric, m.weight])).toEqual([
      ['objectives', 40],
      ['optional', 20],
      ['choices', 40],
    ]);
    const base: MissionStats = {
      primaryTotal: 3,
      primaryDone: 3,
      optionalTotal: 4,
      optionalDone: 0,
      elapsedSeconds: 780,
      shotsFired: 0,
      shotsHit: 0,
      detections: 0,
      losses: 0,
      choiceWeights: [],
    };
    const run = (s: Partial<MissionStats>, cap?: Parameters<typeof gradeMission>[2]) =>
      gradeMission(M9.grading, { ...base, ...s }, cap);
    expect(run({ optionalDone: 4, choiceWeights: [1, 0.25, 1, 1] }).grade).toBe('S');
    expect(run({ optionalDone: 2, choiceWeights: [0.25, 0.25, 0.25, 0.25] }, 'B').grade).toMatch(
      /[AB]/,
    );
    expect(run({ optionalDone: 1, choiceWeights: [-1, 0, 0, -0.75] }, 'C').grade).toBe('C');
    expect(
      run({ primaryDone: 1, optionalDone: 0, choiceWeights: [-1, -0.25, -1, -0.75] }).grade,
    ).toBe('D');
  });

  it('keeps the History Notes card within 200 words, with limits and https sources', () => {
    const n = M9.historyNotes;
    expect(
      words(n.whatHappened) + n.dramatized.reduce((sum, s) => sum + words(s), 0),
    ).toBeLessThanOrEqual(200);
    expect(n.limits).toHaveLength(14);
    expect(n.sources).toHaveLength(12);
    for (const s of n.sources) expect(s.url).toMatch(/^https:\/\//);
    expect(new Set(n.sources.map((s) => s.url)).size).toBe(n.sources.length);
    expect(n.sources.some((s) => /wikipedia/i.test(s.url))).toBe(false);
    const limits = (n.limits ?? []).join('\n');
    expect(limits).toContain('The wharf. Its exact site is disputed');
    expect(limits).toContain('The land line (Tier B)');
    expect(limits).toContain('No nation was contacted and none reviewed this card');
  });

  it('carries no tool or AI name and no design-document wording in any player-visible text', () => {
    for (const [text, path] of visibleText(M9)) {
      expect(text, path).not.toMatch(/\b(claude|anthropic|opengame)\b/i);
      expect(text, path).not.toMatch(/\bAI\b/);
      expect(text, path).not.toMatch(/`|\bsection \d|\bthe sheet\b|\bsearch summar|\bADR\b/i);
    }
    expect(allText.length).toBeGreaterThan(0);
  });
});
