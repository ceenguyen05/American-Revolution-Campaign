import { beforeAll, describe, expect, it } from 'vitest';
import { Engine } from '../../src/core/engine';
import { parseFlags } from '../../src/core/flags';
import { MAX_SCRIPT_STEPS, ScriptedInput } from '../../src/core/input-script';
import { createTestHook } from '../../src/core/test-hook';
import {
  DEFAULT_CAMERA_TUNING,
  FirstPersonCameraRig,
  type RigInput,
} from '../../src/gameplay/player/camera-rig';
import { InputDevice } from '../../src/gameplay/player/input';
import {
  DEFAULT_KEYBINDS,
  inputLabel,
  rebind,
  reverseKeybinds,
  sanitizeKeybinds,
} from '../../src/gameplay/player/keybinds';
import { Player, type PlayerStateView } from '../../src/gameplay/player/player';
import { CollisionGroups } from '../../src/physics/groups';
import { loadRapier, type Rapier } from '../../src/physics/rapier';
import { PhysicsWorld } from '../../src/physics/world';

let rapier: Rapier;
beforeAll(async () => {
  rapier = await loadRapier();
});

function keyEvent(type: string, code: string, repeat = false): Event {
  return Object.assign(new Event(type, { cancelable: true }), { code, repeat });
}
function mouseEvent(type: string, extra: Record<string, number>): Event {
  return Object.assign(new Event(type), extra);
}

describe('keybinds', () => {
  it('has a binding for every movement action and no shared keys', () => {
    const rev = reverseKeybinds(DEFAULT_KEYBINDS);
    for (const [code, actions] of rev) expect(actions, code).toHaveLength(1);
    expect(DEFAULT_KEYBINDS.forward).toContain('KeyW');
    expect(DEFAULT_KEYBINDS.crouch).not.toContain('ControlLeft');
  });

  it('rebinding moves a key off its old action', () => {
    const b = rebind(DEFAULT_KEYBINDS, 'jump', 'KeyW');
    expect(b.jump[0]).toBe('KeyW');
    expect(b.forward).not.toContain('KeyW');
    expect(b.forward).toContain('ArrowUp');
  });

  it('sanitizes stored tables', () => {
    const b = sanitizeKeybinds({ jump: ['KeyF', 7, ''], bogus: ['KeyQ'], run: 'nope' });
    expect(b.jump).toEqual(['KeyF']);
    expect(b.run).toEqual(DEFAULT_KEYBINDS.run);
    expect(sanitizeKeybinds(null)).toEqual(DEFAULT_KEYBINDS);
    expect(inputLabel('KeyW')).toBe('W');
    expect(inputLabel('Mouse2')).toBe('Right mouse');
  });
});

describe('InputDevice', () => {
  function device() {
    const keys = new EventTarget();
    const mouse = new EventTarget();
    return { keys, mouse, dev: new InputDevice({ keys, mouse }) };
  }

  it('maps held keys and buttons through the keybinds', () => {
    const { keys, mouse, dev } = device();
    keys.dispatchEvent(keyEvent('keydown', 'KeyW'));
    mouse.dispatchEvent(mouseEvent('mousedown', { button: 0 }));
    expect(dev.held('forward')).toBe(true);
    expect(dev.held('fire')).toBe(true);
    keys.dispatchEvent(keyEvent('keyup', 'KeyW'));
    expect(dev.held('forward')).toBe(false);
    keys.dispatchEvent(keyEvent('keydown', 'ArrowUp'));
    expect(dev.held('forward')).toBe(true);
    keys.dispatchEvent(new Event('blur'));
    expect(dev.held('forward')).toBe(false);
  });

  it('remembers a tap until it is consumed, ignoring key repeat', () => {
    const { keys, dev } = device();
    keys.dispatchEvent(keyEvent('keydown', 'Space'));
    keys.dispatchEvent(keyEvent('keydown', 'Space', true));
    keys.dispatchEvent(keyEvent('keyup', 'Space'));
    expect(dev.held('jump')).toBe(false);
    expect(dev.consumePressed('jump')).toBe(true);
    expect(dev.consumePressed('jump')).toBe(false);
  });

  it('prevents page scrolling for bound keys', () => {
    const { keys } = device();
    const e = keyEvent('keydown', 'Space');
    keys.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
  });

  it('counts mouse movement only while the pointer is locked', () => {
    const { mouse, dev } = device();
    mouse.dispatchEvent(mouseEvent('mousemove', { movementX: 10, movementY: 4 }));
    expect(dev.consumeLook()).toEqual({ dx: 0, dy: 0 });
    dev.forceLocked(true);
    mouse.dispatchEvent(mouseEvent('mousemove', { movementX: 10, movementY: 4 }));
    mouse.dispatchEvent(mouseEvent('mousemove', { movementX: -3, movementY: 1 }));
    expect(dev.consumeLook()).toEqual({ dx: 7, dy: 5 });
    expect(dev.consumeLook()).toEqual({ dx: 0, dy: 0 });
  });

  it('applies new keybinds at once', () => {
    const { keys, dev } = device();
    dev.setKeybinds(rebind(dev.keybinds, 'forward', 'KeyI'));
    keys.dispatchEvent(keyEvent('keydown', 'KeyI'));
    expect(dev.held('forward')).toBe(true);
    dev.dispose();
    keys.dispatchEvent(keyEvent('keydown', 'KeyW'));
    expect(dev.held('forward')).toBe(false);
  });
});

describe('ScriptedInput', () => {
  it('hands out one step at a time and expands steps', () => {
    const s = new ScriptedInput();
    s.push([{ steps: 2, move: [0, 1], hold: ['run'] }, { look: [5, -2] }]);
    expect(s.pendingSteps).toBe(3);
    expect(s.next()?.moveY).toBe(1);
    expect(s.next()?.hold.has('run')).toBe(true);
    const last = s.next()!;
    expect(last.lookYawDeg).toBe(5);
    expect(last.moveY).toBe(0);
    expect(s.next()).toBeNull();
    expect(s.active).toBe(false);
  });

  it('clamps axes and rejects bad frames', () => {
    const s = new ScriptedInput();
    s.push([{ move: [3, -9] }]);
    expect(s.next()).toMatchObject({ moveX: 1, moveY: -1 });
    expect(() => s.push([{ steps: 0 }])).toThrow(RangeError);
    expect(() => s.push([{ steps: 1.5 }])).toThrow(RangeError);
    expect(() => s.push([{ steps: MAX_SCRIPT_STEPS + 1 }])).toThrow(RangeError);
  });
});

describe('FirstPersonCameraRig', () => {
  const base: RigInput = {
    feetX: 0,
    feetY: 10,
    feetZ: 0,
    heading: 0,
    pitch: 0,
    crouched: false,
    grounded: true,
    speed: 0,
    mantleProgress: null,
    landingSpeed: 0,
  };

  it('sits at standing eye height and eases to crouch in 0.2 s', () => {
    const rig = new FirstPersonCameraRig();
    expect(rig.update(base, 1 / 60).y).toBeCloseTo(10 + DEFAULT_CAMERA_TUNING.standEye, 6);
    for (let i = 0; i < 6; i++) rig.update({ ...base, crouched: true }, 1 / 60);
    const mid = rig.pose.eyeHeight;
    expect(mid).toBeLessThan(DEFAULT_CAMERA_TUNING.standEye);
    expect(mid).toBeGreaterThan(DEFAULT_CAMERA_TUNING.crouchEye);
    for (let i = 0; i < 7; i++) rig.update({ ...base, crouched: true }, 1 / 60);
    expect(rig.pose.eyeHeight).toBeCloseTo(DEFAULT_CAMERA_TUNING.crouchEye, 6);
  });

  it('bobs while walking, and not at all with head bob off', () => {
    const on = new FirstPersonCameraRig();
    const off = new FirstPersonCameraRig({ headBob: false });
    let spreadOn = 0;
    let spreadOff = 0;
    for (let i = 0; i < 120; i++) {
      const a = on.update({ ...base, speed: 2 }, 1 / 60);
      const b = off.update({ ...base, speed: 2 }, 1 / 60);
      if (i > 30) {
        spreadOn = Math.max(spreadOn, Math.abs(a.bob));
        spreadOff = Math.max(spreadOff, Math.abs(b.bob) + Math.abs(b.roll));
      }
    }
    expect(spreadOn).toBeGreaterThan(0.005);
    expect(spreadOn).toBeLessThan(0.05);
    expect(spreadOff).toBe(0);
  });

  it('freezes bob and springs when sim time stops', () => {
    const rig = new FirstPersonCameraRig();
    for (let i = 0; i < 40; i++) rig.update({ ...base, speed: 2 }, 1 / 60);
    const y = rig.pose.y;
    for (let i = 0; i < 20; i++) rig.update({ ...base, speed: 2 }, 0);
    expect(rig.pose.y).toBe(y);
  });

  it('dips on a hard landing and settles back', () => {
    const rig = new FirstPersonCameraRig();
    rig.update(base, 1 / 60);
    rig.update({ ...base, landingSpeed: 6 }, 1 / 60);
    let lowest = Infinity;
    for (let i = 0; i < 20; i++) lowest = Math.min(lowest, rig.update(base, 1 / 60).y);
    expect(lowest).toBeLessThan(10 + DEFAULT_CAMERA_TUNING.standEye - 0.03);
    for (let i = 0; i < 120; i++) rig.update(base, 1 / 60);
    expect(rig.pose.y).toBeCloseTo(10 + DEFAULT_CAMERA_TUNING.standEye, 3);
  });

  it('clamps FOV and pitch', () => {
    const rig = new FirstPersonCameraRig({ fov: 140 });
    const p = rig.update({ ...base, pitch: 3 }, 1 / 60);
    expect(p.fov).toBe(100);
    expect(p.pitch).toBeCloseTo((85 * Math.PI) / 180, 6);
  });
  it('keeps the landing and kick springs bounded on slow frames', () => {
    const rig = new FirstPersonCameraRig();
    rig.update({ ...base, landingSpeed: 6 }, 0.1);
    rig.kick(3, 2);
    let pose = rig.update(base, 0.1);
    for (let i = 0; i < 100; i++) pose = rig.update(base, 0.1);
    expect(Math.abs(pose.roll)).toBeLessThan(0.001);
    expect(pose.y).toBeCloseTo(10 + DEFAULT_CAMERA_TUNING.standEye, 3);
  });
});

describe('Player on the engine', () => {
  function setup(search = '?test=1') {
    const e = new Engine({ flags: parseFlags(search, () => 'fixed'), scheduler: null });
    const p = new PhysicsWorld(rapier);
    p.addBox({ x: 0, y: -0.5, z: 0, hx: 60, hy: 0.5, hz: 60, groups: CollisionGroups.terrain });
    p.addBox({ x: 0, y: 0.5, z: -12.6, hx: 2, hy: 0.5, hz: 0.6 }); // 1 m block, face at z = -12
    p.attach(e);
    const player = new Player(e, p, { spawn: { x: 0, y: 0.05, z: 0 }, groundAt: () => 0 });
    player.attach();
    return { e, p, player, hook: createTestHook(e) };
  }
  const view = (e: Engine): PlayerStateView => e.state().sections.player as PlayerStateView;

  it('walks forward under scripted input', () => {
    const { e, hook } = setup();
    hook.step(30);
    expect(view(e).grounded).toBe(true);
    expect(hook.input([{ steps: 120, move: [0, 1] }])).toBe(120);
    hook.step(120);
    const v = view(e);
    expect(v.pos[2]).toBeLessThan(-3);
    expect(Math.abs(v.pos[0])).toBeLessThan(0.01);
    expect(v.scriptedPending).toBe(0);
  });

  it('turns with scripted look and walks the new way', () => {
    const { e, hook } = setup();
    hook.step(10);
    hook.input([
      { steps: 30, look: [3, 0] },
      { steps: 90, move: [0, 1], hold: ['run'] },
    ]);
    hook.step(120);
    const v = view(e);
    expect(v.heading).toBeCloseTo(90, 6);
    expect(v.pos[0]).toBeGreaterThan(3); // heading 90 = east
  });

  it('mantles the block and reports it in state and events', () => {
    const { e, hook } = setup();
    hook.step(10);
    const seen: number[] = [];
    e.bus.on('player.mantled', (m) => seen.push(m.height));
    hook.input([{ steps: 400, move: [0, 1] }]);
    let mantleSeen = false;
    for (let i = 0; i < 400; i++) {
      hook.step(1);
      if (view(e).stance === 'mantle') mantleSeen = true;
      if (view(e).pos[2] < -13) break;
    }
    expect(mantleSeen).toBe(true);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toBeGreaterThan(0.9);
    expect(view(e).pos[1]).toBeGreaterThan(0.95);
  });

  it('is knocked by a hit and flinches at a near miss, away from the side they came from', () => {
    const { e, player, hook } = setup();
    hook.step(10);
    const rollAfter = (emit: () => void): number => {
      player.rig.reset();
      player.frame(1, 0);
      emit();
      player.frame(1, 1 / 60);
      return player.pose.roll;
    };
    // Facing north: east is on the right.
    const right = rollAfter(() =>
      e.bus.emitNow('npc.playerHit', { damage: 20, health: 80, x: 1, z: 0 }),
    );
    const left = rollAfter(() =>
      e.bus.emitNow('npc.playerHit', { damage: 20, health: 60, x: -1, z: 0 }),
    );
    const miss = rollAfter(() =>
      e.bus.emitNow('npc.nearMiss', { x: 1, y: 1.5, z: 0, distance: 1 }),
    );
    expect(Math.sign(right)).toBe(-Math.sign(left));
    expect(Math.sign(miss)).toBe(Math.sign(right));
    expect(Math.abs(miss)).toBeLessThan(Math.abs(right) / 3);
  });

  it('teleports through the hook', () => {
    const { e, hook } = setup();
    hook.teleport(5, -7);
    expect(view(e).pos).toEqual([5, 0.05, -7]);
    hook.step(30);
    expect(view(e).grounded).toBe(true);
  });

  it('replays identically from the same script', () => {
    const script = [
      { steps: 60, move: [0, 1] as const, hold: ['run'] },
      { steps: 20, look: [2, 0] as const, move: [0.5, 1] as const },
      { steps: 1, move: [0, 1] as const, hold: ['jump'] },
      { steps: 120, move: [-0.3, 1] as const },
      { steps: 60, hold: ['crouch'], move: [0, -1] as const },
    ];
    const run = () => {
      const { e, hook } = setup();
      hook.input(script);
      hook.step(400);
      return view(e);
    };
    const a = run();
    const b = run();
    expect(b.pos).toEqual(a.pos);
    expect(b.velocity).toEqual(a.velocity);
    expect(b.heading).toBe(a.heading);
  });

  it('holds still while the sim is paused (real-time frames, no steps)', () => {
    const { e, p, player } = setup('?seed=1');
    let now = 0;
    for (let i = 0; i < 61; i++) e.frame((now += 1000 / 60));
    e.scriptedInput.push([{ steps: 600, move: [0, 1] }]);
    e.setPaused(true);
    const z = player.controller.state.feet.z;
    const steps = p.steps;
    for (let i = 0; i < 60; i++) e.frame((now += 1000 / 60));
    expect(p.steps).toBe(steps);
    expect(player.controller.state.feet.z).toBe(z);
    e.setPaused(false);
    for (let i = 0; i < 60; i++) e.frame((now += 1000 / 60));
    expect(player.controller.state.feet.z).toBeLessThan(z - 0.5);
  });
});
