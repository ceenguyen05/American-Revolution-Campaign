/**
 * Loading-screen facts, DOM free (UI-06). The facts are shown one at a time, with no repeat until
 * the whole list has been used. The order is a shuffle seeded with a fixed number, so it is the
 * same on every machine and in every test; a cursor, kept in `localStorage`, carries the position
 * from one loading screen to the next so a player sees a different fact each time. No
 * `Math.random` anywhere.
 */
import type { Fact } from './front-types';

export const FACT_ORDER_SEED = 1775;
export const FACT_CURSOR_KEY = 'american-revolution-campaign:fact-cursor';

/** mulberry32: a small seeded generator. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The fixed shuffle of the facts (Fisher-Yates over the seeded generator). Never mutates `facts`. */
export function factOrder(facts: readonly Fact[], seed = FACT_ORDER_SEED): Fact[] {
  const out = [...facts];
  const next = seeded(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** The fact at a cursor position (wraps; any integer is fine). */
export function factAt(ordered: readonly Fact[], cursor: number): Fact | null {
  if (ordered.length === 0) return null;
  const n = ordered.length;
  return ordered[((Math.trunc(cursor) % n) + n) % n] ?? null;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

const defaultStorage = (): StorageLike | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

/** Where the next loading screen starts. Storage errors never throw: the cursor then starts at 0. */
export interface FactCursor {
  read(): number;
  write(value: number): void;
}

export function createFactCursor(storage: StorageLike | null = defaultStorage()): FactCursor {
  let memory = 0;
  return {
    read() {
      try {
        const v = Number(storage?.getItem(FACT_CURSOR_KEY));
        return Number.isFinite(v) && v >= 0 ? Math.trunc(v) : memory;
      } catch {
        return memory;
      }
    },
    write(value) {
      memory = value;
      try {
        storage?.setItem(FACT_CURSOR_KEY, String(value));
      } catch {
        // Kept in memory for the session.
      }
    },
  };
}

/**
 * A walk through the shuffled facts. `current()` is on screen now; `advance()` moves to the next.
 * The cursor is saved as the position of the fact AFTER the one shown, so the next loading screen
 * starts with a fact the player has not just read.
 */
export function createFactWalk(
  facts: readonly Fact[],
  cursor: FactCursor,
): { current(): Fact | null; advance(): Fact | null } {
  const ordered = factOrder(facts);
  const n = Math.max(1, ordered.length);
  let at = cursor.read() % n;
  const save = (): void => cursor.write((at + 1) % n);
  save();
  return {
    current: () => factAt(ordered, at),
    advance() {
      at = (at + 1) % n;
      save();
      return factAt(ordered, at);
    },
  };
}
