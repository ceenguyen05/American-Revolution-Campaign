/**
 * Title card and toast timing, DOM free (UI-01; ADR 0012 S-32). Cards queue: a second
 * `showCard` while one is up starts when the first has gone.
 */
import type { CardKind, CardOptions } from '../../missions/runtime-api';
import type { CardDef } from '../../missions/schema';

export const SCRIPTED_CARD_DEFAULT_SECONDS = 4;
export const SCRIPTED_CARD_MIN_SECONDS = 1;
/** Schema limit for `showCard.seconds` (ADR 0012 S-32). */
export const SCRIPTED_CARD_MAX_SECONDS = 10;
/** Stage and segment cards use the UI's own length. */
export const STAGE_CARD_SECONDS = 4.5;
export const SEGMENT_CARD_SECONDS = 4;
export const CARD_FADE_IN_MS = 600;
export const CARD_FADE_OUT_MS = 700;
export const TOAST_MS = 3400;

export interface CardPlan {
  totalMs: number;
  fadeInMs: number;
  fadeOutMs: number;
}

/** Whole-card length including both fades. */
export function cardPlan(kind: CardKind, options?: CardOptions): CardPlan {
  let seconds: number;
  if (kind === 'scripted') {
    const s = options?.seconds;
    seconds =
      s !== undefined && Number.isFinite(s)
        ? Math.min(SCRIPTED_CARD_MAX_SECONDS, Math.max(SCRIPTED_CARD_MIN_SECONDS, s))
        : SCRIPTED_CARD_DEFAULT_SECONDS;
  } else {
    seconds = kind === 'stage' ? STAGE_CARD_SECONDS : SEGMENT_CARD_SECONDS;
  }
  const totalMs = Math.round(seconds * 1000);
  // Short cards give each fade at most 40 percent of their length.
  const cap = Math.round(totalMs * 0.4);
  return {
    totalMs,
    fadeInMs: Math.min(CARD_FADE_IN_MS, cap),
    fadeOutMs: Math.min(CARD_FADE_OUT_MS, cap),
  };
}

export type CardPhase = 'in' | 'hold' | 'out';

export interface ActiveCard {
  card: CardDef;
  kind: CardKind;
  text: string | undefined;
  plan: CardPlan;
  phase: CardPhase;
  /** Bumps for each new card so the renderer can tell one from the next. */
  serial: number;
}

interface Item {
  card: CardDef;
  kind: CardKind;
  text: string | undefined;
  plan: CardPlan;
  serial: number;
  elapsedMs: number;
  onDone: () => void;
}

export class CardQueue {
  private queue: Item[] = [];
  private serial = 0;

  show(card: CardDef, kind: CardKind, options: CardOptions | undefined, onDone: () => void): void {
    this.queue.push({
      card,
      kind,
      text: options?.text,
      plan: cardPlan(kind, options),
      serial: ++this.serial,
      elapsedMs: 0,
      onDone,
    });
  }

  get busy(): boolean {
    return this.queue.length > 0;
  }

  tick(dtMs: number): void {
    if (!(dtMs > 0)) return;
    // Time left over after a card ends carries into the next one, so a long frame cannot
    // stretch a chain of cards.
    let left = dtMs;
    while (this.queue.length > 0 && left > 0) {
      const head = this.queue[0] as Item;
      const room = head.plan.totalMs - head.elapsedMs;
      if (left < room) {
        head.elapsedMs += left;
        return;
      }
      left -= room;
      this.queue.shift();
      head.onDone();
    }
  }

  current(): ActiveCard | null {
    const head = this.queue[0];
    if (!head) return null;
    const { fadeInMs, fadeOutMs, totalMs } = head.plan;
    const phase: CardPhase =
      head.elapsedMs < fadeInMs ? 'in' : head.elapsedMs >= totalMs - fadeOutMs ? 'out' : 'hold';
    return {
      card: head.card,
      kind: head.kind,
      text: head.text,
      plan: head.plan,
      phase,
      serial: head.serial,
    };
  }

  /** Drops every card and finishes each so no promise hangs. */
  clear(): void {
    const all = this.queue;
    this.queue = [];
    for (const i of all) i.onDone();
  }
}

/** Checkpoint toast: the latest label wins and stays for `TOAST_MS`. */
export class ToastTimer {
  private left = 0;
  private current: string | null = null;
  /** Bumps on every `show`, so repeated labels still restart the animation. */
  serial = 0;

  show(label: string): void {
    this.current = label;
    this.left = TOAST_MS;
    this.serial++;
  }

  tick(dtMs: number): void {
    if (this.current === null || !(dtMs > 0)) return;
    this.left -= dtMs;
    if (this.left <= 0) this.current = null;
  }

  get label(): string | null {
    return this.current;
  }

  get busy(): boolean {
    return this.current !== null;
  }
}
