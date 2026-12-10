import type { MissionRegistries } from '../registries';
import { A4_CHARACTERS } from './registries-a4';
import { SLICE_REGISTRIES } from './registries';

/**
 * Name additions for mission M16, Oriskany (Act V). Kept apart from the slice lists in
 * ./registries.ts and from ./registries-a5.ts (the M15 additions) for the reason those files give:
 * the slice lists are the art and audio contract for the slice, so a new id lands here until the
 * art and audio pipelines have built it and the architect folds it into the shared lists.
 *
 * `militia-officer` (Act IV) and the slice's `militia-man`, `civilian-farmer`, `militia-musket`,
 * `cartridge-box`, `powder-horn`, `brown-bess-long`, `bayonet` and `horse-saddle` are reused, not
 * repeated.
 *
 * Native content (ADR 0022, docs/research/native-nations.md, docs/research/native-dress-oriskany.md):
 * the Oneida, Seneca and Mohawk figures are named for their nation, but they share one plain
 * Haudenosaunee trade-cloth kit, because no source dresses the three nations apart. A nation id
 * never means a nation face: the pool heads vary person to person. There is no id for paint, a
 * feather, regalia, a drum, a whoop or Native music, and none may be added for this mission (the
 * M16 data test checks it).
 * An id here is a name the art team must build or alias; ids stay stable once shipped.
 */

/** Character archetypes (script 8.1; the heads are pool faces, never one shared template). */
export const M16_CHARACTERS = [
  'oneida-man',
  'oneida-woman',
  'seneca-man',
  'mohawk-man',
  'loyalist-provincial',
] as const;

/**
 * Outfits (`RoleDef.outfit`): the militia farmer and the plain Haudenosaunee trade-cloth kit. The
 * woman's cut, `haudenosaunee-trade-cloth-f`, is the id art adds to `SEX_OUTFIT_VARIANTS` for a
 * player who picks a woman in the Oneida segments (native-dress-oriskany.md 3.4 and 6).
 */
export const M16_OUTFITS = [
  'militia-farmer',
  'haudenosaunee-trade-cloth',
  'haudenosaunee-trade-cloth-f',
] as const;

/** Carried items: the trade gun of the Oneida role and the Native groups. */
export const M16_ITEMS = ['trade-gun'] as const;

/**
 * Sound cues the script proposes (script 1.2). No whoop, drum, flute or Native music id.
 */
export const M16_SOUNDS = [
  'snd-thunder',
  'snd-rain-loop',
  'snd-wagons',
  'snd-creek',
  'snd-melee-close',
  'snd-musket-ragged',
  'snd-wounded-calls',
] as const;

/** The slice registries plus the Act IV militia officer and the M16 additions. */
export const M16_REGISTRIES: MissionRegistries = {
  ...SLICE_REGISTRIES,
  characters: [...(SLICE_REGISTRIES.characters ?? []), ...A4_CHARACTERS, ...M16_CHARACTERS],
  outfits: [...(SLICE_REGISTRIES.outfits ?? []), ...M16_OUTFITS],
  items: [...(SLICE_REGISTRIES.items ?? []), ...M16_ITEMS],
  sounds: [...(SLICE_REGISTRIES.sounds ?? []), ...M16_SOUNDS],
};
