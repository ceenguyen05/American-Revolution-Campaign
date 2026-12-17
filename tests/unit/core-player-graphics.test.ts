/**
 * E-21c: the player's frame cap, resolution scale and feature picks, and the one difficulty switch.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { Engine } from '../../src/core/engine';
import { parseFlags } from '../../src/core/flags';
import { FrameLimiter } from '../../src/core/frame-cap';
import { currentDifficulty, registerDifficulty, resetDifficulty } from '../../src/core/difficulty';
import {
  GraphicsService,
  effectivePreset,
  frameCapOf,
  resolveGraphicsChoice,
} from '../../src/core/capabilities/graphics';
import { PRESETS } from '../../src/core/presets';
import {
  MemoryGraphicsSettingsStore,
  sanitizeGraphicsSettings,
  defaultGraphicsSettings,
} from '../../src/core/settings/graphics-settings';

/** Frames drawn in `seconds` of display callbacks at `hz` under `cap`. */
function drawn(hz: number, cap: number | null, seconds = 10): number {
  const l = new FrameLimiter();
  l.setCap(cap);
  let n = 0;
  const step = 1000 / hz;
  for (let t = 0; t < seconds * 1000; t += step) if (!l.skips(t + 1000)) n++;
  return n / seconds;
}

describe('frame limiter', () => {
  it('lets every callback through without a cap', () => {
    expect(drawn(144, null)).toBeCloseTo(144, 0);
  });

  it('a 60 cap on a 60 Hz display drops nothing', () => {
    expect(drawn(60, 60)).toBeCloseTo(60, 0);
  });

  it('a 30 cap on a 60 Hz display draws every second callback', () => {
    expect(drawn(60, 30)).toBeCloseTo(30, 0);
  });

  it('a 60 cap on 75 and 144 Hz displays still averages about 60', () => {
    expect(drawn(75, 60)).toBeGreaterThan(57);
    expect(drawn(75, 60)).toBeLessThan(63);
    expect(drawn(144, 60)).toBeGreaterThan(57);
    expect(drawn(144, 60)).toBeLessThan(63);
  });

  it('starts over after a long gap instead of drawing a burst', () => {
    const l = new FrameLimiter();
    l.setCap(30);
    expect(l.skips(1000)).toBe(false);
    expect(l.skips(6000)).toBe(false); // a hidden tab came back
    expect(l.skips(6016)).toBe(true);
  });

  it('is off for the engine in a test run and settable otherwise', () => {
    const e = new Engine({ flags: parseFlags('?test=1', () => 'seed-x'), scheduler: null });
    expect(e.limiter.cap).toBeNull();
    e.limiter.setCap(30);
    expect(e.limiter.cap).toBe(30);
  });
});

describe('the player graphics picks', () => {
  const service = (): GraphicsService =>
    new GraphicsService({
      flags: { preset: null, renderer: 'auto' },
      store: new MemoryGraphicsSettingsStore(),
    });

  it('sanitises stored values and ignores junk', () => {
    const s = sanitizeGraphicsSettings({
      frameCap: 45,
      resolutionScale: 7,
      shadows: 'full',
      grass: 0.7,
      postFx: true,
    });
    expect(s).toMatchObject({
      frameCap: null,
      resolutionScale: 1,
      shadows: null,
      grass: null,
      postFx: null,
    });
    expect(
      sanitizeGraphicsSettings({
        frameCap: 30,
        resolutionScale: 0.1,
        shadows: 'off',
        grass: 0.5,
        postFx: false,
      }),
    ).toMatchObject({
      frameCap: 30,
      resolutionScale: 0.5,
      shadows: 'off',
      grass: 0.5,
      postFx: false,
    });
    expect(defaultGraphicsSettings().frameCap).toBeNull();
  });

  it('the service stores a cap and a scale, announces them and saves them', () => {
    const events: unknown[] = [];
    const store = new MemoryGraphicsSettingsStore();
    const g = new GraphicsService({
      flags: { preset: null, renderer: 'auto' },
      store,
      emit: (type, payload) => events.push([type, payload]),
    });
    g.setFrameCap(30);
    g.setResolutionScale(0.6);
    expect(frameCapOf(g.choice)).toBe(30);
    expect(g.choice.player.resolutionScale).toBe(0.6);
    expect(events.at(-1)).toMatchObject([
      'graphics.changed',
      { frameCap: 30, resolutionScale: 0.6 },
    ]);
    expect(store.load()).toMatchObject({ frameCap: 30, resolutionScale: 0.6 });
    g.setFrameCap(null);
    g.setResolutionScale(null);
    expect(frameCapOf(g.choice)).toBe(60); // the preset's: Low
    expect(g.choice.player.resolutionScale).toBeNull();
  });

  it('Low with every pick on never costs more than Low', () => {
    const g = service();
    g.setPreset('low');
    g.setShadows('off');
    g.setGrass(0.5);
    g.setPostFx(false);
    g.setResolutionScale(0.5);
    const base = PRESETS.low;
    const p = effectivePreset(g.choice);
    expect(p.shadows.mapSize).toBe(0);
    expect(p.grass.count).toBe(base.grass.count / 2);
    expect(p.resolutionScale).toBeLessThanOrEqual(base.resolutionScale);
    expect(p.dynamicResolution.max).toBeLessThanOrEqual(base.dynamicResolution.max);
    expect(Object.values(p.post).some(Boolean)).toBe(false);
  });

  it('the scale is the most the dynamic resolution may use, and the preset is untouched without a pick', () => {
    const plain = resolveGraphicsChoice(
      { preset: 'medium', renderer: 'auto' },
      { preset: null, backend: 'auto' },
      null,
    );
    expect(effectivePreset(plain)).toMatchObject({
      resolutionScale: PRESETS.low.resolutionScale,
    });
    const g = service();
    g.setPreset('high');
    g.setResolutionScale(0.8);
    const p = effectivePreset(g.choice);
    expect(p.resolutionScale).toBe(0.8);
    expect(p.dynamicResolution.max).toBe(0.8);
    expect(p.dynamicResolution.min).toBeLessThanOrEqual(0.8);
    expect(
      effectivePreset({ ...g.choice, player: { ...g.choice.player, resolutionScale: null } })
        .dynamicResolution,
    ).toEqual(PRESETS.high.dynamicResolution);
  });

  it('a preset with a vsync cap has no number unless the player picks one', () => {
    const g = service();
    g.setPreset('high');
    expect(frameCapOf(g.choice)).toBeNull();
    g.setFrameCap(60);
    expect(frameCapOf(g.choice)).toBe(60);
  });
});

describe('difficulty command', () => {
  afterEach(() => resetDifficulty(false));

  it('sets the NPC and the musket together and holds the level', () => {
    const e = new Engine({ flags: parseFlags('?test=1', () => 'seed-x'), scheduler: null });
    const calls: unknown[][] = [];
    e.addCommand('npc', (...a) => void calls.push(['npc', ...a]));
    e.addCommand('musket.set', (...a) => void calls.push(['musket.set', ...a]));
    registerDifficulty(e);
    expect(e.command('difficulty')).toBe('standard');
    expect(e.command('difficulty', 'veteran')).toBe('veteran');
    expect(calls).toEqual([
      ['npc', 'difficulty', 'veteran'],
      ['musket.set', { difficulty: 'veteran' }],
    ]);
    expect(currentDifficulty()).toBe('veteran');
    expect((e.state().sections as Record<string, unknown>)['difficulty']).toBe('veteran');
    expect(() => e.command('difficulty', 'easy')).toThrow(RangeError);
  });

  it('works before the NPC and musket systems exist', () => {
    const e = new Engine({ flags: parseFlags('?test=1', () => 'seed-x'), scheduler: null });
    registerDifficulty(e);
    expect(e.command('difficulty', 'story')).toBe('story');
    expect(currentDifficulty()).toBe('story');
  });
});
