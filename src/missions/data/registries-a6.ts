import type { MissionRegistries } from '../registries';
import { SLICE_REGISTRIES } from './registries';

/**
 * Name additions for Act VI (mission M24, Evacuation Day). Kept apart from the slice lists in
 * ./registries.ts on purpose: those lists are the art and audio contract for the slice, and the
 * audio recipe test walks every `SLICE_SOUNDS` id, so a new id lands here until the art and
 * audio pipelines have built it and the architect folds it into the shared lists.
 *
 * An id here is a name the art team must build or alias (or the engine must resolve); ids stay
 * stable once shipped. Mission data is validated against `A6_REGISTRIES` (`validateMission`).
 */

/** Character archetypes (script 8; art queue ART-07, the Continental body family). */
export const A6_CHARACTERS = [
  'continental-private',
  'continental-officer',
  'continental-artillery',
] as const;

/** Outfits (`RoleDef.outfit`): the light infantry coat and the boatman's working dress. */
export const A6_OUTFITS = ['continental-light-infantry', 'civilian-boatman'] as const;

/** Carried items. */
export const A6_ITEMS = ['continental-musket'] as const;

/**
 * Sound cues the script proposes (script 1.2). `snd-drum-muster`, `snd-oars-water` and
 * `snd-hooves-road` already exist in the slice list and are reused.
 */
export const A6_SOUNDS = [
  'snd-crowd-cheer',
  'snd-guns-thirteen',
  'snd-hammer-nails',
  'snd-ledger-pen',
  'snd-wind-harbour',
] as const;

/** The slice registries plus the Act VI additions. */
export const A6_REGISTRIES: MissionRegistries = {
  ...SLICE_REGISTRIES,
  characters: [...(SLICE_REGISTRIES.characters ?? []), ...A6_CHARACTERS],
  outfits: [...(SLICE_REGISTRIES.outfits ?? []), ...A6_OUTFITS],
  items: [...(SLICE_REGISTRIES.items ?? []), ...A6_ITEMS],
  sounds: [...(SLICE_REGISTRIES.sounds ?? []), ...A6_SOUNDS],
};
