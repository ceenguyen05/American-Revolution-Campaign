import type { MissionRegistries } from '../registries';
import { A5_CHARACTERS } from './registries-a5';
import { A6_CHARACTERS, A6_ITEMS } from './registries-a6';
import { SLICE_REGISTRIES } from './registries';

/**
 * Name additions for mission M19, The Hottest Day (Act V). Kept apart from the slice lists in
 * ./registries.ts and from the Act V and VI lists for the reason those files give: the slice lists
 * are the art and audio contract for the slice, so a new id lands here until the art and audio
 * pipelines have built it and the architect folds it into the shared lists.
 *
 * Reused, not repeated: `continental-private` and `continental-officer` (./registries-a6.ts), and
 * from the slice `redcoat-grenadier`, `civilian-artisan`, `civilian-farmer`,
 * `civilian-woman-working`, `six-pounder`, `brown-bess-short`, `bayonet`, `cartridge-box-36`,
 * `horse-officer`, `snd-guns-percy` and `snd-shot-distant`. The script's `snd-field-gun` is not a
 * registered id; the field guns use `snd-guns-percy`, as M15 and M17 do.
 *
 * Native content (ADR 0022, docs/research/native-nations.md): none of the ids below dresses a
 * Native person. M19 has no Native actor, group or role (the Stockbridge caption is narrator-only),
 * so no Native character, outfit or item id is added here and no `camp` is set anywhere.
 *
 * An id here is a name the art team must build or alias; ids stay stable once shipped.
 */

/** Outfits (`RoleDef.outfit`): the summer working dress of the water carrier (a man's and a woman's). */
export const M19_OUTFITS = ['camp-water-carrier'] as const;

/** Carried items: the bucket and the dipper of the weaponless role. */
export const M19_ITEMS = ['water-bucket', 'dipper'] as const;

/** Sound cues the script proposes (script 1.2). No music id: the duel has none. */
export const M19_SOUNDS = [
  'snd-cannon-duel',
  'snd-canister',
  'snd-rail-splinter',
  'snd-water-fill',
  'snd-water-pour',
] as const;

/** The slice registries plus the Act V and VI ids M19 reuses and the M19 additions. */
export const M19_REGISTRIES: MissionRegistries = {
  ...SLICE_REGISTRIES,
  characters: [...(SLICE_REGISTRIES.characters ?? []), ...A6_CHARACTERS, ...A5_CHARACTERS],
  outfits: [...(SLICE_REGISTRIES.outfits ?? []), ...M19_OUTFITS],
  items: [...(SLICE_REGISTRIES.items ?? []), ...A6_ITEMS, ...M19_ITEMS],
  sounds: [...(SLICE_REGISTRIES.sounds ?? []), ...M19_SOUNDS],
};
