import { describe, expect, it } from 'vitest';
import {
  CAPTION_SCALE,
  CAPTION_SPEED,
  DEFAULT_SETTINGS,
  choiceTimerSeconds,
  mergeSettings,
  sanitizeSettings,
  type PlayerSettings,
} from '../../src/ui/settings/settings-model';
import {
  LocalSettingsStore,
  MemorySettingsStore,
  SETTINGS_KEY,
} from '../../src/ui/settings/settings-store';
import { createSettingsController } from '../../src/ui/settings/settings-controller';
import { objectiveLines, PAUSE_ENTRIES } from '../../src/ui/pause/pause-model';

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

describe('settings model', () => {
  it('defaults follow the brief: timer on, Blood and Gore on, no crosshair, hold to crouch', () => {
    expect(DEFAULT_SETTINGS.choiceTimer).toBe('on');
    expect(DEFAULT_SETTINGS.bloodGore).toBe(true);
    expect(DEFAULT_SETTINGS.hud.crosshair).toBe(false);
    expect(DEFAULT_SETTINGS.crouch).toBe('hold');
    expect(DEFAULT_SETTINGS.music).toBeGreaterThan(0);
  });

  it('sanitizes garbage field by field and keeps what is valid', () => {
    const s = sanitizeSettings({
      choiceTimer: 'sometimes',
      captionSize: 'large',
      captionSpeed: 7,
      bloodGore: 'yes',
      music: 4,
      effects: -2,
      crouch: 'toggle',
      hud: { compass: false, ammo: 'no', bogus: true },
    });
    expect(s.choiceTimer).toBe('on');
    expect(s.captionSize).toBe('large');
    expect(s.captionSpeed).toBe('normal');
    expect(s.bloodGore).toBe(true);
    expect(s.music).toBe(1);
    expect(s.effects).toBe(0);
    expect(s.crouch).toBe('toggle');
    expect(s.hud).toEqual({ compass: false, objective: true, ammo: true, crosshair: false });
    expect(Object.keys(s.hud).sort()).toEqual(['ammo', 'compass', 'crosshair', 'objective']);
  });

  it('returns the defaults for non-objects, and never shares the default HUD object', () => {
    for (const bad of [null, undefined, 3, 'x', []]) {
      const s = sanitizeSettings(bad);
      expect(s).toEqual(DEFAULT_SETTINGS);
      expect(s.hud).not.toBe(DEFAULT_SETTINGS.hud);
    }
  });

  it('merges a patch, including one HUD switch, without touching the rest', () => {
    const base = sanitizeSettings(null);
    const next = mergeSettings(base, { captionSize: 'small', hud: { compass: false } });
    expect(next.captionSize).toBe('small');
    expect(next.hud.compass).toBe(false);
    expect(next.hud.ammo).toBe(true);
    expect(next.music).toBe(base.music);
    expect(base.hud.compass).toBe(true);
    expect(mergeSettings(base, { music: 9 }).music).toBe(1);
  });

  it('turns the choice timer mode into seconds: as set, none, or doubled', () => {
    expect(choiceTimerSeconds('on', 15)).toBe(15);
    expect(choiceTimerSeconds('longer', 15)).toBe(30);
    expect(choiceTimerSeconds('off', 15)).toBeNull();
    expect(choiceTimerSeconds('longer', null)).toBeNull();
  });

  it('has a caption speed and size for every choice, slower below normal, faster above', () => {
    expect(CAPTION_SPEED.slow).toBeLessThan(CAPTION_SPEED.normal);
    expect(CAPTION_SPEED.fast).toBeGreaterThan(CAPTION_SPEED.normal);
    expect(CAPTION_SPEED.normal).toBe(1);
    expect(CAPTION_SCALE.small).toBeLessThan(CAPTION_SCALE.medium);
    expect(CAPTION_SCALE.large).toBeGreaterThan(CAPTION_SCALE.medium);
  });
});

describe('settings persistence', () => {
  it('round trips through the local store and survives a new store on the same storage', () => {
    const storage = fakeStorage();
    const a = new LocalSettingsStore(storage);
    const saved = mergeSettings(a.load(), {
      music: 0.25,
      choiceTimer: 'longer',
      crouch: 'toggle',
      hud: { crosshair: true },
    });
    a.save(saved);
    expect(storage.data.has(SETTINGS_KEY)).toBe(true);
    const b = new LocalSettingsStore(storage);
    expect(b.load()).toEqual(saved);
  });

  it('falls back to defaults on corrupt data, missing storage and a throwing storage', () => {
    expect(new LocalSettingsStore(fakeStorage({ [SETTINGS_KEY]: '{nope' })).load()).toEqual(
      DEFAULT_SETTINGS,
    );
    expect(new LocalSettingsStore(null).load()).toEqual(DEFAULT_SETTINGS);
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };
    const store = new LocalSettingsStore(broken);
    expect(store.load()).toEqual(DEFAULT_SETTINGS);
    expect(() => store.save(DEFAULT_SETTINGS)).not.toThrow();
    expect(() => store.clear()).not.toThrow();
  });

  it('clear forgets everything', () => {
    const storage = fakeStorage();
    const store = new LocalSettingsStore(storage);
    store.save(mergeSettings(store.load(), { bloodGore: false }));
    store.clear();
    expect(store.load().bloodGore).toBe(true);
  });

  it('the memory store behaves the same way', () => {
    const store = new MemorySettingsStore({ music: 0.1 });
    expect(store.load().music).toBe(0.1);
    store.save(mergeSettings(store.load(), { effects: 0.3 }));
    expect(store.load().effects).toBe(0.3);
  });
});

describe('settings controller', () => {
  it('saves at once, notifies with the previous value, and ignores an unchanged patch', () => {
    const storage = fakeStorage();
    const c = createSettingsController(new LocalSettingsStore(storage));
    const seen: Array<[PlayerSettings, PlayerSettings]> = [];
    c.subscribe((s, p) => seen.push([s, p]));
    c.set({ music: 0.4 });
    expect(c.get().music).toBe(0.4);
    expect(seen).toHaveLength(1);
    expect(seen[0]![1].music).toBe(DEFAULT_SETTINGS.music);
    expect(JSON.parse(storage.data.get(SETTINGS_KEY)!).music).toBe(0.4);
    c.set({ music: 0.4 });
    expect(seen).toHaveLength(1);
  });

  it('starts from what the store holds, and a second controller sees the saved values', () => {
    const storage = fakeStorage();
    createSettingsController(new LocalSettingsStore(storage)).set({
      captionSpeed: 'slow',
      hud: { objective: false },
    });
    const again = createSettingsController(new LocalSettingsStore(storage)).get();
    expect(again.captionSpeed).toBe('slow');
    expect(again.hud.objective).toBe(false);
  });

  it('stops notifying after unsubscribe', () => {
    const c = createSettingsController(new MemorySettingsStore());
    let n = 0;
    const off = c.subscribe(() => n++);
    c.set({ effects: 0.2 });
    off();
    c.set({ effects: 0.6 });
    expect(n).toBe(1);
  });
});

describe('pause menu model', () => {
  it('lists Resume, Objectives, How to Play, Settings, Restart Mission and Quit to title in that order', () => {
    expect(PAUSE_ENTRIES.map((e) => e.label)).toEqual([
      'Resume',
      'Objectives',
      'How to Play',
      'Settings',
      'Restart Mission',
      'Quit to title',
    ]);
  });

  it('reads objectives primary first, optional after, and leaves hidden ones out', () => {
    const lines = objectiveLines([
      { id: 'a', text: 'Optional thing', state: 'active', optional: true },
      { id: 'b', text: 'Ride to Lexington', state: 'active', optional: false },
      { id: 'c', text: 'Cross the neck', state: 'complete', optional: false },
      { id: 'd', text: 'Secret', state: 'hidden', optional: false },
      { id: 'e', text: 'Lost it', state: 'failed', optional: false },
    ]);
    expect(lines.map((l) => l.id)).toEqual(['b', 'c', 'e', 'a']);
    expect(lines.map((l) => l.status)).toEqual(['In progress', 'Done', 'Failed', 'In progress']);
  });

  it('uses no wording that is off limits', () => {
    const text = JSON.stringify(PAUSE_ENTRIES).toLowerCase();
    for (const word of ['claude', 'anthropic', 'opengame']) expect(text).not.toContain(word);
  });
});
