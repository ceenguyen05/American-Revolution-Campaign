/**
 * The Controls tab of Settings (UI-09): one row per action, each binding a button. Click a
 * binding, then press the new key or mouse button; Escape cancels, Delete or Backspace clears
 * the slot. The table itself lives behind `ControlsControl` (src/app wires it to the saved
 * settings and the input device), so this module imports no gameplay code (ADR 0005 s7).
 */

/** One rebindable action, as the tab lists it. */
export interface ControlsAction {
  id: string;
  label: string;
}

/** What the Controls tab needs from the game. All ids are action ids from `keybinds.ts`. */
export interface ControlsControl {
  actions: ReadonlyArray<ControlsAction>;
  /** The table in force: action id to input codes. */
  bindings(): Readonly<Record<string, readonly string[]>>;
  /** Human label for an input code ("Left Shift", "Right mouse"). */
  label(code: string): string;
  /**
   * Binds `code` to the action in `slot` (a slot past the end appends). A key never drives two
   * actions: it leaves any other action that held it, and those ids come back.
   */
  rebind(actionId: string, code: string, slot: number): string[];
  /** Removes the binding in `slot`. */
  clear(actionId: string, slot: number): void;
  /** Back to the written defaults. */
  reset(): void;
}

export interface ControlsPanelOptions {
  doc: Document;
  controls: ControlsControl;
  /** Subscribe to outside changes (the settings controller), so rows redraw. Returns the remover. */
  onChange(listener: () => void): () => void;
}

export interface ControlsPanelHandle {
  readonly element: HTMLElement;
  refresh(): void;
  /** True while a binding waits for a key. */
  capturing(): boolean;
  cancelCapture(): void;
  dispose(): void;
}

const MAX_SLOTS = 4;

/** Inputs the page keeps for itself, and why. Everything else can be bound. */
const REFUSED: Readonly<Record<string, string>> = {
  ControlLeft: 'Ctrl stays free: Ctrl+W closes the tab.',
  ControlRight: 'Ctrl stays free: Ctrl+W closes the tab.',
  MetaLeft: 'The Windows and Command keys stay with the system.',
  MetaRight: 'The Windows and Command keys stay with the system.',
  ContextMenu: 'That key opens a system menu.',
  Tab: 'Tab moves between buttons, so it cannot be bound.',
  F5: 'The function keys stay with the browser.',
  F11: 'The function keys stay with the browser.',
  F12: 'The function keys stay with the browser.',
};

interface Pending {
  actionId: string;
  slot: number;
  button: HTMLButtonElement;
}

export function createControlsPanel(options: ControlsPanelOptions): ControlsPanelHandle {
  const { doc, controls } = options;
  const win = doc.defaultView;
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
  const labelOf = (id: string): string => controls.actions.find((a) => a.id === id)?.label ?? id;

  const element = make('div', 'arc-ctl');
  element.dataset['testid'] = 'settings-controls';
  element.append(
    make(
      'p',
      'arc-ctl__hint',
      'Click a binding, then press the new key or mouse button. Esc cancels. Delete clears it.',
    ),
  );
  const list = make('div', 'arc-ctl__list');
  const status = make('p', 'arc-set__status arc-ctl__status');
  status.dataset['testid'] = 'settings-controls-status';
  status.setAttribute('role', 'status');
  status.hidden = true;
  const reset = make('button', 'arc-btn arc-btn--quiet arc-ctl__reset', 'Restore defaults');
  reset.type = 'button';
  reset.dataset['testid'] = 'settings-controls-reset';
  element.append(list, status, reset);

  let pending: Pending | null = null;
  /** The button a mouse press just cancelled: its click, which follows, must not listen again. */
  let swallowClickOn: HTMLButtonElement | null = null;
  const offCapture: Array<() => void> = [];

  const say = (text: string): void => {
    status.textContent = text;
    status.hidden = text.length === 0;
  };

  function stopCapture(): void {
    for (const f of offCapture.splice(0)) f();
    if (pending) {
      pending.button.dataset['listening'] = 'false';
      pending = null;
    }
    element.dataset['capturing'] = 'false';
  }

  function finish(code: string | null, refusal?: string): void {
    const p = pending;
    if (!p) return;
    if (refusal) {
      say(refusal);
      return; // keep listening: the player can press another key
    }
    stopCapture();
    if (code === null) {
      controls.clear(p.actionId, p.slot);
      say(`${labelOf(p.actionId)} cleared.`);
    } else {
      const lost = controls.rebind(p.actionId, code, p.slot);
      const moved = lost.filter((id) => id !== p.actionId);
      const empty = moved.filter((id) => (controls.bindings()[id] ?? []).length === 0);
      let msg = `${labelOf(p.actionId)}: ${controls.label(code)}.`;
      if (moved.length > 0) msg += ` Moved from ${moved.map(labelOf).join(' and ')}.`;
      if (empty.length > 0) msg += ` ${empty.map(labelOf).join(' and ')} has no key now.`;
      say(msg);
    }
    draw();
    // Keep the keyboard where it was: on the binding that just changed.
    list.querySelector<HTMLElement>(`[data-testid="controls-${p.actionId}-${p.slot}"]`)?.focus();
  }

  function startCapture(actionId: string, slot: number, button: HTMLButtonElement): void {
    stopCapture();
    pending = { actionId, slot, button };
    button.dataset['listening'] = 'true';
    element.dataset['capturing'] = 'true';
    say(`Press a key or mouse button for ${labelOf(actionId)}. Esc cancels.`);
    const onKey = (e: Event): void => {
      const code = (e as KeyboardEvent).code;
      // The pause menu and the title listen for Escape too: this press is ours.
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!code || code === 'Unidentified' || (e as KeyboardEvent).repeat) return;
      if (code === 'Escape') {
        stopCapture();
        say('Left as it was.');
        draw();
        button.focus();
        return;
      }
      if (code === 'Delete' || code === 'Backspace') {
        finish(null);
        return;
      }
      const refusal = REFUSED[code];
      finish(refusal ? null : code, refusal);
    };
    const onMouse = (e: Event): void => {
      const target = e.target as Node | null;
      // A second click on the same button cancels instead of binding the left mouse button.
      if (target && button.contains(target)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        swallowClickOn = button;
        win?.setTimeout(() => (swallowClickOn = null), 400);
        stopCapture();
        say('Left as it was.');
        return;
      }
      // Other controls keep working (Back, tabs): leave the capture and let the click through.
      if (target instanceof Element && target.closest('button, input, a, [role="tab"]')) {
        stopCapture();
        say('');
        draw();
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      finish(`Mouse${(e as MouseEvent).button}`);
    };
    const onMenu = (e: Event): void => e.preventDefault();
    win?.addEventListener('keydown', onKey, true);
    win?.addEventListener('mousedown', onMouse, true);
    win?.addEventListener('contextmenu', onMenu, true);
    offCapture.push(
      () => win?.removeEventListener('keydown', onKey, true),
      () => win?.removeEventListener('mousedown', onMouse, true),
      // The context menu event follows the mouse press: drop the guard a moment later.
      () => void win?.setTimeout(() => win.removeEventListener('contextmenu', onMenu, true), 300),
    );
  }

  const slotButton = (actionId: string, slot: number, text: string): HTMLButtonElement => {
    const b = make('button', 'arc-ctl__key', text);
    b.type = 'button';
    b.dataset['testid'] = `controls-${actionId}-${slot}`;
    b.dataset['listening'] = 'false';
    b.setAttribute('aria-label', `${labelOf(actionId)}, ${text}. Change binding`);
    b.addEventListener('click', () => {
      if (swallowClickOn) {
        swallowClickOn = null;
        return;
      }
      startCapture(actionId, slot, b);
    });
    return b;
  };

  function draw(): void {
    const keep = pending;
    list.replaceChildren();
    const table = controls.bindings();
    for (const a of controls.actions) {
      const r = make('div', 'arc-set__row arc-ctl__row');
      r.dataset['testid'] = `controls-row-${a.id}`;
      r.append(make('div', 'arc-set__label', a.label));
      const c = make('div', 'arc-set__control arc-ctl__keys');
      const codes = table[a.id] ?? [];
      if (codes.length === 0) {
        c.append(slotButton(a.id, 0, 'Not bound'));
      } else {
        codes.forEach((code, i) => c.append(slotButton(a.id, i, controls.label(code))));
      }
      if (codes.length > 0 && codes.length < MAX_SLOTS) {
        const add = slotButton(a.id, codes.length, '+');
        add.classList.add('arc-ctl__add');
        add.dataset['testid'] = `controls-${a.id}-add`;
        add.setAttribute('aria-label', `${a.label}, add another binding`);
        c.append(add);
      }
      r.append(c);
      list.append(r);
    }
    // A redraw (an outside change) drops a half-finished capture: its button is gone.
    if (keep) stopCapture();
  }

  reset.addEventListener('click', () => {
    stopCapture();
    controls.reset();
    say('Controls restored to the defaults.');
    draw();
  });

  const offChange = options.onChange(() => {
    if (!pending) draw();
  });
  draw();

  return {
    element,
    refresh: draw,
    capturing: () => pending !== null,
    cancelCapture() {
      if (!pending) return;
      stopCapture();
      say('');
      draw();
    },
    dispose() {
      stopCapture();
      offChange();
      element.remove();
    },
  };
}
