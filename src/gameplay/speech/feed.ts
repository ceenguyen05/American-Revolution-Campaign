/**
 * The caption feed for silent speech, kept apart from the speech chunk so the mission boot
 * can hand over the caption UI's snapshot without loading it. The UI never imports this:
 * the app passes a plain reader (ADR 0005 §7). One feed per engine.
 */
import type { CaptionLine } from '../../missions/schema';
import type { LineFeed, LiveLine } from './speech-core';

/** One caption on screen, as the caption UI reports it. */
export interface CaptionOnScreen {
  /** Dialogue id (stable for the dialogue's life). */
  id: number;
  /** Line index within the dialogue. */
  index: number;
  line: CaptionLine;
  /** 0 to 1 through the line. */
  progress: number;
  /** The line's caption duration (captionDurationMs at the current caption speed). */
  durationMs: number;
}

export type CaptionReader = () => readonly CaptionOnScreen[];

const feeds = new WeakMap<object, CaptionReader>();

/** Sets (or with null, removes) the engine's caption reader. */
export function setCaptionFeed(engine: object, read: CaptionReader | null): void {
  if (read) feeds.set(engine, read);
  else feeds.delete(engine);
}

/** The engine's captions as speech lines, or null without a caption UI. */
export function captionLineFeed(engine: object): LineFeed {
  return () => {
    const read = feeds.get(engine);
    if (!read) return [];
    const out: LiveLine[] = [];
    for (const c of read()) {
      out.push({
        key: `c${c.id}:${c.index}`,
        line: c.line,
        elapsedMs: c.progress * c.durationMs,
        durationMs: c.durationMs,
      });
    }
    return out;
  };
}
