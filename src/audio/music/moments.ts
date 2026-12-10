/**
 * Which music a game moment asks for. Pure (no Web Audio), so the mapping is tested in node.
 * Music plays at key moments only: nothing here starts a continuous score.
 */
import type { CueId, MomentDetail, MomentKind, MusicPlayOptions, MusicPort } from './types';

export type MusicAction =
  { do: 'play'; cue: CueId; fadeMs: number } | { do: 'stop'; fadeMs: number };

/** Hymn-like cues: they stand down when a cutscene begins. */
const QUIET_CUES: readonly CueId[] = ['choice', 'history-note', 'outcome-good', 'outcome-grim'];

/** The outcome screen: a grim cue for a failure, a different history or a D, else the good one. */
export function outcomeCue(detail: MomentDetail = {}): CueId {
  if (detail.outcome === 'fail' || detail.outcome === 'whatif') return 'outcome-grim';
  if (detail.grade === 'D') return 'outcome-grim';
  return 'outcome-good';
}

/** What a moment does, given the cue (and its source) now playing. Null means leave the music alone. */
export function momentAction(
  kind: MomentKind,
  detail: MomentDetail = {},
  current: CueId | null = null,
  currentSource: string | null = null,
): MusicAction | null {
  switch (kind) {
    case 'choiceShown':
      return { do: 'play', cue: 'choice', fadeMs: 1500 };
    case 'choiceResolved':
      return current === 'choice' ? { do: 'stop', fadeMs: 1000 } : null;
    case 'outcome':
      return { do: 'play', cue: outcomeCue(detail), fadeMs: 1800 };
    case 'historyNote':
      return { do: 'play', cue: 'history-note', fadeMs: 1500 };
    case 'cutsceneStarted':
      // A march or muster comes from the cutscene's own sound ids (see `soundCue`); a hymn that
      // was still sounding gives way.
      return current !== null && QUIET_CUES.includes(current) ? { do: 'stop', fadeMs: 800 } : null;
    case 'cutsceneEnded':
      // Music a cutscene started does not outlast it.
      return detail.cutscene !== undefined && currentSource === `cutscene:${detail.cutscene}`
        ? { do: 'stop', fadeMs: 1500 }
        : null;
  }
}

/**
 * Script and cutscene sound ids that also start music. The sound effect still plays; the music
 * follows it. `snd-drum-muster` is a 3.4 s side-drum roll, so the fife call (without its own
 * roll) comes in after it. `snd-fife-*` already sit on the music bus and are left alone.
 */
const SOUND_CUES: Readonly<Record<string, { cue: CueId; delayMs: number }>> = {
  'snd-drum-muster': { cue: 'muster-call', delayMs: 2400 },
};

export function soundCue(sound: string): { cue: CueId; delayMs: number } | null {
  return SOUND_CUES[sound] ?? null;
}

/** Carries a moment out on a music player. Returns what was done, for logs and tests. */
export function applyMoment(
  music: MusicPort & { currentSource?: () => string | null },
  kind: MomentKind,
  detail: MomentDetail = {},
): MusicAction | null {
  const action = momentAction(kind, detail, music.current(), music.currentSource?.() ?? null);
  if (!action) return null;
  if (action.do === 'stop') music.stop(action.fadeMs);
  else {
    const options: MusicPlayOptions = { fadeMs: action.fadeMs, source: `moment:${kind}` };
    music.play(action.cue, options);
  }
  return action;
}
