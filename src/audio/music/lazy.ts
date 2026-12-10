/**
 * The music director behind a lazy import: the synth, score and director are a separate chunk
 * that loads on the first cue that can actually sound. Until then `play` queues the request.
 */
import type { AudioBackend } from '../backend';
import type { Music, MusicOptions } from './director';
import {
  isCueId,
  type CueId,
  type MusicPlayOptions,
  type MusicPort,
  type MusicProbe,
  type MusicRequest,
  type MusicResult,
} from './types';

export interface LazyMusic extends MusicPort {
  /** Resolves with the director once the chunk has loaded (null if loading failed). */
  ready(): Promise<Music | null>;
  currentSource(): string | null;
  dispose(): void;
}

export interface LazyMusicOptions extends MusicOptions {
  /** Test seam: how the director module loads. */
  load?: () => Promise<typeof import('./director')>;
}

interface Queued {
  cue: CueId;
  options: MusicPlayOptions;
  expires: number;
}

const emptyCounts = (): MusicProbe['counts'] => ({
  started: 0,
  muted: 0,
  pending: 0,
  dropped: 0,
  skipped: 0,
});

export function createLazyMusic(backend: AudioBackend, options: LazyMusicOptions = {}): LazyMusic {
  const load = options.load ?? (() => import('./director'));
  const clock = options.clock ?? Date.now;
  let inner: Music | null = null;
  let loading: Promise<Music | null> | null = null;
  let queued: Queued | null = null;
  const early: MusicRequest[] = [];

  const note = (cue: string, result: MusicResult, source: string): MusicResult => {
    early.push({ cue, result, source, time: backend.getContext()?.currentTime ?? 0 });
    if (early.length > 20) early.shift();
    return result;
  };

  const silenced = (): boolean =>
    backend.isMuted('master') ||
    backend.isMuted('music') ||
    backend.getBusGain('music') <= 0 ||
    backend.getBusGain('master') <= 0;

  const ready = (): Promise<Music | null> => {
    if (inner) return Promise.resolve(inner);
    loading ??= load()
      .then((m) => {
        const music = new m.Music(backend, options);
        inner = music;
        const q = queued;
        queued = null;
        if (q && clock() <= q.expires) music.play(q.cue, q.options);
        return music;
      })
      .catch(() => null);
    return loading;
  };

  return {
    ready,
    play(cue, playOptions = {}) {
      if (inner) return inner.play(cue, playOptions);
      const source = playOptions.source ?? 'action';
      if (!isCueId(cue)) return note(cue, 'unknown', source);
      if (backend.state === 'unavailable') return note(cue, 'blocked', source);
      if (silenced()) {
        queued = null;
        return note(cue, 'muted', source);
      }
      queued = {
        cue,
        options: playOptions,
        expires: clock() + (playOptions.pendingMs ?? 3000) + 2000,
      };
      void ready();
      return note(cue, 'pending', source);
    },
    stop(fadeMs) {
      queued = null;
      inner?.stop(fadeMs);
    },
    // A cue waiting for the first gesture counts as current ("about to start"), so a moment that
    // ends it (the card closing, the cutscene ending) also drops it.
    current: () =>
      inner ? (inner.current() ?? inner.pendingRequest()?.cue ?? null) : (queued?.cue ?? null),
    currentSource: () =>
      inner
        ? (inner.currentSource() ?? inner.pendingRequest()?.source ?? null)
        : (queued?.options.source ?? null),
    probe(): MusicProbe {
      if (inner) {
        const p = inner.probe();
        // Same rule as `current()`: a cue waiting for the first gesture is about to start.
        const waiting = inner.pendingRequest();
        return {
          ...p,
          current: p.current ?? waiting?.cue ?? null,
          source: p.source ?? waiting?.source ?? null,
          requests: [...early, ...p.requests].slice(-20),
        };
      }
      return {
        current: queued?.cue ?? null,
        source: queued?.options.source ?? null,
        pending: queued?.cue ?? null,
        fading: [],
        voices: 0,
        voiceCap: options.maxVoices ?? 8,
        busGain: backend.getBusGain('music'),
        muted: backend.isMuted('music') || backend.isMuted('master'),
        requests: [...early],
        counts: emptyCounts(),
        loaded: false,
      };
    },
    dispose() {
      queued = null;
      inner?.dispose();
    },
  };
}

/** A music port that does nothing, for hosts started with audio off. */
export function createSilentMusic(): LazyMusic {
  return {
    ready: () => Promise.resolve(null),
    play: () => 'muted',
    stop: () => undefined,
    current: () => null,
    currentSource: () => null,
    probe: () => ({
      current: null,
      source: null,
      pending: null,
      fading: [],
      voices: 0,
      voiceCap: 0,
      busGain: 0,
      muted: true,
      requests: [],
      counts: emptyCounts(),
      loaded: false,
    }),
    dispose: () => undefined,
  };
}
