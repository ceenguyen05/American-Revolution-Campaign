/**
 * The interact prompt (L-01): one small line near the lower middle of the screen, "E  Take the
 * company roll", shown while the player stands in reach of something the mission can use. The
 * level layer decides what and when; this is only the view.
 */
import './interact-prompt.css';

export interface InteractPrompt {
  readonly element: HTMLElement;
  /** Shows the line with the key's label; the same call again changes nothing. */
  show(key: string, text: string): void;
  hide(): void;
  /** The text now showing, or null when hidden. */
  shown(): { key: string; text: string } | null;
  dispose(): void;
}

export function createInteractPrompt(root: HTMLElement): InteractPrompt {
  const doc = root.ownerDocument;
  const el = doc.createElement('div');
  el.className = 'arc-interact';
  el.dataset['testid'] = 'interact-prompt';
  el.dataset['shown'] = '0';
  el.setAttribute('role', 'status');
  const keyEl = doc.createElement('span');
  keyEl.className = 'arc-interact__key';
  const textEl = doc.createElement('span');
  textEl.className = 'arc-interact__text';
  el.append(keyEl, textEl);
  root.append(el);
  let current: { key: string; text: string } | null = null;
  return {
    element: el,
    show(key, text) {
      if (current && current.key === key && current.text === text) return;
      current = { key, text };
      keyEl.textContent = key;
      textEl.textContent = text;
      el.dataset['shown'] = '1';
    },
    hide() {
      if (!current) return;
      current = null;
      el.dataset['shown'] = '0';
    },
    shown: () => (current ? { ...current } : null),
    dispose() {
      el.remove();
      current = null;
    },
  };
}
