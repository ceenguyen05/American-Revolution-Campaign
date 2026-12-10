import type { CaptionLine } from './schema';

/** Shortest time a caption stays on screen at normal speed. */
export const MIN_CAPTION_MS = 1500;
const BASE_MS = 600;
const MS_PER_CHAR = 60;

/**
 * How long a caption line is shown, and so how long its lip sync runs. Captions (ui) and
 * silent speech (engine) both call this, so they always agree (ADR 0005 §11 item 6).
 *
 * `captionSpeed` is the Settings multiplier: 1 = normal, below 1 = slower (longer on
 * screen), above 1 = faster. An authored `durationMs` is used as written, because it is
 * timed to a cutscene.
 */
export function captionDurationMs(line: CaptionLine, captionSpeed = 1): number {
  if (line.durationMs !== undefined) return line.durationMs;
  const speed = captionSpeed > 0 ? captionSpeed : 1;
  const natural = Math.max(MIN_CAPTION_MS, BASE_MS + line.text.length * MS_PER_CHAR);
  return Math.round(natural / speed);
}
