import { describe, expect, it } from 'vitest';
import * as indexExports from '../../src/missions/data';
import { UNRELEASED_MISSIONS } from '../../src/missions/data/unreleased';
import { SLICE_SOUNDS } from '../../src/missions/data/registries';
import { M23_REGISTRIES, M23_SOUNDS } from '../../src/missions/data/registries-m23';
import { M23 } from '../../src/missions/data/m23-redoubt-10';
import { captionDurationMs } from '../../src/missions/captions';
import { gradeMission, type MissionStats } from '../../src/missions/grading';
import { MissionRuntime } from '../../src/missions/runtime';
import type { MissionEvent } from '../../src/missions/runtime-api';
import type { Condition, MissionDef } from '../../src/missions/schema';
import { collectScript, validateMission, visibleText } from '../../src/missions/validate';
import { FakeHost } from './fixtures/fake-mission-host';

const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;
const lines = Object.values(M23.dialogue).flat();
const shotSeconds = (id: string): number =>
  M23.cutscenes.find((c) => c.id === id)!.shots.reduce((sum, s) => sum + s.seconds, 0);
const captionSeconds = (id: string): number =>
  M23.dialogue[id]!.reduce((sum, line) => sum + captionDurationMs(line) / 1000, 0);
const failed = (calls: string[], id: string): boolean =>
  calls.some((c) => c.startsWith(`setObjective ${id} failed`));
const trigger = (id: string) => M23.triggers.find((t) => t.id === id)!;
const SILENT = [
  'hamilton',
  'gimat',
  'laurens',
  'campbell',
  'washington',
  'rochambeau',
  'ohara',
  'lincoln',
];

describe('M23 Redoubt 10 (mission data)', () => {
  const result = validateMission(M23, M23_REGISTRIES);

  it('has no validator errors and no warnings', () => {
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('matches the script numbers', () => {
    expect(M23.id).toBe('a6-redoubts');
    expect(M23.order).toBe(23);
    expect(M23.act).toBe(6);
    expect(M23.targetMinutes).toEqual([12, 15]);
    expect(M23.stages?.map((s) => s.id)).toEqual(['st-field']);
    expect(M23.segments?.map((s) => s.id)).toEqual(['seg-french']);
    expect(M23.choices.map((c) => c.id)).toEqual(['n-approach', 'n-abatis', 'n-inside', 'n-fr']);
    expect(M23.choices.map((c) => c.options.length)).toEqual([4, 3, 3, 3]);
    expect(M23.outcomes.map((o) => [o.id, o.kind])).toEqual([
      ['o-pass-redoubt', 'pass'],
      ['o-fail-killed', 'fail'],
      ['o-fail-left', 'fail'],
      ['o-wi-shot', 'whatif'],
    ]);
    expect(M23.objectives.filter((o) => o.kind === 'primary')).toHaveLength(5);
    expect(M23.objectives.filter((o) => o.kind === 'optional')).toHaveLength(4);
    expect(M23.failConditions.map((f) => [f.id, f.outcome])).toEqual([
      ['fc-killed', 'o-fail-killed'],
      ['fc-left', 'o-fail-left'],
      ['fc-left-fr', 'o-fail-left'],
    ]);
    expect(M23.checkpoints).toHaveLength(5);
    expect(M23.cutscenes.map((c) => c.id)).toEqual([
      'c-intro',
      'c-shot',
      'c-dig',
      'c-surrender',
      'c-cards',
    ]);
    expect(M23.actors).toHaveLength(18);
    expect(M23.groups).toHaveLength(14);
    expect(lines).toHaveLength(100);
  });

  it('names the set pack, the crops and the sizes (S-50), and an autumn dusk start', () => {
    expect(M23.map.pack).toBe('set-10-yorktown');
    expect(M23.map.terrain).toBe('set-10-yorktown-m1');
    expect(M23.map.sizeMeters).toEqual([1000, 800]);
    const stage = M23.stages![0]!;
    expect(stage.map.pack).toBe('set-10-yorktown');
    expect(stage.map.terrain).toBe('set-10-yorktown-m2');
    expect(stage.map.sizeMeters).toEqual([800, 625]);
    expect(stage.map.bounded).toBe(true);
    expect((stage.map.sizeMeters[0] * stage.map.sizeMeters[1]) / 1e6).toBeCloseTo(0.5, 2);
    expect(stage.card?.date.start).toBe('1781-10-19');
    expect(stage.environment).toEqual({ startHour: 14, weather: 'clear' });
    expect(M23.date).toEqual({
      start: '1781-10-14',
      end: '1781-10-19',
      label: 'October 14, 1781, evening',
    });
    expect(M23.environment).toEqual({ startHour: 17.6, weather: 'clear', season: 'autumn' });
    expect(M23.segments![0]!.card.date.start).toBe('1781-10-14');
  });

  it("plays a male private of Gimat's battalion with an empty musket, a bayonet and 20 rounds", () => {
    expect(M23.role).toMatchObject({
      sex: 'male',
      side: 'patriot',
      outfit: 'continental-light-infantry',
      loadout: ['continental-musket', 'bayonet', 'cartridge-box'],
      rounds: 20,
      loaded: false,
    });
    expect(M23.segments![0]!.role).toMatchObject({
      sex: 'male',
      side: 'french',
      outfit: 'french-grenadier',
      rounds: 20,
    });
    expect(M23.segments![0]!.role.loaded).toBeUndefined();
  });

  it('is registered for tests, not exported to the app (ADR 0014)', () => {
    const exported = Object.values(indexExports).filter(
      (x): x is MissionDef => typeof x === 'object' && x !== null && 'historyNotes' in x,
    );
    expect(exported.map((m) => m.id)).not.toContain(M23.id);
    expect(UNRELEASED_MISSIONS.map((m) => m.id)).toContain('a6-redoubts');
  });

  it('adds five sound names beside the slice lists, plays each, and has no music', () => {
    for (const id of M23_SOUNDS) expect(SLICE_SOUNDS as readonly string[]).not.toContain(id);
    const played = [
      ...collectScript(M23).actions.flatMap(([a]) => (a.do === 'playSound' ? [a.sound] : [])),
      ...M23.cutscenes.flatMap((c) => (c.cues ?? []).map((q) => q.sound)),
    ];
    for (const id of M23_SOUNDS) expect(played, id).toContain(id);
    expect(played.filter((s) => /music/.test(s))).toEqual([]);
  });

  describe('the alertness ladder, the empty musket and the surrender', () => {
    it('steps alertness 0, 1, 3, 1, 0, 1, 3, 0 and fogs the night after a clear dusk', () => {
      const levels = collectScript(M23).actions.flatMap(([a]) =>
        a.do === 'setAlertness' ? [a.level] : [],
      );
      expect(levels).toEqual([0, 1, 3, 1, 0, 1, 3, 0]);
      const envs = collectScript(M23).actions.flatMap(([a]) =>
        a.do === 'setEnvironment' ? [a] : [],
      );
      expect(envs.map((e) => [e.hour, e.weather, e.transitionSeconds])).toEqual([
        [17.6, 'clear', 1],
        [19.4, 'fog', 20],
        [19.4, 'fog', 2],
        [3, 'fog', 3],
      ]);
    });

    it('locks reloading at the start, lifts it for the ditch, the fall of the work and the French', () => {
      expect(trigger('tr-start').do).toContainEqual({ do: 'weaponLock', reload: true });
      expect(trigger('tr-ditch-load').when).toEqual({
        kind: 'all',
        of: [
          { kind: 'inZone', zone: 'z-ditch' },
          { kind: 'flag', flag: 'load-ditch' },
        ],
      });
      for (const id of ['tr-ditch-load', 'tr-fall', 'tr-fr-start'])
        expect(trigger(id).do, id).toContainEqual({ do: 'weaponLock', reload: false });
    });

    it('keeps `tr-noise` as the data fallback for a shot before the ditch', () => {
      expect(JSON.stringify(trigger('tr-noise').when)).toContain('playerFired');
      expect(trigger('tr-noise').do).toContainEqual({ do: 'addDetection' });
      expect(trigger('tr-spot').do).toContainEqual({ do: 'addDetection' });
      expect(trigger('tr-van').do).not.toContainEqual({ do: 'addDetection' });
    });

    it('has the garrison yield with the surrender behaviour and sets no player harm on them', () => {
      const acts = trigger('tr-fall').do;
      for (const g of ['g-gar-10', 'sentry-10', 'surr-1', 'campbell'])
        expect(acts).toContainEqual({ do: 'setBehavior', target: g, behavior: 'surrender' });
      expect(trigger('tr-fr-end').do).toContainEqual({
        do: 'setBehavior',
        target: 'g-gar-9',
        behavior: 'surrender',
      });
    });

    it('wounds Gimat and the wounded man by `casualty`, never by a loss', () => {
      for (const t of ['wounded-lt', 'gimat'])
        expect(trigger('tr-discovered').do).toContainEqual({
          do: 'casualty',
          target: t,
          state: 'wounded',
        });
      expect(M23.groups.filter((g) => g.countsAsLoss).map((g) => g.id)).toEqual(['g-mess']);
      expect(M23.actors.every((a) => a.essential && a.countsAsLoss !== true)).toBe(true);
    });

    it('hands off to the French segment after the work and to the stage after the digging', () => {
      const seg = trigger('tr-segment').do;
      const sw = seg.findIndex((a) => a.do === 'switchRole');
      expect(seg[sw]).toEqual({ do: 'switchRole', segment: 'seg-french' });
      // `seg-fr` is set after the role change so the segment's own trigger runs in the new role.
      expect(seg[sw + 1]).toEqual({ do: 'setFlag', flag: 'seg-fr', value: true });
      const field = trigger('tr-field').do;
      expect(field[0]).toEqual({ do: 'enterStage', stage: 'st-field' });
      expect(field.at(-1)).toEqual({ do: 'cutscene', cutscene: 'c-surrender' });
      const tail = [trigger('tr-fr-end'), trigger('tr-field'), trigger('tr-cards')].flatMap((t) =>
        t.do.flatMap((a) => (a.do === 'cutscene' ? [a.cutscene] : [])),
      );
      expect(tail).toEqual(['c-dig', 'c-surrender', 'c-cards']);
    });

    it('puts the four riders and the three crowd groups on the field stage only', () => {
      expect(M23.actors.filter((a) => a.stage === 'st-field').map((a) => [a.id, a.mount])).toEqual([
        ['washington', 'horse-bay'],
        ['rochambeau', 'horse-saddle'],
        ['ohara', 'horse-officer'],
        ['lincoln', 'horse-saddle'],
      ]);
      expect(M23.groups.filter((g) => g.stage === 'st-field').map((g) => g.id)).toEqual([
        'g-am-line',
        'g-fr-line',
        'g-brit-col',
        'g-crowd',
      ]);
    });
  });

  describe('objectives, flags and choices', () => {
    it('switches on every objective a trigger can complete', () => {
      const { actions } = collectScript(M23);
      const on = new Set(
        actions.flatMap(([a]) =>
          a.do === 'setObjective' && a.state === 'active' ? [a.objective] : [],
        ),
      );
      for (const o of M23.objectives)
        expect(o.initiallyActive === true || on.has(o.id), o.id).toBe(true);
      expect(M23.objectives.filter((o) => o.initiallyActive).map((o) => o.id)).toEqual(['o-form']);
    });

    it('closes failed objectives with a `failWhen` flag, not with a failing option', () => {
      const { actions } = collectScript(M23);
      expect(actions.filter(([a]) => a.do === 'setObjective' && a.state === 'failed')).toEqual([]);
      const by = (id: string) => M23.objectives.find((o) => o.id === id)!;
      expect(by('o-advance').failWhen).toEqual({ kind: 'flag', flag: 'noise' });
      expect(by('o-r9').failWhen).toEqual({ kind: 'flag', flag: 'fr-down' });
      expect(by('o-secure').failWhen).toEqual({ kind: 'flag', flag: 'left-prisoners' });
      expect(by('o-spare').failWhen).toEqual({ kind: 'flag', flag: 'left-prisoners' });
    });

    it('sets every flag a condition reads', () => {
      const { actions, conditions } = collectScript(M23);
      const set = new Set(
        actions.flatMap(([a]) => (a.do === 'setFlag' || a.do === 'addFlag' ? [a.flag] : [])),
      );
      const read: string[] = [];
      const walk = (c: Condition): void => {
        if (c.kind === 'flag' || c.kind === 'flagAtLeast') read.push(c.flag);
        if (c.kind === 'all' || c.kind === 'any') c.of.forEach(walk);
        if (c.kind === 'not') walk(c.of);
      };
      for (const [c] of conditions) walk(c);
      for (const f of new Set(read)) expect(set.has(f), f).toBe(true);
    });

    it('carries the script weights and marks the historical options', () => {
      expect(M23.choices.map((c) => c.options.map((o) => o.gradeWeight))).toEqual([
        [1, 0, -0.75, 0],
        [1, 0, -0.75],
        [1, 0, -0.75],
        [1, 0, -0.75],
      ]);
      expect(M23.choices.map((c) => c.hesitate.gradeWeight)).toEqual([-0.25, -0.25, -0.25, -0.25]);
      expect(
        M23.choices.map((c) => c.options.filter((o) => o.historical).map((o) => o.id)),
      ).toEqual([['silent', 'ditch'], ['over', 'gap'], ['spare'], ['hold']]);
      for (const node of M23.choices)
        for (const o of node.options) expect(o.label.length).toBeLessThanOrEqual(60);
    });

    it('sets the node flag on every option and hesitate result except the what-if', () => {
      const flags = ['n1-done', 'n2-done', 'n3-done', 'n4-done'];
      M23.choices.forEach((node, i) => {
        for (const o of node.options) {
          if (o.id === 'shot') continue;
          expect(
            o.do.some((a) => a.do === 'setFlag' && a.flag === flags[i]),
            `${node.id}.${o.id}`,
          ).toBe(true);
        }
        expect(node.hesitate.do.some((a) => a.do === 'setFlag' && a.flag === flags[i])).toBe(true);
      });
      const shot = M23.choices[0]!.options.find((o) => o.id === 'shot')!;
      expect(shot.tone).toBe('dark');
      expect(shot.do).toContainEqual({ do: 'cutscene', cutscene: 'c-shot' });
      expect(shot.do).toContainEqual({ do: 'endMission', outcome: 'o-wi-shot' });
    });

    it('offers `leave` as the third N3 option, with no invented cry (ADR 0026 item 1)', () => {
      const n3 = M23.choices[2]!;
      expect(n3.options.map((o) => o.id)).toEqual(['spare', 'press', 'leave']);
      expect(n3.options[2]!.label).toBe('Leave the prisoners and go on');
      expect(n3.options[1]!.label).toBe('Obey the sergeant and press on to the far parapet');
      expect(Object.keys(M23.dialogue)).not.toContain('d-n3-cry');
      expect(lines.map((x) => x.speaker)).not.toContain('rank-3');
    });

    it('does not let a `down` player soft-lock or fail the French segment', () => {
      expect(JSON.stringify(trigger('tr-fr-parapet').when)).toContain('fr-down');
      expect(trigger('tr-fr-parapet').do).toContainEqual({ do: 'cancelTimer', timer: 't-fr-ten' });
      expect(JSON.stringify(M23.failConditions[2]!.when)).toContain('fr-down');
    });
  });

  describe('captions', () => {
    it('speaks only through the cast, the player and the narrator, with a tone on every line', () => {
      const ids = new Set(M23.actors.map((a) => a.id));
      for (const line of lines) {
        expect(line.tone, line.text).toBeDefined();
        if (line.speaker !== 'narrator' && line.speaker !== 'player')
          expect(ids.has(line.speaker), line.speaker).toBe(true);
        if (line.to !== undefined && line.to !== 'player')
          expect(ids.has(line.to), `${line.text} to ${line.to}`).toBe(true);
      }
      expect(lines.filter((x) => x.to !== undefined).length).toBeGreaterThan(30);
    });

    it('gives Deux-Ponts one attested line, the Hessian sentry one, and no other real person speech', () => {
      expect(lines.filter((x) => x.speaker === 'deux-ponts').map((x) => x.text)).toEqual([
        'Vive le Roi!',
      ]);
      expect(lines.filter((x) => x.speaker === 'sentry-9').map((x) => x.text)).toEqual(['Werda?']);
      for (const x of lines.filter((y) => y.speaker === 'deux-ponts' || y.speaker === 'sentry-9'))
        expect(x.attested?.url, x.text).toContain('allthingsliberty.com');
      for (const id of SILENT) expect(lines.filter((x) => x.speaker === id)).toEqual([]);
    });

    it('gives shouted and whispered lines a delivery', () => {
      expect(M23.dialogue['d-signal']![1]!.delivery).toBe('whisper');
      expect(M23.dialogue['d-discovered']![2]!.delivery).toBe('shout');
      expect(M23.dialogue['d-n2-over']![0]!.delivery).toBe('shout');
      expect(M23.dialogue['d-fr-challenge']![0]!.delivery).toBe('shout');
      expect(M23.dialogue['d-n4-hesitate']![0]!.delivery).toBe('shout');
    });

    it('attests the quotations to the pages they came from, word for word', () => {
      const text = (id: string, n: number) => M23.dialogue[id]![n]!;
      expect(text('d-approach', 0).text).toContain(
        '"we advanced in two columns with unloaded arms."',
      );
      expect(text('d-discovered', 0).text).toContain(
        '"Just as we arrived at the abatis, the enemy discovered us and directly opened a sharp fire upon us."',
      );
      expect(text('d-shot', 0).text).toContain(
        '"a single accidental musket shot could sink the whole operation."',
      );
      expect(text('d-after', 1).text).toContain(
        '"The enemy are entitled to the acknowledgment of an honourable defence."',
      );
      expect(text('d-surrender', 2).text).toContain(
        '"with shouldered arms, colors cased and drums beating a British march."',
      );
      expect(text('d-fr-parapet', 0).text).toContain(
        '"We reached there at first in small numbers, and I gave the order to fire."',
      );
      for (const [id, n, url] of [
        ['d-intro', 0, 'history-of-the-siege'],
        ['d-trench', 3, 'sb1i.htm'],
        ['d-trench', 4, 'allthingsliberty.com'],
        ['d-shot', 0, 'fix-bayonets'],
        ['d-after', 0, 'gutenberg.org/ebooks/54080'],
        ['d-surrender', 2, 'sb1n.htm'],
        ['d-surrender', 8, 'sb1p.htm'],
        ['d-cards', 0, 'james-lafayette'],
        ['d-cards', 5, 'hmdb.org'],
        ['d-cards', 9, 'yorktown-tragedy'],
        ['d-dig', 0, 'gutenberg.org/ebooks/54080'],
      ] as const)
        expect(text(id, n).attested?.url, `${id} ${n}`).toContain(url);
    });

    it('keeps out the words and lines the script keeps out', () => {
      const all = lines.map((x) => x.text).join('\n');
      expect(all).not.toMatch(/coward/i);
      expect(all).not.toMatch(/cruel/i);
      expect(all).not.toMatch(/no quarter/i);
      expect(all).not.toMatch(/\bwarriors?\b/i);
      expect(all).not.toMatch(/\bIndians?\b/i);
      expect(all).not.toMatch(/Armistead.*(said|says?:)/);
      expect(all).not.toMatch(/Wretched Negroes|black friends/i);
      expect(all).not.toMatch(/Oh God\. It is all over/);
    });

    it('keeps every cutscene dialogue inside its shots', () => {
      for (const c of M23.cutscenes) {
        const total = c.shots.reduce((s, x) => s + x.seconds, 0);
        if (c.dialogue) expect(captionSeconds(c.dialogue), c.id).toBeLessThanOrEqual(total);
        for (const q of c.cues ?? []) expect(q.at).toBeLessThan(total);
      }
      expect(M23.intro.seconds).toBe(shotSeconds('c-intro'));
      expect(M23.intro.seconds).toBe(60);
      expect(shotSeconds('c-shot')).toBe(24);
      expect(shotSeconds('c-dig')).toBe(34);
      expect(shotSeconds('c-surrender')).toBe(105);
      expect(shotSeconds('c-cards')).toBe(81);
    });
  });

  describe('Native content (ADR 0022, ADR 0026 item 5: none)', () => {
    it('has no Native actor, group, role, camp or id', () => {
      for (const x of [...M23.actors, ...M23.groups]) {
        expect(x.side, x.id).not.toBe('native');
        expect(x.camp, x.id).toBeUndefined();
      }
      expect(M23.role.side).not.toBe('native');
      expect(M23.segments![0]!.role.side).not.toBe('native');
      expect(M23.role.camp).toBeUndefined();
      for (const id of [
        ...(M23_REGISTRIES.characters ?? []),
        ...(M23_REGISTRIES.outfits ?? []),
        ...(M23_REGISTRIES.items ?? []),
        ...(M23_REGISTRIES.sounds ?? []),
      ])
        expect(id).not.toMatch(/native|cherokee|oneida|mohawk|catawba|feather|regalia|whoop|war-/);
    });

    it('shows no Native person, nation, word or review claim in any visible text', () => {
      for (const [text, path] of visibleText(M23)) {
        expect(text, path).not.toMatch(/reviewed|approved by|consulted|blessing|permission of/i);
        expect(text, path).not.toMatch(/\b(Cherokee|Catawba|Oneida|Mohawk|Seneca)\b/);
        expect(text, path).not.toMatch(/\b(Osiyo|Siyo|Wado|Tsalagi|Keetoowah)\b/);
      }
    });

    it('puts no woman, no enslaved person and no named Black soldier on the field of the assault', () => {
      for (const x of [...M23.actors, ...M23.groups.filter((g) => g.stage !== 'st-field')]) {
        expect(x.id, x.id).not.toMatch(/woman|enslaved|armistead/);
        const chars = 'characters' in x ? (x.characters ?? []) : [];
        for (const c of [x.character, ...chars]) expect(c, x.id).not.toMatch(/woman|enslaved/);
      }
      expect(M23.actors.map((a) => a.id)).not.toContain('armistead');
      const cards = M23.dialogue['d-cards']!;
      expect(cards).toHaveLength(10);
      for (const line of cards) expect(line.speaker).toBe('narrator');
      expect(cards[7]!.text).toContain(
        'No page opened puts those seven at Redoubt 10 or names one.',
      );
      expect(cards[2]!.text).toContain('call him a double agent');
      const speakers = new Set(lines.map((x) => x.speaker));
      expect(speakers.has('armistead')).toBe(false);
    });

    it('keeps the historical-figure keys on the real people only', () => {
      expect(
        M23.actors.filter((a) => a.historicalFigure).map((a) => [a.id, a.historicalFigure]),
      ).toEqual([
        ['hamilton', 'hamilton-alexander'],
        ['gimat', 'gimat-jean-joseph'],
        ['laurens', 'laurens-john'],
        ['deux-ponts', 'deux-ponts-william'],
        ['washington', 'washington-george'],
        ['rochambeau', 'rochambeau-comte-de'],
        ['ohara', 'ohara-charles'],
        ['lincoln', 'lincoln-benjamin'],
      ]);
    });
  });

  it('grades the script worked examples (section 7.2)', () => {
    const base: MissionStats = {
      primaryTotal: 5,
      primaryDone: 5,
      optionalTotal: 4,
      optionalDone: 0,
      elapsedSeconds: 506,
      shotsFired: 0,
      shotsHit: 0,
      detections: 0,
      losses: 0,
      choiceWeights: [],
    };
    const run = (s: Partial<MissionStats>) => gradeMission(M23.grading, { ...base, ...s });
    expect(M23.grading.metrics).toEqual([
      { metric: 'objectives', weight: 25 },
      { metric: 'optional', weight: 15 },
      { metric: 'choices', weight: 30 },
      { metric: 'stealth', weight: 15, maxDetections: 2 },
      { metric: 'casualties', weight: 15, maxLosses: 3 },
    ]);
    expect(M23.grading.thresholds).toEqual({ S: 90, A: 75, B: 58, C: 40 });
    const examples: Array<[Partial<MissionStats>, number, string]> = [
      [{ optionalDone: 4, choiceWeights: [1, 1, 1, 1] }, 100, 'S'],
      [{ optionalDone: 2, choiceWeights: [1, 1, 1, 1], losses: 1 }, 87.5, 'A'],
      [{ optionalDone: 3, choiceWeights: [1, 0, 1, 1] }, 92.5, 'S'],
      [{ optionalDone: 3, choiceWeights: [1, 1, 1, 1], losses: 1 }, 91.25, 'S'],
      [{ optionalDone: 2, choiceWeights: [1, 0, 0, 1], losses: 1 }, 80, 'A'],
      [{ optionalDone: 1, choiceWeights: [0, 0, 0, 0], detections: 1, losses: 1 }, 61.25, 'B'],
      [{ choiceWeights: [-0.25, -0.25, -0.25, -0.25], losses: 2 }, 56.25, 'C'],
      [{ choiceWeights: [-0.75, -0.75, 0, 0], detections: 1, losses: 2 }, 46.875, 'C'],
      [
        { primaryDone: 3, choiceWeights: [0, -0.75, 0, -0.75], detections: 2, losses: 2 },
        29.375,
        'D',
      ],
      [
        { primaryDone: 2, choiceWeights: [-0.75, -0.75, -0.75, -0.75], detections: 2, losses: 3 },
        13.75,
        'D',
      ],
    ];
    for (const [stats, score, grade] of examples) {
      const g = run(stats);
      expect(Math.abs(g.score - score)).toBeLessThan(0.06);
      expect(g.grade).toBe(grade);
    }
  });

  it('keeps the History Notes card within 200 words, with limits and https sources', () => {
    const n = M23.historyNotes;
    expect(words(n.whatHappened)).toBe(92);
    expect(
      words(n.whatHappened) + n.dramatized.reduce((sum, s) => sum + words(s), 0),
    ).toBeLessThanOrEqual(200);
    expect(n.dramatized).toHaveLength(5);
    expect(n.limits).toHaveLength(18);
    expect(n.sources).toHaveLength(18);
    for (const s of n.sources) expect(s.url).toMatch(/^https:\/\//);
    expect(new Set(n.sources.map((s) => s.url)).size).toBe(n.sources.length);
    expect(n.sources.some((s) => /wikipedia/i.test(s.url))).toBe(false);
    expect(n.limits![7]).toContain('could not be opened');
    expect(n.limits![16]).toContain('Isaac Wickham');
  });

  describe('plays through the mission runtime (fake host)', () => {
    const DT = 1 / 20;
    function begin() {
      const host = new FakeHost({ auto: true });
      const rt = new MissionRuntime(M23, { world: host.world, ui: host.ui });
      rt.start();
      const wait = (seconds: number) => {
        for (let i = 0; i < seconds / DT; i++) rt.tick(DT);
      };
      const send = (...events: MissionEvent[]) => {
        for (const e of events) rt.push(e);
        rt.tick(DT);
      };
      const choose = (node: string, option: string | null, max = 120) => {
        for (let i = 0; i < max / DT && host.choiceOpen?.node !== node; i++) rt.tick(DT);
        expect(host.choiceOpen?.node, `open choice before ${String(option)}`).toBe(node);
        host.choose(option);
        rt.tick(DT);
      };
      const enter = (zone: string, who = 'player'): MissionEvent => ({
        type: 'enterZone',
        zone,
        who,
      });
      const use = (target: string): MissionEvent => ({ type: 'interact', target });
      return { host, rt, wait, send, choose, enter, use };
    }

    /** Plays the trench, answers N1 and walks to the abatis, where the van draws the first fire. */
    function toAbatis(n1: string | null = 'silent') {
      const t = begin();
      t.wait(2);
      t.send(t.enter('z-form'));
      t.choose('n-approach', n1);
      t.wait(21);
      t.send(t.enter('z-abatis'));
      t.send(t.enter('z-abatis', 'g-van'));
      return t;
    }

    /** Takes the work and answers N3; the player stands in the work with the garrison yielded. */
    function toWork(n2: string, n3: string | null) {
      const t = toAbatis();
      t.choose('n-abatis', n2);
      t.send(t.enter('z-ditch'));
      t.send(t.enter('z-parapet'));
      t.choose('n-inside', n3);
      t.send(t.enter('z-work'));
      return t;
    }

    it('plays the best run through the segment and the surrender, and grades it S', () => {
      const t = toWork('over', 'spare');
      t.wait(16);
      t.send(t.use('wounded-lt'));
      t.send(t.enter('z-ambulance', 'wounded-lt'));
      t.wait(40);
      expect(t.host.calls.some((c) => c.startsWith('switchRole seg-french'))).toBe(true);
      t.send(t.enter('z-fr-challenge'));
      t.send(t.enter('z-r9-abatis'));
      t.choose('n-fr', 'hold');
      t.send(t.enter('z-r9-parapet'));
      t.wait(400);
      const r = t.rt.result;
      expect(r?.outcome).toBe('o-pass-redoubt');
      expect(r?.grade).toBe('S');
      for (const f of [
        'silent',
        'discovered',
        'in-ditch',
        'on-parapet',
        'over',
        'r10-falling',
        'spared',
        'n3-done',
        'carrying',
        'seg-fr',
        'fr-held',
        'n4-done',
      ])
        expect(t.rt.flag(f), f).toBe(true);
      for (const f of ['noise', 'spotted', 'lagged', 'waited', 'left-prisoners', 'fr-down'])
        expect(t.rt.flag(f), f).not.toBe(true);
      expect(t.host.calls).toContain('loadStage st-field');
      for (const c of ['c-dig', 'c-surrender', 'c-cards'])
        expect(t.host.calls).toContain(`playCutscene ${c}`);
      expect(failed(t.host.calls, 'o-advance')).toBe(false);
      for (const o of ['o-fast', 'o-carry', 'o-spare', 'o-hold9'])
        expect(failed(t.host.calls, o), o).toBe(false);
    });

    it('fails the carry and the speed mark for a player who waits, leaves the man and goes on', () => {
      const t = toAbatis();
      t.choose('n-abatis', 'wait');
      t.wait(21);
      t.send(t.enter('z-ditch'));
      t.send(t.enter('z-parapet'));
      t.choose('n-inside', 'leave');
      t.send(t.enter('z-work'));
      t.wait(100);
      expect(t.rt.flag('waited')).toBe(true);
      expect(t.rt.flag('left-prisoners')).toBe(true);
      for (const o of ['o-fast', 'o-spare', 'o-secure', 'o-carry'])
        expect(failed(t.host.calls, o), o).toBe(true);
      expect(t.host.calls.some((c) => c.startsWith('switchRole seg-french'))).toBe(true);
    });

    it('lets a player who goes to ground in the French segment still reach the surrender', () => {
      const t = toWork('gap', 'press');
      t.wait(70);
      t.send(t.enter('z-fr-challenge'));
      t.send(t.enter('z-r9-abatis'));
      t.choose('n-fr', 'down');
      t.wait(400);
      expect(t.rt.flag('fr-down')).toBe(true);
      expect(failed(t.host.calls, 'o-r9')).toBe(true);
      expect(failed(t.host.calls, 'o-hold9')).toBe(true);
      expect(t.rt.result?.outcome).toBe('o-pass-redoubt');
      expect(['A', 'B', 'C', 'D']).toContain(t.rt.result?.grade);
    });

    it('takes the hesitate result at the first node as drawing the charge', () => {
      const t = begin();
      t.wait(2);
      t.send(t.enter('z-form'));
      t.choose('n-approach', null);
      expect(t.rt.flag('silent')).toBe(true);
      expect(t.rt.flag('n1-done')).toBe(true);
    });

    it('counts a shot before the ditch as noise and fails `o-advance`', () => {
      const t = begin();
      t.wait(2);
      t.send(t.enter('z-form'));
      t.choose('n-approach', 'ditch');
      t.wait(21);
      t.send({ type: 'shotFired', hit: false });
      t.wait(0.5);
      expect(t.rt.flag('noise')).toBe(true);
      expect(t.rt.flag('discovered')).toBe(true);
      expect(failed(t.host.calls, 'o-advance')).toBe(true);
    });

    it('ends in the what-if, with no grade, when the player fires at the first challenge', () => {
      const t = begin();
      t.wait(2);
      t.send(t.enter('z-form'));
      t.choose('n-approach', 'shot');
      t.wait(4);
      expect(t.rt.result?.outcome).toBe('o-wi-shot');
      expect(t.rt.result?.grade).toBeUndefined();
      expect(t.host.calls).toContain('playCutscene c-shot');
    });

    it('fails left at the abatis when the player is outside 140 s after the alarm', () => {
      const t = toAbatis();
      t.choose('n-abatis', 'gap');
      t.wait(150);
      expect(t.rt.result?.outcome).toBe('o-fail-left');
      expect(t.rt.result?.grade).toBeUndefined();
    });

    it('fails killed when the player dies', () => {
      const t = begin();
      t.wait(2);
      t.send({ type: 'playerDied' });
      expect(t.rt.result?.outcome).toBe('o-fail-killed');
    });
  });

  it('carries no tool or AI name and no design-document wording in any player-visible text', () => {
    for (const [text, path] of visibleText(M23)) {
      expect(text, path).not.toMatch(/\b(claude|anthropic|opengame)\b/i);
      expect(text, path).not.toMatch(/\bAI\b/);
      expect(text, path).not.toMatch(/`|\bsection \d|\bthe sheet\b|\bsearch summar|\bADR\b/i);
      expect(text, path).not.toMatch(/\bTR\b|\(G\)|\bE-\d\d\b/);
    }
  });
});
