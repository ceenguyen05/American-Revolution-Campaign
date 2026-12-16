/**
 * L-45: saves after the schema and checkpoint changes. Older checkpoints and campaign records still
 * load and resume, damaged records read as "no save", a store that could not be read at start does
 * not lose the old progress when it comes back, and a full or blocked store is reported (title
 * warning) and never breaks play.
 */
import { describe, expect, it } from 'vitest';
import {
  CAMPAIGN_SAVE_VERSION,
  applyRun,
  createIdbBackend,
  createMemoryBackend,
  createSaveService,
  createSaveStore,
  inProgressFrom,
  isQuotaError,
  mergeCampaigns,
  newCampaignSave,
  parseCampaign,
  parseInProgress,
  type KvBackend,
} from '../../src/core/save';
import { CAMPAIGN_KEY, IN_PROGRESS_KEY } from '../../src/core/save/idb-save-store';
import { MissionRuntime } from '../../src/missions/runtime';
import type { CheckpointData, MissionEvent } from '../../src/missions/runtime-api';
import { FakeHost } from './fixtures/fake-mission-host';
import { sampleMission } from './fixtures/sample-mission';

const NOW = '2026-12-15T10:00:00.000Z';
const DT = 1 / 60;
const enter = (zone: string): MissionEvent => ({ type: 'enterZone', zone, who: 'player' });

function runtime() {
  const host = new FakeHost({ auto: true });
  const checkpoints: CheckpointData[] = [];
  const rt = new MissionRuntime(sampleMission(), {
    world: host.world,
    ui: host.ui,
    onCheckpoint: (c) => checkpoints.push(c),
  });
  return { host, rt, checkpoints };
}

/** A real checkpoint, taken by the runtime on its way through the sample mission. */
function realCheckpoint(): CheckpointData {
  const s = runtime();
  s.rt.start({ skipIntro: true });
  for (let i = 0; i < 90; i++) s.rt.tick(DT);
  s.rt.push(enter('z-road'));
  s.rt.tick(DT);
  const cp = s.checkpoints[0];
  if (!cp) throw new Error('the sample mission took no checkpoint');
  return JSON.parse(JSON.stringify(cp)) as CheckpointData;
}

describe('older checkpoints still resume', () => {
  it('a checkpoint from before the weapon lock, meters, boat and spotted fields restores', () => {
    const cp = realCheckpoint();
    const old = JSON.parse(JSON.stringify(cp)) as CheckpointData;
    delete old.runtime.weaponLock;
    delete old.runtime.meters;
    delete old.runtime.facts.boat;
    delete old.runtime.facts.spotted;
    // Through the same door a stored record takes.
    const stored = JSON.parse(JSON.stringify(inProgressFrom(old, NOW))) as unknown;
    const record = parseInProgress(stored);
    expect(record).not.toBeNull();

    const fresh = runtime();
    expect(() => fresh.rt.restore(record!.checkpoint)).not.toThrow();
    for (let i = 0; i < 120; i++) fresh.rt.tick(DT);
    // The defaults stand in for what the old record lacked (no lock at all).
    const lock = fresh.rt.state().weaponLock;
    expect(lock === undefined || (!lock.reload && !lock.fire && lock.fireBelow === 0)).toBe(true);
    expect(fresh.rt.state().facts.spotted ?? []).toEqual([]);
  });

  it('a checkpoint saved under older mission data (renamed ids) restores and keeps ticking', () => {
    const cp = realCheckpoint();
    const stale = JSON.parse(JSON.stringify(cp)) as CheckpointData;
    stale.runtime.objectives = { 'gone-objective': 'active' };
    stale.runtime.firedTriggers = ['gone-trigger', ...stale.runtime.firedTriggers];
    stale.runtime.flags = { 'gone-flag': true };
    stale.runtime.markers = ['gone-marker'];
    stale.runtime.facts.zones = { 'gone-zone': ['player'] };
    const record = parseInProgress(JSON.parse(JSON.stringify(inProgressFrom(stale, NOW))));
    expect(record).not.toBeNull();
    const fresh = runtime();
    expect(() => {
      fresh.rt.restore(record!.checkpoint);
      for (let i = 0; i < 300; i++) fresh.rt.tick(DT);
    }).not.toThrow();
  });

  it('a record for a mission that no longer matches is refused at the door, not at restore', () => {
    const cp = realCheckpoint();
    const rec = JSON.parse(JSON.stringify(inProgressFrom(cp, NOW))) as Record<string, unknown>;
    rec['missionId'] = 'a4-other';
    expect(parseInProgress(rec)).toBeNull();
  });
});

describe('campaign records of every age', () => {
  it('reads version 1, version 2, no version and a newer version into the current one', () => {
    const body = {
      unlockedOrder: 3,
      lastMissionId: 'a4-midnight-ride',
      missions: {
        'a4-midnight-ride': {
          completed: true,
          bestGrade: 'A',
          outcomesDiscovered: ['pass-a'],
          choicesDiscovered: ['n1:wait'],
          plays: 2,
        },
      },
      sexPick: { 'a1-the-walk': 'female' },
    };
    for (const version of [1, 2, undefined, 7]) {
      const save = parseCampaign({ ...body, ...(version !== undefined ? { version } : {}) });
      expect(save.version).toBe(CAMPAIGN_SAVE_VERSION);
      expect(save.unlockedOrder).toBe(3);
      expect(save.missions['a4-midnight-ride']).toMatchObject({
        completed: true,
        bestGrade: 'A',
        plays: 2,
      });
      expect(save.sexPick).toEqual({ 'a1-the-walk': 'female' });
    }
  });

  it('drops fields it does not know and keeps the rest', () => {
    const save = parseCampaign({
      unlockedOrder: 2,
      someFutureThing: { a: 1 },
      missions: { m: { completed: true, newField: 1, plays: 1 } },
    });
    expect(save.unlockedOrder).toBe(2);
    expect(save.missions['m']).toEqual({
      missionId: 'm',
      completed: true,
      outcomesDiscovered: [],
      choicesDiscovered: [],
      plays: 1,
    });
    expect('someFutureThing' in save).toBe(false);
  });
});

describe('damaged records', () => {
  it('every kind of junk reads as no save and never throws', () => {
    const junk: unknown[] = [
      'text',
      '{"unlockedOrder":3',
      42,
      true,
      [],
      [1, 2, 3],
      { missions: [] },
      { missions: { a: null, b: 5, c: 'x', d: [] } },
      { unlockedOrder: Number.NaN, missions: {} },
      { unlockedOrder: Infinity },
    ];
    for (const j of junk) {
      expect(() => parseCampaign(j)).not.toThrow();
      expect(parseCampaign(j)).toEqual(newCampaignSave());
      expect(parseInProgress(j)).toBeNull();
    }
  });

  it('a truncated or half-written checkpoint is refused', () => {
    const rec = JSON.parse(JSON.stringify(inProgressFrom(realCheckpoint(), NOW))) as Record<
      string,
      unknown
    >;
    type Cp = { runtime: Record<string, unknown>; world: unknown };
    for (const cut of ['facts', 'script', 'objectives', 'stage', 'segment', 'alertness']) {
      const copy = JSON.parse(JSON.stringify(rec)) as typeof rec;
      delete (copy['checkpoint'] as Cp).runtime[cut];
      expect(parseInProgress(copy), cut).toBeNull();
    }
    const noWorld = JSON.parse(JSON.stringify(rec)) as typeof rec;
    (noWorld['checkpoint'] as Cp).world = null;
    expect(parseInProgress(noWorld)).toBeNull();
  });

  it('damaged records in the store give a fresh profile, and the next save replaces them', async () => {
    const backend = createMemoryBackend({
      [CAMPAIGN_KEY]: '{"unlockedOrder":3',
      [IN_PROGRESS_KEY]: { version: 1, missionId: 'x', checkpoint: 'nope' },
    });
    const service = createSaveService({ store: createSaveStore(backend), now: () => NOW });
    await service.load();
    expect(service.campaign()).toEqual(newCampaignSave());
    expect(service.inProgress()).toBeNull();
    service.recordRun({ missionId: 'a', outcome: 'p', kind: 'pass', order: 1 });
    await service.flush();
    expect(parseCampaign(await backend.get(CAMPAIGN_KEY)).missions['a']).toBeDefined();
    expect(service.health()).toEqual({ problem: null, failedWrites: 0 });
  });
});

describe('merging a fresh profile into a stored one', () => {
  const stored = applyRun(
    applyRun(
      newCampaignSave(),
      {
        missionId: 'a4-midnight-ride',
        order: 10,
        outcome: 'pass-a',
        kind: 'pass',
        grade: 'B',
        score: 70,
        choicesDiscovered: ['n1:wait'],
      },
      '2026-12-01T00:00:00.000Z',
    ),
    { missionId: 'a4-lexington-green', order: 11, outcome: 'fail-x', kind: 'fail' },
    '2026-12-02T00:00:00.000Z',
  );

  it('keeps every discovery, the best grade and score, the higher unlock mark, the sum of plays', () => {
    const fresh = applyRun(
      newCampaignSave(),
      {
        missionId: 'a4-midnight-ride',
        order: 10,
        outcome: 'pass-b',
        kind: 'pass',
        grade: 'A',
        score: 60,
        choicesDiscovered: ['n1:hurry'],
      },
      '2026-12-15T00:00:00.000Z',
    );
    const merged = mergeCampaigns(stored, fresh);
    const m = merged.missions['a4-midnight-ride']!;
    expect(m.outcomesDiscovered.sort()).toEqual(['pass-a', 'pass-b']);
    expect(m.choicesDiscovered.sort()).toEqual(['n1:hurry', 'n1:wait']);
    expect(m.bestGrade).toBe('A');
    expect(m.bestScore).toBe(70);
    expect(m.plays).toBe(2);
    expect(m.lastPlayedIso).toBe('2026-12-15T00:00:00.000Z');
    expect(merged.missions['a4-lexington-green']).toEqual(stored.missions['a4-lexington-green']);
    expect(merged.unlockedOrder).toBe(Math.max(stored.unlockedOrder, fresh.unlockedOrder));
    expect(merged.lastMissionId).toBe('a4-midnight-ride');
    expect(merged.version).toBe(CAMPAIGN_SAVE_VERSION);
  });

  it('does not change either input', () => {
    const a = JSON.stringify(stored);
    const fresh = newCampaignSave();
    mergeCampaigns(stored, fresh);
    expect(JSON.stringify(stored)).toBe(a);
    expect(mergeCampaigns(stored, newCampaignSave()).missions).toEqual(stored.missions);
  });
});

/** A backend that fails while `down` is true. */
function flaky(inner: KvBackend, error: () => unknown) {
  const state = { down: true, reads: 0, writes: 0 };
  const gate = <T>(go: () => Promise<T>): Promise<T> =>
    state.down ? Promise.reject(error()) : go();
  const backend: KvBackend = {
    kind: 'indexeddb',
    get: (k) => {
      state.reads++;
      return gate(() => inner.get(k));
    },
    put: (k, v) => {
      state.writes++;
      return gate(() => inner.put(k, v));
    },
    remove: (k) => gate(() => inner.remove(k)),
    clear: () => gate(() => inner.clear()),
  };
  return { backend, state };
}

describe('a store that could not be read at start', () => {
  it('does not overwrite the stored progress when it comes back; the two are merged', async () => {
    const inner = createMemoryBackend();
    const old = applyRun(
      newCampaignSave(),
      { missionId: 'a4-midnight-ride', order: 10, outcome: 'pass-a', kind: 'pass', grade: 'S' },
      '2026-12-01T00:00:00.000Z',
    );
    await inner.put(CAMPAIGN_KEY, old);

    const { backend, state } = flaky(inner, () => new Error('blocked'));
    const service = createSaveService({ store: createSaveStore(backend), now: () => NOW });
    await service.load(); // the store is down: a fresh profile
    expect(service.campaign().missions).toEqual({});

    state.down = false; // it recovers
    service.recordRun({ missionId: 'a4-lexington-green', order: 11, outcome: 'p', kind: 'pass' });
    await service.flush();

    const onDisk = parseCampaign(await inner.get(CAMPAIGN_KEY));
    expect(onDisk.missions['a4-midnight-ride']?.bestGrade).toBe('S');
    expect(onDisk.missions['a4-lexington-green']?.completed).toBe(true);
    expect(onDisk.unlockedOrder).toBe(12);
    // The page sees the joined profile too.
    expect(service.campaign().missions['a4-midnight-ride']).toBeDefined();
    expect(service.health().problem).toBeNull();
  });

  it('Reset after a failed read wipes the store, as asked', async () => {
    const inner = createMemoryBackend();
    await inner.put(
      CAMPAIGN_KEY,
      applyRun(newCampaignSave(), { missionId: 'x', outcome: 'p', kind: 'pass' }, NOW),
    );
    const { backend, state } = flaky(inner, () => new Error('blocked'));
    const service = createSaveService({ store: createSaveStore(backend), now: () => NOW });
    await service.load();
    state.down = false;
    service.reset();
    service.recordRun({ missionId: 'y', outcome: 'p', kind: 'pass' });
    await service.flush();
    const onDisk = parseCampaign(await inner.get(CAMPAIGN_KEY));
    expect(Object.keys(onDisk.missions)).toEqual(['y']);
  });
});

describe('a full or blocked store', () => {
  const quota = () => Object.assign(new Error('full'), { name: 'QuotaExceededError', code: 22 });

  it('recognises the quota error in every browser spelling', () => {
    expect(isQuotaError(quota())).toBe(true);
    expect(isQuotaError({ name: 'NS_ERROR_DOM_QUOTA_REACHED' })).toBe(true);
    expect(isQuotaError({ code: 22 })).toBe(true);
    expect(isQuotaError({ code: 1014 })).toBe(true);
    for (const other of [new Error('blocked'), null, undefined, 'QuotaExceededError', 5, {}]) {
      expect(isQuotaError(other)).toBe(false);
    }
  });

  it('reports quota, keeps playing from memory, and tells listeners', async () => {
    const { backend, state } = flaky(createMemoryBackend(), quota);
    state.down = false;
    const service = createSaveService({ store: createSaveStore(backend), now: () => NOW });
    await service.load();
    let notified = 0;
    service.onChange(() => notified++);
    expect(service.health()).toEqual({ problem: null, failedWrites: 0 });

    state.down = true; // the disk fills
    service.saveCheckpoint(realCheckpoint());
    service.recordRun({ missionId: 'a', outcome: 'p', kind: 'pass', order: 1 });
    await service.flush();
    expect(service.health()).toEqual({ problem: 'quota', failedWrites: 2 });
    expect(service.inProgress()).not.toBeNull();
    expect(service.campaign().missions['a']?.completed).toBe(true);
    expect(notified).toBeGreaterThan(2);
  });

  it('reports other failures as failed, then clears the warning when a write works again', async () => {
    const { backend, state } = flaky(createMemoryBackend(), () => new Error('blocked'));
    state.down = false;
    const service = createSaveService({ store: createSaveStore(backend), now: () => NOW });
    await service.load();
    state.down = true;
    service.recordRun({ missionId: 'a', outcome: 'p', kind: 'pass' });
    await service.flush();
    expect(service.health()).toEqual({ problem: 'failed', failedWrites: 1 });
    state.down = false;
    service.recordRun({ missionId: 'b', outcome: 'p', kind: 'pass' });
    await service.flush();
    expect(service.health()).toEqual({ problem: null, failedWrites: 1 });
    const onDisk = parseCampaign(await backend.get(CAMPAIGN_KEY));
    // Both runs reach the disk with the second write: it writes the campaign as it stands.
    expect(Object.keys(onDisk.missions).sort()).toEqual(['a', 'b']);
  });
});

/** A just-enough IndexedDB: one store, where a write can be made to fail the way a full disk does. */
function fakeIdb(options: { failWrites: () => boolean }): IDBFactory {
  const data = new Map<string, unknown>();
  const quotaError = Object.assign(new Error('The quota has been exceeded.'), {
    name: 'QuotaExceededError',
  });
  type Handlers = {
    onsuccess?: () => void;
    onerror?: () => void;
    result?: unknown;
    error?: unknown;
  };
  const db = {
    objectStoreNames: { contains: () => true },
    transaction: () => {
      const tx: {
        oncomplete?: () => void;
        onerror?: () => void;
        onabort?: () => void;
        error?: unknown;
        objectStore: () => unknown;
      } = { objectStore: () => store };
      const request = (work: () => unknown, writes: boolean): Handlers => {
        const r: Handlers = {};
        queueMicrotask(() => {
          if (writes && options.failWrites()) {
            r.error = quotaError;
            tx.error = quotaError;
            r.onerror?.();
            tx.onabort?.();
            return;
          }
          r.result = work();
          r.onsuccess?.();
          tx.oncomplete?.();
        });
        return r;
      };
      const store = {
        get: (k: string) => request(() => data.get(k), false),
        put: (v: unknown, k: string) => request(() => void data.set(k, structuredClone(v)), true),
        delete: (k: string) => request(() => void data.delete(k), true),
        clear: () => request(() => void data.clear(), true),
      };
      return tx;
    },
  };
  return {
    open: () => {
      const req: Handlers & { onupgradeneeded?: () => void; onblocked?: () => void } = {
        result: db,
      };
      queueMicrotask(() => {
        req.onupgradeneeded?.();
        req.onsuccess?.();
      });
      return req;
    },
  } as unknown as IDBFactory;
}

describe('the IndexedDB backend on a full disk', () => {
  it('rejects with the quota error and leaves no unhandled rejection behind', async () => {
    let full = false;
    const backend = createIdbBackend(fakeIdb({ failWrites: () => full }), 'test-db');
    expect(backend).not.toBeNull();
    await backend!.put('k', { a: 1 });
    expect(await backend!.get('k')).toEqual({ a: 1 });
    full = true;
    await expect(backend!.put('k', { a: 2 })).rejects.toMatchObject({ name: 'QuotaExceededError' });
    // Give a stray rejection time to surface; vitest fails the run on an unhandled one.
    await new Promise((r) => setTimeout(r, 20));
    full = false;
    expect(await backend!.get('k')).toEqual({ a: 1 });
  });

  it('through the service: quota is reported, play continues, and a later write works', async () => {
    let full = true;
    const backend = createIdbBackend(fakeIdb({ failWrites: () => full }), 'test-db-2')!;
    const service = createSaveService({ store: createSaveStore(backend), now: () => NOW });
    await service.load();
    service.recordRun({ missionId: 'a', outcome: 'p', kind: 'pass', order: 1 });
    await service.flush();
    expect(service.health().problem).toBe('quota');
    expect(service.campaign().missions['a']).toBeDefined();
    full = false;
    service.recordRun({ missionId: 'b', outcome: 'p', kind: 'pass', order: 2 });
    await service.flush();
    expect(service.health().problem).toBeNull();
    expect(Object.keys(parseCampaign(await backend.get(CAMPAIGN_KEY)).missions).sort()).toEqual([
      'a',
      'b',
    ]);
  });
});
