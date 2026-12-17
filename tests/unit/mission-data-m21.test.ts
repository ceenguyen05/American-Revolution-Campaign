import { describe, expect, it } from 'vitest';
import * as indexExports from '../../src/missions/data';
import { UNRELEASED_MISSIONS } from '../../src/missions/data/unreleased';
import { SLICE_SOUNDS } from '../../src/missions/data/registries';
import { M21_REGISTRIES, M21_SOUNDS } from '../../src/missions/data/registries-m21';
import { M21 } from '../../src/missions/data/m21-the-ridge';
import { captionDurationMs } from '../../src/missions/captions';
import { gradeMission, type MissionStats } from '../../src/missions/grading';
import { MissionRuntime } from '../../src/missions/runtime';
import type { MissionEvent } from '../../src/missions/runtime-api';
import type { Condition, MissionDef } from '../../src/missions/schema';
import { collectScript, validateMission, visibleText } from '../../src/missions/validate';
import { FakeHost } from './fixtures/fake-mission-host';

const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;
const lines = Object.values(M21.dialogue).flat();
const shotSeconds = (id: string): number =>
  M21.cutscenes.find((c) => c.id === id)!.shots.reduce((sum, s) => sum + s.seconds, 0);
const captionSeconds = (id: string): number =>
  M21.dialogue[id]!.reduce((sum, line) => sum + captionDurationMs(line) / 1000, 0);
const trigger = (id: string) => M21.triggers.find((t) => t.id === id)!;
const SILENT = ['ferguson', 'de-peyster', 'campbell', 'shelby', 'johnson'];

describe('M21 The Ridge (mission data)', () => {
  const result = validateMission(M21, M21_REGISTRIES);

  it('has no validator errors and no warnings (N4 marks the likeliest reading; MD-07)', () => {
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('matches the script numbers', () => {
    expect(M21.id).toBe('a6-kings-mountain');
    expect(M21.order).toBe(21);
    expect(M21.act).toBe(6);
    expect(M21.targetMinutes).toEqual([10, 12]);
    expect(M21.stages).toBeUndefined();
    expect(M21.segments!.map((s) => s.id)).toEqual(['seg-crest']);
    expect(M21.choices.map((c) => c.id)).toEqual([
      'n-approach',
      'n-charge',
      'n-surrender-l',
      'n-prisoners',
    ]);
    expect(M21.choices.map((c) => c.options.length)).toEqual([3, 3, 3, 3]);
    expect(M21.outcomes.map((o) => [o.id, o.kind])).toEqual([
      ['o-pass-ridge', 'pass'],
      ['o-fail-killed', 'fail'],
      ['o-wi-stand', 'whatif'],
    ]);
    expect(M21.objectives.filter((o) => o.kind === 'primary')).toHaveLength(9);
    expect(M21.objectives.filter((o) => o.kind === 'optional')).toHaveLength(3);
    expect(M21.failConditions.map((f) => [f.id, f.outcome])).toEqual([
      ['fc-killed', 'o-fail-killed'],
    ]);
    expect(M21.checkpoints).toHaveLength(5);
    expect(M21.cutscenes.map((c) => c.id)).toEqual(['c-intro', 'c-end', 'c-catawba', 'c-stand']);
    expect(M21.actors).toHaveLength(13);
    expect(M21.groups).toHaveLength(9);
  });

  it('names the set pack, the crop and the size, at 0.6 km2, in the afternoon in autumn', () => {
    expect(M21.map.pack).toBe('set-09-carolinas');
    expect(M21.map.terrain).toBe('set-09-carolinas-m1');
    expect(M21.map.sizeMeters).toEqual([880, 680]);
    expect((M21.map.sizeMeters[0] * M21.map.sizeMeters[1]) / 1e6).toBeCloseTo(0.6, 2);
    expect(M21.date.start).toBe('1780-10-07');
    expect(M21.environment).toEqual({ startHour: 14.5, weather: 'overcast', season: 'autumn' });
  });

  it('plays a Virginia militiaman with a rifle and no bayonet, then a Loyalist militiaman', () => {
    expect(M21.role).toMatchObject({
      sex: 'male',
      side: 'patriot',
      outfit: 'hunting-shirt',
      loadout: ['long-rifle', 'powder-horn'],
      rounds: 20,
    });
    expect(M21.role.loadout).not.toContain('bayonet');
    const seg = M21.segments![0]!;
    expect(seg.role).toMatchObject({ side: 'loyalist', outfit: 'loyalist-militia', rounds: 0 });
  });

  it('is exported to the app and no longer pending (ADR 0014)', () => {
    const exported = Object.values(indexExports).filter(
      (x): x is MissionDef => typeof x === 'object' && x !== null && 'historyNotes' in x,
    );
    expect(exported.map((m) => m.id)).toContain(M21.id);
    expect(UNRELEASED_MISSIONS.map((m) => m.id)).not.toContain(M21.id);
  });

  it('adds five sound names beside the slice lists and plays each', () => {
    for (const id of M21_SOUNDS) expect(SLICE_SOUNDS as readonly string[]).not.toContain(id);
    const played = [
      ...collectScript(M21).actions.flatMap(([a]) => (a.do === 'playSound' ? [a.sound] : [])),
      ...M21.cutscenes.flatMap((c) => (c.cues ?? []).map((q) => q.sound)),
    ];
    for (const id of M21_SOUNDS) expect(played, id).toContain(id);
    expect(played.filter((s) => /music/.test(s))).toEqual([]);
  });

  describe('the segment, the weapon lock and the alertness ladder', () => {
    it('rewinds into the crest and returns with switchRole, in that order', () => {
      const switches = collectScript(M21).actions.flatMap(([a]) =>
        a.do === 'switchRole' ? [a.segment] : [],
      );
      expect(switches).toEqual(['seg-crest', 'main']);
    });

    it("locks the player's fire from the segment on and never unlocks it", () => {
      const locks = collectScript(M21).actions.flatMap(([a]) => (a.do === 'weaponLock' ? [a] : []));
      expect(locks).toEqual([{ do: 'weaponLock', fire: true }]);
      expect(trigger('tr-seg').do).toContainEqual({ do: 'weaponLock', fire: true });
    });

    it('steps the alertness 2, 3, 2, 1', () => {
      const levels = collectScript(M21).actions.flatMap(([a]) =>
        a.do === 'setAlertness' ? [a.level] : [],
      );
      expect(levels).toEqual([2, 3, 2, 1]);
    });

    it('never counts a scripted casualty as a loss and keeps the named men essential', () => {
      expect(M21.groups.filter((g) => g.countsAsLoss)).toEqual([]);
      expect(M21.actors.every((a) => a.essential && a.countsAsLoss !== true)).toBe(true);
      const casualties = collectScript(M21).actions.flatMap(([a]) =>
        a.do === 'casualty' ? [a] : [],
      );
      for (const c of casualties) expect(c.asLoss, c.target).not.toBe(true);
    });

    it('hides every actor and group that belongs to a later beat', () => {
      const early = ['sgt', 'mate-a', 'mate-b', 'g-va-col', 'g-loy-crest', 'g-provincials'];
      for (const x of [...M21.actors, ...M21.groups])
        expect(x.initial === false, x.id).toBe(!early.includes(x.id));
    });
  });

  describe('objectives, flags and choices', () => {
    it('switches on every objective a trigger can complete', () => {
      const { actions } = collectScript(M21);
      const on = new Set(
        actions.flatMap(([a]) =>
          a.do === 'setObjective' && a.state === 'active' ? [a.objective] : [],
        ),
      );
      for (const o of M21.objectives)
        expect(o.initiallyActive === true || on.has(o.id), o.id).toBe(true);
      expect(M21.objectives.filter((o) => o.initiallyActive).map((o) => o.id)).toEqual(['o-line']);
    });

    it('sets every flag a condition reads', () => {
      const { actions, conditions } = collectScript(M21);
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
      expect(M21.choices.map((c) => c.options.map((o) => o.gradeWeight))).toEqual([
        [1, 0, -0.75],
        [1, 0, -0.75],
        [1, 0, -0.75],
        [1, 0, 0],
      ]);
      expect(M21.choices.map((c) => c.hesitate.gradeWeight)).toEqual([-0.25, -0.25, -0.25, -0.25]);
      expect(
        M21.choices.map((c) => c.options.filter((o) => o.historical).map((o) => o.id)),
      ).toEqual([['climb'], ['fall', 'stand'], ['ground'], ['watch']]);
      for (const node of M21.choices)
        for (const o of node.options) expect(o.label.length).toBeLessThanOrEqual(60);
    });

    it('sets the node flag on every option and hesitate result except the what-if', () => {
      const flags = ['n1-done', 'n2-done', 'n3-done', 'n4-done'];
      M21.choices.forEach((node, i) => {
        for (const o of node.options) {
          if (o.id === 'stand' && i === 3) continue;
          expect(
            o.do.some((a) => a.do === 'setFlag' && a.flag === flags[i]),
            `${node.id}.${o.id}`,
          ).toBe(true);
        }
        expect(node.hesitate.do.some((a) => a.do === 'setFlag' && a.flag === flags[i])).toBe(true);
      });
      const stand = M21.choices[3]!.options.find((o) => o.id === 'stand')!;
      expect(stand.tone).toBe('dark');
      expect(stand.gradeWeight).toBe(0);
      expect(stand.do).toEqual([
        { do: 'cutscene', cutscene: 'c-stand' },
        { do: 'endMission', outcome: 'o-wi-stand' },
      ]);
    });

    it('puts the scripted harm to the crowd at the prisoners group, never at the player', () => {
      const shield = M21.choices[3]!.options.find((o) => o.id === 'shield')!;
      const watch = M21.choices[3]!.options.find((o) => o.id === 'watch')!;
      expect(shield.do).toContainEqual({
        do: 'casualty',
        target: 'g-prisoners',
        state: 'wounded',
        count: 2,
      });
      expect(watch.do).toContainEqual({
        do: 'casualty',
        target: 'g-prisoners',
        state: 'dead',
        count: 2,
      });
    });
  });

  describe('captions', () => {
    it('speaks only through the cast, the player and the narrator, with a tone on every line', () => {
      const ids = new Set(M21.actors.map((a) => a.id));
      for (const line of lines) {
        expect(line.tone, line.text).toBeDefined();
        if (line.speaker !== 'narrator' && line.speaker !== 'player')
          expect(ids.has(line.speaker), line.speaker).toBe(true);
      }
      expect(lines.filter((x) => x.to !== undefined).length).toBeGreaterThan(20);
    });

    it('gives Ferguson, de Peyster, Campbell, Shelby and Dr. Johnson no spoken line', () => {
      for (const id of SILENT) expect(lines.filter((x) => x.speaker === id)).toEqual([]);
    });

    it('gives shouted lines a delivery', () => {
      expect(M21.dialogue['d-n1-hide']![0]!.delivery).toBe('shout');
      expect(M21.dialogue['d-climb']![1]!.delivery).toBe('shout');
      expect(M21.dialogue['d-charge']![1]!.delivery).toBe('shout');
      expect(M21.dialogue['d-n3-resist']![1]!.delivery).toBe('shout');
      expect(M21.dialogue['d-n4-shield']![0]!.delivery).toBe('shout');
    });

    it('attests the quotations to the pages they came from', () => {
      const text = (id: string, n: number) => M21.dialogue[id]![n]!;
      expect(text('d-form', 2).text).toContain('Let each one of you be your own officer');
      expect(text('d-n2-stand', 0).text).toContain(
        '"obstinately stood until some of them were thrust through the body"',
      );
      expect(text('d-loy-fall', 2).text).toContain('"impossible to form six men together"');
      expect(text('d-loy-fall', 2).text).toContain(
        '"to save the lives of the brave men who were left"',
      );
      expect(text('d-loy-card', 1).text).toContain(
        '"taken a post where I do not think I can be forced',
      );
      for (const [id, n, url] of [
        ['d-intro', 0, 'DownloadFile/466603'],
        ['d-form', 2, 'battles/kings-mountain'],
        ['d-climb', 0, 'allaire'],
        ['d-n2-stand', 0, 'teachingamericanhistory'],
        ['d-loy-fall', 2, 'we-were-attacked'],
        ['d-n3-ground', 1, 'encyclopedia.com'],
        ['d-end', 2, 'fruits-of-victory'],
        ['d-end', 5, 'myfox8'],
        ['d-catawba', 0, 'catawba.com/about-the-nation'],
      ] as const)
        expect(text(id, n).attested?.url, `${id} ${n}`).toContain(url);
    });

    it('keeps out the lines the script keeps out', () => {
      const text = lines.map((x) => x.text).join('\n');
      expect(text).not.toMatch(/coward/i);
      expect(text).not.toMatch(/\bTories\b/);
      expect(text).not.toMatch(/king of the mountain|damned banditti/i);
      expect(text).not.toMatch(/shout like hell|fight like devils/i);
      expect(text).not.toMatch(/Tarleton's quarter/i);
      expect(text).not.toMatch(/warrior|savage|whoop/i);
    });

    it('keeps every cutscene dialogue inside its shots and every cue inside its cutscene', () => {
      for (const c of M21.cutscenes) {
        const total = c.shots.reduce((s, x) => s + x.seconds, 0);
        if (c.dialogue) expect(captionSeconds(c.dialogue), c.id).toBeLessThanOrEqual(total);
        for (const q of c.cues ?? []) expect(q.at).toBeLessThan(total);
      }
      expect(M21.intro.seconds).toBe(shotSeconds('c-intro'));
      expect(M21.intro.seconds).toBeLessThanOrEqual(60);
      expect(M21.intro.seconds).toBeGreaterThanOrEqual(15);
    });
  });

  describe('Native content (ADR 0022, Tier B for the Catawba note only)', () => {
    it('has no Native actor, group, role, camp or id', () => {
      for (const x of [...M21.actors, ...M21.groups]) {
        expect(x.side, x.id).not.toBe('native');
        expect(x.camp, x.id).toBeUndefined();
      }
      expect(M21.role.side).not.toBe('native');
      expect(M21.role.camp).toBeUndefined();
      expect(M21.segments![0]!.role.side).not.toBe('native');
      for (const id of [
        ...(M21_REGISTRIES.characters ?? []),
        ...(M21_REGISTRIES.outfits ?? []),
        ...(M21_REGISTRIES.items ?? []),
        ...(M21_REGISTRIES.sounds ?? []),
      ])
        expect(id).not.toMatch(/native|catawba|paint|feather|regalia|headdress|whoop|war-/);
    });

    it("puts the note in a narrator-only cutscene with three caption parts, each attributed to the Nation's page", () => {
      const card = M21.dialogue['d-catawba']!;
      expect(card).toHaveLength(3);
      for (const line of card) {
        expect(line.speaker).toBe('narrator');
        expect(line.tone).toBe('neutral');
        expect(line.attested?.url).toBe('https://catawba.com/about-the-nation');
      }
      expect(card[0]!.text).toBe(
        'The Catawba Indian Nation says on its own website: "During the Revolutionary War, the Catawba aligned with the patriots and fought with them against England to help them gain their independence."',
      );
      expect(card[1]!.text).toBe('The page does not name Kings Mountain.');
      expect(card[2]!.text).toBe(
        'The Catawba Indian Nation has its lands in York County, South Carolina, today.',
      );
      const tail = [trigger('tr-end'), trigger('tr-catawba'), trigger('tr-finish')].flatMap((t) =>
        t.do.map((a) => (a.do === 'cutscene' ? a.cutscene : a.do)),
      );
      expect(tail).toEqual(['setEnvironment', 'c-end', 'c-catawba', 'endMission']);
    });

    it('says nothing in any caption about what Catawba men did on the ridge', () => {
      const all = lines.map((x) => x.text).join('\n');
      expect(all.match(/Catawba/g) ?? []).toHaveLength(3);
      expect(all).not.toMatch(
        /Catawba (men|scouts|soldiers|fighters|warriors) (fought|served|were)/i,
      );
      for (const line of lines) {
        if (line.speaker !== 'narrator') expect(line.text).not.toMatch(/Catawba|Cherokee|Shawnee/);
        expect(line.text, line.text).not.toMatch(/warrior|savage|\bIndians\b/i);
      }
    });

    it("keeps WFAE's photo caption and the other Native context in the limits only, labelled", () => {
      const limits = M21.historyNotes.limits!.join('\n');
      expect(limits).toContain(
        '"Catawba warriors supported the patriots during the nearby Battle of Kings Mountain in 1780."',
      );
      expect(limits).toContain("It is the station's own photo caption, not the Nation's");
      expect(limits).toContain('The game does not say what Catawba men did on the ridge');
      expect(limits).toContain('No page opened places Cherokee or Shawnee men on the ridge');
      const shown = visibleText(M21)
        .filter(([, path]) => !/historyNotes\.(limits|sources)/.test(path))
        .map(([t]) => t)
        .join('\n');
      expect(shown).not.toContain('Catawba warriors supported');
      expect(shown).not.toMatch(/Cherokee|Shawnee/);
    });

    it('claims no review by any nation and prints no Native-language word or self-name', () => {
      for (const [text, path] of visibleText(M21)) {
        expect(text, path).not.toMatch(/reviewed|approved by|consulted|blessing|permission of/i);
        expect(text, path).not.toMatch(/yeh|is-WAH|h'reh|Iyeye/i);
      }
      expect(M21.historyNotes.sources.map((s) => s.url)).toContain(
        'https://catawba.com/about-the-nation',
      );
    });
  });

  describe('people and conduct (script 9)', () => {
    it('names the surrender and the revenge without choosing between them', () => {
      const text = [M21.dialogue['d-back']!, M21.dialogue['d-stand']!, M21.dialogue['d-cease']!]
        .flat()
        .map((x) => x.text)
        .join('\n');
      expect(text).toContain('Buford');
      expect(text).toContain('some men did not know a surrender had begun');
      expect(text).toContain('the sources do not agree');
      expect(M21.dialogue['d-cease']![1]!.text).toContain('agreed count');
    });

    it('prints the contested figures as figures with their sources, not as one fact', () => {
      const end = M21.dialogue['d-end']!.map((x) => x.text).join('\n');
      expect(end).toContain('28 Patriots killed and 62 wounded');
      expect(end).toContain('157 Loyalists killed');
      expect(end).toContain('Other sources differ');
      expect(end).toContain('30 in the Park Service handbook');
      expect(end).toContain('36 in the Journal of the American Revolution');
    });

    it("puts the Black soldiers in the closing captions only as a ranger's report, with no speech", () => {
      const end = M21.dialogue['d-end']!;
      expect(end[5]!.text).toContain('as many as a dozen Black men');
      expect(end[5]!.text).toContain('five have been identified');
      const speakers = new Set(lines.map((x) => x.speaker));
      for (const s of ['brody', 'bowman', 'titus']) expect(speakers.has(s)).toBe(false);
    });

    it('puts no woman and no enslaved person on the field and keeps the historical keys', () => {
      for (const x of [...M21.actors, ...M21.groups])
        expect(x.character, x.id).not.toMatch(/woman|enslaved/);
      const key = (id: string) => M21.actors.find((a) => a.id === id)!.historicalFigure;
      expect(key('ferguson')).toBe('ferguson-patrick');
      expect(key('de-peyster')).toBe('de-peyster-abraham');
      expect(key('campbell')).toBe('campbell-william');
      expect(key('shelby')).toBe('shelby-isaac');
      expect(key('johnson')).toBe('johnson-uzal');
      expect(M21.actors.find((a) => a.id === 'ferguson')!.mount).toBe('horse-officer');
    });
  });

  it('grades the script worked examples (section 7.2)', () => {
    const base: MissionStats = {
      primaryTotal: 5,
      primaryDone: 5,
      optionalTotal: 3,
      optionalDone: 0,
      elapsedSeconds: 600,
      shotsFired: 0,
      shotsHit: 0,
      detections: 0,
      losses: 0,
      choiceWeights: [],
    };
    const run = (s: Partial<MissionStats>) => gradeMission(M21.grading, { ...base, ...s });
    expect(M21.grading.metrics).toEqual([
      { metric: 'objectives', weight: 20 },
      { metric: 'optional', weight: 35 },
      { metric: 'choices', weight: 45 },
    ]);
    expect(M21.grading.thresholds).toEqual({ S: 90, A: 75, B: 58, C: 40 });
    expect(run({ optionalDone: 3, choiceWeights: [1, 1, 1, 1] })).toMatchObject({
      score: 100,
      grade: 'S',
    });
    expect(run({ optionalDone: 0, choiceWeights: [0, 0, 0, 0] }).grade).not.toBe('S');
    expect(
      run({ primaryDone: 3, optionalDone: 0, choiceWeights: [-0.75, -0.75, -0.75, 0] }).grade,
    ).toBe('D');
  });

  it('keeps the History Notes card within 200 words, with limits and https sources', () => {
    const n = M21.historyNotes;
    expect(
      words(n.whatHappened) + n.dramatized.reduce((sum, s) => sum + words(s), 0),
    ).toBeLessThanOrEqual(200);
    expect(n.dramatized).toHaveLength(3);
    expect(n.limits).toHaveLength(24);
    expect(n.sources).toHaveLength(21);
    for (const s of n.sources) expect(s.url).toMatch(/^https:\/\//);
    expect(new Set(n.sources.map((s) => s.url)).size).toBe(n.sources.length);
    expect(n.sources.some((s) => /wikipedia/i.test(s.url))).toBe(false);
    expect(n.sources[0]!.url).toContain('irma.nps.gov');
  });

  describe('plays through the mission runtime (fake host)', () => {
    const DT = 1 / 20;
    function begin() {
      const host = new FakeHost({ auto: true });
      const rt = new MissionRuntime(M21, { world: host.world, ui: host.ui });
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
      /** Walks the column's line (the rear, then the head) before the foot of the slope. */
      const line = () => {
        wait(2);
        send(enter('z-line-w'));
        send(enter('z-line-e'));
      };
      /** The evening on the field: the arms, the water, the place Ferguson fell. */
      const field = () => {
        wait(60);
        for (const z of ['z-arms-a', 'z-arms-b', 'z-arms-c', 'z-spring-1', 'z-johnson', 'z-fall']) {
          send(enter(z));
          wait(1);
        }
      };
      return { host, rt, wait, send, choose, enter, use, line, field };
    }
    type Play = ReturnType<typeof begin>;

    /** Plays the slope and the ring, to the point where the segment opens. */
    function toSegment(t: Play, approach: string, charge: string, help: boolean) {
      t.line();
      t.send(t.enter('z-foot'));
      t.choose('n-approach', approach);
      t.wait(14);
      t.send(t.enter('z-slope-high'));
      t.choose('n-charge', charge);
      t.wait(24);
      expect(t.rt.flag('rally-called')).toBe(true);
      t.wait(10);
      if (help) {
        t.send(t.use('mate-b'));
        t.send(t.enter('z-spring-2', 'mate-b'));
      }
      t.wait(40);
      t.send(t.enter('z-ne-view'));
      t.wait(10);
    }

    function throughSegment(t: Play, option: string | null, help: boolean) {
      expect(t.host.calls.some((c) => c.startsWith('switchRole seg-crest'))).toBe(true);
      t.wait(15);
      if (help) {
        t.send(t.use('loy-mate'));
        t.send(t.enter('z-spring-1', 'loy-mate'));
      }
      t.choose('n-surrender-l', option, 120);
      t.wait(12);
      expect(t.host.calls.some((c) => c.startsWith('switchRole main'))).toBe(true);
      t.wait(6);
    }

    it('plays the best run to the Catawba note and grades it S', () => {
      const t = begin();
      toSegment(t, 'climb', 'fall', true);
      throughSegment(t, 'ground', true);
      t.send(t.enter('z-clearing-edge'));
      t.choose('n-prisoners', 'shield');
      t.wait(8);
      expect(t.rt.flag('ceased')).toBe(true);
      t.wait(8);
      t.send(t.use('prisoner'));
      t.send(t.enter('z-guard', 'prisoner'));
      t.field();
      t.wait(100);
      const r = t.rt.result;
      expect(r?.outcome).toBe('o-pass-ridge');
      expect(r?.grade).toBe('S');
      for (const f of [
        'climbed',
        'fell-back',
        'rally-called',
        'neighbour-helped',
        'grounded',
        'loy-neighbour-helped',
        'shielded',
        'ceased',
        'protect-helped',
      ])
        expect(t.rt.flag(f), f).toBe(true);
      for (const c of ['c-end', 'c-catawba']) expect(t.host.calls).toContain(`playCutscene ${c}`);
    });

    it('still passes, with a lower grade, when the player holds, stands and only waits', () => {
      const t = begin();
      toSegment(t, 'hold', 'stand', false);
      throughSegment(t, 'wait', false);
      t.send(t.enter('z-clearing-edge'));
      t.choose('n-prisoners', 'watch');
      t.field();
      t.wait(100);
      const r = t.rt.result;
      expect(r?.outcome).toBe('o-pass-ridge');
      expect(['B', 'C', 'D']).toContain(r?.grade);
      expect(t.rt.flag('held')).toBe(true);
      expect(t.rt.flag('watched')).toBe(true);
    });

    it('takes the hesitate result at the first two nodes', () => {
      const t = begin();
      t.line();
      t.send(t.enter('z-foot'));
      t.choose('n-approach', null);
      expect(t.rt.flag('n1-done')).toBe(true);
      t.wait(14);
      t.send(t.enter('z-slope-high'));
      t.choose('n-charge', null);
      expect(t.rt.flag('n2-done')).toBe(true);
    });

    it('carries a slow player into the charge by a timer', () => {
      const t = begin();
      t.line();
      t.send(t.enter('z-foot'));
      t.choose('n-approach', 'climb');
      t.wait(85);
      expect(t.host.choiceOpen?.node).toBe('n-charge');
    });

    it('ends in the what-if, with no grade, when the player stands by', () => {
      const t = begin();
      toSegment(t, 'climb', 'fall', false);
      throughSegment(t, 'ground', false);
      t.send(t.enter('z-clearing-edge'));
      t.choose('n-prisoners', 'stand');
      t.wait(4);
      expect(t.rt.result?.outcome).toBe('o-wi-stand');
      expect(t.rt.result?.grade).toBeUndefined();
      expect(t.host.calls).toContain('playCutscene c-stand');
    });

    it('fails killed when the player dies', () => {
      const t = begin();
      t.wait(2);
      t.send({ type: 'playerDied' });
      expect(t.rt.result?.outcome).toBe('o-fail-killed');
    });
  });

  it('carries no tool or AI name and no design-document wording in any player-visible text', () => {
    for (const [text, path] of visibleText(M21)) {
      expect(text, path).not.toMatch(/\b(claude|anthropic|opengame)\b/i);
      expect(text, path).not.toMatch(/\bAI\b/);
      expect(text, path).not.toMatch(/`|\bsection \d|\bthe sheet\b|\bsearch summar|\bADR\b/i);
      expect(text, path).not.toMatch(/\bTR\b|\(G\)|\bE-\d\d\b/);
    }
  });
});
