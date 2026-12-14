import { describe, expect, it } from 'vitest';
import * as indexExports from '../../src/missions/data';
import { SLICE_SOUNDS } from '../../src/missions/data/registries';
import { M18_REGISTRIES, M18_SOUNDS } from '../../src/missions/data/registries-m18';
import { M18 } from '../../src/missions/data/m18-winter-camp';
import { UNRELEASED_MISSIONS } from '../../src/missions/data/unreleased';
import { captionDurationMs } from '../../src/missions/captions';
import { gradeMission, type MissionStats } from '../../src/missions/grading';
import { MissionRuntime } from '../../src/missions/runtime';
import type { MissionEvent } from '../../src/missions/runtime-api';
import type { Condition, MissionDef } from '../../src/missions/schema';
import { collectScript, validateMission, visibleText } from '../../src/missions/validate';
import { FakeHost } from './fixtures/fake-mission-host';

const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;
const lines = Object.values(M18.dialogue).flat();
const shotSeconds = (id: string): number =>
  M18.cutscenes.find((c) => c.id === id)!.shots.reduce((sum, s) => sum + s.seconds, 0);
const captionSeconds = (id: string): number =>
  M18.dialogue[id]!.reduce((sum, line) => sum + captionDurationMs(line) / 1000, 0);
const trigger = (id: string) => M18.triggers.find((t) => t.id === id)!;
const SILENT = ['steuben', 'washington', 'waldo', 'wayne', 'angell', 'greene', 'nurse'];

describe('M18 The Winter Camp (mission data)', () => {
  const result = validateMission(M18, M18_REGISTRIES);

  it('has no validator errors and no warnings (N1 and N2 mark the likeliest reading; MD-07)', () => {
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('matches the script numbers', () => {
    expect(M18.id).toBe('a5-valley-forge');
    expect(M18.order).toBe(18);
    expect(M18.act).toBe(5);
    expect(M18.targetMinutes).toEqual([10, 13]);
    expect(M18.stages).toBeUndefined();
    expect(M18.segments!.map((s) => s.id)).toEqual(['seg-laundress']);
    expect(M18.choices.map((c) => c.id)).toEqual(['n-farm', 'n-drill', 'n-night']);
    expect(M18.choices.map((c) => c.options.length)).toEqual([3, 3, 3]);
    expect(M18.outcomes.map((o) => [o.id, o.kind])).toEqual([
      ['o-pass-week', 'pass'],
      ['o-fail-killed', 'fail'],
      ['o-pass-desert', 'pass'],
    ]);
    expect(M18.objectives.filter((o) => o.kind === 'primary')).toHaveLength(5);
    expect(M18.objectives.filter((o) => o.kind === 'optional')).toHaveLength(4);
    expect(M18.failConditions.map((f) => [f.id, f.outcome])).toEqual([
      ['fc-killed', 'o-fail-killed'],
    ]);
    expect(M18.checkpoints).toHaveLength(5);
    expect(M18.cutscenes.map((c) => c.id)).toEqual(['c-intro', 'c-desert', 'c-end', 'c-oneida']);
    expect(M18.actors).toHaveLength(11);
    expect(M18.groups).toHaveLength(6);
  });

  it('names the set pack, the crop and the size (S-50)', () => {
    expect(M18.map.pack).toBe('set-07-delaware');
    expect(M18.map.terrain).toBe('set-07-delaware-m3');
    expect(M18.map.sizeMeters).toEqual([900, 1000]);
    expect((M18.map.sizeMeters[0] * M18.map.sizeMeters[1]) / 1e6).toBeCloseTo(0.9, 2);
    expect(M18.date).toEqual({
      start: '1778-02-23',
      end: '1778-02-28',
      label: 'February 23, 1778',
    });
    expect(M18.environment).toEqual({ startHour: 7.5, weather: 'overcast', season: 'winter' });
  });

  it('plays a private with no cartridges, then a woman with the army with none either', () => {
    expect(M18.role).toMatchObject({
      sex: 'male',
      side: 'patriot',
      outfit: 'continental-worn',
      loadout: ['continental-musket', 'cartridge-box'],
      rounds: 0,
    });
    const seg = M18.segments![0]!;
    expect(seg.role).toMatchObject({
      sex: 'female',
      side: 'patriot',
      outfit: 'woman-with-army',
      loadout: [],
      rounds: 0,
    });
    expect(seg.card.date.label).toBe('Late February 1778');
    const switches = collectScript(M18).actions.flatMap(([a]) =>
      a.do === 'switchRole' ? [a.segment] : [],
    );
    expect(switches).toEqual(['seg-laundress', 'main']);
  });

  it('is registered for tests and the pending list, not exported to the app (ADR 0014)', () => {
    expect(UNRELEASED_MISSIONS.map((m) => m.id)).toContain('a5-valley-forge');
    const exported = Object.values(indexExports).filter(
      (x): x is MissionDef => typeof x === 'object' && x !== null && 'historyNotes' in x,
    );
    expect(exported.map((m) => m.id)).not.toContain(M18.id);
  });

  it('adds four sound names beside the slice lists and plays each one', () => {
    for (const id of M18_SOUNDS) expect(SLICE_SOUNDS as readonly string[]).not.toContain(id);
    const played = [
      ...collectScript(M18).actions.flatMap(([a]) => (a.do === 'playSound' ? [a.sound] : [])),
      ...M18.cutscenes.flatMap((c) => (c.cues ?? []).map((q) => q.sound)),
    ];
    for (const id of M18_SOUNDS) expect(played, id).toContain(id);
    // No music through the hungry night.
    expect(played.filter((s) => /music/.test(s))).toEqual([]);
  });

  describe('a week with no fight', () => {
    it('keeps alertness at 0, gives no group a firearm tuning above continental and kills nobody', () => {
      const { actions } = collectScript(M18);
      const levels = actions.flatMap(([a]) => (a.do === 'setAlertness' ? [a.level] : []));
      expect(levels).toEqual([0]);
      expect(actions.some(([a]) => a.do === 'casualty')).toBe(false);
      for (const x of [...M18.actors, ...M18.groups]) expect(x.side).not.toMatch(/british|hessian/);
      expect(M18.groups.some((g) => g.countsAsLoss)).toBe(false);
      expect(M18.actors.every((a) => a.essential)).toBe(true);
    });

    it('moves through the week with a grey sky and a clear night after the storm', () => {
      const envs = collectScript(M18).actions.flatMap(([a]) =>
        a.do === 'setEnvironment' ? [a] : [],
      );
      expect(envs.map((e) => [e.hour, e.weather])).toEqual([
        [7.5, 'overcast'],
        [10, 'overcast'],
        [13, 'overcast'],
        [21, 'clear'],
        [6.7, 'overcast'],
        [16, 'overcast'],
        [9, 'clear'],
      ]);
    });
  });

  describe('objectives, flags and choices', () => {
    it('switches on every objective a trigger can complete', () => {
      const { actions } = collectScript(M18);
      const on = new Set(
        actions.flatMap(([a]) =>
          a.do === 'setObjective' && a.state === 'active' ? [a.objective] : [],
        ),
      );
      for (const o of M18.objectives)
        expect(o.initiallyActive === true || on.has(o.id), o.id).toBe(true);
      expect(M18.objectives.filter((o) => o.initiallyActive).map((o) => o.id)).toEqual([
        'o-ration',
      ]);
    });

    it('sets every flag a condition reads', () => {
      const { actions, conditions } = collectScript(M18);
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

    it('carries the script weights and marks only the desertion as historical', () => {
      expect(M18.choices.map((c) => c.options.map((o) => o.gradeWeight))).toEqual([
        [1, -0.75, 0],
        [1, 0, -0.75],
        [1, 0, 0],
      ]);
      expect(M18.choices.map((c) => c.hesitate.gradeWeight)).toEqual([-0.25, -0.25, -0.25]);
      expect(
        M18.choices.map((c) => c.options.filter((o) => o.historical).map((o) => o.id)),
      ).toEqual([['pay'], ['join'], ['slip']]);
      for (const node of M18.choices)
        for (const o of node.options) expect(o.label.length).toBeLessThanOrEqual(60);
    });

    it('sets the node flag on every option and hesitate result except the leaving option', () => {
      const flags = ['n1-done', 'n2-done', 'n3-done'];
      M18.choices.forEach((node, i) => {
        for (const o of node.options) {
          if (o.id === 'slip') continue;
          expect(
            o.do.some((a) => a.do === 'setFlag' && a.flag === flags[i]),
            `${node.id}.${o.id}`,
          ).toBe(true);
        }
        expect(node.hesitate.do.some((a) => a.do === 'setFlag' && a.flag === flags[i])).toBe(true);
      });
      const slip = M18.choices[2]!.options.find((o) => o.id === 'slip')!;
      expect(slip.tone).toBe('dark');
      expect(slip.do).toContainEqual({ do: 'cutscene', cutscene: 'c-desert' });
      expect(slip.historical).toBe(true);
      expect(slip.do).toContainEqual({ do: 'endMission', outcome: 'o-pass-desert' });
      expect(M18.outcomes.find((o) => o.id === 'o-pass-desert')!.gradeCap).toBe('C');
    });

    it('lets the coughing man be helped with the assisted walk and never die', () => {
      expect(trigger('tr-sick').do).toContainEqual({
        do: 'pair',
        kind: 'assist',
        actor: 'mate-2',
        with: ['player'],
      });
      expect(M18.objectives.find((o) => o.id === 'o-sick')!.onComplete![0]!.do).toBe('unpair');
    });
  });

  describe('captions', () => {
    it('speaks only through the cast, the player and the narrator, with a tone on every line', () => {
      const ids = new Set(M18.actors.map((a) => a.id));
      for (const line of lines) {
        expect(line.tone, line.text).toBeDefined();
        if (line.speaker !== 'narrator' && line.speaker !== 'player')
          expect(ids.has(line.speaker), line.speaker).toBe(true);
      }
      expect(lines.filter((x) => x.to !== undefined).length).toBeGreaterThan(40);
    });

    it('gives Steuben, Washington, Waldo, Wayne, Angell, Greene and the nurse no spoken line', () => {
      for (const id of SILENT) expect(lines.filter((x) => x.speaker === id)).toEqual([]);
    });

    it('gives shouted lines a delivery', () => {
      expect(M18.dialogue['d-dr-skip']![0]!.delivery).toBe('shout');
      for (const id of ['d-cmd-1', 'd-cmd-2', 'd-cmd-3', 'd-cmd-4'])
        expect(M18.dialogue[id]![0]!.delivery, id).toBe('shout');
    });

    it('attests the quotations to the pages they came from', () => {
      const attested = (id: string, n: number) => M18.dialogue[id]![n]!.attested?.url;
      expect(attested('d-intro', 3)).toContain('valley-forge-why-are-we-sent');
      expect(attested('d-intro', 4)).toContain('journals-of-valley-forge-feb');
      expect(attested('d-night', 3)).toContain('journals-of-valley-forge-jan');
      expect(attested('d-dr-end', 0)).toContain('vonsteuben');
      expect(attested('d-wash', 0)).toContain('valleyforgewomen');
      expect(attested('d-end', 3)).toContain('patriotsofcoloratvalleyforge');
      expect(M18.dialogue['d-wash-names']![1]!.text).toContain(
        '"Mrs Washington arrivd in Camp this evening."',
      );
      expect(M18.dialogue['d-intro']![4]!.text).toContain('"little less, than a famine."');
    });

    it('keeps out the lines the script keeps out', () => {
      const text = lines.map((x) => x.text).join('\n');
      expect(text).not.toMatch(
        /coldest winter of the war\. Snow, thaw.*bloody|bloody footprints|praying/i,
      );
      expect(text).not.toMatch(/huts? (count|numbers?)|1,500 huts|2,000-odd/);
      // "It was not the coldest winter" is the Park Service's words; the notes give them.
      expect(text).not.toMatch(/the coldest winter ever/i);
      // The paper is "paper" and nothing more.
      expect(text).not.toMatch(/continental dollar|certificate|currency|scrip/i);
    });

    it('keeps every cutscene dialogue inside its shots and every cue inside its cutscene', () => {
      for (const c of M18.cutscenes) {
        const total = c.shots.reduce((s, x) => s + x.seconds, 0);
        if (c.dialogue) expect(captionSeconds(c.dialogue), c.id).toBeLessThanOrEqual(total);
        for (const q of c.cues ?? []) expect(q.at).toBeLessThan(total);
      }
      expect(M18.intro.seconds).toBe(shotSeconds('c-intro'));
      expect(M18.intro.seconds).toBeLessThanOrEqual(60);
      expect(M18.intro.seconds).toBeGreaterThanOrEqual(15);
    });

    it('fits the beat table: captions on the main path come to about four and a half minutes', () => {
      const main = [
        'd-hut',
        'd-ration',
        'd-farm',
        'd-home-fed',
        'd-parade',
        'd-steuben',
        'd-cmd-1',
        'd-cmd-2',
        'd-cmd-3',
        'd-cmd-4',
        'd-dr-end',
        'd-wash',
        'd-wash-names',
        'd-wash-end',
        'd-night',
        'd-dawn',
      ].reduce((sum, id) => sum + captionSeconds(id), 0);
      expect(main).toBeGreaterThan(150);
      expect(main).toBeLessThan(230);
    });
  });

  describe('Native content (ADR 0022, Tier A end card only)', () => {
    it('has no Native actor, group, role, camp or id', () => {
      for (const x of [...M18.actors, ...M18.groups]) {
        expect(x.side, x.id).not.toBe('native');
        expect(x.camp, x.id).toBeUndefined();
      }
      for (const r of [M18.role, ...M18.segments!.map((s) => s.role)]) {
        expect(r.side).not.toBe('native');
        expect(r.camp).toBeUndefined();
      }
      for (const id of [
        ...(M18_REGISTRIES.characters ?? []),
        ...(M18_REGISTRIES.outfits ?? []),
        ...(M18_REGISTRIES.items ?? []),
        ...(M18_REGISTRIES.sounds ?? []),
      ])
        expect(id).not.toMatch(/native|paint|feather|regalia|headdress|whoop|war-/);
    });

    it('puts the card in a narrator-only cutscene after the close, with nine caption parts and a source on each deed', () => {
      const card = M18.dialogue['d-oneida']!;
      expect(card).toHaveLength(9);
      for (const line of card) {
        expect(line.speaker).toBe('narrator');
        expect(line.tone).toBe('neutral');
      }
      expect(card.slice(0, 8).every((x) => x.attested !== undefined)).toBe(true);
      expect(card[0]!.attested!.url).toBe(
        'https://www.oneidaindiannation.org/polly-cooper-oneida-heroine/',
      );
      const tail = trigger('tr-end').do.map((a) => (a.do === 'cutscene' ? a.cutscene : a.do));
      expect(tail).toEqual(['setEnvironment', 'c-end', 'setEnvironment', 'c-oneida', 'endMission']);
    });

    it("gives the Oneida Indian Nation's account first and says where the sources differ", () => {
      const card = M18.dialogue['d-oneida']!.map((x) => x.text);
      // The splitter cut the long lines: [0] says the sources differ, [1] to [3] are the Nation's
      // account, [4] and [5] the Park Service and the Trust.
      expect(card[0]).toContain('The sources tell one part of this winter differently');
      expect(card[1]).toContain('The Oneida Indian Nation says');
      expect(card[1]).toContain('Chief Shenendoah');
      expect(card[2]).toContain('gives no year');
      expect(card[3]).toContain('"their time of need"');
      expect(card[4]).toContain('15 May 1778');
      expect(card[5]).toContain('April');
      expect(card[6]).toContain(
        'The sources do not agree, so this game shows no Oneida in the February camp.',
      );
      expect(card[7]).toContain('thirty-four of the fifty');
      expect(card[8]).toContain('are present today');
    });

    it("keeps 'warriors' and 'Indians' out of the narrator's words and on the card only as quotations in the notes", () => {
      for (const line of Object.values(M18.dialogue).flat()) {
        expect(line.text.replaceAll('Oneida Indian Nation', 'the Nation'), line.text).not.toMatch(
          /warrior|Indians?\b|braves?|savage|(?<!Commander in )chief\b(?! Shenendoah)/i,
        );
      }
      const limits = M18.historyNotes.limits!.join('\n');
      expect(limits).toContain('"He was an Indian"');
      expect(limits).toContain('"close to fifty"');
      expect(limits).toContain('threats from the British and British American Indian Allies');
    });

    it('claims no review by any nation and prints no Native-language word or self-name', () => {
      for (const [text, path] of visibleText(M18)) {
        expect(text, path).not.toMatch(/reviewed|approved by|consulted|blessing|permission of/i);
        expect(text, path).not.toMatch(
          /Onyota|Haudenosaunee|Kanien|Tuscarora Nation of North Carolina/,
        );
      }
      expect(M18.historyNotes.sources.map((s) => s.url)).toContain('https://tuscaroranation.org');
    });
  });

  describe('people and conduct (script 9)', () => {
    it('shows no death, burial or grave: no cutscene shot or caption claims one and no casualty is scripted', () => {
      expect(collectScript(M18).actions.some(([a]) => a.do === 'casualty')).toBe(false);
      expect(M18.dialogue['d-end']![0]!.text).toContain('died at Valley Forge');
    });

    it('puts a Black soldier in the mess in the same register as everyone and names no real soldier as a speaker', () => {
      expect(M18.actors.find((a) => a.id === 'mate-3')).toBeDefined();
      const speakers = new Set(lines.map((x) => x.speaker));
      expect(speakers.has('hull') || speakers.has('poor')).toBe(false);
      const endText = M18.dialogue['d-end']!.map((x) => x.text).join(' ');
      expect(endText).toContain('700 to 720 Patriots of African descent');
      expect(endText).toContain(
        'at least 115 Black soldiers from Rhode Island',
      );
    });

    it('makes the farmer a civilian with no side drawn and makes taking food a documented hardship, not a robbery', () => {
      expect(M18.actors.find((a) => a.id === 'farmer')!.side).toBe('civilian');
      const take = M18.dialogue['d-fa-take']!.map((x) => x.text).join(' ');
      expect(take).toContain('The sources do not say how often');
      expect(take).toContain('12 January');
    });
  });

  it('grades the script worked examples (section 7.2)', () => {
    const base: MissionStats = {
      primaryTotal: 5,
      primaryDone: 5,
      optionalTotal: 4,
      optionalDone: 0,
      elapsedSeconds: 520,
      shotsFired: 0,
      shotsHit: 0,
      detections: 0,
      losses: 0,
      choiceWeights: [],
    };
    const run = (s: Partial<MissionStats>) => gradeMission(M18.grading, { ...base, ...s });
    expect(M18.grading.metrics.map((m) => [m.metric, m.weight])).toEqual([
      ['objectives', 35],
      ['optional', 25],
      ['choices', 40],
    ]);
    expect(M18.grading.thresholds).toEqual({ S: 90, A: 75, B: 58, C: 40 });
    const examples: Array<[Partial<MissionStats>, number, string]> = [
      [{ optionalDone: 4, choiceWeights: [1, 1, 1] }, 100, 'S'],
      [{ optionalDone: 3, choiceWeights: [1, 1, 0] }, 87.1, 'A'],
      [{ optionalDone: 2, choiceWeights: [1, 1, 1] }, 87.5, 'A'],
      [{ optionalDone: 1, choiceWeights: [0, 0, 0] }, 61.3, 'B'],
      [{ optionalDone: 2, choiceWeights: [-0.75, 0, 1] }, 69.2, 'B'],
      [{ optionalDone: 0, choiceWeights: [-0.25, -0.25, -0.25] }, 50, 'C'],
      [{ primaryDone: 4, optionalDone: 1, choiceWeights: [-0.75, -0.75, 0] }, 44.3, 'C'],
      [{ primaryDone: 4, optionalDone: 0, choiceWeights: [-0.75, -0.75, -0.25] }, 36.3, 'D'],
    ];
    for (const [stats, score, grade] of examples) {
      const g = run(stats);
      expect(g.score).toBeCloseTo(score, 1);
      expect(g.grade).toBe(grade);
    }
  });

  it('keeps the History Notes card within 200 words, with limits and https sources', () => {
    const n = M18.historyNotes;
    expect(
      words(n.whatHappened) + n.dramatized.reduce((sum, s) => sum + words(s), 0),
    ).toBeLessThanOrEqual(200);
    expect(n.dramatized).toHaveLength(5);
    expect(n.limits).toHaveLength(13);
    expect(n.sources).toHaveLength(18);
    for (const s of n.sources) expect(s.url).toMatch(/^https:\/\//);
    expect(new Set(n.sources.map((s) => s.url)).size).toBe(n.sources.length);
    expect(n.sources.some((s) => /wikipedia/i.test(s.url))).toBe(false);
    expect(n.sources[0]!.url).toContain('nps.gov');
    expect(n.sources.map((s) => s.url)).toContain(
      'https://www.oneidaindiannation.org/polly-cooper-oneida-heroine/',
    );
  });

  describe('plays through the mission runtime (fake host)', () => {
    const DT = 1 / 20;
    function begin() {
      const host = new FakeHost({ auto: true });
      const rt = new MissionRuntime(M18, { world: host.world, ui: host.ui });
      rt.start();
      const wait = (seconds: number) => {
        for (let i = 0; i < seconds / DT; i++) rt.tick(DT);
      };
      const send = (...events: MissionEvent[]) => {
        for (const e of events) rt.push(e);
        rt.tick(DT);
      };
      const choose = (node: string, option: string | null, max = 40) => {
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

    /** Plays the week to the point where the night choice opens. Returns the helper. */
    function toNight(farm: string | null, drill: string | null) {
      const t = begin();
      t.wait(2);
      t.send(t.use('issue-clerk'));
      t.send(t.use('neighbour-b'));
      t.send(t.enter('z-farm'));
      t.choose('n-farm', farm);
      t.send(t.enter('z-hut'));
      t.wait(25);
      t.send(t.enter('z-parade'));
      t.wait(25);
      t.choose('n-drill', drill);
      if (drill === 'join') t.send(t.enter('z-front-file'));
      else if (drill === 'motions' || drill === null) t.send(t.enter('z-back-rank'));
      t.wait(70);
      expect(t.rt.flag('drill-over')).toBe(true);
      t.send(t.enter('z-hut'));
      t.wait(3);
      expect(t.host.calls.some((c) => c.startsWith('switchRole seg-laundress'))).toBe(true);
      t.wait(2);
      t.send(t.use('m-wash'));
      t.send(t.enter('z-sick-hut'));
      t.wait(12);
      expect(t.host.calls).toContain(
        'switchRole main A private in a Continental regiment (composite)',
      );
      t.wait(10);
      return t;
    }

    it('plays the whole mission with the best answers and grades it S', () => {
      const t = toNight('pay', 'join');
      expect(t.rt.flag('learned')).toBe(true);
      t.choose('n-night', 'stay');
      t.send(t.use('mate-2'));
      t.send(t.enter('z-fire-place', 'mate-2'));
      t.wait(60);
      expect(t.rt.flag('dawn')).toBe(true);
      t.wait(10);
      const r = t.rt.result;
      expect(r?.outcome).toBe('o-pass-week');
      expect(r?.grade).toBe('S');
      for (const f of ['paid', 'shared', 'sick-helped', 'in-front', 'stayed', 'learned'])
        expect(t.rt.flag(f), f).toBe(true);
      for (const c of ['c-end', 'c-oneida']) expect(t.host.calls).toContain(`playCutscene ${c}`);
      expect(
        t.host.calls.filter((c) => c.startsWith('switchRole')).map((c) => c.split(' ')[1]),
      ).toEqual(['seg-laundress', 'main']);
    });

    it('ends in a lower pass when the player takes the food, drills in the rear rank and trades the blanket', () => {
      const t = toNight('take', 'motions');
      expect(t.rt.flag('learned')).not.toBe(true);
      t.choose('n-night', 'trade');
      t.wait(60);
      t.wait(10);
      const r = t.rt.result;
      expect(r?.outcome).toBe('o-pass-week');
      expect(['B', 'C']).toContain(r?.grade);
      expect(t.rt.flag('took')).toBe(true);
      expect(t.rt.flag('traded')).toBe(true);
    });

    it('fails the drill objective, not the mission, when the player slips away', () => {
      const t = toNight('hungry', 'skip');
      t.choose('n-night', null);
      t.wait(70);
      expect(t.rt.result?.outcome).toBe('o-pass-week');
      expect(t.host.calls).toContain('setObjective o-drill failed');
    });

    it('passes, capped at C, when the player slips away from the camp', () => {
      const t = toNight('pay', 'join');
      t.choose('n-night', 'slip');
      t.wait(4);
      expect(t.rt.result?.outcome).toBe('o-pass-desert');
      expect(t.rt.result?.kind).toBe('pass');
      expect(['C', 'D']).toContain(t.rt.result?.grade);
      expect(t.host.calls).toContain('playCutscene c-desert');
    });

    it('fails killed when the player dies', () => {
      const t = begin();
      t.wait(2);
      t.send({ type: 'playerDied' });
      expect(t.rt.result?.outcome).toBe('o-fail-killed');
    });
  });

  it('carries no tool or AI name and no design-document wording in any player-visible text', () => {
    for (const [text, path] of visibleText(M18)) {
      expect(text, path).not.toMatch(/\b(claude|anthropic|opengame)\b/i);
      expect(text, path).not.toMatch(/\bAI\b/);
      expect(text, path).not.toMatch(/`|\bsection \d|\bthe sheet\b|\bsearch summar|\bADR\b/i);
      expect(text, path).not.toMatch(/\bTR\b|\(G\)|\bE-\d\d\b/);
    }
  });
});
