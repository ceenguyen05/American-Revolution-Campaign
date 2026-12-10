/**
 * E-17: the engine-wide Blood and Gore flag. Default on (BRIEF), the `gore` command, the
 * state section and panel, listeners, and the two systems that read it: the horse (its
 * blood pool, with the old `horse blood` op as an alias) and the NPC wounds (handed to the
 * view every frame). Hits, deaths and losses do not depend on it.
 */
import { describe, expect, it } from 'vitest';
import { Scene } from 'three/webgpu';
import type { DebugControls } from '../../src/core/debug/registry';
import { Engine } from '../../src/core/engine';
import { parseFlags } from '../../src/core/flags';
import {
  GORE_COMMAND,
  GORE_DEFAULT,
  GoreFlags,
  goreFlags,
  type GoreView,
} from '../../src/core/gore';
import { HorseSystem, type HorseStateView } from '../../src/gameplay/horse/horse-system';
import { attachHorseView } from '../../src/gameplay/horse/mission-horse';
import { NpcSystem, type NpcStateView, type NpcViewLike } from '../../src/gameplay/npc/npc-system';
import { sampleMission } from './fixtures/sample-mission';

const newEngine = (): Engine =>
  new Engine({ flags: parseFlags('?test=1', () => 'fixed'), scheduler: null });

const goreState = (e: Engine): GoreView | undefined =>
  e.state().sections[GORE_COMMAND] as GoreView | undefined;

describe('gore flag service', () => {
  it('defaults on, as the BRIEF locks it', () => {
    expect(GORE_DEFAULT).toBe(true);
    expect(new GoreFlags().blood).toBe(true);
  });

  it('is made once per engine, on first use, with its command and state section', () => {
    const e = newEngine();
    expect(e.hasCommand('gore')).toBe(false);
    expect(goreState(e)).toBeUndefined();
    const g = goreFlags(e);
    expect(goreFlags(e)).toBe(g);
    expect(goreFlags(newEngine())).not.toBe(g);
    expect(e.hasCommand('gore')).toBe(true);
    expect(goreState(e)).toEqual({ blood: true });
  });

  it('the gore command sets, toggles and reports the flag', () => {
    const e = newEngine();
    const g = goreFlags(e);
    expect(e.command('gore', 'blood', false)).toBe(false);
    expect(g.blood).toBe(false);
    expect(goreState(e)).toEqual({ blood: false });
    expect(e.command('gore', 'blood', true)).toBe(true);
    expect(g.blood).toBe(true);
    // No value toggles.
    expect(e.command('gore', 'blood')).toBe(false);
    expect(e.command('gore', 'blood')).toBe(true);
    expect(e.command('gore', 'state')).toEqual({ blood: true });
    expect(() => e.command('gore', 'nope')).toThrow(/unknown op/);
  });

  it('listeners hear changes only, once each, until removed', () => {
    const g = new GoreFlags();
    const heard: boolean[] = [];
    const off = g.onChange((v) => heard.push(v));
    g.setBlood(true); // no change
    g.setBlood(false);
    g.setBlood(false); // no change
    g.setBlood(true);
    expect(heard).toEqual([false, true]);
    off();
    g.setBlood(false);
    expect(heard).toEqual([false, true]);
    const now: boolean[] = [];
    g.onChange((v) => now.push(v), true);
    expect(now).toEqual([false]);
  });

  it('a listener that removes itself does not stop the others', () => {
    const g = new GoreFlags();
    const heard: string[] = [];
    const offA = g.onChange(() => {
      heard.push('a');
      offA();
    });
    g.onChange(() => heard.push('b'));
    g.setBlood(false);
    g.setBlood(true);
    expect(heard).toEqual(['a', 'b', 'b']);
  });

  it('registers a Gore debug panel whose toggle sets the flag', () => {
    const e = newEngine();
    const g = goreFlags(e);
    const build = e.debug.entries().find(([name]) => name === 'Gore')?.[1];
    expect(build).toBeDefined();
    const toggles: Array<{ get: () => boolean; set: (v: boolean) => void }> = [];
    const ui: DebugControls = {
      number: () => {},
      toggle: (_l, get, set) => toggles.push({ get, set }),
      button: () => {},
      text: () => {},
      folder: () => ui,
    };
    build?.(ui);
    expect(toggles).toHaveLength(1);
    expect(toggles[0]?.get()).toBe(true);
    toggles[0]?.set(false);
    expect(g.blood).toBe(false);
    expect(toggles[0]?.get()).toBe(false);
  });
});

describe('horse reads the gore flag', () => {
  const horseState = (e: Engine): HorseStateView => e.command('horse', 'state') as HorseStateView;

  it('attach makes the flag; the horse view and state show it', () => {
    const e = newEngine();
    const sys = new HorseSystem(e);
    sys.attach();
    expect(e.hasCommand('gore')).toBe(true);
    expect(sys.blood).toBe(true);
    expect(horseState(e).blood).toBe(true);
    e.command('gore', 'blood', false);
    expect(sys.blood).toBe(false);
    expect(horseState(e).blood).toBe(false);
  });

  it('the horse `blood` op, property and panel toggle are aliases of the shared flag', () => {
    const e = newEngine();
    const sys = new HorseSystem(e);
    sys.attach();
    const g = goreFlags(e);
    expect(e.command('horse', 'blood', false)).toBe(false);
    expect(g.blood).toBe(false);
    expect(e.command('gore', 'state')).toEqual({ blood: false });
    expect(e.command('horse', 'blood')).toBe(true); // toggles, as before
    expect(g.blood).toBe(true);
    sys.blood = false;
    expect(g.blood).toBe(false);
    const toggles = new Map<string, { get: () => boolean; set: (v: boolean) => void }>();
    const ui: DebugControls = {
      number: () => {},
      toggle: (l, get, set) => toggles.set(l, { get, set }),
      button: () => {},
      text: () => {},
      folder: () => ui,
    };
    e.debug
      .entries()
      .find(([n]) => n === 'Horse')?.[1](ui);
    const t = toggles.get('blood (gore flag)');
    expect(t?.get()).toBe(false);
    t?.set(true);
    expect(g.blood).toBe(true);
  });

  it('the blood pool under a dead horse shows only with the flag on; the death is the same', () => {
    const run = (on: boolean) => {
      const e = newEngine();
      const sys = new HorseSystem(e);
      sys.attach();
      const scene = new Scene();
      attachHorseView(e, sys, scene);
      e.command('gore', 'blood', on);
      sys.place({ x: 0, z: 0 });
      const downs: string[] = [];
      sys.onDown((_r, by) => downs.push(by));
      expect(sys.kill('debug')).toBe(true);
      e.step(120); // goes over in 0.6 s and lies still
      e.frame(0);
      const pool = scene.getObjectByName('horse-blood');
      const view = sys.view();
      return { pool: pool?.visible === true, dead: view.dead, downs, e, sys, scene };
    };
    const on = run(true);
    const off = run(false);
    expect(on.pool).toBe(true);
    expect(off.pool).toBe(false);
    // The loss and the death do not depend on the flag.
    expect(on.dead).toBe(true);
    expect(off.dead).toBe(true);
    expect(on.downs).toEqual(['debug']);
    expect(off.downs).toEqual(['debug']);
    // Turning it off mid-mission hides the pool the next frame; on shows it again.
    on.e.command('gore', 'blood', false);
    on.e.frame(16);
    expect(on.scene.getObjectByName('horse-blood')?.visible).toBe(false);
    on.e.command('horse', 'blood', true);
    on.e.frame(32);
    expect(on.scene.getObjectByName('horse-blood')?.visible).toBe(true);
  });

  it('hits land the same with the flag off', () => {
    const hitWith = (on: boolean) => {
      const e = newEngine();
      const sys = new HorseSystem(e);
      sys.attach();
      e.command('gore', 'blood', on);
      sys.place({ x: 0, z: 0, seed: 7 });
      const r = sys.applyHit('body', 1, 'debug');
      return { r, wounds: sys.view().wounds };
    };
    expect(hitWith(false)).toEqual(hitWith(true));
  });
});

describe('NPC wounds read the gore flag', () => {
  class FakeView implements NpcViewLike {
    blood: boolean | undefined = undefined;
    update(
      _w: unknown,
      _a: number,
      _f: { x: number; z: number },
      _d: boolean,
      blood?: boolean,
    ): void {
      this.blood = blood;
    }
    dispose(): void {}
  }

  it('headless (no engine): on by default', () => {
    const sys = new NpcSystem(sampleMission());
    expect(sys.blood).toBe(true);
  });

  it('attach makes the flag; state, view and panel follow it every frame', () => {
    const e = newEngine();
    const view = new FakeView();
    const sys = new NpcSystem(sampleMission(), { view });
    sys.attach(e);
    expect(e.hasCommand('gore')).toBe(true);
    e.frame(0);
    expect(view.blood).toBe(true);
    expect((e.command('npc', 'state') as NpcStateView).blood).toBe(true);
    e.command('gore', 'blood', false);
    e.frame(16);
    expect(view.blood).toBe(false);
    expect(sys.blood).toBe(false);
    expect((e.state().sections.npc as NpcStateView).blood).toBe(false);
    // The horse alias reaches the NPCs too: one flag for every system.
    const horse = new HorseSystem(e);
    horse.attach();
    e.command('horse', 'blood', true);
    e.frame(32);
    expect(view.blood).toBe(true);
    const texts = new Map<string, () => string>();
    const ui: DebugControls = {
      number: () => {},
      toggle: () => {},
      button: () => {},
      text: (l, get) => texts.set(l, get),
      folder: () => ui,
    };
    e.debug
      .entries()
      .find(([n]) => n === 'NPC')?.[1](ui);
    expect(texts.get('blood (gore flag)')?.()).toBe('on');
  });

  it('the flag outlives a detached system (a mission ending keeps the choice)', () => {
    const e = newEngine();
    const sys = new NpcSystem(sampleMission());
    sys.attach(e);
    e.command('gore', 'blood', false);
    sys.detach();
    expect(sys.blood).toBe(true); // headless again
    expect(e.hasCommand('gore')).toBe(true);
    const next = new NpcSystem(sampleMission());
    next.attach(e);
    expect(next.blood).toBe(false);
  });
});
