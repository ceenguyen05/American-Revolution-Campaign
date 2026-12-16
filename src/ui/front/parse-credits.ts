/**
 * Parser for CREDITS.md (UI-06), run at build time by the Vite plugin in vite.config.ts and by the
 * unit tests. Pure: markdown text in, `CreditsData` out. Cells lose their light markdown; any row
 * that holds wording that may not ship (see `isOffLimits`) is dropped, so a stray row for a tool
 * that does not ship can never reach a player. The in-game screen is generated from this, so the
 * file stays the one source of truth.
 */
import type { CreditsData, TableData } from './front-types';
import { cleanInline, isOffLimits } from './text-utils.js';

const EMPTY = (): TableData => ({ headers: [], rows: [] });

const cells = (line: string): string[] =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => cleanInline(c));

interface RawSection {
  heading: string;
  lines: string[];
}

function sections(md: string): RawSection[] {
  const out: RawSection[] = [];
  let cur: RawSection | null = null;
  for (const line of md.replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/)) {
    const h = /^##\s+(.*?)\s*$/.exec(line);
    if (h) {
      cur = { heading: h[1]!, lines: [] };
      out.push(cur);
    } else if (cur) cur.lines.push(line);
  }
  return out;
}

/** Plain-text paragraphs of a section (blank line = break), without table rows or bullets. */
function introOf(lines: string[]): string[] {
  const paras: string[] = [];
  let cur: string[] = [];
  const flush = (): void => {
    const text = cleanInline(cur.join(' '));
    if (text !== '' && !isOffLimits(text)) paras.push(text);
    cur = [];
  };
  for (const line of lines) {
    const t = line.trim();
    if (t === '' || t.startsWith('|')) flush();
    else cur.push(t);
  }
  flush();
  return paras;
}

function tableOf(lines: string[]): TableData {
  const intro = introOf(lines);
  const rows = lines.filter((l) => l.trim().startsWith('|')).map(cells);
  const header = rows[0];
  if (!header) return { ...EMPTY(), ...(intro.length > 0 ? { intro } : {}) };
  const body = rows
    .slice(1)
    .filter((r) => !r.every((c) => /^:?-{2,}:?$/.test(c)))
    .filter((r) => r.some((c) => c !== ''))
    .filter((r) => !r.some(isOffLimits));
  return { headers: header, rows: body, ...(intro.length > 0 ? { intro } : {}) };
}

export function parseCredits(md: string): CreditsData {
  const secs = sections(md);
  const find = (re: RegExp): RawSection | undefined => secs.find((s) => re.test(s.heading));
  const creatorLines = (find(/^Creator$/i)?.lines ?? []).map((l) => cleanInline(l)).filter(Boolean);
  const creator = creatorLines.find((l) => !isOffLimits(l));
  if (!creator) throw new Error('CREDITS.md: no Creator section');
  return {
    creator,
    libraries: tableOf(find(/^Libraries$/i)?.lines ?? []),
    assets: tableOf(find(/^Assets$/i)?.lines ?? []),
    music: tableOf(find(/^Music$/i)?.lines ?? []),
    // Added by the Lead when the first mission with Native content is built (ADR 0011 D-25).
    native: tableOf(find(/native/i)?.lines ?? []),
    soundEffects: tableOf(find(/^Sound effects$/i)?.lines ?? []),
  };
}
