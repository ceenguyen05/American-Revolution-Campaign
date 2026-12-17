/**
 * Captioned sound cues (L-52), DOM free: a short bracketed line such as "[Cannon, distant]" for a
 * sound that matters, for players who cannot hear it. The audio side announces a cue through
 * `announceSoundCue`; the mission UI shows it when the setting is on. Nothing here touches audio.
 */

export type CueDirection = 'left' | 'right' | 'ahead' | 'behind';

export interface SoundCue {
  /** What is heard, as a short noun phrase: "Cannon, distant", "Horse approaching". */
  label: string;
  direction?: CueDirection;
}

const DIRECTION_WORDS: Readonly<Record<CueDirection, string>> = {
  left: 'to the left',
  right: 'to the right',
  ahead: 'ahead',
  behind: 'behind you',
};

/** "[Cannon, distant, to the left]": the label with its first letter capital, in brackets. */
export function cueText(cue: SoundCue): string {
  const label = cue.label.trim();
  if (label.length === 0) return '';
  const head = label.charAt(0).toUpperCase() + label.slice(1);
  const dir = cue.direction ? `, ${DIRECTION_WORDS[cue.direction]}` : '';
  return `[${head}${dir}]`;
}

/** How long a cue stays up at normal caption speed, ms. */
export const CUE_LIFE_MS = 3000;
/** The most cues on screen at once; a new one pushes the oldest out. */
export const MAX_CUES = 3;

export interface ActiveCue {
  id: number;
  text: string;
}

interface Entry extends ActiveCue {
  leftMs: number;
}

export class CueFeed {
  /** Caption speed multiplier (below 1 = longer on screen), as for dialogue. */
  speed = 1;
  private entries: Entry[] = [];
  private nextId = 1;

  /**
   * Adds a cue. The same text already showing only has its time renewed (a volley of ten shots is
   * one line, not ten). Returns false for an empty cue or a renewal.
   */
  show(cue: SoundCue): boolean {
    const text = cueText(cue);
    if (text === '') return false;
    const life = CUE_LIFE_MS / (this.speed > 0 ? this.speed : 1);
    const same = this.entries.find((e) => e.text === text);
    if (same) {
      same.leftMs = life;
      return false;
    }
    this.entries.push({ id: this.nextId++, text, leftMs: life });
    while (this.entries.length > MAX_CUES) this.entries.shift();
    return true;
  }

  get busy(): boolean {
    return this.entries.length > 0;
  }

  tick(dtMs: number): void {
    if (!(dtMs > 0) || this.entries.length === 0) return;
    for (const e of this.entries) e.leftMs -= dtMs;
    this.entries = this.entries.filter((e) => e.leftMs > 0);
  }

  /** Oldest first. */
  snapshot(): ActiveCue[] {
    return this.entries.map(({ id, text }) => ({ id, text }));
  }

  clear(): void {
    this.entries = [];
  }
}

// ---- the hook the audio side calls ----

type Listener = (cue: SoundCue) => void;
const listeners = new Set<Listener>();

/** Called by whatever plays a sound worth a caption. Nothing happens unless a mission UI listens. */
export function announceSoundCue(cue: SoundCue): void {
  for (const l of [...listeners]) l(cue);
}

export function onSoundCue(listener: Listener): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
