import type { MissionRegistries } from '../registries';
import { A5_CHARACTERS } from './registries-a5';
import { A6_CHARACTERS, A6_ITEMS, A6_OUTFITS } from './registries-a6';
import { SLICE_REGISTRIES } from './registries';

/**
 * Name additions for mission M23, Redoubt 10 (Act VI). Kept apart from the slice lists in
 * ./registries.ts and from the Act V and VI lists for the reason those files give: the slice lists
 * are the art and audio contract for the slice, so a new id lands here until the art and audio
 * pipelines have built it and the architect folds it into the shared lists.
 *
 * Reused, not repeated: `continental-private` and `continental-officer` (./registries-a6.ts, with
 * the outfit `continental-light-infantry` and the item `continental-musket`), `hessian-musketeer`
 * (./registries-a5.ts), and from the slice `redcoat-officer`, `redcoat-line-infantry`,
 * `civilian-farmer`, `civilian-artisan`, `civilian-woman-working`, `brown-bess-short`, `bayonet`,
 * `camp-axe`, `cartridge-box`, `cartridge-box-36`, `horse-bay`, `horse-saddle`, `horse-officer`,
 * `snd-volley-regulars`, `snd-shot-distant`, `snd-huzza-regulars` and `snd-drum-muster`.
 *
 * Native content (ADR 0022, ADR 0026 item 5): none. M23 has no Native actor, group, role, card or
 * word, so no id below dresses a Native person and no `camp` is set anywhere.
 *
 * An id here is a name the art team must build or alias; ids stay stable once shipped.
 */

/** Character archetypes (script 8; dress is an open art gap, the first pass recolours the pools). */
export const M23_CHARACTERS = [
  'continental-sapper',
  'continental-line',
  'french-grenadier',
  'french-officer',
  'french-pioneer',
] as const;

/** Outfits (`RoleDef.outfit`): the Gâtinais grenadier of the French segment. */
export const M23_OUTFITS = ['french-grenadier'] as const;

/** Carried items: the French infantry musket. */
export const M23_ITEMS = ['charleville-musket'] as const;

/** Sound cues the script proposes (script 1.2). No music: the assault and the surrender have none. */
export const M23_SOUNDS = [
  'snd-bombard-distant',
  'snd-shells-signal',
  'snd-grenade-crack',
  'snd-cheer-french',
  'snd-drum-march-slow',
] as const;

/** The slice registries plus the Act V and VI ids M23 reuses and the M23 additions. */
export const M23_REGISTRIES: MissionRegistries = {
  ...SLICE_REGISTRIES,
  characters: [
    ...(SLICE_REGISTRIES.characters ?? []),
    ...A6_CHARACTERS,
    ...A5_CHARACTERS,
    ...M23_CHARACTERS,
  ],
  outfits: [...(SLICE_REGISTRIES.outfits ?? []), ...A6_OUTFITS, ...M23_OUTFITS],
  items: [...(SLICE_REGISTRIES.items ?? []), ...A6_ITEMS, ...M23_ITEMS],
  sounds: [...(SLICE_REGISTRIES.sounds ?? []), ...M23_SOUNDS],
};
