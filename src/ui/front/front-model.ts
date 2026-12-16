/**
 * Front-matter screens as element trees, DOM free (UI-06): How to Play, About, Credits, the
 * first-launch notice and the licence texts. Each builder returns `ViewNode`s (tag, class,
 * attributes, text, children); the view renders them with createElement, setAttribute and
 * textContent only, so doc strings are never parsed as markup. The only data attribute is `href`,
 * and only for https addresses (`safeHttps`).
 *
 * Rules applied here:
 *   - only pages with `status: ready` are shown; a page can also wait on a feature that does not
 *     exist yet (`FrontFeatures`), and the controls footer follows the same flags;
 *   - `{key:action}` tokens and the controls table read the player's live bindings;
 *   - Credits sections that have no rows are left out (Art and sound, Native sources).
 */
import type { ViewNode } from '../history/history-tree';
import type {
  CreditsData,
  FrontMatter,
  FrontPage,
  LicenseEntry,
  SourceItem,
  TableData,
  TextBlock,
} from './front-types';
import {
  bindingText,
  hostOf,
  linkify,
  swapKeyTokens,
  tokenResolver,
  type BindingTable,
} from './text-utils';

/** Features the front matter talks about that may not exist in the build yet. */
export interface FrontFeatures {
  /** A difficulty choice in Settings (Story, Standard, Veteran). Not built as of UI-06. */
  difficultySetting: boolean;
  /** A Controls tab in Settings with key rebinding (built in UI-09). */
  controlsRebinding: boolean;
}

export const DEFAULT_FEATURES: Readonly<FrontFeatures> = {
  difficultySetting: false,
  controlsRebinding: true,
};

/** Pages that describe a feature: hidden while the feature is missing. */
const PAGE_NEEDS: Readonly<Record<string, keyof FrontFeatures>> = {
  'htp-difficulty': 'difficultySetting',
};

export type FrontScreenId = 'how-to-play' | 'about' | 'credits' | 'notice' | 'licenses';

export const SCREEN_TITLES: Readonly<Record<Exclude<FrontScreenId, 'notice'>, string>> = {
  'how-to-play': 'How to Play',
  about: 'About',
  credits: 'Credits',
  licenses: 'Licence texts',
};

/**
 * Is the first-launch notice due? Once the player has seen it, never again by itself; `?notice=0`
 * switches it off for playtests (the notice stays reachable from About and Settings).
 */
export const noticeDue = (seen: boolean, flag: string | null): boolean => !seen && flag !== '0';

/** Pages to show: `ready` only, and not waiting on a missing feature. */
export function visiblePages(
  pages: readonly FrontPage[],
  features: Readonly<FrontFeatures> = DEFAULT_FEATURES,
): FrontPage[] {
  return pages.filter((p) => {
    if (p.status !== 'ready') return false;
    const need = PAGE_NEEDS[p.id];
    return need === undefined || features[need];
  });
}

const node = (
  tag: string,
  cls: string | undefined,
  text?: string,
  attrs?: Record<string, string>,
  children?: ViewNode[],
): ViewNode => ({
  tag,
  ...(cls ? { class: cls } : {}),
  ...(text !== undefined ? { text } : {}),
  ...(attrs ? { attrs } : {}),
  ...(children ? { children } : {}),
});

/** Text with https links as nodes (spans and anchors); text outside links stays plain. */
function inline(text: string): ViewNode[] {
  return linkify(text).map((p) =>
    p.href
      ? node('a', 'arc-front__link', p.text, {
          href: p.href,
          target: '_blank',
          rel: 'noopener noreferrer',
        })
      : node('span', undefined, p.text),
  );
}

function textNodes(blocks: readonly TextBlock[], swap: (s: string) => string): ViewNode[] {
  return blocks.map((b) =>
    b.kind === 'p'
      ? node('p', 'arc-front__text', swap(b.text))
      : node(
          'ul',
          'arc-front__list',
          undefined,
          undefined,
          b.items.map((i) => node('li', 'arc-front__item', swap(i))),
        ),
  );
}

function section(id: string, title: string | null, children: ViewNode[]): ViewNode {
  return node(
    'section',
    'arc-front__section',
    undefined,
    { id, 'data-testid': id },
    title ? [node('h2', 'arc-front__sub-heading', title), ...children] : children,
  );
}

/** `rows[r][c]` is the content (a node list) of one cell. */
function table(headers: readonly string[], rows: ViewNode[][][], label: string): ViewNode {
  return node('table', 'arc-front__table', undefined, { 'aria-label': label }, [
    node('thead', undefined, undefined, undefined, [
      node(
        'tr',
        undefined,
        undefined,
        undefined,
        headers.map((h) => node('th', undefined, h, { scope: 'col' })),
      ),
    ]),
    node(
      'tbody',
      undefined,
      undefined,
      undefined,
      rows.map((r) =>
        node(
          'tr',
          undefined,
          undefined,
          undefined,
          r.map((c) => node('td', undefined, undefined, undefined, c)),
        ),
      ),
    ),
  ]);
}

const plain = (text: string): ViewNode[] => [node('span', undefined, text)];

// ---- How to Play ----

export interface HowToPlayOptions {
  /** The player's live bindings (action id to input codes); null shows the written defaults. */
  bindings?: BindingTable | null;
  features?: Partial<FrontFeatures>;
}

/** The input cell of a controls row: the live binding when the row maps to an action. */
export function controlInput(
  row: { input: string; actionId: string | null },
  bindings: BindingTable | null | undefined,
): string {
  if (!row.actionId || !bindings || !(row.actionId in bindings)) return row.input;
  const live = bindingText(bindings[row.actionId]) ?? 'Not bound';
  // "(hold)" is how the key is used, not which key it is: keep it.
  const suffix = /\s*\((hold|toggle)\)\s*$/.exec(row.input)?.[0] ?? '';
  return `${live}${suffix}`;
}

const SETTINGS_CONTROLS_SENTENCE = /^Controls can be changed in Settings, under Controls\.\s*/;

export function howToPlayTree(fm: FrontMatter, options: HowToPlayOptions = {}): ViewNode[] {
  const features = { ...DEFAULT_FEATURES, ...options.features };
  const resolve = tokenResolver(options.bindings);
  const swap = (s: string): string => swapKeyTokens(s, resolve);
  const out: ViewNode[] = visiblePages(fm.howToPlay, features).map((p) =>
    section(p.id, p.title, textNodes(p.text, swap)),
  );
  if (fm.controls.rows.length > 0) {
    // The first footer sentence points at a Settings tab; it shows only when the tab exists.
    const footer = fm.controls.footer
      .map((b) =>
        b.kind === 'p' && !features.controlsRebinding
          ? { ...b, text: b.text.replace(SETTINGS_CONTROLS_SENTENCE, '') }
          : b,
      )
      .filter((b) => b.kind !== 'p' || b.text.length > 0);
    out.push(
      section('htp-controls', 'Controls', [
        table(
          ['Action', 'Input'],
          fm.controls.rows.map((r) => [
            plain(r.action),
            plain(swap(controlInput(r, options.bindings))),
          ]),
          'Controls',
        ),
        ...textNodes(footer, swap),
      ]),
    );
  }
  return out;
}

// ---- About ----

export interface AboutOptions {
  /** Adds the button that reopens the content notice. */
  noticeButton?: boolean;
}

function sourceItem(s: SourceItem): ViewNode {
  const linkLine: ViewNode[] = [];
  s.urls.forEach((u, i) => {
    if (i > 0) linkLine.push(node('span', 'arc-front__host', ' and '));
    linkLine.push(
      node('a', 'arc-front__link', hostOf(u), {
        href: u,
        target: '_blank',
        rel: 'noopener noreferrer',
      }),
    );
  });
  const kids = [node('span', 'arc-front__source-title', s.title)];
  if (linkLine.length > 0) {
    kids.push(node('span', 'arc-front__links', undefined, undefined, linkLine));
  }
  if (s.usedFor) kids.push(node('span', 'arc-front__used', `Used for: ${s.usedFor}.`));
  return node('li', 'arc-front__source', undefined, { 'data-testid': 'about-source' }, kids);
}

export function aboutTree(fm: FrontMatter, options: AboutOptions = {}): ViewNode[] {
  const out: ViewNode[] = visiblePages(fm.about).map((p) =>
    section(
      p.id,
      p.title,
      textNodes(p.text, (s) => s),
    ),
  );
  if (fm.sources.items.length > 0) {
    out.push(
      section('about-sources', fm.sources.title, [
        ...(fm.sources.intro ? [node('p', 'arc-front__text', fm.sources.intro)] : []),
        node('ol', 'arc-front__sources', undefined, undefined, fm.sources.items.map(sourceItem)),
      ]),
    );
  }
  if (options.noticeButton) {
    out.push(
      section('about-notice', null, [
        node('button', 'arc-front__button', 'Read the content notice again', {
          type: 'button',
          'data-action': 'notice',
          'data-testid': 'about-notice-button',
        }),
      ]),
    );
  }
  return out;
}

// ---- First-launch notice ----

export function noticeTree(fm: FrontMatter): ViewNode[] {
  return textNodes(fm.notice.text, (s) => s);
}

// ---- Credits ----

/** The named columns of a table, in the order asked for; names that are missing are skipped. */
function columns(t: TableData, names: readonly string[]): { headers: string[]; rows: string[][] } {
  const idx = names
    .map((n) => t.headers.findIndex((h) => h.toLowerCase() === n.toLowerCase()))
    .filter((i) => i >= 0);
  return {
    headers: idx.map((i) => t.headers[i]!),
    rows: t.rows.map((r) => idx.map((i) => r[i] ?? '')),
  };
}

/** A section's intro paragraphs, as plain text nodes (none when the section has no intro). */
const introNodes = (t: TableData): ViewNode[] =>
  (t.intro ?? []).map((p) => node('p', 'arc-front__text', p));

/** Table cells from plain strings, with https addresses turned into links. */
const cellRows = (rows: string[][]): ViewNode[][][] => rows.map((r) => r.map((c) => inline(c)));

export interface CreditsOptions {
  /** Adds the "Licence texts" button under the libraries table. */
  licensesButton?: boolean;
}

export function creditsTree(
  fm: FrontMatter,
  credits: CreditsData,
  options: CreditsOptions = {},
): ViewNode[] {
  const out: ViewNode[] = [];
  out.push(
    node('header', 'arc-front__credit-head', undefined, { 'data-testid': 'credits-creator' }, [
      node('p', 'arc-front__credit-title', fm.credits.title),
      node('p', 'arc-front__credit-by', `Created by ${credits.creator}`),
    ]),
  );

  if (credits.music.rows.length > 0) {
    const t = columns(credits.music, ['Tune', 'Arrangement', 'License']);
    const d = columns(credits.music, ['Tune', 'Author', 'Source edition used for checking']);
    out.push(
      section('credits-music', 'Music', [
        ...introNodes(credits.music),
        table(t.headers, cellRows(t.rows), 'Music'),
        ...(fm.credits.musicClosing ? [node('p', 'arc-front__text', fm.credits.musicClosing)] : []),
        node('details', 'arc-front__details', undefined, undefined, [
          node('summary', 'arc-front__summary', 'Editions used for checking'),
          node(
            'ul',
            'arc-front__list',
            undefined,
            undefined,
            d.rows.map((r) =>
              node('li', 'arc-front__item', undefined, undefined, [
                node('span', undefined, `${r[0] ?? ''}. ${r[1] ?? ''}. `),
                ...inline(r[2] ?? ''),
              ]),
            ),
          ),
        ]),
      ]),
    );
  }

  if (credits.assets.rows.length > 0) {
    const t = columns(credits.assets, credits.assets.headers);
    out.push(
      section('credits-assets', 'Art and sound', [
        ...introNodes(credits.assets),
        table(t.headers, cellRows(t.rows), 'Art and sound'),
      ]),
    );
  }

  if (credits.soundEffects.rows.length > 0) {
    const t = columns(credits.soundEffects, credits.soundEffects.headers);
    out.push(
      section('credits-sound', 'Sound effects', [
        ...introNodes(credits.soundEffects),
        table(t.headers, cellRows(t.rows), 'Sound effects'),
      ]),
    );
  }

  if (credits.native.rows.length > 0) {
    const t = columns(credits.native, credits.native.headers);
    out.push(
      section('credits-native-sources', 'Sources for Native history', [
        ...introNodes(credits.native),
        table(t.headers, cellRows(t.rows), 'Sources for Native history'),
      ]),
    );
  }

  if (credits.libraries.rows.length > 0) {
    const t = columns(credits.libraries, ['Name', 'Use', 'License', 'Source']);
    const useAt = t.headers.findIndex((h) => h.toLowerCase() === 'use');
    // CREDITS.md says "Build tool (not shipped)" for developers; players read "Build tool".
    const rows = t.rows.map((r) =>
      r.map((c, i) => (i === useAt ? c.replace(/\s*\(not shipped\)/i, '') : c)),
    );
    const kids: ViewNode[] = [
      ...introNodes(credits.libraries),
      table(t.headers, cellRows(rows), 'Built with'),
    ];
    if (options.licensesButton) {
      kids.push(
        node('button', 'arc-front__button', 'Licence texts', {
          type: 'button',
          'data-action': 'licenses',
          'data-testid': 'credits-licenses-button',
        }),
      );
    }
    out.push(section('credits-libraries', 'Built with', kids));
  }

  if (fm.credits.history) {
    out.push(
      section('credits-history', 'History', [node('p', 'arc-front__text', fm.credits.history)]),
    );
  }
  return out;
}

// ---- Licence texts ----

export function licensesTree(entries: readonly LicenseEntry[]): ViewNode[] {
  return [
    node(
      'p',
      'arc-front__text',
      'The libraries in this game are used under these licences. Each notice is printed in full.',
    ),
    ...entries.map((e) =>
      node('details', 'arc-front__details', undefined, { 'data-testid': `license-${e.id}` }, [
        node('summary', 'arc-front__summary', `${e.name}, ${e.spdx}`),
        node('pre', 'arc-front__license', e.text),
      ]),
    ),
  ];
}
