/**
 * Mission loading screen (UI-06): the mission's title over a dark ground, with one fact from the
 * research at a time. The facts rotate through a fixed seeded order (`facts-model.ts`), so a test
 * sees the same fact on a fresh profile and a player sees a different one each time. It is a lazy
 * chunk of its own, with the fact list in a second lazy chunk (`virtual:arc-facts`).
 *
 * `src/app/main-app.ts` shows it around `bootMission`; `finish()` removes it once the mission is
 * running. It imports no audio, gameplay or renderer (ADR 0005 s7).
 */
import { createFactCursor, createFactWalk, type FactCursor } from './facts-model';
import type { Fact } from './front-types';
import './front.css';

export interface LoadingOptions {
  doc?: Document;
  mission: { title: string; dateLabel?: string; place?: string };
  /** How often the fact changes (ms). Default 8000. */
  intervalMs?: number;
  /** Playtest switch (`?loadingHold=ms`): the screen stays at least this long. Default 0. */
  holdMs?: number;
  /** Test seams: a fact list and a cursor store. */
  facts?: readonly Fact[];
  cursor?: FactCursor;
}

export interface LoadingHandle {
  readonly element: HTMLElement;
  /** Id of the fact on screen, or null when there is none. */
  factId(): string | null;
  /** Changes the line under the title (default "Loading"); an empty string puts "Loading" back. */
  setStatus(text: string): void;
  /** Removes the screen (after the hold time, if any). Safe to call twice. */
  finish(): Promise<void>;
}

const make = <K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] => {
  const el = doc.createElement(tag);
  el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
};

const loadFacts = async (): Promise<Fact[]> => {
  try {
    return (await import('virtual:arc-facts')).default;
  } catch {
    return [];
  }
};

export async function showLoadingScreen(options: LoadingOptions): Promise<LoadingHandle> {
  const doc = options.doc ?? document;
  const win = doc.defaultView ?? window;
  const shownAt = Date.now();

  const element = make(doc, 'div', 'arc-loading');
  element.dataset['testid'] = 'loading';
  element.setAttribute('role', 'status');
  element.setAttribute('aria-label', `Loading ${options.mission.title}`);
  const inner = make(doc, 'div', 'arc-loading__inner');
  const meta = [options.mission.dateLabel, options.mission.place].filter(Boolean).join('. ');
  inner.append(make(doc, 'h1', 'arc-loading__title', options.mission.title));
  if (meta) inner.append(make(doc, 'p', 'arc-loading__meta', meta));
  const status = make(doc, 'p', 'arc-loading__status', 'Loading');
  status.dataset['testid'] = 'loading-status';
  inner.append(status);
  const factBox = make(doc, 'div', 'arc-loading__fact');
  factBox.dataset['testid'] = 'loading-fact-box';
  factBox.hidden = true;
  const factText = make(doc, 'p', 'arc-loading__fact-text');
  factText.dataset['testid'] = 'loading-fact';
  factBox.append(make(doc, 'span', 'arc-loading__fact-label', 'From the record'), factText);
  inner.append(factBox);
  element.append(inner);
  doc.body.append(element);

  const facts = options.facts ?? (await loadFacts());
  const walk = createFactWalk(facts, options.cursor ?? createFactCursor());
  let shown: Fact | null = null;
  const show = (f: Fact | null): void => {
    shown = f;
    factBox.hidden = f === null;
    factText.textContent = f?.text ?? '';
    if (f) factText.dataset['factId'] = f.id;
    else delete factText.dataset['factId'];
  };
  show(walk.current());

  const timer = win.setInterval(() => show(walk.advance()), options.intervalMs ?? 8000);
  let done: Promise<void> | null = null;

  return {
    element,
    factId: () => shown?.id ?? null,
    setStatus(text: string) {
      status.textContent = text.trim() === '' ? 'Loading' : text;
    },
    finish() {
      done ??= (async () => {
        const wait = (options.holdMs ?? 0) - (Date.now() - shownAt);
        if (wait > 0) await new Promise<void>((r) => win.setTimeout(r, wait));
        win.clearInterval(timer);
        element.remove();
      })();
      return done;
    },
  };
}
