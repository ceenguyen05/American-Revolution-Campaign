import type { MissionRegistries } from '../registries';
import { A5_CHARACTERS, A5_OUTFITS } from './registries-a5';
import { A6_CHARACTERS, A6_ITEMS } from './registries-a6';
import { SLICE_REGISTRIES } from './registries';

/**
 * Name additions for mission M18, The Winter Camp (Act V). Kept apart from the slice lists in
 * ./registries.ts and from the Act V and VI lists for the reason those files give: the slice lists
 * are the art and audio contract for the slice, so a new id lands here until the art and audio
 * pipelines have built it and the architect folds it into the shared lists.
 *
 * Reused, not repeated: `continental-sergeant` (./registries-a5.ts), `continental-worn`
 * (./registries-a5.ts), `continental-private`, `continental-officer` and `continental-musket`
 * (./registries-a6.ts), and from the slice `civilian-farmer`, `civilian-artisan`,
 * `civilian-woman-working`, `cartridge-box` and `snd-drum-muster`. The script's `snd-fife-drill`
 * is not added: no trigger plays it (the drill uses the drum, as the script's trigger table has it).
 *
 * Native content (ADR 0022, docs/research/native-nations.md): none of the ids below dresses a
 * Native person. M18 has no Native actor, group or role (the Oneida card is narrator-only), so no
 * Native character, outfit or item id is added here and no `camp` is set anywhere.
 *
 * An id here is a name the art team must build or alias; ids stay stable once shipped.
 */

/** Outfits (`RoleDef.outfit`): the working gown, apron and cap of the segment role. */
export const M18_OUTFITS = ['woman-with-army'] as const;

/** Sound cues the script proposes (script 1.2). */
export const M18_SOUNDS = ['snd-axe-chop', 'snd-cough', 'snd-roof-drip', 'snd-creek-ice'] as const;

/** The slice registries plus the Act V and VI ids M18 reuses and the M18 additions. */
export const M18_REGISTRIES: MissionRegistries = {
  ...SLICE_REGISTRIES,
  characters: [...(SLICE_REGISTRIES.characters ?? []), ...A6_CHARACTERS, ...A5_CHARACTERS],
  outfits: [...(SLICE_REGISTRIES.outfits ?? []), ...A5_OUTFITS, ...M18_OUTFITS],
  items: [...(SLICE_REGISTRIES.items ?? []), ...A6_ITEMS],
  sounds: [...(SLICE_REGISTRIES.sounds ?? []), ...M18_SOUNDS],
};
