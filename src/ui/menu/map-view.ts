/**
 * The campaign map (ADR 0014 D-28, Polish): an SVG drawing of the eastern colonies with a pin for
 * each of the 24 missions, and a detail panel for the one chosen. It reads the same select model as
 * the timeline and reports the same Play and History Notes presses. The drawing is plain SVG and
 * CSS (no image, nothing animated); the pins are real buttons laid over it, so focus, Enter and
 * Space work as anywhere else, and the arrow keys move along the campaign order. Six act buttons
 * pick out one act's pins; a finished pin carries the best grade. Loaded only when the Map view is
 * first opened (see `select-view.ts`).
 */
import {
  LAND,
  LONG_ISLAND,
  MAP_HEIGHT,
  MAP_WIDTH,
  REGION_LABELS,
  RIVERS,
  WATER,
  WATER_LABELS,
  pathOf,
  project,
} from './map-geo';
import {
  actEntry,
  buildMapPins,
  initialSelection,
  neighbourOrder,
  type MapKey,
  type MapPin,
} from './map-model';
import { ACTS } from './outline';
import type { SelectModel } from './select-model';
import './map.css';

export interface MissionMapOptions {
  doc: Document;
  model(): SelectModel;
  onPlay(missionId: string): void;
  onNotes?(missionId: string): void;
}

export interface MissionMapHandle {
  readonly element: HTMLElement;
  refresh(): void;
  /** Focuses the pin of the mission Continue would start (or the chosen one). */
  focusNext(): void;
  dispose(): void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];
const KEYS: readonly string[] = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'];

function svg<K extends keyof SVGElementTagNameMap>(
  doc: Document,
  tag: K,
  attrs: Record<string, string | number> = {},
  className?: string,
): SVGElementTagNameMap[K] {
  const el = doc.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  if (className) el.setAttribute('class', className);
  return el;
}

/** The drawing itself, once: land, lakes, rivers, names, compass and title. */
function drawMap(doc: Document): SVGSVGElement {
  const root = svg(doc, 'svg', {
    viewBox: `0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`,
    preserveAspectRatio: 'xMidYMid meet',
    'aria-hidden': 'true',
    focusable: 'false',
  });
  root.append(svg(doc, 'rect', { width: MAP_WIDTH, height: MAP_HEIGHT }, 'arc-map__sea'));
  root.append(svg(doc, 'path', { d: pathOf(LAND, true) }, 'arc-map__land'));
  root.append(svg(doc, 'path', { d: pathOf(LONG_ISLAND, true) }, 'arc-map__land'));
  for (const w of WATER) root.append(svg(doc, 'path', { d: pathOf(w, true) }, 'arc-map__water'));
  for (const r of RIVERS)
    root.append(svg(doc, 'path', { d: pathOf(r.line, false) }, 'arc-map__river'));
  // A graticule every five degrees, faint, as an engraved map has.
  for (const lon of [-80, -75, -70]) {
    const a = project([lon, 45.5]);
    const b = project([lon, 33.5]);
    root.append(svg(doc, 'line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y }, 'arc-map__grid'));
  }
  for (const lat of [35, 40, 45]) {
    const a = project([-83, lat]);
    const b = project([-66.5, lat]);
    root.append(svg(doc, 'line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y }, 'arc-map__grid'));
  }
  for (const l of REGION_LABELS) {
    const p = project(l.at);
    const t = svg(doc, 'text', { x: p.x, y: p.y, 'font-size': 22 * l.size }, 'arc-map__region');
    t.textContent = l.text;
    root.append(t);
  }
  for (const l of WATER_LABELS) {
    const p = project(l.at);
    const t = svg(doc, 'text', { x: p.x, y: p.y, 'font-size': 22 * l.size }, 'arc-map__waterlabel');
    t.textContent = l.text;
    root.append(t);
  }
  // Compass rose, bottom right over the sea.
  const cx = MAP_WIDTH - 90;
  const cy = MAP_HEIGHT - 90;
  const rose = svg(doc, 'g', { transform: `translate(${cx} ${cy})` }, 'arc-map__rose');
  rose.append(
    svg(doc, 'circle', { r: 46 }, 'arc-map__rose-ring'),
    svg(doc, 'path', { d: 'M0 -56 L9 0 L0 56 L-9 0Z' }, 'arc-map__rose-ns'),
    svg(doc, 'path', { d: 'M-56 0 L0 -9 L56 0 L0 9Z' }, 'arc-map__rose-ew'),
  );
  const n = svg(
    doc,
    'text',
    { x: 0, y: -62, 'text-anchor': 'middle', 'font-size': 20 },
    'arc-map__rose-n',
  );
  n.textContent = 'N';
  rose.append(n);
  root.append(rose);
  // Cartouche, top left.
  const cart = svg(doc, 'g', { transform: 'translate(24 24)' }, 'arc-map__cartouche');
  cart.append(svg(doc, 'rect', { width: 330, height: 76, rx: 4 }, 'arc-map__cart-box'));
  const t1 = svg(
    doc,
    'text',
    { x: 165, y: 34, 'text-anchor': 'middle', 'font-size': 24 },
    'arc-map__cart-title',
  );
  t1.textContent = 'The Colonies';
  const t2 = svg(
    doc,
    'text',
    { x: 165, y: 58, 'text-anchor': 'middle', 'font-size': 16 },
    'arc-map__cart-sub',
  );
  t2.textContent = '1737 to 1783';
  cart.append(t1, t2);
  root.append(cart);
  return root;
}

function field(doc: Document, term: string, value: string): HTMLElement[] {
  const dt = doc.createElement('dt');
  dt.textContent = term;
  const dd = doc.createElement('dd');
  dd.textContent = value;
  return [dt, dd];
}

/** What the four pin looks mean, in words as well as in shape. */
function legend(doc: Document): HTMLElement {
  const list = doc.createElement('ul');
  list.className = 'arc-map__legend';
  list.setAttribute('aria-label', 'Key to the pins');
  for (const [state, text] of [
    ['available', 'Open'],
    ['finished', 'Finished, with grade'],
    ['locked', 'Locked'],
    ['in-production', 'In production'],
  ] as const) {
    const li = doc.createElement('li');
    const swatch = doc.createElement('span');
    swatch.className = 'arc-map__pin arc-map__swatch';
    swatch.dataset['state'] = state;
    if (state === 'finished') swatch.dataset['grade'] = 'A';
    swatch.setAttribute('aria-hidden', 'true');
    li.append(swatch, text);
    list.append(li);
  }
  return list;
}

export function createMissionMap(options: MissionMapOptions): MissionMapHandle {
  const { doc } = options;
  const element = doc.createElement('div');
  element.className = 'arc-map';
  element.dataset['testid'] = 'mission-map';

  const stage = doc.createElement('div');
  stage.className = 'arc-map__stage';
  stage.style.aspectRatio = `${MAP_WIDTH} / ${MAP_HEIGHT}`;
  const drawing = drawMap(doc);
  const leaders = svg(doc, 'g', {}, 'arc-map__leaders');
  drawing.append(leaders);
  stage.append(drawing);

  const detail = doc.createElement('aside');
  detail.className = 'arc-map__detail';
  detail.dataset['testid'] = 'map-detail';
  detail.setAttribute('aria-label', 'Mission details');
  // The acts: "All", then one button for each of the six.
  const acts = doc.createElement('div');
  acts.className = 'arc-map__acts';
  acts.setAttribute('role', 'group');
  acts.setAttribute('aria-label', 'Show an act');
  const actName = doc.createElement('p');
  actName.className = 'arc-map__actname';
  actName.dataset['testid'] = 'map-act-name';
  actName.setAttribute('aria-live', 'polite');
  const actButtons = new Map<number, HTMLButtonElement>();
  for (const act of [0, ...ACTS.map((a) => a.act)]) {
    const b = doc.createElement('button');
    b.type = 'button';
    b.className = 'arc-btn arc-btn--quiet arc-map__act';
    b.dataset['testid'] = 'map-act';
    b.dataset['act'] = String(act);
    b.textContent = act === 0 ? 'All' : ROMAN[act - 1]!;
    b.setAttribute(
      'aria-label',
      act === 0 ? 'All acts' : `Act ${ROMAN[act - 1]}, ${ACTS[act - 1]!.title}`,
    );
    b.addEventListener('click', () => pickAct(act));
    actButtons.set(act, b);
    acts.append(b);
  }
  acts.append(actName);

  const side = doc.createElement('div');
  side.className = 'arc-map__side';
  side.append(detail, legend(doc), acts);
  element.append(stage, side);

  let selected: string | null = null;
  /** The act picked out on the map; 0 = all of them. */
  let actShown = 0;
  let pins: MapPin[] = [];
  const buttons = new Map<string, HTMLButtonElement>();

  const drawDetail = (pin: MapPin | undefined): void => {
    detail.replaceChildren();
    if (!pin) return;
    const { row } = pin;
    const eyebrow = doc.createElement('p');
    eyebrow.className = 'arc-map__eyebrow';
    eyebrow.textContent = `Mission ${row.order}, Act ${ROMAN[row.act - 1] ?? row.act}`;
    const title = doc.createElement('h3');
    title.className = 'arc-map__title';
    title.dataset['testid'] = 'map-detail-title';
    title.textContent = row.title;
    const list = doc.createElement('dl');
    list.className = 'arc-map__facts';
    list.append(
      ...field(doc, 'Date', row.dateLabel),
      ...field(doc, 'Place', row.place),
      ...field(doc, 'You play', row.roleTitle),
    );
    const status = doc.createElement('p');
    status.className = 'arc-map__status';
    status.dataset['testid'] = 'mission-status';
    status.textContent = row.status;
    detail.append(eyebrow, title, list, status);
    if (row.state === 'available' || row.state === 'finished') {
      const stats = doc.createElement('p');
      stats.className = 'arc-map__stats';
      if (row.bestGrade) {
        const g = doc.createElement('span');
        g.className = 'arc-sel__grade';
        g.dataset['testid'] = 'mission-grade';
        g.title = 'Best grade';
        g.textContent = row.bestGrade;
        stats.append(g, ' ');
      }
      if (row.outcomesLabel) stats.append(row.outcomesLabel);
      if (stats.childNodes.length > 0) detail.append(stats);
    }
    const actions = doc.createElement('div');
    actions.className = 'arc-map__actions';
    if (options.onNotes && row.hasNotes) {
      const notes = doc.createElement('button');
      notes.type = 'button';
      notes.className = 'arc-btn arc-btn--quiet';
      notes.dataset['testid'] = 'mission-notes';
      notes.textContent = 'History Notes';
      notes.setAttribute('aria-label', `History Notes: ${row.title}`);
      notes.addEventListener('click', () => options.onNotes?.(row.id));
      actions.append(notes);
    }
    if (row.action) {
      const play = doc.createElement('button');
      play.type = 'button';
      play.className = 'arc-btn arc-sel__play';
      play.dataset['testid'] = 'mission-play';
      play.textContent = row.action;
      play.setAttribute('aria-label', `${row.action} ${row.title}`);
      play.addEventListener('click', () => options.onPlay(row.id));
      actions.append(play);
    }
    if (actions.childNodes.length > 0) detail.append(actions);
  };

  /** Dims the pins outside the act on show, and names it. */
  const drawAct = (): void => {
    for (const p of pins) {
      const out = actShown !== 0 && p.row.act !== actShown;
      buttons.get(p.id)?.classList.toggle('arc-map__pin--dim', out);
    }
    for (const el of leaders.children)
      el.classList.toggle(
        'arc-map__dim',
        actShown !== 0 && el.getAttribute('data-act') !== String(actShown),
      );
    for (const [act, b] of actButtons) b.setAttribute('aria-pressed', String(act === actShown));
    const info = ACTS[actShown - 1];
    actName.textContent = info ? `${info.title}, ${info.span}` : 'All six acts';
  };

  /** Chooses a pin: the detail shows it and it becomes the one Tab lands on. */
  const select = (id: string, focus: boolean): void => {
    selected = id;
    // Walking or clicking out of the act on show moves the highlight with the choice.
    const act = pins.find((p) => p.id === id)?.row.act;
    if (actShown !== 0 && act !== undefined && act !== actShown) {
      actShown = act;
      drawAct();
    }
    for (const [pid, b] of buttons) {
      b.tabIndex = pid === id ? 0 : -1;
      b.setAttribute('aria-current', pid === id ? 'true' : 'false');
    }
    drawDetail(pins.find((p) => p.id === id));
    if (focus) buttons.get(id)?.focus();
  };

  function pickAct(act: number): void {
    actShown = act === actShown ? 0 : act;
    const id = actShown === 0 ? null : actEntry(options.model(), actShown);
    if (id) select(id, false);
    drawAct();
  }

  const refresh = (): void => {
    const model = options.model();
    const hadFocus = buttons.size > 0 && element.contains(doc.activeElement);
    pins = buildMapPins(model);
    if (selected === null || !pins.some((p) => p.id === selected))
      selected = initialSelection(model);
    buttons.clear();
    leaders.replaceChildren();
    for (const old of stage.querySelectorAll('.arc-map__pin')) old.remove();
    for (const p of pins) {
      if (p.led) {
        const act = p.row.act;
        leaders.append(
          svg(
            doc,
            'line',
            { x1: p.pin.x, y1: p.pin.y, x2: p.spot.x, y2: p.spot.y, 'data-act': act },
            'arc-map__leader',
          ),
          svg(
            doc,
            'circle',
            { cx: p.spot.x, cy: p.spot.y, r: 4, 'data-act': act },
            'arc-map__spot',
          ),
        );
      }
      const b = doc.createElement('button');
      b.type = 'button';
      b.className = 'arc-map__pin';
      b.dataset['testid'] = 'map-pin';
      b.dataset['id'] = p.id;
      b.dataset['order'] = String(p.order);
      b.dataset['state'] = p.state;
      if (p.state === 'finished' && p.row.bestGrade) b.dataset['grade'] = p.row.bestGrade;
      b.style.left = `${p.leftPct}%`;
      b.style.top = `${p.topPct}%`;
      b.textContent = String(p.order);
      b.setAttribute('aria-label', p.label);
      b.addEventListener('click', () => select(p.id, false));
      b.addEventListener('focus', () => {
        if (selected !== p.id) select(p.id, false);
      });
      b.addEventListener('keydown', (e) => {
        if (!KEYS.includes(e.key)) return;
        e.preventDefault();
        e.stopPropagation();
        const to = neighbourOrder(p.order, e.key as MapKey, pins.length);
        const target = pins.find((q) => q.order === to);
        if (target) select(target.id, true);
      });
      buttons.set(p.id, b);
      stage.append(b);
    }
    drawAct();
    if (selected) select(selected, hadFocus);
  };
  refresh();

  return {
    element,
    refresh,
    focusNext() {
      const id = options.model().next?.id ?? selected;
      if (id && buttons.has(id)) select(id, true);
    },
    dispose() {
      element.remove();
    },
  };
}
