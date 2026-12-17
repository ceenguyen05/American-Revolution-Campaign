/**
 * Pause menu view (UI-02b): Resume, Objectives, Settings, Quit to title, in one overlay. This
 * module draws and reports; it knows nothing of the engine, so the caller (src/app/pause-wire.ts)
 * stops the sim, takes the input lock and frees the pointer on `onOpen`, and undoes it on
 * `onClose` (ADR 0005 s7: src/ui imports no gameplay or renderer).
 */
import {
  createSettingsView,
  type ControlsControl,
  type DifficultyControl,
  type GraphicsControl,
  type SettingsViewHandle,
} from '../settings/settings-view';
import type { SettingsController } from '../settings/settings-controller';
import type { FrontContext } from '../front';
import type { BindingTable } from '../front/text-utils';
import { CAPTION_SCALE } from '../settings/settings-model';
import {
  objectiveLines,
  PAUSE_ENTRIES,
  type ObjectiveLike,
  type PauseEntryId,
} from './pause-model';
import '../menu/menu.css';
import './pause.css';

export type PauseScreen = 'menu' | 'objectives' | 'settings';

export interface PauseMenuOptions {
  doc?: Document;
  settings: SettingsController;
  graphics?: GraphicsControl | null;
  /** The Difficulty row in Settings > Gameplay (L-53). */
  difficulty?: DifficultyControl | null;
  clearDownloaded?: () => Promise<number>;
  /** Key rebinding for Settings > Controls (UI-09). Without it Settings has no Controls tab. */
  controls?: ControlsControl | null;
  /** Shown under the heading, for example the mission title. */
  subtitle?: string;
  /** How to Play and the content notice (UI-06): the key bindings in force. */
  front?: { bindings?: () => BindingTable | null };
  /**
   * Opens a front-matter screen over the pause menu. Supplied by the main build only (the thin
   * single-mission build has no front-matter text, so it leaves this out and the pause menu
   * has no How to Play entry and Settings no content notice button).
   */
  openFront?: (
    id: 'how-to-play' | 'notice',
    parent: HTMLElement,
    ctx: FrontContext,
  ) => Promise<unknown>;
  /**
   * Adds the "Character" row to Settings (the main build only, which has the picker). A change
   * made here is saved for the next mission that asks; the one in play keeps its look.
   */
  character?: {
    label(): string;
    change(done: () => void, parent: HTMLElement): void;
    hint?: string;
    available?(): boolean;
  };
  /** The current objectives, read each time the Objectives screen opens. */
  objectives(): readonly ObjectiveLike[];
  /** The menu opened: stop the sim, lock input, free the pointer. */
  onOpen(): void;
  /** The menu closed by Resume: undo all of that. */
  onClose(): void;
  /** Quit to title confirmed. */
  onQuit(): void;
  /** Restart Mission confirmed: a full restart. Without it the menu has no Restart entry. */
  onRestart?: () => void;
  /** True when a checkpoint is saved: the quit note then says Continue picks it up. */
  hasCheckpoint?: () => boolean;
}

export interface PauseMenuHandle {
  readonly element: HTMLElement;
  open(): void;
  close(): void;
  isOpen(): boolean;
  screen(): PauseScreen;
  /** Escape: closes a confirm step, then a sub screen, then the menu. */
  escape(): void;
  dispose(): void;
}

export function createPauseMenu(root: HTMLElement, options: PauseMenuOptions): PauseMenuHandle {
  const doc = options.doc ?? document;
  const make = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className?: string,
    text?: string,
  ): HTMLElementTagNameMap[K] => {
    const el = doc.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  };

  const element = make('div', 'arc-pause');
  element.dataset['testid'] = 'pause';
  element.hidden = true;
  element.setAttribute('role', 'dialog');
  element.setAttribute('aria-modal', 'true');
  element.setAttribute('aria-label', 'Paused');
  const panel = make('div', 'arc-pause__panel');
  element.append(panel);
  root.append(element);

  let opened = false;
  let current: PauseScreen = 'menu';
  let settingsView: SettingsViewHandle | null = null;
  let confirming: 'quit' | 'restart' | null = null;
  let disposed = false;

  const drop = (): void => {
    settingsView?.dispose();
    settingsView = null;
  };

  const backButton = (): HTMLButtonElement => {
    const b = make('button', 'arc-btn arc-btn--quiet', 'Back');
    b.type = 'button';
    b.dataset['testid'] = 'pause-back';
    b.addEventListener('click', () => show('menu'));
    return b;
  };

  function drawMenu(): void {
    const head = make('h1', 'arc-pause__heading', 'Paused');
    const parts: HTMLElement[] = [head];
    if (options.subtitle) parts.push(make('p', 'arc-pause__sub', options.subtitle));
    const nav = make('nav', 'arc-pause__menu');
    nav.setAttribute('aria-label', 'Pause menu');
    for (const e of PAUSE_ENTRIES) {
      if (e.id === confirming) continue;
      if (e.id === 'restart' && !options.onRestart) continue;
      if (e.id === 'how-to-play' && !options.openFront) continue;
      const b = make('button', 'arc-btn', e.label);
      b.type = 'button';
      b.dataset['testid'] = `pause-${e.id}`;
      b.addEventListener('click', () => choose(e.id));
      nav.append(b);
    }
    if (confirming) {
      const kind = confirming;
      const box = make('div', 'arc-pause__confirm');
      box.dataset['testid'] = `pause-${kind}-box`;
      const note =
        kind === 'quit'
          ? options.hasCheckpoint?.()
            ? 'Quit to the title screen? Continue picks up from your last checkpoint.'
            : 'Quit to the title screen? Progress in this mission is lost.'
          : 'Restart this mission from the beginning? Your checkpoint is cleared.';
      box.append(make('p', 'arc-pause__confirm-text', note));
      const yes = make('button', 'arc-btn', kind === 'quit' ? 'Quit' : 'Restart');
      yes.type = 'button';
      yes.dataset['testid'] = `pause-${kind}-confirm`;
      yes.addEventListener('click', () =>
        kind === 'quit' ? options.onQuit() : options.onRestart?.(),
      );
      const no = make('button', 'arc-btn arc-btn--quiet', 'Stay');
      no.type = 'button';
      no.dataset['testid'] = `pause-${kind}-cancel`;
      no.addEventListener('click', () => {
        confirming = null;
        show('menu');
      });
      box.append(yes, no);
      nav.append(box);
    }
    panel.replaceChildren(...parts, nav);
  }

  function drawObjectives(): void {
    const lines = objectiveLines(options.objectives());
    const list = make('ul', 'arc-pause__objectives');
    list.dataset['testid'] = 'pause-objectives-list';
    if (lines.length === 0) {
      list.append(make('li', 'arc-pause__none', 'No objectives right now.'));
    }
    for (const l of lines) {
      const li = make('li', 'arc-pause__objective');
      li.dataset['state'] = l.state;
      li.dataset['optional'] = String(l.optional);
      li.dataset['testid'] = 'pause-objective';
      li.append(make('span', 'arc-pause__mark'), make('span', 'arc-pause__otext', l.text));
      const tag = l.optional ? `Optional, ${l.status.toLowerCase()}` : l.status;
      li.append(make('span', 'arc-pause__ostatus', tag));
      list.append(li);
    }
    const back = backButton();
    panel.replaceChildren(make('h1', 'arc-pause__heading', 'Objectives'), list, back);
    back.focus();
  }

  /** A front-matter screen (How to Play, the notice) over the pause menu: a lazy chunk. */
  const frontContext = (): FrontContext => ({
    doc,
    settings: options.settings,
    scale: () => CAPTION_SCALE[options.settings.get().captionSize],
    ...(options.front?.bindings ? { bindings: options.front.bindings } : {}),
  });
  /** Counts menu openings, so a front screen still loading can tell the menu it was for is gone. */
  let openings = 0;
  const openFront = async (id: 'how-to-play' | 'notice'): Promise<void> => {
    if (disposed || !opened || !options.openFront) return;
    const forOpening = openings;
    const handle = await options.openFront(id, element, frontContext());
    // The chunk loads lazily. If Escape (or Resume) closed the menu meanwhile, the screen would
    // mount into the hidden menu, invisible but still swallowing the next Escape. Close it again.
    if (disposed || !opened || forOpening !== openings) {
      (handle as { close?: () => void } | null | undefined)?.close?.();
    }
  };

  function drawSettings(): void {
    settingsView = createSettingsView({
      doc,
      settings: options.settings,
      ...(options.openFront
        ? { contentNotice: () => void openFront('notice').catch(() => undefined) }
        : {}),
      graphics: options.graphics ?? null,
      difficulty: options.difficulty ?? null,
      controls: options.controls ?? null,
      ...(options.character
        ? {
            character: {
              label: options.character.label,
              ...(options.character.hint ? { hint: options.character.hint } : {}),
              ...(options.character.available ? { available: options.character.available } : {}),
              change: (done: () => void) => options.character?.change(done, element),
            },
          }
        : {}),
      ...(options.clearDownloaded ? { clearDownloaded: options.clearDownloaded } : {}),
      onBack: () => show('menu'),
    });
    panel.replaceChildren(settingsView.element);
    settingsView.focusFirst();
  }

  function show(screen: PauseScreen): void {
    if (disposed) return;
    drop();
    current = screen;
    element.dataset['screen'] = screen;
    if (screen === 'menu') {
      drawMenu();
      panel.querySelector<HTMLButtonElement>('button')?.focus();
    } else if (screen === 'objectives') drawObjectives();
    else drawSettings();
  }

  function choose(id: PauseEntryId): void {
    if (id === 'resume') close();
    else if (id === 'objectives') show('objectives');
    else if (id === 'how-to-play') void openFront('how-to-play').catch(() => undefined);
    else if (id === 'settings') show('settings');
    else {
      confirming = id;
      show('menu');
      panel.querySelector<HTMLButtonElement>(`[data-testid="pause-${id}-cancel"]`)?.focus();
    }
  }

  function open(): void {
    if (opened || disposed) return;
    opened = true;
    openings += 1;
    confirming = null;
    element.hidden = false;
    show('menu');
    options.onOpen();
  }

  function close(): void {
    if (!opened) return;
    opened = false;
    drop();
    element.hidden = true;
    confirming = null;
    options.onClose();
  }

  /** Tab stays inside the menu: from the last control it wraps to the first, and back. */
  const trapTab = (e: KeyboardEvent): void => {
    const stops = [
      ...panel.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select, [tabindex]:not([tabindex="-1"])',
      ),
    ].filter((n) => n.getClientRects().length > 0);
    const first = stops[0];
    const last = stops[stops.length - 1];
    if (!first || !last) return;
    const at = doc.activeElement;
    const inside = at !== null && panel.contains(at);
    if (e.shiftKey && (!inside || at === first)) {
      last.focus();
      e.preventDefault();
    } else if (!e.shiftKey && (!inside || at === last)) {
      first.focus();
      e.preventDefault();
    }
  };

  const onKey = (e: KeyboardEvent): void => {
    if (opened && e.key === 'Tab') {
      trapTab(e);
      return;
    }
    if (!opened || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
    if (current !== 'menu') return;
    const buttons = [...panel.querySelectorAll<HTMLButtonElement>('nav button')];
    if (buttons.length === 0) return;
    const at = buttons.indexOf(doc.activeElement as HTMLButtonElement);
    const step = e.key === 'ArrowDown' ? 1 : -1;
    buttons[(at + step + buttons.length) % buttons.length]?.focus();
    e.preventDefault();
  };
  const win = doc.defaultView;
  win?.addEventListener('keydown', onKey);

  return {
    element,
    open,
    close,
    isOpen: () => opened,
    screen: () => current,
    escape() {
      if (!opened) return;
      if (current === 'settings' && settingsView?.confirming()) {
        settingsView.cancelConfirm();
        return;
      }
      if (current !== 'menu') show('menu');
      else if (confirming) {
        confirming = null;
        show('menu');
      } else close();
    },
    dispose() {
      if (disposed) return;
      if (opened) close();
      disposed = true;
      win?.removeEventListener('keydown', onKey);
      drop();
      element.remove();
    },
  };
}
