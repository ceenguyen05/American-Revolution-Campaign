import { describe, expect, it } from 'vitest';
import * as indexExports from '../../src/missions/data';
import { A2_OUTFITS, A2_REGISTRIES, A2_SOUNDS } from '../../src/missions/data/registries-a2';
import { M5 } from '../../src/missions/data/m05-flying-column';
import { UNRELEASED_MISSIONS } from '../../src/missions/data/unreleased';
import { captionDurationMs } from '../../src/missions/captions';
import { gradeMission, type MissionStats } from '../../src/missions/grading';
import type { MissionDef } from '../../src/missions/schema';
import { collectScript, validateMission, visibleText } from '../../src/missions/validate';

const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;
const lines = Object.values(M5.dialogue).flat();
const playText = visibleText(M5)
  .filter(([, p]) => !p.startsWith('historyNotes'))
  .map(([t]) => t);
const shotSeconds = (id: string): number =>
  M5.cutscenes.find((c) => c.id === id)!.shots.reduce((sum, s) => sum + s.seconds, 0);

describe('M5 The Flying Column (mission data)', () => {
  const result = validateMission(M5, A2_REGISTRIES);

  it('has no validator errors and no warnings (every node has a marked option)', () => {
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.warnings).toEqual([]);
  });

  it('matches the script numbers', () => {
    expect(M5.id).toBe('a2-monongahela');
    expect(M5.order).toBe(5);
    expect(M5.act).toBe(2);
    expect(M5.targetMinutes).toEqual([12, 15]);
    expect(M5.stages ?? []).toHaveLength(0);
    expect(M5.segments ?? []).toHaveLength(0);
    expect(M5.choices.map((c) => c.options.length)).toEqual([3, 3, 3, 3]);
    expect(M5.outcomes.filter((o) => o.kind === 'pass')).toHaveLength(2);
    expect(M5.outcomes.filter((o) => o.kind === 'fail')).toHaveLength(1);
    expect(M5.outcomes.filter((o) => o.kind === 'whatif')).toHaveLength(1);
    expect(M5.objectives.filter((o) => o.kind === 'primary')).toHaveLength(3);
    expect(M5.objectives.filter((o) => o.kind === 'optional')).toHaveLength(3);
    expect(M5.cutscenes.map((c) => c.id)).toEqual(['c-intro', 'c-end']);
  });

  it('is one crop of location set 3 inside the 0.5 to 1 km2 core', () => {
    expect(M5.map.pack).toBe('set-03-frontier');
    expect(M5.map.terrain).toBe('set-03-frontier-m6');
    const [w, h] = M5.map.sizeMeters;
    expect((w * h) / 1e6).toBeGreaterThanOrEqual(0.5);
    expect((w * h) / 1e6).toBeLessThanOrEqual(1);
    expect(M5.date.label).toBe('July 9, 1755');
  });

  it('plays an invented Virginia provincial placed in no named company, with twenty rounds', () => {
    expect(M5.role.historicalFigure).toBeUndefined();
    expect(M5.role.sex).toBe('male');
    expect(M5.role.title).toContain('invented');
    expect(M5.role.rounds).toBe(20);
    expect(A2_OUTFITS).toContain(M5.role.outfit);
    expect(M5.role.title).not.toMatch(/Peyronie|Waggener|Polson|Stephen/);
  });

  it('is registered for tests and the pending list, not exported to the app (ADR 0014)', () => {
    expect(UNRELEASED_MISSIONS.map((m) => m.id)).toContain('a2-monongahela');
    const exported = Object.values(indexExports).filter(
      (x): x is MissionDef => typeof x === 'object' && x !== null && 'historyNotes' in x,
    );
    expect(exported.map((m) => m.id)).not.toContain(M5.id);
  });

  describe('Native content (ADR 0021 D-46, 0022; native-nations.md 2.1 to 2.5, Tier A)', () => {
    it('has no playable Native role, no Native speech and no Native person with a line', () => {
      expect(M5.role.side).not.toBe('native');
      const natives = [...M5.actors, ...M5.groups].filter((x) => x.side === 'native');
      const ids = new Set(natives.map((x) => x.id));
      expect(lines.filter((x) => ids.has(x.speaker))).toEqual([]);
      for (const n of natives) {
        expect(n.camp, n.id).toBe('against-crown');
        expect(n.character).toBe('trade-cloth-man');
      }
      for (const id of ['braddock', 'washington', 'g-native'])
        expect(lines.filter((x) => x.speaker === id)).toEqual([]);
    });

    it('opens with the card from the two French relations, "the French wrote", and the Nation\'s own sentence', () => {
      const text = M5.dialogue['d-intro']!.map((x) => x.text).join('\n');
      expect(text).toContain(
        'The French wrote that the Native fighters at the fort first refused to go',
      );
      expect(text).toContain('whether they would let their father go alone');
      expect(text).toContain('Beaujeu, Dumas and Lignery');
      expect(text).toContain('"Ottawa, Shawnee, Delaware, and Mingos."');
      expect(text).toContain(
        '"It is said that a Potawatomi warrior dreamt and foresaw the battle." The entry names no one.',
      );
      expect(M5.intro.cutscene).toBe('c-intro');
      expect(M5.intro.seconds).toBeLessThanOrEqual(60);
      expect(M5.dialogue['d-intro']!.every((x) => x.speaker === 'narrator')).toBe(true);
    });

    it('names Langlade nowhere in play and gives his claim only in the notes', () => {
      expect(playText.join('\n')).not.toMatch(/Langlade/);
      const notes = M5.historyNotes.limits!.join('\n');
      expect(notes).toContain('"He claimed to have planned the ambush,"');
      expect(notes).toContain('The game places him nowhere');
    });

    it("records the Nation's three slips in the notes and uses none of its frame", () => {
      const notes = M5.historyNotes.limits!.join('\n');
      expect(notes).toContain('(it was about eight miles away)');
      expect(notes).toContain('(he was an aide, not the commander)');
      expect(notes).toContain('(contact was in the afternoon)');
    });

    it('shows no scalping, no wounded man killed, and none of the old legends', () => {
      const { actions } = collectScript(M5);
      expect(actions.some(([a]) => a.do === 'casualty')).toBe(false);
      // The Nation's own sentence says "warrior": a quotation of the Nation, not the game's word.
      const text = playText.join('\n').replace(/Potawatomi warrior/g, 'Potawatomi person');
      expect(text).not.toMatch(
        /\b(scalp\w*|tomahawk|massacre|savages?|warriors?|braves?|war ?paint|war ?whoop|war ?cry|squaw|feathers?|headdress|prophec\w+)\b/i,
      );
      expect(text).not.toContain('No savage should inherit');
      const notes = M5.historyNotes.limits!.join('\n');
      expect(notes).toContain('The game shows no scalping and no wounded man killed');
      expect(notes).toContain('"supposedly."');
      expect(text).toContain('"The wounded were not spared the hatchet."');
      expect(text).toContain("killed Monakatuca's son");
    });

    it('closes in the present tense with seven nations whose own sites loaded, never claiming review', () => {
      const end = M5.dialogue['d-end']!.map((x) => x.text).join('\n');
      for (const n of [
        'Little Traverse Bay Bands of Odawa Indians',
        'Grand Traverse Band of Ottawa and Chippewa Indians',
        'Citizen Potawatomi Nation',
        'Wyandotte Nation',
        'Absentee-Shawnee Tribe',
        'Delaware Nation',
        'Seneca-Cayuga Nation',
      ])
        expect(end, n).toContain(n);
      expect(end).toContain('are here today');
      expect(end).toContain('No nation was asked to review this mission');
      const urls = M5.historyNotes.sources.map((s) => s.url);
      for (const host of [
        'ltbbodawa-nsn.gov',
        'gtbindians.org',
        'potawatomi.org',
        'wyandotte-nation.org',
        'astribe.com',
        'delawarenation-nsn.gov',
        'sctribe.com',
      ])
        expect(
          urls.some((u) => u.includes(host)),
          host,
        ).toBe(true);
      const all = visibleText(M5)
        .map(([t]) => t)
        .join('\n');
      expect(all).not.toMatch(/\b(reviewed by|approved by|endorsed by|in consultation with)\b/i);
      expect(M5.historyNotes.limits!.join('\n')).toContain(
        'No nation was contacted and none reviewed this mission',
      );
    });

    it('uses no id for a war cry, Native drum, flute or Native music', () => {
      for (const id of A2_SOUNDS) expect(id).not.toMatch(/whoop|cry|flute|music|chant|song/);
      const { actions } = collectScript(M5);
      for (const [a] of actions)
        if (a.do === 'playSound') expect(A2_SOUNDS as readonly string[]).toContain(a.sound);
    });
  });

  it('quotes only the sources, each quotation attested to a source in the notes', () => {
    const sourceUrls = new Set(M5.historyNotes.sources.map((s) => s.url));
    const attested = lines.filter((x) => x.attested);
    for (const x of attested) expect(sourceUrls.has(x.attested!.url), x.text).toBe(true);
    const quoted = attested.map((x) => x.text).join('\n');
    for (const q of [
      "It was now near two o'clock",
      'about twelve foot wide',
      'an excessive quick and heavy firing in the front',
      'soon gave way and fell back',
      'neither entreaties nor threats could prevail',
      'loading as fast as possible and firing in the air',
      'fired away all their ammunition',
      'by one common consent left the field, running off with the greatest precipitation',
      'pursued us to the river, and killed several men in the passage',
      'four Bullets through my Coat, and two Horses shot under me',
      'a weak and feeble state of Health',
      'nearly 900 British and provincial soldiers',
      "The Grenadier's March",
    ])
      expect(quoted, q).toContain(q);
    for (const x of lines) if (x.speaker !== 'narrator') expect(x.attested, x.text).toBeUndefined();
    expect(M5.historyNotes.dramatized.join('\n')).toContain(
      'every line you hear except those marked as recorded',
    );
  });

  it('marks the likeliest reading at every node and says in the notes that it is not a recorded act', () => {
    expect(M5.choices.map((c) => c.options.filter((o) => o.historical).map((o) => o.id))).toEqual([
      ['wait'],
      ['line'],
      ['run'],
      ['stop'],
    ]);
    const limits = M5.historyNotes.limits!.join('\n');
    expect(limits).toContain('What "historical" means in the choices');
    expect(limits).toContain('not an act on record');
    expect(limits).toContain('The game does not say any of these things happened to you');
    for (const node of M5.choices)
      for (const o of node.options) expect(o.label.length).toBeLessThanOrEqual(80);
  });

  it('does not mock the run and keeps the outcome independent of the choices', () => {
    const run = M5.choices[2]!.options.find((o) => o.id === 'run')!;
    expect(run.tone).not.toBe('dark');
    expect(M5.dialogue['d-n3-run']!.map((x) => x.text).join('\n')).toContain(
      'The game does not mock it',
    );
    const rallyEnds = M5.triggers.filter((t) => t.id.startsWith('tr-end-'));
    expect(rallyEnds).toHaveLength(2);
    for (const t of rallyEnds) {
      expect(t.do.some((a) => a.do === 'cutscene' && a.cutscene === 'c-end')).toBe(true);
    }
    expect(M5.historyNotes.limits!.join('\n')).toContain(
      'the army was beaten whatever any one man did',
    );
  });

  it("fails only on the player's death and ends the what-if when the player stays in the road", () => {
    expect(M5.failConditions).toHaveLength(1);
    expect(JSON.stringify(M5.failConditions[0]!.when)).toContain('playerDead');
    const t = M5.triggers.find((x) => x.id === 'tr-stand')!;
    expect(t.do[t.do.length - 1]).toEqual({ do: 'endMission', outcome: 'o-wi-road' });
    expect(M5.outcomes.find((o) => o.id === 'o-wi-road')!.kind).toBe('whatif');
    const fire = M5.choices[2]!.options.find((o) => o.id === 'fire')!;
    expect(fire.do).toContainEqual({ do: 'setFlag', flag: 'stayed', value: true });
  });

  it('opens with a card under a minute and keeps every cutscene dialogue inside its shots', () => {
    expect(M5.intro.seconds).toBe(shotSeconds('c-intro'));
    for (const c of M5.cutscenes) {
      if (c.dialogue) {
        const captions = M5.dialogue[c.dialogue]!.reduce(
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
    for (const node of M5.choices) {
      expect(node.hesitate.summary.length).toBeGreaterThan(0);
      for (const o of node.options) expect(o.summary.length).toBeGreaterThan(0);
    }
    const ids = new Set(M5.actors.map((a) => a.id));
    for (const line of lines)
      if (line.speaker !== 'narrator' && line.speaker !== 'player')
        expect(ids.has(line.speaker), line.speaker).toBe(true);
  });

  it('grades by conduct: objectives, optional and choices only, no kill score', () => {
    expect(M5.grading.metrics.map((m) => [m.metric, m.weight])).toEqual([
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
      shotsFired: 10,
      shotsHit: 0,
      detections: 0,
      losses: 0,
      choiceWeights: [],
    };
    const run = (s: Partial<MissionStats>) => gradeMission(M5.grading, { ...base, ...s });
    expect(run({ optionalDone: 3, choiceWeights: [1, 1, 1, 1] }).grade).toBe('S');
    expect(run({ primaryDone: 1, choiceWeights: [-0.25, -0.75, -0.5, -0.25] }).grade).toBe('D');
  });

  it('keeps the History Notes card within 200 words, with limits and https sources', () => {
    const n = M5.historyNotes;
    expect(
      words(n.whatHappened) + n.dramatized.reduce((sum, s) => sum + words(s), 0),
    ).toBeLessThanOrEqual(200);
    expect(n.limits).toHaveLength(12);
    expect(n.sources).toHaveLength(13);
    for (const s of n.sources) expect(s.url).toMatch(/^https:\/\//);
    expect(new Set(n.sources.map((s) => s.url)).size).toBe(n.sources.length);
    expect(n.sources.some((s) => /wikipedia/i.test(s.url))).toBe(false);
  });

  it('carries no tool or AI name and no design-document wording in any player-visible text', () => {
    for (const [text, path] of visibleText(M5)) {
      expect(text, path).not.toMatch(/\b(claude|anthropic|opengame)\b/i);
      expect(text, path).not.toMatch(/\bAI\b/);
      expect(text, path).not.toMatch(/`|\bsection \d|\bthe sheet\b|\bsearch summar|\bADR\b/i);
    }
  });
});
