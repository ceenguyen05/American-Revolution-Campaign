/**
 * Mission UI v1 (UI-01): HTML overlay for captions, title cards, choice cards, the
 * objective tracker, checkpoint toasts and the outcome screen. No framework; every string
 * goes in through textContent. Timing, stacking and countdown logic lives in the plain
 * modules next to this file (caption-model, card-model, choice-model, objective-model,
 * outcome-model) so it can be unit tested without a DOM.
 *
 * Time here is real time (a requestAnimationFrame loop that runs only while something is
 * animating), so captions, cards and the choice timer keep going while the sim is in
 * bullet-time. `isPaused` stops all of it. Drivers without rAF can pass `autoRun: false`
 * and call `tick(dtMs)` themselves.
 */
import type { MissionUi } from '../../missions/runtime-api';
import type { CaptionLine, CardDef, ChoiceNodeDef, ObjectiveState } from '../../missions/schema';
import type { CardKind, CardOptions, MissionResult } from '../../missions/runtime-api';
import './mission-ui.css';
import { clearHudMeters, setHudMeter } from '../hud/api';
import {
  CaptionDirector,
  captionNotes,
  speakerColor,
  speakerLabel,
  type ActiveCaption,
  type SpeakerNames,
} from './caption-model';
import { CardQueue, ToastTimer, type ActiveCard } from './card-model';
import { CueFeed, onSoundCue, type SoundCue } from './sound-cues';
import { ChoiceController, choiceIndexForKey, choiceToneTag } from './choice-model';
import { ObjectiveBoard } from './objective-model';
import { outcomeChoiceRows, outcomeHeading, outcomeStatRows, outcomeText } from './outcome-model';
import { choiceTimerSeconds, type ChoiceTimerMode } from '../settings/settings-model';
import type { HistoryCardHandle } from '../history';
import {
  hasHistoryNotes,
  type HistoryCardContext,
  type HistoryNotesLike,
} from '../history/history-model';
import type { ObjectiveEntry } from './objective-model';

export interface OutcomeAction {
  label: string;
  onSelect: () => void;
  /** Show the button only for these outcome kinds (default: every kind). */
  onlyFor?: readonly ('pass' | 'fail' | 'whatif')[];
}

export interface MissionUiOptions {
  /** Actor and group ids to display names, for caption speakers. */
  speakerNames?: Readonly<Record<string, string>>;
  /** Name shown for the `player` speaker. Default "You". */
  playerName?: string;
  /** Settings caption speed (1 = normal, below 1 = longer on screen). */
  captionSpeed?: number;
  /** Settings caption size multiplier (1 = default). */
  captionScale?: number;
  /** True while the game is paused: captions, cards and the choice timer hold. */
  isPaused?: () => boolean;
  /** Settings choice timer: read when a card opens (on, off, or longer). Default on. */
  choiceTimer?: () => ChoiceTimerMode;
  /** Run the internal rAF loop (default true). Off: call `tick` yourself. */
  autoRun?: boolean;
  /** Buttons on the outcome screen (retry, continue); none by default. */
  outcomeActions?: readonly OutcomeAction[];
  /**
   * The mission's History Notes (UI-05). With text to show, the outcome screen gets a "History
   * Notes" button that opens the card (a lazy chunk, shared with the mission select).
   */
  historyNotes?: HistoryNotesLike & HistoryCardContext;
  /** The History Notes card opened: the host asks the audio for the History Note music. */
  onHistoryNotes?: () => void;
}

/** The open choice card as seen from outside (probes and tests). */
export interface OpenChoice {
  node: string;
  options: string[];
  /** Whole seconds left, or null without a timer. */
  timer: number | null;
}

export interface MissionUiHandle extends MissionUi {
  /**
   * Plays a dialogue as stacked captions (at most two at once, newer below). Resolves when
   * its last line has ended.
   */
  captions(lines: CaptionLine[]): PromiseLike<void>;
  /** Removes the overlay and every listener; pending caption and card promises resolve. */
  dispose(): void;
  /** Advances real time by `dtMs` and redraws. Only needed with `autoRun: false`. */
  tick(dtMs: number): void;
  /** Answers the open choice card (null = hesitate). False if none is open. */
  choose(option: string | null): boolean;
  currentChoice(): OpenChoice | null;
  setCaptionScale(scale: number): void;
  setCaptionSpeed(speed: number): void;
  /** Turns the bracketed sound-cue lines on or off (Settings > Captions). Off by default. */
  setSoundCues(on: boolean): void;
  /** Shows a sound cue now (when the setting is on). The audio side reaches this through `announceSoundCue`. */
  cue(cue: SoundCue): void;
  /** The cue lines on screen, oldest first (plain text, for tests). */
  activeCues(): string[];
  /** The objectives on the tracker now (the pause menu lists them). */
  objectives(): ObjectiveEntry[];
  /**
   * The captions on screen now, older first (plain data). The app hands this to silent
   * speech, so faces follow the captions' own clock, pause and skips (E-09).
   */
  activeCaptions(): ActiveCaption[];
}

const MAX_FRAME_MS = 250;
const LEAVE_MS = 380;
const MIN_SCALE = 0.75;
const MAX_SCALE = 1.75;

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

export function createMissionUi(root: HTMLElement, opts: MissionUiOptions = {}): MissionUiHandle {
  const doc = root.ownerDocument;
  const win = doc.defaultView;
  const names: SpeakerNames = { names: opts.speakerNames };
  if (opts.playerName !== undefined) names.player = opts.playerName;

  const captionsModel = new CaptionDirector();
  captionsModel.speed = opts.captionSpeed && opts.captionSpeed > 0 ? opts.captionSpeed : 1;
  const cardsModel = new CardQueue();
  const toastModel = new ToastTimer();
  const board = new ObjectiveBoard();
  const cues = new CueFeed();
  let cuesOn = false;
  const seenNodes = new Map<string, ChoiceNodeDef>();
  let choice: ChoiceController | null = null;
  let disposed = false;
  let raf = 0;
  let lastFrame = 0;
  const leaving = new Set<ReturnType<typeof setTimeout>>();

  // ---- DOM skeleton ----
  const host = make(doc, 'div', 'arc-mui');
  host.dataset['testid'] = 'mission-ui';
  let captionScale = 1;
  const setScale = (s: number): void => {
    const v = Number.isFinite(s) ? Math.min(MAX_SCALE, Math.max(MIN_SCALE, s)) : 1;
    captionScale = v;
    host.style.setProperty('--arc-caption-scale', String(v));
  };
  setScale(opts.captionScale ?? 1);

  const objectivesEl = make(doc, 'section', 'arc-obj');
  objectivesEl.dataset['testid'] = 'objectives';
  objectivesEl.setAttribute('aria-label', 'Objectives');
  objectivesEl.hidden = true;
  objectivesEl.append(make(doc, 'h2', 'arc-obj__title', 'Objectives'));
  const objectiveList = make(doc, 'ul', 'arc-obj__list');
  objectivesEl.append(objectiveList);

  const toastEl = make(doc, 'div', 'arc-toast');
  toastEl.dataset['testid'] = 'checkpoint-toast';
  toastEl.setAttribute('role', 'status');
  toastEl.hidden = true;

  const captionsEl = make(doc, 'div', 'arc-caps');
  captionsEl.dataset['testid'] = 'captions';
  captionsEl.setAttribute('role', 'log');
  captionsEl.setAttribute('aria-live', 'polite');

  const cuesEl = make(doc, 'div', 'arc-cues');
  cuesEl.dataset['testid'] = 'sound-cues';
  cuesEl.setAttribute('role', 'log');
  cuesEl.setAttribute('aria-live', 'polite');
  cuesEl.hidden = true;

  const choiceEl = make(doc, 'div', 'arc-choice');
  choiceEl.dataset['testid'] = 'choice';
  choiceEl.hidden = true;

  const cardEl = make(doc, 'div', 'arc-card');
  cardEl.dataset['testid'] = 'card';
  cardEl.hidden = true;

  const outcomeEl = make(doc, 'div', 'arc-outcome');
  outcomeEl.dataset['testid'] = 'outcome';
  outcomeEl.hidden = true;

  // Once the mission ends the controls are free again, so a mouse press on the outcome screen
  // (or its History Notes card) would reach the player's input and take pointer lock, hiding the
  // cursor. Presses stay inside the screen instead.
  outcomeEl.addEventListener('mousedown', (e) => e.stopPropagation());
  host.append(objectivesEl, toastEl, captionsEl, cuesEl, choiceEl, cardEl, outcomeEl);
  root.append(host);

  // The HUD notices sit just above the caption stack. The stack grows with the size setting and
  // with two long lines, so its top edge (distance from the bottom of the screen) is published
  // as --arc-caps-top for the HUD to read. Resize-driven, so nothing is measured per frame.
  const rootStyle = doc.documentElement.style;
  const publishCapsTop = (): void => {
    const r = captionsEl.getBoundingClientRect();
    const view = win?.innerHeight ?? 0;
    if (view > 0 && r.height > 0) rootStyle.setProperty('--arc-caps-top', `${view - r.top}px`);
    else rootStyle.removeProperty('--arc-caps-top');
  };
  const capsObserver =
    win && 'ResizeObserver' in win ? new win.ResizeObserver(publishCapsTop) : null;
  capsObserver?.observe(captionsEl);
  win?.addEventListener('resize', publishCapsTop);

  // ---- loop ----
  const busy = (): boolean =>
    captionsModel.busy ||
    cardsModel.busy ||
    toastModel.busy ||
    board.busy ||
    cues.busy ||
    (choice !== null && !choice.resolved);

  const requestFrame = (cb: FrameRequestCallback): number =>
    win
      ? win.requestAnimationFrame(cb)
      : (setTimeout(() => cb(Date.now()), 16) as unknown as number);
  const cancelFrame = (h: number): void => {
    if (win) win.cancelAnimationFrame(h);
    else clearTimeout(h);
  };

  const onFrame = (now: number): void => {
    raf = 0;
    if (disposed) return;
    const dt = lastFrame === 0 ? 0 : Math.min(MAX_FRAME_MS, Math.max(0, now - lastFrame));
    lastFrame = now;
    step(dt);
    if (busy()) raf = requestFrame(onFrame);
    else lastFrame = 0;
  };
  const ensureRunning = (): void => {
    if (raf !== 0 || disposed || opts.autoRun === false) return;
    lastFrame = 0;
    raf = requestFrame(onFrame);
  };

  function step(dtMs: number): void {
    const dt = opts.isPaused?.() ? 0 : dtMs;
    captionsModel.tick(dt);
    cardsModel.tick(dt);
    toastModel.tick(dt);
    board.tick(dt);
    cues.tick(dt);
    choice?.tick(dt);
    renderCues();
    renderCaptions();
    renderCard();
    renderToast();
    renderObjectives();
    renderChoiceTimer();
  }

  // ---- sound cues ----
  let cueKey = '';
  function renderCues(): void {
    const list = cues.snapshot();
    const key = list.map((c) => c.id).join(',');
    if (key === cueKey) return;
    cueKey = key;
    cuesEl.replaceChildren(
      ...list.map((c) => {
        const line = make(doc, 'p', 'arc-cue', c.text);
        line.dataset['testid'] = 'sound-cue';
        return line;
      }),
    );
    cuesEl.hidden = list.length === 0;
  }
  const showCue = (cue: SoundCue): void => {
    if (disposed || !cuesOn) return;
    cues.show(cue);
    renderCues();
    ensureRunning();
  };
  const offCue = onSoundCue(showCue);

  // ---- captions ----
  const captionEls = new Map<number, { el: HTMLElement; index: number }>();
  /** Who has which name colour in this mission. */
  const speakerSeen = new Map<string, string>();

  function fillCaption(el: HTMLElement, line: CaptionLine): void {
    const label = speakerLabel(line.speaker, names);
    el.dataset['tone'] = line.tone ?? 'neutral';
    el.dataset['delivery'] = line.delivery ?? 'normal';
    el.classList.toggle('arc-cap--narrator', line.speaker === 'narrator');
    const body = make(doc, 'p', 'arc-cap__body');
    if (label) {
      const who = make(doc, 'span', 'arc-cap__who');
      const name = make(doc, 'span', 'arc-cap__name', label);
      const color = speakerColor(line.speaker, speakerSeen);
      if (color) name.style.setProperty('--speaker', color);
      who.append(name);
      const notes = captionNotes(line);
      if (notes.length > 0)
        who.append(make(doc, 'span', 'arc-cap__notes', ` (${notes.join(', ')})`));
      body.append(who);
    }
    body.append(make(doc, 'span', 'arc-cap__text', line.text));
    el.replaceChildren(body);
  }

  function renderCaptions(): void {
    const snap = captionsModel.snapshot();
    const live = new Set(snap.map((s) => s.id));
    for (const [id, rec] of captionEls) {
      if (live.has(id)) continue;
      captionEls.delete(id);
      rec.el.classList.add('arc-cap--leaving');
      leaving.add(setTimeout(() => rec.el.remove(), LEAVE_MS));
    }
    for (const s of snap) {
      let rec = captionEls.get(s.id);
      if (!rec) {
        const el = make(doc, 'div', 'arc-cap');
        el.dataset['testid'] = 'caption';
        rec = { el, index: -1 };
        captionEls.set(s.id, rec);
        captionsEl.append(el);
      }
      if (rec.index !== s.index) {
        rec.index = s.index;
        fillCaption(rec.el, s.line);
      }
    }
  }

  function playCaptions(lines: CaptionLine[]): Promise<void> {
    if (disposed) return Promise.resolve();
    return new Promise<void>((resolve) => {
      captionsModel.start(lines, resolve);
      renderCaptions();
      ensureRunning();
    });
  }

  // ---- cards ----
  let shownCard = -1;

  function buildCard(c: ActiveCard): void {
    const def: CardDef = c.card;
    cardEl.dataset['kind'] = c.kind;
    cardEl.style.setProperty('--arc-fade-in', `${c.plan.fadeInMs}ms`);
    cardEl.style.setProperty('--arc-fade-out', `${c.plan.fadeOutMs}ms`);
    const inner = make(doc, 'div', 'arc-card__inner');
    inner.append(make(doc, 'p', 'arc-card__date', def.date.label));
    inner.append(make(doc, 'div', 'arc-card__rule'));
    inner.append(make(doc, 'h1', 'arc-card__place', def.place.name));
    if (def.place.region) inner.append(make(doc, 'p', 'arc-card__region', def.place.region));
    if (c.text) inner.append(make(doc, 'p', 'arc-card__text', c.text));
    cardEl.replaceChildren(inner);
  }

  function renderCard(): void {
    const c = cardsModel.current();
    if (!c) {
      if (!cardEl.hidden) {
        cardEl.hidden = true;
        cardEl.dataset['phase'] = '';
        shownCard = -1;
      }
      return;
    }
    if (c.serial !== shownCard) {
      shownCard = c.serial;
      buildCard(c);
      cardEl.hidden = false;
      cardEl.dataset['phase'] = 'pre';
      void cardEl.offsetWidth; // commit the start state so the fade-in runs
    }
    cardEl.dataset['phase'] = c.phase;
  }

  // ---- toast ----
  let shownToast = -1;
  function renderToast(): void {
    const label = toastModel.label;
    if (label === null) {
      toastEl.hidden = true;
      shownToast = -1;
      return;
    }
    if (toastModel.serial !== shownToast) {
      shownToast = toastModel.serial;
      toastEl.replaceChildren(
        make(doc, 'span', 'arc-toast__kind', 'Checkpoint'),
        make(doc, 'span', 'arc-toast__label', label),
      );
      toastEl.hidden = false;
      toastEl.classList.remove('arc-toast--show');
      void toastEl.offsetWidth;
      toastEl.classList.add('arc-toast--show');
    }
  }

  // ---- objectives ----
  const objectiveEls = new Map<string, { el: HTMLElement; revision: number }>();
  let objectiveVersion = -1;

  function renderObjectives(): void {
    if (objectiveVersion === board.version) return;
    objectiveVersion = board.version;
    const entries = board.entries();
    const keep = new Set(entries.map((e) => e.id));
    for (const [id, rec] of objectiveEls) {
      if (keep.has(id)) continue;
      rec.el.remove();
      objectiveEls.delete(id);
    }
    entries.forEach((e, i) => {
      let rec = objectiveEls.get(e.id);
      if (!rec) {
        rec = { el: make(doc, 'li', 'arc-obj__item'), revision: -1 };
        rec.el.dataset['testid'] = 'objective';
        objectiveEls.set(e.id, rec);
      }
      if (rec.revision !== e.revision) {
        const fresh = rec.revision !== -1;
        rec.revision = e.revision;
        rec.el.dataset['state'] = e.state;
        rec.el.dataset['optional'] = String(e.optional);
        rec.el.dataset['objective'] = e.id;
        rec.el.replaceChildren(
          make(doc, 'span', 'arc-obj__mark'),
          make(doc, 'span', 'arc-obj__text', e.text),
          ...(e.optional ? [make(doc, 'span', 'arc-obj__tag', 'Optional')] : []),
        );
        if (fresh) {
          rec.el.classList.remove('arc-obj__item--pulse');
          void rec.el.offsetWidth;
          rec.el.classList.add('arc-obj__item--pulse');
        }
      }
      if (objectiveList.children[i] !== rec.el)
        objectiveList.insertBefore(rec.el, objectiveList.children[i] ?? null);
    });
    objectivesEl.hidden = entries.length === 0;
  }

  // ---- choice ----
  let timerFill: HTMLElement | null = null;
  let timerText: HTMLElement | null = null;
  let timerBox: HTMLElement | null = null;

  const releasePointer = (): void => {
    if (doc.pointerLockElement) doc.exitPointerLock();
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    const c = choice;
    if (!c || c.resolved || e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
    // Under the pause menu the card waits: a number typed there is not an answer.
    if (opts.isPaused?.()) return;
    const index = choiceIndexForKey(e, c.options.length);
    if (index === null) return;
    // The number row also selects weapons; while a card is open it only answers the card.
    e.preventDefault();
    e.stopImmediatePropagation();
    c.pickIndex(index);
  };

  function hideChoice(): void {
    win?.removeEventListener('keydown', onKeyDown, true);
    choiceEl.hidden = true;
    choiceEl.replaceChildren();
    timerFill = timerText = timerBox = null;
    host.classList.remove('arc-mui--choosing');
  }

  function buildChoice(c: ChoiceController): void {
    const panel = make(doc, 'div', 'arc-choice__panel');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Choose');
    if (c.speaker) {
      panel.append(make(doc, 'p', 'arc-choice__speaker', speakerLabel(c.speaker, names)));
    }
    panel.append(make(doc, 'h2', 'arc-choice__prompt', c.prompt));
    const list = make(doc, 'div', 'arc-choice__options');
    for (const o of c.options) {
      const b = make(doc, 'button', 'arc-choice__option');
      b.type = 'button';
      b.dataset['testid'] = 'choice-option';
      b.dataset['option'] = o.id;
      b.dataset['tone'] = o.tone;
      b.append(
        make(doc, 'span', 'arc-choice__key', String(o.index + 1)),
        make(doc, 'span', 'arc-choice__tone', choiceToneTag(o.tone)),
        make(doc, 'span', 'arc-choice__label', o.label),
      );
      if (o.detail) b.append(make(doc, 'span', 'arc-choice__detail', o.detail));
      // Without this the engine would take the press as a click to re-lock the mouse.
      b.addEventListener('mousedown', (ev) => ev.stopPropagation());
      b.addEventListener('mouseup', (ev) => ev.stopPropagation());
      b.addEventListener('click', () => c.pickIndex(o.index));
      list.append(b);
    }
    panel.append(list);
    if (c.totalMs !== null) {
      timerBox = make(doc, 'div', 'arc-choice__timer');
      timerBox.dataset['testid'] = 'choice-timer';
      timerFill = make(doc, 'div', 'arc-choice__fill');
      timerText = make(doc, 'span', 'arc-choice__seconds');
      const track = make(doc, 'div', 'arc-choice__track');
      track.append(timerFill);
      timerBox.append(track, timerText);
      panel.append(timerBox);
    }
    panel.append(
      make(doc, 'p', 'arc-choice__hint', `Press 1 to ${c.options.length}, or click. Esc pauses.`),
    );
    choiceEl.replaceChildren(panel);
    choiceEl.hidden = false;
    host.classList.add('arc-mui--choosing');
  }

  function renderChoiceTimer(): void {
    const c = choice;
    if (!c || c.resolved || !timerFill || !timerText || !timerBox) return;
    const f = c.fraction ?? 1;
    timerFill.style.transform = `scaleX(${f.toFixed(4)})`;
    const secs = String(c.secondsLeft ?? '');
    if (timerText.textContent !== secs) timerText.textContent = secs;
    timerBox.classList.toggle('arc-choice__timer--urgent', c.urgent);
  }

  function dropChoice(): void {
    choice?.close();
    choice = null;
    hideChoice();
  }

  function presentChoice(node: ChoiceNodeDef, timerSeconds: number | null): Promise<string | null> {
    if (disposed) return new Promise(() => {});
    dropChoice();
    seenNodes.set(node.id, node);
    return new Promise<string | null>((resolve) => {
      const seconds = choiceTimerSeconds(opts.choiceTimer?.() ?? 'on', timerSeconds);
      const c = new ChoiceController(node, seconds, (option) => {
        if (choice === c) choice = null;
        hideChoice();
        resolve(option);
      });
      choice = c;
      buildChoice(c);
      releasePointer();
      win?.addEventListener('keydown', onKeyDown, true);
      renderChoiceTimer();
      ensureRunning();
    });
  }

  // ---- History Notes card (after the outcome screen) ----
  let historyCard: HistoryCardHandle | null = null;
  let historyOpening = false;
  async function openHistory(): Promise<void> {
    const notes = opts.historyNotes;
    if (!notes || disposed || historyCard?.isOpen() || historyOpening) return;
    historyOpening = true;
    try {
      const { openHistoryCard } = await import('../history');
      if (disposed) return;
      const handle = openHistoryCard(host, {
        doc,
        notes,
        ...(notes.title !== undefined ? { title: notes.title } : {}),
        ...(notes.dateLabel !== undefined ? { dateLabel: notes.dateLabel } : {}),
        scale: () => captionScale,
      });
      if (!handle) return;
      historyCard = handle;
      opts.onHistoryNotes?.();
    } finally {
      historyOpening = false;
    }
  }

  // ---- outcome ----
  function showOutcome(result: MissionResult): void {
    if (disposed) return;
    dropChoice();
    cardsModel.clear();
    renderCard();
    releasePointer();
    const panel = make(doc, 'div', 'arc-outcome__panel');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Mission outcome');
    const head = make(doc, 'header', 'arc-outcome__head');
    const text = make(doc, 'div', 'arc-outcome__headtext');
    text.append(
      make(doc, 'p', 'arc-outcome__kind', outcomeHeading(result.kind)),
      make(doc, 'h1', 'arc-outcome__title', result.title),
    );
    head.append(text);
    if (result.grade) {
      const seal = make(doc, 'div', 'arc-outcome__grade', result.grade);
      seal.dataset['testid'] = 'outcome-grade';
      seal.dataset['grade'] = result.grade;
      seal.setAttribute('aria-label', `Grade ${result.grade}`);
      head.append(seal);
    }
    const told = outcomeText(result.summary, result.failMessage);
    panel.append(head, make(doc, 'p', 'arc-outcome__summary', told.summary));
    if (told.fail) panel.append(make(doc, 'p', 'arc-outcome__fail', told.fail));

    const stats = make(doc, 'dl', 'arc-outcome__stats');
    for (const r of outcomeStatRows(result)) {
      const row = make(doc, 'div', 'arc-outcome__stat');
      row.append(make(doc, 'dt', undefined, r.label), make(doc, 'dd', undefined, r.value));
      stats.append(row);
    }
    panel.append(stats);

    const rows = outcomeChoiceRows(result, seenNodes);
    if (rows.length > 0) {
      panel.append(make(doc, 'h2', 'arc-outcome__sub', 'Your choices'));
      const list = make(doc, 'ul', 'arc-outcome__choices');
      for (const r of rows) {
        const li = make(doc, 'li', 'arc-outcome__choice');
        li.dataset['testid'] = 'outcome-choice';
        if (r.prompt) li.append(make(doc, 'p', 'arc-outcome__q', r.prompt));
        li.append(
          make(doc, 'p', 'arc-outcome__pick', r.pick),
          make(doc, 'p', 'arc-outcome__result', r.summary),
        );
        list.append(li);
      }
      panel.append(list);
    }
    const hasNotes = hasHistoryNotes(opts.historyNotes);
    const actions = (opts.outcomeActions ?? []).filter(
      (a) => !a.onlyFor || a.onlyFor.includes(result.kind),
    );
    if (hasNotes || actions.length > 0) {
      const bar = make(doc, 'div', 'arc-outcome__actions');
      if (hasNotes) {
        const b = make(doc, 'button', 'arc-outcome__button', 'History Notes');
        b.type = 'button';
        b.dataset['testid'] = 'outcome-history';
        b.addEventListener('click', () => void openHistory().catch(() => undefined));
        bar.append(b);
      }
      for (const a of actions) {
        const b = make(doc, 'button', 'arc-outcome__button', a.label);
        b.type = 'button';
        b.addEventListener('click', () => a.onSelect());
        bar.append(b);
      }
      panel.append(bar);
    }
    outcomeEl.dataset['kind'] = result.kind;
    outcomeEl.replaceChildren(panel);
    outcomeEl.hidden = false;
    host.classList.add('arc-mui--ended');
    // The HUD (compass, goal line) sits beside this layer; the page class lets CSS hide it.
    host.parentElement?.classList.add('arc-mission-ended');
  }

  // ---- public object ----
  function dispose(): void {
    if (disposed) return;
    disposed = true;
    if (raf !== 0) cancelFrame(raf);
    raf = 0;
    for (const t of leaving) clearTimeout(t);
    leaving.clear();
    choice?.close();
    choice = null;
    historyCard?.close();
    historyCard = null;
    clearHudMeters();
    win?.removeEventListener('keydown', onKeyDown, true);
    win?.removeEventListener('resize', publishCapsTop);
    capsObserver?.disconnect();
    rootStyle.removeProperty('--arc-caps-top');
    captionsModel.clear();
    cardsModel.clear();
    offCue();
    cues.clear();
    host.parentElement?.classList.remove('arc-mission-ended');
    host.remove();
  }

  return {
    setObjective: (id: string, text: string, state: ObjectiveState, optional: boolean): void => {
      if (disposed) return;
      board.set(id, text, state, optional);
      renderObjectives();
      ensureRunning();
    },
    presentChoice,
    closeChoice: (): void => dropChoice(),
    notifyCheckpoint: (label: string): void => {
      if (disposed) return;
      toastModel.show(label);
      renderToast();
      ensureRunning();
    },
    showCard: (card: CardDef, kind: CardKind, options?: CardOptions): Promise<void> => {
      if (disposed) return Promise.resolve();
      return new Promise<void>((resolve) => {
        cardsModel.show(card, kind, options, resolve);
        renderCard();
        ensureRunning();
      });
    },
    showOutcome,
    // UI-12: the HUD owns the meter bar; it keeps the reading until the HUD has mounted.
    setMeter: (id: string, label: string, value: number): void => {
      if (disposed) return;
      setHudMeter(id, label, value);
    },
    captions: playCaptions,
    dispose,
    tick: (dtMs: number): void => {
      if (disposed) return;
      step(dtMs);
      ensureRunning();
    },
    choose: (option: string | null): boolean => choice?.pickId(option) ?? false,
    currentChoice: (): OpenChoice | null =>
      choice && !choice.resolved
        ? {
            node: choice.nodeId,
            options: choice.options.map((o) => o.id),
            timer: choice.secondsLeft,
          }
        : null,
    setCaptionScale: setScale,
    objectives: (): ObjectiveEntry[] => board.entries(),
    activeCaptions: (): ActiveCaption[] => (disposed ? [] : captionsModel.snapshot()),
    setCaptionSpeed: (speed: number): void => {
      captionsModel.speed = speed > 0 && Number.isFinite(speed) ? speed : 1;
      cues.speed = captionsModel.speed;
    },
    setSoundCues: (on: boolean): void => {
      cuesOn = on;
      if (!on) {
        cues.clear();
        renderCues();
      }
    },
    cue: showCue,
    activeCues: (): string[] => cues.snapshot().map((c) => c.text),
  };
}
