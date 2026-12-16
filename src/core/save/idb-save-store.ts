/**
 * Save store over a small key-value backend. IndexedDB is the real backend (offline, local); a
 * `Map` backend serves tests and browsers without IndexedDB. The store parses on load, so a
 * corrupt record reads as "none" and never throws (the title falls back to a fresh profile).
 */
import { parseCampaign, parseInProgress } from './save-model';
import type { CampaignSave, InProgressRecord, SaveStore } from './save-store';

export interface KvBackend {
  readonly kind: SaveStore['kind'];
  get(key: string): Promise<unknown>;
  put(key: string, value: unknown): Promise<void>;
  remove(key: string): Promise<void>;
  clear(): Promise<void>;
}

const DB_NAME = 'arc-saves';
const STORE = 'kv';
export const CAMPAIGN_KEY = 'campaign';
export const IN_PROGRESS_KEY = 'in-progress';

const request = <T>(req: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
  });

/** IndexedDB backend, or null when the browser has none. The database opens on first use. */
export function createIdbBackend(
  factory: IDBFactory | undefined = typeof indexedDB === 'undefined' ? undefined : indexedDB,
  name = DB_NAME,
): KvBackend | null {
  if (!factory) return null;
  let opened: Promise<IDBDatabase> | null = null;
  const open = (): Promise<IDBDatabase> => {
    opened ??= new Promise<IDBDatabase>((resolve, reject) => {
      const req = factory.open(name, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('IndexedDB would not open'));
      req.onblocked = () => reject(new Error('IndexedDB is blocked'));
    });
    // A failed open may be retried by the next call.
    opened.catch(() => {
      opened = null;
    });
    return opened;
  };
  const run = async <T>(
    mode: IDBTransactionMode,
    use: (s: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> => {
    const db = await open();
    const tx = db.transaction(STORE, mode);
    const done = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
    });
    // A request that fails (a full disk raises QuotaExceededError) also aborts the transaction.
    // The request error is the one we report; this one must not surface as an unhandled rejection.
    done.catch(() => undefined);
    const result = await request(use(tx.objectStore(STORE)));
    await done;
    return result;
  };
  return {
    kind: 'indexeddb',
    get: (key) => run('readonly', (s) => s.get(key)),
    put: async (key, value) => void (await run('readwrite', (s) => s.put(value, key))),
    remove: async (key) => void (await run('readwrite', (s) => s.delete(key))),
    clear: async () => void (await run('readwrite', (s) => s.clear())),
  };
}

/** Memory backend (tests, and the fallback when IndexedDB is missing). Values are cloned. */
export function createMemoryBackend(initial: Record<string, unknown> = {}): KvBackend {
  const data = new Map<string, unknown>(Object.entries(initial));
  const clone = (v: unknown): unknown => (v === undefined ? undefined : structuredClone(v));
  return {
    kind: 'memory',
    get: (key) => Promise.resolve(clone(data.get(key))),
    put: (key, value) => {
      data.set(key, clone(value));
      return Promise.resolve();
    },
    remove: (key) => {
      data.delete(key);
      return Promise.resolve();
    },
    clear: () => {
      data.clear();
      return Promise.resolve();
    },
  };
}

/** The `SaveStore` over a backend. */
export function createSaveStore(backend: KvBackend): SaveStore {
  return {
    kind: backend.kind,
    async loadCampaign(): Promise<CampaignSave | null> {
      const raw = await backend.get(CAMPAIGN_KEY);
      return raw === undefined || raw === null ? null : parseCampaign(raw);
    },
    saveCampaign: (save) => backend.put(CAMPAIGN_KEY, save),
    async loadInProgress(): Promise<InProgressRecord | null> {
      return parseInProgress(await backend.get(IN_PROGRESS_KEY));
    },
    saveInProgress: (record) => backend.put(IN_PROGRESS_KEY, record),
    clearInProgress: () => backend.remove(IN_PROGRESS_KEY),
    reset: () => backend.clear(),
  };
}

/** The best store this browser offers: IndexedDB, else memory. */
export const createDefaultSaveStore = (): SaveStore =>
  createSaveStore(createIdbBackend() ?? createMemoryBackend());
