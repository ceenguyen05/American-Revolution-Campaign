/**
 * The notice for a mission that would not start (UI-10): a short plain sentence over the title,
 * with Retry and Back. It reuses the front-matter screen shell (focus, Tab trap, Esc closes), so
 * Esc and a click on the veil mean Back. A lazy chunk of its own; it imports no audio, gameplay or
 * renderer (ADR 0005 s7).
 */
import { openShell, type ShellHandle } from './screen-view';

export const START_FAILED_TITLE = 'Mission could not start';
export const START_FAILED_TEXT = 'The mission could not start. Please try again.';
export const START_FAILED_HINT =
  'If it keeps happening, reload the page or choose another mission.';

export interface StartFailedOptions {
  doc?: Document;
  /** Retry starts the mission again. */
  onRetry(): void;
  /** Back closes the notice and leaves the menu showing. */
  onBack?: () => void;
}

/** Shows the notice inside `parent` (which should cover the screen). */
export function showStartFailed(parent: HTMLElement, options: StartFailedOptions): ShellHandle {
  let retried = false;
  return openShell(parent, {
    ...(options.doc ? { doc: options.doc } : {}),
    testid: 'start-failed',
    title: START_FAILED_TITLE,
    nodes: [
      {
        tag: 'p',
        class: 'arc-front__text',
        text: START_FAILED_TEXT,
        attrs: { 'data-testid': 'start-failed-text', role: 'alert' },
      },
      { tag: 'p', class: 'arc-front__text', text: START_FAILED_HINT },
    ],
    actions: [
      {
        label: 'Retry',
        testid: 'start-failed-retry',
        run: () => {
          retried = true;
          options.onRetry();
        },
      },
      { label: 'Back', testid: 'start-failed-back' },
    ],
    onClose: () => {
      if (!retried) options.onBack?.();
    },
  });
}
