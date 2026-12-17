import { describe, expect, it } from 'vitest';
import * as indexExports from '../../src/missions/data';
import { SLICE_SOUNDS } from '../../src/missions/data/registries';
import { M19_REGISTRIES, M19_SOUNDS } from '../../src/missions/data/registries-m19';
import { M19 } from '../../src/missions/data/m19-the-hottest-day';
import { UNRELEASED_MISSIONS } from '../../src/missions/data/unreleased';
import { captionDurationMs } from '../../src/missions/captions';
import { gradeMission, type MissionStats } from '../../src/missions/grading';
import { MissionRuntime } from '../../src/missions/runtime';
import type { MissionEvent } from '../../src/missions/runtime-api';
import type { Condition, MissionDef } from '../../src/missions/schema';
import { collectScript, validateMission, visibleText } from '../../src/missions/validate';
import { FakeHost } from './fixtures/fake-mission-host';

const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;
const lines = Object.values(M19.dialogue).flat();
const shotSeconds = (id: string): number =>
  M19.cutscenes.find((c) => c.id === id)!.shots.reduce((sum, s) => sum + s.seconds, 0);
const captionSeconds = (id: string): number =>
  M19.dialogue[id]!.reduce((sum, line) => sum + captionDurationMs(line) / 1000, 0);
const trigger = (id: string) => M19.triggers.find((t) => t.id === id)!;
const SILENT = ['washington', 'lee', 'hays', 'knox', 'greene', 'wayne', 'dearborn', 'tilghman'];

describe('M19 The Hottest Day (mission data)', () => {
  const result = validateMission(M19, M19_REGISTRIES);

  it('has no validator errors and no warnings (N1 and N3 mark the likeliest reading; MD-07)', () => {
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('matches the script numbers', () => {
    expect(M19.id).toBe('a5-monmouth');
    expect(M19.order).toBe(19);
    expect(M19.act).toBe(5);
    expect(M19.targetMinutes).toEqual([10, 13]);
    expect(M19.stages).toBeUndefined();
    expect(M19.segments).toBeUndefined();
    expect(M19.choices.map((c) => c.id)).toEqual(['n-water', 'n-line', 'n-sponge']);
    expect(M19.choices.map((c) => c.options.length)).toEqual([4, 3, 4]);
    expect(M19.outcomes.map((o) => [o.id, o.kind])).toEqual([
      ['o-pass-guns', 'pass'],
      ['o-fail-killed', 'fail'],
      ['o-fail-heat', 'fail'],
      ['o-wi-sponge', 'whatif'],
    ]);
    expect(M19.objectives.filter((o) => o.kind === 'primary')).toHaveLength(5);
    expect(M19.objectives.filter((o) => o.kind === 'optional')).toHaveLength(4);
    expect(M19.failConditions.map((f) => [f.id, f.outcome])).toEqual([
      ['fc-killed', 'o-fail-killed'],
      ['fc-heat', 'o-fail-heat'],
    ]);
    expect(M19.checkpoints.map((c) => c.id)).toEqual([
      'cp-start',
      'cp-guns',
      'cp-line',
      'cp-evening',
    ]);
    expect(M19.cutscenes.map((c) => c.id)).toEqual([
      'c-intro',
      'c-meeting',
      'c-end',
      'c-company',
      'c-legend',
    ]);
    expect(M19.actors).toHaveLength(10);
    expect(M19.groups).toHaveLength(9);
  });

  it('names the set pack, the crop and the size (S-50)', () => {
    expect(M19.map.pack).toBe('set-07-delaware');
    expect(M19.map.terrain).toBe('set-07-delaware-m4');
    expect(M19.map.sizeMeters).toEqual([900, 900]);
    expect((M19.map.sizeMeters[0] * M19.map.sizeMeters[1]) / 1e6).toBeCloseTo(0.81, 2);
    expect(M19.date.label).toBe('June 28, 1778, about a quarter past one');
    expect(M19.environment).toEqual({ startHour: 13.25, weather: 'clear', season: 'summer' });
    // The player spawns inside the spring zone, so the first fill is a zone fact (script 16.2).
    const spring = M19.map.zones.find((z) => z.id === 'z-spring')!;
    expect(spring.shape).toBe('circle');
    expect(
      Math.hypot(M19.map.spawn.position.x - -266, M19.map.spawn.position.z - -10),
    ).toBeLessThan(6);
  });

  it("plays a weaponless water carrier whose sex is the player's choice", () => {
    expect(M19.role).toMatchObject({
      sex: 'choice',
      side: 'patriot',
      outfit: 'camp-water-carrier',
      loadout: ['water-bucket', 'dipper'],
      rounds: 0,
    });
    for (const line of M19.dialogue['d-spring']!.filter((x) => x.speaker === 'player'))
      expect(line.text).not.toMatch(/\b(sir|miss|madam|lad|lass|boy|girl)\b/i);
    for (const line of lines.filter((x) => x.speaker === 'player'))
      expect(line.text, line.text).not.toMatch(/\b(sir|miss|madam|lad|lass|boy|girl)\b/i);
  });

  it('is exported to the app and no longer pending (ADR 0014)', () => {
    expect(UNRELEASED_MISSIONS.map((m) => m.id)).not.toContain('a5-monmouth');
    const exported = Object.values(indexExports).filter(
      (x): x is MissionDef => typeof x === 'object' && x !== null && 'historyNotes' in x,
    );
    expect(exported.map((m) => m.id)).toContain(M19.id);
  });

  it('adds five sound names beside the slice lists, plays each, and uses no music', () => {
    for (const id of M19_SOUNDS) expect(SLICE_SOUNDS as readonly string[]).not.toContain(id);
    const played = [
      ...collectScript(M19).actions.flatMap(([a]) => (a.do === 'playSound' ? [a.sound] : [])),
      ...M19.cutscenes.flatMap((c) => (c.cues ?? []).map((q) => q.sound)),
    ];
    for (const id of M19_SOUNDS) expect(played, id).toContain(id);
    expect(played.filter((s) => /music|fife|drum/.test(s))).toEqual([]);
    // The script's `snd-field-gun` is not a registered id; the field guns use `snd-guns-percy`.
    expect(played).not.toContain('snd-field-gun');
    expect(played).toContain('snd-guns-percy');
  });

  describe('heat, water and the cannonade', () => {
    it('makes heat a meter that never enters the grade', () => {
      expect(M19.meters).toEqual([{ id: 'thirst', label: 'Thirst', start: 0, rate: 0.0044 }]);
      // About 227 s from a drink to collapse and a warning about 177 s in (script 3.3: 180 and 50).
      expect(1 / 0.0044).toBeGreaterThan(220);
      expect(1 / 0.0044).toBeLessThan(235);
      expect(M19.grading.metrics.map((m) => m.metric)).not.toContain('casualties');
      const warn = trigger('tr-thirst');
      expect(warn.repeat).toBe(true);
      expect(warn.when).toEqual({ kind: 'meter', meter: 'thirst', atLeast: 0.78 });
      expect(M19.failConditions[1]!.when).toEqual({ kind: 'meter', meter: 'thirst', atLeast: 1 });
      expect(trigger('tr-fill').do).toContainEqual({ do: 'meter', meter: 'thirst', set: 0 });
    });

    it('runs the cannonade as a fixed 430 s window of timers', () => {
      const t = trigger('tr-cannon').do.flatMap((a) =>
        a.do === 'startTimer' ? [[a.timer, a.seconds]] : [],
      );
      expect(t).toEqual([
        ['t-wound', 35],
        ['t-hays', 55],
        ['t-heat', 80],
        ['t-word', 105],
        ['t-greene', 135],
        ['t-crew3', 150],
        ['t-boxes', 235],
        ['t-hedgerow', 430],
      ]);
    });

    it('lets no delivery count before the guns open and counts trips with a flag', () => {
      for (const id of ['tr-deliver-crew', 'tr-deliver-care']) {
        expect(trigger(id).repeat).toBe(true);
        expect(JSON.stringify(trigger(id).when)).toContain('guns-open');
        expect(trigger(id).do).toContainEqual({ do: 'addFlag', flag: 'water-trips', by: 1 });
      }
      expect(M19.objectives.find((o) => o.id === 'o-water-a')!.completeWhen).toEqual({
        kind: 'flagAtLeast',
        flag: 'water-trips',
        value: 2,
      });
      expect(M19.objectives.find((o) => o.id === 'o-water-b')!.completeWhen).toEqual({
        kind: 'flagAtLeast',
        flag: 'water-trips',
        value: 6,
      });
    });

    it('moves through the afternoon to sunset with a clear sky throughout', () => {
      const envs = collectScript(M19).actions.flatMap(([a]) =>
        a.do === 'setEnvironment' ? [a] : [],
      );
      expect(envs.map((e) => e.hour)).toEqual([13.25, 13.5, 14, 15, 16.3, 16.6, 17.6, 19.3]);
      for (const e of envs) expect(e.weather).toBe('clear');
      expect(M19.environment.timeScale).toBeUndefined();
    });

    it('raises alertness to 3 when the guns open and lowers it at the break', () => {
      const levels = collectScript(M19).actions.flatMap(([a]) =>
        a.do === 'setAlertness' ? [a.level] : [],
      );
      expect(levels).toEqual([2, 3, 1]);
    });
  });

  describe('objectives, flags and choices', () => {
    it('switches on every objective a trigger can complete', () => {
      const { actions } = collectScript(M19);
      const on = new Set(
        actions.flatMap(([a]) =>
          a.do === 'setObjective' && a.state === 'active' ? [a.objective] : [],
        ),
      );
      for (const o of M19.objectives)
        expect(o.initiallyActive === true || on.has(o.id), o.id).toBe(true);
      expect(M19.objectives.filter((o) => o.initiallyActive).map((o) => o.id)).toEqual(['o-reach']);
    });

    it('sets every flag a condition reads', () => {
      const { actions, conditions } = collectScript(M19);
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

    it('carries the script weights and marks only the guns that stayed as historical', () => {
      expect(M19.choices.map((c) => c.options.map((o) => o.gradeWeight))).toEqual([
        [1, 1, 0, -0.75],
        [1, 0, -0.75],
        [1, 0, -0.75, 0],
      ]);
      expect(M19.choices.map((c) => c.hesitate.gradeWeight)).toEqual([-0.25, -0.25, -0.25]);
      expect(
        M19.choices.map((c) => c.options.filter((o) => o.historical).map((o) => o.id)),
      ).toEqual([['crew'], ['stay'], ['water']]);
      for (const node of M19.choices)
        for (const o of node.options) expect(o.label.length).toBeLessThanOrEqual(60);
    });

    it('sets the node flag on every option and hesitate result except the what-if', () => {
      const flags = ['n1-done', 'n2-done', 'n3-done'];
      M19.choices.forEach((node, i) => {
        for (const o of node.options) {
          if (o.id === 'place') continue;
          expect(
            o.do.some((a) => a.do === 'setFlag' && a.flag === flags[i]),
            `${node.id}.${o.id}`,
          ).toBe(true);
        }
        expect(node.hesitate.do.some((a) => a.do === 'setFlag' && a.flag === flags[i])).toBe(true);
      });
      const place = M19.choices[2]!.options.find((o) => o.id === 'place')!;
      expect(place.tone).toBe('dark');
      expect(place.gradeWeight).toBe(0);
      expect(place.do).toContainEqual({ do: 'cutscene', cutscene: 'c-legend' });
      expect(place.do).toContainEqual({ do: 'endMission', outcome: 'o-wi-sponge' });
      // Only the what-if ends the mission from a choice.
      for (const node of M19.choices)
        for (const o of node.options)
          expect(
            o.do.some((a) => a.do === 'endMission'),
            `${node.id}.${o.id}`,
          ).toBe(o === place);
    });

    it('sets the checkpoint on every N3 result but the what-if, so a retry returns to the evening', () => {
      for (const o of M19.choices[2]!.options.filter((x) => x.id !== 'place'))
        expect(o.do).toContainEqual({ do: 'checkpoint', checkpoint: 'cp-evening' });
      expect(M19.choices[2]!.hesitate.do).toContainEqual({
        do: 'checkpoint',
        checkpoint: 'cp-evening',
      });
    });

    it('carries the wounded with the assisted walk and unpairs them at the safe zone', () => {
      for (const [actor, id] of [
        ['gunner-c', 'tr-gunner-carry'],
        ['heat-man', 'tr-heat-carry'],
      ] as const)
        expect(trigger(id).do).toContainEqual({
          do: 'pair',
          kind: 'assist',
          actor,
          with: ['player'],
        });
      expect(trigger('tr-gunner-safe').do).toContainEqual({ do: 'unpair', actor: 'gunner-c' });
      expect(trigger('tr-heat-safe').do).toContainEqual({ do: 'unpair', actor: 'heat-man' });
    });

    it('scripts every casualty and counts none as a loss', () => {
      const casualties = collectScript(M19).actions.flatMap(([a]) =>
        a.do === 'casualty' ? [a] : [],
      );
      expect(casualties.map((c) => `${c.target} ${c.state}`)).toEqual([
        'gunner-c wounded',
        'heat-man wounded',
        'g-brit-charge dead',
        'g-brit-charge wounded',
        'gunner-b wounded',
      ]);
      for (const c of casualties) expect(c.asLoss).toBeUndefined();
      expect(M19.groups.some((g) => g.countsAsLoss)).toBe(false);
      // No American dies: the only deaths are the four British men of the broken charge.
      expect(casualties.filter((c) => c.state === 'dead').map((c) => c.target)).toEqual([
        'g-brit-charge',
      ]);
    });
  });

  describe('captions', () => {
    it('speaks only through the cast, the player and the narrator, with a tone on every line', () => {
      const ids = new Set(M19.actors.map((a) => a.id));
      for (const line of lines) {
        expect(line.tone, line.text).toBeDefined();
        if (line.speaker !== 'narrator' && line.speaker !== 'player')
          expect(ids.has(line.speaker), line.speaker).toBe(true);
      }
      expect(lines.filter((x) => x.to !== undefined).length).toBeGreaterThan(30);
    });

    it('gives Washington, Lee, Hays, Knox, Greene, Wayne and Dearborn no spoken line', () => {
      for (const id of SILENT) expect(lines.filter((x) => x.speaker === id)).toEqual([]);
    });

    it('gives shouted lines a delivery', () => {
      expect(M19.dialogue['d-cannon']![3]!.delivery).toBe('shout');
      expect(M19.dialogue['d-charge']![1]!.delivery).toBe('shout');
      expect(M19.dialogue['d-canister']![2]!.delivery).toBe('shout');
      expect(M19.dialogue['d-n2-leave']![0]!.delivery).toBe('shout');
    });

    it('attests the quoted words to a source on the card, with the wording the pages give', () => {
      const at = (id: string, n: number) => M19.dialogue[id]![n]!;
      expect(at('d-meeting', 1).text).toContain(
        '"I desire to know, sir, what is the reason, whence arises this disorder and confusion?"',
      );
      expect(at('d-meeting', 1).attested!.url).toContain('major-general-charles-lee');
      expect(at('d-meeting', 2).text).toContain('"Sir? Sir?"');
      expect(at('d-meeting', 2).attested!.url).toContain('george-washington-confronts-charles-lee');
      expect(at('d-cannon', 1).text).toContain('"the finest musick"');
      expect(at('d-cannon', 1).text).toContain('"too near"');
      expect(at('d-break', 1).text).toContain('"beat out and with heat and fatigue"');
      expect(at('d-break', 1).attested!.url).toContain('/monmouth');
      expect(at('d-company', 0).attested!.url).toBe(
        'https://mohican-nsn.gov/tribal-history-timeline/',
      );
      expect(at('d-company', 1).attested!.url).toBe(
        'https://www.battlefields.org/learn/articles/stockbridge-company',
      );
    });

    it('labels the oath story and the Hays story as story and tradition, and prints no oath', () => {
      const text = lines.map((x) => x.text).join('\n');
      expect(M19.dialogue['d-meeting']![3]!.text).toContain('No sworn account records an oath');
      expect(M19.dialogue['d-hays']![0]!.text).toContain('Tradition says she is Mary Hays');
      expect(text).not.toMatch(/poltroon|swore like an angel|Sergeant Molly|coward|traitor/i);
      expect(text).not.toMatch(/first American victory|horse died|By God, they shall do it/i);
    });

    it('keeps every cutscene dialogue inside its shots and every cue inside its cutscene', () => {
      for (const c of M19.cutscenes) {
        const total = c.shots.reduce((s, x) => s + x.seconds, 0);
        if (c.dialogue) expect(captionSeconds(c.dialogue), c.id).toBeLessThanOrEqual(total);
        for (const q of c.cues ?? []) expect(q.at).toBeLessThan(total);
      }
      expect(M19.intro.seconds).toBe(shotSeconds('c-intro'));
      expect(M19.intro.seconds).toBe(60);
      expect([
        shotSeconds('c-meeting'),
        shotSeconds('c-end'),
        shotSeconds('c-company'),
        shotSeconds('c-legend'),
      ]).toEqual([34, 63, 40, 22]);
    });

    it('fits the beat table: a first play runs about eleven minutes by the fixed windows', () => {
      const main = [
        'd-spring',
        'd-n1-crew',
        'd-cannon',
        'd-hays',
        'd-greene',
        'd-fall',
        'd-n2-stay',
        'd-charge',
        'd-canister',
        'd-n3-water',
        'd-break',
      ].reduce((sum, id) => sum + captionSeconds(id), 0);
      expect(main).toBeGreaterThan(90);
      expect(main).toBeLessThan(150);
      // The cutscenes and the 280 s window are what the beat table adds up to 668 s with.
      const cut =
        shotSeconds('c-intro') +
        shotSeconds('c-meeting') +
        shotSeconds('c-end') +
        shotSeconds('c-company');
      expect(cut).toBe(197);
    });
  });

  describe('Native content (ADR 0022, Tier B caption only)', () => {
    it('has no Native actor, group, role, camp or id', () => {
      for (const x of [...M19.actors, ...M19.groups]) {
        expect(x.side, x.id).not.toBe('native');
        expect(x.camp, x.id).toBeUndefined();
      }
      expect(M19.role.side).not.toBe('native');
      expect(M19.role.camp).toBeUndefined();
      for (const id of [
        ...(M19_REGISTRIES.characters ?? []),
        ...(M19_REGISTRIES.outfits ?? []),
        ...(M19_REGISTRIES.items ?? []),
        ...(M19_REGISTRIES.sounds ?? []),
      ])
        expect(id).not.toMatch(/native|paint|feather|regalia|headdress|whoop|war-|stockbridge/);
    });

    it('puts the caption in a narrator-only cutscene after the end summary, with four lines', () => {
      const company = M19.dialogue['d-company']!;
      expect(company).toHaveLength(4);
      for (const line of company) {
        expect(line.speaker).toBe('narrator');
        expect(line.tone).toBe('neutral');
      }
      const tail = trigger('tr-end').do.map((a) => (a.do === 'cutscene' ? a.cutscene : a.do));
      expect(tail).toEqual(['setEnvironment', 'c-end', 'c-company', 'endMission']);
    });

    it("puts the Community's own timeline first, says it does not name Monmouth and gives the limit", () => {
      const c = M19.dialogue['d-company']!.map((x) => x.text);
      expect(c[0]).toContain("The Stockbridge-Munsee Community's own history timeline");
      expect(c[0]).toContain('"Stockbridge Indian companies"');
      expect(c[0]).toContain('It does not mention Monmouth.');
      expect(c[1]).toContain('"joined Washington\'s army at Valley Forge"');
      expect(c[1]).toContain('"fought at the Battle of Monmouth"');
      expect(c[2]).toContain('gives no date, role, number or name for Monmouth');
      expect(c[2]).toContain('So no Stockbridge soldier appears on the field.');
      expect(c[3]).toBe(
        'The Stockbridge-Munsee Community, Band of Mohican Indians, is present today.',
      );
    });

    it("uses the period word only inside quotation marks or in the Community's own written name", () => {
      for (const line of lines) {
        const text = line.text
          .replace('Band of Mohican Indians', 'Band')
          .replace(/"Stockbridge Indian companies"/, '"x"');
        expect(text, line.text).not.toMatch(/warrior|Indians?\b|braves?|savage/i);
      }
      // No place is printed for the Community (ADR 0019).
      expect(M19.dialogue['d-company']![3]!.text).not.toMatch(/Wisconsin|Shawano/);
    });

    it('claims no review by any nation, and no Wappinger or Kingsbridge scene', () => {
      for (const [text, path] of visibleText(M19)) {
        expect(text, path).not.toMatch(/reviewed|approved by|consulted|blessing|permission of/i);
      }
      const dialogueText = lines.map((x) => x.text).join('\n');
      expect(dialogueText).not.toMatch(/Wappinger|Sullivan/);
      // Kingsbridge is named once, as one of the three places the Community's own timeline gives.
      expect(dialogueText.match(/Kingsbridge/g)).toHaveLength(1);
      expect(M19.historyNotes.limits!.join('\n')).toContain(
        'places no Stockbridge soldier on the field',
      );
      expect(M19.historyNotes.sources.map((s) => s.url)).toContain(
        'https://mohican-nsn.gov/tribal-history-timeline/',
      );
    });
  });

  describe('people and conduct (script 9)', () => {
    it('shows the British tired, not villainous, and names no German grenadier in the charge', () => {
      expect(M19.groups.find((g) => g.id === 'g-brit-charge')!.character).toBe('redcoat-grenadier');
      expect(M19.dialogue['d-canister']![1]!.text).toContain('the state of them');
      expect(M19.dialogue['d-charge']![0]!.text).toContain('five miles over sand');
      expect(JSON.stringify(M19.groups)).not.toMatch(/hessian/i);
    });

    it('puts the Black soldiers in one attributed fact and no named man', () => {
      const text = M19.dialogue['d-end']![6]!.text;
      expect(text).toContain('more than 700 Black soldiers');
      expect(text).toContain('none is named');
      expect(M19.dialogue['d-end']![6]!.attested!.url).toContain('black-patriots');
    });

    it('prints no heat count for the Americans and does not say most of the dead died of heat', () => {
      const text = lines.map((x) => x.text).join('\n');
      expect(text).toContain("Clinton's report counts 59 British dead of fatigue");
      expect(text).not.toMatch(/most of the dead died|almost half/);
    });

    it('puts Lee in no posture of cowardice', () => {
      const text = lines.map((x) => x.text).join('\n');
      expect(text).toContain('He has no settled plan');
      expect(text).not.toMatch(/fled|ran away|cowar/i);
    });
  });

  it('grades the script worked examples (section 7.2)', () => {
    const base: MissionStats = {
      primaryTotal: 4,
      primaryDone: 4,
      optionalTotal: 3,
      optionalDone: 0,
      elapsedSeconds: 441,
      shotsFired: 0,
      shotsHit: 0,
      detections: 0,
      losses: 0,
      choiceWeights: [],
    };
    const run = (s: Partial<MissionStats>) => gradeMission(M19.grading, { ...base, ...s });
    expect(M19.grading.metrics.map((m) => [m.metric, m.weight])).toEqual([
      ['objectives', 35],
      ['optional', 30],
      ['choices', 35],
    ]);
    expect(M19.grading.thresholds).toEqual({ S: 90, A: 75, B: 58, C: 40 });
    const examples: Array<[Partial<MissionStats>, number, string]> = [
      [{ optionalDone: 3, choiceWeights: [1, 1, 1] }, 100, 'S'],
      [{ optionalDone: 2, choiceWeights: [1, 1, 1] }, 90, 'S'],
      [{ optionalDone: 2, choiceWeights: [1, 1, 0] }, 84.2, 'A'],
      [{ primaryDone: 3, optionalDone: 2, choiceWeights: [0, 0, 0] }, 63.8, 'B'],
      [{ primaryDone: 3, optionalDone: 1, choiceWeights: [-0.25, -0.25, -0.25] }, 49.4, 'C'],
      [{ primaryDone: 2, optionalDone: 0, choiceWeights: [-0.75, -0.75, -0.75] }, 21.9, 'D'],
    ];
    for (const [stats, score, grade] of examples) {
      const g = run(stats);
      expect(g.score).toBeCloseTo(score, 1);
      expect(g.grade).toBe(grade);
    }
  });

  it('keeps the History Notes card within 200 words, with limits and https sources', () => {
    const n = M19.historyNotes;
    expect(
      words(n.whatHappened) + n.dramatized.reduce((sum, s) => sum + words(s), 0),
    ).toBeLessThanOrEqual(200);
    expect(n.dramatized).toHaveLength(3);
    expect(n.limits).toHaveLength(23);
    expect(n.sources).toHaveLength(25);
    for (const s of n.sources) expect(s.url).toMatch(/^https:\/\//);
    expect(new Set(n.sources.map((s) => s.url)).size).toBe(n.sources.length);
    expect(n.sources.some((s) => /wikipedia/i.test(s.url))).toBe(false);
    expect(n.whatHappened).toContain('about 96 degrees');
    expect(n.whatHappened).toContain('no one counted them all');
  });

  it('gives the differing accounts and the Hays record without naming a husband', () => {
    const limits = M19.historyNotes.limits!.join('\n');
    expect(limits).toContain('Temperature.');
    expect(limits).toContain('"the hundred-degree heat"');
    expect(limits).toContain('"Sir? Sir?"');
    expect(limits).toContain("Lafayette's, told in 1824");
    expect(limits).toContain('about 1856');
    expect(limits).toContain('does not name her');
    expect(limits).toContain("Her husband's first name");
    expect(limits).not.toMatch(/\bWilliam\b|\bGeorge McCauley|\bJohn McCauley/);
    expect(limits).toContain('"Mohican, Wappinger, and Munsee men from Stockbridge"');
  });

  describe('plays through the mission runtime (fake host)', () => {
    const DT = 1 / 20;
    function begin() {
      const host = new FakeHost({ auto: true });
      const rt = new MissionRuntime(M19, { world: host.world, ui: host.ui });
      rt.start();
      let zone: string | null = null;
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
      /** Moves the player: leaves the zone he is in, enters the next. */
      const move = (next: string): void => {
        if (zone) send({ type: 'exitZone', zone, who: 'player' });
        zone = next;
        send({ type: 'enterZone', zone: next, who: 'player' });
      };
      const enter = (z: string, who: string): MissionEvent => ({ type: 'enterZone', zone: z, who });
      const use = (target: string): MissionEvent => ({ type: 'interact', target });
      /** A full trip: pour at the crew if the bucket is full, then drink and fill at the spring. */
      const cycle = (): void => {
        move('z-crew');
        move('z-spring');
      };
      return { host, rt, wait, send, choose, move, enter, use, cycle };
    }

    /** Plays to the guns: the first fill, the ridge, the meeting and the first choice. */
    function toGuns(first: string | null) {
      const t = begin();
      t.wait(1);
      t.move('z-spring');
      expect(t.rt.flag('bucket-full')).toBe(true);
      t.move('z-ridge');
      expect(t.host.calls).toContain('playCutscene c-meeting');
      t.choose('n-water', first);
      return t;
    }

    it('plays the whole mission with the best answers and grades it S', () => {
      const t = toGuns('crew');
      t.wait(7);
      expect(t.rt.flag('guns-open')).toBe(true);
      // Four deliveries to the crew by the first minute.
      for (let i = 0; i < 4; i++) t.cycle();
      expect(t.rt.flag('water-trips')).toBe(4);
      t.wait(36);
      t.send(t.use('gunner-c'));
      t.send(t.enter('z-aid', 'gunner-c'));
      expect(t.rt.flag('gunner-helped')).toBe(true);
      t.cycle();
      t.wait(45);
      t.send(t.use('heat-man'));
      t.send(t.enter('z-shade', 'heat-man'));
      expect(t.rt.flag('heat-helped')).toBe(true);
      t.cycle();
      t.wait(30);
      t.move('z-wagons');
      t.move('z-crew');
      expect(t.rt.flag('word-given')).toBe(true);
      t.move('z-spring');
      t.wait(40);
      t.move('z-crew3');
      expect(t.rt.flag('crew3-fed')).toBe(true);
      t.move('z-spring');
      t.wait(85);
      t.move('z-wagons');
      t.move('z-crew2');
      expect(t.rt.flag('boxes-done')).toBe(true);
      t.cycle();
      t.wait(120);
      t.cycle();
      t.wait(60);
      t.choose('n-line', 'stay');
      t.wait(13);
      expect(t.host.calls.filter((c) => c.startsWith('spawnGroup g-brit-charge'))).toHaveLength(1);
      t.wait(23);
      t.choose('n-sponge', 'water');
      t.wait(26);
      expect(t.rt.flag('british-break')).toBe(true);
      t.wait(4);
      const r = t.rt.result;
      expect(r?.outcome).toBe('o-pass-guns');
      expect(r?.grade).toBe('S');
      for (const c of ['c-meeting', 'c-end', 'c-company'])
        expect(t.host.calls).toContain(`playCutscene ${c}`);
      expect(t.host.calls).not.toContain('playCutscene c-legend');
    });

    it('counts no trip while the player holds back the bucket (hoard)', () => {
      const t = toGuns('hoard');
      t.wait(10);
      expect(t.rt.flag('bucket-full')).toBe(false);
      t.move('z-crew');
      expect(t.rt.flag('water-trips')).toBeFalsy();
      t.move('z-spring');
      t.move('z-crew');
      expect(t.rt.flag('water-trips')).toBe(1);
    });

    it('warns of thirst and then fails the heat when the player never drinks again', () => {
      const t = toGuns('crew');
      t.wait(4);
      const before = t.host.calls.filter((c) => c === 'playDialogue 1').length;
      t.wait(190);
      expect(t.host.calls.filter((c) => c === 'playDialogue 1').length).toBeGreaterThan(before);
      expect(t.rt.result).toBeNull();
      t.wait(60);
      expect(t.rt.result?.outcome).toBe('o-fail-heat');
    });

    it('lets the spring reset the thirst meter', () => {
      const t = toGuns('crew');
      t.wait(4);
      t.wait(150);
      expect(t.rt.meterValues().thirst).toBeGreaterThan(0.5);
      t.cycle();
      t.cycle();
      expect(t.rt.meterValues().thirst).toBeLessThan(0.1);
    });

    it('ends in the what-if, with no grade, when the player takes the sponge', () => {
      const t = toGuns('crew');
      t.wait(4);
      for (let i = 0; i < 4; i++) t.cycle();
      t.wait(150);
      t.cycle();
      t.wait(130);
      t.cycle();
      t.wait(130);
      t.choose('n-line', 'stay');
      t.wait(36);
      t.choose('n-sponge', 'place');
      t.wait(4);
      expect(t.rt.result?.outcome).toBe('o-wi-sponge');
      expect(t.rt.result?.grade).toBeUndefined();
      expect(t.host.calls).toContain('playCutscene c-legend');
    });

    it('fails killed when the player dies', () => {
      const t = begin();
      t.wait(2);
      t.send({ type: 'playerDied' });
      expect(t.rt.result?.outcome).toBe('o-fail-killed');
    });
  });

  it('carries no tool or AI name and no design-document wording in any player-visible text', () => {
    for (const [text, path] of visibleText(M19)) {
      expect(text, path).not.toMatch(/\b(claude|anthropic|opengame)\b/i);
      expect(text, path).not.toMatch(/\bAI\b/);
      expect(text, path).not.toMatch(/`|\bsection \d|\bthe sheet\b|\bsearch summar|\bADR\b/i);
      expect(text, path).not.toMatch(/\bTR\b|\(G\)|\bE-\d\d\b/);
    }
  });
});
