/**
 * Element choices for the HUD, shared with Settings (UI-02). `setHudElements` works before
 * the HUD exists (the choice is remembered and applied when it mounts) and after (it
 * applies at once). Persisting the choice is the Settings screen's job: subscribe with
 * `onHudElementsChange` and save what it reports.
 */
import type { HudCaptions, HudHandle } from './hud';
import { MeterBoard, type MeterView } from './meter-model';
import {
  DEFAULT_ELEMENTS,
  mergeElements,
  sameElements,
  type HudElements,
} from './visibility-model';

let preferred: HudElements = { ...DEFAULT_ELEMENTS };
let captions: HudCaptions = { scale: 1, speed: 1 };
let active: HudHandle | null = null;
const listeners = new Set<(elements: HudElements) => void>();

/** Switches single HUD parts: `setHudElements({ crosshair: true })`. Returns the new choices. */
export function setHudElements(patch: Partial<HudElements>): HudElements {
  const next = mergeElements(preferred, patch);
  if (sameElements(next, preferred)) return { ...preferred };
  preferred = next;
  active?.setElements(patch);
  for (const l of listeners) l({ ...preferred });
  return { ...preferred };
}

export function getHudElements(): HudElements {
  return { ...preferred };
}

/** Calls `listener` whenever the choices change. Returns the unsubscribe function. */
export function onHudElementsChange(listener: (elements: HudElements) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Caption size and speed for the HUD's short lines (the same Settings values the mission captions
 * use). Works before the HUD exists and after; `attachHud` hands a new HUD the latest values.
 */
export function setHudCaptions(prefs: HudCaptions): void {
  captions = { ...prefs };
  active?.setCaptions(captions);
}

export function getHudCaptions(): HudCaptions {
  return { ...captions };
}

/**
 * Mission meters (UI-12). The mission reports a meter at its start, before the lazy HUD chunk
 * has mounted, so the latest readings are kept here and handed to a HUD when it registers.
 */
const meters = new MeterBoard();

/** A mission meter reading: label from mission data, value 0 to 1. Works before the HUD exists. */
export function setHudMeter(id: string, label: string, value: number): void {
  if (meters.set(id, label, value)) active?.setMeter(id, label, value);
}

/** Drops every meter (the mission UI went away, or the HUD was torn down). */
export function clearHudMeters(): void {
  meters.clear();
  active?.clearMeters();
}

/** The meters the HUD should show right now (tests and the HUD itself). */
export function getHudMeters(): MeterView[] {
  return meters.entries();
}

/** Used by `attachHud`: the HUD that `setHudElements` drives. */
export function registerHud(hud: HudHandle | null): void {
  active = hud;
  if (hud) for (const m of meters.entries()) hud.setMeter(m.id, m.label, m.percent / 100);
}

/** The HUD on screen, if any (H key and tests reach it through this). */
export function currentHud(): HudHandle | null {
  return active;
}
