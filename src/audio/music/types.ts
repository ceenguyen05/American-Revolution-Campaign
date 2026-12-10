/** Shared music types and the cue list (tiny: this file is part of the main audio chunk). */

export const CUE_IDS = [
  'title',
  'march',
  'march-regulars',
  'muster',
  'muster-call',
  'choice',
  'outcome-good',
  'outcome-grim',
  'history-note',
] as const;

export type CueId = (typeof CUE_IDS)[number];

export const isCueId = (id: string): id is CueId => (CUE_IDS as readonly string[]).includes(id);

export interface MusicPlayOptions {
  /** Fade-in of this cue and fade-out of the one it replaces. Default 1200. */
  fadeMs?: number;
  /** Wait this long before the cue begins (a drum sound effect plays first, say). */
  delayMs?: number;
  /** Where the request came from, for the log ('moment:choiceShown', 'cutscene:c-x', 'debug'). */
  source?: string;
  /** How long a request made before the first gesture stays valid. Default 3000, Infinity for a title theme. */
  pendingMs?: number;
}

/**
 * started: begins now. pending: waits for the first gesture. same: that cue is already playing.
 * muted: bus muted or at zero. blocked: Web Audio is missing. unknown: no such cue.
 */
export type MusicResult = 'started' | 'pending' | 'same' | 'muted' | 'blocked' | 'unknown';

export interface MusicRequest {
  cue: string;
  result: MusicResult;
  source: string;
  /** Backend clock (seconds) when requested. */
  time: number;
}

export interface MusicProbe {
  /** The cue that is playing (or about to start), null when silent. */
  current: CueId | null;
  /** Where the current cue came from. */
  source: string | null;
  /** Cue waiting for the first gesture. */
  pending: string | null;
  /** Cues fading out. */
  fading: CueId[];
  /** Voices sounding or scheduled, and the cap. */
  voices: number;
  voiceCap: number;
  /** Music bus level (slider) and whether it is muted. */
  busGain: number;
  muted: boolean;
  /** The last 20 requests, newest last. */
  requests: MusicRequest[];
  counts: { started: number; muted: number; pending: number; dropped: number; skipped: number };
  /** False until the synth chunk has loaded (lazy). */
  loaded: boolean;
}

/** What the mission or UI calls through `moment()`. */
export type MomentKind =
  | 'choiceShown'
  | 'choiceResolved'
  | 'outcome'
  | 'historyNote'
  | 'cutsceneStarted'
  | 'cutsceneEnded';

export interface MomentDetail {
  /** Cutscene id for the cutscene kinds. */
  cutscene?: string;
  /** Outcome kind and grade for `outcome`. */
  outcome?: 'pass' | 'fail' | 'whatif';
  grade?: string | null;
}

/** The surface the rest of the game uses. */
export interface MusicPort {
  play(cue: string, options?: MusicPlayOptions): MusicResult;
  stop(fadeMs?: number): void;
  current(): CueId | null;
  probe(): MusicProbe;
}
