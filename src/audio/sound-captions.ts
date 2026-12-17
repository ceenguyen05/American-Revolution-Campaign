/**
 * Captions for the sounds that matter to play (L-52 hook): a short label, and where it came from
 * relative to the way the player faces. Only events are named here; beds, footsteps and room tone
 * are never captioned. The same label is not repeated inside `REPEAT_GAP_S`, so a long volley
 * of script sounds reads as one line.
 */
import type { ListenerPose, Vec3Like } from './backend';

const CANNON = 'Cannon';
const MUSKETS = 'Musket fire';
const VOLLEY = 'Volley';
const DRUMS = 'Drums';
const HORSES = 'Horses';
const SHOUTS = 'Shouting';
const BOATS = 'Oars on water';
const BLAST = 'Explosion';

/** Same shape as the UI's `CueDirection` (src/ui/mission/sound-cues.ts); audio may not import the UI. */
export type CueDirection = 'left' | 'right' | 'ahead' | 'behind';

/** What the audio side hands to `MissionAudioOptions.soundCue`; the app passes `announceSoundCue`. */
export interface SoundCueOut {
  label: string;
  direction?: CueDirection;
}

/** Sound id to caption label. Ids not listed here are not captioned. */
export const SOUND_CAPTIONS: Readonly<Record<string, string>> = {
  // Guns and fire
  'snd-volley-regulars': VOLLEY,
  'snd-volley-bridge-militia': VOLLEY,
  'snd-volley-bridge-british': VOLLEY,
  'snd-volley-meriam-militia': VOLLEY,
  'snd-volley-small': VOLLEY,
  'snd-volley-ragged': VOLLEY,
  'snd-volley-heavy': VOLLEY,
  'snd-shot-distant': 'Shot, distant',
  'snd-shot-unseen': 'Shot, unseen',
  'snd-shots-ragged': MUSKETS,
  'snd-musket-ragged': MUSKETS,
  'snd-fire-scattered': MUSKETS,
  'snd-three-shots-splash': 'Three shots',
  'snd-rifle-crack': 'Rifle shot',
  'snd-guns-percy': CANNON,
  'snd-guns-thirteen': CANNON,
  'snd-guns-balcarres': CANNON,
  'snd-cannon-six': CANNON,
  'snd-cannon-duel': CANNON,
  'snd-bombard-distant': 'Cannon, distant',
  'snd-ship-gun': 'Ship gun',
  'snd-ship-impact': 'Shot striking the ship',
  'snd-alarm-gun': 'Alarm gun',
  'snd-swivel-gun': 'Swivel gun',
  'snd-grasshopper-gun': CANNON,
  'snd-canister': 'Canister',
  'snd-grenade-crack': BLAST,
  'snd-shells-signal': 'Signal shells',
  'snd-chest-break': 'Wood splitting',
  // Drums, bells, bugle, fife, pipes
  'snd-drum-muster': DRUMS,
  'snd-drum-advance': DRUMS,
  'snd-drum-ground': DRUMS,
  'snd-drum-alarm': DRUMS,
  'snd-drum-french': 'French drums',
  'snd-drum-march-slow': 'Slow march drums',
  'snd-drum-cease-fire': 'Drums beating cease fire',
  'snd-drums-fifes': 'Drums and fifes',
  'snd-fife-cut': 'Fife',
  'snd-fife-cockade': 'Fife',
  'snd-bugle-charge': 'Bugle',
  'snd-bagpipes-distant': 'Bagpipes, distant',
  'snd-bell-distant': 'Bell, distant',
  'snd-bell-concord': 'Bell',
  'snd-bells-alarm': 'Alarm bells',
  'snd-ship-bell': 'Ship bell',
  'snd-whistle-silver': 'Whistle',
  // Horses, wagons, boats
  'snd-hooves-road': HORSES,
  'snd-hooves-causeway': HORSES,
  'snd-horses-ford': HORSES,
  'snd-horses-bolt': 'Horses bolting',
  'snd-wagons': 'Wagons',
  'snd-wagon-wheels': 'Wagon wheels',
  'snd-teams-carts': 'Teams and carts',
  'snd-oars-water': BOATS,
  'snd-ice-scrape': 'Ice scraping the hull',
  'snd-chains-hull': 'Chains on the hull',
  // Voices
  'snd-huzza-regulars': 'Regulars cheering',
  'snd-huzza-assault': 'Cheering, close',
  'snd-huzza-flank': 'Cheering on the flank',
  'snd-cheer-french': 'French cheering',
  'snd-crowd-cheer': 'Crowd cheering',
  'snd-crowd-roar': 'Crowd roaring',
  'snd-yell-climb': SHOUTS,
  'snd-wounded-calls': 'Wounded calling',
  'snd-wall-melee': 'Fighting at the wall',
  'snd-melee-close': 'Fighting, close',
  // Things breaking or falling
  'snd-timber-fall': 'Timber falling',
  'snd-window-break': 'Glass breaking',
  'snd-glass-break': 'Glass breaking',
  'snd-door-knock': 'Knocking',
  'snd-lock-break': 'Lock breaking',
  'snd-rail-splinter': 'Rails splintering',
  'snd-fire-town': 'Fire in the town',
  'snd-thunder': 'Thunder',
};

/** Fixed caption for a sound id, or undefined when it is not one that matters. */
export function captionFor(sound: string): string | undefined {
  return SOUND_CAPTIONS[sound];
}

/**
 * Which side a point lies on, from where the player stands and faces. Heading is radians, 0 = north
 * (-z), clockwise. Within 45 degrees of the look direction is ahead, past 135 behind.
 */
export function directionOf(ear: ListenerPose, at: Vec3Like): CueDirection | undefined {
  const dx = at.x - ear.x;
  const dz = at.z - ear.z;
  if (Math.hypot(dx, dz) < 1) return undefined;
  let rel = Math.atan2(dx, -dz) - ear.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel <= -Math.PI) rel += Math.PI * 2;
  const a = Math.abs(rel);
  if (a <= Math.PI / 4) return 'ahead';
  if (a >= (Math.PI * 3) / 4) return 'behind';
  return rel > 0 ? 'right' : 'left';
}

/** Minimum seconds between two captions with the same label. */
export const REPEAT_GAP_S = 4;
