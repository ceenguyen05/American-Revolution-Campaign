import type { MissionRegistries } from '../registries';
import { A6_CHARACTERS, A6_ITEMS } from './registries-a6';
import { SLICE_REGISTRIES } from './registries';

/**
 * Name additions for Act V (mission M15, Crossing the Ice). Kept apart from the slice lists in
 * ./registries.ts on purpose, as ./registries-a4.ts and ./registries-a6.ts are: those lists are
 * the art and audio contract for the slice, and the audio recipe test walks every `SLICE_SOUNDS`
 * id, so a new id lands here until the art and audio pipelines have built it and the architect
 * folds it into the shared lists.
 *
 * `continental-private`, `continental-officer`, `continental-artillery` and `continental-musket`
 * are the Act VI additions (ART-07, the Continental body family) and are reused, not repeated.
 * `snd-oars-water`, `snd-shot-distant`, `snd-guns-percy`, `snd-volley-regulars` and
 * `snd-volley-bridge-militia` already exist in the slice list.
 *
 * An id here is a name the art team must build or alias (or the engine must resolve); ids stay
 * stable once shipped. The boat profile `durham-m15` is NOT listed: it joins the engine's boat
 * registry with engine task E-20 (ADR 0019), and the data names no profile until then.
 */

/** Character archetypes (script 8.1; the Hessian and sergeant looks are art requests). */
export const A5_CHARACTERS = [
  'continental-sergeant',
  'hessian-musketeer',
  'hessian-officer',
  'hessian-gunner',
] as const;

/** Outfits (`RoleDef.outfit`): the worn Continental private and the Hessian musketeer. */
export const A5_OUTFITS = ['continental-worn', 'hessian-musketeer'] as const;

/** Carried items. */
export const A5_ITEMS = ['hessian-musket'] as const;

/**
 * Sound cues the script proposes (script 1.2): ice on the hulls, sleet and wind, canister in the
 * street, glass breaking, the Hessian alarm drum and the one drum of the surrender.
 */
export const A5_SOUNDS = [
  'snd-ice-scrape',
  'snd-sleet-wind',
  'snd-canister',
  'snd-window-break',
  'snd-drum-alarm',
  'snd-drum-ground',
] as const;

/** The slice registries plus the Act V additions (and the Act VI Continental ids it reuses). */
export const A5_REGISTRIES: MissionRegistries = {
  ...SLICE_REGISTRIES,
  characters: [...(SLICE_REGISTRIES.characters ?? []), ...A6_CHARACTERS, ...A5_CHARACTERS],
  outfits: [...(SLICE_REGISTRIES.outfits ?? []), ...A5_OUTFITS],
  items: [...(SLICE_REGISTRIES.items ?? []), ...A6_ITEMS, ...A5_ITEMS],
  sounds: [...(SLICE_REGISTRIES.sounds ?? []), ...A5_SOUNDS],
};
