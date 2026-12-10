import { describe, expect, it } from 'vitest';
import * as indexExports from '../../src/missions/data';
import { UNRELEASED_MISSIONS } from '../../src/missions/data/unreleased';
import { SLICE_SOUNDS } from '../../src/missions/data/registries';
import { M20_REGISTRIES, M20_SOUNDS } from '../../src/missions/data/registries-m20';
import { M20 } from '../../src/missions/data/m20-camden';
import { captionDurationMs } from '../../src/missions/captions';
import { gradeMission, type MissionStats } from '../../src/missions/grading';
import { MissionRuntime } from '../../src/missions/runtime';
import type { MissionEvent } from '../../src/missions/runtime-api';
import type { Condition, MissionDef } from '../../src/missions/schema';
import { collectScript, validateMission, visibleText } from '../../src/missions/validate';
import { FakeHost } from './fixtures/fake-mission-host';

const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;
const lines = Object.values(M20.dialogue).flat();
const shotSeconds = (id: string): number =>
  M20.cutscenes.find((c) => c.id === id)!.shots.reduce((sum, s) => sum + s.seconds, 0);
const captionSeconds = (id: string): number =>
  M20.dialogue[id]!.reduce((sum, line) => sum + captionDurationMs(line) / 1000, 0);
const trigger = (id: string) => M20.triggers.find((t) => t.id === id)!;
const SILENT = [
  'gates',
  'stevens',
  'de-kalb',
  'williams',
  'cornwallis',
  'kirkwood',
  'hamilton',
  'gunby',
  'howard',
  'dobson',
  'anderson',
];

describe('M20 Camden (mission data)', () => {
  const result = validateMission(M20, M20_REGISTRIES);

  it('has no validator errors and no warnings', () => {
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('matches the script numbers', () => {
    expect(M20.id).toBe('a6-camden');
    expect(M20.order).toBe(20);
    expect(M20.act).toBe(6);
    expect(M20.targetMinutes).toEqual([10, 12]);
    expect(M20.stages).toBeUndefined();
    expect(M20.segments).toBeUndefined();
    expect(M20.choices.map((c) => c.id)).toEqual(['n-line', 'n-road', 'n-retreat']);
    expect(M20.choices.map((c) => c.options.length)).toEqual([3, 3, 3]);
    expect(M20.outcomes.map((o) => [o.id, o.kind])).toEqual([
      ['o-pass-rally', 'pass'],
      ['o-fail-killed', 'fail'],
      ['o-fail-taken', 'fail'],
      ['o-wi-ran', 'whatif'],
    ]);
    expect(M20.objectives.filter((o) => o.kind === 'primary')).toHaveLength(4);
    expect(M20.objectives.filter((o) => o.kind === 'optional')).toHaveLength(4);
    expect(M20.failConditions.map((f) => [f.id, f.outcome])).toEqual([
      ['fc-killed', 'o-fail-killed'],
      ['fc-taken', 'o-fail-taken'],
    ]);
    expect(M20.checkpoints).toHaveLength(5);
    expect(M20.cutscenes.map((c) => c.id)).toEqual(['c-intro', 'c-ran', 'c-end', 'c-catawba']);
    expect(M20.actors).toHaveLength(9);
    expect(M20.groups).toHaveLength(12);
    expect(lines).toHaveLength(78);
  });

  it('names the set pack, the crop and the size (S-50), a night start and a summer season', () => {
    expect(M20.map.pack).toBe('set-09-carolinas');
    expect(M20.map.terrain).toBe('set-09-carolinas-m3');
    expect(M20.map.sizeMeters).toEqual([900, 900]);
    expect((M20.map.sizeMeters[0] * M20.map.sizeMeters[1]) / 1e6).toBeCloseTo(0.81, 2);
    expect(M20.date).toEqual({
      start: '1780-08-15',
      end: '1780-08-16',
      label: 'August 15, 1780, ten at night',
    });
    expect(M20.environment).toEqual({ startHour: 22, weather: 'clear', season: 'summer' });
  });

  it('plays a Virginia militiaman with a musket, a bayonet and 20 rounds', () => {
    expect(M20.role).toMatchObject({
      sex: 'male',
      side: 'patriot',
      outfit: 'militia-summer',
      loadout: ['militia-musket', 'bayonet', 'cartridge-box'],
      rounds: 20,
    });
  });

  it('is registered in unreleased.ts and not exported to the app (ADR 0014)', () => {
    const exported = Object.values(indexExports).filter(
      (x): x is MissionDef => typeof x === 'object' && x !== null && 'historyNotes' in x,
    );
    expect(exported.map((m) => m.id)).not.toContain(M20.id);
    expect(UNRELEASED_MISSIONS.map((m) => m.id)).toContain(M20.id);
  });

  it('adds three sound names beside the slice lists, plays each, and has no music in the fight', () => {
    for (const id of M20_SOUNDS) expect(SLICE_SOUNDS as readonly string[]).not.toContain(id);
    const played = [
      ...collectScript(M20).actions.flatMap(([a]) => (a.do === 'playSound' ? [a.sound] : [])),
      ...M20.cutscenes.flatMap((c) => (c.cues ?? []).map((q) => q.sound)),
    ];
    for (const id of M20_SOUNDS) expect(played, id).toContain(id);
    expect(played.filter((s) => /music/.test(s))).toEqual([]);
  });

  describe('the night, the dawn and the alertness ladder', () => {
    it("locks the player's fire below alertness 2 at the start and steps 0, 1, 2, 3, 1", () => {
      const start = trigger('tr-start').do;
      expect(start).toContainEqual({ do: 'weaponLock', fireBelowAlertness: 2 });
      const levels = collectScript(M20).actions.flatMap(([a]) =>
        a.do === 'setAlertness' ? [a.level] : [],
      );
      expect(levels).toEqual([0, 1, 2, 3, 1]);
    });

    it('moves through the night and the morning with a clear sky throughout', () => {
      const envs = collectScript(M20).actions.flatMap(([a]) =>
        a.do === 'setEnvironment' ? [a] : [],
      );
      expect(envs.map((e) => [e.hour, e.weather])).toEqual([
        [22, 'clear'],
        [0.5, 'clear'],
        [3, 'clear'],
        [4.9, 'clear'],
        [5.5, 'clear'],
        [5.9, 'clear'],
        [7, 'clear'],
        [9, 'clear'],
      ]);
    });

    it('uses group mounts for the horsemen and wounds de Kalb and the lieutenant by script', () => {
      for (const id of ['g-armand', 'g-dragoons'])
        expect(M20.groups.find((g) => g.id === id)!.mount).toBe('horse-bay');
      const wounds = collectScript(M20).actions.flatMap(([a]) =>
        a.do === 'casualty' ? [`${a.target} ${a.state} ${a.asLoss === true}`] : [],
      );
      expect(wounds).toEqual(['de-kalb wounded false', 'lt-md wounded false']);
    });

    it('lets a player who stays at the line still meet the British, by a timer', () => {
      const rush = trigger('tr-rush').when;
      expect(rush.kind).toBe('any');
    });
  });

  describe('objectives, flags and choices', () => {
    it('switches on every objective a trigger can complete', () => {
      const { actions } = collectScript(M20);
      const on = new Set(
        actions.flatMap(([a]) =>
          a.do === 'setObjective' && a.state === 'active' ? [a.objective] : [],
        ),
      );
      for (const o of M20.objectives)
        expect(o.initiallyActive === true || on.has(o.id), o.id).toBe(true);
      expect(M20.objectives.filter((o) => o.initiallyActive).map((o) => o.id)).toEqual(['o-march']);
    });

    it('sets every flag a condition reads', () => {
      const { actions, conditions } = collectScript(M20);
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
      expect(M20.choices.map((c) => c.options.map((o) => o.gradeWeight))).toEqual([
        [1, 0, 0],
        [1, 0, -0.75],
        [1, 0, -0.75],
      ]);
      expect(M20.choices.map((c) => c.hesitate.gradeWeight)).toEqual([-0.25, -0.25, -0.25]);
      expect(
        M20.choices.map((c) => c.options.filter((o) => o.historical).map((o) => o.id)),
      ).toEqual([['fall', 'run'], ['follow'], ['stay', 'save']]);
      for (const node of M20.choices)
        for (const o of node.options) expect(o.label.length).toBeLessThanOrEqual(60);
    });

    it('sets the node flag on every option and hesitate result except the what-if', () => {
      const flags = ['n1-done', 'n2-done', 'n3-done'];
      M20.choices.forEach((node, i) => {
        for (const o of node.options) {
          if (o.id === 'run') continue;
          expect(
            o.do.some((a) => a.do === 'setFlag' && a.flag === flags[i]),
            `${node.id}.${o.id}`,
          ).toBe(true);
        }
        expect(node.hesitate.do.some((a) => a.do === 'setFlag' && a.flag === flags[i])).toBe(true);
      });
      const run = M20.choices[0]!.options.find((o) => o.id === 'run')!;
      expect(run.tone).toBe('dark');
      expect(run.do).toContainEqual({ do: 'cutscene', cutscene: 'c-ran' });
      expect(run.do).toContainEqual({ do: 'endMission', outcome: 'o-wi-ran' });
    });

    it('counts only the mess as losses and never the named men', () => {
      expect(M20.groups.filter((g) => g.countsAsLoss).map((g) => g.id)).toEqual(['g-mess']);
      expect(M20.actors.every((a) => a.essential && a.countsAsLoss !== true)).toBe(true);
      expect(trigger('tr-sick').do).toContainEqual({
        do: 'pair',
        kind: 'assist',
        actor: 'mate-2',
        with: ['player'],
      });
      const carry = M20.choices[2]!.options.find((o) => o.id === 'carry')!;
      expect(carry.do).toContainEqual({
        do: 'pair',
        kind: 'assist',
        actor: 'lt-md',
        with: ['player'],
      });
    });
  });

  describe('captions', () => {
    it('speaks only through the cast, the player and the narrator, with a tone on every line', () => {
      const ids = new Set(M20.actors.map((a) => a.id));
      for (const line of lines) {
        expect(line.tone, line.text).toBeDefined();
        if (line.speaker !== 'narrator' && line.speaker !== 'player')
          expect(ids.has(line.speaker), line.speaker).toBe(true);
      }
      expect(lines.filter((x) => x.to !== undefined).length).toBeGreaterThan(30);
    });

    it('gives Gates, Stevens, de Kalb, Williams, Cornwallis, Kirkwood, Hamilton and the named officers no spoken line', () => {
      for (const id of SILENT) expect(lines.filter((x) => x.speaker === id)).toEqual([]);
    });

    it('gives shouted lines a delivery', () => {
      expect(M20.dialogue['d-clash']![1]!.delivery).toBe('shout');
      expect(M20.dialogue['d-rush']![1]!.delivery).toBe('shout');
      expect(M20.dialogue['d-n2-hesitate']![0]!.delivery).toBe('shout');
      expect(M20.dialogue['d-rd-join']![0]!.delivery).toBe('shout');
    });

    it('attests the quotations to the pages they came from, word for word', () => {
      const text = (id: string, n: number) => M20.dialogue[id]![n]!;
      expect(text('d-column', 0).text).toContain('"the profoundest silence,"');
      expect(text('d-council', 1).text).toContain('"Gentlemen, what is best to be done?"');
      expect(text('d-council', 2).text).toContain(
        '"Gentlemen, is it not too late now to do any thing but fight?"',
      );
      expect(text('d-council', 3).text).toContain(
        '"has the general given you orders to retreat the army?"',
      );
      expect(text('d-dawn', 2).text).toContain('"that\'s right"');
      expect(text('d-dawn', 2).text).toContain('"let it be done,"');
      expect(text('d-li-stand', 2).text).toContain('"firing and huzzaing,"');
      expect(text('d-li-stand', 2).text).toContain('"operates instantaneously."');
      expect(text('d-break', 0).text).toContain('"immediately turned and ran,"');
      expect(text('d-rd-join', 2).text).toContain('"with very great firmness,"');
      expect(text('d-rd-withdraw', 1).text).toContain('"pell mell"');
      expect(text('d-flank', 2).text).toContain('"Every one escaped as he could."');
      expect(text('d-end', 0).text).toContain(
        '"One hundred and eighty miles in three days and a half."',
      );
      expect(text('d-intro', 1).text).toContain('"the merciless slaughter"');
      for (const [id, n, url] of [
        ['d-column', 0, 'ohw_narrative'],
        ['d-council', 2, 'ohw_narrative'],
        ['d-break', 0, 'battles/camden'],
        ['d-stand', 1, 'kirkwood'],
        ['d-end', 0, '10-facts-battle-camden'],
        ['d-end', 3, 'bpmilitary'],
        ['d-intro', 1, 'DownloadFile/466603'],
      ] as const)
        expect(text(id, n).attested?.url, `${id} ${n}`).toContain(url);
    });

    it('keeps out the lines the script keeps out', () => {
      const text = lines.map((x) => x.text).join('\n');
      // The one place the word appears says the game does not use it.
      expect(text.replace('This game does not call them cowards', '')).not.toMatch(/coward/i);
      expect(text).not.toMatch(/made cowards|enough for our purposes|cart road/i);
      expect(text).not.toMatch(/Tarleton's quarter/i);
      expect(text).not.toMatch(/stripped (even )?of his shirt/i);
      expect(text).not.toMatch(/cruel/i);
      // The militia are "panic" and "fled" only in Williams's and the Trust's words, named.
      expect(text).not.toMatch(/warriors?\b/i);
    });

    it('keeps every cutscene dialogue inside its shots and every cue inside its cutscene', () => {
      for (const c of M20.cutscenes) {
        const total = c.shots.reduce((s, x) => s + x.seconds, 0);
        if (c.dialogue) expect(captionSeconds(c.dialogue), c.id).toBeLessThanOrEqual(total);
        for (const q of c.cues ?? []) expect(q.at).toBeLessThan(total);
      }
      expect(M20.intro.seconds).toBe(shotSeconds('c-intro'));
      expect(M20.intro.seconds).toBeLessThanOrEqual(60);
      expect(M20.intro.seconds).toBeGreaterThanOrEqual(15);
    });

    it('fits the beat table: the main path captions come to about six minutes', () => {
      const main = [
        'd-column',
        'd-clash',
        'd-council',
        'd-dawn',
        'd-rush',
        'd-break',
        'd-stand',
        'd-flank',
        'd-neck',
        'd-rally',
      ].reduce((sum, id) => sum + captionSeconds(id), 0);
      expect(main).toBeGreaterThan(150);
      expect(main).toBeLessThan(260);
    });
  });

  describe('Native content (ADR 0022, Tier B for the Catawba card only)', () => {
    it('has no Native actor, group, role, camp or id', () => {
      for (const x of [...M20.actors, ...M20.groups]) {
        expect(x.side, x.id).not.toBe('native');
        expect(x.camp, x.id).toBeUndefined();
      }
      expect(M20.role.side).not.toBe('native');
      expect(M20.role.camp).toBeUndefined();
      for (const id of [
        ...(M20_REGISTRIES.characters ?? []),
        ...(M20_REGISTRIES.outfits ?? []),
        ...(M20_REGISTRIES.items ?? []),
        ...(M20_REGISTRIES.sounds ?? []),
      ])
        expect(id).not.toMatch(/native|catawba|paint|feather|regalia|headdress|whoop|war-/);
    });

    it("puts the card in a narrator-only cutscene with three lines, each attributed to the Nation's own page", () => {
      const card = M20.dialogue['d-catawba']!;
      expect(card).toHaveLength(3);
      for (const line of card) {
        expect(line.speaker).toBe('narrator');
        expect(line.tone).toBe('neutral');
        expect(line.attested?.url).toBe('https://catawba.com/about-the-nation');
      }
      expect(card[0]!.text).toBe(
        'The Catawba Indian Nation says on its own website: "During the Revolutionary War, the Catawba aligned with the patriots and fought with them against England to help them gain their independence."',
      );
      expect(card[1]!.text).toBe('The page does not say what Catawba men did at Camden.');
      expect(card[2]!.text).toBe(
        'The Catawba Indian Nation has its lands in York County, South Carolina, today.',
      );
      const tail = [trigger('tr-end'), trigger('tr-catawba'), trigger('tr-finish')].flatMap((t) =>
        t.do.map((a) => (a.do === 'cutscene' ? a.cutscene : a.do)),
      );
      expect(tail).toEqual([
        'setEnvironment',
        'c-end',
        'setEnvironment',
        'c-catawba',
        'endMission',
      ]);
    });

    it('says nothing on the card or in any caption about what Catawba men did at Camden', () => {
      const all = lines.map((x) => x.text).join('\n');
      const mentions = all.match(/Catawba[^.]*\./g) ?? [];
      expect(mentions).toHaveLength(3);
      expect(all).not.toMatch(/Catawba (men|scouts|soldiers|fighters) (fought|served|were)/i);
      expect(all).not.toMatch(/Williams[^.]*Catawba/i);
      for (const line of lines) {
        if (line.speaker !== 'narrator') expect(line.text).not.toMatch(/Catawba/);
      }
    });

    it('prints "Indians" only in the Nation\'s name, and Williams\'s Catawba passage only in the limits', () => {
      for (const line of lines) {
        expect(line.text, line.text).not.toMatch(/warrior|braves?|savage|\bIndians\b/i);
      }
      const limits = M20.historyNotes.limits!.join('\n');
      expect(limits).toContain(
        '"the whole tribe of Catawba Indians (about three hundred in number, about fifty or sixty of whom were warriors, but indifferently armed)"',
      );
      expect(limits).toContain('an American officer');
      expect(limits).toContain('places the group on that road, not at Camden');
      expect(limits).toContain('no journal was checked and neither is used');
    });

    it('claims no review by any nation and prints no Native-language word or self-name', () => {
      for (const [text, path] of visibleText(M20)) {
        expect(text, path).not.toMatch(/reviewed|approved by|consulted|blessing|permission of/i);
        expect(text, path).not.toMatch(/yeh|is-WAH|h'reh|Iyeye/i);
      }
      expect(M20.historyNotes.sources.map((s) => s.url)).toContain(
        'https://catawba.com/about-the-nation',
      );
    });
  });

  describe('people and conduct (script 9)', () => {
    it('does not call the militia cowards and gives the whole picture: hungry, sick, untried', () => {
      expect(M20.dialogue['d-ran']![1]!.text).toContain('does not call them cowards');
      expect(M20.dialogue['d-ran']![1]!.text).toContain('hungry, sick from the night march');
      expect(M20.dialogue['d-intro']![4]!.text).toContain('never exercised together');
    });

    it('names the two Black pension claimants only as late records and gives them no speech', () => {
      const end = M20.dialogue['d-end']!;
      expect(end[3]!.text).toContain('95 Black men');
      expect(end[3]!.text).toContain('about 2.7 percent');
      expect(end[4]!.text).toContain('Record Primes');
      expect(end[4]!.text).toContain('Edward Harris');
      expect(end[4]!.text).toContain('Both records are late.');
      const speakers = new Set(lines.map((x) => x.speaker));
      expect(speakers.has('primes') || speakers.has('harris')).toBe(false);
    });

    it('puts no woman and no enslaved person on the field and no Gates in the cast', () => {
      for (const x of [...M20.actors, ...M20.groups])
        expect(x.character, x.id).not.toMatch(/woman|enslaved|gates/);
      expect(M20.actors.some((a) => a.id === 'gates')).toBe(false);
    });

    it('keeps the de Kalb key and leaves Stevens without one', () => {
      expect(M20.actors.find((a) => a.id === 'de-kalb')!.historicalFigure).toBe('de-kalb-johann');
      expect(M20.actors.find((a) => a.id === 'stevens')!.historicalFigure).toBeUndefined();
    });
  });

  it('grades the script worked examples (section 7.2)', () => {
    const base: MissionStats = {
      primaryTotal: 4,
      primaryDone: 4,
      optionalTotal: 4,
      optionalDone: 0,
      elapsedSeconds: 503,
      shotsFired: 0,
      shotsHit: 0,
      detections: 0,
      losses: 0,
      choiceWeights: [],
    };
    const run = (s: Partial<MissionStats>) => gradeMission(M20.grading, { ...base, ...s });
    expect(M20.grading.metrics).toEqual([
      { metric: 'objectives', weight: 30 },
      { metric: 'optional', weight: 20 },
      { metric: 'choices', weight: 30 },
      { metric: 'casualties', weight: 20, maxLosses: 3 },
    ]);
    expect(M20.grading.thresholds).toEqual({ S: 90, A: 75, B: 58, C: 40 });
    const examples: Array<[Partial<MissionStats>, number, string]> = [
      [{ optionalDone: 4, choiceWeights: [1, 1, 1] }, 100, 'S'],
      [{ optionalDone: 2, choiceWeights: [1, 1, 1], losses: 1 }, 83.3, 'A'],
      [{ optionalDone: 3, choiceWeights: [1, 0, 1], losses: 1 }, 83.3, 'A'],
      [{ optionalDone: 1, choiceWeights: [0, 0, 0], losses: 1 }, 63.3, 'B'],
      [{ primaryDone: 3, optionalDone: 1, choiceWeights: [1, -0.75, 0], losses: 1 }, 57.1, 'C'],
      [{ optionalDone: 0, choiceWeights: [-0.25, -0.25, -0.25], losses: 2 }, 47.9, 'C'],
      [{ primaryDone: 3, optionalDone: 0, choiceWeights: [0, -0.75, -0.75], losses: 2 }, 36.7, 'D'],
      [
        { primaryDone: 3, optionalDone: 0, choiceWeights: [-0.25, -0.75, -0.75], losses: 3 },
        28.8,
        'D',
      ],
    ];
    for (const [stats, score, grade] of examples) {
      const g = run(stats);
      expect(g.score).toBeCloseTo(score, 1);
      expect(g.grade).toBe(grade);
    }
  });

  it('keeps the History Notes card within 200 words, with limits and https sources', () => {
    const n = M20.historyNotes;
    expect(
      words(n.whatHappened) + n.dramatized.reduce((sum, s) => sum + words(s), 0),
    ).toBeLessThanOrEqual(200);
    expect(n.dramatized).toHaveLength(5);
    expect(n.limits).toHaveLength(15);
    expect(n.sources).toHaveLength(11);
    for (const s of n.sources) expect(s.url).toMatch(/^https:\/\//);
    expect(new Set(n.sources.map((s) => s.url)).size).toBe(n.sources.length);
    expect(n.sources.some((s) => /wikipedia/i.test(s.url))).toBe(false);
    expect(n.sources[0]!.url).toContain('battlefields.org');
  });

  describe('plays through the mission runtime (fake host)', () => {
    const DT = 1 / 20;
    function begin() {
      const host = new FakeHost({ auto: true });
      const rt = new MissionRuntime(M20, { world: host.world, ui: host.ui });
      rt.start();
      const wait = (seconds: number) => {
        for (let i = 0; i < seconds / DT; i++) rt.tick(DT);
      };
      const send = (...events: MissionEvent[]) => {
        for (const e of events) rt.push(e);
        rt.tick(DT);
      };
      const choose = (node: string, option: string | null, max = 80) => {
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

    /** Plays the night and the dawn to the point where the first choice opens. */
    function toLine(helpSick: boolean, fire: number) {
      const t = begin();
      t.wait(2);
      if (helpSick) t.send(t.use('mate-2'));
      t.send(t.enter('z-clash'));
      if (helpSick) t.send(t.enter('z-clash', 'mate-2'));
      t.wait(4);
      t.send(t.enter('z-va-line'));
      t.wait(50);
      expect(t.rt.flag('halted')).toBe(true);
      t.send(t.enter('z-advance'));
      for (let i = 0; i < fire; i++) t.send({ type: 'shotFired', hit: false });
      return t;
    }

    it('plays the best run to the Catawba card and grades it S', () => {
      const t = toLine(true, 2);
      t.choose('n-line', 'stand');
      t.wait(20);
      expect(t.rt.flag('line-broke')).toBe(true);
      t.choose('n-road', 'join');
      t.send(t.enter('z-road'));
      t.wait(45);
      t.send(t.enter('z-neck'));
      t.choose('n-retreat', 'carry');
      t.send(t.use('straggler'));
      t.send(t.enter('z-rally'));
      t.send(t.enter('z-rally', 'straggler'));
      t.send(t.enter('z-rally', 'lt-md'));
      t.wait(100);
      const r = t.rt.result;
      expect(r?.outcome).toBe('o-pass-rally');
      expect(r?.grade).toBe('S');
      for (const f of [
        'sick-helped',
        'fired-before-break',
        'held',
        'at-road',
        'carrying',
        'strag-led',
        'rallied',
      ])
        expect(t.rt.flag(f), f).toBe(true);
      for (const c of ['c-end', 'c-catawba']) expect(t.host.calls).toContain(`playCutscene ${c}`);
    });

    it('still passes, with a lower grade, when the player falls back, follows the militia and leaves the lieutenant', () => {
      const t = toLine(false, 0);
      t.choose('n-line', 'fall');
      t.wait(20);
      t.choose('n-road', 'follow');
      expect(t.host.calls).toContain('setObjective o-road failed');
      t.wait(45);
      t.send(t.enter('z-neck'));
      t.choose('n-retreat', 'save');
      t.send(t.enter('z-rally'));
      t.wait(100);
      const r = t.rt.result;
      expect(r?.outcome).toBe('o-pass-rally');
      expect(['C', 'D']).toContain(r?.grade);
      expect(t.rt.flag('fled-militia')).toBe(true);
      expect(t.rt.flag('alone')).toBe(true);
    });

    it('meets the British on a timer when the player stays at the line, and takes the hesitate result', () => {
      const t = begin();
      t.wait(2);
      t.send(t.enter('z-clash'));
      t.wait(4);
      t.send(t.enter('z-va-line'));
      t.wait(52);
      t.wait(60);
      expect(t.host.choiceOpen?.node).toBe('n-line');
      t.choose('n-line', null);
      expect(t.rt.flag('fell-back')).toBe(true);
      expect(t.rt.flag('n1-done')).toBe(true);
    });

    it('fails taken when the player is still outside the rally 170 s after the flank turns', () => {
      const t = toLine(false, 0);
      t.choose('n-line', 'fall');
      t.wait(20);
      t.choose('n-road', 'withdraw');
      t.wait(60);
      expect(t.rt.flag('flank-on')).toBe(true);
      t.wait(180);
      expect(t.rt.result?.outcome).toBe('o-fail-taken');
      expect(t.rt.result?.grade).toBeUndefined();
    });

    it('ends in the what-if, with no grade, when the player runs before the British reach the line', () => {
      const t = toLine(false, 0);
      t.choose('n-line', 'run');
      t.wait(4);
      expect(t.rt.result?.outcome).toBe('o-wi-ran');
      expect(t.rt.result?.grade).toBeUndefined();
      expect(t.host.calls).toContain('playCutscene c-ran');
    });

    it('fails killed when the player dies', () => {
      const t = begin();
      t.wait(2);
      t.send({ type: 'playerDied' });
      expect(t.rt.result?.outcome).toBe('o-fail-killed');
    });
  });

  it('carries no tool or AI name and no design-document wording in any player-visible text', () => {
    for (const [text, path] of visibleText(M20)) {
      expect(text, path).not.toMatch(/\b(claude|anthropic|opengame)\b/i);
      expect(text, path).not.toMatch(/\bAI\b/);
      expect(text, path).not.toMatch(/`|\bsection \d|\bthe sheet\b|\bsearch summar|\bADR\b/i);
      expect(text, path).not.toMatch(/\bTR\b|\(G\)|\bE-\d\d\b/);
    }
  });
});
