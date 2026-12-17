/**
 * Caption timing and stacking, DOM free (UI-01, ADR 0012 S-51).
 *
 * The runtime starts every `playDialogue` at once and has no queue, so two dialogues can
 * run together. At most `MAX_ACTIVE_DIALOGUES` are on screen, stacked with the older one
 * above and the newer below. A third dialogue waits until a slot frees up; its promise
 * resolves when its own last line ends, as for the others.
 */
import { captionDurationMs } from '../../missions/captions';
import type { CaptionLine, Delivery, Tone } from '../../missions/schema';

export const MAX_ACTIVE_DIALOGUES = 2;

interface Entry {
  id: number;
  lines: readonly CaptionLine[];
  index: number;
  elapsedMs: number;
  onDone: () => void;
}

/** What the renderer needs for one dialogue slot. */
export interface ActiveCaption {
  /** Stable for the life of the dialogue. Older dialogues have lower ids and sit higher. */
  id: number;
  /** Index of the line now showing. */
  index: number;
  lineCount: number;
  line: CaptionLine;
  /** 0 to 1 through the current line. */
  progress: number;
  /** The current line's duration at the current caption speed (ms); silent speech follows it. */
  durationMs: number;
}

export class CaptionDirector {
  private active: Entry[] = [];
  private waiting: Entry[] = [];
  private nextId = 1;
  /** Settings multiplier (1 = normal, below 1 = slower). Applies to lines not yet finished. */
  speed = 1;

  /**
   * Starts a dialogue. `onDone` runs once, when its last line has ended (or at once for an
   * empty list). Returns the dialogue id.
   */
  start(lines: readonly CaptionLine[], onDone: () => void): number {
    const entry: Entry = { id: this.nextId++, lines, index: 0, elapsedMs: 0, onDone };
    if (lines.length === 0) {
      onDone();
      return entry.id;
    }
    if (this.active.length < MAX_ACTIVE_DIALOGUES) this.active.push(entry);
    else this.waiting.push(entry);
    return entry.id;
  }

  get busy(): boolean {
    return this.active.length > 0 || this.waiting.length > 0;
  }

  /** Advances every active dialogue by `dtMs` of real time. */
  tick(dtMs: number): void {
    if (!(dtMs > 0) || this.active.length === 0) return;
    const finished: Entry[] = [];
    for (const e of this.active) {
      e.elapsedMs += dtMs;
      for (;;) {
        const line = e.lines[e.index];
        if (!line) break;
        const dur = captionDurationMs(line, this.speed);
        if (e.elapsedMs < dur) break;
        e.elapsedMs -= dur;
        e.index++;
      }
      if (e.index >= e.lines.length) finished.push(e);
    }
    if (finished.length === 0) return;
    this.active = this.active.filter((e) => !finished.includes(e));
    while (this.active.length < MAX_ACTIVE_DIALOGUES && this.waiting.length > 0) {
      this.active.push(this.waiting.shift() as Entry);
    }
    for (const e of finished) e.onDone();
  }

  /** The dialogues on screen, older first. */
  snapshot(): ActiveCaption[] {
    const out: ActiveCaption[] = [];
    for (const e of this.active) {
      const line = e.lines[e.index];
      if (!line) continue;
      const dur = captionDurationMs(line, this.speed);
      out.push({
        id: e.id,
        index: e.index,
        lineCount: e.lines.length,
        line,
        progress: dur > 0 ? Math.min(1, e.elapsedMs / dur) : 1,
        durationMs: dur,
      });
    }
    return out;
  }

  /** Drops everything on screen and in the queue; finishes each so no promise hangs. */
  clear(): void {
    const all = [...this.active, ...this.waiting];
    this.active = [];
    this.waiting = [];
    for (const e of all) e.onDone();
  }
}

const TONE_WORDS: Record<Tone, string> = {
  neutral: '',
  warm: 'warmly',
  happy: 'gladly',
  sad: 'sadly',
  angry: 'angrily',
  afraid: 'fearfully',
  surprised: 'startled',
  determined: 'firmly',
  contempt: 'scornfully',
  pain: 'in pain',
  exhausted: 'wearily',
};

const DELIVERY_WORDS: Record<Delivery, string> = {
  normal: '',
  whisper: 'whispering',
  shout: 'shouting',
};

/** Short stage-direction words for a line, e.g. `['whispering', 'firmly']`. Empty for plain speech. */
export function captionNotes(line: CaptionLine): string[] {
  const notes: string[] = [];
  const d = DELIVERY_WORDS[line.delivery ?? 'normal'];
  if (d) notes.push(d);
  const t = TONE_WORDS[line.tone ?? 'neutral'];
  if (t) notes.push(t);
  return notes;
}

/** `Title Case` from an id such as `rower-2` or `old_north`. */
export function prettifyId(id: string): string {
  const spaced = id.replace(/[-_]+/g, ' ').trim();
  return spaced.replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

/**
 * Name colours for "Colour names by speaker" (L-51). All read on the dark caption panel and stay
 * apart under the common kinds of colour blindness; the name is written out either way.
 */
export const SPEAKER_COLORS: readonly string[] = [
  '#f3ead3',
  '#8fd0f0',
  '#ffb347',
  '#f2a1d0',
  '#f0e442',
  '#7fd6b0',
  '#c3b1ff',
];

/**
 * The colour a speaker keeps for the mission: the player has the first, everyone else takes the
 * next in order of first speaking (`seen` remembers). Narration has no name, so no colour.
 */
export function speakerColor(speaker: string, seen: Map<string, string>): string | null {
  if (speaker === 'narrator') return null;
  if (speaker === 'player') return SPEAKER_COLORS[0]!;
  let color = seen.get(speaker);
  if (!color) {
    color = SPEAKER_COLORS[1 + (seen.size % (SPEAKER_COLORS.length - 1))]!;
    seen.set(speaker, color);
  }
  return color;
}

export interface SpeakerNames {
  /** Actor or group id to display name. */
  names?: Readonly<Record<string, string>>;
  /** Shown for the speaker `player`. Default "You". */
  player?: string;
}

/** Display name for a caption speaker. Narration has none (empty string). */
export function speakerLabel(speaker: string, opts: SpeakerNames = {}): string {
  if (speaker === 'narrator') return '';
  if (speaker === 'player') return opts.player ?? 'You';
  return opts.names?.[speaker] ?? prettifyId(speaker);
}
