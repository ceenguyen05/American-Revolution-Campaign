/**
 * Save service (UI-03): a synchronous view over a `SaveStore`. The campaign save and the
 * in-progress record are loaded once at start and kept in memory; every change updates memory at
 * once (the title and the mission select read it synchronously) and is written through to the
 * store in order, in the background. A store that fails never breaks play: the game keeps its
 * state in memory for the page and logs a warning.
 */
import { log } from '../log';
import {
  applyRun,
  campaignFromLegacy,
  inProgressFrom,
  isQuotaError,
  mergeCampaigns,
  newCampaignSave,
  withSexPick,
  type RunRecord,
} from './save-model';
import type { CampaignSave, InProgressRecord, SaveHealth, SaveStore } from './save-store';
import type { CheckpointData } from '../../missions/runtime-api';

/** Narrow view of `Storage`, so tests can pass a fake. */
export interface LegacyStorage {
  getItem(key: string): string | null;
  removeItem(key: string): void;
}

/** The interim progress key of UI-02a (sessionStorage); read once, then removed. */
export const LEGACY_PROGRESS_KEY = 'arc.progress.v1';

/** A load that takes longer than this is treated as a failed store (fresh profile). */
const LOAD_TIMEOUT_MS = 3000;

export interface SaveService {
  /** Loads both records (and migrates the interim progress). Never rejects. */
  load(): Promise<void>;
  campaign(): CampaignSave;
  inProgress(): InProgressRecord | null;
  /** Records a finished run (any outcome). */
  recordRun(run: RunRecord): void;
  /** Stores the player's body pick for each given mission (the `sex: 'choice'` roles). */
  setSexPick(missionIds: readonly string[], sex: 'male' | 'female'): void;
  /** Writes the in-progress record for a checkpoint the mission just took. */
  saveCheckpoint(cp: CheckpointData): void;
  /** Puts a record back (Retry after a fail re-saves the last checkpoint). */
  setInProgress(record: InProgressRecord): void;
  /** Mission ended or restarted: drops the in-progress record. */
  clearInProgress(): void;
  /** Forgets every save. */
  reset(): void;
  /** Called after every change; returns the remover. */
  onChange(listener: () => void): () => void;
  /** How writing is going: the latest failure's cause, and how many writes have failed. */
  health(): SaveHealth;
  /** Resolves once every queued write has been tried. */
  flush(): Promise<void>;
  readonly storeKind: SaveStore['kind'];
}

export interface SaveServiceOptions {
  store: SaveStore;
  /** Interim progress storage to migrate from (default none). */
  legacy?: LegacyStorage | null;
  now?: () => string;
}

export function createSaveService(options: SaveServiceOptions): SaveService {
  const { store } = options;
  const now = options.now ?? ((): string => new Date().toISOString());
  let campaign = newCampaignSave();
  let inProgress: InProgressRecord | null = null;
  const listeners = new Set<() => void>();
  let queue: Promise<void> = Promise.resolve();
  let health: SaveHealth = { problem: null, failedWrites: 0 };
  /** True when the stored campaign could not be read at start: the page plays on a fresh one. */
  let loadFailed = false;

  const notify = (): void => {
    for (const l of [...listeners]) l();
  };
  const setHealth = (next: SaveHealth): void => {
    if (next.problem === health.problem && next.failedWrites === health.failedWrites) return;
    health = next;
    notify();
  };
  /**
   * Runs a write after the earlier ones. A failure is logged and counted, never thrown: the game
   * goes on from memory and the title can say the progress is not being kept.
   */
  const enqueue = (what: string, job: () => Promise<void>): void => {
    queue = queue
      .then(job)
      .then(() => {
        if (health.problem !== null) setHealth({ ...health, problem: null });
      })
      .catch((err: unknown) => {
        log.warn(`save: ${what} failed`, err);
        setHealth({
          problem: isQuotaError(err) ? 'quota' : 'failed',
          failedWrites: health.failedWrites + 1,
        });
      });
  };
  /**
   * Writes the campaign as it is now. If the stored one could not be read at start, it is read
   * again first and joined with what this page recorded, so a store that was only slow or briefly
   * blocked at launch is not overwritten by a fresh profile.
   */
  const writeCampaign = async (): Promise<void> => {
    if (loadFailed) {
      const stored = await store.loadCampaign();
      if (stored) {
        campaign = mergeCampaigns(stored, campaign);
        notify();
      }
      loadFailed = false;
    }
    await store.saveCampaign(campaign);
  };
  const withTimeout = <T>(p: Promise<T>): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('save store timed out')), LOAD_TIMEOUT_MS);
      p.then(
        (v) => {
          clearTimeout(timer);
          resolve(v);
        },
        (e: unknown) => {
          clearTimeout(timer);
          reject(e instanceof Error ? e : new Error(String(e)));
        },
      );
    });

  const readLegacy = (): CampaignSave | null => {
    try {
      const text = options.legacy?.getItem(LEGACY_PROGRESS_KEY) ?? null;
      return campaignFromLegacy(text);
    } catch {
      return null;
    }
  };
  const dropLegacy = (): void => {
    try {
      options.legacy?.removeItem(LEGACY_PROGRESS_KEY);
    } catch {
      // Blocked storage: nothing to remove.
    }
  };

  return {
    async load(): Promise<void> {
      try {
        const [saved, record] = await withTimeout(
          Promise.all([store.loadCampaign(), store.loadInProgress()]),
        );
        inProgress = record;
        if (saved) {
          campaign = saved;
        } else {
          const migrated = readLegacy();
          if (migrated) {
            campaign = migrated;
            enqueue('migration', writeCampaign);
          }
        }
        dropLegacy();
      } catch (err) {
        log.warn('save: could not read the saved game, starting fresh', err);
        campaign = readLegacy() ?? newCampaignSave();
        inProgress = null;
        loadFailed = true;
      }
      notify();
    },
    campaign: () => campaign,
    inProgress: () => inProgress,
    recordRun(run) {
      campaign = applyRun(campaign, run, now());
      enqueue('progress', writeCampaign);
      notify();
    },
    setSexPick(missionIds, sex) {
      campaign = withSexPick(campaign, missionIds, sex);
      enqueue('character pick', writeCampaign);
      notify();
    },
    saveCheckpoint(cp) {
      const record = inProgressFrom(cp, now());
      inProgress = record;
      enqueue('checkpoint', () => store.saveInProgress(record));
      notify();
    },
    setInProgress(record) {
      inProgress = record;
      enqueue('checkpoint', () => store.saveInProgress(record));
      notify();
    },
    clearInProgress() {
      if (inProgress === null) return;
      inProgress = null;
      enqueue('clear', () => store.clearInProgress());
      notify();
    },
    reset() {
      campaign = newCampaignSave();
      inProgress = null;
      // The player asked to forget everything: nothing stored is worth merging back in.
      loadFailed = false;
      enqueue('reset', () => store.reset());
      notify();
    },
    onChange(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    health: () => health,
    flush: () => queue,
    storeKind: store.kind,
  };
}
