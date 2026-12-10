import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ELEMENTS,
  gateOpen,
  mergeElements,
  OPEN_GATE,
  sameElements,
  shownElements,
} from '../../src/ui/hud/visibility-model';
import {
  currentHud,
  getHudElements,
  onHudElementsChange,
  registerHud,
  setHudElements,
} from '../../src/ui/hud/api';
import type { HudHandle } from '../../src/ui/hud/hud';

describe('HUD visibility', () => {
  it('defaults: no crosshair (BRIEF), everything else on', () => {
    expect(DEFAULT_ELEMENTS).toEqual({
      compass: true,
      objective: true,
      ammo: true,
      crosshair: false,
    });
  });

  it('shows the chosen parts when the game is open', () => {
    expect(shownElements(DEFAULT_ELEMENTS, true, OPEN_GATE)).toEqual(DEFAULT_ELEMENTS);
    const custom = mergeElements({ ...DEFAULT_ELEMENTS }, { compass: false, crosshair: true });
    expect(shownElements(custom, true, OPEN_GATE)).toEqual({
      compass: false,
      objective: true,
      ammo: true,
      crosshair: true,
    });
  });

  it('H (master off) hides everything, crosshair included', () => {
    const all = { compass: true, objective: true, ammo: true, crosshair: true };
    expect(Object.values(shownElements(all, false, OPEN_GATE))).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });

  it('a mission hold, an open choice or a finished mission hides everything', () => {
    const all = { compass: true, objective: true, ammo: true, crosshair: true };
    const none = [false, false, false, false];
    for (const gate of [
      { free: false, choosing: false, playing: true },
      { free: true, choosing: true, playing: true },
      { free: true, choosing: false, playing: false },
    ]) {
      expect(gateOpen(gate)).toBe(false);
      expect(Object.values(shownElements(all, true, gate))).toEqual(none);
    }
  });

  it('ignores unknown keys and non-boolean values when merging', () => {
    const merged = mergeElements({ ...DEFAULT_ELEMENTS }, {
      compass: 'no',
      health: true,
    } as never);
    expect(sameElements(merged, DEFAULT_ELEMENTS)).toBe(true);
    expect('health' in merged).toBe(false);
  });
});

describe('setHudElements (Settings API)', () => {
  const fake = (): HudHandle & { patches: unknown[] } => {
    const patches: unknown[] = [];
    return { patches, setElements: (p: unknown) => patches.push(p) } as never;
  };

  it('remembers the choice before a HUD exists and reports changes once', () => {
    const seen: unknown[] = [];
    const off = onHudElementsChange((e) => seen.push(e));
    expect(setHudElements({ crosshair: true })).toMatchObject({ crosshair: true, compass: true });
    expect(getHudElements().crosshair).toBe(true);
    setHudElements({ crosshair: true }); // no change, no event
    expect(seen).toHaveLength(1);
    setHudElements({ crosshair: false });
    expect(seen).toHaveLength(2);
    off();
    setHudElements({ ammo: false });
    expect(seen).toHaveLength(2);
    setHudElements({ ammo: true });
  });

  it('drives the registered HUD', () => {
    const hud = fake();
    registerHud(hud);
    expect(currentHud()).toBe(hud);
    setHudElements({ objective: false });
    expect(hud.patches).toEqual([{ objective: false }]);
    registerHud(null);
    setHudElements({ objective: true });
    expect(hud.patches).toHaveLength(1);
  });
});
