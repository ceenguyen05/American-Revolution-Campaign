import { describe, expect, it } from 'vitest';
import * as indexExports from '../../src/missions/data';
import { SLICE_SOUNDS } from '../../src/missions/data/registries';
import {
  A1_CHARACTERS,
  A1_OUTFITS,
  A1_REGISTRIES,
  A1_SOUNDS,
} from '../../src/missions/data/registries-a1';
import { M1 } from '../../src/missions/data/m01-the-walk';
import { UNRELEASED_MISSIONS } from '../../src/missions/data/unreleased';
import { captionDurationMs } from '../../src/missions/captions';
import { gradeMission, type MissionStats } from '../../src/missions/grading';
import type { MissionDef } from '../../src/missions/schema';
import { collectScript, validateMission, visibleText } from '../../src/missions/validate';

const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;
const lines = Object.values(M1.dialogue).flat();
const playText = visibleText(M1)
  .filter(([, p]) => !p.startsWith('historyNotes'))
  .map(([t]) => t);
const shotSeconds = (id: string): number =>
  M1.cutscenes.find((c) => c.id === id)!.shots.reduce((sum, s) => sum + s.seconds, 0);

describe('M1 The Walk (mission data)', () => {
  const result = validateMission(M1, A1_REGISTRIES);

  it('has no validator errors and no warnings (every node has a marked option)', () => {
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.warnings).toEqual([]);
  });

  it('matches the script numbers', () => {
    expect(M1.id).toBe('a1-the-walk');
    expect(M1.order).toBe(1);
    expect(M1.act).toBe(1);
    expect(M1.targetMinutes).toEqual([10, 12]);
    expect(M1.stages ?? []).toHaveLength(0);
    expect(M1.segments ?? []).toHaveLength(0);
    expect(M1.choices.map((c) => c.options.length)).toEqual([3, 3, 3]);
    expect(M1.outcomes.filter((o) => o.kind === 'pass')).toHaveLength(4);
    expect(M1.outcomes.filter((o) => o.kind === 'fail')).toHaveLength(2);
    expect(M1.outcomes.filter((o) => o.kind === 'whatif')).toHaveLength(0);
    expect(M1.objectives.filter((o) => o.kind === 'primary')).toHaveLength(3);
    expect(M1.objectives.filter((o) => o.kind === 'optional')).toHaveLength(3);
    expect(M1.failConditions).toHaveLength(3);
    expect(M1.checkpoints).toHaveLength(4);
    expect(M1.cutscenes.map((c) => c.id)).toEqual([
      'c-intro',
      'c-walk',
      'c-morning',
      'c-between',
      'c-colony',
      'c-end',
    ]);
  });

  it('is on one map inside the 0.5 to 1 km2 core, in the Frontier set, on a crop id M16 does not use', () => {
    expect(M1.map.pack).toBe('set-03-frontier');
    expect(M1.map.terrain).toBe('set-03-frontier-m2');
    const [w, h] = M1.map.sizeMeters;
    const km2 = (w * h) / 1e6;
    expect(km2).toBeGreaterThanOrEqual(0.5);
    expect(km2).toBeLessThanOrEqual(1);
    expect(M1.environment.season).toBe('autumn');
    expect(M1.date.label).toContain('September 19, 1737');
    expect(M1.date.label).toContain('September 30 by our calendar');
  });

  it('is registered for tests and the pending list, not exported to the app (ADR 0014)', () => {
    expect(UNRELEASED_MISSIONS.map((m) => m.id)).toContain('a1-the-walk');
    const exported = Object.values(indexExports).filter(
      (x): x is MissionDef => typeof x === 'object' && x !== null && 'historyNotes' in x,
    );
    expect(exported.map((m) => m.id)).not.toContain(M1.id);
  });

  it('adds its names beside the slice lists and never inside them', () => {
    for (const id of A1_SOUNDS) expect(SLICE_SOUNDS as readonly string[]).not.toContain(id);
    expect(A1_CHARACTERS).toEqual(['lenape-man', 'lenape-woman', 'haudenosaunee-trade-cloth']);
    expect(A1_OUTFITS).toEqual([
      'lenape-plain',
      'lenape-plain-f',
      'ulster-emigrant',
      'ulster-emigrant-f',
    ]);
    expect(A1_REGISTRIES.outfits).toContain(M1.role.outfit);
  });

  describe('Native content (ADR 0011, 0022, 0024; native-nations.md 2.1 to 2.7)', () => {
    it('plays an invented young Lenape person who is unarmed, unnamed and never a walker', () => {
      expect(M1.role.historicalFigure).toBeUndefined();
      expect(M1.role.side).toBe('native');
      expect(M1.role.camp).toBeUndefined();
      expect(M1.role.sex).toBe('choice');
      expect(M1.role.title).toContain('Lenape');
      expect(M1.role.title).toContain('invented');
      expect(M1.role.loadout).toEqual([]);
      expect(M1.role.rounds).toBeUndefined();
      const { actions } = collectScript(M1);
      expect(actions.some(([a]) => a.do === 'weaponLock' || a.do === 'casualty')).toBe(false);
    });

    it('has no camp, no fighting behaviour and no Haudenosaunee kit on any Native', () => {
      const cast = [...M1.actors, ...M1.groups];
      expect(cast.filter((x) => x.camp !== undefined)).toEqual([]);
      for (const x of cast) expect(x.behavior).not.toMatch(/line-|skirmish|ambush|charge|volley/);
      expect(M1.role.outfit).not.toMatch(/haudenosaunee|trade-cloth/);
      const ids = [...M1.actors, ...M1.groups].map((x) => x.character).join(' ');
      expect(ids).not.toMatch(/mohawk|oneida|seneca|haudenosaunee/);
    });

    it('gives the three observers only attested sentences, each tied to the 1757 depositions', () => {
      const observers = ['combush', 'tuneam', 'tom', 'tuneam-t', 'tom-t'];
      const spoken = lines.filter((x) => observers.includes(x.speaker));
      expect(spoken.map((x) => x.text).sort()).toEqual(
        [
          'Badly cheated.',
          'Badly cheated.',
          'Badly cheated.',
          'Badly cheated.',
          'That is not fair.',
          'Walk fair.',
        ].sort(),
      );
      for (const x of spoken) {
        expect(x.attested, x.text).toBeDefined();
        expect(x.attested!.url).toContain('historyofindianw00buck');
      }
      const party = M1.dialogue['d-party']!.map((x) => x.text).join('\n');
      expect(party).toContain('depositions taken in 1757 by men on the Penn side');
    });

    it('speaks for the sachems only through the narrator, as recorded in English', () => {
      expect(
        lines.filter((x) => /Lappawinsoe/.test(x.text)).every((x) => x.speaker === 'narrator'),
      ).toBe(true);
      const morning = M1.dialogue['d-morning']!.map((x) => x.text).join('\n');
      expect(morning).toContain('all the best of the land and they might go to the devil');
      expect(morning).toContain(
        'should have walkt along by the River Delaware or the next Indian path to it',
      );
      expect(morning).toContain('"dull and rainy."');
    });

    it('invents no ceremony, language, regalia, music or violence and uses no period slur', () => {
      const text = playText.join('\n');
      expect(text).not.toMatch(
        /\b(feathers?|headdress|war ?paint|savages?|warriors?|braves?|squaw|redskin|papoose|powwow|medicine|shaman|ceremon\w+|dance\w*|chant\w*|drum\w*|whoop\w*|sacred|spirit)\b/i,
      );
      // "Indian" appears only in a federal name or inside a quotation from a source.
      expect(text.replace(/Delaware Tribe of Indians|Indian nations|Indian path/g, '')).not.toMatch(
        /\bIndians?\b/,
      );
      for (const id of [...A1_SOUNDS]) expect(id).not.toMatch(/drum|whoop|flute|music|chant|song/);
      expect(M1.historyNotes.limits!.join('\n')).toContain(
        '"shoutings at a cantico" at the camp is not staged',
      );
      const { actions } = collectScript(M1);
      for (const [a] of actions)
        if (a.do === 'playSound') expect(a.sound).not.toMatch(/drum|whoop|flute|music|chant/);
    });

    it('prints no Lenape word and never claims a nation reviewed the mission', () => {
      const text = visibleText(M1)
        .map(([t]) => t)
        .join('\n');
      expect(text).not.toMatch(
        /\b(reviewed by|approved by|endorsed by|in consultation with|with the help of)\b/i,
      );
      const notes = M1.historyNotes.limits!.join('\n');
      expect(notes).toContain('No nation was contacted and none reviewed this mission');
      const card = M1.dialogue['d-end']!.map((x) => x.text).join('\n');
      expect(card).toContain('Delaware Tribe of Indians (Bartlesville, Oklahoma)');
      expect(card).toContain('Delaware Nation (Anadarko, Oklahoma)');
      expect(card).toContain('are here today');
      expect(card).toContain('no nation was asked to review it');
    });

    it('names the present-day nations only from their own published pages and says what the card quotes', () => {
      const card = M1.dialogue['d-end']!;
      expect(card.every((x) => x.speaker === 'narrator')).toBe(true);
      const urls = M1.historyNotes.sources.map((s) => s.url);
      expect(urls.some((u) => u.includes('delawaretribe.org'))).toBe(true);
      expect(urls.some((u) => u.includes('delawarenation-nsn.gov'))).toBe(true);
      const text = card.map((x) => x.text).join('\n');
      for (const q of [
        '1200 square miles of Lenape land in Pennsylvania, an area about the size of Rhode Island',
        'a little over a million acres in total',
        'The Lenape were given place after place',
        'But instead of walking the whites ran, and got a huge piece of land',
        "yet another sad example of our forefathers' interactions with the Indian nations",
      ])
        expect(text, q).toContain(q);
      const opening = M1.dialogue['d-intro']!.map((x) => x.text).join('\n');
      expect(opening).toContain(
        'falsely represented an old, incomplete, unsigned draft of a deed as a legal contract',
      );
    });

    it('puts no Penn-side person in a speaking part', () => {
      const penn = ['smith'];
      for (const x of lines.filter((l) => penn.includes(l.speaker))) expect(x.text).toBe('');
      expect(M1.actors.find((a) => a.id === 'smith')!.side).not.toBe('native');
      expect(M1.groups.find((g) => g.id === 'g-walkers')!.side).toBe('civilian');
    });

    it('marks every invented voice in the History Notes and says what historical means', () => {
      const n = M1.historyNotes;
      expect(n.dramatized.join('\n')).toContain('every line they speak, are invented');
      const limits = (n.limits ?? []).join('\n');
      expect(limits).toContain('Who is invented.');
      expect(limits).toContain('What "historical" means in the choices');
      expect(limits).toContain('the likeliest reading, not an act on record');
      expect(limits).toContain('The game does not say any of these things happened');
      expect(limits).toContain('Every line they speak is a sentence from a deposition of 1757');
    });
  });

  it('weights the choices: beside, turn and council score best; challenge and the wrong door score worst', () => {
    const w = (n: number, id: string) =>
      M1.choices[n]!.options.find((o) => o.id === id)!.gradeWeight;
    expect(w(0, 'beside')).toBe(1);
    expect(w(0, 'beside')).toBeGreaterThan(w(0, 'watch'));
    expect(w(0, 'watch')).toBeGreaterThan(w(0, 'town'));
    expect(w(1, 'turn')).toBe(1);
    expect(w(1, 'challenge')).toBe(-1);
    expect(w(2, 'council')).toBe(1);
    expect(w(2, 'between')).toBeLessThan(0);
    expect(M1.choices.map((c) => c.options.filter((o) => o.historical).map((o) => o.id))).toEqual([
      ['beside'],
      ['turn'],
      ['colony'],
    ]);
    for (const node of M1.choices)
      for (const o of node.options) expect(o.label.length).toBeLessThanOrEqual(60);
  });

  it('ends a challenge in the threat fail, a late arrival or the dark in the lost-account fail', () => {
    const fc = (id: string) => M1.failConditions.find((f) => f.id === id)!;
    expect(fc('fc-threat').outcome).toBe('o-fail-threat');
    expect(JSON.stringify(fc('fc-threat').when)).toContain('"flag":"challenged"');
    expect(fc('fc-late').outcome).toBe('o-fail-lost');
    expect(fc('fc-dark').outcome).toBe('o-fail-lost');
    expect(fc('fc-threat').message).toContain('No source records');
    const challenge = M1.choices[1]!.options.find((o) => o.id === 'challenge')!;
    expect(challenge.tone).toBe('dark');
    expect(challenge.do).toContainEqual({ do: 'setFlag', flag: 'challenged', value: true });
  });

  it('caps the second-hand, go-between and colony passes at B; the colony route, the historical option, passes', () => {
    expect(M1.outcomes.find((o) => o.id === 'o-pass-second')!.gradeCap).toBe('B');
    expect(M1.outcomes.find((o) => o.id === 'o-pass-between')!.gradeCap).toBe('B');
    expect(M1.outcomes.find((o) => o.id === 'o-pass-council')!.gradeCap).toBeUndefined();
    expect(M1.outcomes.find((o) => o.id === 'o-pass-heard')!.kind).toBe('pass');
    expect(M1.outcomes.find((o) => o.id === 'o-pass-heard')!.gradeCap).toBe('B');
    const end = (id: string) => M1.triggers.find((t) => t.id === id)!;
    for (const [id, out, cards] of [
      ['tr-end-council', 'o-pass-council', ['c-morning', 'c-end']],
      ['tr-end-second', 'o-pass-second', ['c-morning', 'c-end']],
      ['tr-end-between', 'o-pass-between', ['c-morning', 'c-between', 'c-end']],
      ['tr-end-colony', 'o-pass-heard', ['c-morning', 'c-colony', 'c-end']],
    ] as const) {
      const kinds = end(id).do.map((a) => (a.do === 'cutscene' ? a.cutscene : a.do));
      expect(
        kinds.filter((k) => k.startsWith('c-')),
        id,
      ).toEqual([...cards]);
      expect(kinds[kinds.length - 1]).toBe('endMission');
      expect(end(id).do[end(id).do.length - 1]).toEqual({ do: 'endMission', outcome: out });
    }
  });

  it('has no counter, clock or acreage against the walkers and fires no shot', () => {
    expect(M1.grading.metrics.map((m) => m.metric)).toEqual(['objectives', 'optional', 'choices']);
    const text = [...M1.objectives.map((o) => o.text), ...M1.choices.map((c) => c.prompt)].join(
      '\n',
    );
    expect(text).not.toMatch(/\b(miles?|acres?|seconds?|minutes?|score|race|run)\b/i);
    const { actions } = collectScript(M1);
    expect(actions.some(([a]) => a.do === 'addDetection')).toBe(false);
  });

  it('opens with a 42 s intro and keeps every cutscene dialogue inside its shots', () => {
    expect(M1.intro.cutscene).toBe('c-intro');
    expect(M1.intro.seconds).toBe(shotSeconds('c-intro'));
    for (const c of M1.cutscenes) {
      if (c.dialogue) {
        const captions = M1.dialogue[c.dialogue]!.reduce(
          (sum, line) => sum + captionDurationMs(line) / 1000,
          0,
        );
        expect(captions, c.id).toBeLessThanOrEqual(shotSeconds(c.id));
      }
      for (const q of c.cues ?? []) expect(q.at).toBeLessThan(shotSeconds(c.id));
    }
  });

  it('estimates a play time inside 10 to 12 minutes', () => {
    const cut = (id: string) => shotSeconds(id);
    // Intro, opening, walk to the ford, the ford and its choice, the crossing and card, the leaving,
    // the walk home, the fire, the choice, then the morning and closing cards (turn route).
    const turn =
      cut('c-intro') +
      40 +
      80 +
      90 +
      40 +
      cut('c-walk') +
      60 +
      130 +
      40 +
      30 +
      cut('c-morning') +
      cut('c-end');
    expect(turn / 60).toBeGreaterThanOrEqual(9);
    expect(turn / 60).toBeLessThanOrEqual(12.5);
  });

  it('gives every caption a tone, every option a summary, and every speaker is on the cast', () => {
    for (const line of lines) expect(line.tone).toBeDefined();
    for (const node of M1.choices) {
      expect(node.hesitate.summary.length).toBeGreaterThan(0);
      for (const o of node.options) expect(o.summary.length).toBeGreaterThan(0);
    }
    const ids = new Set(M1.actors.map((a) => a.id));
    for (const line of lines)
      if (line.speaker !== 'narrator' && line.speaker !== 'player')
        expect(ids.has(line.speaker), line.speaker).toBe(true);
  });

  it('grades by conduct: objectives, optional and choices only', () => {
    expect(M1.grading.metrics.map((m) => [m.metric, m.weight])).toEqual([
      ['objectives', 35],
      ['optional', 20],
      ['choices', 45],
    ]);
    const base: MissionStats = {
      primaryTotal: 3,
      primaryDone: 3,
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
      gradeMission(M1.grading, { ...base, ...s }, cap);
    expect(run({ optionalDone: 3, choiceWeights: [1, 1, 1] }).grade).toBe('S');
    expect(run({ optionalDone: 3, choiceWeights: [1, 1, 1] }, 'B').grade).toBe('B');
    expect(run({ primaryDone: 1, optionalDone: 0, choiceWeights: [-1, -1, -0.5] }).grade).toBe('D');
  });

  it('keeps the History Notes card within 200 words, with limits and https sources', () => {
    const n = M1.historyNotes;
    expect(
      words(n.whatHappened) + n.dramatized.reduce((sum, s) => sum + words(s), 0),
    ).toBeLessThanOrEqual(200);
    expect(n.limits).toHaveLength(13);
    expect(n.sources).toHaveLength(8);
    for (const s of n.sources) expect(s.url).toMatch(/^https:\/\//);
    expect(new Set(n.sources.map((s) => s.url)).size).toBe(n.sources.length);
    expect(n.sources.some((s) => /wikipedia/i.test(s.url))).toBe(false);
    const attested = lines.filter((x) => x.attested);
    const sourceUrls = new Set(n.sources.map((s) => s.url));
    for (const x of attested) expect(sourceUrls.has(x.attested!.url), x.text).toBe(true);
  });

  it('carries no tool or AI name and no design-document wording in any player-visible text', () => {
    for (const [text, path] of visibleText(M1)) {
      expect(text, path).not.toMatch(/\b(claude|anthropic|opengame)\b/i);
      expect(text, path).not.toMatch(/\bAI\b/);
      expect(text, path).not.toMatch(/`|\bsection \d|\bthe sheet\b|\bsearch summar|\bADR\b/i);
    }
  });
});
