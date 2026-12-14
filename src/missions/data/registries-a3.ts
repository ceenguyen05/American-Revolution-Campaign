import type { MissionRegistries } from '../registries';
import { SLICE_REGISTRIES } from './registries';

/**
 * Name additions for Act III (missions M7, The Distributor; M8, King Street; M9, A Teapot Tonight). Kept apart from the slice lists in ./registries.ts on purpose,
 * as ./registries-a4.ts and ./registries-a6.ts are: those lists are the art and audio contract for
 * the slice, and the audio recipe test walks every `SLICE_SOUNDS` id, so a new id lands here
 * until the art and audio pipelines have built it and the architect folds it into the shared
 * lists.
 *
 * An id here is a name the art team must build or alias (or the engine must resolve); ids stay
 * stable once shipped. Mission data is validated against `A3_REGISTRIES` (`validateMission`).
 */

/**
 * Character archetypes. `tea-party-man` is a Boston tradesman in the 1773 disguise: cloak or blanket,
 * hat, soot and red ochre on the face. It is a costume worn by colonists and never a Native character: no
 * feathers, headdress, beadwork or paint patterns. M7 and M8 draw on the slice civilians, `sailor` and the redcoats.
 */
export const A3_CHARACTERS = ['tea-party-man'] as const;

/**
 * Outfits (`RoleDef.outfit`). `civilian-gown` is the middling Boston woman's working dress of
 * 1770: a plain gown, apron and cap, no stays on show, worn by the M8 bee role.
 */
export const A3_OUTFITS = ['civilian-gown', 'tea-party-disguise'] as const;

/**
 * Sound cues the Act III scripts propose (script 1.2 of each). `snd-bell-distant` and
 * `snd-door-knock` come from the slice lists. M8 reuses `snd-crowd-murmur` and `snd-crowd-roar`.
 */
export const A3_SOUNDS = [
  // M7 The Distributor
  'snd-crowd-murmur',
  'snd-crowd-roar',
  'snd-timber-fall',
  'snd-glass-break',
  'snd-fire-crackle',
  // M8 King Street
  'snd-spinning-wheel',
  'snd-snowball-thud',
  'snd-bells-alarm',
  'snd-shots-ragged',
  'snd-courtroom-murmur',
  // M9 A Teapot Tonight
  'snd-rain-street',
  'snd-ship-creak',
  'snd-chest-break',
  'snd-tea-splash',
  'snd-lock-break',
] as const;

/** The slice registries plus the Act III additions. */
export const A3_REGISTRIES: MissionRegistries = {
  ...SLICE_REGISTRIES,
  characters: [...(SLICE_REGISTRIES.characters ?? []), ...A3_CHARACTERS],
  outfits: [...(SLICE_REGISTRIES.outfits ?? []), ...A3_OUTFITS],
  sounds: [...(SLICE_REGISTRIES.sounds ?? []), ...A3_SOUNDS],
};
