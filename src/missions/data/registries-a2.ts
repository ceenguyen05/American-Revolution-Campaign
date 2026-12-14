import type { MissionRegistries } from '../registries';
import { SLICE_REGISTRIES } from './registries';
import { M16_CHARACTERS, M16_ITEMS } from './registries-m16';

/**
 * Name additions for Act II (M4, Rain on the Great Meadows; M5, The Flying Column; and M6, Edge Hill). Kept apart from the slice lists in ./registries.ts for the reason ./registries-a3.ts
 * gives: those lists are the art and audio contract for the slice, so a new id lands here until the
 * art and audio pipelines have built it and the architect folds it into the shared lists.
 *
 * Native content (ADR 0021, 0022; docs/research/native-nations.md 2.1 to 2.5): no id here is a
 * nation costume. `seneca-man` and `oneida-man` (M16's pools) dress the Half King and Monacatoocha
 * and nobody else; every other Native figure is `trade-cloth-man`, the plain trade-cloth kit of the
 * NPS Fort Necessity guidelines (linen shirt, wool breechclout, leggings, garters, moccasins,
 * matchcoat; native-nations.md 2.2), with no paint as a villain marker, no feather war bonnet, no
 * scalping prop and no regalia. No source gives the dress of any named man on 28 May or 3 July, so
 * every build is provisional. A nation id never means a nation face: the heads vary person to
 * person. There is no id for a war cry, a drum or Native music, and none may be added for Act II
 * (the M4 data test checks it).
 *
 * An id here is a name the art team must build or alias (or the engine must resolve); ids stay
 * stable once shipped.
 */

/**
 * Character archetypes. `virginia-provincial` is a private of the Virginia Regiment (no source gives
 * the regiment's dress in 1754; the provincial kit of uniforms-and-clothing.md governs and the note
 * says so). `french-marine` and `canadian-militia` are Villiers's and Jumonville's men (no gear list
 * was found). The South Carolina Independent Company reuses the slice `redcoat-line-infantry`.
 */
export const A2_CHARACTERS = [
  'virginia-provincial',
  'french-marine',
  'canadian-militia',
  'trade-cloth-man',
  // M6: the 42nd (Royal Highland) and the other regiments of Bouquet's column in plain Highland and line dress
  'highland-soldier',
] as const;

/**
 * Outfits (`RoleDef.outfit`): the Virginia private's plain provincial kit (M4, M5) and the M6
 * packhorse driver's working clothes (a civilian, not a soldier; no source gives drivers' dress in
 * 1763, so the outfit is plain linen and wool with a broad hat and nothing else).
 */
export const A2_OUTFITS = ['virginia-provincial', 'packhorse-driver'] as const;

/**
 * Sound cues the Act II scripts propose. Rain, wet powder, swivel guns and French drums at the
 * parley (a drum of the French line, never Native music); no whoop, war cry or flute.
 */
export const A2_SOUNDS = [
  // M4 Rain on the Great Meadows
  'snd-rain-forest',
  'snd-rain-heavy',
  'snd-swivel-gun',
  'snd-drum-french',
  'snd-volley-small',
  'snd-musket-wet',
  'snd-trench-water',
  // M5 The Flying Column (British drums and fifes at the ford; no Native drum, cry or music)
  'snd-drums-fifes',
  'snd-volley-heavy',
  'snd-teams-carts',
  'snd-river-crossing',
  // M6 Edge Hill
  'snd-horses-bolt',
  'snd-fire-scattered',
  'snd-night-hill',
] as const;

/** The slice registries plus M16's two Haudenosaunee pools and trade gun, and the Act II additions. */
export const A2_REGISTRIES: MissionRegistries = {
  ...SLICE_REGISTRIES,
  characters: [...(SLICE_REGISTRIES.characters ?? []), ...M16_CHARACTERS, ...A2_CHARACTERS],
  outfits: [...(SLICE_REGISTRIES.outfits ?? []), ...A2_OUTFITS],
  items: [...(SLICE_REGISTRIES.items ?? []), ...M16_ITEMS],
  sounds: [...(SLICE_REGISTRIES.sounds ?? []), ...A2_SOUNDS],
};
