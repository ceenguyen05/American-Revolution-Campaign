import type { Grade } from '../../missions/schema';
import type { CheckpointData } from '../../missions/runtime-api';

/** Per-mission progress kept across runs (mission select + branch tracker). */
export interface MissionProgress {
  missionId: string;
  completed: boolean;
  bestGrade?: Grade;
  bestScore?: number;
  /** Outcome ids reached at least once ("2 of 5 outcomes discovered"). */
  outcomesDiscovered: string[];
  /** "nodeId:optionId" (or "nodeId:hesitate") pairs seen at least once. */
  choicesDiscovered: string[];
  plays: number;
  lastPlayedIso?: string;
}

/** Current campaign save format. Version 1 had the same shape; it was never written to disk. */
export const CAMPAIGN_SAVE_VERSION = 2;

export interface CampaignSave {
  version: typeof CAMPAIGN_SAVE_VERSION;
  /** Highest unlocked campaign order (finishing N unlocks N+1). */
  unlockedOrder: number;
  lastMissionId?: string;
  missions: Record<string, MissionProgress>;
  /** Player's male/female pick per mission where the role allows it. */
  sexPick: Record<string, 'male' | 'female'>;
}

/**
 * Why a write failed: the browser's storage is full (`quota`), or anything else (`failed`: blocked
 * storage, a private window, a closed database). The game keeps going from memory either way.
 */
export type SaveProblem = 'quota' | 'failed';

/** How writing is going, for the title's one-line warning and for tests. */
export interface SaveHealth {
  /** The cause of the latest failed write, or null when the latest write worked (or none yet). */
  problem: SaveProblem | null;
  /** Writes that failed since the page opened. */
  failedWrites: number;
}

/** The in-progress record version. */
export const IN_PROGRESS_VERSION = 1;

/**
 * The mission the player left partway (ADR 0016 D-32). There is at most one. It holds the last
 * checkpoint the mission took; Continue on the title restores it. It is written at each
 * checkpoint and cleared when the mission ends (any outcome) or the player restarts it.
 */
export interface InProgressRecord {
  version: typeof IN_PROGRESS_VERSION;
  missionId: string;
  checkpointId: string;
  /** Choices made up to the checkpoint: node id -> option id, or null for hesitate. */
  choices: Record<string, string | null>;
  savedIso: string;
  /** Everything `MissionRuntime.restore` needs: runtime state and the world snapshot. */
  checkpoint: CheckpointData;
}

/**
 * Storage boundary. The first implementation is IndexedDB (offline, local); a cloud-sync
 * implementation can be added later behind the same interface. Loads never throw on bad data:
 * a corrupt or unreadable record reads as `null` (the caller starts fresh). Settings are not
 * here: they apply before any save is loaded and live in localStorage (src/ui/settings).
 */
export interface SaveStore {
  /** Which backend answers: 'indexeddb', or 'memory' when the browser has none. */
  readonly kind: 'indexeddb' | 'memory';
  loadCampaign(): Promise<CampaignSave | null>;
  saveCampaign(save: CampaignSave): Promise<void>;
  loadInProgress(): Promise<InProgressRecord | null>;
  saveInProgress(record: InProgressRecord): Promise<void>;
  clearInProgress(): Promise<void>;
  /** Wipes everything (Settings > Reset progress). */
  reset(): Promise<void>;
}
