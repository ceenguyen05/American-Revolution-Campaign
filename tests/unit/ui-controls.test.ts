/**
 * UI-09: Settings > Controls. The saved `keybinds` record, the control the tab edits it through,
 * and the hand-off to the input device. The tab's DOM is covered by tests/e2e/controls.spec.ts.
 */
import { describe, expect, it } from 'vitest';
import {
  controlsControl,
  keybindsFrom,
  wireKeybinds,
  type KeybindTarget,
} from '../../src/app/settings-wire';
import { ACTIONS, DEFAULT_KEYBINDS, type Keybinds } from '../../src/gameplay/player/keybinds';
import { InputDevice } from '../../src/gameplay/player/input';
import { createSettingsController } from '../../src/ui/settings/settings-controller';
import {
  DEFAULT_SETTINGS,
  sanitizeKeybindRecord,
  sanitizeSettings,
} from '../../src/ui/settings/settings-model';
import { MemorySettingsStore } from '../../src/ui/settings/settings-store';

const fresh = (initial?: unknown) => createSettingsController(new MemorySettingsStore(initial));

describe('saved keybinds', () => {
  it('start empty, which means the defaults', () => {
    expect(DEFAULT_SETTINGS.keybinds).toEqual({});
    expect(sanitizeSettings(null).keybinds).toEqual({});
    expect(keybindsFrom(fresh())).toEqual(DEFAULT_KEYBINDS);
  });

  it('keeps only short string codes, at most 4 per action, and ignores junk', () => {
    const rec = sanitizeKeybindRecord({
      melee: ['KeyG', '', 7, 'x'.repeat(40), 'A', 'B', 'C', 'D'],
      jump: 'Space',
      '': ['KeyA'],
    });
    expect(rec).toEqual({ melee: ['KeyG', 'A', 'B', 'C'] });
    expect(sanitizeKeybindRecord([1, 2])).toEqual({});
    expect(sanitizeKeybindRecord('nope')).toEqual({});
    expect(sanitizeSettings({ keybinds: 5 }).keybinds).toEqual({});
  });

  it('are cleaned against the real actions when read (unknown dropped, gaps defaulted)', () => {
    const s = fresh({ keybinds: { melee: ['KeyG'], teleport: ['KeyT'] } });
    const table = keybindsFrom(s);
    expect(table.melee).toEqual(['KeyG']);
    expect(table.reload).toEqual(DEFAULT_KEYBINDS.reload);
    expect(Object.keys(table).sort()).toEqual([...ACTIONS].sort());
  });
});

describe('controlsControl', () => {
  it('lists every engine action once, with a name', () => {
    const c = controlsControl(fresh());
    expect(c.actions.map((a) => a.id)).toEqual([...ACTIONS]);
    expect(c.actions.every((a) => a.label.length > 0)).toBe(true);
    expect(c.actions.find((a) => a.id === 'melee')?.label).toBe('Butt stroke');
  });

  it('rebinds melee, saves it, and the saved copy loads back', () => {
    const store = new MemorySettingsStore();
    const s = createSettingsController(store);
    const c = controlsControl(s);
    expect(c.rebind('melee', 'KeyG', 0)).toEqual([]);
    expect(keybindsFrom(s).melee).toEqual(['KeyG']);
    // A second controller on the same store sees it: that is a reload.
    expect(keybindsFrom(createSettingsController(store)).melee).toEqual(['KeyG']);
  });

  it('moves a key off the action that held it and says which', () => {
    const s = fresh();
    const c = controlsControl(s);
    // R is Reload by default.
    expect(c.rebind('melee', 'KeyR', 0)).toEqual(['reload']);
    const t = keybindsFrom(s);
    expect(t.melee).toEqual(['KeyR']);
    expect(t.reload).toEqual([]);
    expect(c.bindings().reload).toEqual([]);
  });

  it('adds a second binding in the next slot and clears one', () => {
    const s = fresh();
    const c = controlsControl(s);
    c.rebind('melee', 'KeyG', 1);
    expect(keybindsFrom(s).melee).toEqual(['KeyF', 'KeyG']);
    c.clear('melee', 0);
    expect(keybindsFrom(s).melee).toEqual(['KeyG']);
    c.clear('melee', 0);
    expect(keybindsFrom(s).melee).toEqual([]);
  });

  it('restores the defaults', () => {
    const s = fresh();
    const c = controlsControl(s);
    c.rebind('melee', 'KeyR', 0);
    c.rebind('jump', 'KeyQ', 0);
    c.reset();
    expect(keybindsFrom(s)).toEqual(DEFAULT_KEYBINDS);
    expect(s.get().keybinds).toEqual({});
  });

  it('ignores an unknown action id', () => {
    const s = fresh();
    const c = controlsControl(s);
    expect(c.rebind('nope', 'KeyG', 0)).toEqual([]);
    c.clear('nope', 0);
    expect(s.get().keybinds).toEqual({});
  });

  it('names inputs for the buttons', () => {
    const c = controlsControl(fresh());
    expect(c.label('KeyF')).toBe('F');
    expect(c.label('Mouse2')).toBe('Right mouse');
    expect(c.label('ShiftLeft')).toBe('Left Shift');
  });
});

describe('wireKeybinds', () => {
  const target = () => {
    const calls: Keybinds[] = [];
    const t: KeybindTarget = { setKeybinds: (b) => void calls.push(b) };
    return { t, calls };
  };

  it('sends the saved table at wiring and on each change, not on other settings', () => {
    const s = fresh({ keybinds: { melee: ['KeyG'] } });
    const { t, calls } = target();
    const off = wireKeybinds(s, () => t);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.melee).toEqual(['KeyG']);
    s.set({ music: 0.3 });
    expect(calls).toHaveLength(1);
    controlsControl(s).rebind('melee', 'KeyH', 0);
    expect(calls).toHaveLength(2);
    expect(calls[1]!.melee).toEqual(['KeyH']);
    off();
    controlsControl(s).rebind('melee', 'KeyJ', 0);
    expect(calls).toHaveLength(2);
  });

  it('does nothing without an input device', () => {
    const s = fresh();
    const off = wireKeybinds(s, () => null);
    expect(() => controlsControl(s).rebind('melee', 'KeyG', 0)).not.toThrow();
    off();
  });

  it('drives a real input device: the new key acts, the old one no longer does', () => {
    const keys = new EventTarget();
    const dev = new InputDevice({ keys, mouse: new EventTarget() });
    const s = fresh();
    wireKeybinds(s, () => dev);
    const press = (code: string, type: 'keydown' | 'keyup' = 'keydown'): void => {
      const e = new Event(type) as Event & { code: string };
      e.code = code;
      keys.dispatchEvent(e);
    };
    press('KeyF');
    expect(dev.consumePressed('melee')).toBe(true);
    press('KeyF', 'keyup');

    controlsControl(s).rebind('melee', 'KeyG', 0);
    expect(dev.keybinds.melee).toEqual(['KeyG']);
    press('KeyF');
    expect(dev.consumePressed('melee')).toBe(false);
    press('KeyF', 'keyup');
    press('KeyG');
    expect(dev.held('melee')).toBe(true);
    expect(dev.consumePressed('melee')).toBe(true);
    dev.dispose();
  });
});
