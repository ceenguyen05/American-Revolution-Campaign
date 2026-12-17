/**
 * HUD v1 view (UI-04): a compass strip, rounds and lock state, prompts for a misfire or a
 * tired lock, an optional crosshair, and the show/hide of UI-01's objective tracker. Minimal
 * and toggleable (BRIEF): H hides the whole HUD, and `setElements` switches single parts.
 *
 * Models (compass-model, ammo-model, visibility-model) hold the logic; this file only turns
 * their output into DOM, and writes to the DOM only when a value changed. The objective
 * tracker stays UI-01's: the HUD sets `data-arc-hud-objective` on the root and a rule in
 * hud.css fades the tracker in or out.
 */
import './hud.css';
import {
  deriveAmmo,
  NOTICE_MS,
  NoticeTimer,
  sameAmmo,
  type AmmoView,
  type BayonetLike,
  type HudPrompt,
  type MusketLike,
} from './ammo-model';
import {
  compassMarks,
  headingDegrees,
  quantizeHeading,
  STRIP_MARGIN_DEG,
  HALF_WINDOW_DEG,
  stripShiftDeg,
  windName,
} from './compass-model';
import {
  distanceText,
  getCompassSource,
  SIDE_GLYPH,
  targetBearing,
  targetLabel,
} from './compass-targets';
import { MeterBoard, type MeterView } from './meter-model';
import {
  DEFAULT_ELEMENTS,
  gateOpen,
  mergeElements,
  OPEN_GATE,
  sameElements,
  shownElements,
  type HudElements,
  type HudGate,
} from './visibility-model';

/** How long the screen edge stays dark after the player is struck, before it fades. */
const HIT_MS = 450;

/** Strip width of one degree, in em of the HUD font size. */
const PX_PER_DEG_EM = 0.22;

export interface HudOptions {
  /** Player heading, radians (ADR 0003: 0 north, clockwise). */
  heading: () => number;
  /** Player position on the ground plane, for the objective pips; absent means no pips. */
  position?: () => { x: number; z: number };
  /** The musket to read, or null/absent for no ammo block. */
  musket?: () => MusketLike | null;
  /** The player's bayonet, for the "Fix bayonet" prompt; absent for none. */
  bayonet?: () => BayonetLike | null;
  /** What the game says about the moment; absent means always open. */
  gate?: () => HudGate;
  /** Starting element choices; later changes go through `setElements`. */
  elements?: Partial<HudElements>;
  /** Start with the HUD on (default true). */
  visible?: boolean;
  /** Listen for H on this target (default the window). Null: no key. */
  keyTarget?: EventTarget | null;
}

/** Caption size multiplier (1 = medium) and speed multiplier (below 1 = longer on screen). */
export interface HudCaptions {
  scale: number;
  speed: number;
}

export interface HudStats {
  /** `update` calls. */
  updates: number;
  /** DOM writes made since creation (text, style, attribute). */
  domWrites: number;
}

export interface HudHandle {
  /** The overlay element (data-testid="hud"). */
  readonly element: HTMLElement;
  /** Call once per rendered frame with real time since the last call, in milliseconds. */
  update(dtMs: number): void;
  /** Element choices (what the player picked, before the H key and the gate). */
  elements(): HudElements;
  setElements(patch: Partial<HudElements>): HudElements;
  /** What actually shows right now. */
  shown(): HudElements;
  /** The master switch behind the H key. */
  visible(): boolean;
  setVisible(on: boolean): void;
  toggle(): boolean;
  /**
   * Puts a short line in the prompt area (weapon events). `ms` is the time at normal caption
   * speed (default `NOTICE_MS`); the caption speed setting stretches or trims it.
   */
  notice(text: string, ms?: number): void;
  /** The player was struck: the screen edge flashes once. Follows the HUD's master switch. */
  hit(): void;
  /** Caption size and speed from Settings: the size scales the notice text, the speed its time. */
  setCaptions(prefs: HudCaptions): void;
  /**
   * A mission meter reading (UI-12): the label comes from mission data, `value` is 0 to 1. The
   * bar shows under the same master switch and game gate as the rest, and not at all while the
   * mission has no meter.
   */
  setMeter(id: string, label: string, value: number): void;
  /** Removes every meter bar. */
  clearMeters(): void;
  /** The meters on the bar now, in the order the mission reported them. */
  metersShown(): MeterView[];
  /** Heading shown on the compass, in whole degrees. */
  headingShown(): number;
  /** The ammo view last drawn, or null before the first draw or with no musket. */
  ammoShown(): AmmoView | null;
  stats(): HudStats;
  dispose(): void;
}

function make<K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const e = doc.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

function typing(target: EventTarget | null): boolean {
  const e = target as HTMLElement | null;
  if (!e || typeof e.tagName !== 'string') return false;
  const tag = e.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.isContentEditable === true;
}

export function createHud(root: HTMLElement, options: HudOptions): HudHandle {
  const doc = root.ownerDocument;
  let writes = 0;
  let updates = 0;
  let disposed = false;
  let master = options.visible ?? true;
  let elements = mergeElements({ ...DEFAULT_ELEMENTS }, options.elements ?? {});
  /** What the DOM currently shows; null until the first update writes everything. */
  let shown: HudElements | null = null;
  const NONE: HudElements = { compass: false, objective: false, ammo: false, crosshair: false };
  const notices = new NoticeTimer();
  let captionSpeed = 1;

  const setText = (el: HTMLElement, text: string): void => {
    if (el.textContent === text) return;
    el.textContent = text;
    writes++;
  };
  const setData = (el: HTMLElement, key: string, value: string): void => {
    if (el.dataset[key] === value) return;
    el.dataset[key] = value;
    writes++;
  };

  // ---- skeleton ----
  // The host is not hidden from assistive tech as a whole: the meters carry a real reading.
  // The compass, ammo, prompts and crosshair are sight aids and stay hidden one by one.
  const host = make(doc, 'div', 'arc-hud');
  host.dataset['testid'] = 'hud';

  // Compass: one strip of marks under a centre pointer.
  const compass = make(doc, 'div', 'arc-hud__compass');
  compass.dataset['testid'] = 'hud-compass';
  const strip = make(doc, 'div', 'arc-hud__window');
  const track = make(doc, 'div', 'arc-hud__track');
  for (const m of compassMarks()) {
    const mark = make(doc, 'span', `arc-hud__mark arc-hud__mark--${m.kind}`);
    mark.style.left = `${((m.deg + STRIP_MARGIN_DEG) * PX_PER_DEG_EM).toFixed(3)}em`;
    if (m.label) mark.textContent = m.label;
    track.append(mark);
  }
  strip.append(track, make(doc, 'span', 'arc-hud__pointer'));
  const wind = make(doc, 'span', 'arc-hud__wind');
  // Where to go: the nearest shown marker as a line under the strip, and a pip on the strip.
  const goal = make(doc, 'span', 'arc-hud__goal');
  goal.dataset['testid'] = 'hud-goal';
  const pips = new Map<string, HTMLElement>();
  compass.append(strip, wind, goal);

  // Ammo block: rounds, lock state, reload bar.
  const ammo = make(doc, 'section', 'arc-hud__ammo');
  ammo.dataset['testid'] = 'hud-ammo';
  const roundsEl = make(doc, 'span', 'arc-hud__rounds', '0');
  roundsEl.dataset['testid'] = 'hud-rounds';
  const roundsLabel = make(doc, 'span', 'arc-hud__roundslabel', 'rounds');
  const statusEl = make(doc, 'span', 'arc-hud__status');
  statusEl.dataset['testid'] = 'hud-status';
  const stepEl = make(doc, 'span', 'arc-hud__step');
  const bar = make(doc, 'div', 'arc-hud__bar');
  bar.dataset['testid'] = 'hud-reload';
  const fill = make(doc, 'div', 'arc-hud__fill');
  bar.append(fill);
  const line = make(doc, 'div', 'arc-hud__line');
  line.append(statusEl, stepEl);
  const count = make(doc, 'div', 'arc-hud__count');
  count.append(roundsEl, roundsLabel);
  ammo.append(count, line, bar);

  // Prompts: misfire, tending, short notices.
  const prompts = make(doc, 'div', 'arc-hud__prompts');
  prompts.dataset['testid'] = 'hud-prompts';
  prompts.setAttribute('role', 'status');

  const cross = make(doc, 'div', 'arc-hud__cross');
  cross.dataset['testid'] = 'hud-crosshair';

  // Meters: one slim row per mission meter (UI-12).
  const meterBox = make(doc, 'div', 'arc-hud__meters');
  meterBox.dataset['testid'] = 'hud-meters';

  // Struck: a dark red edge, no text. Hits while it shows only hold it on, so it never strobes.
  const hitEdge = make(doc, 'div', 'arc-hud__hit');
  hitEdge.dataset['testid'] = 'hud-hit';
  hitEdge.dataset['on'] = '0';
  hitEdge.setAttribute('aria-hidden', 'true');
  let hitLeft = 0;
  const drawHit = (dtMs: number): void => {
    if (hitLeft <= 0) return;
    hitLeft = master ? hitLeft - dtMs : 0;
    if (hitLeft <= 0) setData(hitEdge, 'on', '0');
  };

  host.append(hitEdge, compass, ammo, prompts, cross, meterBox);
  root.append(host);
  root.dataset['arcHud'] = '1';
  for (const el of [compass, ammo, prompts, cross]) {
    el.dataset['shown'] = '0';
    el.setAttribute('aria-hidden', 'true');
  }
  meterBox.dataset['shown'] = '0';

  // ---- parts ----
  let lastQ = -1;
  let lastWhole = -1;
  let lastWind = '';
  function drawCompass(): void {
    const q = quantizeHeading(headingDegrees(options.heading()));
    if (q === lastQ) return;
    lastQ = q;
    track.style.transform = `translateX(${(-stripShiftDeg(q) * PX_PER_DEG_EM).toFixed(3)}em)`;
    writes++;
    const whole = Math.round(q) % 360;
    if (whole !== lastWhole) {
      lastWhole = whole;
      setData(compass, 'heading', String(whole));
      const name = windName(whole);
      if (name !== lastWind) {
        lastWind = name;
        setText(wind, name);
      }
    }
  }

  /** One pip per shown marker, slid along the strip; off the strip it sticks to the edge. */
  const EDGE_DEG = 46; // inside the faded ends of the strip, so an off-strip pip stays visible
  function drawTargets(): void {
    const src = getCompassSource();
    const at = options.position;
    const list = src && at ? src() : [];
    const p = at ? at() : { x: 0, z: 0 };
    const heading = headingDegrees(options.heading());
    let near: { label: string; rel: number; dist: number } | null = null;
    const seen = new Set<string>();
    for (const t of list) {
      const b = targetBearing(heading, p.x, p.z, t.x, t.z);
      seen.add(t.id);
      let pip = pips.get(t.id);
      if (!pip) {
        pip = make(doc, 'span', 'arc-hud__pip');
        pip.dataset['testid'] = 'hud-pip';
        pip.dataset['id'] = t.id;
        strip.append(pip);
        pips.set(t.id, pip);
      }
      const side = t.side ?? 'place';
      if (pip.dataset['side'] !== side) {
        pip.dataset['side'] = side;
        pip.textContent = SIDE_GLYPH[side];
        pip.title = targetLabel(t);
        writes++;
      }
      const clamped = Math.max(-EDGE_DEG, Math.min(EDGE_DEG, b.rel));
      const left = `${(50 + (clamped / (HALF_WINDOW_DEG * 2)) * 100).toFixed(1)}%`;
      if (pip.style.left !== left) {
        pip.style.left = left;
        writes++;
      }
      setData(pip, 'edge', clamped === b.rel ? '0' : '1');
      if (!near || b.dist < near.dist) near = { label: targetLabel(t), rel: b.rel, dist: b.dist };
    }
    for (const [id, pip] of pips) {
      if (seen.has(id)) continue;
      pip.remove();
      pips.delete(id);
      writes++;
    }
    if (!near) setText(goal, '');
    else {
      const lead = near.rel < -EDGE_DEG ? '\u2190 ' : '';
      const tail = near.rel > EDGE_DEG ? ' \u2192' : '';
      setText(goal, `${lead}${near.label}, ${distanceText(near.dist)}${tail}`);
    }
  }

  let lastAmmo: AmmoView | null = null;
  let lastPrompts: HudPrompt[] = [];
  let lastNotice: string | null = null;
  let promptEls: HTMLElement[] = [];
  function drawPrompts(view: AmmoView): void {
    const same =
      view.notice === lastNotice &&
      view.prompts.length === lastPrompts.length &&
      view.prompts.every((p, i) => {
        const q = lastPrompts[i] as HudPrompt;
        return p.title === q.title && p.key === q.key && p.action === q.action;
      });
    if (same) return;
    lastPrompts = view.prompts;
    lastNotice = view.notice;
    for (const el of promptEls) el.remove();
    promptEls = [];
    for (const p of view.prompts) {
      const row = make(doc, 'p', 'arc-hud__prompt');
      row.dataset['testid'] = 'hud-prompt';
      row.dataset['key'] = p.key ?? '';
      row.append(make(doc, 'span', 'arc-hud__why', p.title));
      if (p.key) {
        row.append(
          make(doc, 'kbd', 'arc-hud__kbd', p.key),
          make(doc, 'span', 'arc-hud__do', p.action),
        );
      } else {
        row.append(make(doc, 'span', 'arc-hud__do', p.action));
      }
      promptEls.push(row);
    }
    if (view.notice) {
      const row = make(doc, 'p', 'arc-hud__prompt arc-hud__prompt--notice', view.notice);
      row.dataset['testid'] = 'hud-notice';
      promptEls.push(row);
    }
    prompts.append(...promptEls);
    writes++;
  }

  function drawAmmo(m: MusketLike | null): void {
    if (!m) return;
    const view = deriveAmmo(m, notices.text, options.bayonet?.() ?? null);
    if (lastAmmo && sameAmmo(view, lastAmmo)) return;
    const prev = lastAmmo;
    lastAmmo = view;
    if (!prev || prev.rounds !== view.rounds) setText(roundsEl, String(view.rounds));
    if (!prev || prev.status !== view.status) setText(statusEl, view.status);
    if (!prev || prev.step !== view.step) setText(stepEl, view.step ?? '');
    if (!prev || prev.tone !== view.tone) setData(ammo, 'tone', view.tone);
    if (!prev || prev.reloading !== view.reloading)
      setData(ammo, 'reloading', String(view.reloading));
    if (!prev || prev.progress !== view.progress) {
      fill.style.transform = `scaleX(${view.progress})`;
      writes++;
    }
    drawPrompts(view);
  }

  // ---- meters (UI-12) ----
  const board = new MeterBoard();
  interface MeterRow {
    el: HTMLElement;
    label: HTMLElement;
    cue: HTMLElement;
    fill: HTMLElement;
    percent: number;
  }
  const rows = new Map<string, MeterRow>();
  let meterVersion = -1;
  let meterOn = false;

  function buildRow(): MeterRow {
    const el = make(doc, 'div', 'arc-hud__meter');
    el.dataset['testid'] = 'hud-meter';
    el.setAttribute('role', 'meter');
    el.setAttribute('aria-valuemin', '0');
    el.setAttribute('aria-valuemax', '100');
    const head = make(doc, 'span', 'arc-hud__meterhead');
    const label = make(doc, 'span', 'arc-hud__meterlabel');
    const cue = make(doc, 'span', 'arc-hud__metercue');
    cue.dataset['testid'] = 'hud-meter-cue';
    head.append(label, cue);
    const track = make(doc, 'div', 'arc-hud__metertrack');
    const fill = make(doc, 'div', 'arc-hud__meterfill');
    track.append(fill);
    el.append(head, track);
    return { el, label, cue, fill, percent: -1 };
  }

  function drawMeters(): void {
    if (meterVersion === board.version) return;
    meterVersion = board.version;
    const entries = board.entries();
    const keep = new Set(entries.map((m) => m.id));
    for (const [id, row] of rows) {
      if (keep.has(id)) continue;
      row.el.remove();
      rows.delete(id);
      writes++;
    }
    entries.forEach((m, i) => {
      let row = rows.get(m.id);
      if (!row) {
        row = buildRow();
        row.el.dataset['meter'] = m.id;
        rows.set(m.id, row);
      }
      setText(row.label, m.label);
      setText(row.cue, m.cue);
      setData(row.el, 'level', m.level);
      if (row.percent !== m.percent) {
        row.percent = m.percent;
        row.el.setAttribute('aria-label', m.label);
        row.el.setAttribute('aria-valuenow', String(m.percent));
        row.el.setAttribute('aria-valuetext', m.text);
        row.fill.style.transform = `scaleX(${(m.percent / 100).toFixed(2)})`;
        writes++;
      }
      if (meterBox.children[i] !== row.el)
        meterBox.insertBefore(row.el, meterBox.children[i] ?? null);
    });
  }

  function applyMeterShown(on: boolean): void {
    if (on === meterOn) return;
    meterOn = on;
    setData(meterBox, 'shown', on ? '1' : '0');
  }

  function applyShown(next: HudElements): void {
    if (shown && sameElements(next, shown)) return;
    // First call: pretend every part was in the opposite state so each one is written once.
    const prev: HudElements = shown ?? {
      compass: !next.compass,
      objective: !next.objective,
      ammo: !next.ammo,
      crosshair: !next.crosshair,
    };
    shown = next;
    if (prev.compass !== next.compass) setData(compass, 'shown', next.compass ? '1' : '0');
    if (prev.ammo !== next.ammo) {
      setData(ammo, 'shown', next.ammo ? '1' : '0');
      setData(prompts, 'shown', next.ammo ? '1' : '0');
    }
    if (prev.crosshair !== next.crosshair) setData(cross, 'shown', next.crosshair ? '1' : '0');
    if (prev.objective !== next.objective) {
      setData(root, 'arcHudObjective', next.objective ? 'on' : 'off');
    }
    // Pick the parts up at once when they come back, so they never show stale values.
    if (next.compass && !prev.compass) lastQ = -1;
    if (next.ammo && !prev.ammo) {
      lastAmmo = null;
      lastPrompts = [];
      lastNotice = null;
    }
  }

  function update(dtMs: number): void {
    if (disposed) return;
    updates++;
    notices.tick(dtMs);
    drawHit(dtMs);
    const gate = options.gate ? options.gate() : OPEN_GATE;
    const next = shownElements(elements, master, gate);
    applyShown(next);
    // A meter is mission information, not a sight aid: it follows the master switch and the
    // game's gate (cutscene, card, choice, end) but not the element choices.
    drawMeters();
    applyMeterShown(master && gateOpen(gate) && board.size > 0);
    if (next.compass) {
      drawCompass();
      drawTargets();
    }
    if (next.ammo && options.musket) drawAmmo(options.musket());
  }

  const target = options.keyTarget === undefined ? doc.defaultView : options.keyTarget;
  const onKey = (e: Event): void => {
    const k = e as KeyboardEvent;
    if (k.code !== 'KeyH' || k.repeat || k.ctrlKey || k.altKey || k.metaKey || k.shiftKey) return;
    if (typing(k.target)) return;
    master = !master;
    update(0);
  };
  target?.addEventListener('keydown', onKey);

  update(0);

  return {
    element: host,
    update,
    elements: () => ({ ...elements }),
    setElements: (patch) => {
      elements = mergeElements(elements, patch);
      update(0);
      return { ...elements };
    },
    shown: () => ({ ...(shown ?? NONE) }),
    visible: () => master,
    setVisible: (on) => {
      master = on;
      update(0);
    },
    toggle: () => {
      master = !master;
      update(0);
      return master;
    },
    notice: (text, ms = NOTICE_MS) => {
      notices.show(text, ms / captionSpeed);
      lastAmmo = null;
    },
    hit: () => {
      if (disposed || !master) return;
      hitLeft = HIT_MS;
      setData(hitEdge, 'on', '1');
    },
    setCaptions: (prefs) => {
      captionSpeed = prefs.speed > 0 ? prefs.speed : 1;
      const scale = prefs.scale > 0 ? prefs.scale : 1;
      host.style.setProperty('--hud-caption-scale', String(scale));
    },
    setMeter: (id, label, value) => {
      if (disposed) return;
      if (board.set(id, label, value)) update(0);
    },
    clearMeters: () => {
      if (disposed) return;
      board.clear();
      update(0);
    },
    metersShown: () => board.entries(),
    headingShown: () => (lastWhole < 0 ? 0 : lastWhole),
    ammoShown: () => lastAmmo,
    stats: () => ({ updates, domWrites: writes }),
    dispose: () => {
      if (disposed) return;
      disposed = true;
      target?.removeEventListener('keydown', onKey);
      delete root.dataset['arcHudObjective'];
      delete root.dataset['arcHud'];
      host.remove();
    },
  };
}
