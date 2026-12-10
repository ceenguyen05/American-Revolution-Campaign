import { describe, expect, it } from 'vitest';
import { AudioBackend } from '../../src/audio/backend';
import { Music, MUSIC_MAX_VOICES } from '../../src/audio/music/director';
import { CUES, planCue } from '../../src/audio/music/score';
import { FakeAudioContext, FakeGain, FakeSource } from './fixtures/fake-audio';

/** A source that remembers when it was told to start. */
class TimedSource extends FakeSource {
  startedAt: number | null = null;
  override start(when?: number): void {
    this.started = true;
    this.startedAt = when ?? 0;
  }
}

/** A gain whose ramps are recorded. */
class RampGain extends FakeGain {
  ramps: Array<[string, number, number]> = [];
  constructor() {
    super();
    this.gain.setValueAtTime = (v: number, t: number) => void this.ramps.push(['set', v, t]);
    this.gain.linearRampToValueAtTime = (v: number, t: number) =>
      void this.ramps.push(['ramp', v, t]);
  }
}

class MusicContext extends FakeAudioContext {
  readonly timed: TimedSource[] = [];
  readonly ramped: RampGain[] = [];
  override createBufferSource(): FakeSource {
    const s = new TimedSource();
    this.timed.push(s);
    return s;
  }
  override createGain(): FakeGain {
    const g = new RampGain();
    this.ramped.push(g);
    return g;
  }
}

const SLOW = 60_000;

function setup(running = true) {
  const ctx = new MusicContext();
  if (running) ctx.state = 'running';
  const backend = new AudioBackend({ createContext: () => ctx });
  backend.unlock();
  if (!running) ctx.state = 'suspended';
  let wall = 1_000;
  let timers = 0;
  let cleared = 0;
  const music = new Music(backend, {
    timer: () => {
      timers++;
      return () => void cleared++;
    },
    clock: () => wall,
  });
  const advance = (seconds: number, step = 0.1): void => {
    for (let t = 0; t < seconds - 1e-9; t += step) {
      ctx.currentTime += Math.min(step, seconds - t);
      music.tick();
    }
  };
  return {
    ctx,
    backend,
    music,
    advance,
    timers: () => timers,
    cleared: () => cleared,
    wall: (ms: number) => void (wall += ms),
  };
}

describe('music director: starting', () => {
  it('starts a cue on the music bus and schedules sources on the audio clock', () => {
    const { ctx, music, backend } = setup();
    ctx.currentTime = 5;
    expect(music.play('march', { source: 'test' })).toBe('started');
    expect(music.current()).toBe('march');
    expect(music.currentSource()).toBe('test');
    // First chunk (two bars, about two seconds) is scheduled now: fife and drums.
    const starts = ctx.timed.map((s) => s.startedAt!);
    expect(starts).toHaveLength(2);
    for (const t of starts) expect(t).toBeCloseTo(5.06, 6);
    expect(backend.getBus('music')).toBeTruthy();
    const cueGain = ctx.ramped.at(-1)!;
    expect(cueGain.connections).toContain(backend.getBus('music'));
  });

  it(
    'schedules each later chunk a little ahead of its start time, from the cue start',
    () => {
      const { ctx, music, advance } = setup();
      ctx.currentTime = 0;
      music.play('march');
      const plan = planCue(CUES.march, 0.06);
      advance(10);
      const starts = [...new Set(ctx.timed.map((s) => +s.startedAt!.toFixed(4)))];
      // One start time per chunk reached so far, equal to the chunk's planned start.
      const reached = plan.chunks.filter((c) => c.start <= 10 + 0.6);
      expect(starts).toEqual(reached.map((c) => +Math.max(c.start, 0).toFixed(4)));
    },
    SLOW,
  );

  it('waits for the first gesture, then starts', () => {
    const { music, ctx, advance, timers } = setup(false);
    expect(music.play('title', { pendingMs: Infinity })).toBe('pending');
    expect(music.current()).toBeNull();
    expect(music.probe().pending).toBe('title');
    expect(timers()).toBe(1);
    advance(0.5);
    expect(music.current()).toBeNull();
    ctx.state = 'running';
    advance(0.2);
    expect(music.current()).toBe('title');
    expect(music.probe().pending).toBeNull();
  });

  it('drops a pending request that has gone stale', () => {
    const { music, ctx, advance, wall } = setup(false);
    music.play('choice', { pendingMs: 2000 });
    wall(2500);
    ctx.state = 'running';
    advance(0.3);
    expect(music.current()).toBeNull();
    expect(music.probe().pending).toBeNull();
  });

  it('ignores an unknown cue', () => {
    const { music } = setup();
    expect(music.play('nonsense')).toBe('unknown');
    expect(music.current()).toBeNull();
    expect(music.probe().requests.at(-1)).toMatchObject({ cue: 'nonsense', result: 'unknown' });
  });

  it('honours a start delay', () => {
    const { ctx, music, advance } = setup();
    ctx.currentTime = 2;
    music.play('muster-call', { delayMs: 2400 });
    expect(ctx.timed).toHaveLength(0); // first chunk is more than the lookahead away
    advance(2);
    expect(ctx.timed.length).toBeGreaterThan(0);
    expect(ctx.timed[0]!.startedAt!).toBeCloseTo(2 + 0.06 + 2.4, 6);
  });
});

describe('music director: crossfade without stacking', () => {
  it('fades the old cue out while the new one fades in, and never runs two of the same', () => {
    const { ctx, music, advance } = setup();
    music.play('march', { fadeMs: 1000 });
    advance(1);
    expect(music.play('march')).toBe('same');
    expect(music.probe().fading).toEqual([]);
    const marchGain = ctx.ramped.at(-1)!;
    expect(music.play('choice', { fadeMs: 1500 })).toBe('started');
    expect(music.current()).toBe('choice');
    expect(music.probe().fading).toEqual(['march']);
    // The march gain ramps to zero over 1.5 s from now, the choice gain from zero up.
    const now = ctx.currentTime;
    expect(marchGain.ramps.at(-1)).toEqual(['ramp', 0, now + 1.5]);
    const choiceGain = ctx.ramped.at(-1)!;
    expect(choiceGain.ramps[0]![1]).toBe(0);
    expect(choiceGain.ramps.at(-1)![1]).toBeCloseTo(CUES.choice.gain, 9);
    // After the fade the old cue is gone and its sources are stopped.
    advance(2);
    expect(music.probe().fading).toEqual([]);
    expect(marchGain.disconnected).toBe(true);
    expect(ctx.timed.filter((s) => s.stopped).length).toBeGreaterThan(0);
    expect(music.current()).toBe('choice');
  });

  it('keeps at most one cue fading: a third request cuts the oldest short', () => {
    const { music, ctx } = setup();
    music.play('march', { fadeMs: 4000 });
    music.play('choice', { fadeMs: 4000 });
    music.play('history-note', { fadeMs: 4000 });
    const probe = music.probe();
    expect(probe.current).toBe('history-note');
    expect(probe.fading).toEqual(['choice']);
    // The march was cut immediately.
    expect(ctx.ramped.filter((g) => g.disconnected).length).toBeGreaterThanOrEqual(1);
  });

  it('stop fades the current cue out and leaves silence', () => {
    const { music, advance } = setup();
    music.play('outcome-good');
    advance(0.5);
    music.stop(500);
    expect(music.current()).toBeNull();
    expect(music.probe().fading).toEqual(['outcome-good']);
    advance(1);
    expect(music.probe().fading).toEqual([]);
    expect(music.probe().voices).toBe(0);
  });
});

describe('music director: cues end on their own', () => {
  it(
    'a march plays its bars, then is silent with no voices and no timer left',
    () => {
      const { ctx, music, advance, cleared, timers } = setup();
      ctx.currentTime = 0;
      music.play('march');
      expect(timers()).toBe(1);
      const end = 0.06 + CUES.march.bars * (60 / CUES.march.bpm) * CUES.march.beatsPerBar;
      advance(end - 0.5);
      expect(music.current()).toBe('march');
      advance(3);
      expect(music.current()).toBeNull();
      expect(music.probe().voices).toBe(0);
      expect(cleared()).toBe(1);
      // Nothing was scheduled past the cue's end.
      const last = Math.max(...ctx.timed.map((s) => s.startedAt!));
      expect(last).toBeLessThan(end);
    },
    SLOW,
  );

  it(
    'every cue finishes by itself',
    () => {
      for (const id of Object.keys(CUES)) {
        const { ctx, music, advance } = setup();
        music.play(id);
        const def = CUES[id as keyof typeof CUES];
        const length = (def.bars * 240) / def.bpm;
        advance(length + 4, 0.25);
        expect(music.current(), id).toBeNull();
        expect(music.probe().voices, id).toBe(0);
        expect(ctx.ramped.at(-1)!.disconnected, id).toBe(true);
      }
    },
    SLOW,
  );

  it(
    'a muster starts again from the top when replayed after it ended',
    () => {
      const { music, advance } = setup();
      music.play('muster');
      advance(30, 0.25);
      expect(music.current()).toBeNull();
      expect(music.play('muster')).toBe('started');
      expect(music.current()).toBe('muster');
    },
    SLOW,
  );
});

describe('music director: voices', () => {
  it(
    'stays inside its own voice cap through a crossfade',
    () => {
      const { music, advance } = setup();
      let worst = 0;
      const watch = (): number => (worst = Math.max(worst, music.probe().voices));
      music.play('outcome-grim');
      for (let i = 0; i < 100; i++) {
        advance(0.1);
        watch();
      }
      music.play('title', { fadeMs: 2000 });
      for (let i = 0; i < 150; i++) {
        advance(0.1);
        watch();
      }
      expect(worst).toBeLessThanOrEqual(MUSIC_MAX_VOICES);
      expect(worst).toBeGreaterThan(0);
    },
    SLOW,
  );

  it('counts a layer it had to drop at the cap', () => {
    const ctx = new MusicContext();
    ctx.state = 'running';
    const backend = new AudioBackend({ createContext: () => ctx });
    backend.unlock();
    const music = new Music(backend, { timer: null, maxVoices: 2 });
    music.play('outcome-grim'); // bar 0: drums and pad
    expect(music.probe().voices).toBe(2);
    ctx.currentTime = 5; // bar 1 adds the fife while bar 0 still rings: over the cap
    music.tick();
    expect(music.probe().voices).toBeLessThanOrEqual(2);
    expect(music.probe().counts.dropped).toBeGreaterThan(0);
  });

  it('does not use the sound-effect pool', () => {
    const { backend, music } = setup();
    music.play('march');
    expect(backend.activeVoices).toBe(0);
  });
});

describe('music director: mute and levels', () => {
  it('does not start while the music bus is muted', () => {
    const { backend, music, ctx } = setup();
    backend.setMuted('music', true);
    expect(music.play('choice')).toBe('muted');
    expect(music.current()).toBeNull();
    expect(ctx.timed).toHaveLength(0);
    expect(music.probe().muted).toBe(true);
    backend.setMuted('music', false);
    expect(music.play('choice')).toBe('started');
  });

  it('does not start while the master is muted or the slider is at zero', () => {
    const { backend, music } = setup();
    backend.setMuted('master', true);
    expect(music.play('choice')).toBe('muted');
    backend.setMuted('master', false);
    backend.setBusGain('music', 0);
    expect(music.play('choice')).toBe('muted');
    backend.setBusGain('music', 0.4);
    expect(music.play('choice')).toBe('started');
    expect(music.probe().busGain).toBeCloseTo(0.4, 9);
  });

  it('stops a playing cue once the bus is muted (no work for silence)', () => {
    const { backend, music, advance } = setup();
    music.play('march');
    advance(0.5);
    backend.setMuted('music', true);
    advance(0.3);
    expect(music.current()).toBeNull();
    advance(0.5);
    expect(music.probe().voices).toBe(0);
  });

  it('leaves the bus level to the slider and renders buffers', () => {
    const { backend, music, ctx } = setup();
    backend.setBusGain('music', 0.25);
    music.play('title');
    expect(backend.getBus('music')!.gain.value).toBe(0.25);
    expect(ctx.buffersMade).toBeGreaterThan(0);
  });

  it('reports blocked when Web Audio is missing', () => {
    const backend = new AudioBackend({ createContext: () => null });
    backend.unlock();
    const music = new Music(backend, { timer: null });
    expect(music.play('title')).toBe('blocked');
  });

  it('dispose stops everything and the backend dispose reaches it', () => {
    const { backend, music, ctx } = setup();
    music.play('title');
    backend.dispose();
    expect(music.current()).toBeNull();
    expect(ctx.timed.every((s) => s.stopped)).toBe(true);
  });
});
