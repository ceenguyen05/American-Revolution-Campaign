/**
 * History Notes card as a plain element tree (UI-05). Pure: no DOM. `historyTree` turns the card
 * model into `ViewNode`s (tag, class, attributes, text, children) and the view renders them with
 * `createElement`, `setAttribute` and `textContent` only. Text sits in `text` and is never parsed
 * as markup, so mission data cannot inject elements. The only attribute that carries mission
 * data is `href`, and only for https addresses. A later Codex page can render the same tree.
 */
import type { HistoryCardModel } from './history-model';

export interface ViewNode {
  tag: string;
  class?: string;
  /** Plain text of the element (before its children). */
  text?: string;
  attrs?: Record<string, string>;
  children?: ViewNode[];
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

/** The header and body of the card (the panel and the Close button belong to the view). */
export function historyTree(
  model: HistoryCardModel,
  headingId = 'arc-hist-heading',
): { head: ViewNode; body: ViewNode } {
  const headKids = [node('h1', 'arc-hist__heading', model.heading, { id: headingId })];
  if (model.subtitle) headKids.push(node('p', 'arc-hist__sub', model.subtitle));
  const head = node('header', 'arc-hist__head', undefined, undefined, headKids);

  const sections: ViewNode[] = [];
  if (model.happened.length > 0) {
    sections.push(
      node('section', 'arc-hist__section', undefined, { 'data-testid': 'history-happened' }, [
        node('h2', 'arc-hist__sub-heading', model.happenedHeading),
        ...model.happened.map((p) => node('p', 'arc-hist__text', p)),
      ]),
    );
  }
  if (model.dramatized.length > 0) {
    sections.push(
      node('section', 'arc-hist__section', undefined, { 'data-testid': 'history-dramatized' }, [
        node('h2', 'arc-hist__sub-heading', model.dramatizedHeading),
        node(
          'ul',
          'arc-hist__list',
          undefined,
          undefined,
          model.dramatized.map((l) => node('li', 'arc-hist__item', l)),
        ),
      ]),
    );
  }
  if (model.limits.length > 0) {
    sections.push(
      node('section', 'arc-hist__section', undefined, { 'data-testid': 'history-limits' }, [
        node('h2', 'arc-hist__sub-heading', model.limitsHeading),
        node(
          'ul',
          'arc-hist__list',
          undefined,
          undefined,
          model.limits.map((l) => node('li', 'arc-hist__item', l)),
        ),
      ]),
    );
  }
  if (model.sources.length > 0) {
    const items = model.sources.map((s) =>
      node(
        'li',
        'arc-hist__source',
        undefined,
        { 'data-testid': 'history-source' },
        s.linkable
          ? [
              node('a', 'arc-hist__link', s.title, {
                href: s.url,
                target: '_blank',
                rel: 'noopener noreferrer',
              }),
              node('span', 'arc-hist__host', ` (${s.host})`),
            ]
          : [node('span', 'arc-hist__link', s.title)],
      ),
    );
    sections.push(
      node('section', 'arc-hist__section', undefined, { 'data-testid': 'history-sources' }, [
        node('h2', 'arc-hist__sub-heading', model.sourcesHeading),
        node('ol', 'arc-hist__sources', undefined, undefined, items),
      ]),
    );
  }
  const body = node(
    'div',
    'arc-hist__body',
    undefined,
    {
      'data-testid': 'history-notes-body',
      // A scrolling region the keyboard can reach (arrow keys and Page Down scroll it).
      tabindex: '0',
      role: 'region',
      'aria-label': 'History Notes text',
    },
    sections,
  );
  return { head, body };
}
