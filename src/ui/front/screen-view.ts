/**
 * Front-matter screen shell (UI-06): a parchment panel over a dimmed veil, in the style and with
 * the keyboard rules of the History Notes card, the pause menu and Settings.
 *
 *   - the panel takes focus on open (its first button); Tab and Shift+Tab stay inside it;
 *   - Esc, the Close button or a click on the veil closes it and gives focus back to what had it;
 *   - Esc is caught on the window in the capture phase and stopped, so the title menu or the pause
 *     menu underneath do not also react; every other key is kept from them too (the arrow keys
 *     would otherwise move the menu's focus out from under the panel);
 *   - screens stack (Credits, then Licence texts on top): only the top one reacts.
 *
 * Every string goes in through `textContent`, never `innerHTML`. This module imports no audio,
 * gameplay or renderer (ADR 0005 s7).
 */
import type { ViewNode } from '../history/history-tree';
import './front.css';

export interface ShellAction {
  label: string;
  testid: string;
  /** Called when pressed; the screen closes first unless `keepOpen`. */
  run?: () => void;
  keepOpen?: boolean;
}

export interface ShellOptions {
  doc?: Document;
  /** `data-testid` of the whole screen (`front-how-to-play`, ...). */
  testid: string;
  title: string;
  subtitle?: string;
  nodes: readonly ViewNode[];
  /** Footer buttons, left to right. The first one gets focus. Default: Close. */
  actions?: readonly ShellAction[];
  /** Text size multiplier (the Settings caption size), read once on open. */
  scale?: () => number;
  /** A `data-action` button inside the body was pressed. */
  onAction?: (action: string) => void;
  /** The screen closed, by any route. */
  onClose?: () => void;
}

export interface ShellHandle {
  readonly element: HTMLElement;
  isOpen(): boolean;
  close(): void;
}

const MIN_SCALE = 0.75;
const MAX_SCALE = 1.75;
const FOCUSABLE = 'a[href], button:not([disabled]), summary, [tabindex="0"]';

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
export function renderNode(doc: Document, n: ViewNode): HTMLElement {
  const el = make(doc, n.tag as keyof HTMLElementTagNameMap, n.class, n.text);
  for (const [k, v] of Object.entries(n.attrs ?? {})) el.setAttribute(k, v);
  for (const c of n.children ?? []) el.append(renderNode(doc, c));
  return el;
}

const stack: ShellHandle[] = [];
let counter = 0;

/** True while any front screen is open (callers that own other key handlers can stand down). */
export const isFrontOpen = (): boolean => stack.length > 0;

/** Opens the screen inside `parent` (which should cover the screen). */
export function openShell(parent: HTMLElement, options: ShellOptions): ShellHandle {
  const doc = options.doc ?? parent.ownerDocument;
  const win = doc.defaultView;
  const idBase = `arc-front-${++counter}`;

  const element = make(doc, 'div', 'arc-front');
  element.dataset['testid'] = options.testid;
  const scale = options.scale?.() ?? 1;
  element.style.setProperty(
    '--arc-front-scale',
    String(Number.isFinite(scale) ? Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale)) : 1),
  );

  const panel = make(doc, 'section', 'arc-front__panel');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-labelledby', `${idBase}-h`);
  panel.tabIndex = -1;

  const head = make(doc, 'header', 'arc-front__head');
  const heading = make(doc, 'h1', 'arc-front__heading', options.title);
  heading.id = `${idBase}-h`;
  head.append(heading);
  if (options.subtitle) head.append(make(doc, 'p', 'arc-front__sub', options.subtitle));

  const body = make(doc, 'div', 'arc-front__body');
  body.dataset['testid'] = `${options.testid}-body`;
  // A scrolling region the keyboard can reach (arrow keys and Page Down scroll it).
  body.tabIndex = 0;
  body.setAttribute('role', 'region');
  body.setAttribute('aria-label', `${options.title} text`);
  for (const n of options.nodes) body.append(renderNode(doc, n));

  const bar = make(doc, 'footer', 'arc-front__actions');
  const returnTo = doc.activeElement instanceof HTMLElement ? doc.activeElement : null;
  let open = true;
  const handle: ShellHandle = { element, isOpen: () => open, close };

  function close(): void {
    if (!open) return;
    open = false;
    win?.removeEventListener('keydown', onKey, true);
    const at = stack.indexOf(handle);
    if (at >= 0) stack.splice(at, 1);
    element.remove();
    if (returnTo && returnTo.isConnected) returnTo.focus();
    options.onClose?.();
  }

  const actions = options.actions ?? [{ label: 'Close', testid: 'front-close' }];
  const buttons = actions.map((a, i) => {
    const b = make(doc, 'button', i === 0 ? 'arc-front__close' : 'arc-front__alt', a.label);
    b.type = 'button';
    b.dataset['testid'] = a.testid;
    b.addEventListener('click', () => {
      if (!a.keepOpen) close();
      a.run?.();
    });
    return b;
  });
  bar.append(...buttons);
  panel.append(head, body, bar);
  element.append(panel);

  function onKey(e: KeyboardEvent): void {
    if (!open || stack[stack.length - 1] !== handle) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) close();
      return;
    }
    if (e.key === 'Tab') {
      const focusable = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (first && last) {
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
    // Keep every key from the menu underneath (default actions such as scrolling still happen).
    e.stopPropagation();
  }

  // A press on the screen must not reach the game underneath (its input would take pointer lock).
  element.addEventListener('mousedown', (e) => e.stopPropagation());
  element.addEventListener('click', (e) => {
    if (e.target === element) close();
  });
  if (options.onAction) {
    const onAction = options.onAction;
    body.addEventListener('click', (e) => {
      const target = (e.target as Element | null)?.closest<HTMLElement>('[data-action]');
      const action = target?.dataset['action'];
      if (action) onAction(action);
    });
  }

  stack.push(handle);
  win?.addEventListener('keydown', onKey, true);
  parent.append(element);
  (buttons[0] ?? panel).focus();
  return handle;
}
