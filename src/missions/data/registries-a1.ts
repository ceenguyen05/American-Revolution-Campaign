import type { MissionRegistries } from '../registries';
import { SLICE_REGISTRIES } from './registries';

/**
 * Name additions for Act I (M1, The Walk; M2, Eight Weeks Below Deck; and M3, The Road South). Kept apart from the slice lists in ./registries.ts for the reason ./registries-a3.ts
 * gives: those lists are the art and audio contract for the slice, so a new id lands here until the
 * art and audio pipelines have built it and the architect folds it into the shared lists.
 *
 * Native content (M1; ADR 0022, docs/research/native-nations.md 2.2, 2.3 and 2.7): the Lenape man and
 * woman are PROVISIONAL builds. No source opened for this game describes Lenape dress, hair,
 * houses or work at the Lehigh in 1737 (the Delaware Tribe's clothing pages show early dress only),
 * so the outfit ids name a plain build and never a nation costume: no feathers, paint, regalia,
 * headdress, beadwork pattern, wampum belt or sacred object, and the Haudenosaunee trade-cloth kit
 * is NOT reused (a different nation). A nation id never means a nation face: the pool heads vary
 * person to person. There is no id for a drum, a whoop, a flute or Native music, and none may be
 * added for M1 (the M1 data test checks it). M2 has no Native person, group or role at all.
 *
 * An id here is a name the art team must build or alias (or the engine must resolve); ids stay
 * stable once shipped.
 */

/**
 * Character archetypes. `lenape-man` and `lenape-woman` are the pools for the three observers,
 * the elder, the neighbour, the family and the council at the town (M1). The Penn side uses the
 * slice civilians (`civilian-farmer` for the walkers, `civilian-gentleman` for Smith and the
 * surveyors). M2 reuses the slice civilians, `sailor` and `civilian-boy` for every person aboard
 * and on the neighbouring ships; nobody in M2 has a character of their own. M3 reuses the same
 * civilians for the family, the keeper, the Moravian company and the agent, and draws the passing
 * Haudenosaunee party from the plain `haudenosaunee-trade-cloth` pool that M16 built (one pool, no
 * nation costume: the game names the Haudenosaunee and does not claim a nation for the party).
 */
export const A1_CHARACTERS = ['lenape-man', 'lenape-woman', 'haudenosaunee-trade-cloth'] as const;

/**
 * Outfits (`RoleDef.outfit`). `lenape-plain` is the provisional plain build for the M1 player and
 * `lenape-plain-f` its woman's cut (art adds it to `SEX_OUTFIT_VARIANTS`, as M16 did for
 * `haudenosaunee-trade-cloth-f`): breechcloth, leggings, moccasins and a robe for cold weather
 * for the man, a wrap skirt, leggings and moccasins for the woman (the documented early items in
 * native-nations.md 2.2 and 2.6, no 1737 detail), in plain undyed materials with nothing added.
 *
 * `ulster-emigrant` is the M2 hero's plain wool and linen of a farming or weaving family of Ulster
 * (no source opened gives Ulster dress for 1750; `uniforms-and-clothing.md` governs civilian dress)
 * and `ulster-emigrant-f` its woman's cut (gown, apron, cap, a plain shawl; art adds it to
 * `SEX_OUTFIT_VARIANTS`). M3 uses the same hero and may reuse both.
 */
export const A1_OUTFITS = [
  'lenape-plain',
  'lenape-plain-f',
  'ulster-emigrant',
  'ulster-emigrant-f',
] as const;

/**
 * Sound cues the Act I scripts propose (M1 script 12, M2 script 12). Water, horses, wind, timbers
 * and evening; no drum, whoop, flute or music, and nothing from the camp's "shoutings" (M1; rule 7,
 * native-nations.md 2.1). `snd-oars-water` is a slice id and is reused, not repeated.
 */
export const A1_SOUNDS = [
  // M1 The Walk
  'snd-ford-water',
  'snd-horses-ford',
  'snd-woods-day',
  'snd-woods-evening',
  'snd-rain-light',
  // M2 Eight Weeks Below Deck
  'snd-ship-timbers',
  'snd-ship-bell',
  'snd-gale-rigging',
  'snd-pump-handle',
  'snd-hatch-battened',
  'snd-chains-hull',
  'snd-gulls-river',
  'snd-buyers-murmur',
  // M3 The Road South (`snd-ford-water`, `snd-horses-ford` and the woods ids above are reused)
  'snd-wagon-wheels',
  'snd-camp-fire',
  'snd-store-door',
] as const;

/** The slice registries plus the Act I additions. */
export const A1_REGISTRIES: MissionRegistries = {
  ...SLICE_REGISTRIES,
  characters: [...(SLICE_REGISTRIES.characters ?? []), ...A1_CHARACTERS],
  outfits: [...(SLICE_REGISTRIES.outfits ?? []), ...A1_OUTFITS],
  sounds: [...(SLICE_REGISTRIES.sounds ?? []), ...A1_SOUNDS],
};
