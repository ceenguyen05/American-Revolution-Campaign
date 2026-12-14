/**
 * Staged level (L-02). Missions with a second stage (M10's ride, M12's road back) stand on a
 * different crop after the handoff. This wraps the level of the first map and follows the mission's
 * stage: when the runtime enters a stage whose map has a layout of its own, the old dressing is
 * taken down, the ground is swapped, the player stands at the new map's spawn and the new layout is
 * assembled.
 *
 * The ground is built once with the scene (terrain, the heightfield collider, the player's ground
 * query), so a swap needs the scene's help: `swapTerrain(map)` must replace all of those with the
 * new heightmap. Without it the first stage's dressing stays up and the stage change is noted in
 * the `level-stage` state section. The mission boot passes it when the scene offers one.
 *
 * Debug: state section `level-stage`.
 */
import type { Heightmap } from '../core/terrain/heightmap';
import { log } from '../core/log';
import { START_STAGE, type EnvironmentDef, type MapDef, type MissionDef } from '../missions/schema';
import type { MissionObservers } from '../gameplay/mission/mission-host';
import { assembleLevel, type AssembleOptions, type LevelHandle } from './assemble';
import { layoutFor } from './layouts';
import type { LevelLayout } from './layout';
import { levelHeightmap } from './terrain';

/**
 * Replaces the scene's ground with this heightmap (terrain mesh, collider, ground query) and
 * resolves once it is in place.
 */
export type TerrainSwap = (map: Heightmap) => Promise<void>;

export interface StagedOptions extends Omit<AssembleOptions, 'map' | 'hour'> {
  /**
   * The ground swap. Default: the scene's own `swapTerrain` when it has one (engine side; the
   * mission boot needs no change when it lands). Without any, later stages keep the first stage's
   * dressing.
   */
  swapTerrain?: TerrainSwap;
}

/** The scene's own ground swap, if the engine offers one; `?test=1&levelFakeSwap=1` is a no-op swap for tests. */
function sceneSwap(o: StagedOptions): TerrainSwap | undefined {
  if (o.swapTerrain) return o.swapTerrain;
  const own = (o.scene as unknown as { swapTerrain?: TerrainSwap }).swapTerrain;
  if (typeof own === 'function') return (m) => own.call(o.scene, m);
  if (typeof location !== 'undefined') {
    const p = new URLSearchParams(location.search);
    if (p.get('test') === '1' && p.get('levelFakeSwap') === '1') return () => Promise.resolve();
  }
  return undefined;
}

/** One stage of a mission that has a level layout. */
export interface StagePlan {
  stage: string;
  map: MapDef;
  layout: LevelLayout;
  /** Hour the stage's sky starts at. */
  hour: number;
  /** The stage's own environment (season, weather), when it sets one. */
  environment?: Partial<EnvironmentDef>;
}

/**
 * The stages of a mission whose maps have a layout. Pure; the first map is `START_STAGE`.
 */
export function stagePlans(def: MissionDef): StagePlan[] {
  const plans: StagePlan[] = [];
  const first = layoutFor(def.map.terrain, def.id);
  if (first) {
    plans.push({
      stage: START_STAGE,
      map: def.map,
      layout: first,
      hour: def.environment.startHour,
    });
  }
  for (const s of def.stages ?? []) {
    const layout = layoutFor(s.map.terrain, def.id, s.id);
    if (!layout) continue;
    plans.push({
      stage: s.id,
      map: s.map,
      layout,
      hour: s.environment?.startHour ?? def.environment.startHour,
      ...(s.environment ? { environment: s.environment } : {}),
    });
  }
  return plans;
}

export async function assembleStaged(o: StagedOptions): Promise<LevelHandle> {
  const { engine, mission } = o;
  const swap = sceneSwap(o);
  const plans = new Map(stagePlans(mission).map((p) => [p.stage, p]));
  let currentStage: string = START_STAGE;
  let cur = await assembleLevel(o);
  let swapping = false;
  let swaps = 0;
  let note: string | null = null;
  const unavailable = new Set<string>();

  // What the world asked for while a swap was under way, replayed on the new level.
  const shown = new Set<string>();
  let hour: number | undefined;

  const observers: MissionObservers = {
    setEnvironment(change) {
      if (change.hour !== undefined) hour = change.hour;
      cur.observers.setEnvironment?.(change);
    },
    showMarker(id) {
      shown.add(id);
      cur.observers.showMarker?.(id);
    },
    hideMarker(id) {
      shown.delete(id);
      cur.observers.hideMarker?.(id);
    },
    cutscene(id, started) {
      cur.observers.cutscene?.(id, started);
    },
  };

  const stageNow = (): string | null => {
    if (!engine.hasCommand('mission.summary')) return null;
    try {
      const s = engine.command('mission.summary') as { stage?: string } | null;
      return s?.stage ?? null;
    } catch {
      return null;
    }
  };

  const enter = async (stage: string): Promise<void> => {
    const plan = plans.get(stage);
    if (!plan || plan.layout === cur.layout) {
      currentStage = stage;
      return;
    }
    if (!swap) {
      if (!unavailable.has(stage)) {
        unavailable.add(stage);
        note = `stage ${stage} has a layout (${plan.layout.terrain}) but the scene cannot swap its ground`;
        log.warn(`level: ${note}`);
      }
      currentStage = stage;
      return;
    }
    swapping = true;
    try {
      const map = levelHeightmap(plan.layout, plan.map.sizeMeters);
      // Nothing is taken down while a shader compile is polling its programs (see compileSettled).
      await (
        o.scene as unknown as { render?: { compileSettled?: () => Promise<void> } }
      ).render?.compileSettled?.();
      cur.dispose();
      await swap(map);
      cur = await assembleLevel({
        ...o,
        // The stage's season dresses its trees and sky (M7's December scene on the August crop).
        mission: plan.environment
          ? { ...mission, environment: { ...mission.environment, ...plan.environment } }
          : mission,
        layout: plan.layout,
        map: plan.map,
        hour: hour ?? plan.hour,
      });
      for (const id of shown) cur.observers.showMarker?.(id);
      swaps++;
      note = null;
      currentStage = stage;
    } catch (error) {
      note = `stage ${stage} failed: ${error instanceof Error ? error.message : String(error)}`;
      log.error(`level: ${note}`);
      currentStage = stage;
    } finally {
      swapping = false;
    }
  };

  const disposers: Array<() => void> = [
    engine.addFrameSystem('level-stage', () => {
      if (swapping) return;
      const now = stageNow();
      if (now !== null && now !== currentStage) void enter(now);
    }),
    engine.addStateSection('level-stage', () => ({
      stage: currentStage,
      planned: [...plans.keys()],
      swapAvailable: swap !== undefined,
      swaps,
      note,
    })),
  ];

  return {
    get layout() {
      return cur.layout;
    },
    get env() {
      return cur.env;
    },
    observers,
    get beds() {
      return cur.beds;
    },
    previewCutscene: (id, seconds) => cur.previewCutscene(id, seconds),
    endCutscenePreview: () => cur.endCutscenePreview(),
    get offered() {
      return cur.offered;
    },
    stats: () => cur.stats(),
    dispose() {
      for (const d of disposers.splice(0).reverse()) d();
      cur.dispose();
    },
  };
}
