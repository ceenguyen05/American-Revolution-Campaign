import { describe, expect, it } from 'vitest';
import * as indexExports from '../../src/missions/data';
import {
  A2_CHARACTERS,
  A2_OUTFITS,
  A2_REGISTRIES,
  A2_SOUNDS,
} from '../../src/missions/data/registries-a2';
import { M4 } from '../../src/missions/data/m04-great-meadows';
import { UNRELEASED_MISSIONS } from '../../src/missions/data/unreleased';
import { captionDurationMs } from '../../src/missions/captions';
import { gradeMission, type MissionStats } from '../../src/missions/grading';
import type { MissionDef } from '../../src/missions/schema';
import { collectScript, validateMission, visibleText } from '../../src/missions/validate';

const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;
const lines = Object.values(M4.dialogue).flat();
const playText = visibleText(M4)
  .filter(([, p]) => !p.startsWith('historyNotes'))
  .map(([t]) => t);
const shotSeconds = (id: string): number =>
  M4.cutscenes.find((c) => c.id === id)!.shots.reduce((sum, s) => sum + s.seconds, 0);

describe('M4 Rain on the Great Meadows (mission data)', () => {
  const result = validateMission(M4, A2_REGISTRIES);

  it('has no validator errors and no warnings (every node has a marked option)', () => {
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.warnings).toEqual([]);
  });

  it('matches the script numbers', () => {
    expect(M4.id).toBe('a2-great-meadows');
    expect(M4.order).toBe(4);
    expect(M4.act).toBe(2);
    expect(M4.targetMinutes).toEqual([12, 15]);
    expect(M4.stages).toHaveLength(1);
    expect(M4.segments ?? []).toHaveLength(0);
    expect(M4.choices.map((c) => c.options.length)).toEqual([3, 3, 3, 3, 3, 3]);
    expect(M4.outcomes.filter((o) => o.kind === 'pass')).toHaveLength(2);
    expect(M4.outcomes.filter((o) => o.kind === 'fail')).toHaveLength(2);
    expect(M4.outcomes.filter((o) => o.kind === 'whatif')).toHaveLength(0);
    expect(M4.objectives.filter((o) => o.kind === 'primary')).toHaveLength(5);
    expect(M4.objectives.filter((o) => o.kind === 'optional')).toHaveLength(3);
    expect(M4.cutscenes.map((c) => c.id)).toEqual([
      'c-intro',
      'c-glen-card',
      'c-weeks',
      'c-table',
      'c-end',
    ]);
  });

  it('is two crops of location set 3 inside the budget, the Glen 0.40 km2 and the Meadows 0.60 km2', () => {
    const km2 = (m: { sizeMeters: [number, number] }) => (m.sizeMeters[0] * m.sizeMeters[1]) / 1e6;
    expect(M4.map.pack).toBe('set-03-frontier');
    expect(M4.map.terrain).toBe('set-03-frontier-m4');
    expect(km2(M4.map)).toBeCloseTo(0.4, 1);
    const meadows = M4.stages![0]!;
    expect(meadows.map.terrain).toBe('set-03-frontier-m5');
    expect(km2(meadows.map)).toBeCloseTo(0.6, 1);
    expect(meadows.environment).toMatchObject({ weather: 'overcast', season: 'summer' });
    expect(M4.date.label).toBe('May 28 and July 3, 1754');
  });

  it("plays an invented private in Stephen's company with a short count of cartridges and no named person", () => {
    expect(M4.role.historicalFigure).toBeUndefined();
    expect(M4.role.sex).toBe('male');
    expect(M4.role.title).toContain('invented');
    expect(M4.role.rounds).toBe(12);
    expect(A2_OUTFITS).toContain(M4.role.outfit);
    expect(M4.role.loadout).toContain('militia-musket');
  });

  it('is registered for tests and the pending list, not exported to the app (ADR 0014)', () => {
    expect(UNRELEASED_MISSIONS.map((m) => m.id)).toContain('a2-great-meadows');
    const exported = Object.values(indexExports).filter(
      (x): x is MissionDef => typeof x === 'object' && x !== null && 'historyNotes' in x,
    );
    expect(exported.map((m) => m.id)).not.toContain(M4.id);
  });

  describe('Native content (ADR 0021, 0022; native-nations.md 2.1 to 2.5, Tier A)', () => {
    it("has no playable Native role and no Native line but the Half King's own letter", () => {
      expect(M4.role.side).not.toBe('native');
      expect((M4.segments ?? []).length).toBe(0);
      const natives = [...M4.actors, ...M4.groups].filter((x) => x.side === 'native');
      const ids = new Set(natives.map((x) => x.id));
      const spoken = lines.filter((x) => ids.has(x.speaker));
      // The letter is two caption parts (the splitter breaks it at the semicolon).
      expect(spoken.map((x) => x.speaker)).toEqual(['half-king', 'half-king']);
      expect(spoken[0]!.text).toContain(
        'We have been waiting this long time for the French to Strike Us',
      );
      expect(spoken[0]!.attested!.url).toContain('ph-v74n3-2007');
      const narr = M4.dialogue['d-camp']!.map((x) => x.text).join('\n');
      expect(narr).toContain("Putting it in his mouth at the camp is the game's");
    });

    it('names Silverheels and Monacatoocha with no line and no nation for Silverheels', () => {
      for (const id of ['silverheels', 'monacatoocha']) {
        expect(lines.filter((x) => x.speaker === id)).toEqual([]);
        expect(M4.actors.some((a) => a.id === id)).toBe(true);
      }
      expect(M4.actors.find((a) => a.id === 'silverheels')!.character).toBe('trade-cloth-man');
      const note = M4.dialogue['d-march']!.map((x) => x.text).join('\n');
      expect(note).toContain('No document opened gives his name, his nation or any word of his');
    });

    it('puts the nations on each side in a camp and never in a menace role or a scene of killing', () => {
      for (const x of [...M4.actors, ...M4.groups].filter((n) => n.side === 'native')) {
        expect(x.camp, x.id).toBeDefined();
        expect(x.character).toMatch(/^(seneca-man|oneida-man|trade-cloth-man)$/);
      }
      expect(M4.groups.find((g) => g.id === 'g-band')!.camp).toBe('crown');
      expect(M4.groups.find((g) => g.id === 'g-french-nat')!.camp).toBe('against-crown');
      expect(M4.actors.find((a) => a.id === 'half-king')!.character).toBe('seneca-man');
      expect(M4.actors.find((a) => a.id === 'monacatoocha')!.character).toBe('oneida-man');
    });

    it('shows nothing of the killing: the card is neutral narration, no casualty, no scalping, no hit', () => {
      const { actions } = collectScript(M4);
      expect(actions.some(([a]) => a.do === 'casualty')).toBe(false);
      const text = playText.join('\n');
      expect(text).not.toMatch(
        /\b(scalp\w*|tomahawk|brains|boiled|massacre|murder\w*|assassinated|savages?|warriors?|braves?|war ?paint|war ?whoop|war ?cry|squaw|feathers?|headdress)\b/i,
      );
      const card = M4.dialogue['d-glen-card']!.map((x) => x.text).join('\n');
      expect(card).toContain('Historians do not agree');
      expect(card).toContain('you are not where it happened');
      expect(card).toContain('had blooded the Edge of his Hatchet a little');
      // "assassinat" appears only inside the quoted French word.
      const all = lines.map((x) => x.text).join('\n');
      expect(all.match(/assassin\w*/gi)).toEqual(['assassinat']);
    });

    it('closes the Glen in the present tense with three nations whose own sites loaded, never claiming review', () => {
      const card = M4.dialogue['d-band']!.map((x) => x.text).join('\n');
      for (const n of ['Seneca Nation of Indians', 'Seneca-Cayuga Nation', 'Oneida Indian Nation'])
        expect(card, n).toContain(n);
      expect(card).toContain('are here today');
      expect(card).toContain('No nation was asked to review this mission');
      const urls = M4.historyNotes.sources.map((s) => s.url);
      for (const host of ['sni.org', 'sctribe.com', 'oneidaindiannation.org'])
        expect(
          urls.some((u) => u.includes(host)),
          host,
        ).toBe(true);
      const all = visibleText(M4)
        .map(([t]) => t)
        .join('\n');
      expect(all).not.toMatch(/\b(reviewed by|approved by|endorsed by|in consultation with)\b/i);
      expect(M4.historyNotes.limits!.join('\n')).toContain(
        'No nation was contacted and none reviewed this mission',
      );
    });

    it('uses no id for a war cry, drum of a Native person, flute or Native music', () => {
      for (const id of A2_SOUNDS) expect(id).not.toMatch(/whoop|cry|flute|music|chant|song/);
      const { actions } = collectScript(M4);
      for (const [a] of actions)
        if (a.do === 'playSound') expect(A2_SOUNDS as readonly string[]).toContain(a.sound);
      for (const c of M4.cutscenes)
        for (const q of c.cues ?? []) expect(A2_SOUNDS as readonly string[]).toContain(q.sound);
      expect(A2_CHARACTERS).not.toContain('seneca-man');
    });
  });

  it('quotes only the sources, each quotation attested to a source in the notes', () => {
    const sourceUrls = new Set(M4.historyNotes.sources.map((s) => s.url));
    const attested = lines.filter((x) => x.attested);
    for (const x of attested) expect(sourceUrls.has(x.attested!.url), x.text).toBe(true);
    const quoted = attested.map((x) => x.text).join('\n');
    for (const q of [
      'in a heavy rain, and in a night as dark as pitch, along a path scarce broad enough for one man',
      'sometimes fifteen or twenty minutes out of the path',
      'we concluded to attack them together',
      'I then ordered my company to fire',
      'A shot was fired, no one really knows by whom',
      'less than a dozen',
      'Voulez-vous parler?',
      'wilfully, or ignorantly, deceived by our interpreter',
      'assassinat',
    ])
      expect(quoted, q).toContain(q);
    // Nobody who is not the narrator or the Half King carries an attestation.
    for (const x of lines)
      if (x.speaker !== 'narrator' && x.speaker !== 'half-king')
        expect(x.attested, x.text).toBeUndefined();
    expect(M4.historyNotes.dramatized.join('\n')).toContain(
      'every line you hear except those marked as recorded',
    );
  });

  it("holds the player's fire until the word, and the early volley and the over-fire are graded down", () => {
    const start = M4.triggers.find((t) => t.id === 'tr-start')!;
    expect(start.do).toContainEqual({ do: 'weaponLock', fire: true });
    const order = M4.triggers.find((t) => t.id === 'tr-order')!;
    expect(order.do).toContainEqual({ do: 'weaponLock', fire: false });
    const node = M4.choices.find((c) => c.id === 'n-volley')!;
    const w = (id: string) => node.options.find((o) => o.id === id)!.gradeWeight;
    expect(w('hold')).toBe(1);
    expect(w('early')).toBeLessThan(0);
    expect(w('keep')).toBeLessThan(w('early'));
    expect(node.options.find((o) => o.id === 'early')!.do).toContainEqual({
      do: 'weaponLock',
      fire: false,
    });
    expect(node.options.map((o) => o.id)).toEqual(['hold', 'early', 'keep']);
    // No what-if: no source has anyone on the ledge calling for a messenger.
    expect(M4.outcomes.some((o) => o.id === 'o-wi-flag')).toBe(false);
    expect(M4.historyNotes.limits!.join('\n')).toContain('is cut: no source has a private');
  });

  it('marks the likeliest reading at every node and says in the notes that it is not a recorded act', () => {
    expect(M4.choices.map((c) => c.options.filter((o) => o.historical).map((o) => o.id))).toEqual([
      ['follow'],
      ['hold'],
      ['keep'],
      ['dig'],
      ['dry'],
      ['hold'],
    ]);
    const limits = M4.historyNotes.limits!.join('\n');
    expect(limits).toContain('What "historical" means in the choices');
    expect(limits).toContain('not an act on record');
    expect(limits).toContain('The game does not say any of these things happened to you');
    for (const node of M4.choices)
      for (const o of node.options) expect(o.label.length).toBeLessThanOrEqual(60);
  });

  it('fails the prisoners given up, the line broken and the powder gone, and keeps the rum a capped pass', () => {
    const fc = (id: string) => M4.failConditions.find((f) => f.id === id)!;
    expect(fc('fc-prisoners').outcome).toBe('o-fail-prisoners');
    expect(fc('fc-line').outcome).toBe('o-fail-line');
    expect(M4.failConditions.some((f) => f.id === 'fc-powder')).toBe(false);
    // Running out of rounds only fails the objective (a grade penalty), never the mission.
    expect(JSON.stringify(M4.objectives.find((o) => o.id === 'o-line')!.failWhen)).toContain(
      'ammoAtMost',
    );
    expect(fc('fc-prisoners').message).toContain('No source records');
    expect(M4.outcomes.find((o) => o.id === 'o-pass-rum')!.gradeCap).toBe('B');
    const aside = M4.choices[2]!.options.find((o) => o.id === 'aside')!;
    expect(aside.tone).toBe('dark');
    expect(aside.do).toContainEqual({ do: 'setFlag', flag: 'prisoners-lost', value: true });
    for (const [id, out] of [
      ['tr-end-clean', 'o-pass-line'],
      ['tr-end-rum', 'o-pass-rum'],
    ] as const) {
      const t = M4.triggers.find((x) => x.id === id)!;
      expect(t.do[t.do.length - 1]).toEqual({ do: 'endMission', outcome: out });
      expect(t.do.some((a) => a.do === 'cutscene' && a.cutscene === 'c-end')).toBe(true);
    }
  });

  it('shows the table as two cards: the French word, the English hearing, Washington signs', () => {
    const text = M4.dialogue['d-table']!.map((x) => x.text).join('\n');
    expect(text).toContain('"assassinat."');
    expect(text).toContain('"loss" or "death."');
    expect(text).toContain('Mackay signs first, then Washington');
    expect(M4.dialogue['d-table']).toHaveLength(2);
    const notes = M4.historyNotes.limits!.join('\n');
    expect(notes).toContain('The game does not say the translation was a lie or an honest error');
  });

  it('raises the trench from 0.2 to 0.5 m deep over the Meadows stage and sets the powder from the choice', () => {
    const acts = (id: string) => M4.triggers.find((t) => t.id === id)!.do;
    const water = (id: string) =>
      acts(id).flatMap((a) => (a.do === 'setWater' ? [[a.level, a.transitionSeconds]] : []));
    // Surface heights over a -0.75 m floor: 0.2 m deep is -0.55, 0.5 m deep is -0.25.
    expect(water('tr-attack')).toEqual([[-0.55, 1]]);
    expect(water('tr-rain')).toEqual([[-0.4, 120]]);
    expect(water('tr-evening')).toEqual([[-0.25, 90]]);
    expect(acts('tr-attack')).toContainEqual({ do: 'powderDry', dry: false });
    const node = M4.choices.find((c) => c.id === 'n-rain')!;
    const dry = (id: string) =>
      node.options
        .find((o) => o.id === id)!
        .do.flatMap((a) => (a.do === 'powderDry' ? [a.dry] : []));
    expect(dry('dry')).toEqual([true]);
    expect(dry('long')).toEqual([false]);
    expect(dry('rum')).toEqual([false]);
    expect(node.hesitate.do).toContainEqual({ do: 'powderDry', dry: false });
  });

  it('opens with a 42 s intro and keeps every cutscene dialogue inside its shots', () => {
    expect(M4.intro.seconds).toBe(shotSeconds('c-intro'));
    for (const c of M4.cutscenes) {
      if (c.dialogue) {
        const captions = M4.dialogue[c.dialogue]!.reduce(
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
    for (const node of M4.choices) {
      expect(node.hesitate.summary.length).toBeGreaterThan(0);
      for (const o of node.options) expect(o.summary.length).toBeGreaterThan(0);
    }
    const ids = new Set(M4.actors.map((a) => a.id));
    for (const line of lines)
      if (line.speaker !== 'narrator' && line.speaker !== 'player')
        expect(ids.has(line.speaker), line.speaker).toBe(true);
  });

  it('grades by conduct: objectives, optional and choices only, no kill score', () => {
    expect(M4.grading.metrics.map((m) => [m.metric, m.weight])).toEqual([
      ['objectives', 35],
      ['optional', 20],
      ['choices', 45],
    ]);
    const base: MissionStats = {
      primaryTotal: 5,
      primaryDone: 5,
      optionalTotal: 3,
      optionalDone: 0,
      elapsedSeconds: 800,
      shotsFired: 4,
      shotsHit: 0,
      detections: 0,
      losses: 0,
      choiceWeights: [],
    };
    const run = (s: Partial<MissionStats>, cap?: Parameters<typeof gradeMission>[2]) =>
      gradeMission(M4.grading, { ...base, ...s }, cap);
    expect(run({ optionalDone: 3, choiceWeights: [1, 1, 1, 1, 1, 1] }).grade).toBe('S');
    expect(run({ optionalDone: 3, choiceWeights: [1, 1, 1, 1, 1, 1] }, 'B').grade).toBe('B');
    expect(
      run({ primaryDone: 1, optionalDone: 0, choiceWeights: [-1, -0.75, -1, 0.25, -1, -0.75] })
        .grade,
    ).toBe('D');
  });

  it('keeps the History Notes card within 200 words, with limits and https sources', () => {
    const n = M4.historyNotes;
    expect(
      words(n.whatHappened) + n.dramatized.reduce((sum, s) => sum + words(s), 0),
    ).toBeLessThanOrEqual(200);
    expect(n.limits).toHaveLength(12);
    expect(n.sources).toHaveLength(12);
    for (const s of n.sources) expect(s.url).toMatch(/^https:\/\//);
    expect(new Set(n.sources.map((s) => s.url)).size).toBe(n.sources.length);
    expect(n.sources.some((s) => /wikipedia/i.test(s.url))).toBe(false);
  });

  it('carries no tool or AI name and no design-document wording in any player-visible text', () => {
    for (const [text, path] of visibleText(M4)) {
      expect(text, path).not.toMatch(/\b(claude|anthropic|opengame)\b/i);
      expect(text, path).not.toMatch(/\bAI\b/);
      expect(text, path).not.toMatch(/`|\bsection \d|\bthe sheet\b|\bsearch summar|\bADR\b/i);
    }
  });
});
