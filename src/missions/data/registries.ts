import type { MissionRegistries } from '../registries';

/**
 * Name registries for the vertical slice (missions M10, M11 and M12).
 *
 * Every list is the slice contract that the art and engine pipelines adopt: an id here is
 * a name the art team must build or alias and the engine must resolve, and ids stay stable
 * once shipped. Mission data is validated against these lists (`validateMission`), so a
 * typo in a mission file fails a unit test instead of a level build. Ids are kebab-case,
 * except `hero_m`, which is the hero rig's existing art name.
 *
 * Later missions add to these lists; they never rename an entry.
 */

/**
 * Character archetypes (`ActorDef.character`, `GroupDef.character`). An archetype carries
 * its own body family, wardrobe and face pool, because the schema gives an actor one
 * character id and no outfit field. Unique heads (Warren, Hancock, Adams, Dawes, Munroe,
 * Mitchell, Prescott, Davis, Buttrick) are bound to the actor id by the art pipeline.
 */
export const SLICE_CHARACTERS = [
  // Art names that exist today
  'hero_m',
  // Shared across the slice (M11 and M12 cast tables)
  'militia-man',
  'redcoat-officer',
  'redcoat-light-infantry',
  'redcoat-grenadier',
  'redcoat-drummer',
  'redcoat-line-infantry',
  'redcoat-gunner',
  // M10: Boston, the road and Lexington
  'redcoat-sergeant',
  'civilian-gentleman',
  'civilian-artisan',
  'civilian-farmer',
  'civilian-woman-working',
  'civilian-woman-middling',
  'civilian-boy',
  'sailor',
  'naval-watch',
  // ART-23 pools (every shared character pool the common pack carries, so a script may name any)
  'continental-private',
  'continental-officer',
  'continental-sergeant',
  'continental-artillery',
  'continental-dragoon',
  'continental-light-infantry',
  'continental-line',
  'continental-sapper',
  'militia-officer',
  'militia-winter',
  'rifleman',
  'redcoat-gunner',
  'british-dragoon',
  'british-dragoon-officer',
  'brunswick-grenadier',
  'brunswick-officer',
  'french-grenadier',
  'french-officer',
  'french-pioneer',
  'hessian-musketeer',
  'loyalist-militia',
  'loyalist-provincial',
  'woman-with-army',
] as const;

/**
 * Outfits (`RoleDef.outfit`): what a playable role wears. Names follow the outfit table in
 * docs/research/uniforms-and-clothing.md section 9.1. The M11 and M12 cast tables also name
 * the non-playable wardrobes below, so they are listed here too.
 */
export const SLICE_OUTFITS = [
  // Playable in the slice
  'civilian-surtout',
  'militia-minuteman',
  'british-light-infantry',
  // Wardrobes named by the cast tables
  'civilian-gentleman',
  'civilian-artisan',
  'male-civilian-farmer',
  'sailor',
  'british-officer',
  'british-grenadier',
  'british-drummer',
  'british-line-infantry',
  'british-gunner',
] as const;

/** Carried items (`RoleDef.loadout`, `GroupDef.loadout`). */
export const SLICE_ITEMS = [
  // M10
  'horse-pistol',
  'hand-lantern',
  'halberd',
  // M11 and M12
  'militia-musket',
  'cartridge-box',
  'cartridge-box-36',
  'powder-horn',
  'brown-bess-long',
  'brown-bess-short',
  // E-21b (M17): the player's rifle, tuned in `FIREARMS`.
  'long-rifle',
  'bayonet',
  'camp-axe',
  'six-pounder',
] as const;

/** Mounts (`RoleDef.mount`, `ActorDef.mount`): one shared horse mesh with colour variants. */
export const SLICE_MOUNTS = ['horse-bay', 'horse-saddle', 'horse-officer'] as const;

/**
 * Sound cues for the `playSound` action. M10 and M11 ids are final; M12 ids are the
 * proposals in its script and become final when that mission is built.
 */
export const SLICE_SOUNDS = [
  // M10 The Midnight Ride
  'snd-oars-water',
  'snd-hooves-road',
  'snd-hooves-causeway',
  'snd-dog-bark',
  'snd-door-knock',
  'snd-lantern-clink',
  'snd-bell-distant',
  'snd-alarm-gun',
  // M11 The Green
  'snd-drum-muster',
  'snd-shot-unseen',
  'snd-volley-regulars',
  'snd-drum-cease-fire',
  'snd-huzza-regulars',
  'snd-shot-distant',
  // M12 The Bridge and the Road Back
  'snd-bell-concord',
  'snd-fife-cockade',
  'snd-three-shots-splash',
  'snd-volley-bridge-british',
  'snd-volley-bridge-militia',
  'snd-fife-cut',
  'snd-volley-meriam-militia',
  'snd-guns-percy',
  'snd-huzza-flank',
  'snd-brook',
] as const;

export const SLICE_REGISTRIES: MissionRegistries = {
  characters: SLICE_CHARACTERS,
  outfits: SLICE_OUTFITS,
  items: SLICE_ITEMS,
  mounts: SLICE_MOUNTS,
  sounds: SLICE_SOUNDS,
};
