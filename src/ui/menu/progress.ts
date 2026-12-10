/**
 * Progress store for the mission select. Interim, until UI-03 wires the SaveStore: progress is
 * kept in memory, and `createSessionProgress` also keeps it in `sessionStorage` so that a page
 * reload (the main build starts a mission by reloading) keeps what the player has finished in
 * this tab. Closing the tab forgets it. Both implement `ProgressSource`; UI-03 adds a third that
 * reads and writes `CampaignSave.missions`.
 */
import {
  EMPTY_PROGRESS,
  recordRun,
  type ProgressEntry,
  type ProgressSnapshot,
  type RunSummary,
} from './select-model';

export interface ProgressSource {
  get(): ProgressSnapshot;
  record(run: RunSummary): void;
  /** Called after every change; returns the remover. */
  onChange(listener: () => void): () => void;
  /** Forgets everything. */
  clear(): void;
}

/** Narrow view of `Storage`, so tests can pass a fake. */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const KEY = 'arc.progress.v1';

export function createMemoryProgress(initial: ProgressSnapshot = EMPTY_PROGRESS): ProgressSource {
  let snapshot = initial;
  const listeners = new Set<() => void>();
  const set = (next: ProgressSnapshot): void => {
    snapshot = next;
    for (const l of [...listeners]) l();
  };
  return {
    get: () => snapshot,
    record: (run) => set(recordRun(snapshot, run)),
    onChange(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    clear: () => set(EMPTY_PROGRESS),
  };
}

function parse(text: string | null): ProgressSnapshot {
  if (!text) return EMPTY_PROGRESS;
  try {
    const raw = JSON.parse(text) as { missions?: Record<string, Partial<ProgressEntry>> };
    const missions: Record<string, ProgressEntry> = {};
    for (const [id, e] of Object.entries(raw.missions ?? {})) {
      if (!e || typeof e !== 'object') continue;
      const grade = e.bestGrade;
      missions[id] = {
        completed: e.completed === true,
        outcomesDiscovered: Array.isArray(e.outcomesDiscovered)
          ? e.outcomesDiscovered.filter((o): o is string => typeof o === 'string')
          : [],
        ...(grade === 'S' || grade === 'A' || grade === 'B' || grade === 'C' || grade === 'D'
          ? { bestGrade: grade }
          : {}),
      };
    }
    return { missions };
  } catch {
    return EMPTY_PROGRESS;
  }
}

/** Memory progress mirrored into a storage (default `sessionStorage`; none, so memory only, if absent). */
export function createSessionProgress(
  storage: KeyValueStorage | null = typeof sessionStorage === 'undefined' ? null : sessionStorage,
): ProgressSource {
  let initial = EMPTY_PROGRESS;
  try {
    initial = parse(storage?.getItem(KEY) ?? null);
  } catch {
    // Storage blocked: stay in memory.
  }
  const inner = createMemoryProgress(initial);
  const save = (): void => {
    try {
      if (!storage) return;
      const snap = inner.get();
      if (Object.keys(snap.missions).length === 0) storage.removeItem(KEY);
      else storage.setItem(KEY, JSON.stringify(snap));
    } catch {
      // Storage full or blocked: progress stays in memory for this page.
    }
  };
  inner.onChange(save);
  return inner;
}
