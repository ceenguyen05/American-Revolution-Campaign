import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { M10 } from '../../src/missions/data/m10-midnight-ride';
import { M11 } from '../../src/missions/data/m11-the-green';
import { M12 } from '../../src/missions/data/m12-bridge-and-road';
import {
  buildHistoryCard,
  hasHistoryNotes,
  HISTORY_HEADINGS,
  sourceHost,
  type HistoryNotesLike,
} from '../../src/ui/history/history-model';
import { historyTree, type ViewNode } from '../../src/ui/history/history-tree';
import { buildSelectModel, catalogById, type CatalogInfo } from '../../src/ui/menu/select-model';
import { OUTLINE } from '../../src/ui/menu/outline';

const notes = (extra: Partial<HistoryNotesLike> = {}): HistoryNotesLike => ({
  whatHappened: 'On 18 April 1775 the troops left Boston.',
  dramatized: ['Conversations are invented.', 'The ride is compressed.'],
  sources: [
    { title: 'Massachusetts Historical Society, deposition', url: 'https://www.masshist.org/x' },
    { title: 'National Park Service, April 19, 1775', url: 'https://www.nps.gov/mima/y.htm' },
  ],
  ...extra,
});

/** Every node of a tree, depth first. */
function walk(n: ViewNode, out: ViewNode[] = []): ViewNode[] {
  out.push(n);
  for (const c of n.children ?? []) walk(c, out);
  return out;
}

describe('History Notes card model', () => {
  it('renders what happened, what was dramatized and the sources, in that order', () => {
    const card = buildHistoryCard(notes(), {
      title: 'The Midnight Ride',
      dateLabel: 'April 18, 1775',
    });
    expect(card).not.toBeNull();
    expect(card!.heading).toBe('History Notes');
    expect(card!.subtitle).toBe('The Midnight Ride. April 18, 1775');
    expect([card!.happenedHeading, card!.dramatizedHeading, card!.sourcesHeading]).toEqual([
      HISTORY_HEADINGS.happened,
      HISTORY_HEADINGS.dramatized,
      HISTORY_HEADINGS.sources,
    ]);
    expect(card!.happened).toEqual(['On 18 April 1775 the troops left Boston.']);
    expect(card!.dramatized).toHaveLength(2);
    expect(card!.sources.map((s) => s.host)).toEqual(['www.masshist.org', 'www.nps.gov']);
    expect(card!.sources.every((s) => s.linkable)).toBe(true);
  });

  it('returns null when there is nothing to show', () => {
    expect(buildHistoryCard(null)).toBeNull();
    expect(buildHistoryCard(undefined)).toBeNull();
    expect(buildHistoryCard({ whatHappened: ' ', dramatized: [''], sources: [] })).toBeNull();
    expect(hasHistoryNotes(notes())).toBe(true);
    expect(hasHistoryNotes(null)).toBe(false);
  });

  it('folds stray whitespace, splits paragraphs at blank lines and drops empty lines', () => {
    const card = buildHistoryCard(
      notes({
        whatHappened: 'First  line\nstill first.\n\nSecond paragraph.',
        dramatized: ['  a  ', '', 'b'],
      }),
    );
    expect(card!.happened).toEqual(['First line still first.', 'Second paragraph.']);
    expect(card!.dramatized).toEqual(['a', 'b']);
  });

  it('only https addresses are linkable; anything else stays text', () => {
    const card = buildHistoryCard(
      notes({
        sources: [
          { title: 'Plain', url: 'http://example.com/a' },
          { title: 'Script', url: 'javascript:alert(1)' },
          { title: 'Good', url: 'https://example.org/a?b=1#c' },
        ],
      }),
    );
    expect(card!.sources.map((s) => s.linkable)).toEqual([false, false, true]);
    expect(card!.sources[2]!.host).toBe('example.org');
    expect(sourceHost('https://WWW.NPS.gov/x')).toBe('www.nps.gov');
    expect(sourceHost('ftp://x')).toBe('');
  });
});

describe('History Notes card tree (pure view over the data)', () => {
  it('lists every source as a numbered item with an https link', () => {
    const card = buildHistoryCard(notes())!;
    const { body } = historyTree(card);
    const all = walk(body);
    const items = all.filter((n) => n.attrs?.['data-testid'] === 'history-source');
    expect(items).toHaveLength(2);
    const links = all.filter((n) => n.tag === 'a');
    expect(links.map((n) => n.attrs?.['href'])).toEqual([
      'https://www.masshist.org/x',
      'https://www.nps.gov/mima/y.htm',
    ]);
    for (const a of links) {
      expect(a.attrs?.['target']).toBe('_blank');
      expect(a.attrs?.['rel']).toBe('noopener noreferrer');
    }
    expect(all.find((n) => n.tag === 'ol')).toBeDefined();
  });

  it('keeps mission text as plain text: markup stays in `text` and never becomes elements', () => {
    const hostile = '<img src=x onerror=alert(1)><script>alert(2)</script> & "quoted"';
    const card = buildHistoryCard(
      notes({
        whatHappened: hostile,
        dramatized: [hostile],
        sources: [{ title: hostile, url: 'https://example.org/' }],
      }),
      { title: hostile, dateLabel: hostile },
    )!;
    const { head, body } = historyTree(card);
    const all = [...walk(head), ...walk(body)];
    const tags = new Set(all.map((n) => n.tag));
    // Only the fixed layout tags exist; no img or script from the data.
    expect([...tags].sort()).toEqual(
      ['a', 'div', 'h1', 'h2', 'header', 'li', 'ol', 'p', 'section', 'span', 'ul'].sort(),
    );
    expect(
      all.filter((n) => n.text === hostile.replace(/\s+/g, ' ')).length,
    ).toBeGreaterThanOrEqual(3);
    // No attribute carries the hostile string except through the https href.
    for (const n of all) {
      for (const [k, v] of Object.entries(n.attrs ?? {})) {
        expect(v.includes('<')).toBe(false);
        expect(k.startsWith('on')).toBe(false);
      }
    }
  });

  it('a non-https source gets no href', () => {
    const card = buildHistoryCard(
      notes({ sources: [{ title: 'Odd', url: 'javascript:alert(1)' }] }),
    )!;
    const all = walk(historyTree(card).body);
    expect(all.some((n) => n.tag === 'a')).toBe(false);
    expect(all.some((n) => n.attrs && 'href' in n.attrs)).toBe(false);
  });

  it('shows "What the sources cannot settle" between the dramatized list and the sources', () => {
    const limits = ['Revere gave only two clock times.', 'The count of officers differs.'];
    const card = buildHistoryCard(notes({ limits }))!;
    expect(card.limitsHeading).toBe('What the sources cannot settle');
    expect(card.limitsHeading).toBe(HISTORY_HEADINGS.limits);
    expect(card.limits).toEqual(limits);
    const { body } = historyTree(card);
    const ids = (body.children ?? []).map((n) => n.attrs?.['data-testid']);
    expect(ids).toEqual([
      'history-happened',
      'history-dramatized',
      'history-limits',
      'history-sources',
    ]);
    const section = body.children![2]!;
    expect(section.children![0]).toMatchObject({
      tag: 'h2',
      text: 'What the sources cannot settle',
    });
    expect(section.children![1]!.children!.map((n) => n.text)).toEqual(limits);
  });

  it('has no limits section without limits, or with only blank lines', () => {
    for (const extra of [{}, { limits: [] }, { limits: ['  ', ''] }]) {
      const card = buildHistoryCard(notes(extra))!;
      expect(card.limits).toEqual([]);
      const ids = walk(historyTree(card).body).map((n) => n.attrs?.['data-testid']);
      expect(ids).not.toContain('history-limits');
    }
  });

  it('draws limits as plain text, never markup', () => {
    const hostile = '<img src=x onerror=alert(1)>';
    const card = buildHistoryCard(notes({ limits: [hostile] }))!;
    const items = walk(historyTree(card).body).filter((n) => n.tag === 'li' && n.text === hostile);
    expect(items).toHaveLength(1);
    expect(items[0]!.children).toBeUndefined();
  });

  it('leaves the production note out of the limits (M17 limit 23, M16 last limit)', () => {
    const card = buildHistoryCard(
      notes({
        limits: [
          'Real limit. One source says X.',
          'Wording not re-read. Taken from earlier readings.',
        ],
      }),
    )!;
    expect(card.limits).toEqual(['Real limit. One source says X.']);
  });

  it('a long card (22 limits, 21 sources) keeps every line inside one keyboard-scrollable body that the CSS scrolls', () => {
    const limits = Array.from({ length: 22 }, (_, i) => `Limit ${i + 1}. ${'word '.repeat(40)}`);
    const sources = Array.from({ length: 21 }, (_, i) => ({
      title: `Source ${i + 1}`,
      url: `https://example.org/${'long-path-'.repeat(8)}${i}`,
    }));
    const card = buildHistoryCard(notes({ limits, sources }))!;
    const { body } = historyTree(card);
    const all = walk(body);
    expect(all.filter((n) => n.attrs?.['data-testid'] === 'history-source')).toHaveLength(21);
    expect(
      all.filter((n) => n.class === 'arc-hist__item' && n.text?.startsWith('Limit')),
    ).toHaveLength(22);
    expect(body.attrs?.['tabindex']).toBe('0');
    const css = readFileSync(new URL('../../src/ui/history/history.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.arc-hist__panel \{[^}]*max-height: 92vh/);
    expect(css).toMatch(/\.arc-hist__body \{[^}]*overflow-y: auto/);
  });

  it('omits a section that has no lines', () => {
    const card = buildHistoryCard(notes({ dramatized: [] }))!;
    const ids = walk(historyTree(card).body).map((n) => n.attrs?.['data-testid']);
    expect(ids).toContain('history-happened');
    expect(ids).toContain('history-sources');
    expect(ids).not.toContain('history-dramatized');
  });

  it('the view draws only with textContent and setAttribute, never innerHTML', () => {
    for (const file of ['history-view.ts', 'history-tree.ts', 'history-model.ts']) {
      const src = readFileSync(new URL(`../../src/ui/history/${file}`, import.meta.url), 'utf8');
      const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      expect(code).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
    }
  });

  it('builds a full card for the notes of M10, M11 and M12', () => {
    for (const m of [M10, M11, M12]) {
      const card = buildHistoryCard(m.historyNotes, { title: m.title, dateLabel: m.date.label });
      expect(card, m.id).not.toBeNull();
      expect(card!.happened.length, m.id).toBeGreaterThan(0);
      expect(card!.dramatized.length, m.id).toBe(m.historyNotes.dramatized.length);
      expect(card!.sources.length, m.id).toBe(m.historyNotes.sources.length);
      // DATA-01: M10 to M12 each carry three honest limits.
      expect(card!.limits.length, m.id).toBe(m.historyNotes.limits?.length ?? 0);
      expect(card!.limits.length, m.id).toBeGreaterThanOrEqual(3);
      expect(
        card!.sources.every((s) => s.linkable),
        m.id,
      ).toBe(true);
    }
  });
});

describe('History Notes on the mission select', () => {
  const info = (id: string, title: string, withNotes: boolean): CatalogInfo => ({
    id,
    title,
    dateLabel: 'a date',
    place: 'a place',
    roleTitle: 'a role',
    outcomeCount: 5,
    ...(withNotes ? { historyNotes: notes() } : {}),
  });

  it('rows with notes get the button flag; rows without notes and In production rows do not', () => {
    const model = buildSelectModel(
      OUTLINE,
      catalogById([
        info('a4-midnight-ride', 'The Midnight Ride', true),
        info('a4-lexington-green', 'The Green', false),
        { ...info('a4-north-bridge', 'The Bridge', true), historyNotes: null },
      ]),
    );
    const flag = (id: string): boolean | undefined => model.byId.get(id)?.hasNotes;
    expect(flag('a4-midnight-ride')).toBe(true);
    expect(flag('a4-lexington-green')).toBe(false);
    expect(flag('a4-north-bridge')).toBe(false);
    const inProduction = model.rows.filter((r) => r.state === 'in-production');
    expect(inProduction.length).toBe(21);
    expect(inProduction.every((r) => !r.hasNotes)).toBe(true);
  });

  const sliceCatalog = (): CatalogInfo[] =>
    [M10, M11, M12].map((m) => ({
      id: m.id,
      title: m.title,
      dateLabel: m.date.label,
      place: m.place.name,
      roleTitle: m.role.title,
      outcomeCount: m.outcomes.length,
      historyNotes: m.historyNotes,
    }));

  it('locked rows have no button: the notes name what a mission dramatizes (UI-05 ruling)', () => {
    const model = buildSelectModel(OUTLINE, catalogById(sliceCatalog()));
    expect(model.byId.get(M11.id)?.state).toBe('locked');
    expect(model.byId.get(M12.id)?.state).toBe('locked');
    expect(model.rows.filter((r) => r.hasNotes).map((r) => r.id)).toEqual([M10.id]);
  });

  it('the button appears as each slice mission unlocks', () => {
    const entry = { completed: true, outcomesDiscovered: ['pass'] };
    const afterM10 = buildSelectModel(OUTLINE, catalogById(sliceCatalog()), {
      missions: { [M10.id]: entry },
    });
    expect(afterM10.rows.filter((r) => r.hasNotes).map((r) => r.id)).toEqual([M10.id, M11.id]);
    const afterM11 = buildSelectModel(OUTLINE, catalogById(sliceCatalog()), {
      missions: { [M10.id]: entry, [M11.id]: entry },
    });
    expect(afterM11.rows.filter((r) => r.hasNotes).map((r) => r.id)).toEqual([
      M10.id,
      M11.id,
      M12.id,
    ]);
  });
});
