/**
 * L-53: the Settings rows for the finer graphics picks and difficulty, and what they call. The
 * screens (keyboard, saved, in the pause menu) are tests/e2e/settings-l53.spec.ts.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { difficultyControl, graphicsControl } from '../../src/app/settings-wire';
import { GraphicsService, effectivePreset } from '../../src/core/capabilities/graphics';
import { currentDifficulty, resetDifficulty } from '../../src/core/difficulty';
import { PRESETS } from '../../src/core/presets';
import { MemoryGraphicsSettingsStore } from '../../src/core/settings/graphics-settings';
import { DIFFICULTY_IDS } from '../../src/ui/settings/settings-view';

const service = (): GraphicsService =>
  new GraphicsService({
    flags: { preset: 'medium', renderer: 'auto' },
    store: new MemoryGraphicsSettingsStore(),
  });

afterEach(() => resetDifficulty(false));

describe('graphics control', () => {
  it('starts on "the preset" for every pick', () => {
    const c = graphicsControl(service());
    expect(c.detail!()).toEqual({
      frameCap: null,
      resolutionScale: null,
      shadows: null,
      grass: null,
      postFx: null,
    });
    expect(c.presetScale!()).toBe(PRESETS.medium.resolutionScale);
  });

  it('passes each pick to the service and reads it back', () => {
    const g = service();
    const c = graphicsControl(g);
    c.setFrameCap!(30);
    c.setResolutionScale!(0.6);
    c.setShadows!('off');
    c.setGrass!(0.5);
    c.setPostFx!(false);
    expect(c.detail!()).toEqual({
      frameCap: 30,
      resolutionScale: 0.6,
      shadows: 'off',
      grass: 0.5,
      postFx: false,
    });
    const eff = effectivePreset(g.choice);
    expect(eff.resolutionScale).toBe(0.6);
    expect(eff.shadows.mapSize).toBe(0);
    expect(eff.grass.count).toBe(Math.round(PRESETS.medium.grass.count * 0.5));
    expect(eff.post.bloom).toBe(false);
    // The preset's own scale does not move with the player's pick.
    expect(c.presetScale!()).toBe(PRESETS.medium.resolutionScale);
    c.setFrameCap!(null);
    c.setResolutionScale!(null);
    c.setShadows!(null);
    c.setGrass!(null);
    c.setPostFx!(null);
    expect(Object.values(c.detail!()).every((v) => v === null)).toBe(true);
  });

  it('keeps the scale inside 50 to 100 percent', () => {
    const c = graphicsControl(service());
    c.setResolutionScale!(0.1);
    expect(c.detail!().resolutionScale).toBe(0.5);
    c.setResolutionScale!(4);
    expect(c.detail!().resolutionScale).toBe(1);
  });
});

describe('difficulty control', () => {
  it('sends the level through the engine command when there is one', () => {
    resetDifficulty(false);
    const sent: unknown[][] = [];
    const c = difficultyControl({
      hasCommand: (n) => n === 'difficulty',
      command: (...a) => void sent.push(a),
    });
    c.set('veteran');
    expect(sent).toEqual([['difficulty', 'veteran']]);
  });

  it('keeps the level itself on a page with no engine command', () => {
    resetDifficulty(false);
    const c = difficultyControl({ hasCommand: () => false, command: () => undefined });
    expect(c.level()).toBe('standard');
    c.set('story');
    expect(currentDifficulty()).toBe('story');
    expect(c.level()).toBe('story');
  });

  it('offers the three levels the engine knows', () => {
    expect(DIFFICULTY_IDS).toEqual(['story', 'standard', 'veteran']);
  });
});
