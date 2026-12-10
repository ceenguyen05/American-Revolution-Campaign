import { describe, expect, it } from 'vitest';
import * as indexExports from '../../src/missions/data';
import { SLICE_SOUNDS } from '../../src/missions/data/registries';
import { A4_REGISTRIES, A4_SOUNDS } from '../../src/missions/data/registries-a4';
import { M13 } from '../../src/missions/data/m13-breeds-hill';
import { UNRELEASED_MISSIONS } from '../../src/missions/data/unreleased';
import { captionDurationMs } from '../../src/missions/captions';
import { gradeMission, type MissionStats } from '../../src/missions/grading';
import type { MissionDef } from '../../src/missions/schema';
import { collectScript, validateMission, visibleText } from '../../src/missions/validate';

const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;
const lines = Object.values(M13.dialogue).flat();
const allText = visibleText(M13).map(([t]) => t);
const shotSeconds = (id: string): number =>
  M13.cutscenes.find((c) => c.id === id)!.shots.reduce((sum, s) => sum + s.seconds, 0);

describe("M13 Breed's Hill (mission data)", () => {
  const result = validateMission(M13, A4_REGISTRIES);

  it('has no validator errors and no warnings', () => {
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('matches the script numbers', () => {
    expect(M13.id).toBe('a4-breeds-hill');
    expect(M13.order).toBe(13);
    expect(M13.act).toBe(4);
    expect(M13.targetMinutes).toEqual([12, 15]);
    expect(M13.stages).toBeUndefined();
    expect(M13.segments).toHaveLength(1);
    expect(M13.choices.map((c) => c.options.length)).toEqual([3, 4, 3]);
    expect(M13.outcomes).toHaveLength(5);
    expect(M13.outcomes.filter((o) => o.kind === 'pass')).toHaveLength(2);
    expect(M13.outcomes.filter((o) => o.kind === 'fail')).toHaveLength(2);
    expect(M13.outcomes.filter((o) => o.kind === 'whatif')).toHaveLength(1);
    expect(M13.objectives.filter((o) => o.kind === 'primary')).toHaveLength(6);
    expect(M13.objectives.filter((o) => o.kind === 'optional')).toHaveLength(5);
    expect(M13.failConditions).toHaveLength(3);
    expect(M13.checkpoints).toHaveLength(8);
    expect(M13.cutscenes).toHaveLength(5);
    expect(Object.keys(M13.dialogue)).toHaveLength(37);
    expect(lines).toHaveLength(80);
    expect(M13.actors).toHaveLength(9);
    expect(M13.groups).toHaveLength(9);
  });

  it('names the set pack, the crop and the 1.0 km2 window (S-50)', () => {
    expect(M13.map.pack).toBe('set-04-boston');
    expect(M13.map.terrain).toBe('set-04-boston-m6');
    expect(M13.map.sizeMeters[0] * M13.map.sizeMeters[1]).toBe(1_000_000);
  });

  it('plays a militiaman with 15 rounds and no bayonet, then Salem Poor with 2', () => {
    expect(M13.role.sex).toBe('male');
    expect(M13.role.side).toBe('patriot');
    expect(M13.role.rounds).toBe(15);
    expect(M13.role.loadout).not.toContain('bayonet');
    const seg = M13.segments![0]!;
    expect(seg.role.historicalFigure).toBe('poor-salem');
    expect(seg.role.rounds).toBe(2);
    expect(seg.card.date.label).toBe('June 17, 1775, late afternoon');
    expect(seg.card.place.name).toBe("Breed's Hill, Charlestown");
  });

  it('is registered for tests and the pending list, not exported to the app (ADR 0014)', () => {
    expect(UNRELEASED_MISSIONS.map((m) => m.id)).toContain('a4-breeds-hill');
    const exported = Object.values(indexExports).filter(
      (x): x is MissionDef => typeof x === 'object' && x !== null && 'historyNotes' in x,
    );
    expect(exported.map((m) => m.id)).not.toContain(M13.id);
  });

  it('adds its names beside the slice lists and never inside them', () => {
    for (const id of A4_SOUNDS) expect(SLICE_SOUNDS as readonly string[]).not.toContain(id);
    expect(A4_REGISTRIES.sounds).toContain('snd-ship-gun');
    expect(A4_REGISTRIES.sounds).toContain('snd-volley-bridge-militia');
    expect(A4_REGISTRIES.characters).toContain('militia-officer');
  });

  describe('Native content (ADR 0022, Tier A rail fence card)', () => {
    it('has no Native actor, group, role or camp', () => {
      const cast = [...M13.actors, ...M13.groups];
      expect(cast.filter((x) => x.side === 'native')).toEqual([]);
      expect(cast.filter((x) => x.camp !== undefined)).toEqual([]);
      expect(M13.role.side).not.toBe('native');
      expect(M13.segments!.every((s) => s.role.side !== 'native')).toBe(true);
    });

    it('prints no language-form self-name and no loaded word', () => {
      const text = allText.join('\n');
      for (const name of ['Lunaapeew', 'Mohkhotenok', 'Kanien', 'Onyota'])
        expect(text).not.toContain(name);
      expect(text).not.toMatch(/\bwarriors?\b/i);
      expect(text).not.toMatch(/\bsavages?\b/i);
      const stripped = text.replace(/American Indian/g, '');
      expect(stripped).not.toMatch(/\bIndians?\b/);
    });

    it('keeps the rail fence card narrator-only, with the five script lines and no unsourced claim', () => {
      const card = M13.dialogue['d-fence-card']!;
      expect(card).toHaveLength(5);
      expect(new Set(card.map((x) => x.speaker))).toEqual(new Set(['narrator']));
      expect(card[1]!.text).toContain('Samuel Ashbow Jr. and Jonathan Occum');
      expect(card[2]!.text).toContain('the records do not say where');
      expect(card[3]!.text).toContain('is believed to have died');
      expect(card[3]!.text).not.toMatch(/first Native/i);
      expect(card[4]!.text).toContain('are present today');
      // No man at the fence speaks and the cutscene holds the camera on the fence, not a face.
      expect(M13.actors.filter((a) => /durkee|ashbow|occum|paugenit|ephraim/i.test(a.id))).toEqual(
        [],
      );
      expect(M13.cutscenes.find((c) => c.id === 'c-fence')!.dialogue).toBe('d-fence-card');
    });

    it('never claims a nation reviewed anything: the one mention is a denial', () => {
      const hits = visibleText(M13).filter(([t]) => /review|approv|endors|consult/i.test(t));
      expect(hits.map(([, p]) => p)).toHaveLength(1);
      expect(hits[0]![1]).toMatch(/^historyNotes\.limits\[/);
      expect(hits[0]![0]).toMatch(/no nation was contacted, none has reviewed this mission/);
    });

    it('quotes the Stockbridge-Munsee Community only in the limits (the card has no room), attributed', () => {
      const hits = visibleText(M13).filter(([t]) => /Mohicans serve/.test(t));
      expect(hits.map(([, p]) => p)).toEqual(['historyNotes.limits[5]']);
      for (const [t] of hits) expect(t).toContain("Stockbridge-Munsee Community's");
    });
  });

  describe('R-25: the 5th Foot and the Marines', () => {
    it('names no regiment number and no wing for either, in any player-visible text', () => {
      const text = allText.join('\n');
      expect(text).not.toMatch(/\b5th\b|\bFifth\b/);
      expect(text).not.toMatch(/\b(1st|2nd|first|second) Battalion\b/i);
      expect(text).not.toMatch(/\bMitchell\b/);
      expect(text).not.toMatch(/\bgosling\b|\bgreen facings\b/i);
    });

    it("mentions the Marines only on the breach card, as Pitcairn's corps", () => {
      const hits = visibleText(M13).filter(([t]) => /Marines?/.test(t));
      expect(hits).toHaveLength(1);
      expect(hits[0]![1]).toMatch(/\.text$/);
      expect(hits[0]![0]).toBe(
        'Dr. Joseph Warren was killed in the last fight. Major John Pitcairn of the Marines was mortally wounded at the redoubt.',
      );
    });

    it('keeps Pitcairn, Warren, Howe, Stark, Putnam and Durkee out of the cast and out of speech', () => {
      const names = /pitcairn|warren|howe|stark|putnam|knowlton|gridley|durkee|mitchell/i;
      expect(M13.actors.filter((a) => names.test(a.id) || names.test(a.name))).toEqual([]);
      for (const line of lines) expect(line.speaker, line.text).not.toMatch(names);
    });
  });

  it('gives Prescott four spoken lines that restate his letter, and attests the quoted words', () => {
    const prescott = lines.filter((x) => x.speaker === 'prescott');
    expect(prescott).toHaveLength(4);
    const ids = new Set(M13.actors.map((a) => a.id));
    for (const line of lines)
      if (line.speaker !== 'narrator' && line.speaker !== 'player')
        expect(ids.has(line.speaker), line.speaker).toBe(true);
    const sourceUrls = new Set(M13.historyNotes.sources.map((s) => s.url));
    for (const line of lines)
      if (line.attested) expect(sourceUrls.has(line.attested.url), line.text).toBe(true);
    const attested = lines.filter((x) => x.attested);
    expect(attested).toHaveLength(9);
    // Every quoted fragment keeps the letter's own spelling.
    const quoted = attested.map((x) => x.text).join('\n');
    for (const q of [
      'Intrenchmant',
      'Amunition being nearly exausted',
      "Jump'd over the wall",
      'very few Bayonets',
      'behaved like an experienced officer, as well as an excellent soldier',
      'fell gloriously fighting for his Country',
    ])
      expect(quoted).toContain(q);
  });

  it('keeps the grade a measure of discipline: no kill score, no time, no accuracy', () => {
    expect(M13.grading.metrics.map((m) => [m.metric, m.weight])).toEqual([
      ['objectives', 30],
      ['optional', 25],
      ['choices', 25],
      ['casualties', 20],
    ]);
    expect(M13.grading.metrics.reduce((sum, m) => sum + m.weight, 0)).toBe(100);
    const losses = [...M13.actors, ...M13.groups].filter((x) => x.countsAsLoss);
    expect(losses.map((x) => x.id)).toEqual(['neighbour-1', 'neighbour-poor']);
  });

  it('reads the cartridge count only through ammoAtMost and the first shot through playerFired', () => {
    const kinds = collectScript(M13).conditions.map(([c]) => c.kind);
    expect(kinds).toContain('ammoAtMost');
    expect(kinds).toContain('playerFired');
    const { actions } = collectScript(M13);
    expect(actions.some(([a]) => a.do === 'setFlag' && /^rounds/.test(a.flag))).toBe(false);
  });

  it('puts the what-if at N2 `parapet` and ends it with no grade', () => {
    const parapet = M13.choices[1]!.options.find((o) => o.id === 'parapet')!;
    expect(parapet.tone).toBe('dark');
    expect(parapet.historical).toBeUndefined();
    expect(parapet.do).toContainEqual({ do: 'endMission', outcome: 'o-wi-parapet' });
    expect(M13.outcomes.find((o) => o.id === 'o-wi-parapet')!.kind).toBe('whatif');
    const gone = M13.outcomes.find((o) => o.id === 'o-pass-gone')!;
    expect(gone.gradeCap).toBe('C');
  });

  it('marks the historical option at every node and keeps hold-fire the best N1 choice', () => {
    expect(M13.choices.map((c) => c.options.filter((o) => o.historical).map((o) => o.id))).toEqual([
      ['hold'],
      ['fight'],
      ['help'],
    ]);
    expect(M13.choices[0]!.options.map((o) => o.gradeWeight)).toEqual([1, -0.25, -0.75]);
    expect(M13.choices[1]!.options.map((o) => o.gradeWeight)).toEqual([1, 0, -0.75, 0]);
    expect(M13.choices[2]!.options.map((o) => o.gradeWeight)).toEqual([1, 0, -0.75]);
    for (const node of M13.choices)
      for (const o of node.options) expect(o.label.length).toBeLessThanOrEqual(60);
  });

  it('shows the Warren and Pitcairn card before the breach and holds it to 160 characters', () => {
    const breach = M13.triggers.find((t) => t.id === 'tr-breach')!;
    const order = breach.do.map((a) => a.do);
    expect(order.indexOf('showCard')).toBeLessThan(order.indexOf('playDialogue'));
    const card = breach.do.find((a) => a.do === 'showCard');
    expect(card && card.do === 'showCard' ? card.text!.length : 999).toBeLessThanOrEqual(160);
  });

  it('opens with a 60 s intro, a dawn cutscene and a midnight card', () => {
    expect(M13.intro.seconds).toBe(60);
    expect(shotSeconds('c-intro')).toBe(60);
    expect(shotSeconds('c-dawn')).toBe(30);
    expect(shotSeconds('c-fence')).toBe(39);
    expect(shotSeconds('c-parapet')).toBe(10);
    expect(shotSeconds('c-end')).toBe(40);
    const start = M13.triggers.find((t) => t.id === 'tr-start')!;
    expect(start.do[0]).toMatchObject({ do: 'showCard', seconds: 4 });
    const dawn = M13.triggers.find((t) => t.id === 'tr-dawn')!;
    const kinds = dawn.do.map((a) => a.do);
    expect(kinds.indexOf('showCard')).toBeLessThan(kinds.indexOf('cutscene'));
  });

  it('keeps every cutscene dialogue inside its shots and every cue inside its cutscene', () => {
    for (const c of M13.cutscenes) {
      if (c.dialogue) {
        const captions = M13.dialogue[c.dialogue]!.reduce(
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
    expect(shouted).toContain('Down behind the wall!');
    expect(shouted).toContain('The wall is down! Out by the rear!');
    for (const node of M13.choices) {
      expect(node.hesitate.summary.length).toBeGreaterThan(0);
      for (const o of node.options) expect(o.summary.length).toBeGreaterThan(0);
    }
    expect(lines.filter((x) => x.to !== undefined).length).toBeGreaterThan(30);
  });

  it('grades the script worked examples (section 7.2)', () => {
    const base: MissionStats = {
      primaryTotal: 6,
      primaryDone: 6,
      optionalTotal: 5,
      optionalDone: 0,
      elapsedSeconds: 640,
      shotsFired: 0,
      shotsHit: 0,
      detections: 0,
      losses: 0,
      choiceWeights: [],
    };
    const run = (s: Partial<MissionStats>) => gradeMission(M13.grading, { ...base, ...s });
    expect(run({ optionalDone: 5, choiceWeights: [1, 1, 1] })).toEqual({ score: 100, grade: 'S' });
    expect(run({ optionalDone: 3, choiceWeights: [1, 1, 0] }).grade).toBe('A');
    expect(run({ optionalDone: 2, choiceWeights: [1, 0, 0], losses: 1 }).grade).toBe('B');
    expect(run({ primaryDone: 5, optionalDone: 3, choiceWeights: [1, 0, 1] }).grade).toBe('A');
    expect(run({ primaryDone: 5, optionalDone: 1, choiceWeights: [1, -0.75, 0] }).grade).toBe('B');
    expect(
      run({ primaryDone: 5, optionalDone: 1, choiceWeights: [-0.25, 0, 0], losses: 1 }).grade,
    ).toBe('C');
    expect(
      run({ primaryDone: 5, optionalDone: 0, choiceWeights: [0, -0.25, 0], losses: 2 }).grade,
    ).toBe('D');
  });

  it('keeps the History Notes card within 200 words, with limits and https sources', () => {
    const n = M13.historyNotes;
    expect(
      words(n.whatHappened) + n.dramatized.reduce((sum, s) => sum + words(s), 0),
    ).toBeLessThanOrEqual(200);
    expect(n.limits).toHaveLength(11);
    expect(n.sources).toHaveLength(15);
    for (const s of n.sources) expect(s.url).toMatch(/^https:\/\//);
    expect(new Set(n.sources.map((s) => s.url)).size).toBe(n.sources.length);
    expect(n.sources.some((s) => /wikipedia/i.test(s.url))).toBe(false);
  });

  it('carries no tool or AI name and no design-document wording in any player-visible text', () => {
    for (const [text, path] of visibleText(M13)) {
      expect(text, path).not.toMatch(/\b(claude|anthropic|opengame)\b/i);
      expect(text, path).not.toMatch(/\bAI\b/);
      expect(text, path).not.toMatch(/`|\bsection \d|\bthe sheet\b|\bsearch summar|\bADR\b/i);
    }
  });
});
