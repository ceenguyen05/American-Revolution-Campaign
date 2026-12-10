import { describe, expect, it } from 'vitest';
import { gradeMission } from '../../src/missions/grading';
import { MissionRuntime, type MissionRuntimeOptions } from '../../src/missions/runtime';
import type { CheckpointData, MissionEvent } from '../../src/missions/runtime-api';
import type { MissionDef } from '../../src/missions/schema';
import { validateMission } from '../../src/missions/validate';
import { FakeHost } from './fixtures/fake-mission-host';
import { sampleMission } from './fixtures/sample-mission';
import { stagedMission } from './fixtures/staged-mission';
import { TIMING_TIMEOUT_MS, bestOf, timeMs } from './helpers/timing';

const DT = 1 / 60;

function setup(
  def: MissionDef = sampleMission(),
  options: { auto?: boolean } & Partial<MissionRuntimeOptions> = {},
) {
  const host = new FakeHost({ auto: options.auto ?? true });
  const checkpoints: CheckpointData[] = [];
  const rt = new MissionRuntime(def, {
    world: host.world,
    ui: host.ui,
    onCheckpoint: (c) => checkpoints.push(c),
    ...options,
  });
  return { host, rt, checkpoints };
}

function ticks(rt: MissionRuntime, n: number): void {
  for (let i = 0; i < n; i++) rt.tick(DT);
}

function send(rt: MissionRuntime, ...events: MissionEvent[]): void {
  for (const e of events) rt.push(e);
  rt.tick(DT);
}

const enter = (zone: string, who = 'player'): MissionEvent => ({ type: 'enterZone', zone, who });
const exit = (zone: string, who = 'player'): MissionEvent => ({ type: 'exitZone', zone, who });

/** Plays the sample from the intro to the end with the given answers. */
function playSample(patrol: string | null, house: string | null | undefined) {
  const s = setup();
  s.rt.start();
  s.rt.tick(DT); // intro cutscene completes (auto)
  send(s.rt, enter('z-road'));
  s.host.choose(patrol);
  s.rt.tick(DT);
  if (house !== undefined) {
    s.host.choose(house);
    s.rt.tick(DT);
  }
  return s;
}

describe('mission runtime: fixtures', () => {
  it('both fixtures validate with zero errors', () => {
    expect(validateMission(sampleMission()).errors).toEqual([]);
    expect(validateMission(stagedMission()).errors).toEqual([]);
  });
});

describe('mission runtime: the sample mission', () => {
  it('plays the intro, the objective, the checkpoint and both choices in order', () => {
    const { host, rt, checkpoints } = setup();
    rt.start();
    expect(host.calls).toEqual([
      'setPlayerRounds 36',
      'setObjective o-reach-road active',
      'showMarker m-road',
      'playCutscene c-intro',
    ]);
    rt.tick(DT);
    const from = host.calls.length;
    send(rt, enter('z-road'));
    expect(host.since(from)).toEqual([
      'setObjective o-reach-road complete',
      'hideMarker m-road',
      'captureWorld',
      'notifyCheckpoint On the road',
      'spawnGroup g-patrol',
      'setChoiceFreeze true',
      'presentChoice ch-patrol 15',
    ]);
    expect(checkpoints.map((c) => c.checkpointId)).toEqual(['cp-road']);
    host.choose('ride');
    rt.tick(DT);
    host.choose('a');
    rt.tick(DT);
    expect(rt.phase).toBe('ended');
    expect(host.outcome?.outcome).toBe('pass');
    expect(host.outcome?.grade).toBe('S');
    expect(host.outcome?.choicesDiscovered).toEqual(['ch-patrol:ride', 'ch-house:a']);
    expect(host.outcome?.choices.map((c) => c.summary)).toEqual([
      'You got through.',
      'The leaders were warned.',
    ]);
    expect(host.freeze).toBe(false);
  });

  const patrolAnswers: Array<string | null> = ['ride', 'wait', null];
  const houseAnswers: Array<string | null> = ['a', 'b', 'c', null];
  for (const patrol of patrolAnswers) {
    for (const house of houseAnswers) {
      it(`branch ${patrol ?? 'hesitate'} / ${house ?? 'hesitate'} ends the same way every run`, () => {
        const a = playSample(patrol, house);
        const b = playSample(patrol, house);
        const expected = house === 'c' ? 'fail-gave-up' : 'pass';
        expect(a.host.outcome?.outcome).toBe(expected);
        expect(a.host.calls).toEqual(b.host.calls);
        expect(a.rt.state()).toEqual(b.rt.state());
        expect(a.host.outcome).toEqual(b.host.outcome);
        expect(a.rt.state().choices).toEqual({ 'ch-patrol': patrol, 'ch-house': house });
        if (patrol === null) expect(a.host.calls).toContain('setAlertness 2');
        if (patrol === 'wait') expect(a.rt.state().timers['t-late']).toBe(60);
        if (expected === 'pass') expect(a.host.outcome?.grade).toBeDefined();
        else expect(a.host.outcome?.grade).toBeUndefined();
      });
    }
  }

  it('the dark option ends in the what-if outcome with no grade', () => {
    const { host, rt } = playSample('inform', undefined);
    expect(rt.phase).toBe('ended');
    expect(host.outcome).toMatchObject({ outcome: 'whatif-traitor', kind: 'whatif' });
    expect(host.outcome?.grade).toBeUndefined();
    expect(host.calls).not.toContain('presentChoice ch-house 15');
  });

  it('grades through grading.ts with the hesitate weights', () => {
    const cases: Array<[string | null, string | null, number, string]> = [
      ['ride', 'b', 94.3, 'S'],
      ['wait', 'b', 87.1, 'A'],
      [null, null, 78.6, 'A'],
    ];
    for (const [patrol, house, score, grade] of cases) {
      const { rt, host } = playSample(patrol, house);
      const stats = rt.missionStats();
      expect(gradeMission(sampleMission().grading, stats)).toEqual({ score, grade });
      expect(host.outcome).toMatchObject({ score, grade });
      // The optional objective was never shown, so it is not counted.
      expect(stats).toMatchObject({ primaryTotal: 1, primaryDone: 1, optionalTotal: 0 });
    }
  });

  it('an unknown option id is treated as hesitate', () => {
    const { host, rt } = playSample('nonsense', null);
    expect(rt.state().choices['ch-patrol']).toBeNull();
    expect(host.calls).toContain('setAlertness 2');
    expect(rt.recentLog().some((e) => e.kind === 'warn' && e.text.includes('nonsense'))).toBe(true);
  });

  it('uses the Settings timer, a per-node override and no timer', () => {
    const def = sampleMission();
    def.choices[1]!.timerSeconds = 8;
    const { host, rt } = setup(def, { choiceTimerSeconds: null });
    rt.start({ skipIntro: true });
    send(rt, enter('z-road'));
    expect(host.choiceOpen).toMatchObject({ node: 'ch-patrol', timer: null });
    host.choose('ride');
    rt.tick(DT);
    expect(host.choiceOpen).toMatchObject({ node: 'ch-house', timer: 8 });
  });
});

describe('mission runtime: clock, triggers and timers', () => {
  function timerMission(): MissionDef {
    const m = sampleMission();
    m.triggers.push(
      {
        id: 'tr-t',
        when: { kind: 'objective', objective: 'o-reach-road', state: 'active' },
        do: [{ do: 'startTimer', timer: 't-x', seconds: 2 }],
      },
      {
        id: 'tr-x',
        when: { kind: 'timerElapsed', timer: 't-x' },
        do: [{ do: 'setFlag', flag: 'x-done', value: true }],
      },
    );
    return m;
  }

  it('evaluates triggers from the first tick when the intro is skipped', () => {
    const { rt } = setup(timerMission());
    rt.start({ skipIntro: true });
    rt.tick(DT);
    expect(rt.state().firedTriggers).toEqual(['tr-t']);
    expect(rt.state().timers['t-x']).toBe(2);
  });

  it('runs timers on the mission clock only', () => {
    const { rt } = setup(timerMission());
    rt.start({ skipIntro: true });
    ticks(rt, 120);
    expect(rt.state().flags['x-done']).toBeUndefined();
    rt.tick(DT);
    expect(rt.state().flags['x-done']).toBe(true);
    expect(rt.state().timers['t-x']).toBe(0);
    expect(rt.elapsedSeconds).toBeCloseTo(121 / 60, 9);
  });

  it('stops the clock and timers while a choice is open', () => {
    const { rt, host } = setup(timerMission());
    rt.start({ skipIntro: true });
    ticks(rt, 30);
    send(rt, enter('z-road'));
    expect(rt.openChoice).toBe('ch-patrol');
    const before = rt.state();
    ticks(rt, 600);
    expect(rt.clockRunning).toBe(false);
    expect(rt.state().elapsedSeconds).toBe(before.elapsedSeconds);
    expect(rt.state().timers).toEqual(before.timers);
    host.choose('inform');
    rt.tick(DT);
    expect(rt.phase).toBe('ended');
  });

  it('holds the clock and all conditions while the intro cutscene plays', () => {
    const { rt, host } = setup(timerMission(), { auto: false });
    rt.start();
    rt.push(enter('z-road'));
    ticks(rt, 300);
    expect(rt.elapsedSeconds).toBe(0);
    expect(rt.state().firedTriggers).toEqual([]);
    expect(rt.state().objectives['o-reach-road']).toBe('active');
    host.complete('cutscene');
    rt.tick(DT);
    // The step that ends the cutscene began on hold, and the choice it opens stops the clock.
    expect(rt.elapsedSeconds).toBe(0);
    // Objectives are evaluated before triggers, so tr-t (objective active) never sees it.
    expect(rt.state().objectives['o-reach-road']).toBe('complete');
    expect(rt.state().firedTriggers).toEqual([]);
    expect(rt.openChoice).toBe('ch-patrol');
  });

  it('a cutscene action blocks the rest of its list', () => {
    const def = sampleMission();
    def.triggers.push({
      id: 'tr-cut',
      when: { kind: 'interact', target: 'friend' },
      do: [
        { do: 'cutscene', cutscene: 'c-intro' },
        { do: 'setFlag', flag: 'after-cut', value: true },
      ],
    });
    const { rt, host } = setup(def, { auto: false });
    rt.start({ skipIntro: true });
    send(rt, { type: 'interact', target: 'friend' });
    ticks(rt, 10);
    expect(rt.state().flags['after-cut']).toBeUndefined();
    expect(rt.state().script.threads).toHaveLength(1);
    host.complete('cutscene');
    rt.tick(DT);
    expect(rt.state().flags['after-cut']).toBe(true);
    expect(rt.state().script.threads).toHaveLength(0);
  });

  it('dialogue does not block; dialogueDone follows its completion', () => {
    const def = sampleMission();
    def.triggers.push(
      {
        id: 'tr-talk',
        when: { kind: 'interact', target: 'friend' },
        do: [
          { do: 'playDialogue', dialogue: 'd-intro' },
          { do: 'setFlag', flag: 'talking', value: true },
        ],
      },
      {
        id: 'tr-talked',
        when: { kind: 'dialogueDone', dialogue: 'd-intro' },
        do: [{ do: 'setFlag', flag: 'talked', value: true }],
      },
    );
    const { rt, host } = setup(def, { auto: false });
    rt.start({ skipIntro: true });
    send(rt, { type: 'interact', target: 'friend' });
    expect(rt.state().flags).toMatchObject({ talking: true });
    expect(rt.state().script.dialogues).toEqual(['d-intro']);
    ticks(rt, 5);
    expect(rt.state().flags['talked']).toBeUndefined();
    host.complete('dialogue');
    rt.tick(DT);
    expect(rt.state().flags['talked']).toBe(true);
    expect(rt.state().script.dialogues).toEqual([]);
  });

  it('queues a second choice until the first resolves', () => {
    const def = sampleMission();
    def.triggers.push({
      id: 'tr-two',
      when: { kind: 'interact', target: 'friend' },
      do: [
        { do: 'startChoice', node: 'ch-house' },
        { do: 'startChoice', node: 'ch-patrol' },
      ],
    });
    const { rt, host } = setup(def);
    rt.start({ skipIntro: true });
    send(rt, { type: 'interact', target: 'friend' });
    expect(host.choiceOpen?.node).toBe('ch-house');
    expect(rt.summary().queuedChoices).toBe(1);
    host.choose(null); // hesitate -> endMission pass
    rt.tick(DT);
    expect(rt.phase).toBe('ended');
    expect(host.calls.filter((c) => c.startsWith('presentChoice'))).toEqual([
      'presentChoice ch-house 15',
    ]);
  });
});

describe('mission runtime: fail conditions', () => {
  it('player death fails with its message and no grade', () => {
    const { rt, host } = setup();
    rt.start({ skipIntro: true });
    send(rt, { type: 'playerDied' });
    expect(host.outcome).toMatchObject({
      outcome: 'fail-death',
      kind: 'fail',
      failMessage: 'You were killed.',
    });
    expect(host.outcome?.grade).toBeUndefined();
  });

  it('an actor death fails; fail conditions win over objectives in the same tick', () => {
    const { rt, host } = setup();
    rt.start({ skipIntro: true });
    send(rt, enter('z-road'), { type: 'actorDied', actor: 'friend' });
    expect(host.outcome?.failMessage).toBe('Your friend was killed.');
    expect(host.calls).not.toContain('setObjective o-reach-road complete');
  });

  it('dying while a choice is open closes the cards and releases the freeze', () => {
    const { rt, host } = setup();
    rt.start({ skipIntro: true });
    send(rt, enter('z-road'));
    expect(host.freeze).toBe(true);
    send(rt, { type: 'playerDied' });
    expect(host.calls.slice(-3)).toEqual([
      'closeChoice',
      'setChoiceFreeze false',
      'showOutcome fail-death',
    ]);
    expect(host.freeze).toBe(false);
    rt.push({ type: 'detected' });
    rt.tick(DT);
    expect(rt.state().stats.detections).toBe(0);
  });
});

describe('mission runtime: checkpoints', () => {
  it('saves the pending actions with the checkpoint and replays them on restore', () => {
    const { rt, host, checkpoints } = setup();
    rt.start({ skipIntro: true });
    send(rt, enter('z-road'));
    const cp = checkpoints[0]!;
    expect(cp.runtime.script.threads).toEqual([
      {
        source: 'objective:o-reach-road',
        actions: sampleMission().objectives[0]!.onComplete,
        pc: 1,
      },
    ]);
    expect(cp.world.systems).toEqual({ fake: { n: 1 } });
    host.choose('inform');
    rt.tick(DT);
    expect(rt.phase).toBe('ended');

    const saved = JSON.parse(JSON.stringify(cp)) as CheckpointData;
    expect(saved).toEqual(cp);
    const from = host.calls.length;
    rt.restore(saved);
    expect(host.since(from)).toEqual([
      'restoreWorld {"fake":{"n":1}}',
      'setAlertness 0',
      'setPlayerRounds 36',
      'hideMarker m-road',
      'setObjective o-reach-road complete',
      'setObjective o-warn-town hidden optional',
      'spawnGroup g-patrol',
      'setChoiceFreeze true',
      'presentChoice ch-patrol 15',
    ]);
    expect(rt.phase).toBe('play');
    expect(rt.result).toBeNull();
    expect(rt.state().choices).toEqual({});
    host.choose('ride');
    rt.tick(DT);
    host.choose('a');
    rt.tick(DT);
    expect(host.outcome?.outcome).toBe('pass');
  });

  it('restores into a fresh runtime and plays the same as the original', () => {
    const first = setup();
    first.rt.start({ skipIntro: true });
    ticks(first.rt, 90);
    send(first.rt, enter('z-road'));
    const cp = JSON.parse(JSON.stringify(first.checkpoints[0])) as CheckpointData;
    first.host.choose('wait');
    first.rt.tick(DT);
    first.host.choose('b');
    first.rt.tick(DT);

    const second = setup();
    second.rt.restore(cp);
    second.host.choose('wait');
    second.rt.tick(DT);
    second.host.choose('b');
    second.rt.tick(DT);
    expect(second.host.outcome).toEqual(first.host.outcome);
    expect(second.rt.state()).toEqual(first.rt.state());
  });

  it('rejects a checkpoint from another mission', () => {
    const { rt, checkpoints } = setup();
    rt.start({ skipIntro: true });
    send(rt, enter('z-road'));
    const cp = structuredClone(checkpoints[0]!);
    cp.runtime.missionId = 'other';
    expect(() => rt.restore(cp)).toThrow(/other/);
  });
});

describe('mission runtime: stages and role segments', () => {
  it('hands off to the next stage behind its card and keeps mission state', () => {
    const { rt, host, checkpoints } = setup(stagedMission(), { auto: false });
    rt.start({ skipIntro: true });
    rt.tick(DT);
    send(rt, enter('z-town'));
    expect(host.calls).toContain('playSound bell');
    const before = rt.state();
    const from = host.calls.length;
    send(rt, { type: 'interact', target: 'friend' });
    expect(host.since(from)).toEqual(['showCard stage Lexington', 'loadStage lexington']);
    expect(rt.summary()).toMatchObject({ stage: 'lexington', holds: 1, clockRunning: false });
    ticks(rt, 100);
    expect(rt.elapsedSeconds).toBe(before.elapsedSeconds + DT);
    host.complete('card');
    rt.tick(DT);
    expect(rt.summary().holds).toBe(1);
    host.complete('stage');
    rt.tick(DT);
    const after = rt.state();
    expect(after.stage).toBe('lexington');
    expect(after.objectives).toEqual(before.objectives);
    expect(after.flags).toMatchObject({ started: true, 'in-lex': true });
    expect(after.timers['t-long']).toBeCloseTo(before.timers['t-long']! - DT, 9);
    expect(after.facts.zones).toEqual({});
    expect(after.markers).toContain('m-green');
    expect(checkpoints.map((c) => c.checkpointId)).toEqual(['cp-lex']);
    expect(checkpoints[0]!.runtime.stage).toBe('lexington');
  });

  it('switches to a role segment and back to the main role', () => {
    const { rt, host } = setup(stagedMission(), { auto: false });
    rt.start({ skipIntro: true });
    send(rt, { type: 'interact', target: 'friend' });
    host.complete('card');
    host.complete('stage');
    rt.tick(DT);
    const from = host.calls.length;
    send(rt, enter('z-green'));
    expect(host.since(from)).toEqual([
      'showCard segment Lexington',
      'switchRole seg-scout A scout spawn',
    ]);
    expect(rt.state().segment).toBe('seg-scout');
    // The player moved, so their zones are dropped until the world reports them again.
    expect(rt.state().facts.zones).toEqual({});
    host.complete('card');
    host.complete('role');
    rt.tick(DT);
    expect(rt.state().flags).toMatchObject({ scouting: true });
    expect(rt.state().timers['t-scout']).toBe(30);
    ticks(rt, 30 * 60);
    const back = host.calls.filter((c) => c.startsWith('switchRole'));
    expect(back).toEqual(['switchRole seg-scout A scout spawn', 'switchRole main Express rider']);
    expect(host.calls.filter((c) => c.startsWith('showCard segment'))).toHaveLength(1);
    host.complete('role');
    rt.tick(DT);
    expect(rt.state()).toMatchObject({ segment: 'main', flags: { scouted: true } });
  });

  it('restores a checkpoint from the second stage into a fresh runtime', () => {
    const first = setup(stagedMission());
    first.rt.start({ skipIntro: true });
    send(first.rt, { type: 'interact', target: 'friend' });
    first.rt.tick(DT);
    const cp = JSON.parse(JSON.stringify(first.checkpoints[0])) as CheckpointData;
    expect(cp.runtime.script.threads[0]!.pc).toBe(2);

    const second = setup(stagedMission(), { auto: false });
    second.rt.restore(cp);
    expect(second.host.calls).toEqual(['loadStage lexington']);
    second.rt.tick(DT);
    expect(second.rt.state().flags['in-lex']).toBeUndefined();
    second.host.complete('stage');
    second.rt.tick(DT);
    expect(second.host.calls).toContain('restoreWorld {"fake":{"n":1}}');
    expect(second.rt.state()).toMatchObject({
      stage: 'lexington',
      flags: { 'in-lex': true },
      markers: ['m-road', 'm-green'],
    });
  });

  it('restoring while in a segment returns the world to the saved role', () => {
    const { rt, host, checkpoints } = setup(stagedMission());
    rt.start({ skipIntro: true });
    send(rt, { type: 'interact', target: 'friend' });
    rt.tick(DT);
    send(rt, enter('z-green'));
    rt.tick(DT);
    expect(rt.state().segment).toBe('seg-scout');
    const from = host.calls.length;
    rt.restore(checkpoints[0]!);
    expect(host.since(from)[0]).toBe('switchRole main Express rider');
    rt.tick(DT);
    expect(host.since(from)).toContain('restoreWorld {"fake":{"n":1}}');
    expect(rt.state().segment).toBe('main');
  });
});

describe('mission runtime: ADR 0012 rules', () => {
  it('playerFired, playSound, casualty, and losses only from flagged deaths in play', () => {
    const { rt, host } = setup(stagedMission());
    rt.start({ skipIntro: true });
    rt.tick(DT);
    expect(rt.state().firedTriggers).not.toContain('tr-shot');
    const from = host.calls.length;
    send(rt, { type: 'shotFired', hit: false });
    expect(host.since(from)).toEqual([
      'playSound shot-report',
      'playSound drum at m-road',
      'casualty g-militia dead 2',
      'casualty neighbour dead 1',
      'casualty friend wounded 1',
    ]);
    const st = rt.state();
    expect(st.facts.deadActors).toEqual(['neighbour']);
    expect(st.stats).toEqual({ shotsFired: 1, shotsHit: 0, detections: 0, losses: 0 });

    send(rt, { type: 'actorDied', actor: 'neighbour', scripted: true });
    send(rt, { type: 'actorDied', actor: 'neighbour' });
    send(rt, { type: 'memberDied', group: 'g-militia', scripted: true });
    expect(rt.state().stats.losses).toBe(0);
    send(rt, { type: 'memberDied', group: 'g-militia' });
    expect(rt.state().stats.losses).toBe(1);
    send(rt, { type: 'memberDied', group: 'g-patrol' });
    expect(rt.state().stats.losses).toBe(1);
    send(rt, { type: 'friendlyLoss' });
    expect(rt.state().stats.losses).toBe(2);
    send(rt, { type: 'shotFired', hit: true });
    expect(rt.state().stats).toMatchObject({ shotsFired: 2, shotsHit: 1 });
    expect(rt.state().firedTriggers.filter((t) => t === 'tr-shot')).toHaveLength(1);
  });

  it('S-49: a scripted death with asLoss adds to losses once', () => {
    const def = stagedMission();
    const shot = def.triggers.find((t) => t.id === 'tr-shot')!;
    for (const a of shot.do) {
      if (a.do === 'casualty' && a.state === 'dead') a.asLoss = true;
    }
    const { rt } = setup(def);
    rt.start({ skipIntro: true });
    rt.tick(DT);
    send(rt, { type: 'shotFired', hit: false });
    expect(rt.state().stats.losses).toBe(3);
    send(rt, { type: 'actorDied', actor: 'neighbour', scripted: true });
    send(rt, { type: 'actorDied', actor: 'neighbour' });
    send(rt, { type: 'memberDied', group: 'g-militia', scripted: true });
    expect(rt.state().stats.losses).toBe(3);
  });

  it('S-54: a cutscene marks its own dialogue done when it ends', () => {
    const def = sampleMission();
    def.triggers.push({
      id: 'tr-after-intro',
      when: { kind: 'dialogueDone', dialogue: 'd-intro' },
      do: [{ do: 'setFlag', flag: 'intro-heard', value: true }],
    });
    const { rt, host } = setup(def, { auto: false });
    rt.start();
    ticks(rt, 5);
    expect(rt.state().firedTriggers).not.toContain('tr-after-intro');
    host.complete('cutscene');
    ticks(rt, 2);
    expect(rt.state().firedTriggers).toContain('tr-after-intro');
  });

  it('S-53: asLoss never counts an actor who already died in play', () => {
    const def = stagedMission();
    def.actors.find((x) => x.id === 'neighbour')!.countsAsLoss = true;
    const shot = def.triggers.find((t) => t.id === 'tr-shot')!;
    for (const a of shot.do) {
      if (a.do === 'casualty' && a.state === 'dead') a.asLoss = true;
    }
    const { rt } = setup(def);
    rt.start({ skipIntro: true });
    rt.tick(DT);
    // Killed in play first (counted once as a countsAsLoss actor)...
    send(rt, { type: 'actorDied', actor: 'neighbour' });
    expect(rt.state().stats.losses).toBe(1);
    // ...so the scripted asLoss death adds only the two militia members.
    send(rt, { type: 'shotFired', hit: false });
    expect(rt.state().stats.losses).toBe(3);
  });

  it('S-40: hits count from shotFired.hit or a later shotHit, never above shots', () => {
    const { rt } = setup(stagedMission());
    rt.start({ skipIntro: true });
    rt.tick(DT);
    // A hit before any shot is ignored (stale ball after a restore).
    send(rt, { type: 'shotHit' });
    expect(rt.state().stats).toMatchObject({ shotsFired: 0, shotsHit: 0 });
    // Musket: fired with no hit field, the ball lands later.
    send(rt, { type: 'shotFired' });
    expect(rt.state().stats).toMatchObject({ shotsFired: 1, shotsHit: 0 });
    send(rt, { type: 'shotHit', target: 'figure-3' });
    expect(rt.state().stats).toMatchObject({ shotsFired: 1, shotsHit: 1 });
    // Duplicate report cannot push accuracy above 100 percent.
    send(rt, { type: 'shotHit' });
    expect(rt.state().stats).toMatchObject({ shotsFired: 1, shotsHit: 1 });
    // Instant weapons still report through shotFired.hit.
    send(rt, { type: 'shotFired', hit: true }, { type: 'shotFired', hit: false });
    expect(rt.state().stats).toMatchObject({ shotsFired: 3, shotsHit: 2 });
    expect(rt.recentLog().some((l) => l.text === 'shotHit figure-3')).toBe(true);
    expect(rt.recentLog().some((l) => l.text === 'shotFired')).toBe(true);
  });

  it('a flagged actor killed in play counts once', () => {
    const { rt } = setup(stagedMission());
    rt.start({ skipIntro: true });
    send(rt, { type: 'actorDied', actor: 'neighbour' }, { type: 'actorDied', actor: 'neighbour' });
    expect(rt.state().stats.losses).toBe(1);
  });

  it('a repeat trigger fires on every rising edge', () => {
    const { rt, host } = setup(stagedMission());
    rt.start({ skipIntro: true });
    send(rt, enter('z-town'));
    ticks(rt, 5);
    send(rt, exit('z-town'));
    send(rt, enter('z-town'));
    expect(host.calls.filter((c) => c === 'playSound bell')).toHaveLength(2);
  });
});

describe('mission runtime: M12 additions (ADR 0012 S-27, S-32)', () => {
  function m12(): MissionDef {
    const m = stagedMission();
    m.segments![0]!.role.rounds = 12;
    m.triggers.push(
      {
        id: 'tr-low',
        when: { kind: 'ammoAtMost', rounds: 2 },
        do: [{ do: 'setFlag', flag: 'low', value: true }],
      },
      {
        id: 'tr-card',
        when: { kind: 'interact', target: 'm-road' },
        do: [
          {
            do: 'showCard',
            card: {
              date: { start: '1775-04-19', label: 'April 19, 1775' },
              place: { name: 'Concord', region: 'Massachusetts Bay' },
            },
            text: 'Some hours later',
          },
          { do: 'setFlag', flag: 'after-card', value: true },
        ],
      },
      {
        id: 'tr-quit',
        when: {
          kind: 'all',
          of: [
            { kind: 'flag', flag: 'scouting' },
            { kind: 'interact', target: 'neighbour' },
          ],
        },
        do: [{ do: 'endMission', outcome: 'whatif-traitor' }],
      },
    );
    return m;
  }

  it('the fixture validates', () => {
    expect(validateMission(m12()).errors).toEqual([]);
  });

  it('cartridges: default at start, role.rounds on a segment, reset on return, ammoAtMost', () => {
    const { rt, host } = setup(m12(), { defaultRounds: 30 });
    rt.start({ skipIntro: true });
    expect(host.calls).toContain('setPlayerRounds 30');
    expect(rt.state().facts.rounds).toBe(30);
    send(rt, { type: 'rounds', rounds: 3 });
    expect(rt.state().flags['low']).toBeUndefined();
    send(rt, { type: 'rounds', rounds: 2 });
    expect(rt.state().flags['low']).toBe(true);
    send(rt, { type: 'interact', target: 'friend' });
    rt.tick(DT);
    send(rt, enter('z-green'));
    rt.tick(DT);
    expect(rt.state()).toMatchObject({ segment: 'seg-scout', facts: { rounds: 12 } });
    expect(host.calls.at(-1)).toBe('setPlayerRounds 12');
    ticks(rt, 30 * 60 + 2);
    expect(rt.state()).toMatchObject({ segment: 'main', facts: { rounds: 30 } });
  });

  it('uses 36 cartridges when neither the role nor the host gives a number', () => {
    const { rt } = setup(m12());
    rt.start({ skipIntro: true });
    expect(rt.state().facts.rounds).toBe(36);
  });

  it('a scripted card holds the clock, the conditions and the rest of its list', () => {
    const { rt, host } = setup(m12(), { auto: false });
    rt.start({ skipIntro: true });
    send(rt, { type: 'interact', target: 'm-road' });
    expect(host.calls.at(-1)).toBe(
      'showCard scripted Concord {"seconds":4,"text":"Some hours later"}',
    );
    const before = rt.state();
    rt.push({ type: 'rounds', rounds: 0 });
    ticks(rt, 240);
    expect(rt.state().elapsedSeconds).toBe(before.elapsedSeconds);
    expect(rt.state().flags['after-card']).toBeUndefined();
    expect(rt.state().flags['low']).toBeUndefined();
    host.complete('card');
    rt.tick(DT);
    expect(rt.state().flags).toMatchObject({ 'after-card': true, low: true });
  });

  it('endMission works while a role segment is active', () => {
    const { rt, host } = setup(m12());
    rt.start({ skipIntro: true });
    send(rt, { type: 'interact', target: 'friend' });
    rt.tick(DT);
    send(rt, enter('z-green'));
    rt.tick(DT);
    expect(rt.state().segment).toBe('seg-scout');
    send(rt, { type: 'interact', target: 'neighbour' });
    expect(rt.phase).toBe('ended');
    expect(host.outcome).toMatchObject({ outcome: 'whatif-traitor', kind: 'whatif' });
  });

  it('enterStage then switchRole in one list: one unbroken hold, only the segment card', () => {
    const m = m12();
    delete m.stages![0]!.card;
    m.triggers.find((t) => t.id === 'tr-stage')!.do = [
      { do: 'enterStage', stage: 'lexington' },
      { do: 'switchRole', segment: 'seg-scout' },
      { do: 'setFlag', flag: 'arrived', value: true },
    ];
    m.triggers = m.triggers.filter((t) => t.id !== 'tr-scout');
    m.triggers.push({
      id: 'tr-scout-start',
      when: { kind: 'flag', flag: 'arrived' },
      do: [{ do: 'startTimer', timer: 't-scout', seconds: 30 }],
    });
    expect(validateMission(m).errors).toEqual([]);
    const { rt, host } = setup(m, { auto: false });
    rt.start({ skipIntro: true });
    rt.tick(DT);
    const from = host.calls.length;
    send(rt, { type: 'interact', target: 'friend' });
    const holds: number[] = [];
    holds.push(rt.summary().holds);
    host.complete('stage');
    rt.tick(DT);
    holds.push(rt.summary().holds);
    ticks(rt, 10);
    holds.push(rt.summary().holds);
    host.complete('card');
    host.complete('role');
    rt.tick(DT);
    expect(holds).toEqual([1, 1, 1]);
    expect(rt.summary().holds).toBe(0);
    expect(host.since(from)).toEqual([
      'loadStage lexington',
      'showCard segment Lexington',
      'switchRole seg-scout A scout spawn',
      'setPlayerRounds 12',
    ]);
    expect(rt.state()).toMatchObject({
      stage: 'lexington',
      segment: 'seg-scout',
      flags: { arrived: true },
    });
  });
});

describe('mission runtime: determinism', () => {
  function script(): { rt: MissionRuntime; host: FakeHost } {
    const { rt, host } = setup(stagedMission());
    rt.start();
    const plan: Array<[number, MissionEvent | 'ride' | 'b']> = [
      [10, enter('z-town')],
      [20, { type: 'shotFired', hit: true }],
      [25, exit('z-town')],
      [40, enter('z-road')],
      [41, 'ride'],
      [60, 'b'],
    ];
    for (let step = 0; step < 80; step++) {
      for (const [at, what] of plan) {
        if (at !== step) continue;
        if (typeof what === 'string') host.choose(what);
        else rt.push(what);
      }
      rt.tick(DT);
    }
    return { rt, host };
  }

  it('the same scripted events give the same calls, state and log', () => {
    const a = script();
    const b = script();
    expect(a.host.calls).toEqual(b.host.calls);
    expect(a.rt.state()).toEqual(b.rt.state());
    expect(a.rt.recentLog()).toEqual(b.rt.recentLog());
    expect(a.rt.result?.outcome).toBe('pass');
    expect(a.rt.result?.stats).toMatchObject({ shotsFired: 1, shotsHit: 1 });
  });
});

describe('mission runtime: per-tick cost', () => {
  it(
    'evaluates 200 idle triggers well under a millisecond per tick',
    () => {
      const def = sampleMission();
      for (let i = 0; i < 200; i++) {
        def.triggers.push({
          id: `tr-${i}`,
          when: {
            kind: 'all',
            of: [
              { kind: 'flag', flag: `f-${i}` },
              { kind: 'inZone', zone: 'z-town', who: 'friend' },
              { kind: 'not', of: { kind: 'timerElapsed', timer: 't-late' } },
            ],
          },
          do: [{ do: 'setFlag', flag: `done-${i}`, value: true }],
        });
      }
      const { rt } = setup(def);
      rt.start({ skipIntro: true });
      ticks(rt, 600); // warm up
      const n = 6000;
      const ms = bestOf(3, () => timeMs(() => ticks(rt, n)) / n);
      console.info(`mission tick, 200 triggers: ${(ms * 1000).toFixed(2)} us`);
      expect(ms).toBeLessThan(1);
    },
    TIMING_TIMEOUT_MS,
  );
});

describe('mission runtime: counters (ADR 0012 S-37)', () => {
  it('addFlag counts from 0, flagAtLeast reads it, addDetection adds to the stat', () => {
    const def = sampleMission();
    def.triggers = [
      {
        id: 'tr-knock',
        when: { kind: 'interact', target: 'friend' },
        do: [
          { do: 'addFlag', flag: 'doors', by: 2 },
          { do: 'addFlag', flag: 'doors', by: 1 },
          { do: 'addDetection' },
        ],
      },
      {
        id: 'tr-three',
        when: { kind: 'flagAtLeast', flag: 'doors', value: 3 },
        do: [{ do: 'setFlag', flag: 'three', value: true }],
      },
    ];
    const { rt } = setup(def);
    rt.start({ skipIntro: true });
    rt.tick(DT);
    expect(rt.state().flags['three']).toBeUndefined();
    send(rt, { type: 'interact', target: 'friend' });
    rt.tick(DT);
    expect(rt.state().flags['doors']).toBe(3);
    expect(rt.state().flags['three']).toBe(true);
    expect(rt.state().stats.detections).toBe(1);
  });
});
