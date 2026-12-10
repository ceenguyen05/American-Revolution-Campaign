/**
 * Text helpers for the front-matter screens (UI-06). Pure. Everything the screens print goes
 * through these and then through `textContent`; links go through `safeHttps` first.
 */
import type { TextBlock } from './front-types';

/** An address the screens may link to: https only, no whitespace, parseable. */
export function safeHttps(url: string): string | null {
  if (!/^https:\/\/[^\s<>"']+$/.test(url)) return null;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && u.hostname.length > 0 ? u.href : null;
  } catch {
    return null;
  }
}

/** Words that may never reach a player or a bundle (AGENTS.md). Rows with them are dropped. */
export const isOffLimits = (text: string): boolean =>
  /\b(claude|anthropic|opengame)\b/i.test(text) || /\bAI\b/.test(text);

/** Splits `text:` content into paragraphs and bullet lists (blank line = paragraph break). */
export function parseTextBlocks(raw: string): TextBlock[] {
  const blocks: TextBlock[] = [];
  let para: string[] = [];
  let list: string[] = [];
  const flushPara = (): void => {
    if (para.length > 0) blocks.push({ kind: 'p', text: para.join(' ') });
    para = [];
  };
  const flushList = (): void => {
    if (list.length > 0) blocks.push({ kind: 'ul', items: list });
    list = [];
  };
  for (const line of raw.split(/\r?\n/)) {
    const t = line.trim();
    if (t === '') {
      flushPara();
      flushList();
    } else if (t.startsWith('- ')) {
      flushPara();
      list.push(t.slice(2).trim());
    } else {
      flushList();
      para.push(t);
    }
  }
  flushPara();
  flushList();
  return blocks;
}

const TOKEN = /\{key:([a-z]+)\}/g;

/**
 * Swaps `{key:action}` tokens for the player's live binding. `resolve` returns the text to print
 * (already joined and labelled) or null when the action is unknown, and then the action name
 * stays, so a bad token is visible instead of silent.
 */
export function swapKeyTokens(text: string, resolve: (action: string) => string | null): string {
  return text.replace(TOKEN, (_all, action: string) => resolve(action) ?? action);
}

/** Human label for an input code (`KeyW`, `ArrowUp`, `Mouse2`), as the How to Play page prints it. */
export function bindingLabel(code: string): string {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^Numpad\d$/.test(code)) return `Numpad ${code.slice(6)}`;
  const named: Record<string, string> = {
    Mouse0: 'Left mouse button',
    Mouse1: 'Middle mouse button',
    Mouse2: 'Right mouse button',
    ShiftLeft: 'Left Shift',
    ShiftRight: 'Right Shift',
    ControlLeft: 'Left Ctrl',
    ControlRight: 'Right Ctrl',
    AltLeft: 'Left Alt',
    AltRight: 'Right Alt',
    Space: 'Space',
    Tab: 'Tab',
    Enter: 'Enter',
    Backspace: 'Backspace',
    ArrowUp: 'Up arrow',
    ArrowDown: 'Down arrow',
    ArrowLeft: 'Left arrow',
    ArrowRight: 'Right arrow',
  };
  return named[code] ?? code;
}

/** "W or Up arrow", or null when nothing is bound. Duplicates are printed once. */
export function bindingText(codes: readonly string[] | undefined): string | null {
  if (!codes || codes.length === 0) return null;
  return [...new Set(codes.map(bindingLabel))].join(' or ');
}

export type BindingTable = Readonly<Record<string, readonly string[]>>;

/** The resolver for `swapKeyTokens` over a live binding table (null table: tokens stay named). */
export function tokenResolver(
  bindings: BindingTable | null | undefined,
): (action: string) => string | null {
  return (action) => {
    if (!bindings || !(action in bindings)) return null;
    return bindingText(bindings[action]) ?? 'unbound';
  };
}

/** Strips the light markdown used in CREDITS.md (code ticks, bold and single-star emphasis). */
export function cleanInline(text: string): string {
  return text
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export type InlinePart = { text: string; href?: string };

/** Splits text into plain parts and https links (other schemes stay plain text). */
export function linkify(text: string): InlinePart[] {
  const parts: InlinePart[] = [];
  const re = /https:\/\/[^\s<>"')]+/g;
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const url = m[0].replace(/[.,;:]+$/, '');
    const href = safeHttps(url);
    if (!href) continue;
    if (m.index > last) parts.push({ text: text.slice(last, m.index) });
    parts.push({ text: url, href });
    last = m.index + url.length;
    re.lastIndex = last;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts.length > 0 ? parts : [{ text }];
}

/** Host of an https address, for the small grey label after a link. */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}
