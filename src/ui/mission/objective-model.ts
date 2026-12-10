/**
 * Objective tracker state, DOM free (UI-01). Primary objectives list first, optional ones
 * after, each group in the order the runtime first showed them. Finished objectives stay
 * visible for a while (complete shorter than failed) and then drop off the list.
 */
import type { ObjectiveState } from '../../missions/schema';

export const COMPLETE_LINGER_MS = 7000;
export const FAILED_LINGER_MS = 12000;

export interface ObjectiveEntry {
  id: string;
  text: string;
  state: Exclude<ObjectiveState, 'hidden'>;
  optional: boolean;
  /** Bumps whenever the entry changes, so the renderer can pulse it. */
  revision: number;
}

interface Row extends ObjectiveEntry {
  order: number;
  leftMs: number | null;
}

export class ObjectiveBoard {
  private rows = new Map<string, Row>();
  private order = 0;
  private revisionCounter = 0;
  /** Bumps when the visible list changes (a row appears, changes or goes). */
  version = 0;

  set(id: string, text: string, state: ObjectiveState, optional: boolean): void {
    if (state === 'hidden') {
      if (this.rows.delete(id)) this.version++;
      return;
    }
    const prev = this.rows.get(id);
    const leftMs =
      state === 'complete' ? COMPLETE_LINGER_MS : state === 'failed' ? FAILED_LINGER_MS : null;
    if (prev && prev.text === text && prev.state === state && prev.optional === optional) return;
    this.rows.set(id, {
      id,
      text,
      state,
      optional,
      revision: ++this.revisionCounter,
      order: prev?.order ?? this.order++,
      leftMs,
    });
    this.version++;
  }

  /** True while a finished row is counting down. */
  get busy(): boolean {
    for (const r of this.rows.values()) if (r.leftMs !== null) return true;
    return false;
  }

  tick(dtMs: number): void {
    if (!(dtMs > 0)) return;
    for (const [id, r] of this.rows) {
      if (r.leftMs === null) continue;
      r.leftMs -= dtMs;
      if (r.leftMs <= 0) {
        this.rows.delete(id);
        this.version++;
      }
    }
  }

  entries(): ObjectiveEntry[] {
    const rows = [...this.rows.values()].sort(
      (a, b) => Number(a.optional) - Number(b.optional) || a.order - b.order,
    );
    return rows.map(({ id, text, state, optional, revision }) => ({
      id,
      text,
      state,
      optional,
      revision,
    }));
  }

  clear(): void {
    if (this.rows.size === 0) return;
    this.rows.clear();
    this.version++;
  }
}
