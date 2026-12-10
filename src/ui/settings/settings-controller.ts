/**
 * The live settings object (UI-02b): one per page (`getSettings()`), shared by the title's
 * Settings, the pause menu and every consumer. `set` validates, saves at once and tells the
 * listeners; consumers subscribe once and apply what changed. Nothing here touches the DOM,
 * the engine or the audio: the consumers (src/app) do that.
 */
import {
  mergeSettings,
  sameSettings,
  type PlayerSettings,
  type SettingsPatch,
} from './settings-model';
import { LocalSettingsStore, type SettingsStore } from './settings-store';

export interface SettingsController {
  get(): PlayerSettings;
  /** Applies a patch, saves, notifies. Returns the new settings (an unchanged value notifies nobody). */
  set(patch: SettingsPatch): PlayerSettings;
  /** Calls `listener(settings, previous)` after each change. Returns the remover. */
  subscribe(listener: (settings: PlayerSettings, previous: PlayerSettings) => void): () => void;
}

export function createSettingsController(
  store: SettingsStore = new LocalSettingsStore(),
): SettingsController {
  let current = store.load();
  const listeners = new Set<(s: PlayerSettings, p: PlayerSettings) => void>();
  return {
    get: () => current,
    set(patch) {
      const next = mergeSettings(current, patch);
      if (sameSettings(next, current)) return current;
      const previous = current;
      current = next;
      store.save(next);
      for (const l of [...listeners]) l(next, previous);
      return next;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

let shared: SettingsController | null = null;

/** The page's settings (localStorage). */
export function getSettings(): SettingsController {
  shared ??= createSettingsController();
  return shared;
}

/** Test seam: replaces or drops the page's controller. */
export function setSharedSettings(controller: SettingsController | null): void {
  shared = controller;
}
