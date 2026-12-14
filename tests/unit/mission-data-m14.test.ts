import { describe, expect, it } from 'vitest';
import * as indexExports from '../../src/missions/data';
import { SLICE_SOUNDS } from '../../src/missions/data/registries';
import { A4_REGISTRIES, A4_SOUNDS } from '../../src/missions/data/registries-a4';
import { M14 } from '../../src/missions/data/m14-night-crossing';
import { UNRELEASED_MISSIONS } from '../../src/missions/data/unreleased';
import { captionDurationMs } from '../../src/missions/captions';
import { gradeMission, type MissionStats } from '../../src/missions/grading';
import type { MissionDef } from '../../src/missions/schema';
import { collectScript, validateMission, visibleText } from '../../src/missions/validate';

const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;
const lines = Object.values(M14.dialogue).flat();
const allText = visibleText(M14).map(([t]) => t);
const shotSeconds = (id: string): number =>
  M14.cutscenes.find((c) => c.id === id)!.shots.reduce((sum, s) => sum + s.seconds, 0);
const captionSeconds = (id: string): number =>
  M14.dialogue[id]!.reduce((sum, line) => sum + captionDurationMs(line) / 1000, 0);

describe('M14 The Night Crossing (mission data)', () => {
  const result = validateMission(M14, A4_REGISTRIES);

  it('has no validator errors', () => {
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('has no validator warnings (every node marks its likeliest option as historical; MD-07)', () => {
    expect(result.warnings).toEqual([]);
  });

  it('matches the script numbers', () => {
    expect(M14.id).toBe('a4-night-crossing');
    expect(M14.order).toBe(14);
    expect(M14.act).toBe(4);
    expect(M14.targetMinutes).toEqual([12, 14]);
    expect(M14.stages).toBeUndefined();
    expect(M14.segments!.map((s) => s.id)).toEqual(['seg-calm', 'seg-fog']);
    expect(M14.choices.map((c) => c.options.length)).toEqual([3, 3, 3, 3, 3, 3]);
    expect(M14.outcomes).toHaveLength(6);
    expect(M14.outcomes.filter((o) => o.kind === 'pass')).toHaveLength(2);
    expect(M14.outcomes.filter((o) => o.kind === 'fail')).toHaveLength(2);
    expect(M14.outcomes.filter((o) => o.kind === 'whatif')).toHaveLength(2);
    expect(M14.objectives.filter((o) => o.kind === 'primary')).toHaveLength(4);
    expect(M14.objectives.filter((o) => o.kind === 'optional')).toHaveLength(4);
    expect(M14.failConditions).toHaveLength(2);
    expect(M14.checkpoints).toHaveLength(5);
    expect(M14.cutscenes).toHaveLength(5);
    expect(Object.keys(M14.dialogue)).toHaveLength(40);
    expect(lines).toHaveLength(80);
    expect(M14.actors).toHaveLength(9);
    expect(M14.groups).toHaveLength(7);
  });

  it('names the set pack, the crop and the 0.60 km2 strip (S-50)', () => {
    expect(M14.map.pack).toBe('set-06-new-york');
    expect(M14.map.terrain).toBe('set-06-new-york-m1');
    expect(M14.map.sizeMeters).toEqual([1000, 600]);
    expect(M14.place.lat).toBeUndefined();
    expect(M14.place.lon).toBeUndefined();
  });

  it('plays an unarmed Marblehead boatman, the same role in both segments', () => {
    expect(M14.role.sex).toBe('male');
    expect(M14.role.side).toBe('patriot');
    expect(M14.role.outfit).toBe('sailor');
    expect(M14.role.loadout).toEqual(['hand-lantern']);
    expect(M14.role.rounds).toBe(0);
    for (const seg of M14.segments!) expect(seg.role).toEqual(M14.role);
    expect(M14.segments![0]!.card.date.label).toBe('August 29, 1776, about eleven at night');
    expect(M14.segments![1]!.card.date.label).toBe(
      'August 30, 1776, about a quarter past six in the morning',
    );
    const kinds = collectScript(M14).conditions.map(([c]) => c.kind);
    for (const k of ['playerFired', 'ammoAtMost', 'playerDead', 'detected'])
      expect(kinds).not.toContain(k);
    const acts = collectScript(M14).actions.map(([a]) => a.do);
    expect(acts).not.toContain('casualty');
    expect(acts).not.toContain('weaponLock');
  });

  it('is registered for tests and the pending list, not exported to the app (ADR 0014)', () => {
    expect(UNRELEASED_MISSIONS.map((m) => m.id)).toContain('a4-night-crossing');
    const exported = Object.values(indexExports).filter(
      (x): x is MissionDef => typeof x === 'object' && x !== null && 'historyNotes' in x,
    );
    expect(exported.map((m) => m.id)).not.toContain(M14.id);
  });

  it('adds its sound names beside the slice lists and never inside them', () => {
    for (const id of A4_SOUNDS) expect(SLICE_SOUNDS as readonly string[]).not.toContain(id);
    for (const id of ['snd-rain-river', 'snd-lap-water', 'snd-voices-stairs', 'snd-shovels-far'])
      expect(A4_REGISTRIES.sounds).toContain(id);
    // Reused from the slice: M10's oars and lantern.
    expect(A4_REGISTRIES.sounds).toContain('snd-lantern-clink');
  });

  describe('weather, time and the boat', () => {
    it('starts in rain at nine and moves the weather by phase: clear at eleven, fog before dawn', () => {
      expect(M14.environment).toEqual({ startHour: 21, weather: 'rain', season: 'summer' });
      const envs = collectScript(M14).actions.flatMap(([a]) =>
        a.do === 'setEnvironment' ? [a] : [],
      );
      expect(envs.find((a) => a.weather === 'clear')).toMatchObject({ hour: 23 });
      const fog = envs.filter((a) => a.weather === 'fog');
      // 6.25 is in both halves of the N4 handoff (the option and its hesitate result).
      expect([...new Set(fog.map((a) => a.hour))].sort()).toEqual([5.5, 6.25]);
      // No storm preset and no music: the gale is the `rain` phase (ADR 0019 Q6).
      expect(envs.some((a) => a.weather === 'storm')).toBe(false);
    });

    it('boards three times and leaves twice, on the routes of the script', () => {
      const boats = collectScript(M14).actions.flatMap(([a]) => (a.do === 'boat' ? [a] : []));
      expect(boats.filter((a) => a.route).map((a) => a.route)).toEqual([
        'p-gale',
        'p-crossing',
        'p-last',
      ]);
      expect(boats.filter((a) => a.leave)).toHaveLength(2);
      // E-20: each boarding names the troop boat profile and rows the three boatmen.
      expect(boats.filter((a) => a.route).map((a) => a.profile)).toEqual([
        'troop-boat-m14',
        'troop-boat-m14',
        'troop-boat-m14',
      ]);
    });

    it('runs the one full crossing at about 693 m, inside the 700 m corridor of ADR 0019', () => {
      const pts = M14.map.paths.find((p) => p.id === 'p-crossing')!.points;
      let len = 0;
      for (let i = 1; i < pts.length; i++)
        len += Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.z - pts[i - 1]!.z);
      expect(len).toBeGreaterThan(690);
      expect(len).toBeLessThan(696);
      // The paths and the first zones fit the strip.
      for (const p of M14.map.paths)
        for (const pt of p.points) {
          expect(Math.abs(pt.x)).toBeLessThanOrEqual(500);
          expect(Math.abs(pt.z)).toBeLessThanOrEqual(300);
        }
    });

    it('hands off by boat leave, switchRole, setEnvironment, checkpoint, playDialogue (script 1.1)', () => {
      const t = M14.triggers.find((x) => x.id === 'tr-gale-end')!;
      const kinds = t.do.map((a) => a.do);
      const order = ['boat', 'switchRole', 'setEnvironment', 'checkpoint', 'playDialogue'];
      let last = -1;
      for (const k of order) {
        const i = kinds.indexOf(k as never, last + 1);
        expect(i, k).toBeGreaterThan(last);
        last = i;
      }
      // The second jump is N4 `again` and its hesitate result, the same list but for the opener.
      const again = M14.choices[3]!.options.find((o) => o.id === 'again')!.do;
      const hesitate = M14.choices[3]!.hesitate.do;
      expect(again.slice(1)).toEqual(hesitate.slice(1));
      expect(again.find((a) => a.do === 'switchRole')).toEqual({
        do: 'switchRole',
        segment: 'seg-fog',
      });
    });

    it('keeps Washington out of the world until the last load, with no line', () => {
      const w = M14.actors.find((a) => a.id === 'washington-figure')!;
      expect(w.initial).toBe(false);
      expect(w.essential).toBe(true);
      expect(lines.filter((x) => x.speaker === 'washington-figure')).toEqual([]);
      expect(lines.filter((x) => x.speaker === 'mcdougall')).toEqual([]);
      const again = M14.choices[3]!.options.find((o) => o.id === 'again')!.do;
      expect(again).toContainEqual({ do: 'spawnActor', actor: 'washington-figure' });
    });
  });

  describe('objectives and fail conditions', () => {
    it('ends the mission at the right place for every outcome', () => {
      const { actions } = collectScript(M14);
      const ended = new Set(actions.flatMap(([a]) => (a.do === 'endMission' ? [a.outcome] : [])));
      expect(ended).toEqual(
        new Set(['o-pass-full', 'o-pass-ashore', 'o-wi-lantern', 'o-wi-deserted']),
      );
      expect(M14.failConditions.map((f) => [f.id, f.outcome])).toEqual([
        ['fc-swamped', 'o-fail-swamped'],
        ['fc-last-missed', 'o-fail-missed'],
      ]);
    });

    it('completes `o-dark` only at the end of a dark last pull, after the lantern choice', () => {
      const dark = M14.objectives.find((o) => o.id === 'o-dark')!;
      expect(dark.completeWhen).toBeUndefined();
      expect(dark.failWhen).toEqual({ kind: 'flag', flag: 'lantern-lit' });
      const ids = M14.triggers.map((t) => t.id);
      expect(ids.indexOf('tr-dark')).toBeLessThan(ids.indexOf('tr-last-end'));
      expect(ids.indexOf('tr-n5')).toBeLessThan(ids.indexOf('tr-dark'));
    });

    it('never waits on `objective ... active` for an objective that finishes in the same pass', () => {
      const active = collectScript(M14).conditions.filter(
        ([c]) => c.kind === 'objective' && c.state === 'active',
      );
      expect(active.map(([c]) => (c.kind === 'objective' ? c.objective : ''))).toEqual(['o-load']);
    });

    it('makes the heavy load the only way to the swamp fail', () => {
      const heavy = M14.choices[1]!.options.filter((o) =>
        o.do.some((a) => a.do === 'setFlag' && a.flag === 'load-heavy'),
      );
      expect(heavy.map((o) => o.id)).toEqual(['pack']);
      const dry = M14.choices[1]!.options.filter((o) =>
        o.do.some((a) => a.do === 'setFlag' && a.flag === 'dry-ok'),
      );
      expect(dry.map((o) => o.id)).toEqual(['thirty', 'twenty']);
      expect(M14.choices[1]!.hesitate.do).toContainEqual({
        do: 'setFlag',
        flag: 'load',
        value: 35,
      });
    });
  });

  describe('choices', () => {
    it('marks the historical option where the record has one and keeps N2 and the lantern open', () => {
      expect(
        M14.choices.map((c) => c.options.filter((o) => o.historical).map((o) => o.id)),
      ).toEqual([['list'], ['thirty'], ['pull'], ['again'], ['quiet'], ['douse']]);
      expect(M14.choices.map((c) => c.id)).toEqual([
        'n-first',
        'n-load',
        'n-gale',
        'n-last',
        'n-quiet',
        'n-lantern',
      ]);
    });

    it('carries the script weights', () => {
      expect(M14.choices.map((c) => c.options.map((o) => o.gradeWeight))).toEqual([
        [1, 0.5, -0.75],
        [1, 0.5, -0.75],
        [1, -0.25, -0.75],
        [1, -0.25, 0],
        [1, -0.25, -0.75],
        [-0.5, -0.75, 0],
      ]);
      expect(M14.choices.map((c) => c.hesitate.gradeWeight)).toEqual([
        -0.25, -0.25, -0.25, -0.25, -0.25, -0.5,
      ]);
      for (const node of M14.choices)
        for (const o of node.options) expect(o.label.length).toBeLessThanOrEqual(60);
    });

    it('ends the what-ifs with no grade and keeps both of them dark', () => {
      const go = M14.choices[3]!.options.find((o) => o.id === 'go')!;
      const keep = M14.choices[5]!.options.find((o) => o.id === 'keep')!;
      for (const o of [go, keep]) {
        expect(o.tone).toBe('dark');
        expect(o.historical).toBeUndefined();
        expect(o.gradeWeight).toBe(0);
      }
      // The ending starts when the spoken answer has been heard, so the captions do not stack.
      for (const [o, say, trig, out] of [
        [go, 'd-go', 'tr-end-go', 'o-wi-deserted'],
        [keep, 'd-keep', 'tr-end-keep', 'o-wi-lantern'],
      ] as const) {
        expect(o.do).toContainEqual({ do: 'playDialogue', dialogue: say });
        const t = M14.triggers.find((x) => x.id === trig)!;
        expect(t.when).toEqual({ kind: 'dialogueDone', dialogue: say });
        expect(t.do).toContainEqual({ do: 'endMission', outcome: out });
      }
      expect(M14.outcomes.filter((o) => o.kind === 'whatif').map((o) => o.gradeCap)).toEqual([
        undefined,
        undefined,
      ]);
      expect(M14.outcomes.find((o) => o.id === 'o-pass-ashore')!.gradeCap).toBe('C');
    });

    it('reaches the lantern follow-up only from N5 `lantern`', () => {
      const starts = collectScript(M14).actions.filter(
        ([a]) => a.do === 'startChoice' && a.node === 'n-lantern',
      );
      expect(starts).toHaveLength(1);
      expect(starts[0]![1]).toMatch(/^choices\[4\]\.options\[2\]/);
      expect(M14.choices[5]!.timerSeconds).toBe(6);
    });
  });

  describe('captions', () => {
    it('speaks only through the cast, the player and the narrator, with a tone on every line', () => {
      const ids = new Set(M14.actors.map((a) => a.id));
      for (const line of lines) {
        expect(line.tone, line.text).toBeDefined();
        if (line.speaker !== 'narrator' && line.speaker !== 'player')
          expect(ids.has(line.speaker), line.speaker).toBe(true);
      }
      for (const node of M14.choices) {
        expect(node.hesitate.summary.length).toBeGreaterThan(0);
        for (const o of node.options) expect(o.summary.length).toBeGreaterThan(0);
      }
      expect(lines.filter((x) => x.to !== undefined).length).toBeGreaterThan(40);
      // The free Black crewman is a seat and an oar, with no line (script 9).
      expect(lines.filter((x) => x.speaker === 'mate-free')).toEqual([]);
    });

    it('gives shouted lines and whispered lines a delivery', () => {
      const text = (d: string) => lines.filter((x) => x.delivery === d).map((x) => x.text);
      expect(text('shout')).toContain('Shove off, or give her to a crew that will!');
      expect(text('shout')).toContain('Give way together! Hard, all of you, against the ebb!');
      expect(text('whisper')).toContain('The utmost silence. No talking, and no light.');
      expect(text('whisper')).toContain('Aye.');
    });

    it('attests the recorded words to sources on the card', () => {
      const sourceUrls = new Set(M14.historyNotes.sources.map((s) => s.url));
      const attested = lines.filter((x) => x.attested);
      for (const line of attested) expect(sourceUrls.has(line.attested!.url), line.text).toBe(true);
      expect(attested).toHaveLength(10);
      const quoted = attested.map((x) => x.text).join('\n');
      for (const q of [
        'to parade with their arms, accoutrements, and knapsacks',
        'through mud and mire and not a ray of light visible',
        'could do nothing with the sloops and sail-boats',
        'as smooth as glass',
        'direct, easy, and expeditious',
        'to within three inches of the water',
        "I could scarcely discern a man at six yards' distance",
        'We kept up fires, with outposts stationed, until all the rest were over',
        'General Washington saw the last over himself',
        'it was the best effected retreat I ever read or heard of',
      ])
        expect(quoted, q).toContain(q);
    });

    it('keeps out the lines the script keeps out', () => {
      // "Muffled" appears once, in the limits, to say that the game does not claim it.
      const muffled = visibleText(M14).filter(([t]) => /muffled/i.test(t));
      expect(muffled.map(([, p]) => p)).toEqual(['historyNotes.limits[7]']);
      expect(muffled[0]![0]).toContain('so the game does not say it');
      const text = allText.join('\n');
      expect(text).not.toMatch(/Good God! What brave fellows/);
      expect(text).not.toMatch(/one life to lose/);
      expect(text).not.toMatch(/the fog saved/i);
      expect(text).not.toMatch(/\bbell\b/i);
    });

    it('keeps every cutscene dialogue inside its shots and every cue inside its cutscene', () => {
      for (const c of M14.cutscenes) {
        if (c.dialogue)
          expect(captionSeconds(c.dialogue), c.id).toBeLessThanOrEqual(shotSeconds(c.id));
        for (const q of c.cues ?? []) expect(q.at).toBeLessThan(shotSeconds(c.id));
      }
      expect(M14.intro.seconds).toBe(38);
      expect(shotSeconds('c-intro')).toBe(38);
      expect(shotSeconds('c-end')).toBe(30);
      expect(shotSeconds('c-end-ashore')).toBe(12);
      expect(shotSeconds('c-lantern')).toBe(10);
      expect(shotSeconds('c-deserted')).toBe(10);
    });
  });

  describe('Native content (ADR 0022, Tier B Declaration note)', () => {
    it('has no Native actor, group, role or camp', () => {
      const cast = [...M14.actors, ...M14.groups];
      expect(cast.filter((x) => x.side === 'native')).toEqual([]);
      expect(cast.filter((x) => x.camp !== undefined)).toEqual([]);
      expect(M14.role.side).not.toBe('native');
    });

    it('prints the period word only inside the one attributed quotation, in the limits', () => {
      const hits = visibleText(M14).filter(([t]) => /savages?/i.test(t));
      expect(hits.map(([, p]) => p)).toEqual(['historyNotes.limits[2]']);
      expect(hits[0]![0]).toContain(
        '"the merciless Indian Savages" (National Archives transcript)',
      );
      const rest = allText.join('\n').replace('"the merciless Indian Savages"', '');
      expect(rest).not.toMatch(/\bsavages?\b/i);
      expect(rest).not.toMatch(/\bwarriors?\b/i);
      const stripped = rest.replace(/American Indian/g, '');
      expect(stripped).not.toMatch(/\bIndians?\b/);
    });

    it('names the nations, uses the National Park Service wording and ends in the present', () => {
      const note = M14.historyNotes.limits![2]!;
      expect(note).toContain('six nations of the Haudenosaunee Confederacy');
      expect(note).toContain('It names no nation.');
      expect(note).toContain('"unable to agree on a unified course of action"');
      expect(note).toContain(
        '"with not only nation fighting nation, but individuals within each nation taking different sides"',
      );
      expect(note).toContain('"in some form or another"');
      expect(note).toContain('"only the Oneida and Tuscarora gave major support to the Americans"');
      expect(note).toContain('The Haudenosaunee nations are present today.');
      // Oriskany belongs to M16 and no nation is named as fighting there.
      expect(allText.join('\n')).not.toMatch(/Oriskany|Mohawk|Seneca|Cayuga/);
      // The Declaration's grievance is never in a caption or a card.
      for (const [t, p] of visibleText(M14))
        if (!p.startsWith('historyNotes.limits')) expect(t, p).not.toMatch(/Indian/);
    });

    it('never claims a nation reviewed anything: the one mention is a denial in the limits', () => {
      const hits = visibleText(M14).filter(([t]) => /review|approv|endors|consult/i.test(t));
      expect(hits.map(([, p]) => p)).toEqual(['historyNotes.limits[2]']);
      expect(hits[0]![0]).toMatch(/No nation was contacted and none has reviewed this note\./);
    });

    it('cites the nation-run and institutional sources the note rests on', () => {
      const urls = M14.historyNotes.sources.map((s) => s.url);
      expect(urls).toContain(
        'https://onondaganation.org/history/2012/a-chronology-of-major-events-affecting-the-onondagas-before-and-after-the-american-revolution-1763-1832/',
      );
      expect(urls).toContain(
        'https://www.nps.gov/articles/000/the-six-nations-confederacy-during-the-american-revolution.htm',
      );
      expect(urls).toContain('https://www.archives.gov/founding-docs/declaration-transcript');
    });
  });

  describe('units and the regiment rule', () => {
    it('names no regiment of foot and no Marines, and no British soldier speaks or appears', () => {
      const text = allText.join('\n');
      expect(text).not.toMatch(/\b\d+(st|nd|rd|th) (Foot|Regiment)\b/);
      expect(text).not.toMatch(/\bMarines?\b/);
      expect([...M14.actors, ...M14.groups].filter((x) => x.side !== 'patriot')).toEqual([]);
      for (const line of lines)
        expect(line.speaker, line.text).not.toMatch(/howe|montresor|british|redcoat/i);
    });

    it('names only Continental and militia units the sources give: Glover, Hutchinson, Chambers, Tallmadge, Greene', () => {
      const text = allText.join('\n');
      expect(text).toContain("Colonel Glover's Marblehead men");
      expect(text).toContain("Colonel Hutchinson's Salem men");
      expect(text).toContain('Lieutenant Colonel Chambers');
      expect(text).toContain('Major Tallmadge');
      expect(text).toContain('General Greene');
    });
  });

  it('grades the script worked examples (section 7.2)', () => {
    const base: MissionStats = {
      primaryTotal: 4,
      primaryDone: 4,
      optionalTotal: 4,
      optionalDone: 0,
      elapsedSeconds: 740,
      shotsFired: 0,
      shotsHit: 0,
      detections: 0,
      losses: 0,
      choiceWeights: [],
    };
    const run = (s: Partial<MissionStats>) => gradeMission(M14.grading, { ...base, ...s });
    expect(M14.grading.metrics.map((m) => [m.metric, m.weight])).toEqual([
      ['objectives', 35],
      ['optional', 25],
      ['choices', 40],
    ]);
    expect(run({ optionalDone: 4, choiceWeights: [1, 1, 1, 1, 1] })).toEqual({
      score: 100,
      grade: 'S',
    });
    expect(run({ optionalDone: 3, choiceWeights: [0.5, 1, 1, 1, 1] }).grade).toBe('S');
    expect(run({ optionalDone: 2, choiceWeights: [0.5, 0.5, -0.25, 1, -0.25] }).grade).toBe('B');
    expect(run({ optionalDone: 2, choiceWeights: [-0.75, 1, -0.25, 1, 1] }).grade).toBe('A');
    expect(run({ optionalDone: 3, choiceWeights: [1, 1, 1, 1, -0.75, -0.5] }).grade).toBe('A');
    expect(run({ optionalDone: 1, choiceWeights: [-0.25, -0.25, -0.25, -0.25, -0.25] }).grade).toBe(
      'C',
    );
    expect(run({ optionalDone: 0, choiceWeights: [-0.75, -0.25, -0.75, -0.25, -0.25] })).toEqual({
      score: 46,
      grade: 'C',
    });
    // `o-pass-ashore`: three of four primary objectives, capped at C.
    const ashore = M14.outcomes.find((o) => o.id === 'o-pass-ashore')!;
    expect(
      gradeMission(
        M14.grading,
        { ...base, primaryDone: 3, optionalDone: 2, choiceWeights: [1, 1, 1, -0.25, 1] },
        ashore.gradeCap,
      ).grade,
    ).toBe('C');
  });

  it('keeps the History Notes card within 200 words, with limits and https sources', () => {
    const n = M14.historyNotes;
    expect(
      words(n.whatHappened) + n.dramatized.reduce((sum, s) => sum + words(s), 0),
    ).toBeLessThanOrEqual(200);
    expect(n.limits).toHaveLength(13);
    expect(n.sources).toHaveLength(12);
    for (const s of n.sources) expect(s.url).toMatch(/^https:\/\//);
    expect(new Set(n.sources.map((s) => s.url)).size).toBe(n.sources.length);
    expect(n.sources.some((s) => /wikipedia/i.test(s.url))).toBe(false);
  });

  it('carries no tool or AI name and no design-document wording in any player-visible text', () => {
    for (const [text, path] of visibleText(M14)) {
      expect(text, path).not.toMatch(/\b(claude|anthropic|opengame)\b/i);
      expect(text, path).not.toMatch(/\bAI\b/);
      expect(text, path).not.toMatch(/`|\bsection \d|\bthe sheet\b|\bsearch summar|\bADR\b/i);
    }
  });
});
