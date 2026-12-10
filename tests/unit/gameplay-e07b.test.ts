/**
 * E-07b: musket state in checkpoints, the choice-card input lock (nesting with the S-41
 * hold lock, pointer release) and the mission audio hook.
 */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { ControlLocks } from '../../src/core/controls';
import { Engine } from '../../src/core/engine';
import { parseFlags } from '../../src/core/flags';
import { createRng } from '../../src/core/rng';
import { installTestHook, type GameTestHook } from '../../src/core/test-hook';
import { registerMissionCommands } from '../../src/gameplay/mission/commands';
import {
  CHOICE_LOCK,
  END_LOCK,
  HOLD_LOCK,
  MUSKET_SYSTEM,
  MissionHost,
  type MissionAudioHook,
} from '../../src/gameplay/mission/mission-host';
import { InputDevice } from '../../src/gameplay/player/input';
import { Player } from '../../src/gameplay/player/player';
import {
  Musket,
  type MusketEvent,
  type MusketInput,
  type MusketSave,
} from '../../src/gameplay/weapons/musket';
import { PlayerMusket, type PlayerMusketSave } from '../../src/gameplay/weapons/player-musket';
import type { CheckpointData } from '../../src/missions/runtime-api';
import type { MissionDef } from '../../src/missions/schema';
import { CollisionGroups } from '../../src/physics/groups';
import { loadRapier, type Rapier } from '../../src/physics/rapier';
import { PhysicsWorld } from '../../src/physics/world';
import { sampleMission } from './fixtures/sample-mission';

const DT = 1 / 60;
let rapier: Rapier;
beforeAll(async () => {
  rapier = await loadRapier();
});

const idle = (): MusketInput => ({
  fire: false,
  aim: false,
  reload: false,
  tend: false,
  interrupt: false,
});

function steps(
  m: Musket,
  n: number,
  input: Partial<MusketInput> = {},
  held = false,
): MusketEvent[] {
  const out: MusketEvent[] = [];
  for (let i = 0; i < n; i++)
    out.push(...m.step({ ...idle(), ...(i === 0 || held ? input : {}) }, DT));
  return out;
}

/** A musket on a fixed stream, so two of them draw the same numbers. */
const musket = (rounds = 20, loaded = true): Musket =>
  new Musket(createRng('e07b').fork('lock'), { rounds, loaded });

const json = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

const makeEngine = (search = '?test=1'): Engine =>
  new Engine({ flags: parseFlags(search, () => 'seed-x'), scheduler: null });

describe('musket capture and restore (E-07b)', () => {
  it('restores mid-reload exactly: same stage, same time left, same events after', () => {
    const a = musket(20, false);
    a.shotsSinceClean = 12; // fouled: the ram stage is longer
    a.flintShots = 9;
    steps(a, 1, { reload: true });
    steps(a, 200); // well into the drill
    expect(a.phase).toBe('reload');
    const save = json(a.capture());
    expect(save.plan?.length).toBeGreaterThan(3);
    expect(save.stageIndex).toBeGreaterThan(0);
    expect(save.rounds).toBe(19); // the cartridge was bitten
    expect(save.cartridgeInHand).toBe(true);

    const after = steps(a, 600);
    const b = musket(5, true); // a different piece state entirely
    steps(b, 3, { fire: true });
    b.restore(save);
    expect(b.capture()).toEqual(save);
    expect(b.stage).toBe(save.plan?.[save.stageIndex ?? 0]);
    expect(steps(b, 600)).toEqual(after);
    expect(b.capture()).toEqual(a.capture());
    expect(b.loaded).toBe(true);
    expect(b.rounds).toBe(19);
  });

  it('keeps fouling, flint wear and misfire draws: a restored run misfires the same way', () => {
    const a = musket(20, true);
    a.tuning.misfireBase = { story: 0.35, standard: 0.35, veteran: 0.35 };
    a.shotsSinceClean = 15;
    a.flintShots = 30;
    const save = json(a.capture());
    const fireAll = (m: Musket): MusketEvent[] => {
      const out: MusketEvent[] = [];
      for (let i = 0; i < 6; i++) {
        out.push(...steps(m, 1, { fire: true }));
        out.push(...steps(m, 120));
        out.push(...steps(m, 1, { reload: true }));
        out.push(...steps(m, 1500));
      }
      return out;
    };
    const first = fireAll(a);
    expect(first.some((e) => e.type === 'misfire')).toBe(true);
    const b = musket(20, true);
    b.tuning.misfireBase = a.tuning.misfireBase;
    b.restore(save);
    expect(fireAll(b)).toEqual(first);
  });

  it('restores make-ready, lock time and hangfire in progress', () => {
    const a = musket();
    a.tuning.misfireBase = { story: 0, standard: 0, veteran: 0 };
    steps(a, 1, { fire: true }); // half cock: make ready, then fire
    steps(a, 5);
    expect(a.phase).toBe('make-ready');
    const ready = json(a.capture());
    const tail = steps(a, 120);
    expect(tail.some((e) => e.type === 'shot')).toBe(true);
    const b = musket();
    b.tuning.misfireBase = a.tuning.misfireBase;
    b.restore(ready);
    expect(steps(b, 120)).toEqual(tail);

    // Hangfire: force a misfire that picks hangfire.
    const h = musket();
    h.tuning.misfireBase = { story: 1, standard: 1, veteran: 1 };
    h.tuning.misfireCap = 1;
    h.tuning.flashInPanShare = 0;
    h.tuning.failToSparkShare = 0;
    h.cock = 'full';
    steps(h, 1, { fire: true });
    expect(h.phase).toBe('hangfire');
    expect(h.lastMisfire).toBe('hangfire');
    const hang = json(h.capture());
    expect(hang.hangfire).toBe(true);
    const rest = steps(h, 200);
    expect(rest.find((e) => e.type === 'shot')).toMatchObject({ hangfire: true });
    expect(h.lastMisfire).toBeNull();
    const h2 = musket();
    h2.restore(hang);
    expect(steps(h2, 200)).toEqual(rest);
  });

  it('a held aim button does not break off a restored reload; a fresh press does', () => {
    const a = musket(20, false);
    steps(a, 1, { reload: true });
    steps(a, 60);
    const save = a.capture();
    const b = musket();
    b.restore(save);
    steps(b, 30, { aim: true }, true);
    expect(b.phase).toBe('reload');
    steps(b, 1);
    steps(b, 1, { aim: true });
    expect(b.phase).toBe('idle');
  });

  it('an old save without in-progress fields restores the durable state, idle', () => {
    const old: MusketSave = {
      rounds: 7,
      cock: 'half',
      primed: true,
      charged: true,
      seated: false,
      cartridgeInHand: false,
      shotsSinceClean: 4,
      flintShots: 11,
      consecutiveMisfires: 0,
      lastMisfire: null,
      shots: 3,
      misfires: 1,
      phase: 'reload',
    };
    const m = musket();
    m.restore(old);
    expect(m.snapshot()).toMatchObject({
      rounds: 7,
      phase: 'idle',
      seated: false,
      shotsSinceClean: 4,
      flintShots: 11,
      plan: [],
    });
  });
});

describe('player musket save and the mission checkpoint (E-07b)', () => {
  function setup(def: MissionDef = sampleMission()) {
    const e = makeEngine();
    const p = new PhysicsWorld(rapier);
    p.addBox({ x: 0, y: -0.5, z: 0, hx: 200, hy: 0.5, hz: 200, groups: CollisionGroups.terrain });
    p.attach(e);
    const player = new Player(e, p, { spawn: { x: 0, y: 0.05, z: 0 }, groundAt: () => 0 });
    player.attach();
    const pm = new PlayerMusket(e, p, player);
    pm.attach();
    const checkpoints: CheckpointData[] = [];
    const host = new MissionHost(e, def, {
      skipIntro: true,
      onCheckpoint: (cp) => checkpoints.push(structuredClone(cp)),
    });
    host.start();
    return { e, pm, host, checkpoints };
  }

  it('a checkpoint taken mid-reload carries the musket; restore puts it back exactly', () => {
    const { e, pm, host, checkpoints } = setup(nestedMission());
    e.step(2);
    pm.musket.setLoaded(false);
    pm.musket.shotsSinceClean = 11;
    pm.musket.flintShots = 22;
    pm.press('reload');
    e.step(150); // into the drill; the cartridge is bitten
    expect(pm.musket.reloading).toBe(true);
    host.push({ type: 'enterZone', zone: 'z-road', who: 'player' });
    e.step(1); // checkpoint cp-road, then the choice opens (bullet-time)
    expect(checkpoints).toHaveLength(1);
    const cp = checkpoints[0] as CheckpointData;
    const saved = cp.world.systems[MUSKET_SYSTEM] as PlayerMusketSave;
    expect(saved.musket.phase).toBe('reload');
    // The HUD's "step n of N" (state view mirrors the plan in progress).
    const view = pm.view();
    expect(view.plan).toEqual(saved.musket.plan);
    expect(view.stageIndex).toBe(saved.musket.stageIndex);
    expect(saved.musket.rounds).toBe(19);
    expect(saved.musket.shotsSinceClean).toBe(11);
    expect(saved.musket.flintShots).toBe(22);
    expect(cp.world.systems['stub']).toBeDefined();

    // Carry on: finish the reload, fire, then retry from the checkpoint.
    host.stub?.choose('wait'); // the next card opens: answer it so the musket is free
    e.step(1);
    host.stub?.choose('b');
    e.step(1200);
    expect(e.controls.sources()).toEqual([]);
    pm.musket.tuning.misfireBase = { story: 0, standard: 0, veteran: 0 };
    pm.press('fire');
    e.step(120);
    expect(pm.musket.shots).toBe(1);
    host.runtime.restore(json(cp));
    expect(pm.capture().musket).toEqual(saved.musket);
    expect(pm.musket.stage).toBe(saved.musket.plan?.[saved.musket.stageIndex ?? 0]);
    expect(pm.projectiles.active).toBe(0);
    expect(pm.smoke.puffs.length).toBe(0);
    e.step(1);
    expect(host.runtime.state().facts.rounds).toBe(19);
  });

  it('the saved cartridge count wins over a runtime count one frame behind', () => {
    const { e, pm, host, checkpoints } = setup();
    e.step(2);
    host.push({ type: 'enterZone', zone: 'z-road', who: 'player' });
    e.step(1);
    const cp = json(checkpoints[0] as CheckpointData);
    const saved = (cp.world.systems[MUSKET_SYSTEM] as PlayerMusketSave).musket.rounds;
    // The runtime had not yet heard of the last cartridge bitten.
    cp.runtime.facts.rounds = saved + 1;
    pm.musket.setRounds(3);
    e.step(1);
    host.runtime.restore(cp);
    expect(pm.musket.rounds).toBe(saved);
    e.step(1);
    expect(host.runtime.state().facts.rounds).toBe(saved);
  });

  it('without a musket in the scene, checkpoints carry only the world', () => {
    const e = makeEngine();
    const checkpoints: CheckpointData[] = [];
    const host = new MissionHost(e, sampleMission(), {
      skipIntro: true,
      onCheckpoint: (cp) => checkpoints.push(cp),
    });
    host.start();
    host.push({ type: 'enterZone', zone: 'z-road', who: 'player' });
    e.step(1);
    // No musket key. The sample's main role has a mount, so the horse (E-10) rides along,
    // and it has an actor, so the NPCs (E-11a) do too.
    expect(Object.keys(checkpoints[0]!.world.systems)).not.toContain('musket');
    expect(Object.keys(checkpoints[0]!.world.systems)).toEqual(['stub', 'npc', 'horse']);
    host.runtime.restore(checkpoints[0]!);
    e.step(1);
    expect(host.runtime.state().facts.rounds).toBe(20);
  });

  it('the Musket panel has capture and restore buttons', () => {
    const { e } = setup();
    const entry = e.debug.entries().find(([n]) => n === 'Musket');
    const labels: string[] = [];
    const c = {
      number: (l: string) => labels.push(l),
      toggle: (l: string) => labels.push(l),
      button: (l: string) => labels.push(l),
      text: (l: string) => labels.push(l),
      folder: () => c,
    };
    entry![1](c as never);
    expect(labels).toEqual(expect.arrayContaining(['capture state', 'restore captured']));
  });
});

/** Sample mission with a card shown while the second choice is open, and a cutscene. */
function nestedMission(): MissionDef {
  const def = sampleMission();
  def.cutscenes.push({
    id: 'c-ambush',
    shots: [{ from: { x: 0, y: 5, z: 20 }, lookAt: 'm-road', seconds: 2 }],
  });
  const patrol = def.choices.find((c) => c.id === 'ch-patrol')!;
  const ride = patrol.options.find((o) => o.id === 'ride')!;
  ride.do = [
    { do: 'playSound', sound: 'snd-hooves', at: 'm-road' },
    { do: 'playSound', sound: 'snd-bell' },
    { do: 'cutscene', cutscene: 'c-ambush' },
    { do: 'startChoice', node: 'ch-house' },
    {
      do: 'showCard',
      seconds: 1,
      card: {
        date: { start: '1775-04-18', label: 'April 18, 1775' },
        place: { name: 'Charlestown', region: 'Massachusetts Bay' },
      },
    },
  ];
  // Option b of the second card carries on instead of ending the mission.
  const house = def.choices.find((c) => c.id === 'ch-house')!;
  house.options.find((o) => o.id === 'b')!.do = [{ do: 'setFlag', flag: 'picked', value: true }];
  return def;
}

describe('choice-card input lock (E-07b)', () => {
  function open(search = '?test=1', options: Record<string, unknown> = {}) {
    const engine = makeEngine(search);
    const release = vi.fn();
    const host = new MissionHost(engine, nestedMission(), {
      skipIntro: true,
      releasePointer: release,
      ...options,
    });
    host.start();
    engine.step(1);
    host.push({ type: 'enterZone', zone: 'z-road', who: 'player' });
    engine.step(1);
    return { engine, host, release };
  }

  it('locks move, fire, interact and look and frees the pointer while a card is open', () => {
    const { engine, host, release } = open();
    expect(host.runtime.openChoice).toBe('ch-patrol');
    expect(engine.controls.view()).toEqual({
      move: true,
      fire: true,
      interact: true,
      look: true,
      pointer: true,
      sources: [CHOICE_LOCK],
    });
    expect(host.choiceLocked).toBe(true);
    expect(release).toHaveBeenCalledTimes(1);
    host.stub?.choose('inform');
    engine.step(1);
    // 'inform' ends the mission: the card lock goes, the end lock (E-16) keeps the cursor free.
    expect(host.runtime.phase).toBe('ended');
    expect(host.choiceLocked).toBe(false);
    expect(engine.controls.view().sources).toEqual([END_LOCK]);
    expect(engine.controls.view().pointer).toBe(true);
    expect(release).toHaveBeenCalledTimes(2);
    host.dispose();
    expect(engine.controls.view().sources).toEqual([]);
    expect(engine.controls.view().pointer).toBe(false);
  });

  it('ends on hesitation and on the timer running out', () => {
    const a = open();
    a.host.stub?.choose(null); // hesitate -> ch-house opens at once
    a.engine.step(1);
    expect(a.host.runtime.openChoice).toBe('ch-house');
    expect(a.engine.controls.view().pointer).toBe(true);
    a.host.stub?.choose(null);
    a.engine.step(1);
    expect(a.host.runtime.result?.outcome).toBe('pass');
    expect(a.engine.controls.sources()).toEqual([END_LOCK]);

    // Outside test mode the stub's real-time timer expires.
    const b = open('', { choiceTimerSeconds: 0.5 });
    let now = 0;
    for (let i = 0; i < 5; i++) b.engine.frame((now += 16));
    expect(b.engine.controls.sources()).toContain(CHOICE_LOCK);
    let n = 0;
    while (b.host.runtime.openChoice === 'ch-patrol' && n++ < 120) b.engine.frame((now += 16));
    expect(b.host.runtime.state().choices['ch-patrol']).toBeNull();
    // Hesitation opened the next card: the lock is on again, for that card.
    expect(b.host.runtime.openChoice).toBe('ch-house');
    expect(b.engine.controls.sources()).toEqual([CHOICE_LOCK]);
    for (let i = 0; i < 60; i++) b.engine.frame((now += 16));
    expect(b.host.runtime.openChoice).toBeNull();
    expect(b.engine.controls.sources()).toEqual([END_LOCK]);
    b.host.dispose();
  });

  it('ends on a checkpoint restore and on unload', () => {
    const { engine, host } = open();
    const cp = host.runtime.lastCheckpoint!;
    host.stub?.choose('ride');
    engine.step(1);
    host.runtime.restore(cp);
    // The restore closed the card; the checkpoint re-presents it on resume.
    expect(engine.controls.view().pointer).toBe(host.runtime.openChoice !== null);
    host.dispose();
    expect(engine.controls.sources()).toEqual([]);
    expect(engine.time.choiceFrozen).toBe(false);
  });

  it('nests with the hold lock: ending one never frees what the other holds', () => {
    const { engine, host } = open();
    host.stub?.choose('ride');
    engine.step(1);
    // Cutscene: hold lock with look; the choice lock is gone.
    expect(engine.controls.sources()).toEqual([HOLD_LOCK]);
    expect(engine.controls.lookLocked).toBe(true);
    expect(engine.controls.view().pointer).toBe(false);
    engine.step(2 * 60);
    // ch-house opens, and the card shows while it is open: both locks at once.
    expect(host.runtime.openChoice).toBe('ch-house');
    expect(host.runtime.holdCount).toBe(1);
    expect(engine.controls.sources().sort()).toEqual([CHOICE_LOCK, HOLD_LOCK].sort());
    // The card ends first: the choice still holds everything, look included.
    engine.step(61);
    expect(host.runtime.holdCount).toBe(0);
    expect(engine.controls.sources()).toEqual([CHOICE_LOCK]);
    expect(engine.controls.view()).toMatchObject({ move: true, fire: true, look: true });
    host.stub?.choose('b');
    engine.step(1);
    expect(engine.controls.sources()).toEqual([]);
  });

  it('nests the other way: the choice ends first and the hold keeps move and fire', () => {
    const { engine, host } = open();
    host.stub?.choose('ride');
    engine.step(2 * 60 + 1);
    expect(engine.controls.sources().length).toBe(2);
    host.stub?.choose('b');
    engine.step(1);
    expect(engine.controls.moveLocked).toBe(true);
    expect(engine.controls.fireLocked).toBe(true);
    expect(engine.controls.view().pointer).toBe(false);
    expect(engine.controls.sources()).toEqual([HOLD_LOCK]);
  });

  it('ControlLocks: the pointer flag combines like the rest', () => {
    const c = new ControlLocks();
    c.set('a', { move: true });
    c.set('b', { pointer: true, look: true });
    expect(c.view().pointer).toBe(true);
    c.set('a', null);
    expect(c.view().pointer).toBe(true);
    expect(c.moveLocked).toBe(false);
    c.set('b', null);
    expect(c.view()).toEqual({
      move: false,
      fire: false,
      interact: false,
      look: false,
      pointer: false,
      sources: [],
    });
  });

  it('InputDevice: a click while the pointer must stay free neither locks nor fires', () => {
    const keys = new EventTarget();
    const mouse = new EventTarget();
    const requests: number[] = [];
    const el = { requestPointerLock: () => requests.push(1) } as unknown as Element;
    let free = true;
    const dev = new InputDevice({
      keys,
      mouse,
      lockElement: () => el,
      pointerFree: () => free,
    });
    const click = (type: string): void => {
      mouse.dispatchEvent(Object.assign(new Event(type), { button: 0 }));
    };
    click('mousedown');
    click('mouseup');
    expect(requests).toHaveLength(0);
    expect(dev.consumePressed('fire')).toBe(false);
    free = false;
    click('mousedown'); // the next click takes the pointer (and does not fire)
    click('mouseup');
    expect(requests).toHaveLength(1);
    expect(dev.consumePressed('fire')).toBe(false);
    dev.dispose();
  });
});

describe('mission audio hook (E-07b)', () => {
  function recorder(): MissionAudioHook & { calls: string[] } {
    const calls: string[] = [];
    return {
      calls,
      playSound: (sound, at) =>
        calls.push(at === undefined ? `sound ${sound}` : `sound ${sound} at ${at}`),
      cutsceneStarted: (id) => calls.push(`start ${id}`),
      cutsceneEnded: (id) => calls.push(`end ${id}`),
    };
  }
  function hooked(): { engine: Engine; game: GameTestHook } {
    const engine = makeEngine();
    registerMissionCommands(engine);
    const target: { __game?: GameTestHook } = {};
    return { engine, game: installTestHook(engine, target) };
  }

  it('the intro cutscene started inside mission.load reaches the hook before load returns', () => {
    const { engine, game } = hooked();
    const audio = recorder();
    engine.command('mission.load', nestedMission(), { audio });
    expect(audio.calls).toEqual(['start c-intro']);
    game.step(20 * 60 + 1);
    expect(audio.calls).toEqual(['start c-intro', 'end c-intro']);
  });

  it('script sounds (with and without a position) and mid-mission cutscenes go to the hook', () => {
    const { engine, game } = hooked();
    const audio = recorder();
    engine.command('mission.load', nestedMission(), { audio, skipIntro: true });
    game.step(1);
    game.mission.inject({ type: 'enterZone', zone: 'z-road', who: 'player' });
    game.step(1);
    game.mission.choose('ride');
    game.step(1);
    expect(audio.calls).toEqual(['sound snd-hooves at m-road', 'sound snd-bell', 'start c-ambush']);
    game.step(2 * 60);
    expect(audio.calls.at(-1)).toBe('end c-ambush');
    // The world still got every call: the hook is in addition, not instead.
    const calls = game.mission.calls();
    expect(calls.some((c) => c.endsWith('playSound snd-hooves at m-road'))).toBe(true);
    expect(calls.some((c) => c.includes('playCutscene c-ambush'))).toBe(true);
  });

  it('a cutscene still playing at unload ends for the hook once; late completions are ignored', () => {
    const engine = makeEngine();
    const audio = recorder();
    const host = new MissionHost(engine, nestedMission(), { audio });
    host.start();
    engine.step(10);
    host.dispose();
    expect(audio.calls).toEqual(['start c-intro', 'end c-intro']);
    host.stub?.advance(30); // the stub's job completes after the unload
    expect(audio.calls).toEqual(['start c-intro', 'end c-intro']);
  });

  it('a failing hook never stops the mission, and no hook changes nothing', () => {
    const run = (audio?: MissionAudioHook): unknown => {
      const engine = makeEngine();
      const host = new MissionHost(engine, nestedMission(), audio ? { audio } : {});
      host.start();
      engine.step(20 * 60 + 2);
      host.push({ type: 'enterZone', zone: 'z-road', who: 'player' });
      engine.step(1);
      host.stub?.choose('ride');
      engine.step(4 * 60);
      host.stub?.choose('a');
      engine.step(2);
      const out = {
        phase: host.runtime.phase,
        state: host.runtime.state(),
        calls: host.stub?.calls(),
      };
      host.dispose();
      return out;
    };
    const boom = (): void => {
      throw new Error('no audio device');
    };
    const quiet = run();
    expect(run({ playSound: boom, cutsceneStarted: boom, cutsceneEnded: boom })).toEqual(quiet);
    expect(run(recorder())).toEqual(quiet);
    expect((quiet as { phase: string }).phase).toBe('ended');
  });
});
