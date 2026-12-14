import { describe, expect, it } from 'vitest';
import * as indexExports from '../../src/missions/data';
import { A1_OUTFITS, A1_REGISTRIES, A1_SOUNDS } from '../../src/missions/data/registries-a1';
import { M3 } from '../../src/missions/data/m03-road-south';
import { UNRELEASED_MISSIONS } from '../../src/missions/data/unreleased';
import { captionDurationMs } from '../../src/missions/captions';
import { gradeMission, type MissionStats } from '../../src/missions/grading';
import type { MissionDef } from '../../src/missions/schema';
import { collectScript, validateMission, visibleText } from '../../src/missions/validate';

const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;
const lines = Object.values(M3.dialogue).flat();
const playText = visibleText(M3)
  .filter(([, p]) => !p.startsWith('historyNotes'))
  .map(([t]) => t);
const shotSeconds = (id: string): number =>
  M3.cutscenes.find((c) => c.id === id)!.shots.reduce((sum, s) => sum + s.seconds, 0);

describe('M3 The Road South (mission data)', () => {
  const result = validateMission(M3, A1_REGISTRIES);

  it('has no validator errors and no warnings (every node has a marked option)', () => {
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.warnings).toEqual([]);
  });

  it('matches the script numbers', () => {
    expect(M3.id).toBe('a1-road-south');
    expect(M3.order).toBe(3);
    expect(M3.act).toBe(1);
    expect(M3.targetMinutes).toEqual([10, 12]);
    expect(M3.stages ?? []).toHaveLength(0);
    expect(M3.segments ?? []).toHaveLength(0);
    expect(M3.choices.map((c) => c.options.length)).toEqual([3, 3, 3, 3, 4]);
    expect(M3.outcomes.filter((o) => o.kind === 'pass')).toHaveLength(2);
    expect(M3.outcomes.filter((o) => o.kind === 'fail')).toHaveLength(2);
    expect(M3.outcomes.filter((o) => o.kind === 'whatif')).toHaveLength(1);
    expect(M3.objectives.filter((o) => o.kind === 'primary')).toHaveLength(3);
    expect(M3.objectives.filter((o) => o.kind === 'optional')).toHaveLength(3);
    expect(M3.failConditions).toHaveLength(2);
    expect(M3.checkpoints).toHaveLength(5);
    expect(M3.cutscenes.map((c) => c.id)).toEqual(['c-intro', 'c-end']);
  });

  it('is one valley window inside the 0.5 to 1 km2 core on the Frontier set, on a crop M1 and M16 do not use', () => {
    expect(M3.map.pack).toBe('set-03-frontier');
    expect(M3.map.terrain).toBe('set-03-frontier-m3');
    const [w, h] = M3.map.sizeMeters;
    const km2 = (w * h) / 1e6;
    expect(km2).toBeGreaterThanOrEqual(0.5);
    expect(km2).toBeLessThanOrEqual(1);
    expect(M3.environment.season).toBe('autumn');
    expect(M3.date.label).toBe('October 1753');
  });

  it('plays the same invented hero as M2 of either sex, unarmed, with no name in a caption', () => {
    expect(M3.role.historicalFigure).toBeUndefined();
    expect(M3.role.sex).toBe('choice');
    expect(M3.role.side).toBe('civilian');
    expect(M3.role.title).toContain('invented');
    expect(M3.role.loadout).toEqual([]);
    expect(A1_OUTFITS).toContain(M3.role.outfit);
    const { actions } = collectScript(M3);
    expect(actions.some(([a]) => a.do === 'weaponLock' || a.do === 'casualty')).toBe(false);
  });

  it('is registered for tests and the pending list, not exported to the app (ADR 0014)', () => {
    expect(UNRELEASED_MISSIONS.map((m) => m.id)).toContain('a1-road-south');
    const exported = Object.values(indexExports).filter(
      (x): x is MissionDef => typeof x === 'object' && x !== null && 'historyNotes' in x,
    );
    expect(exported.map((m) => m.id)).not.toContain(M3.id);
  });

  describe('the passing Haudenosaunee party (ADR 0024 D-52, Tier B)', () => {
    const party = M3.groups.find((g) => g.id === 'g-party')!;

    it('is a distant party of six to ten on foot, with no camp, no weapon and no line', () => {
      expect(party.side).toBe('native');
      expect(party.camp).toBeUndefined();
      expect(party.count).toBeGreaterThanOrEqual(6);
      expect(party.count).toBeLessThanOrEqual(10);
      expect(party.loadout ?? []).toEqual([]);
      expect(party.behavior).not.toMatch(/line-|skirmish|ambush|charge|volley/);
      expect(party.character).toBe('haudenosaunee-trade-cloth');
      expect(lines.filter((x) => x.speaker === 'g-party')).toEqual([]);
      for (const a of M3.actors) expect(a.side).not.toBe('native');
      expect(M3.role.side).not.toBe('native');
    });

    it('names the Haudenosaunee and no single nation for the party, and says the game placed it', () => {
      const text = ['d-party-1']
        .flatMap((id) => M3.dialogue[id]!)
        .map((x) => x.text)
        .join('\n');
      expect(text).toContain('Haudenosaunee');
      expect(text).toContain('does not say which nation they belong to');
      expect(text).toContain('No source puts a party on this road in October 1753');
      expect(text).not.toMatch(/\b(Oneida|Onondaga|Seneca|Cayuga|Mohawk|Tuscarora)\b/);
      expect(M3.historyNotes.limits!.join('\n')).toContain(
        'The game names no nation for the party',
      );
    });

    it('quotes only the 1744 sentences, attributed to the printed speaker, as narrator captions', () => {
      const cards = M3.dialogue['d-party-2']!;
      expect(cards.every((x) => x.speaker === 'narrator')).toBe(true);
      const text = cards.map((x) => x.text).join('\n');
      expect(text).toContain('Gachradodow');
      expect(text).toContain(
        'We desire that may be the Road which was last made (the Waggon-Road.)',
      );
      expect(text).toContain('we are to have reasonable Victuals when we are in want');
      expect(text).toContain('Conrad Weiser interpreted');
      for (const x of cards) expect(x.attested!.url).toContain('treatiesportal.unl.edu');
      expect(M3.historyNotes.limits!.join('\n')).toContain('30 June 1744');
    });

    it('is a conduct choice with no consequence for the claim, and a refusal draws no weapon', () => {
      const node = M3.choices.find((c) => c.id === 'n-party')!;
      expect(node.options.map((o) => o.id)).toEqual(['share', 'pass', 'refuse']);
      const refuse = node.options.find((o) => o.id === 'refuse')!;
      expect(refuse.tone).toBe('dark');
      const text = M3.dialogue['d-n4-refuse']!.map((x) => x.text).join('\n');
      expect(text).toContain('Nobody draws a weapon');
      // Nothing that touches the claim, the wagon or the fail flags.
      const touched = node.options.flatMap((o) =>
        o.do.flatMap((a) => (a.do === 'setFlag' ? [a.flag] : [])),
      );
      expect(touched.sort()).toEqual(['n4-done', 'n4-done', 'n4-done', 'shared']);
      for (const f of ['wagon-lost', 'squatted', 'debt', 'n5-done'])
        expect(touched).not.toContain(f);
    });

    it('invents no ceremony, regalia, language, music or violence, and cuts the hunting party', () => {
      const text = playText.join('\n');
      expect(text).not.toMatch(
        /\b(feathers?|headdress|war ?paint|savages?|warriors?|braves?|squaw|redskin|papoose|powwow|medicine|shaman|ceremon\w+|dance\w*|chant\w*|drum\w*|whoop\w*|sacred|spirit|hunt\w*|scalp\w*)\b/i,
      );
      expect(text.replace(/Indian path|Indian nations|Oneida Indian Nation/g, '')).not.toMatch(
        /\bIndians?\b/,
      );
      for (const id of A1_SOUNDS) expect(id).not.toMatch(/drum|whoop|flute|music|chant|song/);
      expect(M3.historyNotes.limits!.join('\n')).toContain(
        'The hunting party of the first outline is cut',
      );
    });

    it('closes in the present tense with nations whose own sites loaded, never claiming review', () => {
      const end = M3.dialogue['d-end']!.map((x) => x.text).join('\n');
      for (const n of [
        'Onondaga Nation',
        'Oneida Indian Nation',
        'Seneca Nation',
        'Cayuga Nation',
        'Haudenosaunee Confederacy',
      ])
        expect(end, n).toContain(n);
      expect(end).toContain('are here today');
      expect(end).toContain('No nation was asked to review it');
      const urls = M3.historyNotes.sources.map((s) => s.url);
      for (const host of [
        'onondaganation.org',
        'oneidaindiannation.org',
        'sni.org',
        'cayuganation-nsn.gov',
        'haudenosauneeconfederacy.com',
      ])
        expect(
          urls.some((u) => u.includes(host)),
          host,
        ).toBe(true);
      const all = visibleText(M3)
        .map(([t]) => t)
        .join('\n');
      expect(all).not.toMatch(/\b(reviewed by|approved by|endorsed by|in consultation with)\b/i);
      expect(M3.historyNotes.limits!.join('\n')).toContain(
        'No nation was contacted or reviewed this mission',
      );
    });
  });

  it('quotes only the sources, each quotation attested to a source in the notes', () => {
    const sourceUrls = new Set(M3.historyNotes.sources.map((s) => s.url));
    const attested = lines.filter((x) => x.attested);
    for (const x of attested) expect(sourceUrls.has(x.attested!.url), x.text).toBe(true);
    const quoted = attested.map((x) => x.text).join('\n');
    for (const q of [
      'constantly to push the wagon, or hold it back by ropes',
      'one can buy little or nothing',
      'three inches narrower',
      'take off half our load',
      '3 pounds/100 acres',
      'trespassing squatters',
      '50 shillings per hundred acres',
      'promised land to one group of 18 families',
      'ruled on May 8, 1786',
      'transferred deeds to only four families before dying',
    ])
      expect(quoted, q).toContain(q);
    for (const x of lines) if (x.speaker !== 'narrator') expect(x.attested, x.text).toBeUndefined();
    expect(M3.historyNotes.dramatized.join('\n')).toContain('every line they speak are invented');
  });

  it('marks the likeliest reading at the four nodes that have one and says it is not a recorded act', () => {
    expect(M3.choices.map((c) => c.options.filter((o) => o.historical).map((o) => o.id))).toEqual([
      ['scout'],
      ['need'],
      ['share'],
      ['share'],
      ['bond'],
    ]);
    const limits = M3.historyNotes.limits!.join('\n');
    expect(limits).toContain('What "historical" means in the choices');
    expect(limits).toContain('not an act on record');
    expect(limits).toContain('The game does not say any of these things happened to you');
    for (const node of M3.choices)
      for (const o of node.options) expect(o.label.length).toBeLessThanOrEqual(60);
  });

  it('weights the choices: scouting, coin, the fire, bread and a surveyed title score best; dusk and squatting worst', () => {
    const w = (n: number, id: string) =>
      M3.choices[n]!.options.find((o) => o.id === id)!.gradeWeight;
    expect(w(0, 'scout')).toBe(1);
    expect(w(0, 'dusk')).toBe(-1);
    expect(w(1, 'need')).toBe(1);
    expect(w(1, 'credit')).toBeLessThan(0);
    expect(w(2, 'share')).toBe(1);
    expect(w(3, 'share')).toBe(1);
    expect(w(3, 'refuse')).toBeLessThan(0);
    expect(w(4, 'survey')).toBe(1);
    expect(w(4, 'squat')).toBe(-1);
    expect(M3.outcomes.find((o) => o.id === 'o-pass-bond')!.gradeCap).toBe('B');
  });

  it('ends a dusk crossing and a squat in their fails, and arrival in debt in the what-if', () => {
    const fc = (id: string) => M3.failConditions.find((f) => f.id === id)!;
    expect(fc('fc-wagon').outcome).toBe('o-fail-wagon');
    expect(fc('fc-squat').outcome).toBe('o-fail-squat');
    expect(fc('fc-wagon').message).toContain('No source records a dusk crossing');
    const dusk = M3.choices[0]!.options.find((o) => o.id === 'dusk')!;
    expect(dusk.tone).toBe('dark');
    expect(dusk.do).toContainEqual({ do: 'setFlag', flag: 'wagon-lost', value: true });
    const credit = M3.choices[1]!.options.find((o) => o.id === 'credit')!;
    expect(credit.do).toContainEqual({ do: 'setFlag', flag: 'debt', value: true });
    const t = M3.triggers.find((x) => x.id === 'tr-end-debt')!;
    expect(t.do[t.do.length - 1]).toEqual({ do: 'endMission', outcome: 'o-wi-debt' });
    expect(M3.outcomes.find((o) => o.id === 'o-wi-debt')!.kind).toBe('whatif');
  });

  it('ends each route in its own ending with the closing cutscene first', () => {
    for (const [id, out] of [
      ['tr-end-claim', 'o-pass-claim'],
      ['tr-end-bond', 'o-pass-bond'],
      ['tr-end-debt', 'o-wi-debt'],
    ] as const) {
      const t = M3.triggers.find((x) => x.id === id)!;
      expect(t.do[t.do.length - 1]).toEqual({ do: 'endMission', outcome: out });
      expect(t.do.some((a) => a.do === 'cutscene' && a.cutscene === 'c-end')).toBe(true);
    }
  });

  it('keeps the card wording of the road and the four-year device flagged', () => {
    const cards = M3.triggers
      .flatMap((t) => t.do)
      .flatMap((a) => (a.do === 'showCard' ? [a.text ?? ''] : []));
    expect(cards.join('\n')).toContain('The river is low');
    expect(cards.join('\n')).toContain('About sixty houses');
    const intro = M3.dialogue['d-intro']!.map((x) => x.text).join('\n');
    expect(intro).toContain('four years of service');
    expect(intro).toContain("the game's device");
    expect(M3.dialogue['d-intro']!.map((x) => x.text).join('\n')).toContain('the Waggon-Road');
  });

  it('opens with a 42 s intro and keeps every cutscene dialogue inside its shots', () => {
    expect(M3.intro.seconds).toBe(shotSeconds('c-intro'));
    for (const c of M3.cutscenes) {
      if (c.dialogue) {
        const captions = M3.dialogue[c.dialogue]!.reduce(
          (sum, line) => sum + captionDurationMs(line) / 1000,
          0,
        );
        expect(captions, c.id).toBeLessThanOrEqual(shotSeconds(c.id));
      }
      for (const q of c.cues ?? []) expect(q.at).toBeLessThan(shotSeconds(c.id));
    }
  });

  it('gives every caption a tone, every option a summary, and every speaker is on the cast', () => {
    for (const line of lines) expect(line.tone).toBeDefined();
    for (const node of M3.choices) {
      expect(node.hesitate.summary.length).toBeGreaterThan(0);
      for (const o of node.options) expect(o.summary.length).toBeGreaterThan(0);
    }
    const ids = new Set(M3.actors.map((a) => a.id));
    for (const line of lines)
      if (line.speaker !== 'narrator' && line.speaker !== 'player')
        expect(ids.has(line.speaker), line.speaker).toBe(true);
  });

  it('adds no drum, whoop, flute or music and uses only registered sounds', () => {
    const { actions } = collectScript(M3);
    for (const [a] of actions)
      if (a.do === 'playSound') expect(A1_SOUNDS as readonly string[]).toContain(a.sound);
  });

  it('grades by conduct: objectives, optional and choices only', () => {
    expect(M3.grading.metrics.map((m) => [m.metric, m.weight])).toEqual([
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
      gradeMission(M3.grading, { ...base, ...s }, cap);
    expect(run({ optionalDone: 3, choiceWeights: [1, 1, 1, 1, 1] }).grade).toBe('S');
    expect(run({ optionalDone: 3, choiceWeights: [1, 1, 1, 1, 0.25] }, 'B').grade).toBe('B');
    expect(
      run({ primaryDone: 1, optionalDone: 0, choiceWeights: [-1, -0.75, -0.25, -0.75, -1] }).grade,
    ).toBe('D');
  });

  it('keeps the History Notes card within 200 words, with limits and https sources', () => {
    const n = M3.historyNotes;
    expect(
      words(n.whatHappened) + n.dramatized.reduce((sum, s) => sum + words(s), 0),
    ).toBeLessThanOrEqual(200);
    expect(n.limits).toHaveLength(12);
    expect(n.sources).toHaveLength(12);
    for (const s of n.sources) expect(s.url).toMatch(/^https:\/\//);
    expect(new Set(n.sources.map((s) => s.url)).size).toBe(n.sources.length);
    expect(n.sources.some((s) => /wikipedia/i.test(s.url))).toBe(false);
    expect((n.limits ?? []).join('\n')).toContain('Who is invented, and what is cut');
  });

  it('carries no tool or AI name and no design-document wording in any player-visible text', () => {
    for (const [text, path] of visibleText(M3)) {
      expect(text, path).not.toMatch(/\b(claude|anthropic|opengame)\b/i);
      expect(text, path).not.toMatch(/\bAI\b/);
      expect(text, path).not.toMatch(/`|\bsection \d|\bthe sheet\b|\bsearch summar|\bADR\b/i);
    }
  });
});
