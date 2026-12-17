/**
 * Mission select view (UI-02a): a timeline grouped by Act over `buildSelectModel`. It only
 * draws and reports clicks; the model decides what is playable. The period map (ADR 0014 D-28,
 * `map-view.ts`) is the second view over the same model: a Timeline and Map switch in the header,
 * the choice kept for next time. The map is a separate chunk, fetched when it is first shown, so
 * the title's first load does not carry it.
 */
import type { ActGroup, MissionRow, SelectModel } from './select-model';
import type { MissionMapHandle } from './map-view';
import './menu.css';

export interface MissionSelectOptions {
  doc?: Document;
  /** Reads the model fresh each time the view is drawn (progress changes). */
  model(): SelectModel;
  /** The player pressed Play or Replay on a playable row. */
  onPlay(missionId: string): void;
  /** The player pressed History Notes on a row that has notes (UI-05). Without it no button shows. */
  onNotes?(missionId: string): void;
  onBack(): void;
  /** The view to open first; default is the one saved last time, else the timeline. */
  view?: SelectViewId;
}

export type SelectViewId = 'timeline' | 'map';

/** Where the chosen view is kept between visits. */
export const SELECT_VIEW_KEY = 'arc.select.view';

export interface MissionSelectHandle {
  readonly element: HTMLElement;
  /** Redraws from the current model. */
  refresh(): void;
  /** Moves focus to the first playable button and scrolls it into view. */
  focusNext(): void;
  dispose(): void;
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

function make<K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const el = doc.createElement(tag);
  el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function rowElement(
  doc: Document,
  row: MissionRow,
  onPlay: (id: string) => void,
  onNotes?: (id: string) => void,
): HTMLLIElement {
  const li = make(doc, 'li', 'arc-sel__row');
  li.dataset['testid'] = 'mission-row';
  li.dataset['id'] = row.id;
  li.dataset['state'] = row.state;
  li.dataset['order'] = String(row.order);

  li.append(make(doc, 'p', 'arc-sel__date', row.dateLabel));

  const body = make(doc, 'div', 'arc-sel__body');
  // aria-disabled sits on the body only, so the History Notes button of an unlocked row is never disabled.
  if (!row.playable) body.setAttribute('aria-disabled', 'true');
  const title = make(doc, 'h3', 'arc-sel__title');
  title.append(make(doc, 'span', 'arc-sel__num', String(row.order)), ` ${row.title}`);
  body.append(title, make(doc, 'p', 'arc-sel__meta', `${row.place}. ${row.roleTitle}.`));
  if (row.state === 'available' || row.state === 'finished') {
    const stats = make(doc, 'p', 'arc-sel__stats');
    if (row.bestGrade) {
      const g = make(doc, 'span', 'arc-sel__grade', row.bestGrade);
      g.dataset['testid'] = 'mission-grade';
      g.title = 'Best grade';
      stats.append(g);
    }
    if (row.outcomesLabel) stats.append(make(doc, 'span', 'arc-sel__outcomes', row.outcomesLabel));
    body.append(stats);
  }
  li.append(body);

  const side = make(doc, 'div', 'arc-sel__side');
  const status = make(doc, 'span', 'arc-sel__status', row.status);
  status.dataset['testid'] = 'mission-status';
  side.append(status);
  if (onNotes && row.hasNotes) {
    const notes = make(doc, 'button', 'arc-btn arc-btn--quiet arc-sel__notes', 'History Notes');
    notes.type = 'button';
    notes.dataset['testid'] = 'mission-notes';
    notes.setAttribute('aria-label', `History Notes: ${row.title}`);
    notes.addEventListener('click', () => onNotes(row.id));
    side.append(notes);
  }
  if (row.action) {
    const button = make(doc, 'button', 'arc-btn arc-sel__play', row.action);
    button.type = 'button';
    button.dataset['testid'] = 'mission-play';
    button.setAttribute('aria-label', `${row.action} ${row.title}`);
    button.addEventListener('click', () => onPlay(row.id));
    side.append(button);
  }
  li.append(side);
  return li;
}

function actElement(
  doc: Document,
  group: ActGroup,
  onPlay: (id: string) => void,
  onNotes?: (id: string) => void,
): HTMLElement {
  const section = make(doc, 'section', 'arc-sel__act');
  section.dataset['testid'] = 'act';
  section.dataset['act'] = String(group.act);
  const head = make(doc, 'header', 'arc-sel__acthead');
  head.append(
    make(doc, 'span', 'arc-sel__actnum', `Act ${ROMAN[group.act - 1] ?? group.act}`),
    make(doc, 'h2', 'arc-sel__acttitle', group.title),
    make(doc, 'span', 'arc-sel__span', group.span),
  );
  section.append(head);
  const list = make(doc, 'ol', 'arc-sel__list');
  for (const row of group.rows) list.append(rowElement(doc, row, onPlay, onNotes));
  section.append(list);
  return section;
}

/** The saved view; storage may be missing or blocked, so any failure means the timeline. */
function readView(doc: Document): SelectViewId {
  try {
    return doc.defaultView?.localStorage.getItem(SELECT_VIEW_KEY) === 'map' ? 'map' : 'timeline';
  } catch {
    return 'timeline';
  }
}

function writeView(doc: Document, id: SelectViewId): void {
  try {
    doc.defaultView?.localStorage.setItem(SELECT_VIEW_KEY, id);
  } catch {
    // Blocked storage: the choice lasts for this visit only.
  }
}

export function createMissionSelect(options: MissionSelectOptions): MissionSelectHandle {
  const doc = options.doc ?? document;
  const element = make(doc, 'section', 'arc-sel');
  element.dataset['testid'] = 'mission-select';
  element.setAttribute('aria-label', 'Campaign');

  const head = make(doc, 'header', 'arc-sel__head');
  const back = make(doc, 'button', 'arc-btn arc-btn--quiet', 'Back');
  back.type = 'button';
  back.dataset['testid'] = 'select-back';
  back.addEventListener('click', () => options.onBack());
  head.append(make(doc, 'h1', 'arc-sel__heading', 'Campaign'), back);
  const scroller = make(doc, 'div', 'arc-sel__scroll');
  scroller.tabIndex = -1;
  const mapHost = make(doc, 'div', 'arc-sel__scroll arc-sel__map');
  mapHost.hidden = true;
  /** Only the view on show is in the page, so a test id (and a screen reader) meets each mission once. */
  let map: MissionMapHandle | null = null;

  // Timeline and Map: two buttons, one pressed.
  const views = make(doc, 'div', 'arc-sel__views');
  views.setAttribute('role', 'group');
  views.setAttribute('aria-label', 'View');
  const viewButtons = new Map<SelectViewId, HTMLButtonElement>();
  for (const [id, label] of [
    ['timeline', 'Timeline'],
    ['map', 'Map'],
  ] as const) {
    const b = make(doc, 'button', 'arc-btn arc-btn--quiet arc-sel__view', label);
    b.type = 'button';
    b.dataset['testid'] = `select-view-${id}`;
    b.addEventListener('click', () => show(id));
    viewButtons.set(id, b);
    views.append(b);
  }
  head.insertBefore(views, back);
  element.append(head, scroller, mapHost);

  let current: SelectViewId = options.view ?? readView(doc);
  let disposed = false;
  let loading = false;
  /** `focusNext` was asked for while the map was still on its way. */
  let focusWhenReady = false;

  function mapNote(text: string): void {
    const note = make(doc, 'p', 'arc-sel__mapnote', text);
    note.setAttribute('role', 'status');
    mapHost.replaceChildren(note);
  }

  function openMap(): void {
    if (map) {
      mapHost.replaceChildren(map.element);
      return;
    }
    if (loading) return;
    loading = true;
    mapNote('Unrolling the map.');
    import('./map-view').then(
      ({ createMissionMap }) => {
        loading = false;
        if (disposed || current !== 'map') return;
        map = createMissionMap({
          doc,
          model: options.model,
          onPlay: options.onPlay,
          ...(options.onNotes ? { onNotes: options.onNotes } : {}),
        });
        mapHost.replaceChildren(map.element);
        // Focus the pin only if the player has not moved on in the meantime.
        const held = doc.activeElement;
        if (focusWhenReady && (held === viewButtons.get('map') || held === doc.body))
          map.focusNext();
        focusWhenReady = false;
      },
      () => {
        loading = false;
        if (!disposed && current === 'map')
          mapNote('The map could not be loaded. The Timeline has every mission.');
      },
    );
  }

  function show(id: SelectViewId): void {
    current = id;
    writeView(doc, id);
    scroller.hidden = id !== 'timeline';
    mapHost.hidden = id !== 'map';
    if (id === 'map') {
      scroller.replaceChildren();
      openMap();
    } else {
      focusWhenReady = false;
      map?.dispose();
      map = null;
    }
    for (const [vid, b] of viewButtons) b.setAttribute('aria-pressed', String(vid === id));
    element.dataset['view'] = id;
    refresh();
  }

  function refresh(): void {
    if (disposed) return;
    if (current === 'map') {
      map?.refresh();
      return;
    }
    const model = options.model();
    const keep = scroller.scrollTop;
    scroller.replaceChildren(
      ...model.acts.map((g) => actElement(doc, g, options.onPlay, options.onNotes)),
    );
    scroller.scrollTop = keep;
  }
  show(current);

  return {
    element,
    refresh,
    focusNext() {
      if (current === 'map') {
        if (map) map.focusNext();
        else {
          focusWhenReady = true;
          viewButtons.get('map')?.focus({ preventScroll: true });
        }
        return;
      }
      const next = options.model().next;
      const li = next ? scroller.querySelector<HTMLElement>(`[data-id="${next.id}"]`) : null;
      // Play is the main action; History Notes must not take the first focus.
      const button =
        li?.querySelector<HTMLButtonElement>('.arc-sel__play') ??
        li?.querySelector<HTMLButtonElement>('button');
      (button ?? back).focus({ preventScroll: true });
      li?.scrollIntoView({ block: 'center' });
    },
    dispose() {
      disposed = true;
      map?.dispose();
      element.remove();
    },
  };
}
