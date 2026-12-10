import type { MissionRegistries } from '../registries';
import { SLICE_REGISTRIES } from './registries';

/**
 * Name additions for Act IV (missions M13, Breed's Hill, and M14, The Night Crossing). Kept apart from the slice lists in
 * ./registries.ts on purpose, as ./registries-a6.ts is: those lists are the art and audio
 * contract for the slice, and the audio recipe test walks every `SLICE_SOUNDS` id, so a new id
 * lands here until the art and audio pipelines have built it and the architect folds it into
 * the shared lists.
 *
 * An id here is a name the art team must build or alias (or the engine must resolve); ids stay
 * stable once shipped. Mission data is validated against `A4_REGISTRIES` (`validateMission`).
 */

/** Character archetypes (script 8.1; the officer look is an art request, stand-in `civilian-gentleman`). */
export const A4_CHARACTERS = ['militia-officer'] as const;

/**
 * Sound cues the scripts propose (M13 script 1.2; M14 script 1.3). `snd-volley-bridge-militia`,
 * `snd-drum-muster`, `snd-volley-regulars` and `snd-huzza-regulars` already exist in the slice
 * list and are reused, as are `snd-oars-water` and `snd-lantern-clink` (M10). The M14 ids are
 * the river night: rain on water, water at the boat, men filing down Ferry Road, and the
 * covering force's shovels far off (optional, cut first). `snd-wind-gale` (M14 script 1.3) is
 * not used by the data and stays out until a trigger needs it.
 */
export const A4_SOUNDS = [
  'snd-ship-gun',
  'snd-ship-impact',
  'snd-drum-advance',
  'snd-wall-melee',
  'snd-fire-town',
  // M14 The Night Crossing
  'snd-rain-river',
  'snd-lap-water',
  'snd-voices-stairs',
  'snd-shovels-far',
] as const;

/** The slice registries plus the Act IV additions. */
export const A4_REGISTRIES: MissionRegistries = {
  ...SLICE_REGISTRIES,
  characters: [...(SLICE_REGISTRIES.characters ?? []), ...A4_CHARACTERS],
  sounds: [...(SLICE_REGISTRIES.sounds ?? []), ...A4_SOUNDS],
};
