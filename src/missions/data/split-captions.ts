import type { CaptionLine } from '../schema';

/**
 * Splits a caption that is too long for the caption band (about 140 characters at 1280 x 720) into
 * two or more lines of the same speaker, tone, delivery, listener and source, so no quoted wording is
 * cut and no fact changes. The first pass breaks at a sentence end that is not inside a quotation.
 * A part still over `CLAUSE_LIMIT` characters (a long single sentence) is broken again, outside any
 * quotation or bracket, at a semicolon, or else at a comma that is followed by a conjunction or a
 * relative word ("and", "but", "while", "who", "which" ...), never inside a number or a date. A line
 * with no safe break stays whole. Used by the mission data files at build time.
 */
export const CAPTION_SOFT_LIMIT = 150;
const CHUNK_TARGET = 140;
/** A part longer than this is broken at a clause (the caller's own limit counts when it is higher). */
export const CLAUSE_LIMIT = 170;
/** Neither side of a clause break may be shorter than this (60 at a comma). */
const CLAUSE_MIN = 40;
const COMMA_MIN = 60;
/** The last tier may leave a short tail (the sentence pass folds tails under 30 characters). */
const SENTENCE_MIN = 30;
const TAIL_MIN = 20;

/** Words that may open the second half after a comma: the comma then ends a complete clause. */
const CLAUSE_OPENERS = new Set([
  'and',
  'but',
  'or',
  'nor',
  'yet',
  'so',
  'while',
  'when',
  'whenever',
  'who',
  'which',
  'where',
  'whose',
  'then',
  'because',
  'until',
  'though',
  'although',
  'after',
  'before',
]);
/** "and" and "or" often join the last two items of a list: the stretch before the comma must be a clause. */
const JOINERS = new Set(['and', 'or', 'nor']);
const JOINER_MIN_BEFORE = 30;

/** Index just after each sentence end ('. ', '? ', '! ') that is outside a pair of double quotes. */
function breaks(text: string): number[] {
  const out: number[] = [];
  let inQuote = false;
  for (let i = 0; i < text.length - 1; i++) {
    const c = text[i]!;
    if (c === '"') inQuote = !inQuote;
    if (!inQuote && (c === '.' || c === '?' || c === '!') && text[i + 1] === ' ') {
      // Skip abbreviations and initials ("St. Clair", "Lt. Col.", "Jr. ", a single capital then a period).
      const word = text.slice(Math.max(0, text.lastIndexOf(' ', i - 1) + 1), i + 1);
      if (
        /^(St|Lt|Col|Capt|Maj|Gen|Gov|Mr|Mrs|Dr|Jr|Sr|Rev|Mt|No|Co|Sgt|vs|Esq|Hon|Cpl)\.$/.test(
          word,
        )
      )
        continue;
      if (/^[A-Z]\.$/.test(word)) continue;
      out.push(i + 2);
    }
  }
  return out;
}

/** A participle may open a trailing clause (", calling its history ..."); these -ing words may not. */
const NOT_PARTICIPLES = new Set([
  'during',
  'morning',
  'evening',
  'king',
  'ring',
  'thing',
  'spring',
]);

function opensClause(word: string): boolean {
  return CLAUSE_OPENERS.has(word) || (/^[a-z]{4,}ing$/.test(word) && !NOT_PARTICIPLES.has(word));
}

interface Cuts {
  /** A sentence end that closes a quotation ('..." Next'). */
  quoteEnds: number[];
  /** After a semicolon. */
  strong: number[];
  /** After a comma that ends a clause, before a clause opener. */
  weak: number[];
  /** After any comma outside a number, for the last resort on a very long line. */
  commas: number[];
}

/** Candidate break positions (index of the next part's first character) outside quotes and brackets. */
function clauseBreaks(text: string): Cuts {
  const out: Cuts = { quoteEnds: [], strong: [], weak: [], commas: [] };
  let inQuote = false;
  let depth = 0;
  const openerAt = (at: number): string | undefined =>
    /^["(]?([A-Za-z]+)/.exec(text.slice(at))?.[1]?.toLowerCase();
  const comma = (commaAt: number, cut: number): void => {
    if (/^[0-9]/.test(text.slice(cut))) return;
    out.commas.push(cut);
    // A comma that brings in a quotation (', "as a testimony ..."') ends a clause too.
    if (text[cut] === '"') {
      out.weak.push(cut);
      return;
    }
    const next = openerAt(cut);
    if (!next || !opensClause(next)) return;
    if (JOINERS.has(next)) {
      const before = text.slice(0, commaAt);
      const since = Math.max(before.lastIndexOf(','), before.lastIndexOf(';'));
      if (commaAt - since - 1 < JOINER_MIN_BEFORE) return;
    }
    out.weak.push(cut);
  };
  for (let i = 0; i < text.length - 1; i++) {
    const c = text[i]!;
    if (c === '"') {
      const closing = inQuote;
      inQuote = !inQuote;
      if (closing && depth === 0 && text[i + 1] === ' ') {
        const prev = text[i - 1] ?? '';
        if (/[.?!)]/.test(prev) && /[A-Z]/.test(text[i + 2] ?? '')) out.quoteEnds.push(i + 2);
        else if (prev === ',') comma(i - 1, i + 2);
        else if (prev === ';') out.strong.push(i + 2);
      }
      continue;
    }
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth = Math.max(0, depth - 1);
    if (inQuote || depth > 0 || text[i + 1] !== ' ') continue;
    if (c === ';') out.strong.push(i + 2);
    else if (c === ',') comma(i, i + 2);
  }
  return out;
}

/** A part longer than this with no better break may be cut at any comma. */
const LAST_RESORT = 215;

/** Breaks one part at the cut nearest its middle (both sides long enough), then each half in turn. */
function splitClauses(part: string, limit: number): string[] {
  if (part.length <= limit) return [part];
  const cuts = clauseBreaks(part);
  const tiers: Array<[number[], number]> = [
    [[...breaks(part), ...cuts.quoteEnds], CLAUSE_MIN],
    [cuts.strong, CLAUSE_MIN],
    [cuts.weak, COMMA_MIN],
  ];
  // A very long line may leave a very short tail ("Conrad Weiser interpreted.").
  if (part.length > LAST_RESORT) tiers.push([[...breaks(part), ...cuts.quoteEnds], TAIL_MIN]);
  if (part.length > LAST_RESORT) tiers.push([cuts.commas, CLAUSE_MIN]);
  // Nothing else fits: a sentence break that leaves a short tail still beats a four-line caption.
  tiers.push([[...breaks(part), ...cuts.quoteEnds], SENTENCE_MIN]);
  for (const [list, min] of tiers) {
    const ok = list.filter((c) => c >= min && part.length - c >= min);
    if (ok.length === 0) continue;
    const mid = part.length / 2;
    const cut = ok.reduce((a, b) => (Math.abs(b - mid) < Math.abs(a - mid) ? b : a));
    return [
      ...splitClauses(part.slice(0, cut).trim(), limit),
      ...splitClauses(part.slice(cut).trim(), limit),
    ];
  }
  return [part];
}

export function splitCaption(line: CaptionLine, limit = CAPTION_SOFT_LIMIT): CaptionLine[] {
  const text = line.text;
  if (text.length <= limit) return [line];
  const cuts = breaks(text);
  let parts: string[] = [];
  if (cuts.length === 0) parts = [text];
  else {
    let start = 0;
    let lastCut = -1;
    for (const c of cuts) {
      if (c - start > CHUNK_TARGET && lastCut > start) {
        parts.push(text.slice(start, lastCut).trim());
        start = lastCut;
      }
      lastCut = c;
    }
    parts.push(text.slice(start).trim());
    // Fold a trailing fragment shorter than 30 characters back into the previous part.
    while (parts.length > 1 && parts[parts.length - 1]!.length < 30) {
      const tail = parts.pop()!;
      parts[parts.length - 1] += ` ${tail}`;
    }
  }
  const clauseLimit = Math.max(limit, CLAUSE_LIMIT);
  parts = parts.flatMap((p) => splitClauses(p, clauseLimit));
  if (parts.length === 1) return [line];
  return parts.map((p) => ({ ...line, text: p }));
}

/** Splits every long line of a dialogue table (the input is not changed). */
export function splitCaptions(
  table: Readonly<Record<string, readonly CaptionLine[]>>,
  limit = CAPTION_SOFT_LIMIT,
): Record<string, CaptionLine[]> {
  const out: Record<string, CaptionLine[]> = {};
  for (const [id, lines] of Object.entries(table))
    out[id] = lines.flatMap((l) => splitCaption(l, limit));
  return out;
}
