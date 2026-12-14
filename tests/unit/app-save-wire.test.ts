/**
 * L-31: a mission's checkpoints become the in-progress record, from the very first one, and the
 * mission ending records the run and clears it. A fake engine bus and the real save service over
 * the memory backend; no browser.
 */
import { describe, expect, it } from 'vitest';
import { createMemoryBackend, createSaveService, createSaveStore } from '../../src/core/save';
import type { Engine } from '../../src/core/engine';
import type { CheckpointData } from '../../src/missions/runtime-api';
import { wireMissionSaves } from '../../src/app/save-wire';

const NOW = '2026-12-11T10:00:00.000Z';

function checkpoint(missionId: string, checkpointId: string): CheckpointData {
  return {
    checkpointId,
    runtime: {
      missionId,
      elapsedSeconds: 12,
      flags: {},
      objectives: {},
      choices: {},
      timers: {},
      firedTriggers: [],
      alertness: 0,
      stats: { shotsFired: 0, shotsHit: 0, detections: 0, losses: 0 },
      stage: 'start',
      segment: 'main',
      markers: [],
      repeatLatched: [],
      facts: {
        zones: {},
        deadActors: [],
        groupStrength: {},
        playerDead: false,
        mounted: false,
        rounds: 0,
        interacted: [],
        dialoguesDone: [],
      },
      script: { threads: [], choice: null, choiceQueue: [], dialogues: [] },
    },
    world: {
      player: { x: 1, y: 0, z: 2, heading: 0.5, pitch: 0, health: 100, mounted: false },
      systems: {},
    },
  } as unknown as CheckpointData;
}

/** An engine with a synchronous bus and the two commands the wire reads. */
function fakeEngine() {
  const handlers = new Map<string, Array<(e: unknown) => void>>();
  let last: CheckpointData | null = null;
  let result: unknown = null;
  const engine = {
    bus: {
      on: (type: string, fn: (e: unknown) => void) => {
        const list = handlers.get(type) ?? [];
        list.push(fn);
        handlers.set(type, list);
        return () => {
          handlers.set(
            type,
            (handlers.get(type) ?? []).filter((h) => h !== fn),
          );
        };
      },
    },
    command: (name: string) => {
      if (name === 'mission.lastCheckpoint') return last;
      if (name === 'mission.result') return result;
      throw new Error(`no command ${name}`);
    },
  } as unknown as Engine;
  const emit = (type: string, payload: unknown = {}) =>
    (handlers.get(type) ?? []).forEach((h) => h(payload));
  return {
    engine,
    takeCheckpoint(cp: CheckpointData) {
      last = cp;
      emit('mission.checkpoint', {});
    },
    end(payload: Record<string, unknown>, res: unknown = null) {
      result = res;
      emit('mission.ended', payload);
    },
  };
}

async function service() {
  const backend = createMemoryBackend();
  const svc = createSaveService({ store: createSaveStore(backend), now: () => NOW });
  await svc.load();
  return { svc, backend };
}

describe('wireMissionSaves', () => {
  it('writes the in-progress record at the first checkpoint', async () => {
    const { svc, backend } = await service();
    const fake = fakeEngine();
    wireMissionSaves(fake.engine, svc, { id: 'a4-midnight-ride', order: 10 });
    expect(svc.inProgress()).toBeNull();
    fake.takeCheckpoint(checkpoint('a4-midnight-ride', 'start'));
    expect(svc.inProgress()).toMatchObject({
      missionId: 'a4-midnight-ride',
      checkpointId: 'start',
    });
    await svc.flush();
    const second = createSaveService({ store: createSaveStore(backend), now: () => NOW });
    await second.load();
    expect(second.inProgress()?.checkpointId).toBe('start');
  });

  it("ignores a checkpoint that is not this mission's", async () => {
    const { svc } = await service();
    const fake = fakeEngine();
    wireMissionSaves(fake.engine, svc, { id: 'a4-midnight-ride', order: 10 });
    fake.takeCheckpoint(checkpoint('a4-other', 'cp-x'));
    expect(svc.inProgress()).toBeNull();
  });

  it('keeps the latest checkpoint of the mission', async () => {
    const { svc } = await service();
    const fake = fakeEngine();
    wireMissionSaves(fake.engine, svc, { id: 'a4-midnight-ride', order: 10 });
    fake.takeCheckpoint(checkpoint('a4-midnight-ride', 'start'));
    fake.takeCheckpoint(checkpoint('a4-midnight-ride', 'cp-neck'));
    expect(svc.inProgress()?.checkpointId).toBe('cp-neck');
  });

  it('records the run and clears the record when the mission ends', async () => {
    const { svc } = await service();
    const fake = fakeEngine();
    wireMissionSaves(fake.engine, svc, { id: 'a4-midnight-ride', order: 10 });
    fake.takeCheckpoint(checkpoint('a4-midnight-ride', 'start'));
    fake.end(
      { outcome: 'victory', kind: 'pass', grade: 'B' },
      { score: 840, choicesDiscovered: ['a:b'] },
    );
    expect(svc.inProgress()).toBeNull();
    expect(svc.campaign().missions['a4-midnight-ride']).toMatchObject({
      completed: true,
      bestGrade: 'B',
    });
  });

  it('stops saving once disposed', async () => {
    const { svc } = await service();
    const fake = fakeEngine();
    const wire = wireMissionSaves(fake.engine, svc, { id: 'a4-midnight-ride', order: 10 });
    wire.dispose();
    fake.takeCheckpoint(checkpoint('a4-midnight-ride', 'start'));
    expect(svc.inProgress()).toBeNull();
  });

  it('a fresh start drops the same mission record, a resume keeps it (the `?mission=` route)', async () => {
    // main-app's prepare: a non-resume start clears the mission's own old record, by design;
    // the first checkpoint of the new run then writes a new one.
    const { svc } = await service();
    const first = fakeEngine();
    wireMissionSaves(first.engine, svc, { id: 'a4-midnight-ride', order: 10 });
    first.takeCheckpoint(checkpoint('a4-midnight-ride', 'cp-neck'));
    expect(svc.inProgress()?.checkpointId).toBe('cp-neck');
    svc.clearInProgress();
    expect(svc.inProgress()).toBeNull();
    const second = fakeEngine();
    wireMissionSaves(second.engine, svc, { id: 'a4-midnight-ride', order: 10 });
    second.takeCheckpoint(checkpoint('a4-midnight-ride', 'start'));
    expect(svc.inProgress()?.checkpointId).toBe('start');
  });
});
