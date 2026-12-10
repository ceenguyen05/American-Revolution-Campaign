/**
 * Save wiring (UI-03): joins the save service (src/core/save) to the title's progress source and
 * to a running mission, outside src/ui because it reads engine commands.
 *
 *   - `createSaveProgress`: the select and the title read progress from the save; a finished run
 *     is written to it.
 *   - `wireMissionSaves`: each checkpoint the mission takes becomes the in-progress record
 *     (ADR 0016 D-32); the mission ending, whatever the outcome, records the run and clears it.
 *
 * The mission host already reports both on the engine bus (`mission.checkpoint`, `mission.ended`),
 * and the runtime keeps the data behind two commands, so no hook is added to the host.
 */
import type { Engine } from '../core/engine';
import type { SaveService } from '../core/save';
import type { CheckpointData, MissionResult } from '../missions/runtime-api';
import type { MissionDef } from '../missions/schema';
import type { ProgressSnapshot, ProgressSource, RunSummary } from '../ui/menu';

/** The select's progress source, backed by the save service. */
export function createSaveProgress(service: SaveService): ProgressSource {
  let last = service.campaign();
  let snapshot: ProgressSnapshot = { missions: last.missions };
  return {
    get() {
      const now = service.campaign();
      if (now !== last) {
        last = now;
        snapshot = { missions: now.missions };
      }
      return snapshot;
    },
    record: (run: RunSummary) =>
      service.recordRun({
        missionId: run.missionId,
        outcome: run.outcome,
        kind: run.kind,
        ...(run.order !== undefined ? { order: run.order } : {}),
        ...(run.grade !== undefined ? { grade: run.grade } : {}),
        ...(run.score !== undefined ? { score: run.score } : {}),
        ...(run.choicesDiscovered ? { choicesDiscovered: run.choicesDiscovered } : {}),
      }),
    onChange: (listener) => service.onChange(listener),
    clear: () => service.reset(),
  };
}

export interface MissionSaveWire {
  /** The checkpoint the runtime holds now (the one Retry restores), or null before the first. */
  lastCheckpoint(): CheckpointData | null;
  dispose(): void;
}

/** Saves checkpoints and the finished run for the mission about to boot. Call before `bootMission`. */
export function wireMissionSaves(
  engine: Engine,
  service: SaveService,
  def: Pick<MissionDef, 'id' | 'order'>,
): MissionSaveWire {
  const lastCheckpoint = (): CheckpointData | null => {
    try {
      return (engine.command('mission.lastCheckpoint') as CheckpointData | null) ?? null;
    } catch {
      return null;
    }
  };
  const offs = [
    engine.bus.on('mission.checkpoint', () => {
      const cp = lastCheckpoint();
      if (cp && cp.runtime.missionId === def.id) service.saveCheckpoint(cp);
    }),
    engine.bus.on('mission.ended', (e) => {
      const result = ((): MissionResult | null => {
        try {
          return engine.command('mission.result') as MissionResult | null;
        } catch {
          return null;
        }
      })();
      service.recordRun({
        missionId: def.id,
        order: def.order,
        outcome: e.outcome,
        kind: e.kind as 'pass' | 'fail' | 'whatif',
        grade: (e.grade as MissionResult['grade'] | null) ?? null,
        score: result?.score ?? null,
        choicesDiscovered: result?.choicesDiscovered ?? [],
      });
      service.clearInProgress();
    }),
  ];
  return {
    lastCheckpoint,
    dispose: () => offs.forEach((off) => off()),
  };
}
