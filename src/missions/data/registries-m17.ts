import type { MissionRegistries } from '../registries';
import { A5_CHARACTERS } from './registries-a5';
import { A6_CHARACTERS, A6_ITEMS } from './registries-a6';
import { SLICE_REGISTRIES } from './registries';

/**
 * Name additions for mission M17, Bemis Heights (Act V). Kept apart from the slice lists in
 * ./registries.ts and from the Act V and VI lists for the reason those files give: the slice lists
 * are the art and audio contract for the slice, so a new id lands here until the art and audio
 * pipelines have built it and the architect folds it into the shared lists.
 *
 * Reused, not repeated: `continental-sergeant` (./registries-a5.ts), `continental-private` and
 * `continental-officer` and `continental-musket` (./registries-a6.ts), and from the slice
 * `militia-man`, `redcoat-officer`, `redcoat-light-infantry`, `redcoat-gunner`, `long-rifle`,
 * `powder-horn`, `bayonet`, `cartridge-box`, `cartridge-box-36`, `brown-bess-short`,
 * `six-pounder`, `horse-officer`, `snd-guns-percy`, `snd-shot-distant` and
 * `snd-volley-regulars`. The script's `snd-field-gun` is not a registered id; the field guns use
 * `snd-guns-percy`, as M15 does.
 *
 * Native content (ADR 0022, docs/research/native-nations.md): none of the ids below dresses a
 * Native person. M17 has no Native actor, group or role (the Native card is narrator-only), so no
 * Native character, outfit or item id is added here.
 *
 * An id here is a name the art team must build or alias; ids stay stable once shipped.
 */

/** Character archetypes (script 8.1; Brunswick dress is an open art gap, UC 5.2). */
export const M17_CHARACTERS = ['rifleman', 'brunswick-grenadier', 'brunswick-officer'] as const;

/** Outfits (`RoleDef.outfit`): the hunting shirt and the plain blue Brunswick coat. */
export const M17_OUTFITS = ['hunting-shirt', 'brunswick-grenadier'] as const;

/** Carried items: the Brunswick musket of the segment role and the garrison. */
export const M17_ITEMS = ['brunswick-musket'] as const;

/** Sound cues the script proposes (script 1.1). No music id: the fight has none. */
export const M17_SOUNDS = [
  'snd-rifle-crack',
  'snd-wheat-rustle',
  'snd-guns-balcarres',
  'snd-huzza-assault',
] as const;

/** The slice registries plus the Act V and VI ids M17 reuses and the M17 additions. */
export const M17_REGISTRIES: MissionRegistries = {
  ...SLICE_REGISTRIES,
  characters: [
    ...(SLICE_REGISTRIES.characters ?? []),
    ...A6_CHARACTERS,
    ...A5_CHARACTERS,
    ...M17_CHARACTERS,
  ],
  outfits: [...(SLICE_REGISTRIES.outfits ?? []), ...M17_OUTFITS],
  items: [...(SLICE_REGISTRIES.items ?? []), ...A6_ITEMS, ...M17_ITEMS],
  sounds: [...(SLICE_REGISTRIES.sounds ?? []), ...M17_SOUNDS],
};
