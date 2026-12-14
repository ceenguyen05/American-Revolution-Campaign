import { describe, expect, it } from 'vitest';
import * as indexExports from '../../src/missions/data';
import { SLICE_SOUNDS } from '../../src/missions/data/registries';
import { M17_REGISTRIES, M17_SOUNDS } from '../../src/missions/data/registries-m17';
import { M17 } from '../../src/missions/data/m17-bemis-heights';
import { UNRELEASED_MISSIONS } from '../../src/missions/data/unreleased';
import { captionDurationMs } from '../../src/missions/captions';
import { gradeMission, type MissionStats } from '../../src/missions/grading';
import { MissionRuntime } from '../../src/missions/runtime';
import type { MissionEvent } from '../../src/missions/runtime-api';
import type { Action, Condition, MissionDef } from '../../src/missions/schema';
import { collectScript, validateMission, visibleText } from '../../src/missions/validate';
import { FakeHost } from './fixtures/fake-mission-host';

const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;
const lines = Object.values(M17.dialogue).flat();
const allText = visibleText(M17).map(([t]) => t);
const shotSeconds = (id: string): number =>
  M17.cutscenes.find((c) => c.id === id)!.shots.reduce((sum, s) => sum + s.seconds, 0);
const captionSeconds = (id: string): number =>
  M17.dialogue[id]!.reduce((sum, line) => sum + captionDurationMs(line) / 1000, 0);
const trigger = (id: string) => M17.triggers.find((t) => t.id === id)!;
const kinds = (list: Action[]): string[] => list.map((a) => a.do);
const SILENT = ['morgan', 'dearborn', 'fraser', 'arnold', 'gates', 'wilkinson', 'breymann'];

describe('M17 Bemis Heights (mission data)', () => {
  const result = validateMission(M17, M17_REGISTRIES);

  it('has no validator errors and no warnings (N2 marks the officer as the likeliest reading; MD-07)', () => {
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('matches the script numbers', () => {
    expect(M17.id).toBe('a5-bemis-heights');
    expect(M17.order).toBe(17);
    expect(M17.act).toBe(5);
    expect(M17.targetMinutes).toEqual([12, 15]);
    expect(M17.stages).toBeUndefined();
    expect(M17.segments!.map((s) => s.id)).toEqual(['seg-redoubt', 'seg-brunswick', 'seg-back']);
    expect(M17.choices.map((c) => c.id)).toEqual([
      'n-wheat',
      'n-fraser',
      'n-redoubt',
      'n-line',
      'n-demand',
    ]);
    expect(M17.choices.map((c) => c.options.length)).toEqual([3, 3, 3, 3, 3]);
    expect(M17.outcomes.map((o) => [o.id, o.kind])).toEqual([
      ['o-pass-redoubt', 'pass'],
      ['o-fail-killed', 'fail'],
      ['o-wi-behind', 'whatif'],
      ['o-wi-lowered', 'whatif'],
    ]);
    expect(M17.objectives.filter((o) => o.kind === 'primary')).toHaveLength(5);
    expect(M17.objectives.filter((o) => o.kind === 'optional')).toHaveLength(4);
    expect(M17.failConditions.map((f) => [f.id, f.outcome])).toEqual([
      ['fc-killed', 'o-fail-killed'],
    ]);
    expect(M17.checkpoints).toHaveLength(6);
    expect(M17.cutscenes.map((c) => c.id)).toEqual([
      'c-intro',
      'c-lowered',
      'c-behind',
      'c-end',
      'c-allies',
    ]);
    expect(Object.keys(M17.dialogue)).toHaveLength(40);
    expect(lines).toHaveLength(94);
    expect(M17.actors).toHaveLength(12);
    expect(M17.groups).toHaveLength(14);
    expect(M17.triggers).toHaveLength(33);
  });

  it('names the set pack, the crop and the size (S-50)', () => {
    expect(M17.map.pack).toBe('set-08-saratoga');
    expect(M17.map.terrain).toBe('set-08-saratoga-m1');
    expect(M17.map.sizeMeters).toEqual([800, 1150]);
    expect((M17.map.sizeMeters[0] * M17.map.sizeMeters[1]) / 1e6).toBeCloseTo(0.92, 2);
    expect(M17.date.label).toBe('October 7, 1777, mid-afternoon');
    expect(M17.environment).toEqual({ startHour: 14.5, weather: 'clear', season: 'autumn' });
  });

  it('plays a rifleman of Morgan, a Brunswick soldier with no ammunition, and the rifleman again', () => {
    expect(M17.role).toMatchObject({
      sex: 'male',
      side: 'patriot',
      outfit: 'hunting-shirt',
      loadout: ['long-rifle', 'powder-horn'],
      rounds: 24,
    });
    const [redoubt, brunswick, back] = M17.segments!;
    expect(redoubt!.role).toEqual(M17.role);
    expect(back!.role).toEqual(M17.role);
    expect(brunswick!.role).toMatchObject({
      sex: 'male',
      side: 'hessian',
      outfit: 'brunswick-grenadier',
      rounds: 0,
    });
    expect(brunswick!.role.title).toContain('Breymann');
    expect(brunswick!.role.camp).toBeUndefined();
    // The return is a same-role segment at the redoubt, not `main`: `switchRole main` would put
    // the player back in the wheat.
    expect(trigger('tr-back').do).toContainEqual({ do: 'switchRole', segment: 'seg-back' });
    const switches = collectScript(M17).actions.flatMap(([a]) =>
      a.do === 'switchRole' ? [a.segment] : [],
    );
    expect(switches).toEqual(['seg-redoubt', 'seg-brunswick', 'seg-back']);
    expect(back!.spawn.position.z).toBeLessThan(-390);
  });

  it('is registered for tests and the pending list, not exported to the app (ADR 0014)', () => {
    expect(UNRELEASED_MISSIONS.map((m) => m.id)).toContain('a5-bemis-heights');
    const exported = Object.values(indexExports).filter(
      (x): x is MissionDef => typeof x === 'object' && x !== null && 'historyNotes' in x,
    );
    expect(exported.map((m) => m.id)).not.toContain(M17.id);
  });

  it('adds its four sound names beside the slice lists and never inside them', () => {
    for (const id of M17_SOUNDS) expect(SLICE_SOUNDS as readonly string[]).not.toContain(id);
    expect([...M17_SOUNDS]).toEqual([
      'snd-rifle-crack',
      'snd-wheat-rustle',
      'snd-guns-balcarres',
      'snd-huzza-assault',
    ]);
    const played = [
      ...collectScript(M17).actions.flatMap(([a]) => (a.do === 'playSound' ? [a.sound] : [])),
      ...M17.cutscenes.flatMap((c) => (c.cues ?? []).map((q) => q.sound)),
    ];
    for (const id of M17_SOUNDS) expect(played, id).toContain(id);
    // The fight has no music: no fife, drum or music id is played in the American fight.
    expect(played.filter((s) => /music|fife|drum/.test(s))).toEqual([]);
    // The script's `snd-field-gun` is not a registered id; the field guns use `snd-guns-percy`.
    expect(played).not.toContain('snd-field-gun');
    expect(played).toContain('snd-guns-percy');
  });

  describe('weather, time and the alertness ladder', () => {
    it('moves through the afternoon to dark with a clear sky throughout', () => {
      const envs = collectScript(M17).actions.flatMap(([a]) =>
        a.do === 'setEnvironment' ? [a] : [],
      );
      expect(envs.map((e) => e.hour)).toEqual([14.5, 15.5, 17, 17.2, 17.4, 18]);
      for (const e of envs) expect(e.weather).toBe('clear');
      expect(M17.environment.timeScale).toBeUndefined();
    });

    it('holds fire at the start, raises alertness to 3 for the fight and lowers it for the segment and dusk', () => {
      const level = (id: string) => {
        const a = trigger(id).do.find((x) => x.do === 'setAlertness');
        return a && a.do === 'setAlertness' ? a.level : undefined;
      };
      expect(level('tr-start')).toBe(2);
      expect(level('tr-fight')).toBe(3);
      expect(level('tr-approach')).toBe(3);
      expect(level('tr-bru-seg')).toBe(2);
      expect(level('tr-back')).toBe(1);
    });

    it('locks the player\'s weapon below alertness 3, so "nobody fires until I say so" is a rule', () => {
      expect(trigger('tr-start').do).toContainEqual({ do: 'weaponLock', fireBelowAlertness: 3 });
      expect(M17.dialogue['d-hill']![0]!.text).toContain('Nobody fires until I say so');
    });

    it('has no wet-powder rule: no source describes the weather on the 7th', () => {
      expect(JSON.stringify(M17.triggers)).not.toMatch(/misfire|wet|damp/i);
    });
  });

  describe('objectives and fail conditions', () => {
    it('ends the mission at the right place for every outcome', () => {
      const { actions } = collectScript(M17);
      const ended = actions.flatMap(([a]) => (a.do === 'endMission' ? [a.outcome] : []));
      expect(new Set(ended)).toEqual(new Set(['o-pass-redoubt', 'o-wi-behind', 'o-wi-lowered']));
      expect(trigger('tr-end').do.slice(-1)[0]).toEqual({
        do: 'endMission',
        outcome: 'o-pass-redoubt',
      });
      expect(M17.outcomes.filter((o) => o.gradeCap !== undefined)).toEqual([]);
    });

    it('fails killed only outside the Brunswick segment, where nobody can die by a player branch', () => {
      expect(JSON.stringify(M17.failConditions[0]!.when)).toContain('seg-brunswick');
      expect(M17.segments![1]!.role.rounds).toBe(0);
      const killed = M17.failConditions[0]!;
      expect(killed.message).toBe(
        'You fell at Bemis Heights. About 150 Americans were killed or wounded that day.',
      );
    });

    it('switches on every objective a trigger can complete, so none is read while hidden', () => {
      const { actions } = collectScript(M17);
      const on = new Set(
        actions.flatMap(([a]) =>
          a.do === 'setObjective' && a.state === 'active' ? [a.objective] : [],
        ),
      );
      for (const o of M17.objectives)
        expect(o.initiallyActive === true || on.has(o.id), o.id).toBe(true);
      expect(M17.objectives.filter((o) => o.initiallyActive).map((o) => o.id)).toEqual(['o-wheat']);
    });

    it('carries the wounded with the E-08c assisted walk and counts shots from the stat', () => {
      expect(trigger('tr-mate-carry').do).toContainEqual({
        do: 'pair',
        kind: 'assist',
        actor: 'mate',
        with: ['player'],
      });
      expect(trigger('tr-bru-carry').do).toContainEqual({
        do: 'pair',
        kind: 'assist',
        actor: 'bru-comrade',
        with: ['player'],
      });
      expect(M17.objectives.find((o) => o.id === 'o-steady')!.completeWhen).toEqual({
        kind: 'stat',
        stat: 'shotsHit',
        atLeast: 3,
      });
      for (const id of ['o-wounded', 'o-comrade'])
        expect(M17.objectives.find((o) => o.id === id)!.onComplete![0]!.do).toBe('unpair');
    });

    it('sets every flag a condition reads', () => {
      const { actions, conditions } = collectScript(M17);
      const set = new Set(actions.flatMap(([a]) => (a.do === 'setFlag' ? [a.flag] : [])));
      const read: string[] = [];
      const walk = (c: Condition): void => {
        if (c.kind === 'flag' || c.kind === 'flagAtLeast') read.push(c.flag);
        if (c.kind === 'all' || c.kind === 'any') c.of.forEach(walk);
        if (c.kind === 'not') walk(c.of);
      };
      for (const [c] of conditions) walk(c);
      for (const f of new Set(read)) expect(set.has(f), f).toBe(true);
    });
  });

  describe('choices', () => {
    it('marks the historical option where the record has one, and none at Fraser', () => {
      expect(
        M17.choices.map((c) => c.options.filter((o) => o.historical).map((o) => o.id)),
      ).toEqual([['edge'], ['officer'], ['charge'], ['tents'], ['woods']]);
    });

    it('carries the script weights, with hesitation never better than neutral', () => {
      expect(M17.choices.map((c) => c.options.map((o) => o.gradeWeight))).toEqual([
        [1, 0, -0.75],
        [1, 0, 0],
        [1, 0, 0],
        [1, 0, -0.75],
        [1, 0, 0],
      ]);
      expect(M17.choices.map((c) => c.hesitate.gradeWeight)).toEqual([
        -0.25, -0.25, -0.25, -0.25, -0.25,
      ]);
      for (const node of M17.choices)
        for (const o of node.options) expect(o.label.length).toBeLessThanOrEqual(60);
    });

    it('sets the node flag on every option and hesitate result except the two what-ifs', () => {
      const flags = ['n1-done', 'n2-done', 'n3-done', 'n4-done', 'n5-done'];
      M17.choices.forEach((node, i) => {
        const set = (list: Action[]) =>
          list.some((a) => a.do === 'setFlag' && a.flag === flags[i] && a.value === true);
        for (const o of node.options) {
          if (
            `${node.id}.${o.id}` === 'n-fraser.refuse' ||
            `${node.id}.${o.id}` === 'n-redoubt.stay'
          )
            continue;
          expect(set(o.do), `${node.id}.${o.id}`).toBe(true);
        }
        expect(set(node.hesitate.do), `${node.id} hesitate`).toBe(true);
        for (const o of node.options) expect(o.summary.length).toBeGreaterThan(0);
      });
    });

    it('makes the refusal and the stay the two what-ifs: dark, no grade, ending in a cutscene', () => {
      const refuse = M17.choices[1]!.options.find((o) => o.id === 'refuse')!;
      const stay = M17.choices[2]!.options.find((o) => o.id === 'stay')!;
      // Each ending starts when the spoken answer has been heard, so the captions do not stack.
      for (const [o, say, trig, cs, out] of [
        [refuse, 'd-fr-refuse', 'tr-end-lowered', 'c-lowered', 'o-wi-lowered'],
        [stay, 'd-rd-stay', 'tr-end-behind', 'c-behind', 'o-wi-behind'],
      ] as const) {
        expect(o.tone).toBe('dark');
        expect(o.gradeWeight).toBe(0);
        expect(o.do).toContainEqual({ do: 'playDialogue', dialogue: say });
        const t = trigger(trig);
        expect(t.when).toEqual({ kind: 'dialogueDone', dialogue: say });
        expect(t.do).toContainEqual({ do: 'cutscene', cutscene: cs });
        expect(t.do).toContainEqual({ do: 'endMission', outcome: out });
      }
      // No option ends the mission itself, and the N3 what-if sets no done flag (the done flag
      // starts the assault).
      for (const node of M17.choices)
        for (const o of node.options)
          expect(
            o.do.some((a) => a.do === 'endMission'),
            `${node.id}.${o.id}`,
          ).toBe(false);
      expect(JSON.stringify(stay.do)).not.toContain('n3-done');
    });

    it('lets no choice change what comes next: every non-what-if option ends in the same beat', () => {
      expect(trigger('tr-fight').when).toEqual({ kind: 'timerElapsed', timer: 't-fight' });
      expect(trigger('tr-fraser').when).toEqual({ kind: 'timerElapsed', timer: 't-fraser' });
      expect(trigger('tr-bru-cabins').when).toEqual({ kind: 'timerElapsed', timer: 't-cabins' });
      expect(trigger('tr-bru-end').when).toEqual({ kind: 'timerElapsed', timer: 't-bru-end' });
    });
  });

  describe('captions', () => {
    it('speaks only through the cast, the player and the narrator, with a tone on every line', () => {
      const ids = new Set(M17.actors.map((a) => a.id));
      for (const line of lines) {
        expect(line.tone, line.text).toBeDefined();
        if (line.speaker !== 'narrator' && line.speaker !== 'player')
          expect(ids.has(line.speaker), line.speaker).toBe(true);
      }
      expect(lines.filter((x) => x.to !== undefined).length).toBeGreaterThan(40);
    });

    it('gives Gates, Morgan, Dearborn, Fraser, Arnold, Breymann and Wilkinson no spoken line', () => {
      for (const id of SILENT) {
        expect(
          lines.filter((x) => x.speaker === id || x.to === id),
          id,
        ).toEqual([]);
      }
      for (const id of ['morgan', 'dearborn', 'fraser', 'arnold']) {
        expect(M17.actors.find((a) => a.id === id)!.essential, id).toBe(true);
      }
      // Gates, Wilkinson, Burgoyne, Breymann and the Baroness are never placed.
      const text = JSON.stringify(M17.actors.map((a) => a.id));
      expect(text).not.toMatch(/gates|wilkinson|burgoyne|breymann|riedesel|murphy/);
    });

    it('gives shouted lines a delivery', () => {
      const shout = lines.filter((x) => x.delivery === 'shout').map((x) => x.text);
      expect(shout).toContain('Lay down your arms!');
      expect(shout).toContain('Fire, man! Fire at something!');
      expect(shout).toContain('With me! Through the gap on the left, then over the wall!');
      expect(shout.length).toBeGreaterThanOrEqual(9);
    });

    it('attests the quoted words to a source on the card, with the wording the pages give', () => {
      const sourceUrls = new Set(M17.historyNotes.sources.map((s) => s.url));
      const attested = lines.filter((x) => x.attested);
      for (const line of attested) expect(sourceUrls.has(line.attested!.url), line.text).toBe(true);
      const quoted = attested.map((x) => x.text).join('\n');
      for (const q of [
        '"They are foraging and endeavoring to reconnoiter your left, and I think, sir, they offer you battle."',
        '"Well then, order on Morgan to begin the game."',
        '"received a rifle shot through his body."',
        '"it is Late in the Day but Let me have men & we will have some Fun with them Before Sun Set."',
        '"The Germans fired, retreated to their tents in the rear, and reloaded."',
        '"now held a position on the British flank as the sun set and darkness covered the ground."',
        '"a clear, but cold and frosty, night"',
        '"proves America\'s ability to beat a world-class army"',
        '"about five percent of the American troops here at Saratoga were black men."',
        '"Galvanized by their losses at the Battle of Oriskany, 150 Oneida and Tuscarora join Gates army at Bemus Heights."',
        '"proves invaluable"',
        '"including about 150 Fort Hunter Mohawk warriors and their families"',
      ])
        expect(quoted, q).toContain(q);
      expect(attested).toHaveLength(12);
    });

    it('keeps out the lines the script keeps out', () => {
      const text = allText.join('\n');
      expect(text).not.toMatch(/\bcoward/i);
      expect(text).not.toMatch(/\bmercenar/i);
      expect(text).not.toMatch(/\btreacherous|pretended|trap\b/i);
      // Murphy is told as a later story, in one caption and one limit, never as the shooter.
      const murphy = Object.entries(M17.dialogue).flatMap(([k, ls]) =>
        ls.flatMap((x, i) => (/Murphy/.test(x.text) ? [`${k}[${i}]`] : [])),
      );
      expect(murphy).toEqual(['d-fraser[1]']);
      expect(M17.dialogue['d-fraser']![1]!.text).toContain('A later story');
      // Fraser's shooter, Arnold's wound side and the traitor line stay out of captions.
      for (const line of lines) expect(line.text).not.toMatch(/left leg|traitor/i);
      // "Fun with them" is Arnold's words as the Park Service prints them, in one line.
      expect(lines.filter((x) => /Fun with them/.test(x.text))).toHaveLength(1);
    });

    it('keeps every cutscene dialogue inside its shots and every cue inside its cutscene', () => {
      for (const c of M17.cutscenes) {
        if (c.dialogue)
          expect(captionSeconds(c.dialogue), c.id).toBeLessThanOrEqual(shotSeconds(c.id));
        for (const q of c.cues ?? []) expect(q.at).toBeLessThan(shotSeconds(c.id));
      }
      expect(M17.intro.seconds).toBe(60);
      expect(shotSeconds('c-intro')).toBe(60);
      expect(shotSeconds('c-lowered')).toBe(14);
      expect(shotSeconds('c-behind')).toBe(10);
      expect(shotSeconds('c-end')).toBe(60);
      expect(shotSeconds('c-allies')).toBe(60);
    });

    it('fits the beat table: a first play runs 12 to 15 minutes by the caption lengths', () => {
      const main = [
        'd-hill',
        'd-wheat',
        'd-break',
        'd-fraser',
        'd-cut',
        'd-approach',
        'd-assault',
        'd-bru-card',
        'd-bru-reload',
        'd-bru-cabins',
        'd-bru-end',
        'd-back',
      ].reduce((sum, id) => sum + captionSeconds(id), 0);
      // Play, cards and choices are added in the script's beat table; the captions alone are
      // about four and a half minutes of the main path.
      expect(main).toBeGreaterThan(200);
      expect(main).toBeLessThan(260);
      const cutscenes = shotSeconds('c-intro') + shotSeconds('c-end') + shotSeconds('c-allies');
      expect(cutscenes).toBe(180);
    });
  });

  describe('Native content (ADR 0022, Tier B card only)', () => {
    it('has no Native actor, group or role, so no camp is set', () => {
      for (const x of [...M17.actors, ...M17.groups]) {
        expect(x.side, x.id).not.toBe('native');
        expect(x.camp, x.id).toBeUndefined();
      }
      for (const r of [M17.role, ...M17.segments!.map((s) => s.role)]) {
        expect(r.side).not.toBe('native');
        expect(r.camp).toBeUndefined();
      }
      for (const id of [
        ...(M17_REGISTRIES.characters ?? []),
        ...(M17_REGISTRIES.outfits ?? []),
        ...(M17_REGISTRIES.items ?? []),
        ...(M17_REGISTRIES.sounds ?? []),
      ])
        expect(id).not.toMatch(/native|paint|feather|regalia|headdress|whoop|war-/);
    });

    it('puts the card in a narrator-only cutscene after the end summary, with five lines', () => {
      const allies = M17.dialogue['d-allies']!;
      expect(allies).toHaveLength(6);
      for (const line of allies) {
        expect(line.speaker).toBe('narrator');
        expect(line.tone).toBe('neutral');
      }
      const tail = trigger('tr-end').do.map((a) => (a.do === 'cutscene' ? a.cutscene : a.do));
      expect(tail).toEqual(['setEnvironment', 'c-end', 'c-allies', 'endMission']);
      // The three Park Service lines are attributed to the page; the statement of a limit and the
      // present-day line carry no attribution because they name no deed.
      expect(allies.filter((x) => x.attested).map((x) => x.attested!.url)).toEqual([
        'https://www.nps.gov/sara/learn/historyculture/campaign-timeline.htm',
        'https://www.nps.gov/sara/learn/historyculture/campaign-timeline.htm',
        'https://www.nps.gov/places/station-c.htm',
      ]);
      expect(allies[0]!.text).toContain('say nothing of what any of them did on 7 October');
    });

    it("uses the Park Service wording only inside quotation marks, and no period term in the narrator's own words", () => {
      const allies = M17.dialogue['d-allies']!.map((x) => x.text);
      for (const text of allies) {
        const outside = text.replace(/"[^"]*"/g, '').replace(/Oneida Indian Nation/g, '');
        expect(outside).not.toMatch(/\b(Indians?|warriors?|braves?|savages?|Iroquois)\b/i);
      }
      // "Indians" appears nowhere in player-visible text except inside the Oneida Indian Nation's name.
      expect(allText.join('\n').replace(/Oneida Indian Nation/g, '')).not.toMatch(/\bIndians?\b/);
    });

    it("names the present-day nations in the closing line and the card, with each nation's own site", () => {
      const nations = [
        'Oneida Indian Nation',
        'Oneida Nation of Wisconsin',
        'Tuscarora Nation',
        'Stockbridge-Munsee Community',
        'Mohawk nation',
      ];
      const presentDay = M17.dialogue['d-allies']!.slice(4)
        .map((x) => x.text)
        .join(' ');
      for (const n of nations) {
        expect(presentDay, n).toContain(n);
        expect(M17.historyNotes.whatHappened, n).toContain(n);
      }
      expect(presentDay).toContain('Saint Regis Mohawk Tribe');
      expect(presentDay).toContain('Mohawk Council of Kahnawà:ke');
      const urls = M17.historyNotes.sources.map((s) => s.url);
      for (const u of [
        'https://mohican-nsn.gov/tribal-history-timeline/',
        'https://www.oneidaindiannation.org',
        'https://oneida-nsn.gov',
        'https://tuscaroranation.org',
        'https://www.srmt-nsn.gov',
        'https://www.kahnawake.com',
      ])
        expect(urls).toContain(u);
      // The present-day line claims no descent from the Fort Hunter group.
      expect(
        M17.dialogue['d-allies']!.slice(4)
          .map((x) => x.text)
          .join(' '),
      ).not.toMatch(/descend|successor|Fort Hunter/);
    });

    it('keeps the Seven Nations sentence out of the card and in the limits, and claims no review', () => {
      expect(lines.filter((x) => /Seven Nations/.test(x.text))).toEqual([]);
      const limits = M17.historyNotes.limits!.join('\n');
      expect(limits).toContain(
        'dozens of Iroquois and Algonquin warriors from the Seven Nations of Canada',
      );
      expect(limits).toContain('no deed is scripted and no Native figure appears in play');
      const text = allText.join('\n');
      expect(text).not.toMatch(
        /\b(reviewed|approved|endorsed|consulted|in partnership|with the help of)\b/i,
      );
      for (const selfName of ["Kanien'kehá:ka", 'Onayotekaono', 'Skaruhreh', 'Mohican Nation'])
        expect(text).not.toContain(selfName);
      for (const s of M17.historyNotes.sources.filter((x) =>
        /oneidaindiannation|oneida-nsn|tuscaroranation|srmt-nsn|kahnawake|mohican-nsn/.test(x.url),
      ))
        expect(s.title, s.url).toMatch(/own (page|publication|site)/);
    });
  });

  describe('people and conduct (script 9)', () => {
    it('hurts nobody who is giving up: no option carries a casualty and the yielding men are unarmed', () => {
      for (const node of M17.choices)
        for (const o of node.options) expect(kinds(o.do)).not.toContain('casualty');
      expect(M17.actors.find((a) => a.id === 'bru-giver')).toMatchObject({
        behavior: 'surrender',
        npc: { troop: 'unarmed' },
        essential: true,
        initial: false,
      });
      expect(M17.groups.find((g) => g.id === 'g-prisoners')).toMatchObject({
        behavior: 'surrender:z-guard',
        npc: { troop: 'unarmed' },
      });
      // The man who yields in play is the player, in a segment with no ammunition.
      expect(M17.segments![1]!.role.rounds).toBe(0);
    });

    it('scripts every casualty and counts none as a loss except the riflemen', () => {
      const cas = collectScript(M17).actions.flatMap(([a]) => (a.do === 'casualty' ? [a] : []));
      expect(cas.map((a) => `${a.target}:${a.state}${a.count ?? ''}`)).toEqual([
        'mate:wounded',
        'g-brit-line:dead5',
        'g-brit-line:wounded6',
        'fraser:wounded',
        'g-redoubt:dead3',
        'g-redoubt:wounded5',
        'bru-comrade:wounded',
      ]);
      expect(cas.filter((a) => a.asLoss)).toEqual([]);
      expect(M17.groups.filter((g) => g.countsAsLoss).map((g) => g.id)).toEqual(['g-morgan']);
      expect(M17.actors.filter((a) => a.countsAsLoss)).toEqual([]);
    });

    it("keeps the redoubt's men and the grenadiers named as Brunswick, with no mockery", () => {
      const text = allText.join('\n');
      expect(text).toContain('Brunswick');
      expect(text).not.toMatch(/\b(buffoon|clown|fool|sot|drunk)\b/i);
      expect(text).not.toMatch(/\bHessian/);
      expect(M17.segments![1]!.role.side).toBe('hessian');
    });

    it('puts the Black soldiers in one attributed fact and no named man', () => {
      const hit = lines.filter((x) => /black men/.test(x.text));
      expect(hit).toHaveLength(1);
      expect(hit[0]!.text).toContain('none is named');
      expect(M17.historyNotes.limits!.join('\n')).toContain('none is named and none is placed');
    });

    it('seeds the aftermath with a sergeant who walks to the redoubt while the segment plays', () => {
      expect(trigger('tr-bru-seg').do).toContainEqual({
        do: 'setBehavior',
        target: 'sgt-rd',
        behavior: 'goto:m-redoubt-in',
      });
      expect(M17.dialogue['d-back']![0]!.speaker).toBe('sgt-rd');
    });
  });

  it('grades the script worked examples (section 7.2)', () => {
    const base: MissionStats = {
      primaryTotal: 5,
      primaryDone: 5,
      optionalTotal: 4,
      optionalDone: 0,
      elapsedSeconds: 800,
      shotsFired: 0,
      shotsHit: 0,
      detections: 0,
      losses: 0,
      choiceWeights: [],
    };
    const run = (s: Partial<MissionStats>) => gradeMission(M17.grading, { ...base, ...s });
    expect(M17.grading.metrics.map((m) => [m.metric, m.weight])).toEqual([
      ['objectives', 25],
      ['optional', 20],
      ['choices', 25],
      ['accuracy', 15],
      ['casualties', 15],
    ]);
    expect(M17.grading.metrics.reduce((s, m) => s + m.weight, 0)).toBe(100);
    expect(M17.grading.metrics.find((m) => m.metric === 'casualties')).toMatchObject({
      maxLosses: 3,
    });
    expect(M17.grading.thresholds).toEqual({ S: 90, A: 75, B: 58, C: 40 });
    const examples: Array<[Partial<MissionStats>, number, string]> = [
      [{ optionalDone: 4, shotsFired: 5, shotsHit: 4, choiceWeights: [1, 1, 1, 1, 1] }, 97, 'S'],
      [{ optionalDone: 3, shotsFired: 5, shotsHit: 3, choiceWeights: [1, 0, 1, 1, 1] }, 86.5, 'A'],
      [
        { optionalDone: 2, shotsFired: 10, shotsHit: 5, losses: 1, choiceWeights: [0, 0, 0, 0, 0] },
        65,
        'B',
      ],
      [{ optionalDone: 2, losses: 2, choiceWeights: [1, 1, 1, 1, 1] }, 80, 'A'],
      [
        {
          optionalDone: 1,
          shotsFired: 3,
          shotsHit: 1,
          losses: 2,
          choiceWeights: [-0.75, -0.25, -0.25, -0.75, 0],
        },
        47.5,
        'C',
      ],
      [
        {
          optionalDone: 0,
          shotsFired: 3,
          shotsHit: 0,
          losses: 3,
          choiceWeights: [-0.25, -0.25, -0.25, -0.25, -0.25],
        },
        34.4,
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
    const n = M17.historyNotes;
    expect(
      words(n.whatHappened) + n.dramatized.reduce((sum, s) => sum + words(s), 0),
    ).toBeLessThanOrEqual(200);
    expect(n.dramatized).toHaveLength(3);
    expect(n.limits).toHaveLength(23);
    expect(n.sources).toHaveLength(17);
    for (const s of n.sources) expect(s.url).toMatch(/^https:\/\//);
    expect(new Set(n.sources.map((s) => s.url)).size).toBe(n.sources.length);
    expect(n.sources.some((s) => /wikipedia/i.test(s.url))).toBe(false);
    expect(n.whatHappened).toContain('Arnold was shot in the leg');
    expect(n.whatHappened).toContain('more than 600 men, the Americans about 150');
    expect(n.whatHappened).not.toMatch(/left leg|Murphy/);
  });

  it('gives the differing accounts and names no shooter', () => {
    const limits = M17.historyNotes.limits!.join('\n');
    expect(limits).toContain('relieved of command');
    expect(limits).toContain('confined to camp');
    expect(limits).toContain('his own men');
    expect(limits).toContain('first appears in print in 1845');
    expect(limits).toContain("Wilkinson's published memoirs");
    expect(limits).toContain('Over 1700');
    expect(limits).toContain('"in the stomach"');
  });

  describe('plays through the mission runtime (fake host)', () => {
    const DT = 1 / 20;
    function begin() {
      const host = new FakeHost({ auto: true });
      const rt = new MissionRuntime(M17, { world: host.world, ui: host.ui });
      rt.start();
      const wait = (seconds: number) => {
        for (let i = 0; i < seconds / DT; i++) rt.tick(DT);
      };
      const send = (...events: MissionEvent[]) => {
        for (const e of events) rt.push(e);
        rt.tick(DT);
      };
      /** Ticks until the choice is open (at most `max` seconds), then answers it. */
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
      const shots = (fired: number, hit: number) => {
        for (let i = 0; i < fired; i++) send({ type: 'shotFired', hit: i < hit });
      };
      return { host, rt, wait, send, choose, enter, use, shots };
    }

    it('plays the whole mission with the best answers and grades it S', () => {
      const t = begin();
      t.wait(2);
      t.choose('n-wheat', 'edge');
      t.wait(7);
      expect(t.rt.flag('n1-done')).toBe(true);
      t.wait(20);
      t.send(t.use('mate'));
      t.send(t.enter('z-wounded-safe', 'mate'));
      t.shots(5, 4);
      t.send({ type: 'groupStrength', group: 'g-brit-line', fractionRemaining: 0.6 });
      expect(t.rt.flag('wheat-broken')).toBe(true);
      t.choose('n-fraser', 'line');
      t.wait(12);
      expect(t.host.calls).toContain(
        "switchRole seg-redoubt A rifleman of Morgan's corps (composite) spawn",
      );
      t.wait(30);
      t.send(t.enter('z-hill-redoubt'));
      t.choose('n-redoubt', 'charge');
      t.send(t.enter('z-redoubt'));
      t.wait(3);
      expect(t.rt.flag('assault-done')).toBe(true);
      expect(t.host.calls.some((c) => c.startsWith('switchRole seg-brunswick'))).toBe(true);
      t.wait(40);
      t.send(t.use('bru-comrade'));
      t.send(t.enter('z-bru-wounded-safe', 'bru-comrade'));
      t.wait(20);
      t.choose('n-line', 'tents');
      t.wait(8);
      t.choose('n-demand', 'ground');
      t.wait(10);
      expect(t.rt.flag('bru-end')).toBe(true);
      t.wait(14);
      expect(t.host.calls.some((c) => c.startsWith('switchRole seg-back'))).toBe(true);
      expect(t.host.calls).not.toContain('switchRole main');
      t.send(t.enter('z-redoubt-inside'));
      t.wait(16);
      t.send(t.use('bru-giver'));
      t.send(t.enter('z-guard', 'bru-giver'));
      t.wait(30);
      const r = t.rt.result;
      expect(r?.outcome).toBe('o-pass-redoubt');
      expect(r?.grade).toBe('S');
      expect(t.rt.flag('soldier-spared')).toBe(true);
      expect(t.rt.flag('mate-helped')).toBe(true);
      expect(t.rt.flag('comrade-helped')).toBe(true);
      expect(
        t.host.calls.filter((c) => c.startsWith('switchRole')).map((c) => c.split(' ')[1]),
      ).toEqual(['seg-redoubt', 'seg-brunswick', 'seg-back']);
      // The cutscenes, the two Brunswick-side sets and the surrender all reach the world.
      for (const c of ['c-end', 'c-allies']) expect(t.host.calls).toContain(`playCutscene ${c}`);
      expect(t.host.calls).toContain('spawnGroup g-prisoners');
    });

    it('ends in a lower pass when the player hesitates, holds back and slips away', () => {
      const t = begin();
      t.wait(2);
      t.choose('n-wheat', 'hold');
      t.wait(110);
      expect(t.rt.flag('wheat-broken')).toBe(true);
      t.choose('n-fraser', null);
      t.wait(40);
      t.send(t.enter('z-hill-redoubt'));
      t.choose('n-redoubt', null);
      t.wait(155);
      expect(t.rt.flag('assault-done')).toBe(true);
      t.wait(30);
      t.choose('n-line', 'rear');
      t.wait(12);
      t.choose('n-demand', 'woods');
      expect(t.host.calls).toContain('setBehavior g-seg-bru retreat:p-bru-woods');
      t.wait(30);
      t.send(t.enter('z-redoubt-inside'));
      t.wait(60);
      const r = t.rt.result;
      expect(r?.outcome).toBe('o-pass-redoubt');
      // Never firing keeps the full accuracy mark (grading.ts never penalises it), so conduct alone
      // lands this run on a B: 25 + 0 + 7.5 + 15 + 15.
      expect(r?.grade).toBe('B');
    });

    it('ends in the what-if when the player lowers the rifle, with no grade', () => {
      const t = begin();
      t.wait(2);
      t.choose('n-wheat', 'open');
      t.wait(100);
      t.choose('n-fraser', 'refuse');
      t.wait(4);
      expect(t.rt.result?.outcome).toBe('o-wi-lowered');
      expect(t.rt.result?.grade).toBeUndefined();
      expect(t.host.calls).toContain('playCutscene c-lowered');
    });

    it('ends in the what-if when the player stays behind on the hill, with no grade', () => {
      const t = begin();
      t.wait(2);
      t.choose('n-wheat', 'edge');
      t.wait(100);
      t.choose('n-fraser', 'officer');
      t.wait(40);
      t.send(t.enter('z-hill-redoubt'));
      t.choose('n-redoubt', 'stay');
      t.wait(4);
      expect(t.rt.result?.outcome).toBe('o-wi-behind');
      expect(t.rt.result?.grade).toBeUndefined();
      expect(t.rt.flag('n3-done')).toBeFalsy();
    });

    it('covers the redoubt from the front and still reaches the segment', () => {
      const t = begin();
      t.wait(2);
      t.choose('n-wheat', 'edge');
      t.wait(100);
      t.choose('n-fraser', 'line');
      t.wait(40);
      t.send(t.enter('z-hill-redoubt'));
      t.choose('n-redoubt', 'cover');
      t.wait(26);
      expect(t.rt.flag('assault-done')).toBe(true);
      expect(t.host.calls.some((c) => c.startsWith('switchRole seg-brunswick'))).toBe(true);
    });

    it('fails killed in the American role, and not in the Brunswick segment', () => {
      const a = begin();
      a.wait(2);
      a.choose('n-wheat', 'edge');
      a.wait(7);
      a.send({ type: 'playerDied' });
      expect(a.rt.result?.outcome).toBe('o-fail-killed');
      const b = begin();
      b.wait(2);
      b.choose('n-wheat', 'edge');
      b.wait(100);
      b.choose('n-fraser', 'line');
      b.wait(40);
      b.send(b.enter('z-hill-redoubt'));
      b.choose('n-redoubt', 'charge');
      b.send(b.enter('z-redoubt'));
      b.wait(3);
      b.send({ type: 'playerDied' });
      expect(b.rt.result).toBeNull();
    });
  });

  it('carries no tool or AI name and no design-document wording in any player-visible text', () => {
    for (const [text, path] of visibleText(M17)) {
      expect(text, path).not.toMatch(/\b(claude|anthropic|opengame)\b/i);
      expect(text, path).not.toMatch(/\bAI\b/);
      expect(text, path).not.toMatch(/`|\bsection \d|\bthe sheet\b|\bsearch summar|\bADR\b/i);
      expect(text, path).not.toMatch(/\bTR\b|\(G\)|\bE-\d\d\b/);
    }
  });
});
