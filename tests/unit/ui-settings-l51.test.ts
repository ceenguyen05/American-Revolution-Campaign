/**
 * L-51: the settings added for mouse, view and the four volume sliders, and what consumes them.
 * DOM free; the screen itself is tests/e2e/settings-l51.spec.ts.
 */
import { describe, expect, it } from 'vitest';
import {
  BASE_MOUSE_DEG_PER_PX,
  wireAudioSettings,
  wireMissionSettings,
} from '../../src/app/settings-wire';
import type { AudioHost } from '../../src/audio';
import { DEFAULT_PLAYER_SETTINGS } from '../../src/gameplay/player/player';
import { SPEAKER_COLORS, speakerColor } from '../../src/ui/mission/caption-model';
import { contrastRatio, PANEL_BACKGROUND } from '../../src/ui/settings/a11y-model';
import { createSettingsController } from '../../src/ui/settings/settings-controller';
import {
  DEFAULT_SETTINGS,
  FOV_RANGE,
  LOOK_SENSITIVITY_RANGE,
  sanitizeSettings,
} from '../../src/ui/settings/settings-model';
import { MemorySettingsStore } from '../../src/ui/settings/settings-store';
import { sceneHeldStill } from '../../src/ui/title/harbour';

describe('mouse, view and volume settings', () => {
  it('default to the built-in feel', () => {
    expect(DEFAULT_SETTINGS.lookSensitivity).toBe(1);
    expect(DEFAULT_SETTINGS.invertY).toBe(false);
    expect(DEFAULT_SETTINGS.fov).toBe(DEFAULT_PLAYER_SETTINGS.fov);
    expect(BASE_MOUSE_DEG_PER_PX).toBe(DEFAULT_PLAYER_SETTINGS.mouseSensitivity);
    expect(DEFAULT_SETTINGS.master).toBe(1);
  });

  it('are held inside their ranges, and bad values fall back', () => {
    const high = sanitizeSettings({ lookSensitivity: 99, fov: 400, master: 3, ambient: -1 });
    expect(high.lookSensitivity).toBe(LOOK_SENSITIVITY_RANGE.max);
    expect(high.fov).toBe(FOV_RANGE.max);
    expect(high.master).toBe(1);
    expect(high.ambient).toBe(0);
    const low = sanitizeSettings({ lookSensitivity: 0, fov: 10 });
    expect(low.lookSensitivity).toBe(LOOK_SENSITIVITY_RANGE.min);
    expect(low.fov).toBe(FOV_RANGE.min);
    const bad = sanitizeSettings({ lookSensitivity: 'fast', fov: null, invertY: 'yes' });
    expect([bad.lookSensitivity, bad.fov, bad.invertY]).toEqual([1, 70, false]);
  });

  it('give an old save the effects level for ambience, so nothing gets louder', () => {
    const old = sanitizeSettings({ version: 1, effects: 0.2 });
    expect(old.ambient).toBe(0.2);
    expect(old.master).toBe(1);
    expect(sanitizeSettings({ effects: 0.2, ambient: 0.7 }).ambient).toBe(0.7);
  });

  it('set each audio bus from its own slider', () => {
    const gains = new Map<string, number>();
    const host = {
      backend: {
        setBusGain: (bus: string, v: number) => void gains.set(bus, v),
        setMuted: () => undefined,
      },
    } as unknown as AudioHost;
    const settings = createSettingsController(new MemorySettingsStore());
    wireAudioSettings(settings, host);
    settings.set({ master: 0.5, music: 0.3, effects: 0.6, ambient: 0.1 });
    expect(Object.fromEntries(gains)).toEqual({
      master: 0.5,
      music: 0.3,
      sfx: 0.6,
      ambient: 0.1,
    });
  });

  it('hand sensitivity, invert and field of view to the player, at once', () => {
    const calls: Array<Record<string, unknown>> = [];
    const settings = createSettingsController(new MemorySettingsStore());
    wireMissionSettings(settings, {
      ui: null,
      player: { applySettings: (p) => void calls.push(p) },
      captionSpeedFixed: true,
    });
    expect(calls.at(-1)).toMatchObject({ mouseSensitivity: 0.08, invertY: false, fov: 70 });
    settings.set({ lookSensitivity: 2, invertY: true, fov: 90 });
    expect(calls.at(-1)).toMatchObject({ mouseSensitivity: 0.16, invertY: true, fov: 90 });
  });

  it('give each speaker one colour that reads on the caption panel', () => {
    const seen = new Map<string, string>();
    const smith = speakerColor('smith', seen);
    const jones = speakerColor('jones', seen);
    expect(smith).not.toBe(jones);
    expect(speakerColor('smith', seen)).toBe(smith);
    expect(speakerColor('player', seen)).toBe(SPEAKER_COLORS[0]);
    expect(speakerColor('narrator', seen)).toBeNull();
    for (let i = 0; i < 20; i++) expect(speakerColor(`p${i}`, seen)).not.toBe(SPEAKER_COLORS[0]);
    for (const c of SPEAKER_COLORS) {
      expect(contrastRatio(c, PANEL_BACKGROUND), c).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('hold the title scene still when the page asks for reduced motion', () => {
    const doc = (value: string | null) =>
      ({ documentElement: { getAttribute: () => value } }) as unknown as Document;
    expect(sceneHeldStill(doc('true'))).toBe(true);
    expect(sceneHeldStill(doc('false'))).toBe(false);
    expect(sceneHeldStill(doc(null))).toBe(false);
  });
});
