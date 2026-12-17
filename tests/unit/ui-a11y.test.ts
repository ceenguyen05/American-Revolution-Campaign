/**
 * L-45: the accessibility settings. Model, persistence, the contrast of the colour-safe palette,
 * the hand-off to the player, and the CSS that keys off the page attributes (read as text: the
 * unit environment has no DOM; the keyboard path itself is tests/e2e/a11y.spec.ts).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { controlsControl, keybindsFrom, wireMissionSettings } from '../../src/app/settings-wire';
import { ACTIONS } from '../../src/gameplay/player/keybinds';
import {
  CAPTION_BACKDROPS,
  CAPTION_BACKDROP_ALPHA,
  COLOR_SAFE,
  PANEL_BACKGROUND,
  contrastRatio,
  displayAttributes,
  effectiveReduceMotion,
} from '../../src/ui/settings/a11y-model';
import { createSettingsController } from '../../src/ui/settings/settings-controller';
import {
  CAPTION_SCALE,
  CAPTION_SIZES,
  DEFAULT_SETTINGS,
  mergeSettings,
  sanitizeSettings,
} from '../../src/ui/settings/settings-model';
import {
  LocalSettingsStore,
  MemorySettingsStore,
  SETTINGS_KEY,
} from '../../src/ui/settings/settings-store';

const css = (path: string): string => readFileSync(path, 'utf8');
const a11yCss = css('src/ui/settings/a11y.css');

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

describe('display settings model', () => {
  it('defaults keep the written look: normal backing, original colours, motion on', () => {
    expect(DEFAULT_SETTINGS.captionBackdrop).toBe('normal');
    expect(DEFAULT_SETTINGS.colorSafe).toBe(false);
    expect(DEFAULT_SETTINGS.reduceMotion).toBe(false);
  });

  it('sanitizes the new fields and keeps old saves (no such fields) on the defaults', () => {
    const old = sanitizeSettings({ version: 1, captionSize: 'large', music: 0.4 });
    expect(old.captionBackdrop).toBe('normal');
    expect(old.colorSafe).toBe(false);
    expect(old.reduceMotion).toBe(false);
    expect(old.music).toBe(0.4);
    const bad = sanitizeSettings({ captionBackdrop: 'neon', colorSafe: 'yes', reduceMotion: 1 });
    expect(bad.captionBackdrop).toBe('normal');
    expect(bad.colorSafe).toBe(false);
    expect(bad.reduceMotion).toBe(false);
    const good = sanitizeSettings({
      captionBackdrop: 'solid',
      colorSafe: true,
      reduceMotion: true,
    });
    expect([good.captionBackdrop, good.colorSafe, good.reduceMotion]).toEqual([
      'solid',
      true,
      true,
    ]);
  });

  it('offers four caption sizes, each larger than the last, and an alpha per backing', () => {
    expect(CAPTION_SIZES).toEqual(['small', 'medium', 'large', 'xlarge']);
    const scales = CAPTION_SIZES.map((s) => CAPTION_SCALE[s]);
    expect([...scales].sort((a, b) => a - b)).toEqual(scales);
    expect(CAPTION_SCALE.xlarge).toBeGreaterThanOrEqual(1.5);
    expect(CAPTION_BACKDROPS.map((b) => CAPTION_BACKDROP_ALPHA[b])).toEqual([0.5, 0.8, 0.96]);
    expect(sanitizeSettings({ captionSize: 'xlarge' }).captionSize).toBe('xlarge');
  });

  it('merges one field without touching the others', () => {
    const next = mergeSettings(DEFAULT_SETTINGS, { colorSafe: true });
    expect(next.colorSafe).toBe(true);
    expect(next.captionBackdrop).toBe('normal');
  });

  it('persists to storage and reads back after a reload', () => {
    const storage = fakeStorage();
    const first = createSettingsController(new LocalSettingsStore(storage));
    first.set({
      captionBackdrop: 'light',
      colorSafe: true,
      reduceMotion: true,
      captionSize: 'xlarge',
    });
    expect(storage.data.has(SETTINGS_KEY)).toBe(true);
    const second = createSettingsController(new LocalSettingsStore(storage));
    const s = second.get();
    expect([s.captionBackdrop, s.colorSafe, s.reduceMotion, s.captionSize]).toEqual([
      'light',
      true,
      true,
      'xlarge',
    ]);
  });
});

describe('page attributes', () => {
  it('maps the settings to the three root attributes', () => {
    expect(displayAttributes(DEFAULT_SETTINGS, false)).toEqual({
      'data-arc-caption-bg': 'normal',
      'data-arc-color-safe': 'false',
      'data-arc-speaker-colors': 'false',
      'data-arc-reduce-motion': 'false',
    });
    expect(
      displayAttributes(
        { captionBackdrop: 'solid', colorSafe: true, speakerColors: true, reduceMotion: false },
        false,
      ),
    ).toEqual({
      'data-arc-caption-bg': 'solid',
      'data-arc-color-safe': 'true',
      'data-arc-speaker-colors': 'true',
      'data-arc-reduce-motion': 'false',
    });
  });

  it('reduces motion when the player asks or the system asks', () => {
    expect(effectiveReduceMotion({ reduceMotion: false }, false)).toBe(false);
    expect(effectiveReduceMotion({ reduceMotion: false }, true)).toBe(true);
    expect(effectiveReduceMotion({ reduceMotion: true }, false)).toBe(true);
    expect(displayAttributes(DEFAULT_SETTINGS, true)['data-arc-reduce-motion']).toBe('true');
  });
});

describe('colour-safe palette', () => {
  it('reads at 4.5:1 or better on the dark panels', () => {
    for (const [name, hex] of Object.entries(COLOR_SAFE)) {
      expect(contrastRatio(hex, PANEL_BACKGROUND), name).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('are three different colours', () => {
    const v = Object.values(COLOR_SAFE);
    for (let i = 0; i < v.length; i++) {
      for (let j = i + 1; j < v.length; j++) {
        expect(v[i]).not.toBe(v[j]);
      }
    }
  });

  it('is the same set of hex values a11y.css carries', () => {
    for (const hex of Object.values(COLOR_SAFE)) expect(a11yCss).toContain(hex);
  });

  it('the default choice tag colours also read at 4.5:1 on the card', () => {
    const missionCss = css('src/ui/mission/mission-ui.css');
    const dark = /data-tone='dark'\] \{\s*--accent: (#[0-9a-f]{6});/i.exec(missionCss);
    expect(dark).not.toBeNull();
    expect(contrastRatio(dark?.[1] ?? '', PANEL_BACKGROUND)).toBeGreaterThanOrEqual(4.5);
  });

  it('contrast maths is right at the ends', () => {
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 0);
    expect(contrastRatio('#777777', '#777777')).toBeCloseTo(1, 5);
  });
});

describe('a11y.css', () => {
  it('carries the caption backing alphas from the model', () => {
    for (const b of ['light', 'solid'] as const) {
      const re = new RegExp(
        `data-arc-caption-bg='${b}'\\][^{]*\\{[^}]*rgba\\(14, 10, 6, ([0-9.]+)\\)`,
      );
      const m = re.exec(a11yCss);
      expect(m, b).not.toBeNull();
      expect(Number(m![1])).toBe(CAPTION_BACKDROP_ALPHA[b]);
    }
    expect(css('src/ui/mission/mission-ui.css')).toContain(
      `rgba(14, 10, 6, ${CAPTION_BACKDROP_ALPHA.normal})`,
    );
  });

  it('stops animation and transitions under reduced motion, and loops', () => {
    expect(a11yCss).toMatch(/data-arc-reduce-motion='true'\] \*/);
    expect(a11yCss).toContain('animation-iteration-count: 1 !important');
    expect(a11yCss).toContain('transition-duration: 0.01ms !important');
  });

  it('only styles classes that exist in the HUD and mission CSS', () => {
    const owners = css('src/ui/hud/hud.css') + css('src/ui/mission/mission-ui.css');
    const used = new Set(a11yCss.match(/\.arc-[a-z0-9_-]+/g));
    for (const cls of used) expect(owners, cls).toContain(cls);
  });
});

describe('head bob follows reduced motion', () => {
  it('turns head bob off when Reduce motion is on and back on when it is off', () => {
    const calls: Array<{ crouchToggle?: boolean; headBob?: boolean }> = [];
    const settings = createSettingsController(new MemorySettingsStore());
    wireMissionSettings(settings, {
      ui: null,
      player: { applySettings: (p) => void calls.push(p) },
      captionSpeedFixed: true,
    });
    expect(calls.at(-1)?.headBob).toBe(true);
    settings.set({ reduceMotion: true });
    expect(calls.at(-1)?.headBob).toBe(false);
    settings.set({ reduceMotion: false });
    expect(calls.at(-1)?.headBob).toBe(true);
  });
});

describe('remapping is complete', () => {
  it('lists every engine action once, with a label', () => {
    const control = controlsControl(createSettingsController(new MemorySettingsStore()));
    expect(control.actions.map((a) => a.id)).toEqual([...ACTIONS]);
    for (const a of control.actions) expect(a.label.length).toBeGreaterThan(2);
    expect(new Set(control.actions.map((a) => a.label)).size).toBe(ACTIONS.length);
  });

  it('keeps a remap through a reload, and the Reset button clears it', () => {
    const storage = fakeStorage();
    const a = createSettingsController(new LocalSettingsStore(storage));
    const control = controlsControl(a);
    control.rebind('fire', 'KeyF', 0);
    const b = createSettingsController(new LocalSettingsStore(storage));
    expect(keybindsFrom(b).fire[0]).toBe('KeyF');
    controlsControl(b).reset();
    const c = createSettingsController(new LocalSettingsStore(storage));
    expect(keybindsFrom(c).fire).not.toContain('KeyF');
  });
});
