import { describe, expect, it } from 'vitest';
import * as indexExports from '../../src/missions/data';
import { SLICE_SOUNDS } from '../../src/missions/data/registries';
import { A5_REGISTRIES, A5_SOUNDS } from '../../src/missions/data/registries-a5';
import { M15 } from '../../src/missions/data/m15-crossing-the-ice';
import { UNRELEASED_MISSIONS } from '../../src/missions/data/unreleased';
import { captionDurationMs } from '../../src/missions/captions';
import { gradeMission, type MissionStats } from '../../src/missions/grading';
import type { Action, MissionDef } from '../../src/missions/schema';
import { collectScript, validateMission, visibleText } from '../../src/missions/validate';

const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;
const lines = Object.values(M15.dialogue).flat();
const allText = visibleText(M15).map(([t]) => t);
const shotSeconds = (id: string): number =>
  M15.cutscenes.find((c) => c.id === id)!.shots.reduce((sum, s) => sum + s.seconds, 0);
const captionSeconds = (id: string): number =>
  M15.dialogue[id]!.reduce((sum, line) => sum + captionDurationMs(line) / 1000, 0);
const trigger = (id: string) => M15.triggers.find((t) => t.id === id)!;
const kinds = (list: Action[]): string[] => list.map((a) => a.do);
const inOrder = (list: Action[], order: string[]): void => {
  const k = kinds(list);
  let last = -1;
  for (const name of order) {
    const i = k.indexOf(name, last + 1);
    expect(i, name).toBeGreaterThan(last);
    last = i;
  }
};

describe('M15 Crossing the Ice (mission data)', () => {
  const result = validateMission(M15, A5_REGISTRIES);

  it('has no validator errors', () => {
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('has only the accepted validator warning', () => {
    const accepted: string[] = [
      // Script 4 N1: no source records soldiers lending a hand at the ramp, so no option at the
      // gun node is `historical`. The History Notes say the ramp and the oar are devices.
      'choices[0]: no option is marked historical',
    ];
    expect(result.warnings.map((w) => `${w.path}: ${w.message}`)).toEqual(accepted);
  });

  it('matches the script numbers', () => {
    expect(M15.id).toBe('a5-trenton');
    expect(M15.order).toBe(15);
    expect(M15.act).toBe(5);
    expect(M15.targetMinutes).toEqual([12, 15]);
    expect(M15.stages!.map((s) => s.id)).toEqual(['trenton']);
    expect(M15.segments!.map((s) => s.id)).toEqual(['seg-hess']);
    expect(M15.choices.map((c) => c.id)).toEqual([
      'n-gun',
      'n-streets',
      'n-prisoners',
      'n-hessian',
    ]);
    expect(M15.choices.map((c) => c.options.length)).toEqual([4, 3, 3, 3]);
    expect(M15.outcomes).toHaveLength(4);
    expect(M15.outcomes.filter((o) => o.kind === 'pass')).toHaveLength(1);
    expect(M15.outcomes.filter((o) => o.kind === 'fail')).toHaveLength(2);
    expect(M15.outcomes.filter((o) => o.kind === 'whatif')).toHaveLength(1);
    expect(M15.objectives.filter((o) => o.kind === 'primary')).toHaveLength(6);
    expect(M15.objectives.filter((o) => o.kind === 'optional')).toHaveLength(6);
    expect(M15.failConditions).toHaveLength(2);
    expect(M15.checkpoints).toHaveLength(8);
    expect(M15.cutscenes).toHaveLength(5);
    expect(Object.keys(M15.dialogue)).toHaveLength(42);
    expect(lines).toHaveLength(118);
    expect(M15.actors).toHaveLength(14);
    expect(M15.groups).toHaveLength(16);
  });

  it('names the set pack, both crops and both sizes (S-50)', () => {
    expect(M15.map.pack).toBe('set-07-delaware');
    expect(M15.map.terrain).toBe('set-07-delaware-m2');
    expect(M15.map.sizeMeters).toEqual([700, 500]);
    const trenton = M15.stages![0]!;
    expect(trenton.map.pack).toBe('set-07-delaware');
    expect(trenton.map.terrain).toBe('set-07-delaware-m1');
    expect(trenton.map.sizeMeters).toEqual([700, 1000]);
    expect((M15.map.sizeMeters[0] * M15.map.sizeMeters[1]) / 1e6).toBeCloseTo(0.35, 2);
    expect((700 * 1000) / 1e6).toBeCloseTo(0.7, 2);
    expect(trenton.card!.date.label).toBe('December 26, 1776, about eight in the morning');
    expect(trenton.environment).toEqual({ startHour: 8, weather: 'snow' });
  });

  it('plays a Virginia private and, in the segment, a Hessian private', () => {
    expect(M15.role).toMatchObject({
      sex: 'male',
      side: 'patriot',
      outfit: 'continental-worn',
      rounds: 20,
    });
    expect(M15.role.title).toContain('3rd Virginia');
    const seg = M15.segments![0]!;
    expect(seg.role).toMatchObject({
      sex: 'male',
      side: 'hessian',
      outfit: 'hessian-musketeer',
      rounds: 30,
    });
    expect(seg.card.date.label).toBe('December 26, 1776, about eight in the morning');
  });

  it('is registered for tests and the pending list, not exported to the app (ADR 0014)', () => {
    expect(UNRELEASED_MISSIONS.map((m) => m.id)).toContain('a5-trenton');
    const exported = Object.values(indexExports).filter(
      (x): x is MissionDef => typeof x === 'object' && x !== null && 'historyNotes' in x,
    );
    expect(exported.map((m) => m.id)).not.toContain(M15.id);
  });

  it('adds its sound names beside the slice lists and never inside them', () => {
    for (const id of A5_SOUNDS) expect(SLICE_SOUNDS as readonly string[]).not.toContain(id);
    for (const id of [
      'snd-ice-scrape',
      'snd-sleet-wind',
      'snd-canister',
      'snd-window-break',
      'snd-drum-alarm',
      'snd-drum-ground',
    ])
      expect(A5_REGISTRIES.sounds).toContain(id);
    // Reused from the slice.
    for (const id of [
      'snd-oars-water',
      'snd-shot-distant',
      'snd-guns-percy',
      'snd-volley-regulars',
    ])
      expect(A5_REGISTRIES.sounds).toContain(id);
    // Every sound a trigger or cutscene plays is in the registry (the validator checks it too).
    const played = [
      ...collectScript(M15).actions.flatMap(([a]) => (a.do === 'playSound' ? [a.sound] : [])),
      ...M15.cutscenes.flatMap((c) => (c.cues ?? []).map((q) => q.sound)),
    ];
    expect(played.length).toBeGreaterThan(10);
    // `snd-wind-gale` is an M14 proposal, not an M15 one.
    expect(played).not.toContain('snd-wind-gale');
  });

  describe('weather, time and the boat', () => {
    it('runs overcast before the storm, snow after, and rain at the end', () => {
      expect(M15.environment).toEqual({ startHour: 22.5, weather: 'overcast', season: 'winter' });
      const envs = collectScript(M15).actions.flatMap(([a]) =>
        a.do === 'setEnvironment' ? [a] : [],
      );
      expect(envs.find((a) => a.weather === 'snow' && a.hour === 23)).toMatchObject({
        transitionSeconds: 20,
      });
      expect(envs.find((a) => a.weather === 'rain')).toMatchObject({ hour: 14 });
      expect(envs.some((a) => a.weather === 'storm')).toBe(false);
      expect(envs.some((a) => a.weather === 'fog')).toBe(false);
      // The march begins at four, the attack at eight, the segment steps back to 7.9 and the
      // surrender is about ten.
      expect(envs.map((a) => a.hour)).toEqual(
        expect.arrayContaining([22.5, 23, 4, 8, 7.9, 9.8, 14]),
      );
    });

    it('boards once on the Durham profile, and leaves once at the Jersey landing', () => {
      const boats = collectScript(M15).actions.flatMap(([a]) => (a.do === 'boat' ? [a] : []));
      expect(boats.filter((a) => a.route).map((a) => a.route)).toEqual(['p-cross']);
      // E-20: the Durham profile is named on the boarding.
      expect(boats.filter((a) => a.profile !== undefined).map((a) => a.profile)).toEqual([
        'durham-m15',
      ]);
      expect(boats.filter((a) => a.leave)).toHaveLength(1);
      expect(trigger('tr-landed').do).toContainEqual({ do: 'boat', leave: true });
      expect(boats.filter((a) => a.gear === 'slow')).toHaveLength(3);
    });

    it('rows about 285 m of line inside a 25 m corridor across a 275 m river', () => {
      const p = M15.map.paths.find((q) => q.id === 'p-cross')!;
      let len = 0;
      for (let i = 1; i < p.points.length; i++)
        len += Math.hypot(p.points[i]!.x - p.points[i - 1]!.x, p.points[i]!.z - p.points[i - 1]!.z);
      expect(len).toBeGreaterThan(280);
      expect(len).toBeLessThan(290);
      expect(p.corridor).toBe(25);
      // Both ends stand inside the launch and landing zones.
      const zone = (id: string) => M15.map.zones.find((z) => z.id === id)!;
      const first = p.points[0]!;
      const last = p.points[p.points.length - 1]!;
      for (const [zid, pt] of [
        ['z-boat-launch', first],
        ['z-nj-landing', last],
      ] as const) {
        const z = zone(zid);
        if (z.shape !== 'circle') throw new Error('circle expected');
        expect(Math.hypot(pt.x - z.center.x, pt.z - z.center.z)).toBeLessThan(z.radius);
      }
    });

    it('hands off in order: the march (cutscene then stage), the segment and the return', () => {
      inOrder(trigger('tr-march').do, [
        'setEnvironment',
        'cutscene',
        'enterStage',
        'checkpoint',
        'setAlertness',
        'playDialogue',
      ]);
      // The same-stage rewind (the engine runs it once in E-20): groups swap, then switchRole.
      const seg = trigger('tr-hess-seg').do;
      inOrder(seg, ['checkpoint', 'despawnGroup', 'spawnGroup', 'switchRole', 'setAlertness']);
      expect(seg).toContainEqual({ do: 'switchRole', segment: 'seg-hess', freeze: true });
      const back = trigger('tr-hess-return').do;
      expect(back).toContainEqual({ do: 'switchRole', segment: 'main' });
      inOrder(back, ['despawnGroup', 'spawnGroup', 'switchRole', 'showCard', 'cutscene']);
      // The segment's alertness is 2 (salutes, no balls) and the return puts it back to 1.
      expect(seg).toContainEqual({ do: 'setAlertness', level: 2 });
      expect(back).toContainEqual({ do: 'setAlertness', level: 1 });
    });

    it('reads the segment flag where a zone is shared with the American fight', () => {
      expect(trigger('tr-hess-form').when).toEqual({
        kind: 'all',
        of: [
          { kind: 'flag', flag: 'seg-hess' },
          { kind: 'inZone', zone: 'z-hess-line' },
        ],
      });
      const orchard = JSON.stringify(trigger('tr-hess-orchard').when);
      expect(orchard).toContain('seg-hess');
      expect(orchard).toContain('n4-done');
    });
  });

  describe('objectives and fail conditions', () => {
    it('ends the mission at the right place for every outcome', () => {
      const { actions } = collectScript(M15);
      const ended = new Set(actions.flatMap(([a]) => (a.do === 'endMission' ? [a.outcome] : [])));
      expect(ended).toEqual(new Set(['o-pass-trenton', 'o-wi-refuse']));
      expect(M15.failConditions.map((f) => [f.id, f.outcome])).toEqual([
        ['fc-killed', 'o-fail-killed'],
        ['fc-broken', 'o-fail-broken'],
      ]);
    });

    it('does not fail the mission on the river or in the segment', () => {
      const broken = M15.failConditions.find((f) => f.id === 'fc-broken')!;
      expect(JSON.stringify(broken.when)).toContain('"seg-hess"');
      // No fail condition reads a boat or a zone: the ice slows the boat and never sinks it.
      for (const f of M15.failConditions) expect(JSON.stringify(f.when)).not.toContain('inZone');
    });

    it('turns the column objective into a counter, not a mission fail', () => {
      const column = M15.objectives.find((o) => o.id === 'o-column')!;
      expect(column.failWhen).toEqual({ kind: 'flagAtLeast', flag: 'stray-count', value: 3 });
      const stray = trigger('tr-stray');
      expect(stray.repeat).toBe(true);
      expect(stray.do).toContainEqual({ do: 'addFlag', flag: 'stray-count', by: 1 });
      const clean = M15.objectives.find((o) => o.id === 'o-place')!;
      expect(JSON.stringify(clean.completeWhen)).toContain('stray-count');
    });

    it('switches on every objective a trigger can complete, so none is read while hidden', () => {
      const { actions } = collectScript(M15);
      const on = new Set(
        actions.flatMap(([a]) =>
          a.do === 'setObjective' && a.state === 'active' ? [a.objective] : [],
        ),
      );
      for (const o of M15.objectives)
        expect(o.initiallyActive === true || on.has(o.id), o.id).toBe(true);
      expect(M15.objectives.filter((o) => o.initiallyActive).map((o) => o.id)).toEqual(['o-cross']);
    });
  });

  describe('choices', () => {
    it('marks the historical option where the record has one and keeps the gun node open', () => {
      expect(
        M15.choices.map((c) => c.options.filter((o) => o.historical).map((o) => o.id)),
      ).toEqual([[], ['advance'], ['escort'], ['ground']]);
    });

    it('carries the script weights', () => {
      expect(M15.choices.map((c) => c.options.map((o) => o.gradeWeight))).toEqual([
        [1, 0, -0.75, 0],
        [1, 0, -0.75],
        [1, 0, -0.75],
        [0, 1, -0.75],
      ]);
      expect(M15.choices.map((c) => c.hesitate.gradeWeight)).toEqual([-0.25, -0.25, -0.25, -0.25]);
      for (const node of M15.choices)
        for (const o of node.options) expect(o.label.length).toBeLessThanOrEqual(60);
    });

    it('sets the node flag on every option and every hesitate result', () => {
      const flags = ['n1-done', 'n2-done', 'n3-done', 'n4-done'];
      M15.choices.forEach((node, i) => {
        const set = (list: Action[]) =>
          list.some((a) => a.do === 'setFlag' && a.flag === flags[i] && a.value === true);
        for (const o of node.options) expect(set(o.do), `${node.id}.${o.id}`).toBe(true);
        expect(set(node.hesitate.do), `${node.id} hesitate`).toBe(true);
      });
    });

    it('makes the refusal the one what-if: dark, no grade, ends in a cutscene', () => {
      const refuse = M15.choices[0]!.options.find((o) => o.id === 'refuse')!;
      expect(refuse.tone).toBe('dark');
      expect(refuse.historical).toBeUndefined();
      expect(refuse.gradeWeight).toBe(0);
      expect(refuse.do).toContainEqual({ do: 'cutscene', cutscene: 'c-refuse' });
      expect(refuse.do).toContainEqual({ do: 'endMission', outcome: 'o-wi-refuse' });
      expect(M15.outcomes.find((o) => o.id === 'o-wi-refuse')!.gradeCap).toBeUndefined();
      // The three other nodes never end the mission.
      for (const node of M15.choices.slice(1))
        for (const o of node.options) expect(o.do.some((a) => a.do === 'endMission')).toBe(false);
    });

    it('hesitating at the streets and at the Hessian node repeats the first option', () => {
      const advance = M15.choices[1]!.options.find((o) => o.id === 'advance')!.do;
      expect(M15.choices[1]!.hesitate.do.slice(1)).toEqual(advance.slice(1));
      const hold = M15.choices[3]!.options.find((o) => o.id === 'hold')!.do;
      expect(M15.choices[3]!.hesitate.do.slice(1)).toEqual(hold.slice(1));
    });

    it('reaches the Hessian node and the run-for-the-creek skirmishers only in the segment', () => {
      expect(trigger('tr-h-run').when).toEqual({
        kind: 'choice',
        node: 'n-hessian',
        option: 'run',
      });
      expect(trigger('tr-h-run').do).toEqual([{ do: 'spawnGroup', group: 'g-sullivan' }]);
      const sullivan = M15.groups.find((g) => g.id === 'g-sullivan')!;
      expect(sullivan.initial).toBe(false);
      expect(sullivan.stage).toBe('trenton');
    });
  });

  describe('captions', () => {
    it('speaks only through the cast, the player and the narrator, with a tone on every line', () => {
      const ids = new Set(M15.actors.map((a) => a.id));
      for (const line of lines) {
        expect(line.tone, line.text).toBeDefined();
        if (line.speaker !== 'narrator' && line.speaker !== 'player')
          expect(ids.has(line.speaker), line.speaker).toBe(true);
      }
      for (const node of M15.choices) {
        expect(node.hesitate.summary.length).toBeGreaterThan(0);
        for (const o of node.options) expect(o.summary.length).toBeGreaterThan(0);
      }
      expect(lines.filter((x) => x.to !== undefined).length).toBeGreaterThan(60);
    });

    it('gives no real person a spoken line, and shows no Rall and no Washington', () => {
      for (const id of [
        'glover',
        'knox',
        'william-washington',
        'monroe',
        'washington',
        'rall',
        'hamilton',
        'sullivan',
      ])
        expect(
          lines.filter((x) => x.speaker === id),
          id,
        ).toEqual([]);
      expect(M15.actors.some((a) => /rall|^washington$/i.test(a.id))).toBe(false);
      expect(M15.actors.some((a) => /\bRall\b/.test(a.name))).toBe(false);
    });

    it('speaks the Virginia sergeant in each stage under its own id', () => {
      const stage = (id: string) => M15.actors.find((a) => a.id === id)!.stage ?? 'start';
      expect(stage('sergeant-co')).toBe('start');
      expect(stage('sergeant-t')).toBe('trenton');
      for (const k of ['d-slope', 'd-gun-stay', 'd-gun-wait', 'd-gun-hesitate', 'd-landing'])
        for (const line of M15.dialogue[k]!) expect(line.speaker).not.toBe('sergeant-t');
      for (const k of Object.keys(M15.dialogue).filter((x) =>
        /^d-(road|st-|pr-|stray|picket|guns)/.test(x),
      ))
        for (const line of M15.dialogue[k]!) expect(line.speaker).not.toBe('sergeant-co');
    });

    it('gives shouted lines a delivery', () => {
      const shout = lines.filter((x) => x.delivery === 'shout').map((x) => x.text);
      expect(shout).toContain('Put your shoulder to the wheel. Together now. Heave!');
      expect(shout).toContain('Back in the road! Do you want to be left behind?');
      expect(shout).toContain('Close up! Fire by files, and low!');
      expect(shout.length).toBeGreaterThanOrEqual(15);
    });

    it('attests the recorded words to sources on the card', () => {
      const sourceUrls = new Set(M15.historyNotes.sources.map((s) => s.url));
      const attested = lines.filter((x) => x.attested);
      for (const line of attested) expect(sourceUrls.has(line.attested!.url), line.text).toBe(true);
      const quoted = attested.map((x) => x.text).join('\n');
      for (const q of [
        'Floating ice in the river made the labor almost incredible.',
        'blew a perfect hurricane.',
        'determined to push on at all Events.',
        'Tell General Sullivan to use the bayonet. I am resolved to take Trenton.',
        'the worst day of sleet rain that could be.',
        'quite bear foot.',
        'long trot',
        'rushed forward ... and put the troops around the cannon to flight, and took possession of them.',
        'here succeeded a scene of war of which I had often conceived but never saw before.',
        'extremely fatigued',
        'in no condition to defend the post without relief and reinforcements.',
        'Let them come. We will go at them with the bayonet.',
        'very trifling indeed.',
      ])
        expect(quoted, q).toContain(q);
      expect(attested).toHaveLength(14);
    });

    it('keeps out the lines the script keeps out', () => {
      const text = allText.join('\n');
      expect(text).not.toMatch(/Prince Whipple[^.]*\bcrossed\b/);
      expect(text).not.toMatch(/If I had read that at Mr\. Hunt/);
      expect(text).not.toMatch(/about an hour a gun/i);
      expect(text).not.toMatch(/Rosbrugh/);
      expect(text).not.toMatch(/\b(Whipple)\b/.test(text) ? /^$/ : /Whipple/);
      // Wilkinson's wording was not re-opened at data lock: no caption gives it to him.
      for (const line of lines) expect(line.text).not.toMatch(/Wilkinson|tinged/);
      // Paine's pamphlet appears only in the limits, as not used.
      const paine = visibleText(M15).filter(([t]) => /Paine/.test(t));
      expect(paine.map(([, p]) => p)).toEqual(['historyNotes.limits[5]']);
    });

    it('says nobody was drunk only as a denial: the card line, the surrender caption and nowhere else', () => {
      const hits = visibleText(M15).filter(([t]) => /drunk/i.test(t));
      expect(hits.map(([, p]) => p).sort()).toEqual(
        ['dialogue.d-surrender[1].text', 'historyNotes.whatHappened'].sort(),
      );
      for (const [t] of hits) expect(t).toMatch(/no evidence/);
    });

    it('keeps every cutscene dialogue inside its shots and every cue inside its cutscene', () => {
      for (const c of M15.cutscenes) {
        if (c.dialogue)
          expect(captionSeconds(c.dialogue), c.id).toBeLessThanOrEqual(shotSeconds(c.id));
        for (const q of c.cues ?? []) expect(q.at).toBeLessThan(shotSeconds(c.id));
      }
      expect(M15.intro.seconds).toBe(60);
      expect(shotSeconds('c-intro')).toBe(60);
      expect(shotSeconds('c-march')).toBe(44);
      expect(shotSeconds('c-surrender')).toBe(24);
      expect(shotSeconds('c-end')).toBe(32);
      // The script gave the refusal 8 s but its lines run 8.9 s.
      expect(shotSeconds('c-refuse')).toBe(10);
    });
  });

  describe('people and conduct (script 9)', () => {
    it('hurts no wounded or captive man: scripted casualties name only the fight and the named wounded', () => {
      const cas = collectScript(M15).actions.flatMap(([a]) => (a.do === 'casualty' ? [a] : []));
      expect(cas.map((a) => `${a.target}:${a.state}`).sort()).toEqual(
        [
          'g-hess-gun-crew:wounded',
          'william-washington:wounded',
          'monroe:wounded',
          'g-hess-main:dead',
          'g-hess-main:wounded',
          'hess-comrade:wounded',
        ].sort(),
      );
      for (const a of cas)
        if (a.target === 'william-washington' || a.target === 'monroe')
          expect(a.state).toBe('wounded');
      // No choice option, and no trigger on a prisoner, wounded man or the surrender, carries a casualty.
      for (const node of M15.choices)
        for (const o of node.options) expect(kinds(o.do)).not.toContain('casualty');
      for (const id of ['tr-hess-return', 'tr-orchard-us', 'tr-hess-help', 'tr-comrade'])
        expect(kinds(trigger(id).do)).not.toContain('casualty');
      const prisoners = M15.groups.find((g) => g.id === 'g-prisoners')!;
      expect(prisoners.npc).toEqual({ troop: 'unarmed' });
      expect(prisoners.loadout).toBeUndefined();
      expect(M15.actors.find((a) => a.id === 'hess-prisoner')!.npc).toEqual({ troop: 'unarmed' });
    });

    it('keeps the named wounded and officers essential, with only the company counting as a loss', () => {
      for (const id of [
        'william-washington',
        'monroe',
        'hess-wounded',
        'hess-comrade',
        'footsore',
        'hess-prisoner',
      ])
        expect(M15.actors.find((a) => a.id === id)!.essential, id).toBe(true);
      expect(M15.actors.filter((a) => a.countsAsLoss)).toEqual([]);
      expect(M15.groups.filter((g) => g.countsAsLoss).map((g) => g.id)).toEqual(['g-company']);
    });

    it('spawn-swaps the surrender (ADR 0019): the garrison leaves and an unarmed group arrives', () => {
      const back = trigger('tr-hess-return').do;
      expect(back).toContainEqual({ do: 'spawnGroup', group: 'g-prisoners' });
      expect(back).toContainEqual({ do: 'spawnGroup', group: 'g-guard' });
      const behaviors = collectScript(M15).actions.flatMap(([a]) =>
        a.do === 'setBehavior' ? [a.behavior] : [],
      );
      expect(behaviors.some((b) => b.startsWith('surrender'))).toBe(false);
      expect(trigger('tr-hess-seg').do).toContainEqual({
        do: 'despawnGroup',
        group: 'g-hess-main',
      });
    });

    it('names the Hessians as Hessians, with no stage fool and no mockery', () => {
      const text = allText.join('\n');
      expect(text).toContain('Hessian');
      expect(text).not.toMatch(/\b(buffoon|clown|coward|fool|sot)\b/i);
      for (const line of lines.filter((x) => /^hess-/.test(x.speaker)))
        expect(line.text).not.toMatch(/\bja\b|\bvas\b|\bzo\b/i);
    });

    it('keeps the free Black Marbleheader out of the cast and names the mixed regiment in captions', () => {
      expect(M15.actors.some((a) => /free|black|whipple/i.test(`${a.id} ${a.name}`))).toBe(false);
      const text = allText.join('\n');
      expect(text).toContain('Black and white seamen from Marblehead');
      expect(text).toContain('No account names the men who crossed.');
    });
  });

  describe('Native content (ADR 0022, tier C)', () => {
    it('has no Native actor, group, role or camp, and no period word for Native people', () => {
      const cast = [...M15.actors, ...M15.groups];
      expect(cast.filter((x) => x.side === 'native')).toEqual([]);
      expect(cast.filter((x) => x.camp !== undefined)).toEqual([]);
      expect(M15.role.side).not.toBe('native');
      expect(M15.segments![0]!.role.side).not.toBe('native');
      const text = allText.join('\n');
      expect(text).not.toMatch(/\b(savages?|warriors?|Indians?|Haudenosaunee|Oneida|Mohawk)\b/i);
      expect(text).not.toMatch(/review|approv|endors/i);
    });
  });

  describe('units and the regiment rule', () => {
    it('names no regiment number for any Hessian post and calls the segment regiment a guess', () => {
      const text = allText.join('\n');
      // The Knyphausen name is the role title and the cast; no source places it at any post.
      expect(M15.segments![0]!.role.title).toContain('Knyphausen');
      expect(text).toContain('No source places any Hessian regiment at any post.');
      expect(text).not.toMatch(/\b\d+(st|nd|rd|th) (Foot|Regiment)\b/);
      // The one regiment of foot named is the player's own: the 3rd Virginia.
      expect(M15.role.title).toBe('A private of the 3rd Virginia (composite)');
    });
  });

  it('grades the script worked examples (section 7.2)', () => {
    const base: MissionStats = {
      primaryTotal: 6,
      primaryDone: 6,
      optionalTotal: 6,
      optionalDone: 0,
      elapsedSeconds: 700,
      shotsFired: 0,
      shotsHit: 0,
      detections: 0,
      losses: 0,
      choiceWeights: [],
    };
    const run = (s: Partial<MissionStats>) => gradeMission(M15.grading, { ...base, ...s });
    expect(M15.grading.metrics.map((m) => [m.metric, m.weight])).toEqual([
      ['objectives', 25],
      ['optional', 20],
      ['choices', 30],
      ['casualties', 15],
      ['time', 10],
    ]);
    const time = M15.grading.metrics.find((m) => m.metric === 'time')!;
    expect(time).toMatchObject({ parSeconds: 720, maxSeconds: 1260 });
    expect(M15.grading.metrics.find((m) => m.metric === 'casualties')).toMatchObject({
      maxLosses: 2,
    });
    expect(run({ optionalDone: 6, choiceWeights: [1, 1, 1, 1] })).toEqual({
      score: 100,
      grade: 'S',
    });
    expect(run({ optionalDone: 4, elapsedSeconds: 760, choiceWeights: [0, 1, 1, 1] })).toEqual({
      score: 88.8,
      grade: 'A',
    });
    expect(
      run({ optionalDone: 2, elapsedSeconds: 800, losses: 1, choiceWeights: [0, 0, 0, 0] }),
    ).toEqual({ score: 62.7, grade: 'B' });
    expect(
      run({ primaryDone: 5, optionalDone: 2, elapsedSeconds: 780, choiceWeights: [1, 0, 1, 1] }),
    ).toEqual({ score: 77.6, grade: 'A' });
    expect(
      run({
        optionalDone: 1,
        elapsedSeconds: 900,
        choiceWeights: [-0.75, -0.75, -0.75, -0.75],
      }),
    ).toEqual({ score: 53.8, grade: 'C' });
    expect(run({ optionalDone: 3, elapsedSeconds: 1300, choiceWeights: [1, 1, 1, 1] })).toEqual({
      score: 80,
      grade: 'A',
    });
    expect(
      run({
        primaryDone: 5,
        optionalDone: 0,
        elapsedSeconds: 1000,
        losses: 2,
        choiceWeights: [-0.25, -0.25, -0.25, -0.25],
      }),
    ).toEqual({ score: 36.9, grade: 'D' });
    // Every grade is reachable and none is capped.
    expect(M15.outcomes.some((o) => o.gradeCap !== undefined)).toBe(false);
  });

  it('keeps the History Notes card within 200 words, with limits and https sources', () => {
    const n = M15.historyNotes;
    expect(
      words(n.whatHappened) + n.dramatized.reduce((sum, s) => sum + words(s), 0),
    ).toBeLessThanOrEqual(200);
    expect(n.dramatized).toHaveLength(5);
    expect(n.limits).toHaveLength(12);
    expect(n.sources).toHaveLength(16);
    for (const s of n.sources) expect(s.url).toMatch(/^https:\/\//);
    expect(new Set(n.sources.map((s) => s.url)).size).toBe(n.sources.length);
    expect(n.sources.some((s) => /wikipedia/i.test(s.url))).toBe(false);
    expect(n.whatHappened).toContain('about 900 were taken'.replace('about', 'About'));
    expect(n.limits!.join('\n')).toContain('The card says "about 900".');
  });

  it('carries no tool or AI name and no design-document wording in any player-visible text', () => {
    for (const [text, path] of visibleText(M15)) {
      expect(text, path).not.toMatch(/\b(claude|anthropic|opengame)\b/i);
      expect(text, path).not.toMatch(/\bAI\b/);
      expect(text, path).not.toMatch(/`|\bsection \d|\bthe sheet\b|\bsearch summar|\bADR\b/i);
      expect(text, path).not.toMatch(/\bTR\b|\(G\)|\bE-\d\d\b/);
    }
  });
});
