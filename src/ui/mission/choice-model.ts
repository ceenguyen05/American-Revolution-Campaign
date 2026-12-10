/**
 * Choice card logic, DOM free (UI-01). One controller per open card: it counts the
 * bullet-time timer down in real time, maps keys 1 to 4 to options, and resolves exactly
 * once (an option id, or null when the timer runs out).
 */
import type { ChoiceNodeDef, ChoiceTone } from '../../missions/schema';

/** Number keys offered for options. The schema allows 2 to 4 options per node. */
export const MAX_CHOICE_KEYS = 4;
/** The bar turns urgent when this fraction of the timer is left. */
export const URGENT_FRACTION = 0.25;

export interface ChoiceViewOption {
  /** 0-based position; its key is `index + 1`. */
  index: number;
  id: string;
  label: string;
  detail?: string;
  tone: ChoiceTone;
}

const TONE_TAGS: Record<ChoiceTone, string> = {
  heroic: 'Bold',
  neutral: 'Measured',
  dark: 'Ruthless',
};

export function choiceToneTag(tone: ChoiceTone): string {
  return TONE_TAGS[tone];
}

/**
 * Option index for a key press, or null. Accepts `code` (`Digit2`, `Numpad2`) or a plain
 * `key` (`2`), so number rows and keypads both work.
 */
export function choiceIndexForKey(
  key: { code?: string; key?: string },
  optionCount: number,
): number | null {
  const m = /^(?:Digit|Numpad)([1-9])$/.exec(key.code ?? '') ?? /^([1-9])$/.exec(key.key ?? '');
  if (!m) return null;
  const index = Number(m[1]) - 1;
  return index < Math.min(optionCount, MAX_CHOICE_KEYS) ? index : null;
}

export class ChoiceController {
  readonly nodeId: string;
  readonly prompt: string;
  readonly speaker: string | undefined;
  readonly options: readonly ChoiceViewOption[];
  /** Full timer length in ms, or null when the card has no timer. */
  readonly totalMs: number | null;
  private left: number | null;
  private done = false;

  constructor(
    node: ChoiceNodeDef,
    timerSeconds: number | null,
    private readonly onResolve: (option: string | null) => void,
  ) {
    this.nodeId = node.id;
    this.prompt = node.prompt;
    this.speaker = node.speaker;
    this.options = node.options.map((o, index) => {
      const v: ChoiceViewOption = { index, id: o.id, label: o.label, tone: o.tone };
      if (o.detail !== undefined) v.detail = o.detail;
      return v;
    });
    // A zero or negative timer is the same as none; the runtime never sends one.
    this.totalMs =
      timerSeconds !== null && Number.isFinite(timerSeconds) && timerSeconds > 0
        ? timerSeconds * 1000
        : null;
    this.left = this.totalMs;
  }

  get resolved(): boolean {
    return this.done;
  }

  /** Whole seconds left, rounded up, or null without a timer. */
  get secondsLeft(): number | null {
    return this.left === null ? null : Math.max(0, Math.ceil(this.left / 1000));
  }

  /** 1 at the start, 0 at the end, or null without a timer. */
  get fraction(): number | null {
    if (this.left === null || this.totalMs === null) return null;
    return Math.max(0, Math.min(1, this.left / this.totalMs));
  }

  get urgent(): boolean {
    const f = this.fraction;
    return f !== null && f <= URGENT_FRACTION;
  }

  /** Real-time step. Hesitates when the timer reaches zero. */
  tick(dtMs: number): void {
    if (this.done || this.left === null || !(dtMs > 0)) return;
    this.left -= dtMs;
    if (this.left <= 0) {
      this.left = 0;
      this.finish(null);
    }
  }

  pickIndex(index: number): boolean {
    const o = this.options[index];
    if (!o || index >= MAX_CHOICE_KEYS) return false;
    return this.finish(o.id);
  }

  /** An option id, or null to hesitate. False if the id is unknown or the card is resolved. */
  pickId(id: string | null): boolean {
    if (id === null) return this.finish(null);
    if (!this.options.some((o) => o.id === id)) return false;
    return this.finish(id);
  }

  /** Dismisses the card without a result (`MissionUi.closeChoice`). */
  close(): void {
    this.done = true;
  }

  private finish(option: string | null): boolean {
    if (this.done) return false;
    this.done = true;
    this.onResolve(option);
    return true;
  }
}
