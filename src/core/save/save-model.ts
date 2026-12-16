/**
 * Save model (UI-03). Pure: no storage, no DOM. Parsing is forgiving by design: anything that
 * does not look right reads as "no save" (fresh profile, no in-progress record), so a corrupt or
 * old save can never crash the title. Updates are immutable.
 */
import type { CheckpointData } from '../../missions/runtime-api';
import type { Grade } from '../../missions/schema';
import {
  CAMPAIGN_SAVE_VERSION,
  IN_PROGRESS_VERSION,
  type CampaignSave,
  type InProgressRecord,
  type MissionProgress,
} from './save-store';

const GRADES: readonly Grade[] = ['S', 'A', 'B', 'C', 'D'];

export const newCampaignSave = (): CampaignSave => ({
  version: CAMPAIGN_SAVE_VERSION,
  unlockedOrder: 1,
  missions: {},
  sexPick: {},
});

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isGrade = (v: unknown): v is Grade => GRADES.includes(v as Grade);
const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : [];
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Better of two grades (S is best). */
export function betterGrade(a: Grade | undefined, b: Grade | undefined): Grade | undefined {
  if (!a) return b;
  if (!b) return a;
  return GRADES.indexOf(a) <= GRADES.indexOf(b) ? a : b;
}

function parseMission(id: string, raw: unknown): MissionProgress | null {
  if (!isObject(raw)) return null;
  const out: MissionProgress = {
    missionId: id,
    completed: raw['completed'] === true,
    outcomesDiscovered: strings(raw['outcomesDiscovered']),
    choicesDiscovered: strings(raw['choicesDiscovered']),
    plays: finite(raw['plays']) && raw['plays'] >= 0 ? Math.floor(raw['plays']) : 0,
  };
  if (isGrade(raw['bestGrade'])) out.bestGrade = raw['bestGrade'];
  if (finite(raw['bestScore'])) out.bestScore = raw['bestScore'];
  if (typeof raw['lastPlayedIso'] === 'string') out.lastPlayedIso = raw['lastPlayedIso'];
  return out;
}

/**
 * Reads a stored campaign save. Version 1 (and version 2) records are read field by field; a
 * missing field takes its fresh value, an unreadable record is a fresh profile. Always returns a
 * current-version save.
 */
export function parseCampaign(raw: unknown): CampaignSave {
  const out = newCampaignSave();
  if (!isObject(raw)) return out;
  if (finite(raw['unlockedOrder']) && raw['unlockedOrder'] >= 1) {
    out.unlockedOrder = Math.floor(raw['unlockedOrder']);
  }
  if (typeof raw['lastMissionId'] === 'string') out.lastMissionId = raw['lastMissionId'];
  if (isObject(raw['missions'])) {
    for (const [id, entry] of Object.entries(raw['missions'])) {
      const m = parseMission(id, entry);
      if (m) out.missions[id] = m;
    }
  }
  if (isObject(raw['sexPick'])) {
    for (const [id, v] of Object.entries(raw['sexPick'])) {
      if (v === 'male' || v === 'female') out.sexPick[id] = v;
    }
  }
  return out;
}

const later = (a: string | undefined, b: string | undefined): string | undefined =>
  a === undefined || (b !== undefined && b > a) ? b : a;

/**
 * Two saves of one profile joined, for the case where the page could not read the stored save at
 * start, played on a fresh one in memory, and then reached the store again: `stored` is what was
 * on disk, `fresh` is what this page recorded. Nothing is lost from either side: runs are added,
 * discoveries joined, the best grade and score kept, the unlock mark is the higher one.
 */
export function mergeCampaigns(stored: CampaignSave, fresh: CampaignSave): CampaignSave {
  const missions: Record<string, MissionProgress> = { ...stored.missions };
  for (const [id, f] of Object.entries(fresh.missions)) {
    const s = missions[id];
    if (!s) {
      missions[id] = f;
      continue;
    }
    const bestGrade = betterGrade(s.bestGrade, f.bestGrade);
    const bestScore =
      s.bestScore === undefined || (f.bestScore !== undefined && f.bestScore > s.bestScore)
        ? f.bestScore
        : s.bestScore;
    const lastPlayedIso = later(s.lastPlayedIso, f.lastPlayedIso);
    missions[id] = {
      missionId: id,
      completed: s.completed || f.completed,
      outcomesDiscovered: union(s.outcomesDiscovered, f.outcomesDiscovered),
      choicesDiscovered: union(s.choicesDiscovered, f.choicesDiscovered),
      plays: s.plays + f.plays,
      ...(bestGrade ? { bestGrade } : {}),
      ...(bestScore !== undefined ? { bestScore } : {}),
      ...(lastPlayedIso !== undefined ? { lastPlayedIso } : {}),
    };
  }
  const lastMissionId = fresh.lastMissionId ?? stored.lastMissionId;
  return {
    version: CAMPAIGN_SAVE_VERSION,
    unlockedOrder: Math.max(stored.unlockedOrder, fresh.unlockedOrder),
    ...(lastMissionId !== undefined ? { lastMissionId } : {}),
    missions,
    sexPick: { ...stored.sexPick, ...fresh.sexPick },
  };
}

/** True for the browser's "storage is full" error, whatever its engine calls it. */
export function isQuotaError(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const e = err as { name?: unknown; code?: unknown };
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014
  );
}

/**
 * Migrates the interim progress (`arc.progress.v1` in sessionStorage, UI-02a): its missions
 * carry `completed`, `outcomesDiscovered` and `bestGrade`. Returns null if there is nothing usable.
 */
export function campaignFromLegacy(text: string | null): CampaignSave | null {
  if (!text) return null;
  try {
    const raw: unknown = JSON.parse(text);
    if (!isObject(raw) || !isObject(raw['missions'])) return null;
    const save = parseCampaign({ missions: raw['missions'] });
    return Object.keys(save.missions).length > 0 ? save : null;
  } catch {
    return null;
  }
}

/** What the progress screens need of one finished run. */
export interface RunRecord {
  missionId: string;
  /** Campaign order of the mission, to move `unlockedOrder` on a pass. */
  order?: number;
  outcome: string;
  kind: 'pass' | 'fail' | 'whatif';
  grade?: Grade | null;
  score?: number | null;
  /** "nodeId:optionId" pairs from `MissionResult.choicesDiscovered`. */
  choicesDiscovered?: readonly string[];
}

const union = (a: readonly string[], b: readonly string[]): string[] => [...new Set([...a, ...b])];

/** The save after one finished run. Never mutates `before`. */
export function applyRun(before: CampaignSave, run: RunRecord, nowIso: string): CampaignSave {
  const old = before.missions[run.missionId];
  const bestGrade = betterGrade(old?.bestGrade, run.grade ?? undefined);
  const score = run.score ?? undefined;
  const bestScore =
    score !== undefined && (old?.bestScore === undefined || score > old.bestScore)
      ? score
      : old?.bestScore;
  const entry: MissionProgress = {
    missionId: run.missionId,
    completed: (old?.completed ?? false) || run.kind === 'pass',
    outcomesDiscovered: union(old?.outcomesDiscovered ?? [], [run.outcome]),
    choicesDiscovered: union(old?.choicesDiscovered ?? [], run.choicesDiscovered ?? []),
    plays: (old?.plays ?? 0) + 1,
    lastPlayedIso: nowIso,
    ...(bestGrade ? { bestGrade } : {}),
    ...(bestScore !== undefined ? { bestScore } : {}),
  };
  const unlockedOrder =
    run.kind === 'pass' && run.order !== undefined
      ? Math.max(before.unlockedOrder, run.order + 1)
      : before.unlockedOrder;
  return {
    ...before,
    unlockedOrder,
    lastMissionId: run.missionId,
    missions: { ...before.missions, [run.missionId]: entry },
  };
}

/**
 * The save with the player's body pick written for each mission id given (the missions whose role
 * is `sex: 'choice'`). Other picks stay. Never mutates `before`.
 */
export function withSexPick(
  before: CampaignSave,
  missionIds: readonly string[],
  sex: 'male' | 'female',
): CampaignSave {
  const sexPick = { ...before.sexPick };
  for (const id of missionIds) sexPick[id] = sex;
  return { ...before, sexPick };
}

/** Whether a stored value is a checkpoint `MissionRuntime.restore` can take without throwing. */
export function isCheckpointData(v: unknown): v is CheckpointData {
  if (!isObject(v) || typeof v['checkpointId'] !== 'string') return false;
  const rt = v['runtime'];
  const world = v['world'];
  if (!isObject(rt) || !isObject(world)) return false;
  if (typeof rt['missionId'] !== 'string' || !finite(rt['elapsedSeconds'])) return false;
  for (const k of ['flags', 'objectives', 'choices', 'timers', 'stats', 'facts', 'script']) {
    if (!isObject(rt[k])) return false;
  }
  for (const k of ['firedTriggers', 'markers', 'repeatLatched']) {
    if (!Array.isArray(rt[k])) return false;
  }
  if (typeof rt['stage'] !== 'string' || typeof rt['segment'] !== 'string') return false;
  if (!finite(rt['alertness'])) return false;
  const facts = rt['facts'] as Record<string, unknown>;
  if (!isObject(facts['zones']) || !isObject(facts['groupStrength'])) return false;
  for (const k of ['deadActors', 'interacted', 'dialoguesDone']) {
    if (!Array.isArray(facts[k])) return false;
  }
  const script = rt['script'] as Record<string, unknown>;
  if (!Array.isArray(script['threads']) || !Array.isArray(script['choiceQueue'])) return false;
  if (!Array.isArray(script['dialogues'])) return false;
  return isObject(world['player']) && isObject(world['systems']);
}

/** Reads a stored in-progress record; null when absent, malformed or from another format. */
export function parseInProgress(raw: unknown): InProgressRecord | null {
  if (!isObject(raw) || raw['version'] !== IN_PROGRESS_VERSION) return null;
  const { missionId, checkpointId, checkpoint, savedIso } = raw;
  if (typeof missionId !== 'string' || typeof checkpointId !== 'string') return null;
  if (!isCheckpointData(checkpoint)) return null;
  if (checkpoint.runtime.missionId !== missionId || checkpoint.checkpointId !== checkpointId) {
    return null;
  }
  return {
    version: IN_PROGRESS_VERSION,
    missionId,
    checkpointId,
    choices: { ...checkpoint.runtime.choices },
    savedIso: typeof savedIso === 'string' ? savedIso : '',
    checkpoint,
  };
}

/** The record for a checkpoint the mission just took (a copy, safe to keep). */
export function inProgressFrom(cp: CheckpointData, nowIso: string): InProgressRecord {
  const checkpoint = structuredClone(cp);
  return {
    version: IN_PROGRESS_VERSION,
    missionId: checkpoint.runtime.missionId,
    checkpointId: checkpoint.checkpointId,
    choices: { ...checkpoint.runtime.choices },
    savedIso: nowIso,
    checkpoint,
  };
}

/** What Continue on the title does (ADR 0016 D-32). */
export type ContinueTarget =
  /** Restore the mission at its last checkpoint, with its choices. */
  | { kind: 'resume'; missionId: string; checkpointId: string }
  /** No mission in progress: open the next unlocked mission (the select model's `next`). */
  | { kind: 'open'; missionId: string };

export interface ContinueInput {
  /** The in-progress record's mission and checkpoint, if there is one. */
  inProgress: { missionId: string; checkpointId: string } | null;
  /** True when that mission still has data and is unlocked (a stale record cannot be resumed). */
  resumable: boolean;
  /** The select model's next mission: first playable not yet finished, else the last playable. */
  nextMissionId: string | null;
}

/**
 * Continue's target, or null when there is nothing to continue (the caller then opens the
 * mission select). A resumable in-progress record wins; otherwise the next unlocked mission.
 */
export function continueTarget(input: ContinueInput): ContinueTarget | null {
  if (input.inProgress && input.resumable) {
    return {
      kind: 'resume',
      missionId: input.inProgress.missionId,
      checkpointId: input.inProgress.checkpointId,
    };
  }
  return input.nextMissionId ? { kind: 'open', missionId: input.nextMissionId } : null;
}

/** True when a save of any kind exists: the Continue entry shows only then. */
export const hasSave = (save: CampaignSave, inProgress: InProgressRecord | null): boolean =>
  inProgress !== null || Object.keys(save.missions).length > 0;
