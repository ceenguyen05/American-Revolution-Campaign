/**
 * Parser for docs/missions/front-matter.md (R-19), run at build time by the Vite plugin in
 * vite.config.ts and by the unit tests. Pure: it takes the markdown text and returns
 * `FrontMatter`. Only the parts a player reads are kept; HTML comments, `src`, `art`, notes and
 * developer table columns are dropped here, so they cannot reach the bundle.
 *
 * Format (see section 0 of the doc): `#### id` starts a block, `field: value` lines hold its
 * fields, `text:` runs until the next field, pipe-table lines belong to the block's table.
 */
import type {
  ControlRow,
  Fact,
  FrontMatter,
  FrontPage,
  SourceItem,
  TextBlock,
} from './front-types';
import { isOffLimits, parseTextBlocks, safeHttps } from './text-utils.js';

interface RawBlock {
  id: string;
  fields: Record<string, string>;
  table: string[][];
}

const FIELD =
  /^(title|status|art|note|text|text-pending|text-final-draft|text-footer|text-intro|text-closing|src|buttons|items|NOTE)(?: \([^)\n]*\)| for [^:\n]*)?:[ \t]?(.*)$/;

/** Rebindable actions, as in `keybinds.ts` (`ACTIONS`). The UI never imports gameplay code. */
export const ACTION_IDS = [
  'forward',
  'back',
  'left',
  'right',
  'run',
  'jump',
  'crouch',
  'interact',
  'fire',
  'aim',
  'reload',
  'tend',
  'melee',
  'bayonet',
] as const;

const stripComments = (md: string): string => md.replace(/<!--[\s\S]*?-->/g, '');

const cells = (line: string): string[] =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => c.trim());

const isSeparatorRow = (row: string[]): boolean => row.every((c) => /^:?-{2,}:?$/.test(c));

/** All `#### id` blocks of the document, in order. */
function parseBlocks(md: string): RawBlock[] {
  const blocks: RawBlock[] = [];
  let cur: RawBlock | null = null;
  let field: string | null = null;
  const buffers: Record<string, string[]> = {};
  const close = (): void => {
    if (!cur) return;
    for (const [k, lines] of Object.entries(buffers)) {
      cur.fields[k] = lines.join('\n').replace(/\s+$/, '');
      delete buffers[k];
    }
    blocks.push(cur);
    cur = null;
    field = null;
  };
  for (const line of stripComments(md).split(/\r?\n/)) {
    const heading = /^#{1,4}\s+(.*)$/.exec(line);
    if (heading || /^---\s*$/.test(line)) {
      close();
      const id = heading && /^####\s+([a-z0-9-]+)\s*$/.exec(line);
      if (id) cur = { id: id[1]!, fields: {}, table: [] };
      continue;
    }
    if (!cur) continue;
    if (line.trim().startsWith('|')) {
      const row = cells(line);
      if (!isSeparatorRow(row)) cur.table.push(row);
      continue;
    }
    const f = FIELD.exec(line);
    if (f) {
      field = f[1]!;
      // A field name can occur twice (a note, then a note); the later text is kept on its own key.
      buffers[field] = [f[2] ?? ''];
      continue;
    }
    if (field) buffers[field]?.push(line);
  }
  close();
  return blocks;
}

const page = (b: RawBlock): FrontPage => ({
  id: b.id,
  title: (b.fields['title'] ?? '').trim(),
  status: (b.fields['status'] ?? 'ready').trim() || 'ready',
  text: parseTextBlocks(b.fields['text'] ?? ''),
});

/** Ids listed on a "Page order ..." line of a section, else the blocks with the prefix, in order. */
function orderedIds(md: string, heading: RegExp, prefix: string, all: RawBlock[]): string[] {
  const lines = stripComments(md).split(/\r?\n/);
  const start = lines.findIndex((l) => /^##\s/.test(l) && heading.test(l));
  if (start >= 0) {
    for (let i = start + 1; i < lines.length; i++) {
      const line = lines[i]!;
      if (/^##\s/.test(line)) break;
      if (/^Page order/.test(line)) {
        const ids = [...line.matchAll(/`([a-z0-9-]+)`/g)].map((m) => m[1]!);
        if (ids.length > 0) return ids;
      }
    }
  }
  return all.filter((b) => b.id.startsWith(prefix)).map((b) => b.id);
}

function parseControls(block: RawBlock | undefined): FrontMatter['controls'] {
  const rows: ControlRow[] = [];
  const body = block?.table ?? [];
  // The first table row is the header (Action, Default input, Dev note).
  for (const r of body.slice(1)) {
    const action = r[0] ?? '';
    const input = r[1] ?? '';
    if (!action || !input) continue;
    const dev = (r[2] ?? '').split(/[;\s]/)[0] ?? '';
    const actionId = (ACTION_IDS as readonly string[]).includes(dev) ? dev : null;
    rows.push({ action, input, actionId });
  }
  return { rows, footer: parseTextBlocks(block?.fields['text-footer'] ?? '') };
}

function parseSources(block: RawBlock | undefined): SourceItem[] {
  const out: SourceItem[] = [];
  for (const line of (block?.fields['items'] ?? '').split(/\r?\n/)) {
    const m = /^\d+\.\s+(.*)$/.exec(line.trim());
    if (!m) continue;
    const entry = m[1]!;
    const used = /\bUsed for:\s*(.*)$/.exec(entry);
    const head = used ? entry.slice(0, used.index) : entry;
    const firstUrl = head.search(/https?:\/\//);
    const title = (firstUrl >= 0 ? head.slice(0, firstUrl) : head)
      .trim()
      .replace(/[.\s]+$/, '')
      .trim();
    const urls = [...head.matchAll(/https:\/\/[^\s<>"')]+/g)]
      .map((u) => safeHttps(u[0].replace(/[.,;:]+$/, '')))
      .filter((u): u is string => u !== null);
    out.push({
      title,
      urls,
      usedFor: (used?.[1] ?? '').trim().replace(/[.\s]+$/, ''),
    });
  }
  return out;
}

function parseFacts(md: string): Fact[] {
  const facts: Fact[] = [];
  for (const line of stripComments(md).split(/\r?\n/)) {
    if (!/^\|\s*fact-\d+\s*\|/.test(line)) continue;
    const c = cells(line);
    const id = c[0] ?? '';
    const text = (c[1] ?? '').trim();
    if (id && text) facts.push({ id, text });
  }
  return facts;
}

/** Parses the whole front-matter document. Throws when a part the game needs is missing. */
export function parseFrontMatter(md: string): FrontMatter {
  const blocks = parseBlocks(md);
  const byId = new Map(blocks.map((b) => [b.id, b]));
  const pagesOf = (heading: RegExp, prefix: string): FrontPage[] =>
    orderedIds(md, heading, prefix, blocks)
      .map((id) => byId.get(id))
      .filter((b): b is RawBlock => b !== undefined)
      .map(page);

  const howToPlay = pagesOf(/How to Play/, 'htp-');
  const about = pagesOf(/About/, 'about-').filter((p) => p.id !== 'about-sources');
  const noticeBlock = byId.get('notice-violence');
  const sourcesBlock = byId.get('about-sources');
  const controlsBlock = byId.get('htp-controls');
  if (howToPlay.length === 0) throw new Error('front-matter: no How to Play pages found');
  if (about.length === 0) throw new Error('front-matter: no About pages found');
  if (!noticeBlock) throw new Error('front-matter: notice-violence block not found');
  const facts = parseFacts(md);
  if (facts.length === 0) throw new Error('front-matter: no loading facts found');
  for (const f of facts) {
    if (isOffLimits(f.text)) throw new Error(`front-matter: ${f.id} holds off-limits wording`);
  }
  const creatorText = parseTextBlocks(byId.get('credits-creator')?.fields['text'] ?? '');
  const first = creatorText.find((b): b is Extract<TextBlock, { kind: 'p' }> => b.kind === 'p');
  const buttons = (noticeBlock.fields['buttons'] ?? '')
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);

  return {
    // The controls page is rendered from the table, not from its (empty) text, and goes last.
    howToPlay: howToPlay.filter((p) => p.id !== 'htp-controls'),
    controls: parseControls(controlsBlock),
    about,
    sources: {
      title: (sourcesBlock?.fields['title'] ?? 'Key sources').trim(),
      intro: parseTextBlocks(sourcesBlock?.fields['text-intro'] ?? '')
        .map((b) => (b.kind === 'p' ? b.text : b.items.join(' ')))
        .join(' '),
      items: parseSources(sourcesBlock),
    },
    notice: {
      title: (noticeBlock.fields['title'] ?? 'Before you play').trim(),
      text: parseTextBlocks(noticeBlock.fields['text'] ?? ''),
      buttons: buttons.length > 0 ? buttons : ['Continue', 'Open Settings'],
    },
    credits: {
      title: first?.text ?? 'American Revolution: Campaign',
      musicClosing: (byId.get('credits-music')?.fields['text-closing'] ?? '').trim(),
      history: (byId.get('credits-history')?.fields['text'] ?? '').trim(),
    },
    facts,
  };
}
