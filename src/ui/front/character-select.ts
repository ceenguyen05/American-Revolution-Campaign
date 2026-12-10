/**
 * The character select screen (new game), a lazy chunk of its own. It reuses the front-matter
 * shell (focus, Tab trap, Esc closes), so Esc, Back and a click on the veil all mean "not now".
 * Two native radio buttons, so the arrow keys, Tab, Space and the mouse all work; Begin stays off
 * until one is picked. It imports no audio, gameplay or renderer (ADR 0005 s7).
 */
import {
  characterTree,
  CHARACTER_SUBTITLE,
  CHARACTER_TITLE,
  sexFromAction,
  type Sex,
} from './character-model';
import { openShell, type ShellHandle } from './screen-view';

export interface CharacterSelectOptions {
  doc?: Document;
  /** Text size multiplier (Settings caption size). */
  scale?: () => number;
  /** A pick already on record, shown checked. */
  current?: Sex | null;
  /** Text of the confirm button; default "Begin". */
  confirmLabel?: string;
  /** Begin was pressed with a pick made. */
  onConfirm(sex: Sex): void;
  /** The screen closed without a pick (Back, Esc, the veil). */
  onCancel?: () => void;
}

/** Shows the screen inside `parent` (an element that covers the screen). */
export function showCharacterSelect(
  parent: HTMLElement,
  options: CharacterSelectOptions,
): ShellHandle {
  let picked: Sex | null = options.current ?? null;
  let confirmed = false;
  const shell = openShell(parent, {
    ...(options.doc ? { doc: options.doc } : {}),
    ...(options.scale ? { scale: options.scale } : {}),
    testid: 'character-select',
    title: CHARACTER_TITLE,
    subtitle: CHARACTER_SUBTITLE,
    nodes: characterTree(picked),
    actions: [
      {
        label: options.confirmLabel ?? 'Begin',
        testid: 'character-begin',
        run: () => {
          if (!picked) return;
          confirmed = true;
          options.onConfirm(picked);
        },
        keepOpen: true,
      },
      { label: 'Back', testid: 'character-back' },
    ],
    onAction: (action) => {
      const sex = sexFromAction(action);
      if (!sex) return;
      picked = sex;
      syncBegin();
    },
    onClose: () => {
      if (!confirmed) options.onCancel?.();
    },
  });
  const begin = shell.element.querySelector<HTMLButtonElement>('[data-testid="character-begin"]');
  function syncBegin(): void {
    if (begin) begin.disabled = picked === null;
  }
  syncBegin();
  // Begin closes the screen once the pick is stored; the shell does not close on `keepOpen`.
  begin?.addEventListener('click', () => {
    if (confirmed) shell.close();
  });
  // Focus the checked choice, else the first, since Begin starts disabled with no pick.
  const first =
    shell.element.querySelector<HTMLInputElement>('input[type="radio"]:checked') ??
    shell.element.querySelector<HTMLInputElement>('input[type="radio"]');
  first?.focus();
  return shell;
}
