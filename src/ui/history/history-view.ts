/**
 * History Notes card view (UI-05): a parchment panel over a dimmed veil. A pure view over
 * `buildHistoryCard`; every string goes in through `textContent`, never `innerHTML`. It imports no
 * audio, gameplay or renderer (ADR 0005 s7), so the caller decides what opening it means (the
 * mission UI asks for the History Note music, the mission select does not).
 *
 * Keyboard: the card takes focus on open; Tab stays inside it; Esc or Close shuts it and gives
 * focus back to what had it. Esc is caught on the window in the capture phase and stopped, so the
 * pause menu and the title screen underneath do not also react to the same press.
 */
import { buildHistoryCard, type HistoryCardContext, type HistoryNotesLike } from './history-model';
import { historyTree, type ViewNode } from './history-tree';
import './history.css';

export interface HistoryCardOptions extends HistoryCardContext {
  doc?: Document;
  notes: HistoryNotesLike;
  /** Text size multiplier (the Settings caption size); read when the card opens. Default 1. */
  scale?: () => number;
  /** The card was closed (Esc, Close or the veil). */
  onClose?: () => void;
}

export interface HistoryCardHandle {
  readonly element: HTMLElement;
  isOpen(): boolean;
  /** Closes the card and removes it. Safe to call twice. */
  close(): void;
}

const MIN_SCALE = 0.75;
const MAX_SCALE = 1.75;

function make<K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const el = doc.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

/** Renders a tree node with createElement, setAttribute and textContent only. */
function render(doc: Document, n: ViewNode): HTMLElement {
  const el = make(doc, n.tag as keyof HTMLElementTagNameMap, n.class, n.text);
  for (const [k, v] of Object.entries(n.attrs ?? {})) el.setAttribute(k, v);
  for (const c of n.children ?? []) el.append(render(doc, c));
  return el;
}

let cardCounter = 0;

/**
 * Opens the card inside `parent` (which should cover the screen) and returns its handle, or null
 * when the notes hold nothing to show.
 */
export function openHistoryCard(
  parent: HTMLElement,
  options: HistoryCardOptions,
): HistoryCardHandle | null {
  const model = buildHistoryCard(options.notes, options);
  if (!model) return null;
  const doc = options.doc ?? parent.ownerDocument;
  const win = doc.defaultView;
  const idBase = `arc-hist-${++cardCounter}`;

  const element = make(doc, 'div', 'arc-hist');
  element.dataset['testid'] = 'history-notes';
  const scale = options.scale?.() ?? 1;
  element.style.setProperty(
    '--arc-hist-scale',
    String(Number.isFinite(scale) ? Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale)) : 1),
  );

  const panel = make(doc, 'section', 'arc-hist__panel');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-labelledby', `${idBase}-h`);
  panel.tabIndex = -1;

  const tree = historyTree(model, `${idBase}-h`);
  const head = render(doc, tree.head);
  const body = render(doc, tree.body);

  const bar = make(doc, 'footer', 'arc-hist__actions');
  const closeButton = make(doc, 'button', 'arc-hist__close', 'Close');
  closeButton.type = 'button';
  closeButton.dataset['testid'] = 'history-close';
  bar.append(closeButton);

  panel.append(head, body, bar);
  element.append(panel);

  const returnTo = doc.activeElement instanceof HTMLElement ? doc.activeElement : null;
  let open = true;
  const close = (): void => {
    if (!open) return;
    open = false;
    win?.removeEventListener('keydown', onKey, true);
    element.remove();
    if (returnTo && returnTo.isConnected) returnTo.focus();
    options.onClose?.();
  };

  function onKey(e: KeyboardEvent): void {
    if (!open) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) close();
      return;
    }
    if (e.key === 'Tab') {
      const focusable = [...panel.querySelectorAll<HTMLElement>('a[href], button, [tabindex="0"]')];
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      const at = doc.activeElement;
      if (e.shiftKey && (at === first || at === panel || !panel.contains(at))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (at === last || !panel.contains(at))) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  // A press on the card must not reach the game underneath (its input would take pointer lock).
  element.addEventListener('mousedown', (e) => e.stopPropagation());
  closeButton.addEventListener('click', close);
  // A click on the dimmed veil, outside the panel, closes it too.
  element.addEventListener('click', (e) => {
    if (e.target === element) close();
  });
  win?.addEventListener('keydown', onKey, true);

  parent.append(element);
  closeButton.focus();
  return { element, isOpen: () => open, close };
}
