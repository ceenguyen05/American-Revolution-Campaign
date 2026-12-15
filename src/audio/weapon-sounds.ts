/**
 * Which sound each musket bus event plays. The events come from
 * src/gameplay/weapons/player-musket.ts; this table only knows their names and payload
 * shapes, so the audio folder never imports gameplay code.
 */

/** Reload stage id to sound. Stages the table does not name stay silent. */
export const STAGE_SOUNDS: Readonly<Record<string, string>> = {
  'half-cock': 'wpn-half-cock',
  'handle-cartridge': 'wpn-tear',
  prime: 'wpn-pour',
  'shut-pan': 'wpn-snap',
  'cast-about': 'wpn-thud',
  charge: 'wpn-pour-long',
  'draw-rammer': 'wpn-scrape',
  ram: 'wpn-ram',
  'return-rammer': 'wpn-scrape',
  'check-flint': 'wpn-flint',
  'pick-vent': 'wpn-pick',
  'change-flint': 'wpn-flint',
  'draw-charge': 'wpn-tear',
};

/** Misfire kind to sound. */
export const MISFIRE_SOUNDS: Readonly<Record<string, string>> = {
  'flash-in-pan': 'wpn-misfire-fizz',
  hangfire: 'wpn-misfire-fizz',
  'fail-to-spark': 'wpn-misfire-dull',
};

export const SOUND_FIRED = 'wpn-musket-report';
export const SOUND_PAN_FLASH = 'wpn-pan-flash';
export const SOUND_CLICK = 'wpn-lock-click';
export const SOUND_RELOADED = 'wpn-ready';
export const SOUND_IMPACT_BODY = 'wpn-impact-body';
export const SOUND_IMPACT_GROUND = 'wpn-impact-ground';
/** E-19 butt stroke: swing on `weapon.melee` phase `swing`, blow on `weapon.meleeHit`. */
export const SOUND_BUTT_SWING = 'wpn-butt-swing';
export const SOUND_BUTT_BLOW = 'wpn-butt-blow';
/** E-31: a mounted man's cut (`weapon.melee` with `weapon: 'sabre'`). */
export const SOUND_SABRE_SWING = 'wpn-sabre-swing';
/** E-24 bayonet: `weapon.bayonet` phase `fixing` (steel on the muzzle) and `removing` (drawn off). */
export const SOUND_BAYONET_FIX = 'wpn-bayonet-fix';
export const SOUND_BAYONET_REMOVE = 'wpn-bayonet-remove';

/** Every sound the weapon events can play (for the registry coverage test). */
export function weaponSoundIds(): string[] {
  return [
    ...new Set([
      SOUND_FIRED,
      SOUND_PAN_FLASH,
      SOUND_CLICK,
      SOUND_RELOADED,
      SOUND_IMPACT_BODY,
      SOUND_IMPACT_GROUND,
      SOUND_BUTT_SWING,
      SOUND_BUTT_BLOW,
      SOUND_SABRE_SWING,
      SOUND_BAYONET_FIX,
      SOUND_BAYONET_REMOVE,
      ...Object.values(STAGE_SOUNDS),
      ...Object.values(MISFIRE_SOUNDS),
    ]),
  ];
}

/** E-25 weather: the thunder of a `weather.lightning` strike, near or far by its distance. */
export const SOUND_THUNDER_NEAR = 'snd-thunder-near';
export const SOUND_THUNDER_FAR = 'snd-thunder-far';
/** Strikes nearer than this (metres) crack; farther ones only roll. */
export const THUNDER_NEAR_M = 1600;

/** The thunder sound, and its level, for one strike. */
export function thunderFor(strength: number, distance: number): { sound: string; gain: number } {
  const near = distance < THUNDER_NEAR_M;
  const fall = 1 / (1 + distance / 2500);
  const gain = Math.max(
    0.15,
    Math.min(1, (0.35 + 0.65 * Math.max(0, Math.min(1, strength))) * (0.4 + 0.6 * fall)),
  );
  return { sound: near ? SOUND_THUNDER_NEAR : SOUND_THUNDER_FAR, gain };
}
