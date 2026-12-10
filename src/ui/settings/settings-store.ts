/**
 * Where player settings live (UI-02b). localStorage behind a small interface, so a later
 * cloud-sync store can replace it. Storage errors (private mode, quota) never throw: the
 * in-memory copy still applies for the session. Graphics has its own store in src/core.
 */
import { sanitizeSettings, type PlayerSettings } from './settings-model';

export const SETTINGS_KEY = 'american-revolution-campaign:settings';

export interface SettingsStore {
  load(): PlayerSettings;
  save(settings: PlayerSettings): void;
  clear(): void;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const defaultStorage = (): StorageLike | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

export class LocalSettingsStore implements SettingsStore {
  constructor(
    private readonly storage: StorageLike | null = defaultStorage(),
    private readonly key = SETTINGS_KEY,
  ) {}

  load(): PlayerSettings {
    try {
      const text = this.storage?.getItem(this.key);
      return sanitizeSettings(text ? JSON.parse(text) : null);
    } catch {
      return sanitizeSettings(null);
    }
  }

  save(settings: PlayerSettings): void {
    try {
      this.storage?.setItem(this.key, JSON.stringify(sanitizeSettings(settings)));
    } catch {
      // Not persisted this session.
    }
  }

  clear(): void {
    try {
      this.storage?.removeItem(this.key);
    } catch {
      // ignore
    }
  }
}

export class MemorySettingsStore implements SettingsStore {
  private value: PlayerSettings;
  constructor(initial?: unknown) {
    this.value = sanitizeSettings(initial ?? null);
  }
  load(): PlayerSettings {
    return sanitizeSettings(this.value);
  }
  save(settings: PlayerSettings): void {
    this.value = sanitizeSettings(settings);
  }
  clear(): void {
    this.value = sanitizeSettings(null);
  }
}
