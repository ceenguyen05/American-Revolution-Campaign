import { describe, expect, it } from 'vitest';
import { AudioBackend } from '../../src/audio/backend';
import { audioEnabled, createAudioHost } from '../../src/audio/host';
import { createMissionAudio } from '../../src/audio/mission-audio';
import { createLazyMusic } from '../../src/audio/music/lazy';
import { applyMoment, momentAction, outcomeCue, soundCue } from '../../src/audio/music/moments';
import type { MusicPlayOptions, MusicPort } from '../../src/audio/music/types';
import { Engine } from '../../src/core/engine';
import { parseFlags } from '../../src/core/flags';
import type { DebugControls } from '../../src/core/debug/registry';
import { CUE_IDS, type CueId } from '../../src/audio/music/types';
import { runningContext } from './fixtures/fake-audio';
import { sampleMission } from './fixtures/sample-mission';

describe('moment to cue mapping', () => {
  it('maps the key moments', () => {
    expect(momentAction('choiceShown')).toEqual({ do: 'play', cue: 'choice', fadeMs: 1500 });
    expect(momentAction('historyNote')).toEqual({ do: 'play', cue: 'history-note', fadeMs: 1500 });
    expect(momentAction('outcome', { outcome: 'pass', grade: 'A' })).toMatchObject({
      do: 'play',
      cue: 'outcome-good',
    });
  });

  it('picks the grim outcome for a failure, a different history or a D', () => {
    expect(outcomeCue({ outcome: 'fail' })).toBe('outcome-grim');
    expect(outcomeCue({ outcome: 'whatif', grade: 'S' })).toBe('outcome-grim');
    expect(outcomeCue({ outcome: 'pass', grade: 'D' })).toBe('outcome-grim');
    for (const g of ['S', 'A', 'B', 'C', null]) {
      expect(outcomeCue({ outcome: 'pass', grade: g })).toBe('outcome-good');
    }
    expect(outcomeCue()).toBe('outcome-good');
  });

  it('lets the choice cue go when the choice is made, and only then', () => {
    expect(momentAction('choiceResolved', {}, 'choice')).toEqual({ do: 'stop', fadeMs: 1000 });
    expect(momentAction('choiceResolved', {}, 'march')).toBeNull();
    expect(momentAction('choiceResolved', {}, null)).toBeNull();
  });

  it('cutscenes: hymns stand down at the start, cutscene music ends with the cutscene', () => {
    expect(momentAction('cutsceneStarted', { cutscene: 'c-x' }, 'choice')).toMatchObject({
      do: 'stop',
    });
    expect(momentAction('cutsceneStarted', { cutscene: 'c-x' }, 'march')).toBeNull();
    expect(momentAction('cutsceneStarted', { cutscene: 'c-x' }, null)).toBeNull();
    expect(
      momentAction('cutsceneEnded', { cutscene: 'c-x' }, 'muster-call', 'cutscene:c-x'),
    ).toEqual({ do: 'stop', fadeMs: 1500 });
    expect(
      momentAction('cutsceneEnded', { cutscene: 'c-x' }, 'muster-call', 'cutscene:c-y'),
    ).toBeNull();
    expect(momentAction('cutsceneEnded', { cutscene: 'c-x' }, 'march', 'sound:snd-x')).toBeNull();
  });

  it('maps the existing muster drum sound to the fife call, after the roll', () => {
    expect(soundCue('snd-drum-muster')).toEqual({ cue: 'muster-call', delayMs: 2400 });
    expect(soundCue('snd-bell-distant')).toBeNull();
    expect(soundCue('snd-fife-cockade')).toBeNull();
  });

  it('applyMoment drives a music port', () => {
    const calls: unknown[][] = [];
    let current: CueId | null = null;
    const port: MusicPort = {
      play: (cue: string, o?: MusicPlayOptions) => {
        calls.push(['play', cue, o]);
        current = cue as CueId;
        return 'started';
      },
      stop: (f) => {
        calls.push(['stop', f]);
        current = null;
      },
      current: () => current,
      probe: () => {
        throw new Error('unused');
      },
    };
    applyMoment(port, 'choiceShown');
    applyMoment(port, 'choiceResolved');
    applyMoment(port, 'historyNote');
    expect(calls).toEqual([
      ['play', 'choice', { fadeMs: 1500, source: 'moment:choiceShown' }],
      ['stop', 1000],
      ['play', 'history-note', { fadeMs: 1500, source: 'moment:historyNote' }],
    ]);
  });
});

describe('lazy music', () => {
  it('queues the request, loads the synth once, then plays', async () => {
    const ctx = runningContext();
    const backend = new AudioBackend({ createContext: () => ctx });
    backend.unlock();
    let loads = 0;
    const music = createLazyMusic(backend, {
      timer: null,
      load: () => {
        loads++;
        return import('../../src/audio/music/director');
      },
    });
    expect(music.probe().loaded).toBe(false);
    expect(music.play('choice', { source: 'a' })).toBe('pending');
    expect(music.play('history-note', { source: 'b' })).toBe('pending');
    expect(music.current()).toBe('history-note'); // the latest request wins
    await music.ready();
    expect(loads).toBe(1);
    expect(music.probe().loaded).toBe(true);
    expect(music.current()).toBe('history-note');
    expect(music.probe().source).toBe('b');
    expect(music.play('history-note')).toBe('same');
  });

  it('does not load for a muted bus, an unknown cue or a missing Web Audio', async () => {
    const ctx = runningContext();
    const backend = new AudioBackend({ createContext: () => ctx });
    backend.unlock();
    let loads = 0;
    const music = createLazyMusic(backend, {
      timer: null,
      load: () => {
        loads++;
        return import('../../src/audio/music/director');
      },
    });
    backend.setMuted('music', true);
    expect(music.play('title')).toBe('muted');
    backend.setMuted('music', false);
    expect(music.play('nope')).toBe('unknown');
    const dead = new AudioBackend({ createContext: () => null });
    dead.unlock();
    const none = createLazyMusic(dead, { timer: null });
    expect(none.play('title')).toBe('blocked');
    expect(loads).toBe(0);
    expect(music.current()).toBeNull();
  });

  it('stop before the synth loads drops the queued cue', async () => {
    const ctx = runningContext();
    const backend = new AudioBackend({ createContext: () => ctx });
    backend.unlock();
    const music = createLazyMusic(backend, { timer: null });
    music.play('title');
    music.stop();
    await music.ready();
    expect(music.current()).toBeNull();
  });
});

describe('lazy music before the first gesture', () => {
  it('a cue waiting for the gesture is current, so the card closing drops it', async () => {
    const backend = new AudioBackend({ createContext: () => runningContext() }); // not unlocked yet
    const music = createLazyMusic(backend, { timer: null });
    applyMoment(music, 'choiceShown');
    await music.ready();
    // The director holds it as pending; it still counts as the cue about to start.
    expect(music.probe().pending).toBe('choice');
    expect(music.current()).toBe('choice');
    expect(music.currentSource()).toBe('moment:choiceShown');
    expect(music.probe()).toMatchObject({ current: 'choice', source: 'moment:choiceShown' });
    applyMoment(music, 'choiceResolved');
    expect(music.probe().pending).toBeNull();
    expect(music.current()).toBeNull();
  });
});

describe('audio host (title screen)', () => {
  it('?audio=0 means nothing sounds and nothing loads', () => {
    expect(audioEnabled('?audio=0')).toBe(false);
    expect(audioEnabled('?test=1&audio=0')).toBe(false);
    expect(audioEnabled('')).toBe(true);
    expect(audioEnabled('?audio=1')).toBe(true);
    const host = createAudioHost({ enabled: false, gestureTarget: null });
    expect(host.music.play('title')).toBe('muted');
    expect(host.music.probe().loaded).toBe(false);
    host.moment('choiceShown');
    expect(host.music.current()).toBeNull();
    expect(host.backend.state).toBe('idle');
    host.dispose();
  });

  it('plays the title theme once the context runs, and the gain slider reaches the bus', async () => {
    const ctx = runningContext();
    const host = createAudioHost({
      createContext: () => ctx,
      gestureTarget: null,
      music: { timer: null },
    });
    host.backend.unlock();
    host.backend.setBusGain('music', 0.5);
    expect(host.music.play('title', { pendingMs: Infinity })).toBe('pending');
    await host.music.ready();
    expect(host.music.current()).toBe('title');
    expect(host.music.probe().busGain).toBe(0.5);
    host.dispose();
    expect(host.music.current()).toBeNull();
  });
});

// --- through a real mission host --------------------------------------------------------------

function setup(extra: Partial<Parameters<typeof createMissionAudio>[0]> = {}) {
  const engine = new Engine({ flags: parseFlags('?test=1', () => 'seed-x'), scheduler: null });
  const ctx = runningContext();
  const def = sampleMission();
  const audio = createMissionAudio({
    engine,
    def,
    listener: () => ({ x: 0, y: 1.7, z: 0, heading: 0, pitch: 0 }),
    createContext: () => ctx,
    gestureTarget: null,
    music: { timer: null },
    ...extra,
  });
  audio.backend.unlock();
  return { engine, ctx, audio, def };
}

describe('mission audio music moments', () => {
  it('a choice on screen starts the choice cue; the choice made lets it go', async () => {
    const { engine, audio } = setup();
    engine.bus.emit('time.choiceFreeze', { active: true });
    engine.bus.flush();
    await audio.music.ready();
    expect(audio.probe().music.current).toBe('choice');
    expect(audio.probe().music.source).toBe('moment:choiceShown');
    engine.bus.emit('mission.choice', { node: 'n', option: 'o' });
    engine.bus.flush();
    expect(audio.probe().music.current).toBeNull();
    expect(audio.probe().music.fading).toEqual(['choice']);
  });

  it('the end of the mission starts the matching outcome cue', async () => {
    const { engine, audio } = setup();
    engine.bus.emit('mission.ended', { outcome: 'o-ok', kind: 'pass', grade: 'B' });
    engine.bus.flush();
    await audio.music.ready();
    expect(audio.probe().music.current).toBe('outcome-good');
    engine.bus.emit('mission.ended', { outcome: 'o-bad', kind: 'fail', grade: null });
    engine.bus.flush();
    expect(audio.probe().music.current).toBe('outcome-grim');
    expect(audio.probe().music.fading).toEqual(['outcome-good']);
  });

  it('moment() starts a History Note cue', async () => {
    const { audio } = setup();
    audio.moment('historyNote');
    await audio.music.ready();
    expect(audio.probe().music.current).toBe('history-note');
  });

  it('the muster drum sound brings in the fife call, which ends with its cutscene', async () => {
    const def = sampleMission();
    const cut = def.cutscenes[0]!;
    cut.cues = [{ at: 1, sound: 'snd-drum-muster' }];
    const { engine, audio } = setup({ def });
    audio.startCutscene(cut.id);
    engine.step(80); // past the cue (1 s at 60 steps a second)
    await audio.music.ready();
    const probe = audio.probe().music;
    expect(probe.current).toBe('muster-call');
    expect(probe.source).toBe(`cutscene:${cut.id}`);
    audio.endCutscene(cut.id);
    expect(audio.probe().music.current).toBeNull();
  });

  it('a script playSound of the muster drum starts the call and keeps it past any cutscene', async () => {
    const { audio } = setup();
    audio.playSound('snd-drum-muster');
    await audio.music.ready();
    expect(audio.probe().music.current).toBe('muster-call');
    expect(audio.probe().music.source).toBe('sound:snd-drum-muster');
    audio.endCutscene('anything');
    expect(audio.probe().music.current).toBe('muster-call');
  });

  it('?audio=0 and setMuted: no music', async () => {
    const { audio, ctx } = setup();
    audio.backend.setMuted('music', true);
    audio.moment('historyNote');
    expect(audio.probe().music.current).toBeNull();
    expect(audio.probe().music.requests.at(-1)).toMatchObject({ result: 'muted' });
    expect(audio.probe().music.muted).toBe(true);
    expect(ctx.sources).toHaveLength(0);
    // With audio off at the host there is no mission audio at all (entry.ts passes null).
    const host = createAudioHost({ enabled: false, gestureTarget: null });
    const hosted = setup({ host }).audio;
    hosted.moment('historyNote');
    await hosted.music.ready();
    expect(hosted.probe().music.current).toBeNull();
  });

  it('disposing the mission audio stops its music; a shared host keeps its context', async () => {
    const { audio, ctx } = setup();
    audio.moment('historyNote');
    await audio.music.ready();
    audio.dispose();
    expect(ctx.closed).toBe(true);

    const hostCtx = runningContext();
    const host = createAudioHost({
      createContext: () => hostCtx,
      gestureTarget: null,
      music: { timer: null },
    });
    host.backend.unlock();
    const { audio: a2 } = setup({ host });
    a2.moment('historyNote');
    await a2.music.ready();
    expect(a2.probe().music.current).toBe('history-note');
    a2.dispose();
    expect(hostCtx.closed).toBe(false);
    expect(host.music.current()).toBeNull();
    host.dispose();
  });

  it('the probe reports music state and the Audio panel has a button per cue plus stop', async () => {
    const { engine, audio } = setup();
    const p = audio.probe().music;
    expect(p).toMatchObject({ current: null, loaded: false, muted: false, voiceCap: 8 });
    expect(Object.keys(p)).toEqual(
      expect.arrayContaining(['current', 'busGain', 'voices', 'voiceCap', 'requests']),
    );
    const labels: string[] = [];
    const actions = new Map<string, () => void>();
    const values: string[] = [];
    const c: DebugControls = {
      number: (l) => void labels.push(l),
      toggle: (l) => void labels.push(l),
      button: (l, fn) => {
        labels.push(l);
        actions.set(l, fn);
      },
      text: (l, get) => {
        labels.push(l);
        values.push(get());
      },
      folder: (t) => {
        labels.push(`[${t}]`);
        return c;
      },
    };
    engine.debug
      .entries()
      .find(([name]) => name === 'Audio')![1](c);
    for (const cue of CUE_IDS) expect(labels).toContain(`music: ${cue}`);
    expect(labels).toContain('music: stop');
    actions.get('music: choice')!();
    await audio.music.ready();
    expect(audio.probe().music.current).toBe('choice');
    expect(audio.probe().music.source).toBe('debug');
    actions.get('music: stop')!();
    expect(audio.probe().music.current).toBeNull();
    audio.dispose();
  });
});
