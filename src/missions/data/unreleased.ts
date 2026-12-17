import type { MissionDef } from '../schema';

/**
 * Missions whose data is written and tested but not yet playable. All 24 are released (they are
 * exported by `data/index.ts`), so the list is empty. A future mission is written here first and
 * moved to the index when its art, level and engine work lands. Nothing in `src/app` or
 * `src/ui` imports this file.
 */
export const UNRELEASED_MISSIONS: readonly MissionDef[] = [];
