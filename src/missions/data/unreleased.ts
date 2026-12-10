import type { MissionDef } from '../schema';
import { M13 } from './m13-breeds-hill';
import { M14 } from './m14-night-crossing';
import { M15 } from './m15-crossing-the-ice';
import { M16 } from './m16-oriskany';
import { M17 } from './m17-bemis-heights';
import { M18 } from './m18-winter-camp';
import { M19 } from './m19-the-hottest-day';
import { M20 } from './m20-camden';
import { M21 } from './m21-the-ridge';
import { M22 } from './m22-cowpens';
import { M23 } from './m23-redoubt-10';
import { M24 } from './m24-evacuation-day';

/**
 * Missions whose data is written and tested but not yet playable. `data/index.ts` is the
 * module the app loads and reads for every exported mission (ADR 0014: a mission with data
 * and an earlier finished mission is open), so these stay out of it until their art, level and
 * engine work lands. Nothing in `src/app` or `src/ui` imports this file.
 */
export const UNRELEASED_MISSIONS: readonly MissionDef[] = [
  M13,
  M14,
  M15,
  M16,
  M17,
  M18,
  M19,
  M20,
  M21,
  M22,
  M23,
  M24,
];

export { M13, M14, M15, M16, M17, M18, M19, M20, M21, M22, M23, M24 };
