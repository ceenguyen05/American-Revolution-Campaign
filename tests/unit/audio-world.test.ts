import { describe, expect, it } from 'vitest';
import { Ambience, ambientVoices, HUSH_SECONDS } from '../../src/audio/ambience';
import { airCutoff, AudioBackend, type ParamLike } from '../../src/audio/backend';
import { Footsteps, surfaceFor } from '../../src/audio/footsteps';
import { createAudioHost } from '../../src/audio/host';
import { createMissionAudio } from '../../src/audio/mission-audio';
import { getRecipe } from '../../src/audio/sounds';
import { GUN_STAGE_SOUNDS, SHOTS_PER_WINDOW, worldSoundIds } from '../../src/audio/world-audio';
import { Engine } from '../../src/core/engine';
import { parseFlags } from '../../src/core/flags';
import { FakeAudioContext, FakeSource, runningContext } from './fixtures/fake-audio';
import { sampleMission } from './fixtures/sample-mission';

const param = (value = 0): ParamLike => ({ value });
const node = () => ({
  to: [] as unknown[],
  connect(d: unknown) {
    this.to.push(d);
    return d;
  },
  disconnect() {},
});

/** The fake context plus the optional nodes: filter, limiter, convolver, and timed sources. */
class FullContext extends FakeAudioContext {
  readonly filters: Array<ReturnType<typeof node> & { frequency: ParamLike }> = [];
  readonly limiters: unknown[] = [];
  readonly convolvers: unknown[] = [];
  readonly starts: number[] = [];
  readonly rates: ParamLike[] = [];
  override state = 'running';
  createBiquadFilter() {
    const f = { ...node(), to: [] as unknown[], type: '', frequency: param(), Q: param() };
    this.filters.push(f);
    return f;
  }
  createDynamicsCompressor() {
    const c = {
      ...node(),
      to: [] as unknown[],
      threshold: param(),
      knee: param(),
      ratio: param(),
      attack: param(),
      release: param(),
    };
    this.limiters.push(c);
    return c;
  }
  createConvolver() {
    const c = { ...node(), to: [] as unknown[], buffer: null as unknown };
    this.convolvers.push(c);
    return c;
  }
  override createBufferSource() {
    const s = super.createBufferSource() as FakeSource & { playbackRate: ParamLike };
    s.playbackRate = param(1);
    this.rates.push(s.playbackRate);
    s.start = (when?: number) => {
      s.started = true;
      this.starts.push(when ?? 0);
    };
    return s;
  }
}

function backend(ctx: FakeAudioContext, lowQuality = false): AudioBackend {
  const b = new AudioBackend({ createContext: () => ctx, lowQuality });
  b.unlock();
  b.setListener({ x: 0, y: 1.6, z: 0, heading: 0, pitch: 0 });
  return b;
}

const buffers = (ctx: FakeAudioContext): unknown[] => ctx.sources.map((s) => s.buffer);

describe('variation', () => {
  it('never plays the same take twice running and varies the rate', () => {
    const ctx = new FullContext();
    const b = backend(ctx);
    for (let i = 0; i < 8; i++) b.play('wpn-musket-report');
    const played = buffers(ctx);
    expect(new Set(played).size).toBeGreaterThan(2);
    for (let i = 1; i < played.length; i++) expect(played[i]).not.toBe(played[i - 1]);
    expect(new Set(ctx.rates.map((r) => r.value)).size).toBeGreaterThan(4);
    for (const r of ctx.rates) expect(Math.abs(r.value - 1)).toBeLessThanOrEqual(0.04);
  });

  it('keeps fewer takes on the Low preset', () => {
    expect(backend(new FullContext()).takes('wpn-musket-report')).toBe(4);
    expect(backend(new FullContext(), true).takes('wpn-musket-report')).toBe(2);
    expect(backend(new FullContext()).takes('snd-door-knock')).toBe(1);
    expect(backend(new FullContext()).takes('snd-nope')).toBe(0);
  });

  it('renders a different take from each variant seed', () => {
    const recipe = getRecipe('snd-step-dirt')!;
    const a = recipe.render(8000, 0);
    const b = recipe.render(8000, 1);
    expect(Array.from(a)).not.toEqual(Array.from(b));
    expect(Array.from(recipe.render(8000, 1))).toEqual(Array.from(b));
  });
});

describe('distance, place and limiting', () => {
  it('dulls and delays gunfire by distance, and leaves near sounds alone', () => {
    const ctx = new FullContext();
    const b = backend(ctx);
    b.play('wpn-musket-near', { position: { x: 0, y: 1.6, z: -10 } });
    expect(ctx.filters).toHaveLength(0);
    b.play('wpn-musket-far', { position: { x: 0, y: 1.6, z: -343 } });
    expect(ctx.filters).toHaveLength(1);
    expect(ctx.filters[0]!.frequency.value).toBeLessThan(6000);
    expect(ctx.starts.at(-1)).toBeCloseTo(1, 1);
  });

  it('muffles an occluded sound', () => {
    expect(airCutoff(5)).toBeNull();
    expect(airCutoff(5, true)).toBe(750);
    expect(airCutoff(10_000)).toBe(900);
    expect(airCutoff(100)!).toBeGreaterThan(airCutoff(400)!);
  });

  it('puts a limiter on the master and one reverb on the effects, none on Low', () => {
    const ctx = new FullContext();
    const b = backend(ctx);
    expect(ctx.limiters).toHaveLength(1);
    b.play('wpn-musket-report');
    b.play('wpn-musket-report');
    expect(ctx.convolvers).toHaveLength(1);
    const low = new FullContext();
    backend(low, true).play('wpn-musket-report');
    expect(low.convolvers).toHaveLength(0);
  });
});

describe('voice priority', () => {
  it('gives up a short sound before a bed, and holds a group to its cap', () => {
    const ctx = runningContext();
    const b = new AudioBackend({ createContext: () => ctx, maxVoices: 3 });
    b.unlock();
    b.play('snd-brook');
    b.play('snd-door-knock');
    b.play('snd-dog-bark');
    b.play('snd-lantern-clink');
    expect(b.activeSounds()).toEqual(['snd-brook', 'snd-dog-bark', 'snd-lantern-clink']);
    b.stopAll();
    for (let i = 0; i < 5; i++) b.play('snd-step-dirt', { group: 'feet', groupCap: 2 });
    expect(b.activeVoices).toBe(2);
  });

  it('counts quiet sounds without filling the request log', () => {
    const b = backend(runningContext());
    b.play('snd-step-grass', { quiet: true });
    b.play('snd-step-grass', { quiet: true });
    expect(b.requests()).toHaveLength(0);
    expect(b.tallies()).toEqual({ 'snd-step-grass': 2 });
  });
});

describe('footsteps', () => {
  const walk = (speed: number, seconds: number, eye = 1.65) => {
    const feet = new Footsteps();
    let steps = 0;
    let gain = 0;
    for (let i = 0; i <= seconds * 60; i++) {
      const fall = feet.update((i * speed) / 60, 0, 0, eye, 1 / 60);
      if (fall) {
        steps++;
        gain = fall.gain;
      }
    }
    return { steps, gain };
  };

  it('steps at a walking cadence, faster and louder at a run, softer crouched', () => {
    const slow = walk(2, 10);
    expect(slow.steps).toBeGreaterThan(18);
    expect(slow.steps).toBeLessThan(28);
    const fast = walk(4.5, 10);
    expect(fast.steps).toBeGreaterThan(slow.steps);
    expect(fast.gain).toBeGreaterThan(slow.gain);
    expect(walk(1.1, 10, 1.1).gain).toBeLessThan(walk(1.1, 10).gain);
    expect(walk(0, 10).steps).toBe(0);
  });

  it('hears no step in a teleport', () => {
    const feet = new Footsteps();
    feet.update(0, 0, 0, 1.6, 1 / 60);
    expect(feet.update(50, 0, 0, 1.6, 1 / 60)).toBeNull();
  });

  it('takes the ground from season, weather and place', () => {
    const at = (id: string, season: 'summer' | 'winter' | 'autumn', weather: 'clear' | 'rain') =>
      surfaceFor({ id, environment: { season, weather, startHour: 9 } });
    expect(at('a1-the-walk', 'summer', 'clear')).toBe('grass');
    expect(at('a1-below-deck', 'summer', 'clear')).toBe('wood');
    expect(at('a5-valley-forge', 'winter', 'clear')).toBe('snow');
    expect(at('a2-edge-hill', 'autumn', 'rain')).toBe('mud');
    expect(at('a3-teapot', 'autumn', 'clear')).toBe('stone');
  });
});

describe('ambience', () => {
  const day = { season: 'summer', hour: 10, weather: 'clear', interior: false } as const;
  const calls = (a: Ambience, seconds: number): string[] => {
    const out: string[] = [];
    for (let i = 0; i < seconds * 10; i++) {
      const c = a.update(0.1);
      if (c) out.push(c.sound);
    }
    return out;
  };

  it('has birds by day, owl and crickets by night, only timber below deck', () => {
    const ids = (s: Parameters<typeof ambientVoices>[0]) => ambientVoices(s).map((v) => v.sound);
    expect(ids(day)).toContain('snd-bird-song');
    expect(ids({ ...day, hour: 23 })).toEqual(
      expect.arrayContaining(['snd-owl-hoot', 'snd-cricket-chirp']),
    );
    expect(ids({ ...day, season: 'spring', hour: 23 })).not.toContain('snd-cricket-chirp');
    expect(ids({ ...day, season: 'spring', hour: 4.5 })).toContain('snd-bird-song');
    expect(ids({ ...day, season: 'winter' })).not.toContain('snd-bird-song');
    expect(ids({ ...day, weather: 'rain' })).toEqual(['snd-wind-gust']);
    expect(ids({ ...day, interior: true })).toEqual(['snd-timber-tick']);
  });

  it('calls now and then, and the birds stop after gunfire', () => {
    const a = new Ambience(day);
    expect(calls(a, 120).length).toBeGreaterThan(10);
    a.hush();
    expect(calls(a, HUSH_SECONDS - 1)).not.toContain('snd-bird-song');
  });

  it('names only sounds the library has', () => {
    for (const hour of [2, 10])
      for (const season of ['summer', 'winter'] as const)
        for (const interior of [false, true])
          for (const v of ambientVoices({ ...day, hour, season, interior }))
            expect(getRecipe(v.sound), v.sound).toBeDefined();
  });
});

describe('world events', () => {
  function setup() {
    const engine = new Engine({ flags: parseFlags('?test=1', () => 'seed-x'), scheduler: null });
    const ctx = runningContext();
    const at = { x: 0, y: 0, z: 0 };
    engine.addCommand('player.pose', () => ({ ...at }));
    const def = sampleMission();
    const audio = createMissionAudio({
      engine,
      def,
      listener: () => ({ x: at.x, y: 1.65, z: at.z, heading: 0, pitch: 0 }),
      createContext: () => ctx,
      gestureTarget: null,
    });
    audio.backend.unlock();
    const run = (seconds: number, speed = 0): void => {
      for (let i = 0; i < seconds * 60; i++) {
        at.x += speed / 60;
        engine.step(1);
      }
    };
    return { engine, ctx, audio, run, def };
  }
  const tally = (a: ReturnType<typeof setup>['audio'], id: string): number =>
    a.backend.tallies()[id] ?? 0;

  it('sounds the feet while walking, not while on a horse', () => {
    const { audio, run, def, engine } = setup();
    const id = `snd-step-${surfaceFor(def)}`;
    run(3, 2);
    const walked = tally(audio, id);
    expect(walked).toBeGreaterThan(3);
    engine.addCommand('horse.seated', () => true);
    run(3, 2);
    expect(tally(audio, id)).toBe(walked);
  });

  it('sounds other men firing, near and far, a volley held to a few reports', () => {
    const { audio, engine, run } = setup();
    const shot = (npc: string, z: number): void =>
      engine.bus.emit('npc.fired', { npc, by: 'x', x: 0, y: 0, z, salute: false });
    shot('a', -20);
    run(0.5);
    shot('b', -300);
    run(0.5);
    expect(tally(audio, 'wpn-musket-near')).toBe(1);
    expect(tally(audio, 'wpn-musket-far')).toBe(1);
    for (let i = 0; i < 40; i++) shot(`v${i}`, -20);
    run(0.1);
    expect(tally(audio, 'wpn-musket-near')).toBe(1 + SHOTS_PER_WINDOW);
  });

  it('sounds the horse, the boat and a hit on the player', () => {
    const { audio, engine, run } = setup();
    engine.bus.emit('horse.beat', { gait: 'trot', x: 2, z: 2 });
    engine.bus.emit('horse.fell', {
      cause: 'stumble',
      falls: 1,
      ridden: true,
      x: 2,
      z: 2,
    });
    engine.bus.emit('boat.stroke', { gear: 'steady', x: 0, z: 0 });
    engine.bus.emit('npc.playerHit', { damage: 10, health: 90, x: 0, z: -30 });
    run(1);
    for (const id of ['snd-horse-fall', 'snd-horse-neigh', 'snd-oar-stroke', 'wpn-player-hit'])
      expect(tally(audio, id), id).toBe(1);
    expect(Object.keys(audio.backend.tallies()).some((k) => k.startsWith('snd-hoof-'))).toBe(true);
  });

  it('sounds each new stage of a gun drill', () => {
    const { audio, engine, run } = setup();
    let stage = 'sponge';
    engine.addCommand('level.guns', () => [{ id: 'g', x: 0, y: 0, z: -8 }]);
    engine.addCommand('gun', () => ({ pieces: [{ id: 'g', stage, crew: 3 }] }));
    run(0.5);
    expect(tally(audio, 'snd-gun-sponge')).toBe(0);
    for (const next of ['load', 'prime', 'fire', 'runup']) {
      stage = next;
      run(0.5);
      expect(tally(audio, GUN_STAGE_SOUNDS[next]!), next).toBe(1);
    }
  });

  it('rings the ear after a near gun, a canister round sounds as canister, a far gun does not ring', () => {
    const { audio, engine, run } = setup();
    engine.bus.emit('gun.fired', { gun: 'g', x: 0, y: 1.5, z: -60 });
    run(0.5);
    expect(tally(audio, 'snd-ear-ring')).toBe(0);
    engine.bus.emit('gun.fired', { gun: 'g', x: 0, y: 1.5, z: -6, variant: 'canister' });
    run(0.5);
    expect(tally(audio, 'snd-ear-ring')).toBe(1);
    const heard = audio.backend.activeSounds();
    expect(heard).toContain('snd-canister');
    expect(heard).toContain('snd-gun-fire');
  });

  it('loads canister with the tin and sounds a near man working his musket', () => {
    const { audio, engine, run } = setup();
    let stage = 'prime';
    engine.addCommand('level.guns', () => [{ id: 'g', x: 0, y: 0, z: -8 }]);
    engine.addCommand('gun', () => ({
      pieces: [{ id: 'g', stage, crew: 3, variant: 'canister' }],
    }));
    run(0.5);
    stage = 'load';
    run(0.5);
    expect(tally(audio, 'snd-gun-canister-load')).toBe(1);
    expect(tally(audio, 'snd-gun-load')).toBe(0);
    engine.bus.emit('npc.handling', { npc: 'a', what: 'ram', x: 0, y: 1.3, z: -12 });
    engine.bus.emit('npc.handling', { npc: 'b', what: 'ram', x: 0, y: 1.3, z: -200 });
    run(0.2);
    expect(tally(audio, 'wpn-ram')).toBe(1);
  });

  it('asks the level which ground it is on', () => {
    const { audio, engine, run } = setup();
    engine.addCommand('level.surfaceAt', () => 'wood');
    run(3, 2);
    expect(tally(audio, 'snd-step-wood')).toBeGreaterThan(3);
  });

  it('warms only sounds the library has', () => {
    for (const id of [...worldSoundIds(sampleMission()), ...Object.values(GUN_STAGE_SOUNDS)])
      expect(getRecipe(id), id).toBeDefined();
  });
});

describe('menu tick', () => {
  class Control extends EventTarget {
    closest(): unknown {
      return this;
    }
  }

  it('ticks on a pressed control, and not after the host is disposed', () => {
    const target = new Control();
    const host = createAudioHost({ createContext: () => runningContext(), gestureTarget: target });
    target.dispatchEvent(new Event('pointerdown'));
    target.dispatchEvent(new Event('click'));
    expect(host.backend.tallies()).toEqual({ 'snd-ui-click': 1 });
    host.dispose();
    target.dispatchEvent(new Event('click'));
    expect(host.backend.tallies()).toEqual({ 'snd-ui-click': 1 });
  });
});
