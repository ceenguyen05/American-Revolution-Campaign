import { describe, expect, it } from 'vitest';
import * as indexExports from '../../src/missions/data';
import { A1_OUTFITS, A1_REGISTRIES, A1_SOUNDS } from '../../src/missions/data/registries-a1';
import { M2 } from '../../src/missions/data/m02-below-deck';
import { UNRELEASED_MISSIONS } from '../../src/missions/data/unreleased';
import { captionDurationMs } from '../../src/missions/captions';
import { gradeMission, type MissionStats } from '../../src/missions/grading';
import type { MissionDef } from '../../src/missions/schema';
import { collectScript, validateMission, visibleText } from '../../src/missions/validate';

const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;
const lines = Object.values(M2.dialogue).flat();
const playText = visibleText(M2)
  .filter(([, p]) => !p.startsWith('historyNotes'))
  .map(([t]) => t);
const shotSeconds = (id: string): number =>
  M2.cutscenes.find((c) => c.id === id)!.shots.reduce((sum, s) => sum + s.seconds, 0);

describe('M2 Eight Weeks Below Deck (mission data)', () => {
  const result = validateMission(M2, A1_REGISTRIES);

  it('has no validator errors and no warnings (every node has a marked option)', () => {
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.warnings).toEqual([]);
  });

  it('matches the script numbers', () => {
    expect(M2.id).toBe('a1-below-deck');
    expect(M2.order).toBe(2);
    expect(M2.act).toBe(1);
    expect(M2.targetMinutes).toEqual([12, 15]);
    expect(M2.stages).toHaveLength(1);
    expect(M2.segments ?? []).toHaveLength(0);
    expect(M2.choices.map((c) => c.options.length)).toEqual([3, 3, 3, 4]);
    expect(M2.outcomes.filter((o) => o.kind === 'pass')).toHaveLength(3);
    expect(M2.outcomes.filter((o) => o.kind === 'fail')).toHaveLength(1);
    expect(M2.outcomes.filter((o) => o.kind === 'whatif')).toHaveLength(1);
    expect(M2.objectives.filter((o) => o.kind === 'primary')).toHaveLength(3);
    expect(M2.objectives.filter((o) => o.kind === 'optional')).toHaveLength(3);
    expect(M2.checkpoints).toHaveLength(4);
    expect(M2.cutscenes.map((c) => c.id)).toEqual(['c-intro', 'c-arrival', 'c-end']);
  });

  it('is a bounded ship and a waterfront crop inside the budget, on the Atlantic and Philadelphia sets', () => {
    expect(M2.map.pack).toBe('set-01-atlantic');
    expect(M2.map.bounded).toBe(true);
    const stage = M2.stages![0]!;
    expect(stage.map.pack).toBe('set-02-philadelphia');
    const [w, h] = stage.map.sizeMeters;
    const km2 = (w * h) / 1e6;
    expect(km2).toBeGreaterThanOrEqual(0.5);
    expect(km2).toBeLessThanOrEqual(1);
    expect(M2.date.label).toBe('August to October 1750');
    expect(stage.card!.date.label).toContain('by our calendar');
  });

  it('plays an invented young Ulster Scots-Irish person of either sex, unarmed, with no name in any caption', () => {
    expect(M2.role.historicalFigure).toBeUndefined();
    expect(M2.role.sex).toBe('choice');
    expect(M2.role.side).toBe('civilian');
    expect(M2.role.title).toContain('invented');
    expect(M2.role.loadout).toEqual([]);
    expect(A1_OUTFITS).toContain(M2.role.outfit);
    const { actions } = collectScript(M2);
    expect(actions.some(([a]) => a.do === 'weaponLock' || a.do === 'casualty')).toBe(false);
  });

  it('is registered for tests and the pending list, not exported to the app (ADR 0014)', () => {
    expect(UNRELEASED_MISSIONS.map((m) => m.id)).toContain('a1-below-deck');
    const exported = Object.values(indexExports).filter(
      (x): x is MissionDef => typeof x === 'object' && x !== null && 'historyNotes' in x,
    );
    expect(exported.map((m) => m.id)).not.toContain(M2.id);
  });

  describe('sensitive content (ADR 0022, 0024 D-53 and D-54; outline +E)', () => {
    it('has no Native person, group or role', () => {
      const cast = [...M2.actors, ...M2.groups];
      expect(cast.filter((x) => x.side === 'native' || x.camp !== undefined)).toEqual([]);
      expect(M2.role.side).not.toBe('native');
      const text = playText.join('\n');
      expect(text).not.toMatch(/\b(feathers?|headdress|war ?paint|savages?|warriors?|squaw)\b/i);
    });

    it('shows the West Indian vessel by sound and caption only, never staged, with no number', () => {
      const witness = M2.dialogue['d-witness']!.map((x) => x.text).join('\n');
      expect(witness).toContain(
        'a small vessel from the West Indies has put a few enslaved people ashore',
      );
      expect(witness).toContain('No one on it had a say');
      expect(witness).not.toMatch(/\d/);
      expect(M2.dialogue['d-witness']!.every((x) => x.speaker === 'narrator')).toBe(true);
      const everything = [...M2.actors, ...M2.groups]
        .map((x) => `${x.id} ${'name' in x ? x.name : x.unit}`)
        .join('\n');
      expect(everything).not.toMatch(/slave|enslaved|west indi/i);
      const t = M2.triggers.find((x) => x.id === 'tr-witness')!;
      expect(t.do.some((a) => a.do === 'playSound' && a.at === 'm-wi-vessel')).toBe(true);
      expect(t.do.some((a) => a.do === 'spawnActor' || a.do === 'spawnGroup')).toBe(false);
    });

    it('shows no child overboard, no inspection and no convict person', () => {
      const text = lines.map((x) => x.text).join('\n');
      expect(text).toContain('Somewhere forward a bell rings for the dead');
      expect(text).toContain('shows none of it and keeps no count');
      expect(text).not.toMatch(/inspect|examin|strip|overboard/i);
      expect(M2.dialogue['d-convict']!.map((x) => x.text).join('\n')).toContain(
        'see only her hull',
      );
      const cast = [...M2.actors, ...M2.groups]
        .map((x) => `${x.id} ${'name' in x ? x.name : x.unit}`)
        .join('\n');
      expect(cast).not.toMatch(/convict|prisoner|guard/i);
    });

    it('keeps Weiser a caption-only figure whose presence is flagged a design choice', () => {
      const w = M2.actors.find((a) => a.id === 'weiser')!;
      expect(w.historicalFigure).toBe('weiser-conrad');
      expect(lines.filter((x) => x.speaker === 'weiser')).toEqual([]);
      const cap = M2.dialogue['d-weiser']!.map((x) => x.text).join('\n');
      expect(cap).toContain('No source puts him at Philadelphia in October 1750; the game does');
      const notes = M2.historyNotes.limits!.join('\n');
      expect(notes).toContain('his presence is a design choice');
      expect(notes).toContain('no source opened places him at Philadelphia in October 1750');
      expect(notes).toContain('no nation was contacted and none reviewed it');
    });

    it('puts the sale aboard at anchor, on a deck table, with the sick waiting aboard', () => {
      const arrive = M2.dialogue['d-arrive']!.map((x) => x.text).join('\n');
      expect(arrive).toContain('aboard at anchor, not on the wharf');
      const sick = M2.groups.find((g) => g.id === 'g-sick')!;
      expect(sick.behavior).toBe('idle');
      expect(M2.dialogue['d-anchor']!.map((x) => x.text).join('\n')).toContain('2 or 3 weeks');
    });

    it("places the German ship and the convict ship at neighbouring berths, as the game's placement", () => {
      const arrive = M2.dialogue['d-arrive']!.map((x) => x.text).join('\n');
      expect(arrive).toContain("a convict ship at Philadelphia in 1750 is the game's placement");
      expect(M2.groups.find((g) => g.id === 'g-german')!.stage).toBe('st-anchor');
      expect(M2.historyNotes.limits!.join('\n')).toContain(
        'No source puts German redemptioners or a convict on a Belfast sailing',
      );
    });
  });

  it('quotes only the sources, with each quotation attested to a source in the notes', () => {
    const sourceUrls = new Set(M2.historyNotes.sources.map((s) => s.url));
    const attested = lines.filter((x) => x.attested);
    for (const x of attested) expect(sourceUrls.has(x.attested!.url), x.text).toBe(true);
    const quoted = attested.map((x) => x.text).join('\n');
    for (const q of [
      'lay windbound in the Lough at Belfast fourteen days',
      'warm food is served only three times a week',
      'very black, thick and full of worms',
      'a gale rages for 2 or 3 nights and days',
      'the people cry and pray most piteously',
      'day and night',
      'thrown into the sea',
      'weep for joy, and pray and sing',
      'go on board the newly arrived ship',
      'must often remain on board in front of the city for 2 or 3 weeks',
      '20, 30, or 40 hours away',
      'till they are 21 years old',
      'Many parents must sell and trade away their children like so many head of cattle.',
    ])
      expect(quoted, q).toContain(q);
    // Nobody who speaks aloud carries an attestation.
    for (const x of lines) if (x.speaker !== 'narrator') expect(x.attested, x.text).toBeUndefined();
    expect(M2.historyNotes.dramatized.join('\n')).toContain('every line they speak, are invented');
  });

  it('marks the likeliest reading at every node and says in the notes that it is not a recorded act', () => {
    expect(M2.choices.map((c) => c.options.filter((o) => o.historical).map((o) => o.id))).toEqual([
      ['spend'],
      ['keep'],
      ['pumps'],
      ['farm'],
    ]);
    const limits = M2.historyNotes.limits!.join('\n');
    expect(limits).toContain('What "historical" means in the choices');
    expect(limits).toContain('not an act on record');
    expect(limits).toContain('The game does not say any of these things happened to you');
    for (const node of M2.choices)
      for (const o of node.options) expect(o.label.length).toBeLessThanOrEqual(60);
  });

  it('weights the choices: sharing, the pumps and the shop score best; saving, the wet and the ladder worst', () => {
    const w = (n: number, id: string) =>
      M2.choices[n]!.options.find((o) => o.id === id)!.gradeWeight;
    expect(w(0, 'spend')).toBe(1);
    expect(w(0, 'save')).toBeLessThan(w(0, 'little'));
    expect(w(1, 'share')).toBe(1);
    expect(w(1, 'deck')).toBeLessThan(0);
    expect(w(2, 'pumps')).toBe(1);
    expect(w(2, 'rush')).toBe(-1);
    expect(w(3, 'shop')).toBe(1);
    expect(w(3, 'farm')).toBeLessThan(w(3, 'together'));
    expect(M2.outcomes.find((o) => o.id === 'o-pass-redeemed')!.gradeCap).toBe('B');
  });

  it('ends the ladder in the what-if and the fever in the fail, and the fever can be reached', () => {
    const rush = M2.choices[2]!.options.find((o) => o.id === 'rush')!;
    expect(rush.tone).toBe('dark');
    expect(rush.do).toContainEqual({ do: 'endMission', outcome: 'o-wi-ladder' });
    expect(M2.outcomes.find((o) => o.id === 'o-wi-ladder')!.kind).toBe('whatif');
    const fc = M2.failConditions.find((f) => f.id === 'fc-fever')!;
    expect(fc.outcome).toBe('o-fail-fever');
    expect(fc.message).toContain('not an average');
    // The worst reachable path that does not end elsewhere: save, the wet, then a frozen storm.
    const add = (node: number, id: string): number => {
      const o = M2.choices[node]!.options.find((x) => x.id === id)!;
      return o.do.reduce((n, a) => n + (a.do === 'meter' ? (a.add ?? 0) : 0), 0);
    };
    const hes = M2.choices[2]!.hesitate.do.reduce(
      (n, a) => n + (a.do === 'meter' ? (a.add ?? 0) : 0),
      0,
    );
    const worst = add(0, 'save') + add(1, 'deck') + hes;
    const threshold = (fc.when as { atLeast: number }).atLeast;
    expect(worst).toBeGreaterThanOrEqual(threshold);
    // The best honest route stays far below it.
    expect(add(0, 'spend') + add(1, 'share') + add(2, 'pumps')).toBeLessThan(threshold - 0.3);
  });

  it("parts the family only on the farm term and the master's default, and keeps it together otherwise", () => {
    const setsApart = (node: number, id: string): boolean =>
      M2.choices[node]!.options.find((o) => o.id === id)!.do.some(
        (a) => a.do === 'setFlag' && a.flag === 'apart',
      );
    expect(setsApart(3, 'farm')).toBe(true);
    expect(setsApart(3, 'shop')).toBe(false);
    expect(setsApart(3, 'together')).toBe(false);
    expect(setsApart(3, 'countryman')).toBe(false);
    expect(M2.choices[3]!.hesitate.do.some((a) => a.do === 'setFlag' && a.flag === 'apart')).toBe(
      true,
    );
  });

  it('ends each route in its own pass with the closing cutscene first', () => {
    const end = (id: string) => M2.triggers.find((t) => t.id === id)!;
    for (const [id, out] of [
      ['tr-end-shop', 'o-pass-trade'],
      ['tr-end-contract', 'o-pass-contract'],
      ['tr-end-redeemed', 'o-pass-redeemed'],
    ] as const) {
      const t = end(id);
      expect(t.do[t.do.length - 1]).toEqual({ do: 'endMission', outcome: out });
      expect(t.do.some((a) => a.do === 'cutscene' && a.cutscene === 'c-end')).toBe(true);
    }
  });

  it('opens with a 42 s intro and keeps every cutscene dialogue inside its shots', () => {
    expect(M2.intro.seconds).toBe(shotSeconds('c-intro'));
    for (const c of M2.cutscenes) {
      if (c.dialogue) {
        const captions = M2.dialogue[c.dialogue]!.reduce(
          (sum, line) => sum + captionDurationMs(line) / 1000,
          0,
        );
        expect(captions, c.id).toBeLessThanOrEqual(shotSeconds(c.id));
      }
      for (const q of c.cues ?? []) expect(q.at).toBeLessThan(shotSeconds(c.id));
    }
  });

  it('adds sounds beside the slice list, with no drum, whoop, flute or music', () => {
    for (const id of A1_SOUNDS) expect(id).not.toMatch(/drum|whoop|flute|music|chant|song/);
    const { actions } = collectScript(M2);
    for (const [a] of actions)
      if (a.do === 'playSound') expect([...A1_SOUNDS, 'snd-oars-water']).toContain(a.sound);
  });

  it('gives every caption a tone, every option a summary, and every speaker is on the cast', () => {
    for (const line of lines) expect(line.tone).toBeDefined();
    for (const node of M2.choices) {
      expect(node.hesitate.summary.length).toBeGreaterThan(0);
      for (const o of node.options) expect(o.summary.length).toBeGreaterThan(0);
    }
    const ids = new Set(M2.actors.map((a) => a.id));
    for (const line of lines)
      if (line.speaker !== 'narrator' && line.speaker !== 'player')
        expect(ids.has(line.speaker), line.speaker).toBe(true);
  });

  it('grades by conduct: objectives, optional and choices only', () => {
    expect(M2.grading.metrics.map((m) => [m.metric, m.weight])).toEqual([
      ['objectives', 35],
      ['optional', 20],
      ['choices', 45],
    ]);
    const base: MissionStats = {
      primaryTotal: 3,
      primaryDone: 3,
      optionalTotal: 3,
      optionalDone: 0,
      elapsedSeconds: 800,
      shotsFired: 0,
      shotsHit: 0,
      detections: 0,
      losses: 0,
      choiceWeights: [],
    };
    const run = (s: Partial<MissionStats>, cap?: Parameters<typeof gradeMission>[2]) =>
      gradeMission(M2.grading, { ...base, ...s }, cap);
    expect(run({ optionalDone: 3, choiceWeights: [1, 1, 1, 1] }).grade).toBe('S');
    expect(run({ optionalDone: 3, choiceWeights: [1, 1, 1, 0.5] }, 'B').grade).toBe('B');
    expect(
      run({ primaryDone: 1, optionalDone: 0, choiceWeights: [-0.5, -0.75, -1, -0.5] }).grade,
    ).toBe('D');
  });

  it('keeps the History Notes card within 200 words, with limits and https sources', () => {
    const n = M2.historyNotes;
    expect(
      words(n.whatHappened) + n.dramatized.reduce((sum, s) => sum + words(s), 0),
    ).toBeLessThanOrEqual(200);
    expect(n.limits).toHaveLength(12);
    expect(n.sources).toHaveLength(8);
    for (const s of n.sources) expect(s.url).toMatch(/^https:\/\//);
    expect(new Set(n.sources.map((s) => s.url)).size).toBe(n.sources.length);
    expect(n.sources.some((s) => /wikipedia/i.test(s.url))).toBe(false);
    const limits = (n.limits ?? []).join('\n');
    expect(limits).toContain('No source opened names an Ulster ship');
    expect(limits).toContain('one witness and one ship');
  });

  it('carries no tool or AI name and no design-document wording in any player-visible text', () => {
    for (const [text, path] of visibleText(M2)) {
      expect(text, path).not.toMatch(/\b(claude|anthropic|opengame)\b/i);
      expect(text, path).not.toMatch(/\bAI\b/);
      expect(text, path).not.toMatch(/`|\bsection \d|\bthe sheet\b|\bsearch summar|\bADR\b/i);
    }
  });
});
