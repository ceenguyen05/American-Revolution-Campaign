/**
 * An audio host outside a mission: one backend (one AudioContext, the buses) and one music
 * player, for the title screen and menus. Pass it to `createMissionAudio({ host })` so the
 * same context carries on into a mission instead of a second one opening.
 */
import { AudioBackend, createBrowserContext, type AudioContextLike } from './backend';
import {
  createLazyMusic,
  createSilentMusic,
  type LazyMusic,
  type LazyMusicOptions,
} from './music/lazy';
import { applyMoment } from './music/moments';
import type { MomentDetail, MomentKind } from './music/types';

export interface AudioHostOptions {
  /** False for `?audio=0`: nothing sounds and nothing loads. */
  enabled?: boolean;
  /** Low preset: HRTF off for positional sounds. */
  lowQuality?: boolean;
  /** Test seam: a context factory (default the browser's). */
  createContext?: () => AudioContextLike | null;
  /** Where the first user gesture is heard (default `window`). */
  gestureTarget?: EventTarget | null;
  music?: LazyMusicOptions;
}

export interface AudioHost {
  readonly backend: AudioBackend;
  readonly music: LazyMusic;
  /** A game moment the music reacts to (see `MomentKind`). */
  moment(kind: MomentKind, detail?: MomentDetail): void;
  dispose(): void;
}

/** True unless the query string says `audio=0`. */
export function audioEnabled(search: string): boolean {
  return new URLSearchParams(search).get('audio') !== '0';
}

export function createAudioHost(options: AudioHostOptions = {}): AudioHost {
  const enabled = options.enabled ?? true;
  const backend = new AudioBackend({
    createContext: enabled ? (options.createContext ?? createBrowserContext) : () => null,
    lowQuality: options.lowQuality ?? false,
  });
  const music = enabled ? createLazyMusic(backend, options.music) : createSilentMusic();
  if (enabled) {
    const gesture =
      options.gestureTarget === undefined
        ? typeof window !== 'undefined'
          ? window
          : null
        : options.gestureTarget;
    if (gesture) backend.unlockOnGesture(gesture);
  }
  return {
    backend,
    music,
    moment: (kind, detail) => void applyMoment(music, kind, detail),
    dispose() {
      music.dispose();
      backend.dispose();
    },
  };
}
