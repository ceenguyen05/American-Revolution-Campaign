import { describe, expect, it } from 'vitest';
import * as indexExports from '../../src/missions/data';
import { SLICE_SOUNDS } from '../../src/missions/data/registries';
import { M16_REGISTRIES, M16_SOUNDS } from '../../src/missions/data/registries-m16';
import { M16 } from '../../src/missions/data/m16-oriskany';
import { UNRELEASED_MISSIONS } from '../../src/missions/data/unreleased';
import { captionDurationMs } from '../../src/missions/captions';
import { gradeMission, type MissionStats } from '../../src/missions/grading';
import { MissionRuntime } from '../../src/missions/runtime';
import type { MissionEvent } from '../../src/missions/runtime-api';
import type { Action, Condition, MissionDef } from '../../src/missions/schema';
import { collectScript, validateMission, visibleText } from '../../src/missions/validate';
import { FakeHost } from './fixtures/fake-mission-host';

const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;
const lines = Object.values(M16.dialogue).flat();
const allText = visibleText(M16).map(([t]) => t);
const shotSeconds = (id: string): number =>
  M16.cutscenes.find((c) => c.id === id)!.shots.reduce((sum, s) => sum + s.seconds, 0);
const captionSeconds = (id: string): number =>
  M16.dialogue[id]!.reduce((sum, line) => sum + captionDurationMs(line) / 1000, 0);
const trigger = (id: string) => M16.triggers.find((t) => t.id === id)!;
const kinds = (list: Action[]): string[] => list.map((a) => a.do);
const NATIVE_NAMED = ['han-yerry', 'tyonajanegen', 'old-smoke', 'cornplanter'];

describe('M16 Oriskany (mission data)', () => {
  const result = validateMission(M16, M16_REGISTRIES);

  it('has no validator errors and no warnings', () => {
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('matches the script numbers', () => {
    expect(M16.id).toBe('a5-oriskany');
    expect(M16.order).toBe(16);
    expect(M16.act).toBe(5);
    expect(M16.targetMinutes).toEqual([12, 15]);
    expect(M16.stages).toBeUndefined();
    expect(M16.segments!.map((s) => s.id)).toEqual(['seg-oneida-sweep', 'seg-oneida-word']);
    expect(M16.choices.map((c) => c.id)).toEqual(['n-signal', 'n-scouts', 'n-volley', 'n-hand']);
    expect(M16.choices.map((c) => c.options.length)).toEqual([3, 3, 3, 3]);
    expect(M16.outcomes.map((o) => [o.id, o.kind])).toEqual([
      ['o-pass-full', 'pass'],
      ['o-pass-late', 'pass'],
      ['o-fail-killed', 'fail'],
      ['o-fail-taken', 'fail'],
      ['o-pass-run', 'pass'],
    ]);
    expect(M16.objectives.filter((o) => o.kind === 'primary')).toHaveLength(4);
    expect(M16.objectives.filter((o) => o.kind === 'optional')).toHaveLength(3);
    expect(M16.failConditions.map((f) => [f.id, f.outcome])).toEqual([
      ['fc-killed', 'o-fail-killed'],
      ['fc-taken', 'o-fail-taken'],
    ]);
    expect(M16.checkpoints).toHaveLength(8);
    expect(M16.cutscenes.map((c) => c.id)).toEqual(['c-intro', 'c-end', 'c-run']);
    expect(Object.keys(M16.dialogue)).toHaveLength(34);
    expect(lines).toHaveLength(79);
    expect(M16.actors).toHaveLength(9);
    expect(M16.groups).toHaveLength(12);
  });

  it('names the set pack, the crop and the size (S-50)', () => {
    expect(M16.map.pack).toBe('set-03-frontier');
    expect(M16.map.terrain).toBe('set-03-frontier-m1');
    expect(M16.map.sizeMeters).toEqual([1000, 800]);
    expect((M16.map.sizeMeters[0] * M16.map.sizeMeters[1]) / 1e6).toBeCloseTo(0.8, 2);
    expect(M16.date.label).toBe('August 6, 1777, early morning');
  });

  it('plays a Tryon County militiaman and, in two segments, an Oneida role', () => {
    expect(M16.role).toMatchObject({
      sex: 'male',
      side: 'patriot',
      outfit: 'militia-farmer',
      rounds: 15,
    });
    expect(M16.role.camp).toBeUndefined();
    for (const seg of M16.segments!) {
      expect(seg.role).toMatchObject({
        sex: 'choice',
        side: 'native',
        camp: 'against-crown',
        outfit: 'haudenosaunee-trade-cloth',
      });
    }
    expect(M16.segments![0]!.role.title).toBe('An Oneida of Oriska (composite)');
    expect(M16.segments![1]!.role.title).toBe('An Oneida messenger (composite)');
  });

  it('names every Native figure for its nation, with no generic Native id (native-dress-oriskany.md)', () => {
    const byNation = (x: { character: string }) => x.character;
    const figure = (id: string) => [...M16.actors, ...M16.groups].find((x) => x.id === id)!;
    for (const id of ['han-yerry', 'g-oneida', 'g-oneida-scouts'])
      expect(byNation(figure(id)), id).toBe('oneida-man');
    expect(byNation(figure('tyonajanegen'))).toBe('oneida-woman');
    for (const id of ['old-smoke', 'cornplanter', 'g-seneca-1', 'g-seneca-2'])
      expect(byNation(figure(id)), id).toBe('seneca-man');
    for (const id of ['g-mohawk-1', 'g-mohawk-2'])
      expect(byNation(figure(id)), id).toBe('mohawk-man');
    const used = [...M16.actors, ...M16.groups].map((x) => x.character);
    expect(used.some((c) => /^native-/.test(c))).toBe(false);
    for (const c of used.filter((c) => /^(oneida|seneca|mohawk)-/.test(c)))
      expect(M16_REGISTRIES.characters).toContain(c);
    expect(M16_REGISTRIES.outfits).toContain('haudenosaunee-trade-cloth');
    expect(M16_REGISTRIES.outfits).toContain('haudenosaunee-trade-cloth-f');
  });

  it('is registered for tests and the pending list, not exported to the app (ADR 0014)', () => {
    expect(UNRELEASED_MISSIONS.map((m) => m.id)).toContain('a5-oriskany');
    const exported = Object.values(indexExports).filter(
      (x): x is MissionDef => typeof x === 'object' && x !== null && 'historyNotes' in x,
    );
    expect(exported.map((m) => m.id)).not.toContain(M16.id);
  });

  it('adds its sound names beside the slice lists and never inside them, with none for Native music', () => {
    for (const id of M16_SOUNDS) expect(SLICE_SOUNDS as readonly string[]).not.toContain(id);
    for (const id of [
      'snd-thunder',
      'snd-rain-loop',
      'snd-wagons',
      'snd-creek',
      'snd-melee-close',
      'snd-musket-ragged',
      'snd-wounded-calls',
    ])
      expect(M16_REGISTRIES.sounds).toContain(id);
    const played = [
      ...collectScript(M16).actions.flatMap(([a]) => (a.do === 'playSound' ? [a.sound] : [])),
      ...M16.cutscenes.flatMap((c) => (c.cues ?? []).map((q) => q.sound)),
    ];
    expect(played.length).toBeGreaterThan(8);
    // NN 2.3 and 2.4: no whoop, drum, flute or Native music, in the registry or in play.
    for (const id of [...M16_SOUNDS, ...played])
      expect(id).not.toMatch(/whoop|drum|flute|fife|native|chant|war-/);
    // No id for paint, feathers or regalia, in the art registries this mission adds.
    for (const id of [
      ...(M16_REGISTRIES.outfits ?? []),
      ...(M16_REGISTRIES.items ?? []),
      ...(M16_REGISTRIES.characters ?? []),
    ])
      expect(id).not.toMatch(/paint|feather|regalia|headdress|warbonnet|war-/);
  });

  describe('weather, time and the alertness ladder', () => {
    const envs = collectScript(M16).actions.flatMap(([a]) =>
      a.do === 'setEnvironment' ? [a] : [],
    );

    it('starts on a clear summer morning and ends on an overcast afternoon', () => {
      expect(M16.environment).toEqual({ startHour: 8.5, weather: 'clear', season: 'summer' });
      expect(M16.environment.timeScale).toBeUndefined();
      expect(trigger('tr-end-fight').do).toContainEqual({
        do: 'setEnvironment',
        hour: 15.8,
        weather: 'overcast',
        transitionSeconds: 20,
      });
    });

    it('moves the weather through overcast, storm, rain and overcast again', () => {
      expect(envs.flatMap((e) => (e.weather ? [e.weather] : []))).toEqual([
        'overcast',
        'storm',
        'rain',
        'overcast',
        'overcast',
      ]);
    });

    it('holds fire in the storm (alertness 1) and raises it to 3 at the ambush and the circle', () => {
      const level = (id: string) => {
        const a = trigger(id).do.find((x) => x.do === 'setAlertness');
        return a && a.do === 'setAlertness' ? a.level : undefined;
      };
      expect(level('tr-start')).toBe(0);
      expect(level('tr-ambush')).toBe(3);
      expect(level('tr-storm')).toBe(1);
      expect(level('tr-circle')).toBe(3);
      expect(level('tr-end-fight')).toBe(0);
    });

    it('has no wet-powder rule: the sources say only that the storm halted the fight', () => {
      expect(JSON.stringify(M16.triggers)).not.toMatch(/misfire|wet/i);
    });
  });

  describe('objectives and fail conditions', () => {
    it('ends the mission at the right place for every outcome', () => {
      const { actions } = collectScript(M16);
      const ended = actions.flatMap(([a]) => (a.do === 'endMission' ? [a.outcome] : []));
      expect(new Set(ended)).toEqual(new Set(['o-pass-full', 'o-pass-late', 'o-pass-run']));
      expect(trigger('tr-close').when).toEqual({
        kind: 'all',
        of: [
          { kind: 'dialogueDone', dialogue: 'd-end' },
          { kind: 'not', of: { kind: 'flag', flag: 'broke' } },
        ],
      });
      expect(trigger('tr-close-late').do).toContainEqual({
        do: 'endMission',
        outcome: 'o-pass-late',
      });
      expect(M16.outcomes.find((o) => o.id === 'o-pass-late')!.gradeCap).toBe('C');
      expect(M16.outcomes.filter((o) => o.gradeCap !== undefined)).toHaveLength(2);
    });

    it('fails the taken outcome only after breaking and not rejoining in time', () => {
      const taken = M16.failConditions.find((f) => f.id === 'fc-taken')!;
      const text = JSON.stringify(taken.when);
      expect(text).toContain('"broke"');
      expect(text).toContain('t-rejoin');
      expect(text).toContain('z-circle');
      expect(trigger('tr-rejoin').do).toEqual([{ do: 'cancelTimer', timer: 't-rejoin' }]);
      expect(M16.failConditions.find((f) => f.id === 'fc-taken')!.message).toContain(
        'do not record what happened to them',
      );
    });

    it('switches on every objective a trigger can complete, so none is read while hidden', () => {
      const { actions } = collectScript(M16);
      const on = new Set(
        actions.flatMap(([a]) =>
          a.do === 'setObjective' && a.state === 'active' ? [a.objective] : [],
        ),
      );
      for (const o of M16.objectives)
        expect(o.initiallyActive === true || on.has(o.id), o.id).toBe(true);
      expect(M16.objectives.filter((o) => o.initiallyActive).map((o) => o.id)).toEqual(['o-hill']);
    });

    it('fails o-scout by the wagons option and o-hold by falling back or breaking', () => {
      const wagons = M16.choices[1]!.options.find((o) => o.id === 'wagons')!;
      expect(wagons.do).toContainEqual({
        do: 'setObjective',
        objective: 'o-scout',
        state: 'failed',
      });
      const hold = M16.objectives.find((o) => o.id === 'o-hold')!;
      expect(JSON.stringify(hold.failWhen)).toContain('fell-back');
      expect(JSON.stringify(hold.failWhen)).toContain('broke');
    });

    it('carries Herkimer and the wounded neighbor with the E-08c pairs', () => {
      const lift = trigger('tr-herkimer').do;
      expect(lift).toContainEqual({
        do: 'pair',
        kind: 'carry',
        actor: 'herkimer',
        with: ['player', 'officer-company'],
      });
      expect(trigger('tr-wounded').do).toContainEqual({
        do: 'pair',
        kind: 'assist',
        actor: 'neighbour-1',
        with: ['player'],
      });
      expect(M16.objectives.find((o) => o.id === 'o-herkimer')!.onComplete).toContainEqual({
        do: 'unpair',
        actor: 'herkimer',
      });
    });

    it('sets every flag a condition reads', () => {
      const { actions, conditions } = collectScript(M16);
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
    it('marks the historical option where the record has one', () => {
      expect(
        M16.choices.map((c) => c.options.filter((o) => o.historical).map((o) => o.id)),
      ).toEqual([['march'], ['ahead'], ['run'], ['stand']]);
    });

    it('carries the script weights, with hesitation never better than neutral', () => {
      expect(M16.choices.map((c) => c.options.map((o) => o.gradeWeight))).toEqual([
        [0, 0, 1],
        [0, 1, -0.75],
        [1, 0, 0],
        [1, 0, -0.75],
      ]);
      expect(M16.choices.map((c) => c.hesitate.gradeWeight)).toEqual([0, 0, -0.25, -0.25]);
      for (const node of M16.choices)
        for (const o of node.options) expect(o.label.length).toBeLessThanOrEqual(60);
    });

    it('sets the node flag on every option and every hesitate result', () => {
      const flags = ['n1-done', 'n4-done', 'n2-done', 'n3-done'];
      M16.choices.forEach((node, i) => {
        const set = (list: Action[]) =>
          list.some((a) => a.do === 'setFlag' && a.flag === flags[i] && a.value === true);
        for (const o of node.options) expect(set(o.do), `${node.id}.${o.id}`).toBe(true);
        expect(set(node.hesitate.do), `${node.id} hesitate`).toBe(true);
        expect(node.hesitate.summary.length).toBeGreaterThan(0);
        for (const o of node.options) expect(o.summary.length).toBeGreaterThan(0);
      });
    });

    it('makes the flight up the road a historical pass: dark, capped at C, ends in a cutscene', () => {
      const run = M16.choices[2]!.options.find((o) => o.id === 'run')!;
      expect(run.tone).toBe('dark');
      expect(run.gradeWeight).toBe(0);
      expect(run.do).toContainEqual({ do: 'cutscene', cutscene: 'c-run' });
      expect(run.historical).toBe(true);
      expect(run.do).toContainEqual({ do: 'endMission', outcome: 'o-pass-run' });
      expect(M16.outcomes.find((o) => o.id === 'o-pass-run')!.gradeCap).toBe('C');
      for (const node of M16.choices.filter((c) => c.id !== 'n-volley'))
        for (const o of node.options) expect(o.do.some((a) => a.do === 'endMission')).toBe(false);
      // The flight carries no verdict word for anyone.
      expect(allText.join('\n')).not.toMatch(/\bcoward/i);
    });

    it('lets no first-node choice change what comes next: every option ends in the same march', () => {
      for (const o of M16.choices[0]!.options)
        expect(o.do).toContainEqual({
          do: 'setFlag',
          flag: 'n1-done',
          value: true,
        });
      expect(trigger('tr-to-sweep').when).toEqual({ kind: 'timerElapsed', timer: 't-n1' });
    });
  });

  describe('captions', () => {
    it('speaks only through the cast, the player and the narrator, with a tone on every line', () => {
      const ids = new Set(M16.actors.map((a) => a.id));
      for (const line of lines) {
        expect(line.tone, line.text).toBeDefined();
        if (line.speaker !== 'narrator' && line.speaker !== 'player')
          expect(ids.has(line.speaker), line.speaker).toBe(true);
      }
      expect(lines.filter((x) => x.to !== undefined).length).toBeGreaterThan(25);
    });

    it('gives no Native person a spoken line', () => {
      const natives = new Set([
        ...M16.actors.filter((a) => a.side === 'native').map((a) => a.id),
        ...M16.groups.filter((g) => g.side === 'native').map((g) => g.id),
        ...NATIVE_NAMED,
      ]);
      expect(lines.filter((x) => natives.has(x.speaker))).toEqual([]);
      // Nor are the two Oneida role characters made to speak: the player never speaks here.
      expect(lines.filter((x) => x.speaker === 'player')).toEqual([]);
    });

    it('gives shouted lines a delivery', () => {
      const shout = lines.filter((x) => x.delivery === 'shout').map((x) => x.text);
      expect(shout).toContain('Ambush! Down! Get behind something!');
      expect(shout).toContain('The general is hit! Herkimer is down!');
      expect(shout).toContain('Those are not our men! Hold the edge of the circle!');
      expect(shout.length).toBeGreaterThanOrEqual(7);
    });

    it('attests the recorded words to sources on the card and gives Herkimer no attested line', () => {
      const sourceUrls = new Set(M16.historyNotes.sources.map((s) => s.url));
      const attested = lines.filter((x) => x.attested);
      for (const line of attested) expect(sourceUrls.has(line.attested!.url), line.text).toBe(true);
      const quoted = attested.map((x) => x.text).join('\n');
      for (const q of [
        'many Oneida Warriors had decided to show their support for the Colonial Army as independents.',
        'The Oneidas chose the colonists.',
        'with fidelity, effectiveness, and at terrible cost.',
        'detected no enemy.',
        'so sudden and rapid',
        'the enemy had not time to form.',
        'without the loss of a single man.',
      ])
        expect(quoted, q).toContain(q);
      expect(attested).toHaveLength(7);
      expect(lines.filter((x) => x.speaker === 'herkimer' && x.attested)).toEqual([]);
    });

    it('keeps out the lines the script keeps out', () => {
      const text = allText.join('\n');
      expect(text).not.toMatch(/Beast/);
      expect(text).not.toMatch(/\bcoward/i);
      expect(text).not.toMatch(/scalp/i);
      // Han Yerry's kill count appears only in the limits, as a count the game does not print.
      const nine = visibleText(M16).filter(([t]) => /killed nine/.test(t));
      expect(nine.map(([, p]) => p)).toEqual(['historyNotes.limits[12]']);
      // The coat ruse, the pipe and the council fire are not told as fact in a caption.
      for (const line of lines) expect(line.text).not.toMatch(/pipe\b|council fire/i);
      // "Tory" appears once, in the junior officer's attributed insult.
      const tory = Object.entries(M16.dialogue).flatMap(([k, ls]) =>
        ls.flatMap((x, i) => (/\bTory\b/.test(x.text) ? [`${k}[${i}]`] : [])),
      );
      expect(tory).toEqual(['d-camp[1]', 'd-n1-wait[0]']);
    });

    it('keeps every cutscene dialogue inside its shots and every cue inside its cutscene', () => {
      for (const c of M16.cutscenes) {
        if (c.dialogue)
          expect(captionSeconds(c.dialogue), c.id).toBeLessThanOrEqual(shotSeconds(c.id));
        for (const q of c.cues ?? []) expect(q.at).toBeLessThan(shotSeconds(c.id));
      }
      expect(M16.intro.seconds).toBe(50);
      expect(shotSeconds('c-intro')).toBe(50);
      expect(shotSeconds('c-end')).toBe(56);
      expect(shotSeconds('c-run')).toBe(10);
      expect(captionSeconds('d-close')).toBeGreaterThan(54);
    });

    it('fits the beat table: the main path of captions is about six minutes', () => {
      const main = [
        'd-intro',
        'd-camp',
        'd-s1',
        'd-sweep-4',
        'd-ravine',
        'd-ambush',
        'd-fight1',
        'd-storm',
        'd-circle',
        'd-ruse',
        'd-s2a',
        'd-s2b',
        'd-end',
        'd-close',
      ].reduce((sum, id) => sum + captionSeconds(id), 0);
      expect(main).toBeGreaterThan(330);
      expect(main).toBeLessThan(400);
    });
  });

  describe('Native content (ADR 0022, tier A)', () => {
    const natives = [...M16.actors, ...M16.groups].filter((x) => x.side === 'native');

    it('gives every Native actor, group and role a camp, and no one else', () => {
      expect(natives.length).toBe(10);
      for (const n of natives) expect(n.camp, n.id).toBeDefined();
      for (const x of [...M16.actors, ...M16.groups].filter((y) => y.side !== 'native'))
        expect(x.camp, x.id).toBeUndefined();
      const camps = (ids: string[]) => ids.map((id) => natives.find((n) => n.id === id)!.camp);
      expect(camps(['g-oneida', 'g-oneida-scouts', 'han-yerry', 'tyonajanegen'])).toEqual([
        'against-crown',
        'against-crown',
        'against-crown',
        'against-crown',
      ]);
      expect(
        camps(['g-seneca-1', 'g-seneca-2', 'g-mohawk-1', 'g-mohawk-2', 'old-smoke', 'cornplanter']),
      ).toEqual(['crown', 'crown', 'crown', 'crown', 'crown', 'crown']);
    });

    it('tunes every Native group exactly like a militia group (same class, range and break point)', () => {
      const tuned = M16.groups.filter((g) => g.side === 'native' && g.npc);
      expect(tuned.map((g) => g.id).sort()).toEqual(
        ['g-mohawk-1', 'g-mohawk-2', 'g-oneida', 'g-seneca-1', 'g-seneca-2'].sort(),
      );
      for (const g of tuned)
        expect(g.npc, g.id).toEqual({ troop: 'militia', fireAt: 40, breakAt: 0.5 });
      for (const id of ['old-smoke', 'cornplanter'])
        expect(M16.actors.find((a) => a.id === id)!.npc).toEqual({
          troop: 'militia',
          fireAt: 40,
          breakAt: 0.5,
        });
      // The scouting party is placed with no enemy and no fight tuning.
      expect(M16.groups.find((g) => g.id === 'g-oneida-scouts')!.npc).toBeUndefined();
    });

    it('shows Old Smoke and Cornplanter as named figures with no line, no deed and no casualty', () => {
      for (const id of ['old-smoke', 'cornplanter']) {
        const a = M16.actors.find((x) => x.id === id)!;
        expect(a.camp).toBe('crown');
        expect(a.essential).toBe(true);
        expect(a.initial).toBe(false);
        expect(a.behavior.startsWith('ambush-from-cover')).toBe(true);
        expect(a.mount).toBeUndefined();
        expect(trigger('tr-ambush').do).toContainEqual({ do: 'spawnActor', actor: id });
        expect(lines.filter((x) => x.speaker === id || x.to === id)).toEqual([]);
        const touches = collectScript(M16).actions.filter(
          ([act]) => 'target' in act && act.target === id && act.do !== 'setBehavior',
        );
        expect(touches, id).toEqual([]);
      }
      // No objective, cutscene or choice names either man.
      const text = JSON.stringify([M16.objectives, M16.choices, M16.cutscenes]);
      expect(text).not.toMatch(/old-smoke|cornplanter|Old Smoke|Cornplanter/);
    });

    it('casts Han Yerry and Tyonajanegen with the documented acts and no more', () => {
      for (const id of ['han-yerry', 'tyonajanegen']) {
        const a = M16.actors.find((x) => x.id === id)!;
        expect(a.essential, id).toBe(true);
        expect(a.initial, id).toBe(false);
        expect(trigger('tr-storm').do).toContainEqual({ do: 'spawnActor', actor: id });
      }
      const circle = trigger('tr-circle').do;
      expect(circle).toContainEqual({ do: 'casualty', target: 'han-yerry', state: 'wounded' });
      // The wrist is the one wound; nobody is killed and nothing is scripted for Tyonajanegen.
      const cas = collectScript(M16).actions.flatMap(([a]) => (a.do === 'casualty' ? [a] : []));
      expect(
        cas.filter((a) => NATIVE_NAMED.includes(a.target)).map((a) => `${a.target}:${a.state}`),
      ).toEqual(['han-yerry:wounded']);
      const hy = lines.filter((x) => /Han Yerry/.test(x.text));
      expect(hy).toHaveLength(1);
      expect(hy[0]!.text).toContain('shot through the right wrist');
    });

    it('places both Haudenosaunee sides on one map with the same scripted losses', () => {
      const cas = collectScript(M16).actions.flatMap(([a]) => (a.do === 'casualty' ? [a] : []));
      const byGroup = (id: string) =>
        cas.filter((a) => a.target === id).map((a) => `${a.state}${a.count}`);
      // Loss falls on the Oneida, the Seneca, the Mohawk, the Loyalists and the militia alike.
      expect(byGroup('g-oneida')).toEqual(['dead2', 'wounded2']);
      expect(byGroup('g-seneca-1')).toEqual(['dead2', 'wounded2']);
      expect(byGroup('g-seneca-2')).toEqual(['wounded2']);
      expect(byGroup('g-mohawk-1')).toEqual(['dead1', 'wounded2']);
      expect(byGroup('g-loyalists')).toEqual(['dead1', 'wounded2']);
      expect(byGroup('g-column')).toEqual(['dead5', 'wounded4']);
      // Each side of the pocket holds a Seneca and a Mohawk group.
      const at = (id: string) => M16.groups.find((g) => g.id === id)!.spawn.position;
      expect(at('g-seneca-1').z).toBeLessThan(0);
      expect(at('g-mohawk-1').z).toBeGreaterThan(0);
      expect(at('g-seneca-2').z).toBeGreaterThan(0);
      expect(at('g-mohawk-2').z).toBeLessThan(0);
    });

    it('places no enemy in either Oneida segment', () => {
      const spawned = (id: string) =>
        trigger(id).do.flatMap((a) => (a.do === 'spawnGroup' ? [a.group] : []));
      expect(spawned('tr-to-sweep')).toEqual(['g-oneida-scouts']);
      expect(spawned('tr-to-word')).toEqual([]);
      expect(trigger('tr-to-word').do[0]).toEqual({ do: 'switchRole', segment: 'seg-oneida-word' });
      expect(trigger('tr-end-fight').do[0]).toEqual({ do: 'switchRole', segment: 'main' });
    });

    it('uses the ring circle, hidden actors and a held fire for the ruse (E-21b)', () => {
      const ring = M16.groups.find((g) => g.id === 'g-circle')!;
      expect(ring.formation).toBe('ring');
      expect(ring.count).toBeGreaterThanOrEqual(3);
      expect(ring.initial).toBe(false);
      const ruse = trigger('tr-ruse').do;
      expect(ruse).toContainEqual({ do: 'holdFire', target: 'g-turncoats', on: true });
      expect(trigger('tr-ruse-fail').do).toContainEqual({
        do: 'holdFire',
        target: 'g-turncoats',
        on: false,
      });
    });

    it('uses no period slur, no self-name, no claim of review and no regalia word in player text', () => {
      const text = allText.join('\n');
      expect(text).not.toMatch(
        /\b(savages?|braves?|warpath|whoops?|Tory Indians|Indian Tories)\b/i,
      );
      expect(text).not.toMatch(/\b(the Indians|Indians)\b/);
      // "Indian" only inside the Oneida Indian Nation's name.
      expect(text.replace(/Oneida Indian Nation/g, '')).not.toMatch(/\bIndian\b/);
      for (const selfName of [
        "Kanien'kehá:ka",
        'Onayotekaono',
        "Onyota'a:ka",
        'Onundagaono',
        'Guyohkohnyoh',
        'Onondowahgah',
        'Skaruhreh',
      ])
        expect(text).not.toContain(selfName);
      expect(text).not.toMatch(
        /\b(reviewed|approved|endorsed|consulted|in partnership|with the help of)\b/i,
      );
      // Only the Dress limit names paint, feathers or regalia, and only to say the game uses none.
      const regalia = visibleText(M16).filter(([t]) =>
        /\b(war paint|feathers?|headdress|regalia)\b/i.test(t),
      );
      expect(regalia.map(([, p]) => p)).toEqual(['historyNotes.limits[21]']);
      expect(regalia[0]![0]).toContain('None of them wears paint, feathers or regalia');
      // Sources and nation sites are listed as the nations' own only where they are.
      for (const s of M16.historyNotes.sources) expect(s.url).toMatch(/^https:\/\//);
    });

    it('names each present-day nation in the closing line and the card, with the nation-run sources', () => {
      const nations = [
        'Oneida Indian Nation',
        'Oneida Nation of Wisconsin',
        'Seneca Nation',
        'Cayuga Nation',
        'Onondaga Nation',
        'Saint Regis Mohawk Tribe',
        'Mohawk Council of Kahnawà:ke',
        'Six Nations of the Grand River',
        'Tuscarora Nation',
      ];
      for (const n of nations) {
        expect(
          M16.dialogue['d-close']!.slice(4)
            .map((x) => x.text)
            .join(' '),
          n,
        ).toContain(n);
        expect(M16.historyNotes.whatHappened, n).toContain(n);
      }
      const urls = M16.historyNotes.sources.map((s) => s.url);
      for (const u of [
        'https://www.sni.org',
        'https://www.cayuganation-nsn.gov',
        'https://www.srmt-nsn.gov',
        'https://www.kahnawake.com',
        'https://www.sixnations.ca',
        'https://tuscaroranation.org',
      ])
        expect(urls).toContain(u);
    });

    it('gives the differing accounts', () => {
      const limits = M16.historyNotes.limits!.join('\n');
      expect(limits).toContain('nearly 50 percent');
      expect(limits).toContain('Oneidas and Tuscaroras fought on the Patriot side');
      expect(limits).toContain('no one claimed Brant was in an important position of command');
      expect(limits).toContain('The accounts differ in their details');
      expect(limits).toContain('guess');
    });
  });

  describe('people and conduct (script 9)', () => {
    it('shows no prisoner, no wounded man and no captive as a target: no choice carries a casualty', () => {
      for (const node of M16.choices)
        for (const o of node.options) expect(kinds(o.do)).not.toContain('casualty');
      expect(M16.failConditions.find((f) => f.id === 'fc-taken')!.message).not.toMatch(
        /torture|scalp|killed/i,
      );
    });

    it('keeps the named wounded and officers essential, with only the two neighbors counting as a loss', () => {
      for (const id of ['herkimer', 'officer-company', 'officer-junior'])
        expect(M16.actors.find((a) => a.id === id)!.essential, id).toBe(true);
      expect(M16.actors.filter((a) => a.countsAsLoss).map((a) => a.id)).toEqual([
        'neighbour-1',
        'neighbour-pair',
      ]);
      expect(M16.groups.filter((g) => g.countsAsLoss)).toEqual([]);
    });

    it('speaks Herkimer only the lines the sources support, and gives him no mount', () => {
      const h = lines.filter((x) => x.speaker === 'herkimer').map((x) => x.text);
      expect(h).toEqual([
        'I was told to move when the three guns sound.',
        'Set my saddle against that tree, and sit me on it.',
        'Fight in pairs. One fires while the other loads.',
        'I will face the enemy.',
      ]);
      // A mount killed under its rider is not built; the narrator tells the horse.
      expect(M16.actors.find((a) => a.id === 'herkimer')!.mount).toBeUndefined();
      expect(M16.dialogue['d-fight1']![1]!.text).toContain('his horse is killed');
    });

    it('names the militia and the Loyalists without mockery, and keeps the nine nations first', () => {
      const text = allText.join('\n');
      expect(text).not.toMatch(/\b(buffoon|clown|fool|sot|traitor)\b/i);
      expect(text).toContain('German-speaking farmers');
    });
  });

  it('grades the script worked examples (section 7.2)', () => {
    const base: MissionStats = {
      primaryTotal: 4,
      primaryDone: 4,
      optionalTotal: 3,
      optionalDone: 0,
      elapsedSeconds: 700,
      shotsFired: 0,
      shotsHit: 0,
      detections: 0,
      losses: 0,
      choiceWeights: [],
    };
    const run = (s: Partial<MissionStats>, cap?: 'C') =>
      gradeMission(M16.grading, { ...base, ...s }, cap);
    expect(M16.grading.metrics.map((m) => [m.metric, m.weight])).toEqual([
      ['objectives', 30],
      ['optional', 25],
      ['choices', 25],
      ['casualties', 20],
    ]);
    expect(M16.grading.metrics.find((m) => m.metric === 'casualties')).toMatchObject({
      maxLosses: 2,
    });
    expect(M16.grading.thresholds).toEqual({ S: 90, A: 75, B: 58, C: 40 });
    expect(run({ optionalDone: 3, choiceWeights: [1, 1, 1, 1] })).toEqual({
      score: 100,
      grade: 'S',
    });
    expect(run({ optionalDone: 2, choiceWeights: [0, 0, 1, 1] }).grade).toBe('A');
    expect(run({ optionalDone: 1, losses: 1, choiceWeights: [0, 0, 0, 1] }).grade).toBe('B');
    expect(run({ primaryDone: 3, optionalDone: 2, choiceWeights: [1, 0, 1, 0] }).grade).toBe('A');
    expect(run({ primaryDone: 3, optionalDone: 1, choiceWeights: [0, -0.75, 1, 1] }).grade).toBe(
      'B',
    );
    expect(run({ primaryDone: 3, optionalDone: 1, choiceWeights: [1, 0, 1, -0.75] }).grade).toBe(
      'B',
    );
    // The late rejoin caps the same run at C.
    expect(
      run({ primaryDone: 3, optionalDone: 1, choiceWeights: [1, 0, 1, -0.75] }, 'C').grade,
    ).toBe('C');
    expect(
      run({
        primaryDone: 3,
        optionalDone: 0,
        losses: 2,
        choiceWeights: [0, 0, -0.25, -0.25],
      }).grade,
    ).toBe('D');
  });

  it('keeps the History Notes card within 200 words, with limits and https sources', () => {
    const n = M16.historyNotes;
    expect(
      words(n.whatHappened) + n.dramatized.reduce((sum, s) => sum + words(s), 0),
    ).toBeLessThanOrEqual(200);
    expect(n.dramatized).toHaveLength(3);
    expect(n.limits).toHaveLength(26);
    expect(n.sources).toHaveLength(27);
    for (const s of n.sources) expect(s.url).toMatch(/^https:\/\//);
    expect(new Set(n.sources.map((s) => s.url)).size).toBe(n.sources.length);
    expect(n.sources.some((s) => /wikipedia/i.test(s.url))).toBe(false);
    expect(n.whatHappened).toContain('Haudenosaunee fought Haudenosaunee.');
    expect(n.whatHappened).toContain('About half the militia were killed, wounded or captured.');
    // Every nation-run source says whose own page it is.
    for (const s of n.sources.filter((x) =>
      /oneidaindiannation|oneida-nsn|onondaganation|sni\.org|cayuganation|srmt-nsn|kahnawake|sixnations|tuscaroranation/.test(
        x.url,
      ),
    ))
      expect(s.title, s.url).toMatch(/own (page|publication|site)/);
  });

  describe('plays through the mission runtime (fake host)', () => {
    const DT = 1 / 20;
    function begin() {
      const host = new FakeHost({ auto: true });
      const rt = new MissionRuntime(M16, { world: host.world, ui: host.ui });
      rt.start();
      const wait = (seconds: number) => {
        for (let i = 0; i < seconds / DT; i++) rt.tick(DT);
      };
      const send = (...events: MissionEvent[]) => {
        for (const e of events) rt.push(e);
        rt.tick(DT);
      };
      const choose = (node: string, option: string | null) => {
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
      /** Plays from the camp to the circle's choice with the given answers. */
      const toCircle = (n1: string, n4: string, n2: string) => {
        wait(2);
        choose('n-signal', n1);
        wait(8);
        choose('n-scouts', n4);
        if (n4 === 'wagons') wait(14);
        else {
          send(use('m-look-1'));
          send(use('m-look-2'));
          send(use('m-look-3'));
          wait(6);
          if (n4 === 'report') send(enter('z-report'));
          wait(2);
        }
        send(enter('z-lip'));
        send(enter('z-creek'));
        wait(13);
        choose('n-volley', n2);
        wait(5);
      };
      return { host, rt, wait, send, choose, enter, use, toCircle };
    }

    it('reaches the hillside, the circle and the pass with the best answers', () => {
      const t = begin();
      t.toCircle('scouts', 'report', 'cover');
      expect(t.rt.flag('hit')).toBe(true);
      t.send(t.use('herkimer'), t.use('neighbour-1'));
      t.send(t.enter('z-hill'));
      t.send(t.enter('z-tree', 'herkimer'));
      t.send(t.enter('z-hill', 'neighbour-1'));
      t.wait(41);
      expect(t.rt.flag('storm-on')).toBe(true);
      t.wait(46);
      expect(t.rt.flag('circle-live')).toBe(true);
      t.wait(41);
      expect(t.rt.flag('ruse-live')).toBe(true);
      t.wait(15);
      t.choose('n-hand', 'stand');
      t.wait(6);
      expect(t.rt.flag('word-go')).toBe(true);
      t.send(t.enter('z-fort-edge'));
      t.wait(30);
      expect(t.rt.flag('fight-over')).toBe(true);
      t.wait(60);
      const r = t.rt.result;
      expect(r?.outcome).toBe('o-pass-full');
      expect(r?.grade).toBe('S');
      expect(
        t.host.calls.filter((c) => c.startsWith('switchRole')).map((c) => c.split(' ')[1]),
      ).toEqual(['seg-oneida-sweep', 'main', 'seg-oneida-word', 'main']);
      // The ring, the hidden figures and the held fire all reach the world.
      expect(t.host.calls).toContain('spawnGroup g-circle');
      expect(t.host.calls.some((c) => /old-smoke/.test(c) && /retreat/.test(c))).toBe(true);
    });

    it('ends in the capped pass when the player breaks and rejoins the circle', () => {
      const t = begin();
      t.toCircle('march', 'ahead', 'line');
      t.send(t.enter('z-hill'));
      t.wait(41 + 46 + 41 + 15);
      t.choose('n-hand', 'break');
      t.send(t.enter('z-circle'));
      t.wait(6);
      t.send(t.enter('z-fort-edge'));
      t.wait(100);
      const r = t.rt.result;
      expect(r?.outcome).toBe('o-pass-late');
      expect(['C', 'D']).toContain(r?.grade);
    });

    it('fails taken when the player breaks and stays out of the circle', () => {
      const t = begin();
      t.toCircle('wait', 'ahead', 'line');
      t.wait(41 + 46 + 41 + 15);
      t.choose('n-hand', 'break');
      t.wait(50);
      expect(t.rt.result?.outcome).toBe('o-fail-taken');
      expect(t.rt.result?.failMessage).toContain('do not record');
    });

    it('passes, capped at C, when the player runs up the road', () => {
      const t = begin();
      t.wait(2);
      t.choose('n-signal', null);
      t.wait(8);
      t.choose('n-scouts', null);
      t.send(t.use('m-look-1'));
      t.send(t.use('m-look-2'));
      t.send(t.use('m-look-3'));
      t.wait(8);
      t.send(t.enter('z-lip'));
      t.send(t.enter('z-creek'));
      t.wait(13);
      t.choose('n-volley', 'run');
      t.wait(12);
      expect(t.rt.result?.outcome).toBe('o-pass-run');
      expect(t.rt.result?.kind).toBe('pass');
      expect(['C', 'D']).toContain(t.rt.result?.grade);
    });

    it('fails killed when the player dies, and skips the sweep cleanly with the wagons', () => {
      const t = begin();
      t.toCircle('march', 'wagons', 'cover');
      expect(t.rt.flag('scout-skipped')).toBe(true);
      t.send({ type: 'playerDied' });
      expect(t.rt.result?.outcome).toBe('o-fail-killed');
    });
  });

  it('carries no tool or AI name and no design-document wording in any player-visible text', () => {
    for (const [text, path] of visibleText(M16)) {
      expect(text, path).not.toMatch(/\b(claude|anthropic|opengame)\b/i);
      expect(text, path).not.toMatch(/\bAI\b/);
      expect(text, path).not.toMatch(/`|\bsection \d|\bthe sheet\b|\bsearch summar|\bADR\b/i);
      expect(text, path).not.toMatch(/\bTR\b|\(G\)|\bE-\d\d\b/);
    }
  });
});
