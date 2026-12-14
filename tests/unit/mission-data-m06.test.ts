import { describe, expect, it } from 'vitest';
import * as indexExports from '../../src/missions/data';
import { A2_OUTFITS, A2_REGISTRIES, A2_SOUNDS } from '../../src/missions/data/registries-a2';
import { M6 } from '../../src/missions/data/m06-edge-hill';
import { UNRELEASED_MISSIONS } from '../../src/missions/data/unreleased';
import { captionDurationMs } from '../../src/missions/captions';
import { gradeMission, type MissionStats } from '../../src/missions/grading';
import type { MissionDef } from '../../src/missions/schema';
import { collectScript, validateMission, visibleText } from '../../src/missions/validate';

const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;
const lines = Object.values(M6.dialogue).flat();
const playText = visibleText(M6)
  .filter(([, p]) => !p.startsWith('historyNotes'))
  .map(([t]) => t);
const shotSeconds = (id: string): number =>
  M6.cutscenes.find((c) => c.id === id)!.shots.reduce((sum, s) => sum + s.seconds, 0);

describe('M6 Edge Hill (mission data)', () => {
  const result = validateMission(M6, A2_REGISTRIES);

  it('has no validator errors and no warnings (every node has a marked option)', () => {
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.warnings).toEqual([]);
  });

  it('matches the script numbers', () => {
    expect(M6.id).toBe('a2-edge-hill');
    expect(M6.order).toBe(6);
    expect(M6.act).toBe(2);
    expect(M6.targetMinutes).toEqual([12, 15]);
    expect(M6.stages ?? []).toHaveLength(0);
    expect(M6.segments ?? []).toHaveLength(0);
    expect(M6.choices.map((c) => c.options.length)).toEqual([3, 3, 3, 3]);
    expect(M6.outcomes.filter((o) => o.kind === 'pass')).toHaveLength(2);
    expect(M6.outcomes.filter((o) => o.kind === 'fail')).toHaveLength(2);
    expect(M6.outcomes.filter((o) => o.kind === 'whatif')).toHaveLength(1);
    expect(M6.objectives.filter((o) => o.kind === 'primary')).toHaveLength(3);
    expect(M6.objectives.filter((o) => o.kind === 'optional')).toHaveLength(4);
    expect(M6.cutscenes.map((c) => c.id)).toEqual(['c-intro', 'c-ambush', 'c-sally', 'c-end']);
    expect(M6.meters!.map((m) => m.id)).toEqual(['thirst']);
  });

  it('is one hill on location set 3 inside the 0.5 to 1 km2 core, with no stream and no water run', () => {
    expect(M6.map.pack).toBe('set-03-frontier');
    expect(M6.map.terrain).toBe('set-03-frontier-m7');
    const [w, h] = M6.map.sizeMeters;
    expect((w * h) / 1e6).toBeCloseTo(0.9, 1);
    expect(M6.date.label).toBe('August 5 and 6, 1763');
    const all = [...M6.map.zones, ...M6.map.markers]
      .map((x) => `${x.id} ${x.label ?? ''}`)
      .join('\n');
    expect(all).not.toMatch(/stream|creek|run\b|spring|well|water/i);
    expect(M6.historyNotes.limits!.join('\n')).toContain('so there is no water run');
  });

  it('plays an invented unarmed civilian packhorse driver who is not in the sally', () => {
    expect(M6.role.historicalFigure).toBeUndefined();
    expect(M6.role.side).toBe('civilian');
    expect(M6.role.title).toContain('invented');
    expect(M6.role.loadout).toEqual([]);
    expect(M6.role.rounds).toBeUndefined();
    expect(A2_OUTFITS).toContain(M6.role.outfit);
    const { actions } = collectScript(M6);
    expect(actions.some(([a]) => a.do === 'weaponLock' || a.do === 'casualty')).toBe(false);
    expect(M6.dialogue['d-sally']!.map((x) => x.text).join('\n')).toContain(
      'You are not in the sally',
    );
  });

  it('is registered for tests and the pending list, not exported to the app (ADR 0014)', () => {
    expect(UNRELEASED_MISSIONS.map((m) => m.id)).toContain('a2-edge-hill');
    const exported = Object.values(indexExports).filter(
      (x): x is MissionDef => typeof x === 'object' && x !== null && 'historyNotes' in x,
    );
    expect(exported.map((m) => m.id)).not.toContain(M6.id);
  });

  describe('Native content (ADR 0021 D-47, 0022 D-48; native-nations.md 2.1 to 2.5, Tier A)', () => {
    it('has no playable Native role, no Native speech and no named Native person on stage', () => {
      expect(M6.role.side).not.toBe('native');
      const natives = [...M6.actors, ...M6.groups].filter((x) => x.side === 'native');
      const ids = new Set(natives.map((x) => x.id));
      expect(lines.filter((x) => ids.has(x.speaker))).toEqual([]);
      expect(M6.actors.filter((a) => a.side === 'native')).toEqual([]);
      for (const n of natives) {
        expect(n.camp, n.id).toBe('against-crown');
        expect(n.character).toBe('trade-cloth-man');
      }
      expect(playText.join('\n')).not.toMatch(/Keelyuskung/);
      expect(M6.historyNotes.limits!.join('\n')).toContain('Keelyuskung');
    });

    it('gives the ambush as a card with the Fort Pitt letter attributed, no count and no nation as besiegers', () => {
      const card = M6.dialogue['d-ambush']!.map((x) => x.text).join('\n');
      expect(card).toContain('Bouquet names no nation');
      expect(card).toContain('written by the British side');
      expect(card).toContain('its writer took them to be the ones who met the column');
      expect(card).toContain('Bouquet does not say so. The game gives no count and no speaker.');
      expect(card).not.toMatch(/\b\d{3,}\s+(fighters|men|warriors)\b/);
      expect(M6.dialogue['d-ambush']!.every((x) => x.speaker === 'narrator')).toBe(true);
    });

    it('tells the smallpox blankets only in the History Notes, attributed, with the dispute and no verdict', () => {
      const play = playText.join('\n');
      expect(play).not.toMatch(/blanket|smallpox|small pox|inoculat|innoculat/i);
      const limits = M6.historyNotes.limits!.join('\n');
      for (const q of [
        'Out of our regard to them we gave them two Blankets and an Handkerchief out of the Small Pox Hospital',
        'to Convey the Smallpox to the Indians',
        'Could it not be contrived to Send the Small Pox among those Disaffected Tribes of Indians?',
        'I will try to inocculate the Indians by means of Blankets that may fall in their hands',
        'You will Do well to try to Innoculate the Indians by means of Blanketts',
        'the documents currently available make no mention',
        'stemmed from multiple sources of infection',
        'The gift is documented; whether it caused an outbreak is disputed.',
      ])
        expect(limits, q).toContain(q);
      expect(limits).not.toMatch(/\b(murder\w*|genocide|myth)\b/i);
      expect(limits).toContain('none of these words is read as the narrator');
    });

    it('shows nothing of scalping or killing, uses no period slur and names no Native speaker', () => {
      const text = playText.join('\n');
      expect(text).not.toMatch(
        /\b(scalp\w*|tomahawk|massacre|savages?|barbarians?|warriors?|braves?|war ?paint|war ?whoop|war ?cry|squaw|feathers?|headdress)\b/i,
      );
      expect(text).toContain('"like a captive wolf"');
      expect(text).toContain('the game shows nothing of it');
      // "Indians" appears only in the Proclamation's own words and a nation's federal name.
      expect(
        text.replace(/the use of the said Indians|Delaware Tribe of Indians/g, ''),
      ).not.toMatch(/\bIndians\b/);
    });

    it('quotes the Proclamation and closes in the present tense with six nations whose own sites loaded', () => {
      const end = M6.dialogue['d-end']!.map((x) => x.text).join('\n');
      for (const q of [
        'for the use of the said Indians',
        'forthwith to remove themselves',
        '7 October 1763',
        'Fort Stanwix',
      ])
        expect(end, q).toContain(q);
      for (const n of [
        'Delaware Nation',
        'Delaware Tribe of Indians',
        'Shawnee Tribe',
        'Absentee-Shawnee Tribe',
        'Seneca-Cayuga Nation',
        'Wyandotte Nation',
      ])
        expect(end, n).toContain(n);
      expect(end).not.toContain('Eastern Shawnee');
      expect(end).toContain('are here today');
      expect(end).toContain('No nation was asked to review this mission');
      const urls = M6.historyNotes.sources.map((s) => s.url);
      for (const host of [
        'delawarenation-nsn.gov',
        'delawaretribe.org',
        'shawnee-nsn.gov',
        'astribe.com',
        'sctribe.com',
        'wyandotte-nation.org',
      ])
        expect(
          urls.some((u) => u.includes(host)),
          host,
        ).toBe(true);
      const all = visibleText(M6)
        .map(([t]) => t)
        .join('\n');
      expect(all).not.toMatch(/\b(reviewed by|approved by|endorsed by|in consultation with)\b/i);
      expect(M6.historyNotes.limits!.join('\n')).toContain(
        'No nation was contacted and none reviewed this mission',
      );
      expect(M6.historyNotes.limits!.join('\n')).toContain(
        "Eastern Shawnee Tribe's site would not load",
      );
    });

    it("keeps Neolin as a marked historians' summary and uses no id for a war cry, drum, flute or music", () => {
      const intro = M6.dialogue['d-intro']!.map((x) => x.text).join('\n');
      expect(intro).toContain('One summary of its causes');
      expect(intro).toContain('conversed with the Master of Life');
      expect(intro).toContain('the need to reject colonial society');
      for (const id of A2_SOUNDS)
        expect(id).not.toMatch(/whoop|cry|flute|music|chant|song|bagpipe/);
      const { actions } = collectScript(M6);
      for (const [a] of actions)
        if (a.do === 'playSound') expect(A2_SOUNDS as readonly string[]).toContain(a.sound);
      for (const c of M6.cutscenes)
        for (const q of c.cues ?? []) expect(A2_SOUNDS as readonly string[]).toContain(q.sound);
    });
  });

  it('quotes only the sources, each quotation attested to a source in the notes', () => {
    const sourceUrls = new Set(M6.historyNotes.sources.map((s) => s.url));
    const attested = lines.filter((x) => x.attested);
    for (const x of attested) expect(sourceUrls.has(x.attested!.url), x.text).toBe(true);
    const quoted = attested.map((x) => x.text).join('\n');
    for (const q of [
      "at one o'clock this afternoon, after a march of 17 miles",
      'primarily Delaware, Shawnee, Western Seneca, Mingo and some Ottawa',
      'including Rangers and Drivers',
      'stationed numerous sentinels and outposts',
      'Whatever our fate may be, I thought it necessary to give your Excellency this early information',
      'Surrounded ... at the distance of about 500 yards',
      'Distressed to the Last Degree, by a Total Want of Water',
      'mistaking these motions for a Retreat',
      'Stupified by Fear, hid themselves in the Bushes',
      'Sallied out',
      'like a captive wolf',
      'for the use of the said Indians',
    ])
      if (q.startsWith('primarily'))
        expect(quoted + M6.dialogue['d-ambush']!.map((x) => x.text).join(' ')).toContain(
          'Delaware, Shawnee, Western Seneca, Mingo and some Ottawa',
        );
      else expect(quoted, q).toContain(q);
    for (const x of lines) if (x.speaker !== 'narrator') expect(x.attested, x.text).toBeUndefined();
    expect(M6.historyNotes.dramatized.join('\n')).toContain('every line they speak are invented');
  });

  it('marks the likeliest reading at every node and says in the notes that it is not a recorded act', () => {
    expect(M6.choices.map((c) => c.options.filter((o) => o.historical).map((o) => o.id))).toEqual([
      ['bags'],
      ['keep'],
      ['rest'],
      ['stay'],
    ]);
    const limits = M6.historyNotes.limits!.join('\n');
    expect(limits).toContain('What "historical" means in the choices');
    expect(limits).toContain('not an act on record');
    expect(limits).toContain('The game does not say any of these things happened to you');
    for (const node of M6.choices)
      for (const o of node.options) expect(o.label.length).toBeLessThanOrEqual(80);
  });

  it('never scorns a driver: the slip is neutral in tone and a grade penalty only, running ends the day as a what-if', () => {
    const slip = M6.choices[2]!.options.find((o) => o.id === 'slip')!;
    expect(slip.tone).toBe('neutral');
    expect(slip.gradeWeight).toBeLessThan(0);
    expect(slip.do.some((a) => a.do === 'endMission')).toBe(false);
    expect(M6.dialogue['d-n3-slip']!.map((x) => x.text).join('\n')).toContain(
      'the game does not mock you',
    );
    const run = M6.choices[3]!.options.find((o) => o.id === 'run')!;
    expect(run.do).toContainEqual({ do: 'endMission', outcome: 'o-wi-trees' });
    expect(M6.outcomes.find((o) => o.id === 'o-wi-trees')!.kind).toBe('whatif');
    expect(M6.dialogue['d-n4-run']!.map((x) => x.text).join('\n')).toContain('Nobody mocks you');
    expect(M6.outcomes.find((o) => o.id === 'o-pass-slipped')!.gradeCap).toBe('B');
  });

  it('fails only on death or leaving the ring, and the lone march ends outside it', () => {
    const fc = (id: string) => M6.failConditions.find((f) => f.id === id)!;
    expect(fc('fc-dead').outcome).toBe('o-fail-down');
    expect(fc('fc-outside').outcome).toBe('o-fail-open');
    expect(JSON.stringify(fc('fc-outside').when)).toContain('z-ring-wide');
    const alone = M6.choices[0]!.options.find((o) => o.id === 'alone')!;
    expect(alone.tone).toBe('dark');
    expect(alone.do).toContainEqual({ do: 'endMission', outcome: 'o-fail-open' });
    for (const [id, out] of [
      ['tr-end-clean', 'o-pass-ring'],
      ['tr-end-slipped', 'o-pass-slipped'],
    ] as const) {
      const t = M6.triggers.find((x) => x.id === id)!;
      expect(t.do[t.do.length - 1]).toEqual({ do: 'endMission', outcome: out });
      expect(t.do.some((a) => a.do === 'cutscene' && a.cutscene === 'c-end')).toBe(true);
    }
  });

  it('makes water the pressure through a thirst meter, with no water source and no fail on the meter', () => {
    const meter = M6.meters![0]!;
    expect(meter.rate).toBeGreaterThan(0);
    const give = M6.choices[1]!.options.find((o) => o.id === 'give')!;
    expect(give.do.some((a) => a.do === 'meter' && (a.add ?? 0) > 0)).toBe(true);
    expect(JSON.stringify(M6.failConditions)).not.toContain('thirst');
    const w = (n: number, id: string) =>
      M6.choices[n]!.options.find((o) => o.id === id)!.gradeWeight;
    expect(w(1, 'give')).toBe(1);
    expect(w(1, 'drink')).toBeLessThan(0);
    expect(w(0, 'bags')).toBe(1);
    expect(w(3, 'stay')).toBe(1);
    expect(w(3, 'run')).toBe(-1);
  });

  it('opens with a 42 s intro and keeps every cutscene dialogue inside its shots', () => {
    expect(M6.intro.seconds).toBe(shotSeconds('c-intro'));
    for (const c of M6.cutscenes) {
      if (c.dialogue) {
        const captions = M6.dialogue[c.dialogue]!.reduce(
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
    for (const node of M6.choices) {
      expect(node.hesitate.summary.length).toBeGreaterThan(0);
      for (const o of node.options) expect(o.summary.length).toBeGreaterThan(0);
    }
    const ids = new Set(M6.actors.map((a) => a.id));
    for (const line of lines)
      if (line.speaker !== 'narrator' && line.speaker !== 'player')
        expect(ids.has(line.speaker), line.speaker).toBe(true);
    // Bouquet and Major Campbell speak no line.
    expect(lines.filter((x) => x.speaker === 'bouquet')).toEqual([]);
  });

  it('grades by conduct: objectives, optional and choices only, no kill score', () => {
    expect(M6.grading.metrics.map((m) => [m.metric, m.weight])).toEqual([
      ['objectives', 35],
      ['optional', 20],
      ['choices', 45],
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
      gradeMission(M6.grading, { ...base, ...s }, cap);
    expect(run({ optionalDone: 4, choiceWeights: [1, 1, 1, 1] }).grade).toBe('S');
    expect(run({ optionalDone: 4, choiceWeights: [1, 1, 1, 1] }, 'B').grade).toBe('B');
    expect(run({ primaryDone: 1, choiceWeights: [-1, -0.75, -0.75, -1] }).grade).toBe('D');
  });

  it('keeps the History Notes card within 200 words, with limits and https sources', () => {
    const n = M6.historyNotes;
    expect(
      words(n.whatHappened) + n.dramatized.reduce((sum, s) => sum + words(s), 0),
    ).toBeLessThanOrEqual(200);
    expect(n.limits).toHaveLength(12);
    expect(n.sources).toHaveLength(15);
    for (const s of n.sources) expect(s.url).toMatch(/^https:\/\//);
    expect(new Set(n.sources.map((s) => s.url)).size).toBe(n.sources.length);
    expect(n.sources.some((s) => /wikipedia/i.test(s.url))).toBe(false);
  });

  it('carries no tool or AI name and no design-document wording in any player-visible text', () => {
    for (const [text, path] of visibleText(M6)) {
      expect(text, path).not.toMatch(/\b(claude|anthropic|opengame)\b/i);
      expect(text, path).not.toMatch(/\bAI\b/);
      expect(text, path).not.toMatch(/`|\bsection \d|\bthe sheet\b|\bsearch summar|\bADR\b/i);
    }
  });
});
