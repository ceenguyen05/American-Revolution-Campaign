import type { MissionDef } from '../schema';
import { M1 } from './m01-the-walk';
import { M2 } from './m02-below-deck';
import { M3 } from './m03-road-south';
import { M4 } from './m04-great-meadows';
import { M5 } from './m05-flying-column';
import { M6 } from './m06-edge-hill';
import { M7 } from './m07-the-distributor';
import { M8 } from './m08-king-street';
import { M9 } from './m09-a-teapot-tonight';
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
  M1,
  M2,
  M3,
  M4,
  M5,
  M6,
  M7,
  M8,
  M9,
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

export {
  M1,
  M2,
  M3,
  M4,
  M5,
  M6,
  M7,
  M8,
  M9,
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
};
