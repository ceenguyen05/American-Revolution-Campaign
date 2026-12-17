/**
 * Mission select model (UI-02a, ADR 0014 D-28 and D-29). Pure: no DOM, no storage.
 *
 * Input is the campaign outline (all 24 missions), the missions whose data exists (the catalog)
 * and a progress snapshot. Output is the rows of the timeline, grouped by Act.
 *
 * Unlock rule (D-29): a mission is playable when its data exists and it is unlocked. A mission is
 * unlocked when it is the first mission with data, or when the closest earlier mission with data
 * has been finished (a pass), or when it has been finished itself. With all 24 released that reads
 * "finishing N unlocks N+1, from mission 1". "In production" comes only from the data being
 * absent, never from a fixed list.
 */
import type { Grade, MissionCatalogEntry } from '../../missions/schema';
import { hasHistoryNotes, type HistoryNotesLike } from '../history/history-model';
import { ACTS, GRADE_ORDER, type ActInfo, type ActNumber, type OutlineMission } from './outline';

/** What is known about one mission's past runs. */
export interface ProgressEntry {
  /** True once the mission has been passed. Finishing a mission is what unlocks the next. */
  completed: boolean;
  bestGrade?: Grade;
  /** Outcome ids reached at least once. */
  outcomesDiscovered: readonly string[];
  /** "nodeId:optionId" pairs seen at least once (the branch tracker reads them later). */
  choicesDiscovered?: readonly string[];
  bestScore?: number;
}

export interface ProgressSnapshot {
  missions: Readonly<Record<string, ProgressEntry>>;
}

/** What the title and select need of a finished run (a subset of `MissionResult`). */
export interface RunSummary {
  missionId: string;
  outcome: string;
  kind: 'pass' | 'fail' | 'whatif';
  grade?: Grade | null;
  /** Campaign order, so a save can move its unlock mark. */
  order?: number;
  score?: number | null;
  /** From `MissionResult.choicesDiscovered`. */
  choicesDiscovered?: readonly string[];
}

export const EMPTY_PROGRESS: ProgressSnapshot = { missions: {} };

/** The better of two grades (S is best). */
export function betterGrade(a: Grade | undefined, b: Grade | undefined): Grade | undefined {
  if (!a) return b;
  if (!b) return a;
  return GRADE_ORDER.indexOf(a) <= GRADE_ORDER.indexOf(b) ? a : b;
}

/** Returns the progress after one finished run. Never mutates `before`. */
export function recordRun(before: ProgressSnapshot, run: RunSummary): ProgressSnapshot {
  const old = before.missions[run.missionId];
  const outcomes = new Set(old?.outcomesDiscovered ?? []);
  outcomes.add(run.outcome);
  const bestGrade = betterGrade(old?.bestGrade, run.grade ?? undefined);
  const choices = new Set([...(old?.choicesDiscovered ?? []), ...(run.choicesDiscovered ?? [])]);
  const entry: ProgressEntry = {
    completed: (old?.completed ?? false) || run.kind === 'pass',
    outcomesDiscovered: [...outcomes],
    ...(bestGrade ? { bestGrade } : {}),
    ...(choices.size > 0 ? { choicesDiscovered: [...choices] } : {}),
  };
  return { missions: { ...before.missions, [run.missionId]: entry } };
}

export type RowState =
  /** No mission data yet: greyed out, cannot be started. */
  | 'in-production'
  /** Data exists but the mission before it is not finished. */
  | 'locked'
  /** Playable, never finished. */
  | 'available'
  /** Playable, finished at least once. */
  | 'finished';

export interface MissionRow {
  id: string;
  act: ActNumber;
  order: number;
  title: string;
  dateLabel: string;
  place: string;
  roleTitle: string;
  dataPresent: boolean;
  unlocked: boolean;
  /** Data present and unlocked. */
  playable: boolean;
  completed: boolean;
  state: RowState;
  /** Button label, or null when the row cannot be started. */
  action: 'Play' | 'Replay' | null;
  /** Status line for the row ("In production", "Finish The Midnight Ride to unlock", ...). */
  status: string;
  bestGrade: Grade | null;
  outcomesDiscovered: number;
  /** Total outcomes, known only once the data exists. */
  outcomeCount: number | null;
  /** "2 of 5 outcomes found", or "" when there is nothing to show yet. */
  outcomesLabel: string;
  /**
   * The mission has History Notes the player can open from the select (UI-05). False for "In
   * production" rows, for data with no notes text, and for locked rows: the notes say what a
   * mission dramatizes, which a player should not read before they can play it.
   */
  hasNotes: boolean;
}

export interface ActGroup extends ActInfo {
  rows: MissionRow[];
  /** Rows with data. */
  built: number;
}

export interface SelectModel {
  acts: ActGroup[];
  rows: MissionRow[];
  byId: ReadonlyMap<string, MissionRow>;
  /** The mission "Continue" starts: the first playable mission not yet finished, else the last playable. */
  next: MissionRow | null;
}

/** What the model reads of a mission that has data. */
export type CatalogInfo = Pick<
  MissionCatalogEntry,
  'id' | 'title' | 'dateLabel' | 'place' | 'roleTitle' | 'outcomeCount'
> & {
  /** The mission's History Notes, when the data has them (UI-05). */
  historyNotes?: HistoryNotesLike | null;
};

/** Catalog entries by id, from whatever mission data exists. */
export function catalogById(entries: readonly CatalogInfo[]): ReadonlyMap<string, CatalogInfo> {
  return new Map(entries.map((e) => [e.id, e]));
}

export function buildSelectModel(
  outline: readonly OutlineMission[],
  catalog: ReadonlyMap<string, CatalogInfo>,
  progress: ProgressSnapshot = EMPTY_PROGRESS,
): SelectModel {
  const sorted = [...outline].sort((a, b) => a.order - b.order);
  const rows: MissionRow[] = [];
  /** Closest earlier mission with data (the one that must be finished first). */
  let gate: MissionRow | null = null;
  for (const o of sorted) {
    const data = catalog.get(o.id);
    const prog = progress.missions[o.id];
    const dataPresent = data !== undefined;
    const completed = prog?.completed ?? false;
    // A mission already passed stays open, so a save from an earlier release (M10 passed before
    // M9 had data) never loses its replay.
    const unlocked = dataPresent && (gate === null || gate.completed || completed);
    const state: RowState = !dataPresent
      ? 'in-production'
      : !unlocked
        ? 'locked'
        : completed
          ? 'finished'
          : 'available';
    const outcomeCount = data?.outcomeCount ?? null;
    const found = prog?.outcomesDiscovered.length ?? 0;
    const row: MissionRow = {
      id: o.id,
      act: o.act,
      order: o.order,
      title: data?.title ?? o.title,
      dateLabel: data?.dateLabel ?? o.dateLabel,
      place: data?.place ?? o.place,
      roleTitle: data?.roleTitle ?? o.roleTitle,
      dataPresent,
      unlocked,
      playable: unlocked,
      completed,
      state,
      action: !unlocked ? null : completed ? 'Replay' : 'Play',
      status: '',
      bestGrade: prog?.bestGrade ?? null,
      outcomesDiscovered: found,
      outcomeCount,
      outcomesLabel:
        outcomeCount !== null && found > 0
          ? `${found} of ${outcomeCount} outcomes found`
          : outcomeCount !== null
            ? `${outcomeCount} outcomes to find`
            : '',
      hasNotes: unlocked && hasHistoryNotes(data?.historyNotes),
    };
    row.status =
      state === 'in-production'
        ? 'In production'
        : state === 'locked'
          ? `Finish ${gate?.title ?? 'the mission before it'} to unlock`
          : state === 'finished'
            ? 'Finished'
            : 'Ready';
    rows.push(row);
    if (dataPresent) gate = row;
  }

  const acts: ActGroup[] = ACTS.map((info) => {
    const inAct = rows.filter((r) => r.act === info.act);
    return { ...info, rows: inAct, built: inAct.filter((r) => r.dataPresent).length };
  });
  const playable = rows.filter((r) => r.playable);
  const next = playable.find((r) => !r.completed) ?? playable[playable.length - 1] ?? null;
  return { acts, rows, byId: new Map(rows.map((r) => [r.id, r])), next };
}

/** True when any mission has a recorded run (the Continue entry shows only then). */
export function hasAnyProgress(progress: ProgressSnapshot): boolean {
  return Object.keys(progress.missions).length > 0;
}
