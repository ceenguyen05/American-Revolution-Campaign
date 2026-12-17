/**
 * L-52: mute switches, head bob strength, captioned sound cues and the friend/foe marks. DOM free;
 * the screens are tests/e2e/settings-l52.spec.ts.
 */
import { describe, expect, it } from 'vitest';
import { wireAudioSettings, wireMissionSettings } from '../../src/app/settings-wire';
import type { AudioHost } from '../../src/audio';
import {
  SIDE_GLYPH,
  SIDE_WORD,
  compassTargetFor,
  targetLabel,
  type CompassTarget,
} from '../../src/ui/hud/compass-targets';
import {
  CUE_LIFE_MS,
  CueFeed,
  MAX_CUES,
  announceSoundCue,
  cueText,
  onSoundCue,
} from '../../src/ui/mission/sound-cues';
import { createSettingsController } from '../../src/ui/settings/settings-controller';
import {
  DEFAULT_SETTINGS,
  HEAD_BOB_SCALE,
  mergeSettings,
  sanitizeSettings,
} from '../../src/ui/settings/settings-model';
import { MemorySettingsStore } from '../../src/ui/settings/settings-store';

describe('mute switches', () => {
  it('default to nothing muted, and survive a save', () => {
    expect(Object.values(DEFAULT_SETTINGS.muted).some(Boolean)).toBe(false);
    const s = mergeSettings(DEFAULT_SETTINGS, { muted: { music: true } });
    expect(s.muted).toEqual({ master: false, music: true, effects: false, ambient: false });
    expect(sanitizeSettings(JSON.parse(JSON.stringify(s))).muted.music).toBe(true);
    expect(sanitizeSettings({ muted: 'yes' }).muted.master).toBe(false);
    expect(sanitizeSettings({ muted: { master: 1 } }).muted.master).toBe(false);
  });

  it('go to the right audio bus', () => {
    const muted = new Map<string, boolean>();
    const host = {
      backend: {
        setBusGain: () => undefined,
        setMuted: (bus: string, m: boolean) => void muted.set(bus, m),
      },
    } as unknown as AudioHost;
    const settings = createSettingsController(new MemorySettingsStore());
    wireAudioSettings(settings, host);
    expect(Object.fromEntries(muted)).toEqual({
      master: false,
      music: false,
      sfx: false,
      ambient: false,
    });
    settings.set({ muted: { master: true, effects: true } });
    expect(muted.get('master')).toBe(true);
    expect(muted.get('sfx')).toBe(true);
    expect(muted.get('music')).toBe(false);
    settings.set({ muted: { master: false } });
    expect(muted.get('master')).toBe(false);
  });
});

describe('head bob strength', () => {
  it('has three steps from none to the written bob', () => {
    expect(DEFAULT_SETTINGS.headBob).toBe('full');
    expect(HEAD_BOB_SCALE).toEqual({ off: 0, low: 0.4, full: 1 });
    expect(sanitizeSettings({ headBob: 'wild' }).headBob).toBe('full');
  });

  it('reaches the camera, and Reduce motion overrides it', () => {
    const calls: Array<Record<string, unknown>> = [];
    const settings = createSettingsController(new MemorySettingsStore());
    wireMissionSettings(settings, {
      ui: null,
      player: { applySettings: (p) => void calls.push(p) },
      captionSpeedFixed: true,
    });
    expect(calls.at(-1)).toMatchObject({ headBob: true, bobScale: 1 });
    settings.set({ headBob: 'low' });
    expect(calls.at(-1)).toMatchObject({ headBob: true, bobScale: 0.4 });
    settings.set({ headBob: 'off' });
    expect(calls.at(-1)).toMatchObject({ headBob: false, bobScale: 0 });
    settings.set({ headBob: 'full', reduceMotion: true });
    expect(calls.at(-1)).toMatchObject({ headBob: false, bobScale: 0 });
  });
});

describe('sound cues', () => {
  it('are written in brackets, capitalised, with an optional direction', () => {
    expect(cueText({ label: 'cannon, distant' })).toBe('[Cannon, distant]');
    expect(cueText({ label: 'Horse approaching', direction: 'left' })).toBe(
      '[Horse approaching, to the left]',
    );
    expect(cueText({ label: 'Bell', direction: 'behind' })).toBe('[Bell, behind you]');
    expect(cueText({ label: '  ' })).toBe('');
  });

  it('stay a few seconds, hold at most three, and merge repeats', () => {
    const feed = new CueFeed();
    expect(feed.show({ label: 'Musket fire' })).toBe(true);
    expect(feed.show({ label: 'Musket fire' })).toBe(false);
    expect(feed.snapshot()).toHaveLength(1);
    for (const l of ['a', 'b', 'c', 'd']) feed.show({ label: l });
    expect(feed.snapshot()).toHaveLength(MAX_CUES);
    expect(feed.snapshot()[0]!.text).toBe('[B]');
    feed.tick(CUE_LIFE_MS + 1);
    expect(feed.busy).toBe(false);
  });

  it('renew a repeat so a volley stays up, and last longer at a slower caption speed', () => {
    const feed = new CueFeed();
    feed.show({ label: 'Volley' });
    feed.tick(CUE_LIFE_MS - 100);
    feed.show({ label: 'Volley' });
    feed.tick(500);
    expect(feed.busy).toBe(true);
    const slow = new CueFeed();
    slow.speed = 0.5;
    slow.show({ label: 'Drum' });
    slow.tick(CUE_LIFE_MS + 1);
    expect(slow.busy).toBe(true);
  });

  it('reach a listener through the announce hook, and stop when it is removed', () => {
    const seen: string[] = [];
    const off = onSoundCue((c) => void seen.push(c.label));
    announceSoundCue({ label: 'Cannon' });
    off();
    announceSoundCue({ label: 'Ignored' });
    expect(seen).toEqual(['Cannon']);
  });

  it('are off until the setting is on, and the setting reaches the mission UI', () => {
    expect(DEFAULT_SETTINGS.soundCues).toBe(false);
    const calls: boolean[] = [];
    const settings = createSettingsController(new MemorySettingsStore());
    wireMissionSettings(settings, {
      ui: {
        setCaptionScale: () => undefined,
        setCaptionSpeed: () => undefined,
        setSoundCues: (on) => void calls.push(on),
      },
      player: null,
      captionSpeedFixed: true,
    });
    settings.set({ soundCues: true });
    expect(calls).toEqual([false, true]);
  });
});

describe('friend and foe marks', () => {
  it('differ in shape, and a foe or friend is named in words', () => {
    expect(new Set(Object.values(SIDE_GLYPH)).size).toBe(3);
    expect(SIDE_GLYPH.place).toBe('\u25C6');
    const foe: CompassTarget = { id: 'a', label: 'Redcoat patrol', x: 0, z: 0, side: 'foe' };
    const friend: CompassTarget = { ...foe, side: 'friend', label: 'Dawes' };
    expect(targetLabel(foe)).toBe(`${SIDE_WORD.foe}: Redcoat patrol`);
    expect(targetLabel(friend)).toBe('Friend: Dawes');
    expect(targetLabel({ label: 'Old North Church' })).toBe('Old North Church');
  });

  it('carry the side of a marker to its compass target, and add none when it has none', () => {
    const at = { x: 3, z: -4 };
    expect(compassTargetFor({ id: 'm', label: 'Dawes', side: 'friend' }, at)).toEqual({
      id: 'm',
      label: 'Dawes',
      x: 3,
      z: -4,
      side: 'friend',
    });
    expect('side' in compassTargetFor({ id: 'm', label: 'Church' }, at)).toBe(false);
  });
});
