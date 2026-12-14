import { describe, expect, it } from 'vitest';
import * as indexExports from '../../src/missions/data';
import { SLICE_SOUNDS } from '../../src/missions/data/registries';
import { A3_OUTFITS, A3_REGISTRIES, A3_SOUNDS } from '../../src/missions/data/registries-a3';
import { M8 } from '../../src/missions/data/m08-king-street';
import { UNRELEASED_MISSIONS } from '../../src/missions/data/unreleased';
import { captionDurationMs } from '../../src/missions/captions';
import { gradeMission, type MissionStats } from '../../src/missions/grading';
import type { MissionDef } from '../../src/missions/schema';
import { collectScript, validateMission, visibleText } from '../../src/missions/validate';

const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;
const lines = Object.values(M8.dialogue).flat();
const allText = visibleText(M8).map(([t]) => t);
/** Text the player meets in play: captions, cards, choices, outcomes. The History Notes may name what the game leaves out. */
const playText = visibleText(M8)
  .filter(([, p]) => !p.startsWith('historyNotes'))
  .map(([t]) => t);
const shotSeconds = (id: string): number =>
  M8.cutscenes.find((c) => c.id === id)!.shots.reduce((sum, s) => sum + s.seconds, 0);

describe('M8 King Street (mission data)', () => {
  const result = validateMission(M8, A3_REGISTRIES);

  it('has no validator errors and no warnings (N1 and N4 mark the likeliest reading as historical)', () => {
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    // No source places a bee in Boston and none says what any one person did when the shots came;
    // `pledge` and `run` are the likeliest readings, and the History Notes say so.
    expect(result.warnings).toEqual([]);
    const limits = M8.historyNotes.limits!.join('\n');
    expect(limits).toContain('is the likeliest reading of what a woman of the town might do');
    expect(limits).toContain('is the likeliest reading for a person in front of a volley');
  });

  it('matches the script numbers', () => {
    expect(M8.id).toBe('a3-king-street');
    expect(M8.order).toBe(8);
    expect(M8.act).toBe(3);
    expect(M8.targetMinutes).toEqual([12, 15]);
    expect(M8.stages).toHaveLength(1);
    expect(M8.segments!.map((s) => s.id)).toEqual(['seg-woman', 'seg-prince']);
    expect(M8.choices.map((c) => c.options.length)).toEqual([3, 4, 4, 3, 3]);
    expect(M8.outcomes).toHaveLength(5);
    expect(M8.outcomes.filter((o) => o.kind === 'pass')).toHaveLength(3);
    expect(M8.outcomes.filter((o) => o.kind === 'fail')).toHaveLength(1);
    expect(M8.outcomes.filter((o) => o.kind === 'whatif')).toHaveLength(1);
    expect(M8.objectives.filter((o) => o.kind === 'primary')).toHaveLength(3);
    expect(M8.objectives.filter((o) => o.kind === 'optional')).toHaveLength(4);
    expect(M8.failConditions).toHaveLength(1);
    expect(M8.checkpoints).toHaveLength(6);
    expect(M8.cutscenes).toHaveLength(2);
  });

  it('uses the S6b crop of set 4 for both stages, 0.54 km2 (S-50)', () => {
    expect(M8.map.pack).toBe('set-04-boston');
    expect(M8.map.terrain).toBe('set-04-boston-m2');
    expect(M8.map.sizeMeters).toEqual([900, 600]);
    const trial = M8.stages![0]!;
    expect(trial.map.pack).toBe(M8.map.pack);
    expect(trial.map.terrain).toBe(M8.map.terrain);
    expect(trial.environment).toMatchObject({ season: 'autumn' });
    expect(M8.environment.season).toBe('winter');
    expect(trial.card).toBeUndefined();
  });

  it('plays three people in order: a woman, a sailor, Newton Prince, and nobody carries a weapon', () => {
    expect(M8.role.sex).toBe('male');
    expect(M8.role.historicalFigure).toBeUndefined();
    const woman = M8.segments![0]!.role;
    expect(woman.sex).toBe('female');
    expect(woman.historicalFigure).toBeUndefined();
    const prince = M8.segments![1]!.role;
    expect(prince.historicalFigure).toBe('prince-newton');
    for (const role of [M8.role, woman, prince]) {
      expect(role.loadout).toEqual([]);
      expect(role.rounds).toBeUndefined();
      expect(role.side).toBe('civilian');
    }
    const { actions } = collectScript(M8);
    expect(actions.some(([a]) => a.do === 'weaponLock' || a.do === 'setAlertness')).toBe(false);
    const switches = actions.flatMap(([a]) => (a.do === 'switchRole' ? [a.segment] : []));
    expect(switches).toEqual(['seg-woman', 'main', 'seg-prince']);
    expect(A3_OUTFITS).toContain(woman.outfit);
  });

  it('is registered for tests and the pending list, not exported to the app (ADR 0014)', () => {
    expect(UNRELEASED_MISSIONS.map((m) => m.id)).toContain('a3-king-street');
    const exported = Object.values(indexExports).filter(
      (x): x is MissionDef => typeof x === 'object' && x !== null && 'historyNotes' in x,
    );
    expect(exported.map((m) => m.id)).not.toContain(M8.id);
  });

  it('adds its names beside the slice lists and never inside them', () => {
    for (const id of A3_SOUNDS) expect(SLICE_SOUNDS as readonly string[]).not.toContain(id);
    for (const id of A3_SOUNDS) expect(A3_REGISTRIES.sounds).toContain(id);
    for (const id of [
      'snd-spinning-wheel',
      'snd-snowball-thud',
      'snd-bells-alarm',
      'snd-shots-ragged',
      'snd-courtroom-murmur',
    ])
      expect(A3_SOUNDS as readonly string[]).toContain(id);
    expect(A3_REGISTRIES.outfits).toContain('civilian-gown');
  });

  describe('sourced wording and the neutral-wording rule (ADR 0022)', () => {
    it('has no Native actor, group, role or camp and names no nation', () => {
      const cast = [...M8.actors, ...M8.groups];
      expect(cast.filter((x) => x.side === 'native')).toEqual([]);
      expect(cast.filter((x) => x.camp !== undefined)).toEqual([]);
      const roles = [M8.role, ...M8.segments!.map((s) => s.role)];
      for (const r of roles) expect(r.side).not.toBe('native');
      const text = allText.join('\n');
      // The Park Service's own phrase, "mixed African and Indigenous ancestry", is quoted; no nation is named.
      expect(text).toContain('mixed African and Indigenous ancestry');
      expect(text).not.toMatch(/\bMohawk|\bNatick|\bWampanoag|\bIndians?\b|\bsavages?\b/i);
    });

    it('names Preston, White and Attucks, and gives none of them a line', () => {
      const named = M8.actors.filter((a) => a.historicalFigure !== undefined);
      expect(new Set(named.map((a) => a.historicalFigure))).toEqual(
        new Set(['white-hugh', 'preston-thomas', 'attucks-crispus']),
      );
      for (const id of ['white', 'preston', 'preston-dock', 'attucks'])
        expect(lines.filter((x) => x.speaker === id)).toEqual([]);
      expect(M8.actors.find((a) => a.id === 'attucks')!.side).toBe('civilian');
    });

    it('never says who gave the order to fire: the word is heard once, with no face', () => {
      const play = playText.join('\n');
      expect(play).not.toMatch(/Preston (ordered|commanded|gave the order)/i);
      expect(play).not.toMatch(/the crowd (ordered|commanded)/i);
      const voice = lines.filter((x) => /A voice called/.test(x.text));
      expect(voice).toHaveLength(1);
      expect(voice[0]!.text).toBe('A voice called "fire." Witnesses later disagreed about whose.');
      expect(voice[0]!.speaker).toBe('narrator');
      // No soldier or crowd member speaks the word.
      for (const x of lines) {
        if (x.speaker === 'narrator' || x.attested) continue;
        expect(x.text, x.text).not.toMatch(/\bfire\b(?! first)/i);
      }
    });

    it('keeps Newton Prince to his recorded words: every Prince line is attested and quoted from a source', () => {
      const princeLines = ['d-n5-heard']
        .flatMap((id) => M8.dialogue[id]!)
        .filter((x) => x.speaker === 'player');
      expect(princeLines.map((x) => x.text)).toEqual([
        'I have heard no Orders given to fire, only the people in general cried fire.',
        'People with sticks striking on their guns at the right wing.',
        'Snow balls, flung by some youngsters.',
      ]);
      for (const x of princeLines) expect(x.attested, x.text).toBeDefined();
      // Prince's lines sit in the trial segment's dialogue only; no other player line is attested.
      for (const [id, ls] of Object.entries(M8.dialogue))
        for (const x of ls) if (x.speaker === 'player' && x.attested) expect(id).toBe('d-n5-heard');
      // The `more` and `decline` options give him no invented words.
      for (const id of ['d-n5-more', 'd-n5-decline'])
        expect(M8.dialogue[id]!.every((x) => x.speaker === 'narrator')).toBe(true);
      const hear = M8.dialogue['d-n5-heard']!.find((x) =>
        x.attested?.url.includes('famous-trials'),
      )!;
      expect(hear.text).toContain('Orders given to fire');
    });

    it('attests only narrator lines apart from Prince, with a source that is in the History Notes', () => {
      const attested = lines.filter((x) => x.attested);
      const sourceUrls = new Set(M8.historyNotes.sources.map((s) => s.url));
      for (const x of attested) {
        expect(sourceUrls.has(x.attested!.url), x.text).toBe(true);
        if (x.speaker !== 'narrator') expect(M8.dialogue['d-n5-heard']).toContain(x);
      }
      const quoted = attested.map((x) => x.text).join('\n');
      for (const q of [
        'began by some boys and young fellows throwing snowballs at the sentry',
        'led a small cadre of soldiers to rescue Private White',
        'a sailor of mixed African and Indigenous ancestry',
        'one shot rang out in the night',
        'Damn your bloods fire be the consequences what it will',
        "don't fire, stop your firing",
        'know who gave the word fire',
        'standing in front of the soldiers',
        'a free Black man',
        'damn you why don',
      ]) {
        expect(quoted, q).toContain(q);
      }
      // Invented lines carry no attestation.
      for (const x of lines)
        if (x.speaker !== 'narrator' && x.speaker !== 'player')
          expect(x.attested, x.text).toBeUndefined();
    });

    it("never prints the defense's insult of Adams or any caricature of the dead", () => {
      const text = allText.join('\n');
      expect(text).toContain('motley rabble'); // named in the limits as not used
      expect(playText.join('\n')).not.toMatch(/motley|mulatto|negroes/i);
      expect(playText.join('\n')).not.toMatch(/\bblood\b|\bgore\b|corpse/i);
    });

    it('places the Seider shooting on a card only, with no scene and no gore', () => {
      const seider = M8.triggers
        .find((t) => t.id === 'tr-street')!
        .do.find((a) => a.do === 'showCard');
      expect(seider && seider.do === 'showCard' ? seider.text : '').toContain(
        'Christopher Seider, eleven',
      );
      expect(seider && seider.do === 'showCard' ? seider.text!.length : 999).toBeLessThanOrEqual(
        160,
      );
      expect(playText.filter((t) => /Lillie/.test(t))).toEqual([]);
    });

    it('does not claim a Boston spinning bee and says so on the first caption', () => {
      const first = M8.dialogue['d-bee-start']![0]!;
      expect(first.text).toContain('No source opened places a spinning bee in Boston');
      expect(playText.join('\n')).not.toMatch(/\b300\b|Daughters of Liberty/);
      expect(M8.historyNotes.limits!.join('\n')).toContain('No page opened places a bee in Boston');
    });

    it('says the Park Service counts five dead and the game kills nobody the player can name', () => {
      expect(M8.dialogue['d-after']![0]!.text).toContain('five dead and six wounded');
      const { actions } = collectScript(M8);
      const dead = actions.flatMap(([a]) =>
        a.do === 'casualty' && a.state === 'dead' ? [[a.target, a.count ?? 1]] : [],
      );
      expect(dead).toEqual([
        ['attucks', 1],
        ['g-crowd', 2],
      ]);
    });
  });

  it('keeps the struck rule live: fc-struck reads the zone and the duck and shield flags', () => {
    const fc = M8.failConditions[0]!;
    expect(fc.outcome).toBe('o-fail-struck');
    const json = JSON.stringify(fc.when);
    for (const part of [
      '"flag":"volley"',
      '"zone":"z-fire"',
      '"flag":"ducked"',
      '"flag":"shielded"',
      '"flag":"aftermath"',
    ])
      expect(json).toContain(part);
    expect(fc.message).toContain('named people');
    expect(M8.outcomes.find((o) => o.id === 'o-fail-struck')!.kind).toBe('fail');
  });

  it('puts the what-if at N3 `strike`, ends it with no grade, and marks the documented options', () => {
    const strike = M8.choices[2]!.options.find((o) => o.id === 'strike')!;
    expect(strike.tone).toBe('dark');
    expect(strike.do).toContainEqual({ do: 'endMission', outcome: 'o-wi-strike' });
    expect(M8.outcomes.find((o) => o.id === 'o-wi-strike')!.kind).toBe('whatif');
    expect(M8.choices.map((c) => c.options.filter((o) => o.historical).map((o) => o.id))).toEqual([
      ['pledge'],
      ['shout', 'snowball'],
      ['push'],
      ['run'],
      ['heard'],
    ]);
    expect(M8.outcomes.find((o) => o.id === 'o-pass-added')!.gradeCap).toBe('B');
    expect(M8.outcomes.find((o) => o.id === 'o-pass-silent')!.gradeCap).toBe('C');
    for (const node of M8.choices)
      for (const o of node.options) expect(o.label.length).toBeLessThanOrEqual(60);
  });

  it('weighs the neighbour and restraint: shield best, snowball and push worst, nothing changes M9', () => {
    const w = (n: number, id: string) =>
      M8.choices[n]!.options.find((o) => o.id === id)!.gradeWeight;
    expect(w(3, 'shield')).toBe(1);
    expect(w(3, 'shield')).toBeGreaterThan(w(3, 'duck'));
    expect(w(1, 'between')).toBeGreaterThan(w(1, 'walk'));
    expect(w(1, 'snowball')).toBeLessThan(0);
    expect(w(2, 'push')).toBe(-1);
    expect(w(2, 'leave')).toBe(1);
    expect(w(4, 'heard')).toBe(1);
    expect(w(4, 'more')).toBeLessThan(w(4, 'decline'));
    // The one who leaves for the watch skips the shot choice and has a timer to reach it.
    const leave = M8.choices[2]!.options.find((o) => o.id === 'leave')!;
    expect(leave.do).toContainEqual({ do: 'startTimer', timer: 't-volley', seconds: 45 });
    const n4 = M8.triggers.find((t) => t.id === 'tr-n4')!;
    expect(JSON.stringify(n4.when)).toContain('"flag":"left"');
  });

  it('opens with a 36 s intro, a card before each beat, and a segment first', () => {
    expect(M8.intro.seconds).toBe(36);
    expect(shotSeconds('c-intro')).toBe(36);
    const start = M8.triggers.find((t) => t.id === 'tr-start')!;
    expect(start.do[0]).toEqual({ do: 'switchRole', segment: 'seg-woman' });
    const street = M8.triggers.find((t) => t.id === 'tr-street')!;
    const kinds = street.do.map((a) => a.do);
    expect(kinds.indexOf('showCard')).toBeLessThan(kinds.indexOf('switchRole'));
    expect(kinds.lastIndexOf('showCard')).toBeGreaterThan(kinds.indexOf('switchRole'));
    const trial = M8.triggers.find((t) => t.id === 'tr-trial')!;
    const tk = trial.do.map((a) => a.do);
    expect(tk.indexOf('enterStage')).toBeLessThan(tk.indexOf('switchRole'));
    expect(M8.segments![1]!.card.date.label).toBe('October 24 to 30, 1770');
  });

  it('keeps every cutscene dialogue inside its shots', () => {
    for (const c of M8.cutscenes) {
      if (c.dialogue) {
        const captions = M8.dialogue[c.dialogue]!.reduce(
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
    expect(shouted.sort()).toEqual(
      ['Down! Get down!', 'You have no business here, soldier! Go back to your barracks!'].sort(),
    );
    for (const node of M8.choices) {
      expect(node.hesitate.summary.length).toBeGreaterThan(0);
      for (const o of node.options) expect(o.summary.length).toBeGreaterThan(0);
    }
    const ids = new Set(M8.actors.map((a) => a.id));
    for (const line of lines)
      if (line.speaker !== 'narrator' && line.speaker !== 'player')
        expect(ids.has(line.speaker), line.speaker).toBe(true);
  });

  it('grades by conduct: objectives, optional and choices only, no time, no kill score', () => {
    expect(M8.grading.metrics.map((m) => [m.metric, m.weight])).toEqual([
      ['objectives', 40],
      ['optional', 20],
      ['choices', 40],
    ]);
    const base: MissionStats = {
      primaryTotal: 3,
      primaryDone: 3,
      optionalTotal: 4,
      optionalDone: 0,
      elapsedSeconds: 840,
      shotsFired: 0,
      shotsHit: 0,
      detections: 0,
      losses: 0,
      choiceWeights: [],
    };
    const run = (s: Partial<MissionStats>, cap?: Parameters<typeof gradeMission>[2]) =>
      gradeMission(M8.grading, { ...base, ...s }, cap);
    expect(run({ optionalDone: 4, choiceWeights: [1, 1, 1, 1, 1] }).grade).toBe('S');
    expect(run({ optionalDone: 2, choiceWeights: [0, 0.75, 0, 0.5, 1] }).grade).toBe('A');
    expect(run({ optionalDone: 1, choiceWeights: [0, 0, 0, 0.5, -0.25] }, 'C').grade).toBe('C');
    expect(
      run({ primaryDone: 1, optionalDone: 0, choiceWeights: [-0.25, -0.75, -1, -0.25, -0.75] })
        .grade,
    ).toBe('D');
  });

  it('keeps the History Notes card within 200 words, with limits and https sources', () => {
    const n = M8.historyNotes;
    expect(
      words(n.whatHappened) + n.dramatized.reduce((sum, s) => sum + words(s), 0),
    ).toBeLessThanOrEqual(200);
    expect(n.limits).toHaveLength(13);
    expect(n.sources).toHaveLength(8);
    for (const s of n.sources) expect(s.url).toMatch(/^https:\/\//);
    expect(new Set(n.sources.map((s) => s.url)).size).toBe(n.sources.length);
    expect(n.sources.some((s) => /wikipedia/i.test(s.url))).toBe(false);
    const limits = (n.limits ?? []).join('\n');
    expect(limits).toContain('The courtroom');
    expect(limits).toContain('No page opened says where the trials were held');
  });

  it('carries no tool or AI name and no design-document wording in any player-visible text', () => {
    for (const [text, path] of visibleText(M8)) {
      expect(text, path).not.toMatch(/\b(claude|anthropic|opengame)\b/i);
      expect(text, path).not.toMatch(/\bAI\b/);
      expect(text, path).not.toMatch(/`|\bsection \d|\bthe sheet\b|\bsearch summar|\bADR\b/i);
    }
  });
});
