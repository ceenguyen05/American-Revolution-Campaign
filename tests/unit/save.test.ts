/**
 * UI-03: the save model, the store over a backend, the save service and Continue's target.
 * No browser: the IndexedDB backend is the one part tested in the e2e spec (tests/e2e/saves.spec.ts).
 */
import { describe, expect, it } from 'vitest';
import {
  applyRun,
  campaignFromLegacy,
  continueTarget,
  createMemoryBackend,
  createSaveService,
  createSaveStore,
  hasSave,
  inProgressFrom,
  isCheckpointData,
  LEGACY_PROGRESS_KEY,
  newCampaignSave,
  parseCampaign,
  parseInProgress,
  type KvBackend,
} from '../../src/core/save';
import { CAMPAIGN_KEY, IN_PROGRESS_KEY } from '../../src/core/save/idb-save-store';
import type { CheckpointData } from '../../src/missions/runtime-api';
import { buildSelectModel, catalogById, type CatalogInfo } from '../../src/ui/menu/select-model';
import { OUTLINE } from '../../src/ui/menu/outline';

const NOW = '2026-12-03T10:00:00.000Z';

/** A checkpoint with every field `MissionRuntime.restore` reads. */
function checkpoint(
  missionId = 'a4-midnight-ride',
  checkpointId = 'cp-neck',
  choices: Record<string, string | null> = { 'n-boats': 'wait' },
): CheckpointData {
  return {
    checkpointId,
    runtime: {
      missionId,
      elapsedSeconds: 61.5,
      flags: { warned: true },
      objectives: { ride: 'active' },
      choices,
      timers: {},
      firedTriggers: ['tr-start'],
      alertness: 0,
      stats: { shotsFired: 0, shotsHit: 0, detections: 1, losses: 0 },
      stage: 'start',
      segment: 'main',
      markers: ['m1'],
      repeatLatched: [],
      facts: {
        zones: { z1: ['player'] },
        deadActors: [],
        groupStrength: {},
        playerDead: false,
        mounted: true,
        rounds: 20,
        interacted: [],
        dialoguesDone: ['d1'],
      },
      script: { threads: [], choice: null, choiceQueue: [], dialogues: [] },
    },
    world: {
      player: { x: 1, y: 0, z: 2, heading: 0.5, pitch: 0, health: 100, mounted: true },
      systems: { horse: { saved: true } },
    },
  } as unknown as CheckpointData;
}

const info = (id: string, title: string): CatalogInfo => ({
  id,
  title,
  dateLabel: 'a date',
  place: 'a place',
  roleTitle: 'a role',
  outcomeCount: 4,
});
const SLICE = catalogById([
  info('a4-midnight-ride', 'The Midnight Ride'),
  info('a4-lexington-green', 'The Green'),
  info('a4-north-bridge', 'The Bridge'),
]);

describe('campaign save model', () => {
  it('round trips through JSON unchanged', () => {
    let save = newCampaignSave();
    save = applyRun(
      save,
      {
        missionId: 'a4-midnight-ride',
        order: 10,
        outcome: 'pass-a',
        kind: 'pass',
        grade: 'B',
        score: 71,
        choicesDiscovered: ['n-boats:wait'],
      },
      NOW,
    );
    const again = parseCampaign(JSON.parse(JSON.stringify(save)));
    expect(again).toEqual(save);
  });

  it('records grade, score, outcomes, choices and plays, keeping the best of each', () => {
    const base = { missionId: 'a4-midnight-ride', order: 10, kind: 'pass' as const };
    let s = applyRun(
      newCampaignSave(),
      { ...base, outcome: 'o1', grade: 'C', score: 50, choicesDiscovered: ['a:x'] },
      NOW,
    );
    s = applyRun(
      s,
      { ...base, outcome: 'o2', grade: 'A', score: 90, choicesDiscovered: ['a:y', 'a:x'] },
      NOW,
    );
    s = applyRun(s, { ...base, outcome: 'o1', grade: 'D', score: 10 }, NOW);
    const m = s.missions['a4-midnight-ride']!;
    expect(m).toMatchObject({ bestGrade: 'A', bestScore: 90, plays: 3, completed: true });
    expect(m.outcomesDiscovered).toEqual(['o1', 'o2']);
    expect(m.choicesDiscovered).toEqual(['a:x', 'a:y']);
    expect(s.lastMissionId).toBe('a4-midnight-ride');
  });

  it('moves the unlock mark only on a pass, and never back; a fail still counts as a play', () => {
    let s = applyRun(
      newCampaignSave(),
      { missionId: 'a4-midnight-ride', order: 10, outcome: 'caught', kind: 'fail' },
      NOW,
    );
    expect(s.unlockedOrder).toBe(1);
    expect(s.missions['a4-midnight-ride']).toMatchObject({ completed: false, plays: 1 });
    s = applyRun(s, { missionId: 'a4-midnight-ride', order: 10, outcome: 'p', kind: 'pass' }, NOW);
    expect(s.unlockedOrder).toBe(11);
    s = applyRun(s, { missionId: 'a1-the-walk', order: 1, outcome: 'p', kind: 'pass' }, NOW);
    expect(s.unlockedOrder).toBe(11);
  });

  it('does not mutate the save it was given', () => {
    const before = newCampaignSave();
    const frozen = JSON.stringify(before);
    applyRun(before, { missionId: 'x', outcome: 'p', kind: 'pass' }, NOW);
    expect(JSON.stringify(before)).toBe(frozen);
  });

  it('migrates a version 1 record and fills what it lacks', () => {
    const v1 = {
      version: 1,
      unlockedOrder: 11,
      lastMissionId: 'a4-midnight-ride',
      missions: {
        'a4-midnight-ride': {
          missionId: 'a4-midnight-ride',
          completed: true,
          bestGrade: 'S',
          outcomesDiscovered: ['p'],
        },
      },
      sexPick: { 'a4-midnight-ride': 'female' },
    };
    const s = parseCampaign(v1);
    expect(s.version).toBe(2);
    expect(s.unlockedOrder).toBe(11);
    expect(s.sexPick).toEqual({ 'a4-midnight-ride': 'female' });
    expect(s.missions['a4-midnight-ride']).toMatchObject({
      completed: true,
      bestGrade: 'S',
      choicesDiscovered: [],
      plays: 0,
    });
  });

  it('migrates the interim sessionStorage progress and drops entries it cannot read', () => {
    const text = JSON.stringify({
      missions: {
        'a4-midnight-ride': { completed: true, outcomesDiscovered: ['p'], bestGrade: 'A' },
        bad: 'nope',
        worse: null,
      },
    });
    const s = campaignFromLegacy(text)!;
    expect(Object.keys(s.missions)).toEqual(['a4-midnight-ride']);
    expect(s.missions['a4-midnight-ride']).toMatchObject({ completed: true, bestGrade: 'A' });
    expect(campaignFromLegacy(null)).toBeNull();
    expect(campaignFromLegacy('{not json')).toBeNull();
    expect(campaignFromLegacy('{"missions":{}}')).toBeNull();
  });

  it('reads corrupt data as a fresh profile', () => {
    const fresh = newCampaignSave();
    for (const junk of [null, undefined, 7, 'text', [], { missions: 'x' }, { unlockedOrder: -3 }]) {
      expect(parseCampaign(junk)).toEqual(fresh);
    }
    const partial = parseCampaign({
      unlockedOrder: 'high',
      missions: {
        a: { completed: 'yes', bestGrade: 'Z', outcomesDiscovered: [1, 'ok'], plays: -4 },
      },
      sexPick: { a: 'other', b: 'male' },
    });
    expect(partial.unlockedOrder).toBe(1);
    expect(partial.missions['a']).toEqual({
      missionId: 'a',
      completed: false,
      outcomesDiscovered: ['ok'],
      choicesDiscovered: [],
      plays: 0,
    });
    expect(partial.sexPick).toEqual({ b: 'male' });
  });
});

describe('in-progress record', () => {
  it('is built from a checkpoint with the choices made so far, as a copy', () => {
    const cp = checkpoint();
    const rec = inProgressFrom(cp, NOW);
    expect(rec).toMatchObject({
      version: 1,
      missionId: 'a4-midnight-ride',
      checkpointId: 'cp-neck',
      choices: { 'n-boats': 'wait' },
      savedIso: NOW,
    });
    cp.runtime.flags['warned'] = false;
    expect(rec.checkpoint.runtime.flags['warned']).toBe(true);
  });

  it('round trips and keeps what restore needs (world systems included)', () => {
    const rec = inProgressFrom(checkpoint(), NOW);
    const back = parseInProgress(JSON.parse(JSON.stringify(rec)));
    expect(back).toEqual(rec);
    expect(back!.checkpoint.world.systems).toEqual({ horse: { saved: true } });
  });

  it('rejects anything restore could choke on', () => {
    const good = JSON.parse(JSON.stringify(inProgressFrom(checkpoint(), NOW)));
    expect(parseInProgress(good)).not.toBeNull();
    /** A copy of `good` with the value at `path` replaced, or removed when `value` is undefined. */
    const broken = (path: string[], value?: unknown): unknown => {
      const copy = JSON.parse(JSON.stringify(good)) as Record<string, unknown>;
      let at = copy;
      for (const key of path.slice(0, -1)) at = at[key] as Record<string, unknown>;
      const last = path[path.length - 1]!;
      if (value === undefined) delete at[last];
      else at[last] = value;
      return copy;
    };
    for (const bad of [
      null,
      'x',
      [],
      broken(['version'], 9),
      broken(['checkpoint']),
      broken(['checkpoint', 'runtime', 'facts']),
      broken(['checkpoint', 'runtime', 'script', 'threads']),
      broken(['checkpoint', 'runtime', 'firedTriggers'], 'tr'),
      broken(['checkpoint', 'world', 'systems']),
      broken(['missionId'], 'a4-other'),
      broken(['checkpointId'], 'cp-other'),
    ]) {
      expect(parseInProgress(bad)).toBeNull();
    }
    expect(isCheckpointData(checkpoint())).toBe(true);
    expect(isCheckpointData({})).toBe(false);
  });
});

describe('Continue target', () => {
  const next = 'a4-lexington-green';

  it('resumes the in-progress mission at its checkpoint', () => {
    expect(
      continueTarget({
        inProgress: { missionId: 'a4-midnight-ride', checkpointId: 'cp-neck' },
        resumable: true,
        nextMissionId: next,
      }),
    ).toEqual({ kind: 'resume', missionId: 'a4-midnight-ride', checkpointId: 'cp-neck' });
  });

  it('opens the next unlocked mission when nothing is in progress', () => {
    expect(continueTarget({ inProgress: null, resumable: false, nextMissionId: next })).toEqual({
      kind: 'open',
      missionId: next,
    });
  });

  it('ignores a record whose mission can no longer be played', () => {
    expect(
      continueTarget({
        inProgress: { missionId: 'a1-the-walk', checkpointId: 'x' },
        resumable: false,
        nextMissionId: next,
      }),
    ).toEqual({ kind: 'open', missionId: next });
  });

  it('is null with nothing to open', () => {
    expect(continueTarget({ inProgress: null, resumable: false, nextMissionId: null })).toBeNull();
  });

  it('follows the select model: after M10 is finished it opens M11, after all three, M12', () => {
    let save = applyRun(
      newCampaignSave(),
      { missionId: 'a4-midnight-ride', order: 10, outcome: 'p', kind: 'pass' },
      NOW,
    );
    const nextOf = (): string | null =>
      buildSelectModel(OUTLINE, SLICE, { missions: save.missions }).next?.id ?? null;
    expect(continueTarget({ inProgress: null, resumable: false, nextMissionId: nextOf() })).toEqual(
      {
        kind: 'open',
        missionId: 'a4-lexington-green',
      },
    );
    for (const [id, order] of [
      ['a4-lexington-green', 11],
      ['a4-north-bridge', 12],
    ] as const) {
      save = applyRun(save, { missionId: id, order, outcome: 'p', kind: 'pass' }, NOW);
    }
    expect(nextOf()).toBe('a4-north-bridge');
  });

  it('a save exists with any progress or an in-progress record, not with neither', () => {
    expect(hasSave(newCampaignSave(), null)).toBe(false);
    expect(hasSave(newCampaignSave(), inProgressFrom(checkpoint(), NOW))).toBe(true);
    const played = applyRun(newCampaignSave(), { missionId: 'x', outcome: 'p', kind: 'fail' }, NOW);
    expect(hasSave(played, null)).toBe(true);
  });
});

describe('save store and service', () => {
  const make = (
    backend: KvBackend = createMemoryBackend(),
    legacy: { getItem(k: string): string | null; removeItem(k: string): void } | null = null,
  ) => ({
    backend,
    service: createSaveService({ store: createSaveStore(backend), legacy, now: () => NOW }),
  });

  it('starts fresh with an empty backend', async () => {
    const { service } = make();
    await service.load();
    expect(service.campaign()).toEqual(newCampaignSave());
    expect(service.inProgress()).toBeNull();
  });

  it('saves a checkpoint, and a new service on the same backend finds it', async () => {
    const { backend, service } = make();
    await service.load();
    service.saveCheckpoint(checkpoint());
    await service.flush();
    const second = createSaveService({ store: createSaveStore(backend), now: () => NOW });
    await second.load();
    expect(second.inProgress()).toMatchObject({
      missionId: 'a4-midnight-ride',
      checkpointId: 'cp-neck',
      choices: { 'n-boats': 'wait' },
    });
  });

  it('keeps only the latest checkpoint, and clearing removes the record from the backend', async () => {
    const { backend, service } = make();
    await service.load();
    service.saveCheckpoint(checkpoint('a4-midnight-ride', 'cp-one', {}));
    service.saveCheckpoint(checkpoint('a4-midnight-ride', 'cp-two', { n: 'a' }));
    await service.flush();
    expect(service.inProgress()!.checkpointId).toBe('cp-two');
    expect(await backend.get(IN_PROGRESS_KEY)).toBeDefined();
    service.clearInProgress();
    await service.flush();
    expect(service.inProgress()).toBeNull();
    expect(await backend.get(IN_PROGRESS_KEY)).toBeUndefined();
  });

  it('records a run, writes the campaign and notifies listeners; progress survives a reload', async () => {
    const { backend, service } = make();
    await service.load();
    let calls = 0;
    service.onChange(() => calls++);
    service.recordRun({
      missionId: 'a4-midnight-ride',
      order: 10,
      outcome: 'p',
      kind: 'pass',
      grade: 'A',
      choicesDiscovered: ['a:b'],
    });
    await service.flush();
    expect(calls).toBe(1);
    const second = createSaveService({ store: createSaveStore(backend), now: () => NOW });
    await second.load();
    expect(second.campaign().missions['a4-midnight-ride']).toMatchObject({
      completed: true,
      bestGrade: 'A',
      choicesDiscovered: ['a:b'],
    });
  });

  it('migrates the interim progress once, then removes it', async () => {
    const store = new Map<string, string>([
      [
        LEGACY_PROGRESS_KEY,
        JSON.stringify({
          missions: { 'a4-midnight-ride': { completed: true, outcomesDiscovered: ['p'] } },
        }),
      ],
    ]);
    const legacy = {
      getItem: (k: string) => store.get(k) ?? null,
      removeItem: (k: string) => void store.delete(k),
    };
    const { backend, service } = make(createMemoryBackend(), legacy);
    await service.load();
    await service.flush();
    expect(service.campaign().missions['a4-midnight-ride']!.completed).toBe(true);
    expect(store.size).toBe(0);
    expect(await backend.get(CAMPAIGN_KEY)).toBeDefined();
  });

  it('a corrupt save never throws: fresh profile, no in-progress record', async () => {
    const backend = createMemoryBackend({
      [CAMPAIGN_KEY]: 'garbage',
      [IN_PROGRESS_KEY]: { version: 1, missionId: 4 },
    });
    const { service } = make(backend);
    await service.load();
    expect(service.campaign()).toEqual(newCampaignSave());
    expect(service.inProgress()).toBeNull();
  });

  it('a backend that throws leaves the game running on memory', async () => {
    const broken: KvBackend = {
      kind: 'indexeddb',
      get: () => Promise.reject(new Error('blocked')),
      put: () => Promise.reject(new Error('blocked')),
      remove: () => Promise.reject(new Error('blocked')),
      clear: () => Promise.reject(new Error('blocked')),
    };
    const { service } = make(broken);
    await service.load();
    expect(service.campaign()).toEqual(newCampaignSave());
    service.saveCheckpoint(checkpoint());
    service.recordRun({ missionId: 'x', outcome: 'p', kind: 'pass' });
    await service.flush();
    expect(service.inProgress()).not.toBeNull();
    expect(service.campaign().missions['x']).toBeDefined();
  });

  it('reset forgets everything, including the stored records', async () => {
    const { backend, service } = make();
    await service.load();
    service.saveCheckpoint(checkpoint());
    service.recordRun({ missionId: 'x', outcome: 'p', kind: 'pass' });
    service.reset();
    await service.flush();
    expect(service.campaign()).toEqual(newCampaignSave());
    expect(service.inProgress()).toBeNull();
    expect(await backend.get(CAMPAIGN_KEY)).toBeUndefined();
    expect(await backend.get(IN_PROGRESS_KEY)).toBeUndefined();
  });
});
