/**
 * History Notes card model (UI-05). Pure: no DOM, no storage. It turns a mission's
 * `historyNotes` (what happened, what was dramatized, sources) into the lines the card shows.
 * The view draws every string with `textContent`, so the data is plain text and never markup;
 * a later Codex can read the same model.
 */
import type { HistoryNotesDef } from '../../missions/schema';

/** The slice of `HistoryNotesDef` the card reads (a Codex entry can pass the same shape). */
export type HistoryNotesLike = Pick<HistoryNotesDef, 'whatHappened' | 'dramatized' | 'sources'> &
  Partial<Pick<HistoryNotesDef, 'limits'>>;

export interface HistorySourceLine {
  title: string;
  /** The address as written in the data, shown as text. */
  url: string;
  /** Host name for the short label, for example "www.nps.gov"; empty if the address is bad. */
  host: string;
  /** True for an https address; only these become links. */
  linkable: boolean;
}

export interface HistoryCardModel {
  heading: string;
  /** Mission title and date, for the line under the heading; may be empty. */
  subtitle: string;
  happenedHeading: string;
  /** The "what happened" text split at blank lines, one entry per paragraph. */
  happened: string[];
  dramatizedHeading: string;
  /** One line per dramatized element. */
  dramatized: string[];
  /** "What the sources cannot settle" (DATA-01); empty when the data has no `limits`. */
  limitsHeading: string;
  limits: string[];
  sourcesHeading: string;
  sources: HistorySourceLine[];
}

export interface HistoryCardContext {
  /** Mission title. */
  title?: string;
  /** Date label, for example "April 18, 1775". */
  dateLabel?: string;
}

export const HISTORY_HEADINGS = {
  heading: 'History Notes',
  happened: 'What happened',
  dramatized: 'What was dramatized',
  limits: 'What the sources cannot settle',
  sources: 'Sources',
} as const;

/**
 * Production notes that sit in a `limits` list but say nothing about the history ("Wording not
 * re-read. ... were not re-read when this mission was finished", M16 and M17). They are for the
 * team, not the player, so the card leaves them out; the data keeps them.
 */
const PROCESS_NOTE = /^wording not re-read\./i;

const clean = (s: unknown): string => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim() : '');

/** Host of an https address, or '' for anything else. */
export function sourceHost(url: string): string {
  const m = /^https:\/\/([^/?#\s]+)/i.exec(url.trim());
  return m?.[1]?.toLowerCase() ?? '';
}

/**
 * The card for one mission, or null when there is nothing to show (no notes object, or no text
 * at all). Empty strings are dropped and runs of whitespace are folded, so a stray line break in
 * the data cannot split a sentence on screen.
 */
export function buildHistoryCard(
  notes: HistoryNotesLike | null | undefined,
  context: HistoryCardContext = {},
): HistoryCardModel | null {
  if (!notes) return null;
  const happened =
    typeof notes.whatHappened === 'string'
      ? notes.whatHappened
          .split(/\n\s*\n/)
          .map(clean)
          .filter((p) => p.length > 0)
      : [];
  const dramatized = (Array.isArray(notes.dramatized) ? notes.dramatized : [])
    .map(clean)
    .filter((l) => l.length > 0);
  const limits = (Array.isArray(notes.limits) ? notes.limits : [])
    .map(clean)
    .filter((l) => l.length > 0 && !PROCESS_NOTE.test(l));
  const sources: HistorySourceLine[] = [];
  for (const s of Array.isArray(notes.sources) ? notes.sources : []) {
    const title = clean(s?.title);
    const url = clean(s?.url);
    if (!title && !url) continue;
    const host = sourceHost(url);
    sources.push({ title: title || url, url, host, linkable: host !== '' });
  }
  if (happened.length === 0 && dramatized.length === 0 && sources.length === 0) return null;
  const subtitle = [clean(context.title), clean(context.dateLabel)].filter(Boolean).join('. ');
  return {
    heading: HISTORY_HEADINGS.heading,
    subtitle,
    happenedHeading: HISTORY_HEADINGS.happened,
    happened,
    dramatizedHeading: HISTORY_HEADINGS.dramatized,
    dramatized,
    limitsHeading: HISTORY_HEADINGS.limits,
    limits,
    sourcesHeading: HISTORY_HEADINGS.sources,
    sources,
  };
}

/** True when a mission has notes worth a button. */
export const hasHistoryNotes = (notes: HistoryNotesLike | null | undefined): boolean =>
  buildHistoryCard(notes) !== null;
