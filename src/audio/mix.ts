/** Mix settings for the recipes written in ./sounds, by id (the others carry their own). */
import type { RecipeMix } from './recipe';

// Two takes each: a battle plays the same volley many times, and the second take breaks the loop.
const gunfire: RecipeMix = { travel: true, send: 0.25, variants: 2, jitter: 0.03 };
const ordnance: RecipeMix = { travel: true, send: 0.3 };
/** Repeats back to back while a looping bed runs, or sounds again and again in a scene. */
const bed: RecipeMix = { jitter: 0.02 };

export const MIX: Readonly<Record<string, RecipeMix>> = {
  'snd-shot-unseen': gunfire,
  'snd-shot-distant': gunfire,
  'snd-rifle-crack': { travel: true, send: 0.35, variants: 2, jitter: 0.04 },
  'snd-volley-regulars': gunfire,
  'snd-volley-small': gunfire,
  'snd-volley-heavy': gunfire,
  'snd-volley-ragged': gunfire,
  'snd-volley-bridge-british': gunfire,
  'snd-volley-bridge-militia': gunfire,
  'snd-volley-meriam-militia': gunfire,
  'snd-musket-ragged': gunfire,
  'snd-shots-ragged': gunfire,
  'snd-alarm-gun': ordnance,
  'snd-ship-gun': ordnance,
  'snd-swivel-gun': ordnance,
  'snd-gun-fire': { travel: true, send: 0.3, variants: 3, jitter: 0.03 },
  'snd-canister': ordnance,
  'snd-grenade-crack': { travel: true, send: 0.3, variants: 2, jitter: 0.05 },
  'snd-door-knock': { send: 0.15 },
  'snd-dog-bark': { send: 0.3, variants: 3, jitter: 0.04 },
  'snd-timber-fall': { send: 0.2 },
  'snd-chest-break': { send: 0.1 },
  'snd-wade-step': { variants: 4, jitter: 0.08 },
  'snd-oars-water': bed,
  'snd-rain-loop': bed,
  'snd-brook': bed,
  'snd-creek': bed,
  'snd-creek-ice': bed,
  'snd-ford-water': bed,
  'snd-woods-day': bed,
  'snd-woods-evening': bed,
  'snd-woods-drip': bed,
  'snd-night-hill': bed,
  'snd-night-pines': bed,
  'snd-camp-night': bed,
  'snd-camp-fire': bed,
  'snd-fire-crackle': bed,
  'snd-wind-harbour': bed,
  'snd-sleet-wind': bed,
  'snd-gale-rigging': bed,
  'snd-wheat-rustle': bed,
  'snd-lap-water': bed,
  'snd-ship-timbers': bed,
  'snd-ship-creak': bed,
  'snd-trench-water': bed,
};
