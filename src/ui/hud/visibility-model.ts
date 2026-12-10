/**
 * Which HUD parts show, DOM free (UI-04). Three layers: the player's element choices
 * (Settings), the H key, and the game's own gate (mission holds, a cutscene or card, an
 * open choice, a finished mission), which always wins.
 */

export interface HudElements {
  compass: boolean;
  objective: boolean;
  ammo: boolean;
  /** Off by default; a Settings option (BRIEF: no crosshair by default). */
  crosshair: boolean;
}

export const DEFAULT_ELEMENTS: Readonly<HudElements> = {
  compass: true,
  objective: true,
  ammo: true,
  crosshair: false,
};

export const ELEMENT_KEYS: ReadonlyArray<keyof HudElements> = [
  'compass',
  'objective',
  'ammo',
  'crosshair',
];

/** What the game says about the moment. */
export interface HudGate {
  /** The player has control back (no mission hold, cutscene, card or menu lock). */
  free: boolean;
  /** A choice card is open (the sim is in bullet time). */
  choosing: boolean;
  /** No mission is running or it has ended (an outcome screen is up or about to be). */
  playing: boolean;
  /** The role carries a weapon; `false` hides the ammunition block. Absent means armed. */
  armed?: boolean;
}

export const OPEN_GATE: Readonly<HudGate> = { free: true, choosing: false, playing: true };

/** True when the game lets the HUD show at all. */
export function gateOpen(g: HudGate): boolean {
  return g.free && !g.choosing && g.playing;
}

/** Merges a partial change into the current choices; unknown or non-boolean values are ignored. */
export function mergeElements(base: HudElements, patch: Partial<HudElements>): HudElements {
  const next = { ...base };
  for (const k of ELEMENT_KEYS) {
    const v = patch[k];
    if (typeof v === 'boolean') next[k] = v;
  }
  return next;
}

export function sameElements(a: HudElements, b: HudElements): boolean {
  return ELEMENT_KEYS.every((k) => a[k] === b[k]);
}

/** The parts that show right now. */
export function shownElements(elements: HudElements, master: boolean, gate: HudGate): HudElements {
  if (!master || !gateOpen(gate)) {
    return { compass: false, objective: false, ammo: false, crosshair: false };
  }
  const next = { ...elements };
  if (gate.armed === false) next.ammo = false;
  return next;
}
