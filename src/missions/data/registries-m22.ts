import type { MissionRegistries } from '../registries';
import { A5_CHARACTERS } from './registries-a5';
import { A6_CHARACTERS, A6_ITEMS } from './registries-a6';
import { M17_SOUNDS } from './registries-m17';
import { SLICE_REGISTRIES } from './registries';

/**
 * Name additions for mission M22, Cowpens (Act VI). Kept apart from the slice lists in
 * ./registries.ts and from the Act V and VI lists for the reason those files give: the slice lists
 * are the art and audio contract for the slice, so a new id lands here until the art and audio
 * pipelines have built it and the architect folds it into the shared lists.
 *
 * Reused, not repeated: `continental-private`, `continental-officer` and `continental-musket`
 * (./registries-a6.ts), `snd-rifle-crack` (./registries-m17.ts, with the other M17 sounds), and
 * from the slice `militia-man`, `civilian-gentleman`, `redcoat-light-infantry`,
 * `redcoat-line-infantry`, `redcoat-gunner`, `militia-musket`, `powder-horn`, `cartridge-box`,
 * `cartridge-box-36`, `brown-bess-short`, `bayonet`, `horse-bay`, `horse-officer`,
 * `snd-hooves-road`, `snd-drum-muster`, `snd-volley-regulars`, `snd-volley-bridge-militia` and
 * `snd-huzza-regulars`. The green Legion infantry variant the script lists is not added: the
 * centre group uses `redcoat-light-infantry` until art builds one (an open gap).
 *
 * Native content (ADR 0022, docs/research/native-nations.md): none of the ids below dresses a
 * Native person. M22 has no Native actor, group or role (the Cherokee card is narrator-only), so no
 * Native character, outfit or item id is added here and no `camp` is set anywhere.
 *
 * An id here is a name the art team must build or alias; ids stay stable once shipped.
 */

/** Character archetypes (script 8; dress is an open art gap, the first pass recolours the pools). */
export const M22_CHARACTERS = [
  'continental-dragoon',
  'british-dragoon',
  'british-dragoon-officer',
  'british-highlander',
] as const;

/** Outfits (`RoleDef.outfit`): the winter dress of a South Carolina militiaman (script 1). */
export const M22_OUTFITS = ['militia-winter'] as const;

/** Carried items: the two small British field guns. */
export const M22_ITEMS = ['grasshopper-3pdr'] as const;

/** Sound cues the script proposes (script 1.2). No music id: the fight has none. */
export const M22_SOUNDS = [
  'snd-camp-night',
  'snd-grasshopper-gun',
  'snd-bagpipes-distant',
  'snd-bugle-charge',
] as const;

/** The slice registries plus the Act V and VI ids M22 reuses and the M22 additions. */
export const M22_REGISTRIES: MissionRegistries = {
  ...SLICE_REGISTRIES,
  characters: [
    ...(SLICE_REGISTRIES.characters ?? []),
    ...A6_CHARACTERS,
    ...A5_CHARACTERS,
    ...M22_CHARACTERS,
  ],
  outfits: [...(SLICE_REGISTRIES.outfits ?? []), ...M22_OUTFITS],
  items: [...(SLICE_REGISTRIES.items ?? []), ...A6_ITEMS, ...M22_ITEMS],
  sounds: [...(SLICE_REGISTRIES.sounds ?? []), ...M17_SOUNDS, ...M22_SOUNDS],
};
