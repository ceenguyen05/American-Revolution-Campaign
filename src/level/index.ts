/**
 * Level assembly entry (L-01, L-02). One lazy chunk: the mission boot imports it only to look for a
 * layout; a mission whose map has none keeps the generic test scene.
 */
import type { Heightmap } from '../core/terrain/heightmap';
import { START_STAGE, type MapDef, type MissionDef } from '../missions/schema';
import { allLayouts, layoutFor, layoutIds } from './layouts';
import type { LevelLayout } from './layout';
import { levelHeightmap } from './terrain';
import { readSexPick } from './assemble';
import { resolvePlayerLook } from '../gameplay/mission/player-look';

// The mission boot calls `assembleLevel`: it is the stage-following level (staged.ts), which for a
// one-stage mission is the plain level of `assemble.ts` (`assembleSingleLevel`).
export { assembleStaged as assembleLevel, stagePlans } from './staged';
export { assembleLevel as assembleSingleLevel } from './assemble';
export type { AssembleOptions, LevelHandle, LevelStats } from './assemble';
export type { StagedOptions, StagePlan, TerrainSwap } from './staged';
export { allLayouts, layoutFor, layoutIds };
export type { LevelLayout } from './layout';

/** What the scene needs before it starts: the layout and the ground it stands on. */
export interface PreparedLevel {
  layout: LevelLayout;
  map: Heightmap;
}

/**
 * The layout and heightmap for a mission's first map, or null when its terrain has no layout.
 * Playtest switch (with `?test=1`): `?levelStage=<stage id>` dresses that stage's layout on the
 * first load, for looking at a later stage before the scene can swap its ground at the handoff.
 */
export function prepareLevel(def: MissionDef): PreparedLevel | null {
  const stage = playtestStage(def);
  return prepareMap(def, stage?.map ?? def.map, stage?.id);
}

function playtestStage(def: MissionDef): { id: string; map: MapDef } | null {
  if (typeof location === 'undefined') return null;
  const params = new URLSearchParams(location.search);
  const id = params.get('levelStage');
  if (!id || params.get('test') !== '1') return null;
  const found = stageMap(def, id);
  return found ? { id, map: found.map } : null;
}

/** The layout and heightmap for one of the mission's maps (the first or a stage's). */
export function prepareMap(def: MissionDef, map: MapDef, stage?: string): PreparedLevel | null {
  const layout = layoutFor(map.terrain, def.id, stage);
  if (!layout) return null;
  return { layout, map: levelHeightmap(layout, map.sizeMeters) };
}

/**
 * The body the player has in this mission, for the scene's rig (`rigForSex`): a fixed-sex role keeps
 * its sex, a `choice` role takes the saved pick (`SaveData.sexPick`), male when none. Reads the
 * campaign save, so the mission boot awaits it before the scene starts; any failure is male.
 */
export async function playerSexFor(def: MissionDef): Promise<'male' | 'female'> {
  return resolvePlayerLook(def.role, await readSexPick(def.id)).sex;
}

/** The map and start hour of a stage id (`START_STAGE` is the first map), or null if unknown. */
export function stageMap(def: MissionDef, stage: string): { map: MapDef; hour: number } | null {
  if (stage === START_STAGE) return { map: def.map, hour: def.environment.startHour };
  const s = def.stages?.find((x) => x.id === stage);
  return s ? { map: s.map, hour: s.environment?.startHour ?? def.environment.startHour } : null;
}

// Ship kit (L-04): the title scene places the Somerset through these too.
export { loadShipKit, placeShip, parseShipKit, SOMERSET_ID, SOMERSET_KIT } from './ship';
export type { ShipHandle, ShipKit, ShipPlacement } from './ship';
