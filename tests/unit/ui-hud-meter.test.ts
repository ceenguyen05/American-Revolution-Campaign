import { afterEach, describe, expect, it } from 'vitest';
import {
  clampMeter,
  MeterBoard,
  meterCue,
  meterLevel,
  meterPercent,
  meterView,
  RISING_AT,
  SEVERE_AT,
} from '../../src/ui/hud/meter-model';
import { clearHudMeters, getHudMeters, registerHud, setHudMeter } from '../../src/ui/hud/api';
import type { HudHandle } from '../../src/ui/hud/hud';

describe('meter model', () => {
  it('clamps to 0..1 and reads junk as 0', () => {
    expect(clampMeter(-2)).toBe(0);
    expect(clampMeter(3)).toBe(1);
    expect(clampMeter(0.4)).toBe(0.4);
    expect(clampMeter(Number.NaN)).toBe(0);
    expect(clampMeter(Infinity)).toBe(0);
    expect(clampMeter('x' as never)).toBe(0);
  });

  it('rounds to whole percents', () => {
    expect(meterPercent(0)).toBe(0);
    expect(meterPercent(0.624)).toBe(62);
    expect(meterPercent(0.625)).toBe(63);
    expect(meterPercent(1.4)).toBe(100);
  });

  it('levels: steady, rising, severe, with a word for each cue (not colour alone)', () => {
    expect(meterLevel(0)).toBe('steady');
    expect(meterLevel(RISING_AT * 100 - 1)).toBe('steady');
    expect(meterLevel(RISING_AT * 100)).toBe('rising');
    expect(meterLevel(SEVERE_AT * 100 - 1)).toBe('rising');
    expect(meterLevel(SEVERE_AT * 100)).toBe('severe');
    expect(meterLevel(100)).toBe('severe');
    expect(meterCue('steady')).toBe('');
    expect(meterCue('rising')).toBe('Rising');
    expect(meterCue('severe')).toBe('Severe');
  });

  it('builds a view with a reading for assistive tech', () => {
    expect(meterView('thirst', 'Thirst', 0.3)).toEqual({
      id: 'thirst',
      label: 'Thirst',
      percent: 30,
      level: 'steady',
      cue: '',
      text: 'Thirst: 30 percent',
    });
    const v = meterView('heat', 'Heat', 0.92);
    expect(v.level).toBe('severe');
    expect(v.text).toBe('Heat: 92 percent, severe');
    // An empty label falls back to the id rather than showing a blank bar.
    expect(meterView('fatigue', '  ', 0.1).label).toBe('fatigue');
  });
});

describe('MeterBoard', () => {
  it('keeps meters in the order they were first reported and ignores changes under a percent', () => {
    const b = new MeterBoard();
    expect(b.size).toBe(0);
    expect(b.set('thirst', 'Thirst', 0.2)).toBe(true);
    expect(b.set('heat', 'Heat', 0.5)).toBe(true);
    const v = b.version;
    expect(b.set('thirst', 'Thirst', 0.2004)).toBe(false);
    expect(b.version).toBe(v);
    expect(b.set('thirst', 'Thirst', 0.3)).toBe(true);
    expect(b.entries().map((m) => m.id)).toEqual(['thirst', 'heat']);
    expect(b.entries()[0]?.percent).toBe(30);
  });

  it('notices a new label and rejects an empty id', () => {
    const b = new MeterBoard();
    b.set('t', 'Thirst', 0.5);
    expect(b.set('t', 'Parched', 0.5)).toBe(true);
    expect(b.entries()[0]?.label).toBe('Parched');
    expect(b.set('', 'x', 1)).toBe(false);
    expect(b.size).toBe(1);
  });

  it('clear empties it once and bumps the version only when something was there', () => {
    const b = new MeterBoard();
    const v0 = b.version;
    b.clear();
    expect(b.version).toBe(v0);
    b.set('t', 'Thirst', 0.5);
    const v1 = b.version;
    b.clear();
    expect(b.size).toBe(0);
    expect(b.version).toBe(v1 + 1);
  });
});

describe('HUD meter API', () => {
  afterEach(() => {
    registerHud(null);
    clearHudMeters();
  });

  const fake = (): HudHandle & { calls: unknown[][]; cleared: number } => {
    const hud = {
      calls: [] as unknown[][],
      cleared: 0,
      setMeter: (...a: unknown[]) => hud.calls.push(a),
      clearMeters: () => hud.cleared++,
    };
    return hud as never;
  };

  it('keeps a reading made before the HUD exists and hands it over on registration', () => {
    setHudMeter('thirst', 'Thirst', 0.4);
    setHudMeter('heat', 'Heat', 0.9);
    expect(getHudMeters().map((m) => m.id)).toEqual(['thirst', 'heat']);
    const hud = fake();
    registerHud(hud);
    expect(hud.calls).toEqual([
      ['thirst', 'Thirst', 0.4],
      ['heat', 'Heat', 0.9],
    ]);
  });

  it('forwards changes to the registered HUD once, and nothing for the same reading', () => {
    const hud = fake();
    registerHud(hud);
    setHudMeter('thirst', 'Thirst', 0.5);
    setHudMeter('thirst', 'Thirst', 0.5);
    setHudMeter('thirst', 'Thirst', 0.502);
    expect(hud.calls).toEqual([['thirst', 'Thirst', 0.5]]);
  });

  it('clearing drops the store and tells the HUD', () => {
    const hud = fake();
    registerHud(hud);
    setHudMeter('thirst', 'Thirst', 0.5);
    clearHudMeters();
    expect(getHudMeters()).toEqual([]);
    expect(hud.cleared).toBe(1);
    // A HUD that registers later sees no stale bar.
    const late = fake();
    registerHud(late);
    expect(late.calls).toEqual([]);
  });
});
