/**
 * UI-07 / UI-07b: Blood and Gore reaches the engine as `command('gore', 'blood', on)` once the
 * engine-wide gore flag exists (it is made when the first horse or NPC system attaches), at wiring
 * time, on every change and when the command appears later. With no gore flag nothing is sent and
 * nothing throws. A horse-only engine is covered too: the horse's attach makes the flag, so its
 * `gore` command is the only one the wiring needs.
 */
import { describe, expect, it } from 'vitest';
import { wireBloodSetting, type BloodTarget } from '../../src/app/settings-wire';
import { createSettingsController } from '../../src/ui/settings/settings-controller';
import { MemorySettingsStore } from '../../src/ui/settings/settings-store';

type Call = [string, ...unknown[]];

/** A stand-in engine: commands registered by name, step systems run on `step()`. */
function fakeEngine(withGore: boolean) {
  const commands = new Map<string, (...args: unknown[]) => unknown>();
  const calls: Call[] = [];
  const systems = new Map<string, () => void>();
  const gore = { blood: true };
  const addGore = (): void => {
    commands.set('gore', (op, on) => {
      calls.push(['gore', op, on]);
      if (op === 'blood') gore.blood = on !== false;
      return gore.blood;
    });
  };
  /** The horse system: its attach makes the gore flag (E-17), then it adds its own command. */
  const addHorse = (): void => {
    if (!commands.has('gore')) addGore();
    commands.set('horse', (op, on) => {
      calls.push(['horse', op, on]);
      return gore.blood;
    });
  };
  if (withGore) addGore();
  const engine: BloodTarget = {
    hasCommand: (n) => commands.has(n),
    command: (n, ...args) => {
      const run = commands.get(n);
      if (!run) throw new Error(`no command named ${n}`);
      return run(...args);
    },
    addStepSystem: (name, run) => {
      systems.set(name, run);
      return () => void systems.delete(name);
    },
  };
  return {
    engine,
    calls,
    gore,
    systems,
    addGore,
    addHorse,
    removeGore: () => commands.delete('gore'),
    step: () => systems.forEach((run) => run()),
  };
}

const newSettings = () => createSettingsController(new MemorySettingsStore());

describe('Blood and Gore wiring (UI-07b)', () => {
  it('sends the default (on) when the gore flag exists at wiring time', () => {
    const f = fakeEngine(true);
    wireBloodSetting(newSettings(), f.engine);
    expect(f.calls).toEqual([['gore', 'blood', true]]);
    expect(f.gore.blood).toBe(true);
  });

  it('wires a saved off value at mission start', () => {
    const f = fakeEngine(true);
    const settings = newSettings();
    settings.set({ bloodGore: false });
    wireBloodSetting(settings, f.engine);
    expect(f.calls).toEqual([['gore', 'blood', false]]);
    expect(f.gore.blood).toBe(false);
  });

  it('sends off when the setting is toggled off, and on again when toggled back on', () => {
    const f = fakeEngine(true);
    const settings = newSettings();
    wireBloodSetting(settings, f.engine);
    settings.set({ bloodGore: false });
    expect(f.gore.blood).toBe(false);
    expect(f.calls.at(-1)).toEqual(['gore', 'blood', false]);
    settings.set({ bloodGore: true });
    expect(f.gore.blood).toBe(true);
    expect(f.calls.at(-1)).toEqual(['gore', 'blood', true]);
  });

  it('sends nothing and throws nothing with no gore flag and no horse, through changes and steps', () => {
    const f = fakeEngine(false);
    const settings = newSettings();
    expect(() => wireBloodSetting(settings, f.engine)).not.toThrow();
    expect(() => settings.set({ bloodGore: false })).not.toThrow();
    expect(() => f.step()).not.toThrow();
    expect(f.calls).toEqual([]);
  });

  it('applies the current value when gore appears after the wiring, once', () => {
    const f = fakeEngine(false);
    const settings = newSettings();
    wireBloodSetting(settings, f.engine);
    settings.set({ bloodGore: false });
    f.addGore();
    f.step();
    expect(f.calls).toEqual([['gore', 'blood', false]]);
    f.step();
    f.step();
    expect(f.calls).toHaveLength(1); // not resent every step
    settings.set({ bloodGore: true });
    expect(f.calls.at(-1)).toEqual(['gore', 'blood', true]);
  });

  it('covers a horse mission with no NPCs: the horse attach makes gore, one gore send, no horse send', () => {
    const f = fakeEngine(false);
    const settings = newSettings();
    settings.set({ bloodGore: false });
    wireBloodSetting(settings, f.engine);
    f.addHorse();
    f.step();
    f.step();
    expect(f.calls).toEqual([['gore', 'blood', false]]);
    expect(f.gore.blood).toBe(false);
    settings.set({ bloodGore: true });
    expect(f.calls.at(-1)).toEqual(['gore', 'blood', true]);
    expect(f.calls.some((c) => c[0] === 'horse')).toBe(false);
  });

  it('sends again when gore goes away and a new one comes back', () => {
    const f = fakeEngine(true);
    wireBloodSetting(newSettings(), f.engine);
    f.removeGore();
    f.step();
    f.addGore();
    f.step();
    expect(f.calls).toHaveLength(2);
  });

  it('stops after the remover runs, and a second wiring on one engine replaces the first', () => {
    const f = fakeEngine(true);
    const settings = newSettings();
    const off = wireBloodSetting(settings, f.engine);
    off();
    expect(f.systems.size).toBe(0);
    const before = f.calls.length;
    settings.set({ bloodGore: false });
    expect(f.calls).toHaveLength(before);

    wireBloodSetting(settings, f.engine);
    wireBloodSetting(settings, f.engine);
    expect(f.systems.size).toBe(1);
    const n = f.calls.length;
    settings.set({ bloodGore: true });
    expect(f.calls).toHaveLength(n + 1); // one subscriber, one command
  });
});
