import { describe, expect, it } from 'vitest';
import { createMissionAudio, missionSoundIds } from '../../src/audio/mission-audio';
import type { DebugControls } from '../../src/core/debug/registry';
import { Engine } from '../../src/core/engine';
import { parseFlags } from '../../src/core/flags';
import { MissionHost, type MissionAudioHook } from '../../src/gameplay/mission/mission-host';
import type { MissionDef } from '../../src/missions/schema';
import { runningContext } from './fixtures/fake-audio';
import { sampleMission } from './fixtures/sample-mission';

function makeEngine(): Engine {
  return new Engine({ flags: parseFlags('?test=1', () => 'seed-x'), scheduler: null });
}

/** The sample mission with a 20 s intro that carries two cues and a script sound. */
function missionWithCues(): MissionDef {
  const def = sampleMission();
  const cut = def.cutscenes[0]!;
  cut.cues = [
    { at: 6, sound: 'snd-bell-distant' },
    { at: 15, sound: 'snd-alarm-gun' },
  ];
  def.map.markers.push({ id: 'm-church', label: 'The church', at: 'z-town' });
  return def;
}

function setup(def: MissionDef = missionWithCues()) {
  const engine = makeEngine();
  const ctx = runningContext();
  const audio = createMissionAudio({
    engine,
    def,
    listener: () => ({ x: 0, y: 1.7, z: 0, heading: 0, pitch: 0 }),
    createContext: () => ctx,
    gestureTarget: null,
  });
  audio.backend.unlock();
  return { engine, ctx, audio, def };
}

/** What the host's audio hook is given in the thin build (tools/mission-build/entry.ts). */
const hookFor = (audio: ReturnType<typeof setup>['audio']): MissionAudioHook => ({
  playSound: (s, at) => audio.playSound(s, at),
  cutsceneStarted: (id) => audio.startCutscene(id),
  cutsceneEnded: (id) => audio.endCutscene(id),
});

const fired = (audio: ReturnType<typeof setup>['audio']): Array<[string, number]> =>
  audio.probe().cuesFired.map((c) => [c.sound, c.elapsed]);

describe('mission audio: intro cutscene cues', () => {
  it('plays each cue at its second from the cutscene start, non-positional', () => {
    const { engine, audio, ctx, def } = setup();
    // The intro starts inside the host's start(), before the first step, through the hook.
    const host = new MissionHost(engine, def, { audio: hookFor(audio) });
    host.start();
    expect(audio.probe().pendingCues).toHaveLength(2);
    engine.step(5 * 60);
    expect(fired(audio)).toEqual([]);
    engine.step(1 * 60 + 1);
    expect(fired(audio).map((f) => f[0])).toEqual(['snd-bell-distant']);
    expect(Math.abs(fired(audio)[0]![1] - 6)).toBeLessThan(0.05);
    engine.step(9 * 60);
    expect(fired(audio).map((f) => f[0])).toEqual(['snd-bell-distant', 'snd-alarm-gun']);
    // Cue plays are plain (no panner).
    expect(ctx.panners).toHaveLength(0);
    expect(audio.probe().requests.every((r) => r.source === 'cue' && !r.positional)).toBe(true);
    host.dispose();
    audio.dispose();
  });

  it('counts the intro from the load, a later cutscene from the step after its start', () => {
    const { audio } = setup();
    const startOf = (id: string, opts?: { skipFirstStep?: boolean }) => {
      audio.cues.cancelAll();
      audio.startCutscene(id, opts);
    };
    // First start of the intro: no first-step skip. Fire it by hand and look at the elapsed time.
    audio.cues.cancelAll();
    audio.startCutscene('c-intro');
    audio.cues.advance(1 / 60);
    const run = (audio.cues as unknown as { runs: Array<{ fresh: boolean; elapsed: number }> })
      .runs[0]!;
    expect(run.fresh).toBe(false);
    expect(run.elapsed).toBeCloseTo(1 / 60);
    // A second start of the same id (a script replays it) skips the step that started it.
    startOf('c-intro');
    const again = (audio.cues as unknown as { runs: Array<{ fresh: boolean }> }).runs[0]!;
    expect(again.fresh).toBe(true);
    // The option overrides either rule.
    startOf('c-intro', { skipFirstStep: false });
    expect((audio.cues as unknown as { runs: Array<{ fresh: boolean }> }).runs[0]!.fresh).toBe(
      false,
    );
    audio.dispose();
  });

  it('cancels the intro cues when the mission is unloaded during the cutscene', () => {
    const { engine, audio, def } = setup();
    const host = new MissionHost(engine, def, { audio: hookFor(audio) });
    host.start();
    engine.step(120);
    expect(audio.cues.pendingCount).toBe(2);
    host.dispose(); // reports the cutscene still playing as ended
    expect(audio.cues.pendingCount).toBe(0);
    engine.step(20 * 60);
    expect(audio.probe().cuesFired).toEqual([]);
    audio.dispose();
  });

  it('starts nothing for a mission loaded with skipIntro', () => {
    const { engine, audio, def } = setup();
    const host = new MissionHost(engine, def, { audio: hookFor(audio), skipIntro: true });
    host.start();
    expect(audio.probe().pendingCues).toEqual([]);
    host.dispose();
    audio.dispose();
  });

  it('does not run cues on paused time', () => {
    const { engine, audio } = setup();
    audio.startCutscene('c-intro');
    engine.setPaused(true);
    engine.step(20 * 60);
    expect(audio.probe().cuesFired).toEqual([]);
    engine.setPaused(false);
    engine.step(7 * 60);
    expect(audio.probe().cuesFired.map((c) => c.sound)).toEqual(['snd-bell-distant']);
    audio.dispose();
  });
});

describe('mission audio: host hook', () => {
  it('plays script sounds plain, and positionally at a marker or a zone centre', () => {
    const { audio, ctx } = setup();
    const hook = hookFor(audio);
    hook.playSound('snd-door-knock');
    expect(audio.probe().requests.at(-1)).toMatchObject({
      sound: 'snd-door-knock',
      positional: false,
      source: 'action',
      result: 'played',
    });
    hook.playSound('snd-bell-distant', 'm-church');
    const p = ctx.panners[0]!;
    expect([p.positionX.value, p.positionZ.value]).toEqual([-200, 200]);
    hook.playSound('snd-dog-bark', 'z-road');
    expect([ctx.panners[1]!.positionX.value, ctx.panners[1]!.positionZ.value]).toEqual([100, -300]);
    audio.dispose();
  });

  it('falls back to a plain play for an unknown marker', () => {
    const { audio, ctx } = setup();
    hookFor(audio).playSound('snd-dog-bark', 'm-nowhere');
    expect(ctx.panners).toHaveLength(0);
    expect(audio.probe().requests.at(-1)).toMatchObject({ result: 'played', positional: false });
    audio.dispose();
  });

  it('schedules cues when a cutscene starts and drops the rest when it ends early', () => {
    const { audio, engine } = setup();
    const hook = hookFor(audio);
    hook.cutsceneStarted('c-intro');
    expect(audio.probe().pendingCues).toHaveLength(2);
    engine.step(7 * 60);
    expect(audio.probe().cuesFired.map((c) => c.sound)).toEqual(['snd-bell-distant']);
    hook.cutsceneEnded('c-intro'); // skipped or finished
    expect(audio.probe().pendingCues).toEqual([]);
    engine.step(20 * 60);
    expect(audio.probe().cuesFired).toHaveLength(1);
    audio.dispose();
  });

  it('drops pending cues when the mission is replaced (isActive false)', () => {
    const engine = makeEngine();
    let active = true;
    const audio = createMissionAudio({
      engine,
      def: missionWithCues(),
      listener: () => null,
      createContext: () => runningContext(),
      gestureTarget: null,
      isActive: () => active,
    });
    audio.backend.unlock();
    audio.startCutscene('c-intro');
    engine.step(60);
    active = false;
    engine.step(20 * 60);
    expect(audio.probe().cuesFired).toEqual([]);
    expect(audio.cues.pendingCount).toBe(0);
    audio.dispose();
  });
});

describe('mission audio: musket events', () => {
  it('plays a sound for each musket bus event', () => {
    const { engine, audio, ctx } = setup();
    const bus = engine.bus;
    bus.emit('weapon.panFlash', {});
    bus.emit('weapon.fired', { x: 0, y: 1.6, z: 0, hangfire: false, sigmaMrad: 10 });
    bus.emit('weapon.click', {});
    bus.emit('weapon.misfire', { kind: 'flash-in-pan', chance: 0.1 });
    bus.emit('weapon.stage', { stage: 'prime', seconds: 2 });
    bus.emit('weapon.stage', { stage: 'ram', seconds: 3 });
    bus.emit('weapon.reloaded', {});
    bus.emit('weapon.impact', {
      x: 4,
      y: 1,
      z: -60,
      target: 'red-1',
      range: 60,
      damage: 1,
      seconds: 0.2,
    });
    bus.emit('weapon.impact', {
      x: 5,
      y: 0,
      z: -40,
      target: null,
      range: 40,
      damage: 0,
      seconds: 0.1,
    });
    engine.step(1);
    const names = audio.probe().requests.map((r) => r.sound);
    expect(names).toEqual([
      'wpn-pan-flash',
      'wpn-musket-report',
      'wpn-lock-click',
      'wpn-misfire-fizz',
      'wpn-pour',
      'wpn-ram',
      'wpn-ready',
      'wpn-impact-body',
      'wpn-impact-ground',
    ]);
    expect(audio.probe().requests.every((r) => r.result === 'played')).toBe(true);
    // Only the impacts are positional.
    expect(ctx.panners).toHaveLength(2);
    expect(ctx.panners[0]!.positionZ.value).toBe(-60);
    audio.dispose();
  });
});

describe('mission audio: bayonet (E-24)', () => {
  it('plays steel on fixing and the draw on removing; a cancelled drill and the end phases are silent', () => {
    const { engine, audio } = setup();
    const bus = engine.bus;
    bus.emit('weapon.bayonet', { phase: 'fixing' });
    bus.emit('weapon.bayonet', { phase: 'fixed' });
    bus.emit('weapon.bayonet', { phase: 'removing' });
    bus.emit('weapon.bayonet', { phase: 'off' });
    bus.emit('weapon.bayonet', { phase: 'off', cancelled: true });
    engine.step(1);
    expect(audio.probe().requests.map((r) => r.sound)).toEqual([
      'wpn-bayonet-fix',
      'wpn-bayonet-remove',
    ]);
    expect(audio.probe().requests.every((r) => r.result === 'played')).toBe(true);
    audio.dispose();
  });
});

describe('mission audio: butt stroke (AU-BUTT)', () => {
  it('plays the swing on the wind-up, the blow on a hit, and nothing for a blow into the air', () => {
    const { engine, audio } = setup();
    const bus = engine.bus;
    bus.emit('weapon.melee', { phase: 'swing', cancelledReload: false });
    bus.emit('weapon.melee', { phase: 'strike', cancelledReload: false });
    engine.step(1);
    expect(audio.probe().requests.map((r) => r.sound)).toEqual(['wpn-butt-swing']);
    bus.emit('weapon.melee', { phase: 'swing', cancelledReload: true });
    bus.emit('weapon.melee', { phase: 'strike', cancelledReload: true });
    bus.emit('weapon.meleeHit', { target: 'red-1', npc: 'npc-3', outcome: 'down', distance: 1.1 });
    bus.emit('weapon.meleeBlocked', { reason: 'busy' });
    engine.step(1);
    expect(audio.probe().requests.map((r) => r.sound)).toEqual([
      'wpn-butt-swing',
      'wpn-butt-swing',
      'wpn-butt-blow',
    ]);
    expect(audio.probe().requests.every((r) => r.result === 'played')).toBe(true);
    audio.dispose();
  });

  it('has an Audio panel folder that plays both sounds', () => {
    const { engine, audio } = setup();
    const labels: string[] = [];
    const actions = new Map<string, () => void>();
    const c: DebugControls = {
      number: () => undefined,
      toggle: () => undefined,
      button: (l, fn) => {
        labels.push(l);
        actions.set(l, fn);
      },
      text: (l) => labels.push(l),
      folder: (t) => {
        labels.push(`[${t}]`);
        return c;
      },
    };
    engine.debug
      .entries()
      .find(([name]) => name === 'Audio')![1](c);
    expect(labels).toEqual(
      expect.arrayContaining(['play swing', 'play blow', 'play swing then blow']),
    );
    actions.get('play swing')!();
    actions.get('play blow')!();
    expect(audio.probe().requests.map((r) => `${r.sound}:${r.source}`)).toEqual([
      'wpn-butt-swing:debug',
      'wpn-butt-blow:debug',
    ]);
    audio.dispose();
  });
});

describe('mission audio: listener, ids and panel', () => {
  it('feeds the listener pose each frame', () => {
    const { engine, ctx, audio } = setup();
    engine.frame(0);
    engine.frame(16);
    expect(ctx.listener.positionY.value).toBeCloseTo(1.7);
    expect(ctx.listener.forwardZ.value).toBeCloseTo(-1);
    audio.dispose();
  });

  it('finds the sounds a mission names in actions and cues', () => {
    const def = missionWithCues();
    def.triggers.push({
      id: 't-knock',
      when: { type: 'flag', flag: 'x', is: true },
      actions: [{ do: 'playSound', sound: 'snd-door-knock', at: 'm-church' }],
    } as never);
    expect(missionSoundIds(def).sort()).toEqual(
      ['snd-alarm-gun', 'snd-bell-distant', 'snd-door-knock'].sort(),
    );
  });

  it('registers an Audio debug panel with buses, voices and the last sounds', () => {
    const { engine, audio } = setup();
    audio.playSound('snd-door-knock');
    const labels: string[] = [];
    const values: string[] = [];
    const c: DebugControls = {
      number: (l, get) => {
        labels.push(l);
        values.push(String(get()));
      },
      toggle: (l, get) => {
        labels.push(l);
        values.push(String(get()));
      },
      button: (l) => labels.push(l),
      text: (l, get) => {
        labels.push(l);
        values.push(get());
      },
      folder: (t) => {
        labels.push(`[${t}]`);
        return c;
      },
    };
    const builder = engine.debug.entries().find(([name]) => name === 'Audio')?.[1];
    expect(builder).toBeDefined();
    builder!(c);
    expect(labels).toEqual(
      expect.arrayContaining(['master level', 'sfx mute', 'voices', '[Last sounds]', '#10']),
    );
    expect(values.some((v) => v.includes('snd-door-knock'))).toBe(true);
    audio.dispose();
  });
});

describe('mission audio: looping beds (playSound loop, stopSound)', () => {
  it('re-lays a bed end to end until it is stopped, and drops it when the mission ends', () => {
    const { engine, audio } = setup();
    const plays = (): number =>
      audio.probe().requests.filter((r) => r.sound === 'snd-fire-crackle').length;
    audio.playSound('snd-fire-crackle', undefined, true);
    expect(plays()).toBe(0); // laid by the step system, not at once
    engine.step(1);
    expect(plays()).toBe(1);
    // A recipe is a few seconds long: 30 s of play re-lays it several times.
    engine.step(30 * 60);
    expect(plays()).toBeGreaterThanOrEqual(3);
    audio.stopSound('snd-fire-crackle');
    const n = plays();
    engine.step(30 * 60);
    expect(plays()).toBe(n);
    // A second bed ends with the mission.
    audio.playSound('snd-fire-crackle', undefined, true);
    engine.step(2);
    engine.bus.emit('mission.ended', { kind: 'pass', grade: 'A' } as never);
    engine.step(2);
    const m = plays();
    engine.step(30 * 60);
    expect(plays()).toBe(m);
    audio.dispose();
  });

  it('does not run a bed on paused time', () => {
    const { engine, audio } = setup();
    audio.playSound('snd-fire-crackle', undefined, true);
    engine.setPaused(true);
    engine.step(600);
    expect(audio.probe().requests.filter((r) => r.sound === 'snd-fire-crackle')).toHaveLength(0);
    audio.dispose();
  });
});
