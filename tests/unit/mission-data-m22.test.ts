import { describe, expect, it } from 'vitest';
import * as indexExports from '../../src/missions/data';
import { SLICE_SOUNDS } from '../../src/missions/data/registries';
import { M22_REGISTRIES, M22_SOUNDS } from '../../src/missions/data/registries-m22';
import { M22 } from '../../src/missions/data/m22-cowpens';
import { captionDurationMs } from '../../src/missions/captions';
import { gradeMission, type MissionStats } from '../../src/missions/grading';
import { MissionRuntime } from '../../src/missions/runtime';
import type { MissionEvent } from '../../src/missions/runtime-api';
import type { Condition, MissionDef } from '../../src/missions/schema';
import { collectScript, validateMission, visibleText } from '../../src/missions/validate';
import { FakeHost } from './fixtures/fake-mission-host';

const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;
const lines = Object.values(M22.dialogue).flat();
const shotSeconds = (id: string): number =>
  M22.cutscenes.find((c) => c.id === id)!.shots.reduce((sum, s) => sum + s.seconds, 0);
const captionSeconds = (id: string): number =>
  M22.dialogue[id]!.reduce((sum, line) => sum + captionDurationMs(line) / 1000, 0);
const trigger = (id: string) => M22.triggers.find((t) => t.id === id)!;
const SILENT = ['howard', 'washington', 'wash-1', 'wash-2', 'tarleton', 'legion-1'];

describe('M22 Cowpens (mission data)', () => {
  const result = validateMission(M22, M22_REGISTRIES);

  it('has no validator errors and no warnings', () => {
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('matches the script numbers', () => {
    expect(M22.id).toBe('a6-cowpens');
    expect(M22.order).toBe(22);
    expect(M22.act).toBe(6);
    expect(M22.targetMinutes).toEqual([10, 12]);
    expect(M22.stages).toBeUndefined();
    expect(M22.segments).toBeUndefined();
    expect(M22.choices.map((c) => c.id)).toEqual(['n-line', 'n-fall', 'n-turn']);
    expect(M22.choices.map((c) => c.options.length)).toEqual([3, 4, 3]);
    expect(M22.outcomes.map((o) => [o.id, o.kind])).toEqual([
      ['o-pass-turn', 'pass'],
      ['o-fail-killed', 'fail'],
      ['o-fail-ridden', 'fail'],
      ['o-wi-stayed', 'whatif'],
    ]);
    expect(M22.objectives.filter((o) => o.kind === 'primary')).toHaveLength(5);
    expect(M22.objectives.filter((o) => o.kind === 'optional')).toHaveLength(3);
    expect(M22.failConditions.map((f) => [f.id, f.outcome])).toEqual([
      ['fc-killed', 'o-fail-killed'],
      ['fc-ridden', 'o-fail-ridden'],
    ]);
    expect(M22.checkpoints).toHaveLength(5);
    expect(M22.cutscenes.map((c) => c.id)).toEqual(['c-intro', 'c-stayed', 'c-end', 'c-cherokee']);
    expect(M22.actors).toHaveLength(16);
    expect(M22.groups).toHaveLength(11);
    expect(lines).toHaveLength(91);
  });

  it('names the set pack, the crop and the size (S-50), a dusk start and a winter season', () => {
    expect(M22.map.pack).toBe('set-09-carolinas');
    expect(M22.map.terrain).toBe('set-09-carolinas-m2');
    expect(M22.map.sizeMeters).toEqual([950, 950]);
    expect((M22.map.sizeMeters[0] * M22.map.sizeMeters[1]) / 1e6).toBeCloseTo(0.9, 2);
    expect(M22.date).toEqual({
      start: '1781-01-16',
      end: '1781-01-17',
      label: 'January 16, 1781, dusk',
    });
    expect(M22.environment).toEqual({ startHour: 17, weather: 'clear', season: 'winter' });
  });

  it('plays a male South Carolina militiaman with a musket and 20 rounds and no bayonet', () => {
    expect(M22.role).toMatchObject({
      sex: 'male',
      side: 'patriot',
      outfit: 'militia-winter',
      loadout: ['militia-musket', 'powder-horn', 'cartridge-box'],
      rounds: 20,
    });
    expect(M22.role.loadout).not.toContain('bayonet');
  });

  it('is registered for tests, not exported to the app (ADR 0014)', () => {
    const exported = Object.values(indexExports).filter(
      (x): x is MissionDef => typeof x === 'object' && x !== null && 'historyNotes' in x,
    );
    expect(exported.map((m) => m.id)).not.toContain(M22.id);
  });

  it('adds four sound names beside the slice lists, plays each, and has no music in the fight', () => {
    for (const id of M22_SOUNDS) expect(SLICE_SOUNDS as readonly string[]).not.toContain(id);
    const played = [
      ...collectScript(M22).actions.flatMap(([a]) => (a.do === 'playSound' ? [a.sound] : [])),
      ...M22.cutscenes.flatMap((c) => (c.cues ?? []).map((q) => q.sound)),
    ];
    for (const id of M22_SOUNDS) expect(played, id).toContain(id);
    expect(played.filter((s) => /music/.test(s))).toEqual([]);
  });

  describe('the alertness ladder, the volleys and the surrender', () => {
    it('steps alertness 0, 2, 3, 0 and moves from dusk through the night to noon, always clear', () => {
      const levels = collectScript(M22).actions.flatMap(([a]) =>
        a.do === 'setAlertness' ? [a.level] : [],
      );
      expect(levels).toEqual([0, 2, 3, 0]);
      const envs = collectScript(M22).actions.flatMap(([a]) =>
        a.do === 'setEnvironment' ? [a] : [],
      );
      expect(envs.map((e) => [e.hour, e.weather])).toEqual([
        [17, 'clear'],
        [3, 'clear'],
        [5.7, 'clear'],
        [6.7, 'clear'],
        [7.1, 'clear'],
        [9, 'clear'],
        [12, 'clear'],
      ]);
    });

    it('holds the British for 35 s, then 25 s of volleys, then the charge', () => {
      const secs = (n: string) =>
        collectScript(M22).actions.flatMap(([a]) =>
          a.do === 'startTimer' && a.timer === n ? [a.seconds] : [],
        );
      expect(secs('t-close')).toEqual([35, 35, 35, 35]);
      expect(secs('t-volleys')).toEqual([25]);
      expect(secs('t-dragoons')).toEqual([180]);
      expect(secs('t-turn')).toEqual([20, 20, 20, 20]);
      expect(trigger('tr-charge').when).toEqual({ kind: 'timerElapsed', timer: 't-volleys' });
    });

    it('has the British yield with the surrender behaviour and sets no player harm on them', () => {
      const acts = trigger('tr-surrender').do;
      for (const g of ['g-center', 'g-fus', 'g-71'])
        expect(acts).toContainEqual({ do: 'setBehavior', target: g, behavior: 'surrender' });
    });

    it('does not bring a failed `o-fire` back after the player ran in N1', () => {
      expect(trigger('tr-fire-on').when).toMatchObject({ kind: 'all' });
      expect(JSON.stringify(trigger('tr-fire-on').when)).toContain('ran-early');
    });
  });

  describe('objectives, flags and choices', () => {
    it('switches on every objective a trigger can complete', () => {
      const { actions } = collectScript(M22);
      const on = new Set(
        actions.flatMap(([a]) =>
          a.do === 'setObjective' && a.state === 'active' ? [a.objective] : [],
        ),
      );
      for (const o of M22.objectives)
        expect(o.initiallyActive === true || on.has(o.id), o.id).toBe(true);
      expect(M22.objectives.filter((o) => o.initiallyActive).map((o) => o.id)).toEqual(['o-camp']);
    });

    it('sets every flag a condition reads', () => {
      const { actions, conditions } = collectScript(M22);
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
      expect(M22.choices.map((c) => c.options.map((o) => o.gradeWeight))).toEqual([
        [1, 0, -0.75],
        [1, 0, -0.75, 0],
        [1, 0, -0.75],
      ]);
      expect(M22.choices.map((c) => c.hesitate.gradeWeight)).toEqual([-0.25, -0.25, -0.25]);
      expect(
        M22.choices.map((c) => c.options.filter((o) => o.historical).map((o) => o.id)),
      ).toEqual([
        ['hold', 'early'],
        ['left', 'right', 'horses'],
        ['reform', 'flank', 'out'],
      ]);
      for (const node of M22.choices)
        for (const o of node.options) expect(o.label.length).toBeLessThanOrEqual(60);
    });

    it('sets the node flag on every option and hesitate result except the what-if', () => {
      const flags = ['n1-done', 'n2-done', 'n3-done'];
      M22.choices.forEach((node, i) => {
        for (const o of node.options) {
          if (o.id === 'stay') continue;
          expect(
            o.do.some((a) => a.do === 'setFlag' && a.flag === flags[i]),
            `${node.id}.${o.id}`,
          ).toBe(true);
        }
        expect(node.hesitate.do.some((a) => a.do === 'setFlag' && a.flag === flags[i])).toBe(true);
      });
      const stay = M22.choices[1]!.options.find((o) => o.id === 'stay')!;
      expect(stay.tone).toBe('dark');
      expect(stay.do).toContainEqual({ do: 'cutscene', cutscene: 'c-stayed' });
      expect(stay.do).toContainEqual({ do: 'endMission', outcome: 'o-wi-stayed' });
    });

    it('counts only the mess as losses and never the named men', () => {
      expect(M22.groups.filter((g) => g.countsAsLoss).map((g) => g.id)).toEqual(['g-mess']);
      expect(M22.actors.every((a) => a.essential && a.countsAsLoss !== true)).toBe(true);
      expect(trigger('tr-wounded').do).toContainEqual({
        do: 'pair',
        kind: 'assist',
        actor: 'wounded-mil',
        with: ['player'],
      });
      expect(trigger('tr-wound').do).toContainEqual({
        do: 'casualty',
        target: 'wounded-mil',
        state: 'wounded',
      });
    });
  });

  describe('captions', () => {
    it('speaks only through the cast, the player and the narrator, with a tone on every line', () => {
      const ids = new Set(M22.actors.map((a) => a.id));
      for (const line of lines) {
        expect(line.tone, line.text).toBeDefined();
        if (line.speaker !== 'narrator' && line.speaker !== 'player')
          expect(ids.has(line.speaker), line.speaker).toBe(true);
      }
      expect(lines.filter((x) => x.to !== undefined).length).toBeGreaterThan(25);
    });

    it('gives Morgan two lines and Pickens one, all attributed, and Howard, Washington and Tarleton none', () => {
      expect(lines.filter((x) => x.speaker === 'morgan').map((x) => x.text)).toEqual([
        "Boys, get up! Benny's coming!",
        'Form, form, my brave fellows! Old Morgan was never beaten!',
      ]);
      expect(lines.filter((x) => x.speaker === 'pickens').map((x) => x.text)).toEqual(['Fire.']);
      for (const x of lines.filter((y) => y.speaker === 'morgan' || y.speaker === 'pickens'))
        expect(x.attested, x.text).toBeDefined();
      for (const id of SILENT) expect(lines.filter((x) => x.speaker === id)).toEqual([]);
    });

    it('gives shouted lines a delivery', () => {
      expect(M22.dialogue['d-alarm']![1]!.delivery).toBe('shout');
      expect(M22.dialogue['d-volleys']![0]!.delivery).toBe('shout');
      expect(M22.dialogue['d-hollow']![0]!.delivery).toBe('shout');
      expect(M22.dialogue['d-n2-hesitate']![0]!.delivery).toBe('shout');
    });

    it('attests the quotations to the pages they came from, word for word', () => {
      const text = (id: string, n: number) => M22.dialogue[id]![n]!;
      expect(text('d-intro', 2).text).toContain(
        '"at the Risque of its wearing the face of a Retreat."',
      );
      expect(text('d-camp', 0).text).toContain(
        '"Just hold up your heads, boys, give them three fires, and you will be free."',
      );
      expect(text('d-n1-early', 2).text).toContain('on their own responsibility."');
      expect(text('d-charge', 1).text).toContain(
        '"in very good order, not seeming to be in the least confused."',
      );
      expect(text('d-hollow', 4).text).toContain('"We retired in good Order about 50 Paces."');
      expect(text('d-turn', 1).text).toContain('"an unexpected fire at this instant');
      expect(text('d-surrender', 2).text).toContain(
        '"not a man was killed, wounded or even insulted after he surrendered."',
      );
      for (const [id, n, url] of [
        ['d-intro', 2, 'obtain-compleat-victory'],
        ['d-camp', 0, 'gutenberg.org/ebooks/62413'],
        ['d-alarm', 1, 'the-battle-of-cowpens'],
        ['d-hollow', 0, 'battle-of-cowpens.htm'],
        ['d-turn', 0, 'allthingsliberty.com'],
        ['d-end', 2, 'battlefields.org'],
        ['d-end', 5, 'patriot-minorities'],
      ] as const)
        expect(text(id, n).attested?.url, `${id} ${n}`).toContain(url);
    });

    it('keeps out the words and lines the script keeps out', () => {
      const all = lines.map((x) => x.text).join('\n');
      expect(all).not.toMatch(/coward/i);
      expect(all).not.toMatch(/Indian halloo|Indian haloo|Indian incursion|Skyagunsta/i);
      expect(all).not.toMatch(/preserved/i);
      expect(all).not.toMatch(/cruel/i);
      expect(all).not.toMatch(/\bwarriors?\b/i);
      expect(all).not.toMatch(/no quarter/i);
      // "Tarleton's quarter" is the American cry, once, with Fleming named.
      expect(all.match(/Tarleton's quarter/g)).toHaveLength(1);
    });

    it('keeps every cutscene dialogue inside its shots', () => {
      for (const c of M22.cutscenes) {
        const total = c.shots.reduce((s, x) => s + x.seconds, 0);
        if (c.dialogue) expect(captionSeconds(c.dialogue), c.id).toBeLessThanOrEqual(total);
        for (const q of c.cues ?? []) expect(q.at).toBeLessThan(total);
      }
      expect(M22.intro.seconds).toBe(shotSeconds('c-intro'));
      expect(M22.intro.seconds).toBeLessThanOrEqual(60);
      expect(M22.intro.seconds).toBeGreaterThanOrEqual(15);
    });
  });

  describe('Native content (ADR 0022, Tier B for the Cherokee card only)', () => {
    it('has no Native actor, group, role, camp or id', () => {
      for (const x of [...M22.actors, ...M22.groups]) {
        expect(x.side, x.id).not.toBe('native');
        expect(x.camp, x.id).toBeUndefined();
      }
      expect(M22.role.side).not.toBe('native');
      expect(M22.role.camp).toBeUndefined();
      for (const id of [
        ...(M22_REGISTRIES.characters ?? []),
        ...(M22_REGISTRIES.outfits ?? []),
        ...(M22_REGISTRIES.items ?? []),
        ...(M22_REGISTRIES.sounds ?? []),
      ])
        expect(id).not.toMatch(
          /native|cherokee|catawba|paint|feather|regalia|headdress|whoop|war-/,
        );
    });

    it('puts the card in a narrator-only cutscene with five lines, each attributed to its page', () => {
      const card = M22.dialogue['d-cherokee']!;
      expect(card).toHaveLength(5);
      for (const line of card) {
        expect(line.speaker).toBe('narrator');
        expect(line.tone).toBe('neutral');
      }
      expect(card.map((x) => x.attested?.url)).toEqual([
        'https://www.cherokee.gov/about-the-nation/history/',
        'https://www.battlefields.org/learn/biographies/andrew-pickens',
        'https://www.cherokee.gov/about-the-nation/history/',
        'https://visitcherokeenc.com/about-us/',
        'https://www.ukb-nsn.gov/',
      ]);
      expect(card[0]!.text).toContain(
        '"[s]uccessive treaties with the British Crown and the United States reduced the Cherokee Nation\'s original territory"',
      );
      expect(card[1]!.text).toContain("The Nation's page does not describe that campaign.");
      expect(card[2]!.text).toContain(
        '"continues to exercise its treaty rights, sovereign authority, and jurisdiction over the Cherokee Nation Reservation"',
      );
      expect(card[3]!.text).toContain('"is a sovereign nation with over 14,000 members"');
      expect(card[3]!.text).toContain('"makes their home on the 56,600-acre Qualla Boundary"');
      expect(card[4]!.text).toContain('"a sovereign nation headquartered in Tahlequah, Oklahoma"');
      const tail = [trigger('tr-end'), trigger('tr-cherokee'), trigger('tr-finish')].flatMap((t) =>
        t.do.map((a) => (a.do === 'cutscene' ? a.cutscene : a.do)),
      );
      expect(tail).toEqual([
        'setEnvironment',
        'c-end',
        'setEnvironment',
        'c-cherokee',
        'endMission',
      ]);
    });

    it('says no Cherokee or Catawba man fought at Cowpens and names the Eastern Band only from its own site and uses no self-name', () => {
      const all = lines.map((x) => x.text).join('\n');
      expect(all).not.toMatch(/Cherokee (men|scouts|soldiers|fighters) (fought|served|were)/i);
      expect(all).not.toMatch(/Catawba Indian/);
      expect(all.match(/Eastern Band/g)).toHaveLength(1);
      for (const line of lines) {
        if (line.speaker !== 'narrator') expect(line.text).not.toMatch(/Cherokee/);
        expect(
          line.text
            .replace('Cherokee Indians in Oklahoma', '')
            .replace('Eastern Band of Cherokee Indians', ''),
          line.text,
        ).not.toMatch(/\bIndians\b/);
      }
      // "Indians" appears only inside the two Bands' own names.
      expect(all.match(/Indians/g)).toHaveLength(2);
      for (const [text, path] of visibleText(M22)) {
        expect(text, path).not.toMatch(/reviewed|approved by|consulted|blessing|permission of/i);
        expect(text, path).not.toMatch(/\b(Osiyo|Siyo|Wado|Tsalagi|Keetoowah people)\b/);
      }
    });

    it("lists the nations' own pages among the sources and keeps the exclusions in the limits", () => {
      const urls = M22.historyNotes.sources.map((s) => s.url);
      for (const u of [
        'https://www.cherokee.gov/about-the-nation/history/',
        'https://visitcherokeenc.com/about-us/',
        'https://www.ukb-nsn.gov/',
        'https://catawba.com/about-the-nation',
      ])
        expect(urls).toContain(u);
      const limit12 = M22.historyNotes.limits![11]!;
      expect(limit12).toContain(
        "The Eastern Band of Cherokee Indians' government site (ebci.com) returned an expired certificate",
      );
      expect(limit12).toContain('a Cherokee account of that campaign is theirs to tell');
      expect(limit12).toContain('Indian haloo');
    });
  });

  describe('people and conduct (script 9)', () => {
    it('does not call the militia cowards, and gives Collins, Brandon and Seymour by name', () => {
      const text = lines.map((x) => x.text).join('\n');
      expect(text).toContain('Collins');
      expect(text).toContain('Brandon');
      expect(text).toContain('Seymour');
      expect(text).toContain('We retired in good Order');
    });

    it('names the Black soldiers the Park Service documents and gives them no speech', () => {
      const end = M22.dialogue['d-end']!;
      // The splitter cut the card line after Andrew Ferguson: [5] and [6] hold it.
      const card = [end[5]!.text, end[6]!.text].join(' ');
      expect(card).toContain('15 Black men');
      expect(card).toContain('Edward Harris');
      expect(card).toContain('Dick Pickens');
      const speakers = new Set(lines.map((x) => x.speaker));
      expect(speakers.has('harris') || speakers.has('ferguson')).toBe(false);
    });

    it('puts no woman and no enslaved person on the field', () => {
      for (const x of [...M22.actors, ...M22.groups])
        expect(x.character, x.id).not.toMatch(/woman|enslaved/);
    });

    it('keeps the historical-figure keys on the five real people only', () => {
      expect(
        M22.actors.filter((a) => a.historicalFigure).map((a) => [a.id, a.historicalFigure]),
      ).toEqual([
        ['morgan', 'morgan-daniel'],
        ['pickens', 'pickens-andrew'],
        ['howard', 'howard-john-eager'],
        ['washington', 'washington-william'],
        ['tarleton', 'tarleton-banastre'],
      ]);
    });
  });

  it('grades the script worked examples (section 7.2)', () => {
    const base: MissionStats = {
      primaryTotal: 5,
      primaryDone: 5,
      optionalTotal: 3,
      optionalDone: 0,
      elapsedSeconds: 487,
      shotsFired: 0,
      shotsHit: 0,
      detections: 0,
      losses: 0,
      choiceWeights: [],
    };
    const run = (s: Partial<MissionStats>) => gradeMission(M22.grading, { ...base, ...s });
    expect(M22.grading.metrics).toEqual([
      { metric: 'objectives', weight: 30 },
      { metric: 'optional', weight: 20 },
      { metric: 'choices', weight: 30 },
      { metric: 'casualties', weight: 20, maxLosses: 3 },
    ]);
    expect(M22.grading.thresholds).toEqual({ S: 90, A: 75, B: 58, C: 40 });
    const examples: Array<[Partial<MissionStats>, number, string]> = [
      [{ optionalDone: 3, choiceWeights: [1, 1, 1] }, 100, 'S'],
      [{ optionalDone: 2, choiceWeights: [1, 1, 1] }, 93.3, 'S'],
      [{ optionalDone: 1, choiceWeights: [1, 1, 1], losses: 1 }, 80, 'A'],
      [{ optionalDone: 1, choiceWeights: [0, 0, 0], losses: 1 }, 65, 'B'],
      [{ optionalDone: 0, choiceWeights: [-0.25, -0.25, -0.25], losses: 2 }, 47.9, 'C'],
      [
        { primaryDone: 2, optionalDone: 0, choiceWeights: [-0.75, -0.75, -0.75], losses: 2 },
        22.4,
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
    const n = M22.historyNotes;
    expect(
      words(n.whatHappened) + n.dramatized.reduce((sum, s) => sum + words(s), 0),
    ).toBeLessThanOrEqual(200);
    expect(n.dramatized).toHaveLength(5);
    expect(n.limits).toHaveLength(14);
    expect(n.sources).toHaveLength(13);
    for (const s of n.sources) expect(s.url).toMatch(/^https:\/\//);
    expect(new Set(n.sources.map((s) => s.url)).size).toBe(n.sources.length);
    expect(n.sources.some((s) => /wikipedia/i.test(s.url))).toBe(false);
  });

  describe('plays through the mission runtime (fake host)', () => {
    const DT = 1 / 20;
    function begin() {
      const host = new FakeHost({ auto: true });
      const rt = new MissionRuntime(M22, { world: host.world, ui: host.ui });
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

    /** Plays the camp, the alarm and the dawn to the point where the first choice opens. */
    function toLine() {
      const t = begin();
      t.wait(2);
      t.send(t.enter('z-fire'));
      t.wait(60);
      t.send(t.enter('z-line'));
      return t;
    }

    it('plays the best run to the Cherokee card and grades it S', () => {
      const t = toLine();
      t.choose('n-line', 'hold');
      t.wait(36);
      expect(t.rt.flag('held-fire')).toBe(true);
      t.send({ type: 'shotFired', hit: false }, { type: 'shotFired', hit: false });
      t.choose('n-fall', 'left');
      t.send(t.enter('z-wounded', 'wounded-mil'));
      t.send(t.use('wounded-mil'));
      t.send(t.use('runner'));
      t.send(t.enter('z-hollow'));
      t.send(t.enter('z-hollow', 'wounded-mil'));
      t.send(t.enter('z-hollow', 'runner'));
      t.choose('n-turn', 'reform');
      t.wait(1);
      t.send(t.enter('z-flank'));
      t.wait(220);
      const r = t.rt.result;
      expect(r?.outcome).toBe('o-pass-turn');
      expect(r?.grade).toBe('S');
      for (const f of [
        'held',
        'held-fire',
        'fell-left',
        'carrying',
        'runner-turned',
        'reformed',
        'surrendered',
      ])
        expect(t.rt.flag(f), f).toBe(true);
      for (const c of ['c-end', 'c-cherokee']) expect(t.host.calls).toContain(`playCutscene ${c}`);
    });

    it('still passes, with a lower grade, for a player who fires early, falls back right and stays out', () => {
      const t = toLine();
      t.choose('n-line', 'early');
      t.wait(36);
      t.choose('n-fall', 'right');
      t.send(t.enter('z-hollow'));
      t.choose('n-turn', 'out');
      t.wait(220);
      const r = t.rt.result;
      expect(r?.outcome).toBe('o-pass-turn');
      expect(['B', 'C', 'D']).toContain(r?.grade);
      expect(t.rt.flag('stayed-out')).toBe(true);
      expect(t.host.calls).toContain('setObjective o-return failed');
    });

    it('does not bring `o-fire` back after the player ran for the horses', () => {
      const t = toLine();
      t.choose('n-line', 'break');
      t.wait(36);
      expect(t.host.calls).toContain('setObjective o-fire failed');
      expect(t.host.calls).not.toContain('setObjective o-fire active');
      expect(t.rt.flag('ran-early')).toBe(true);
    });

    it('takes the hesitate result at the first node as a long-range shot', () => {
      const t = toLine();
      t.choose('n-line', null);
      expect(t.rt.flag('fired-early')).toBe(true);
      expect(t.rt.flag('n1-done')).toBe(true);
    });

    it('fails ridden down when the player is outside the hollow 180 s after the dragoons start', () => {
      const t = toLine();
      t.choose('n-line', 'hold');
      t.wait(36);
      t.choose('n-fall', 'left');
      t.wait(190);
      expect(t.rt.result?.outcome).toBe('o-fail-ridden');
      expect(t.rt.result?.grade).toBeUndefined();
    });

    it('ends in the what-if, with no grade, when the player stays in the line', () => {
      const t = toLine();
      t.choose('n-line', 'hold');
      t.wait(36);
      t.choose('n-fall', 'stay');
      t.wait(4);
      expect(t.rt.result?.outcome).toBe('o-wi-stayed');
      expect(t.rt.result?.grade).toBeUndefined();
      expect(t.host.calls).toContain('playCutscene c-stayed');
    });

    it('fails killed when the player dies', () => {
      const t = begin();
      t.wait(2);
      t.send({ type: 'playerDied' });
      expect(t.rt.result?.outcome).toBe('o-fail-killed');
    });
  });

  it('carries no tool or AI name and no design-document wording in any player-visible text', () => {
    for (const [text, path] of visibleText(M22)) {
      expect(text, path).not.toMatch(/\b(claude|anthropic|opengame)\b/i);
      expect(text, path).not.toMatch(/\bAI\b/);
      expect(text, path).not.toMatch(/`|\bsection \d|\bthe sheet\b|\bsearch summar|\bADR\b/i);
      expect(text, path).not.toMatch(/\bTR\b|\(G\)|\bE-\d\d\b/);
    }
  });
});
