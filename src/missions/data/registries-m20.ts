import type { MissionRegistries } from '../registries';
import { A5_CHARACTERS } from './registries-a5';
import { A6_CHARACTERS, A6_ITEMS } from './registries-a6';
import { SLICE_REGISTRIES } from './registries';

/**
 * Name additions for mission M20, Camden (Act VI). Kept apart from the slice lists in
 * ./registries.ts and from the Act V and VI lists for the reason those files give: the slice lists
 * are the art and audio contract for the slice, so a new id lands here until the art and audio
 * pipelines have built it and the architect folds it into the shared lists.
 *
 * Reused, not repeated: `continental-sergeant` (./registries-a5.ts), `continental-private`,
 * `continental-officer`, `continental-artillery` and `continental-musket` (./registries-a6.ts), and
 * from the slice `militia-man`, `redcoat-line-infantry`, `redcoat-light-infantry`, `militia-musket`,
 * `bayonet`, `cartridge-box`, `cartridge-box-36`, `brown-bess-short`, `six-pounder`, `horse-bay`,
 * `horse-officer`, `snd-shot-unseen`, `snd-hooves-road`, `snd-volley-regulars`,
 * `snd-huzza-regulars` and `snd-drum-muster`. The script's `continental-gunner` is the existing
 * `continental-artillery`, and the British dragoons and the Volunteers of Ireland use the redcoat
 * pool looks until art builds a Legion dragoon look (an open gap).
 *
 * Native content (ADR 0022, docs/research/native-nations.md): none of the ids below dresses a
 * Native person. M20 has no Native actor, group or role (the Catawba card is narrator-only), so no
 * Native character, outfit or item id is added here and no `camp` is set anywhere.
 *
 * An id here is a name the art team must build or alias; ids stay stable once shipped.
 */

/** Outfits (`RoleDef.outfit`): the plain summer dress of a Virginia militiaman (script 8.2). */
export const M20_OUTFITS = ['militia-summer'] as const;

/** Sound cues the script proposes (script 1.2). No music id: the fight has none. */
export const M20_SOUNDS = [
  'snd-night-pines',
  'snd-cannon-six',
  'snd-groan',
  'snd-march-column',
] as const;

/** The slice registries plus the Act V and VI ids M20 reuses and the M20 additions. */
export const M20_REGISTRIES: MissionRegistries = {
  ...SLICE_REGISTRIES,
  characters: [...(SLICE_REGISTRIES.characters ?? []), ...A6_CHARACTERS, ...A5_CHARACTERS],
  outfits: [...(SLICE_REGISTRIES.outfits ?? []), ...M20_OUTFITS],
  items: [...(SLICE_REGISTRIES.items ?? []), ...A6_ITEMS],
  sounds: [...(SLICE_REGISTRIES.sounds ?? []), ...M20_SOUNDS],
};
