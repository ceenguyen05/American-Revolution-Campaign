import type { MissionRegistries } from '../registries';
import { M17_OUTFITS, M17_SOUNDS } from './registries-m17';
import { SLICE_REGISTRIES } from './registries';

/**
 * Name additions for mission M21, The Ridge (Act VI). Kept apart from the slice lists in
 * ./registries.ts and from the Act V and VI lists for the reason those files give: the slice lists
 * are the art and audio contract for the slice, so a new id lands here until the art and audio
 * pipelines have built it and the architect folds it into the shared lists.
 *
 * Reused, not repeated: from ./registries-m17.ts the `hunting-shirt` outfit and the sound list
 * (`snd-rifle-crack` is the one M21 plays), and from the slice `militia-man`, `redcoat-officer`,
 * `civilian-artisan`, `long-rifle`, `powder-horn`, `militia-musket`, `brown-bess-short`, `bayonet`,
 * `cartridge-box`, `cartridge-box-36`, `horse-officer` and `snd-shot-distant`.
 *
 * Native content (ADR 0022, docs/research/native-nations.md): none of the ids below dresses a
 * Native person. M21 has no Native actor, group or role (the Catawba note is narrator-only), so no
 * Native character, outfit, item or sound id is added here and no `camp` is set anywhere. The
 * climbers' shout `snd-yell-climb` is a men's shout and not a Native sound.
 *
 * An id here is a name the art team must build or alias; ids stay stable once shipped.
 */

/** Character archetypes (script 8.2; dress is an open art gap, the first pass is plain). */
export const M21_CHARACTERS = ['loyalist-militia', 'loyalist-provincial'] as const;

/** Outfits (`RoleDef.outfit`): the Loyalist militiaman of the crest segment. */
export const M21_OUTFITS = ['loyalist-militia'] as const;

/** Sound cues the script proposes (script 1.2). No music id: the fight has none. */
export const M21_SOUNDS = [
  'snd-yell-climb',
  'snd-whistle-silver',
  'snd-bayonet-rock',
  'snd-volley-ragged',
  'snd-woods-drip',
] as const;

/** The slice registries plus the M17 ids M21 reuses and the M21 additions. */
export const M21_REGISTRIES: MissionRegistries = {
  ...SLICE_REGISTRIES,
  characters: [...(SLICE_REGISTRIES.characters ?? []), ...M21_CHARACTERS],
  outfits: [...(SLICE_REGISTRIES.outfits ?? []), ...M17_OUTFITS, ...M21_OUTFITS],
  items: [...(SLICE_REGISTRIES.items ?? [])],
  sounds: [...(SLICE_REGISTRIES.sounds ?? []), ...M17_SOUNDS, ...M21_SOUNDS],
};
