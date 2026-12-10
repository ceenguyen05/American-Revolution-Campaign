import { beforeAll, describe, expect, it } from 'vitest';
import {
  CharacterController,
  DEFAULT_CHARACTER_TUNING,
  NO_INPUT,
  type CharacterInput,
  type CharacterTuning,
} from '../../src/physics/character';
import { CollisionGroups } from '../../src/physics/groups';
import { loadRapier, type Rapier } from '../../src/physics/rapier';
import { PhysicsWorld } from '../../src/physics/world';

let rapier: Rapier;
beforeAll(async () => {
  rapier = await loadRapier();
});

const DT = 1 / 60;
const NORTH = 0; // heading 0 = -z

/** Flat terrain-group floor with its top at y = 0. */
function flatWorld(): PhysicsWorld {
  const p = new PhysicsWorld(rapier);
  p.addBox({ x: 0, y: -0.5, z: 0, hx: 50, hy: 0.5, hz: 50, groups: CollisionGroups.terrain });
  return p;
}

/** A static block with its base on the floor, front face at z = -faceZ (north of origin). */
function block(p: PhysicsWorld, faceZ: number, height: number, depth = 1.2, width = 3): void {
  p.addBox({
    x: 0,
    y: height / 2,
    z: -faceZ - depth / 2,
    hx: width / 2,
    hy: height / 2,
    hz: depth / 2,
  });
}

function spawn(p: PhysicsWorld, tuning: Partial<CharacterTuning> = {}, z = 0): CharacterController {
  const c = new CharacterController(p, { x: 0, y: 0.05, z }, tuning);
  p.addPrePhysics('test', () => {});
  return c;
}

function run(
  p: PhysicsWorld,
  c: CharacterController,
  input: Partial<CharacterInput>,
  steps: number,
) {
  const full = { ...NO_INPUT, ...input };
  for (let i = 0; i < steps; i++) {
    c.step(full, DT);
    p.step();
  }
}

function settle(p: PhysicsWorld, c: CharacterController): void {
  run(p, c, {}, 30);
}

describe('character controller: ground and speed', () => {
  it('settles on the floor and reports grounded', () => {
    const p = flatWorld();
    const c = spawn(p);
    settle(p, c);
    expect(c.state.grounded).toBe(true);
    expect(c.state.feet.y).toBeGreaterThanOrEqual(0);
    expect(c.state.feet.y).toBeLessThan(0.05);
  });

  it('accelerates to walk and run speed, not instantly', () => {
    const p = flatWorld();
    const c = spawn(p);
    settle(p, c);
    run(p, c, { moveY: 1, heading: NORTH }, 3);
    expect(c.state.speed).toBeLessThan(1); // inertia: 3 steps in, still well under walk
    run(p, c, { moveY: 1, heading: NORTH }, 60);
    expect(c.state.speed).toBeCloseTo(DEFAULT_CHARACTER_TUNING.walkSpeed, 1);
    run(p, c, { moveY: 1, run: true, heading: NORTH }, 90);
    expect(c.state.speed).toBeCloseTo(DEFAULT_CHARACTER_TUNING.runSpeed, 1);
    expect(c.state.feet.z).toBeLessThan(-3); // moved north
    // Releasing the keys stops over a few tenths of a second, not in one step.
    run(p, c, {}, 3);
    expect(c.state.speed).toBeGreaterThan(2);
    run(p, c, {}, 40);
    expect(c.state.speed).toBeLessThan(0.05);
  });

  it('is slower backwards and sideways', () => {
    const p = flatWorld();
    const c = spawn(p);
    settle(p, c);
    run(p, c, { moveY: -1 }, 90);
    const back = c.state.speed;
    run(p, c, { moveX: 1 }, 90);
    const side = c.state.speed;
    expect(back).toBeCloseTo(
      DEFAULT_CHARACTER_TUNING.walkSpeed * DEFAULT_CHARACTER_TUNING.backFactor,
      1,
    );
    expect(side).toBeCloseTo(
      DEFAULT_CHARACTER_TUNING.walkSpeed * DEFAULT_CHARACTER_TUNING.strafeFactor,
      1,
    );
  });
});

describe('character controller: slopes and steps', () => {
  /** A ramp rising to the north at `deg`, its low edge buried at z = -1. */
  function ramp(p: PhysicsWorld, deg: number): void {
    const a = (deg * Math.PI) / 180;
    const len = 8;
    const thick = 0.5;
    // Box centred so its top face passes through (z = -1, y = 0) and rises northwards.
    const cz = -1 - (len / 2) * Math.cos(a) + (thick / 2) * Math.sin(a) * -1;
    const cy = (len / 2) * Math.sin(a) - (thick / 2) * Math.cos(a);
    p.addBox({ x: 0, y: cy, z: cz, hx: 2, hy: thick / 2, hz: len / 2, rotX: a });
  }

  it('walks up a 30 degree slope', () => {
    const p = flatWorld();
    ramp(p, 30);
    const c = spawn(p);
    settle(p, c);
    run(p, c, { moveY: 1 }, 180);
    expect(c.state.feet.y).toBeGreaterThan(1.2);
  });

  it('cannot climb a 55 degree slope', () => {
    const p = flatWorld();
    ramp(p, 55);
    const c = spawn(p, { mantlePushTime: Infinity });
    settle(p, c);
    run(p, c, { moveY: 1 }, 180);
    expect(c.state.feet.y).toBeLessThan(0.4);
  });

  it('steps up 0.3 m without jumping', () => {
    const p = flatWorld();
    block(p, 1, 0.3, 2);
    const c = spawn(p);
    settle(p, c);
    run(p, c, { moveY: 1 }, 120);
    expect(c.state.feet.z).toBeLessThan(-1.5);
    expect(c.state.feet.y).toBeGreaterThan(0.28);
    expect(c.state.feet.y).toBeLessThan(0.36);
    expect(c.state.grounded).toBe(true);
  });

  it('is stopped by a 0.5 m block when not mantling', () => {
    const p = flatWorld();
    block(p, 1, 0.5, 2);
    const c = spawn(p, { mantlePushTime: Infinity });
    settle(p, c);
    run(p, c, { moveY: 1 }, 120);
    expect(c.state.feet.y).toBeLessThan(0.05);
    expect(c.state.feet.z).toBeGreaterThan(-1);
  });
});

describe('character controller: jump', () => {
  it('jumps about half a metre and lands', () => {
    const p = flatWorld();
    const c = spawn(p);
    settle(p, c);
    let peak = 0;
    c.step({ ...NO_INPUT, jump: true }, DT);
    p.step();
    expect(c.state.jumpedThisStep).toBe(true);
    let landed = false;
    for (let i = 0; i < 90; i++) {
      c.step({ ...NO_INPUT, jump: true }, DT); // held: no repeat jump
      p.step();
      peak = Math.max(peak, c.state.feet.y);
      landed ||= c.state.landedThisStep;
    }
    expect(peak).toBeGreaterThan(0.4);
    expect(peak).toBeLessThan(0.65);
    expect(landed).toBe(true);
    expect(c.state.grounded).toBe(true);
  });

  it('gains no speed from repeated jumping', () => {
    const p = flatWorld();
    const c = spawn(p);
    settle(p, c);
    let fastest = 0;
    for (let i = 0; i < 300; i++) {
      c.step(
        { ...NO_INPUT, moveY: 1, moveX: i % 40 < 20 ? 1 : -1, run: true, jump: i % 2 === 0 },
        DT,
      );
      p.step();
      fastest = Math.max(fastest, Math.hypot(c.state.velocity.x, c.state.velocity.z));
    }
    expect(fastest).toBeLessThanOrEqual(DEFAULT_CHARACTER_TUNING.runSpeed + 1e-6);
  });
});

describe('character controller: crouch', () => {
  /** A slab whose underside is `clearance` above the floor, spanning z -2..-6. */
  function ceiling(p: PhysicsWorld, clearance: number): void {
    p.addBox({ x: 0, y: clearance + 0.25, z: -4, hx: 2, hy: 0.25, hz: 2 });
  }

  it('crouches under a 1.2 m ceiling and refuses to stand there', () => {
    const p = flatWorld();
    ceiling(p, 1.2);
    const c = spawn(p);
    settle(p, c);
    // Standing, the 1.8 m capsule is blocked at the slab edge.
    run(p, c, { moveY: 1 }, 90);
    expect(c.state.feet.z).toBeGreaterThan(-2);
    // Crouched (1.1 m) it fits underneath.
    run(p, c, { moveY: 1, crouch: true }, 120);
    expect(c.state.crouched).toBe(true);
    expect(c.state.feet.z).toBeLessThan(-3);
    expect(c.height).toBeCloseTo(1.1, 5);
    // Letting go of crouch under the slab: still crouched, standBlocked.
    run(p, c, {}, 10);
    expect(c.state.crouched).toBe(true);
    expect(c.state.standBlocked).toBe(true);
    expect(c.canStand()).toBe(false);
    // Walking out the far side, it stands up on its own.
    run(p, c, { moveY: 1 }, 240);
    expect(c.state.feet.z).toBeLessThan(-6.3);
    expect(c.state.crouched).toBe(false);
    expect(c.height).toBeCloseTo(1.8, 5);
  });

  it('keeps the feet in place when the capsule changes height', () => {
    const p = flatWorld();
    const c = spawn(p);
    settle(p, c);
    const y0 = c.state.feet.y;
    run(p, c, { crouch: true }, 5);
    expect(c.state.feet.y).toBeCloseTo(y0, 2);
    run(p, c, {}, 5);
    expect(c.state.crouched).toBe(false);
    expect(c.state.feet.y).toBeCloseTo(y0, 2);
  });
});

describe('character controller: mantle', () => {
  /** Walks north; stops 10 steps after a mantle ends (so it doesn't walk off the far side). */
  function walkInto(p: PhysicsWorld, c: CharacterController, steps: number) {
    let mantled = false;
    let after = -1;
    for (let i = 0; i < steps && after !== 0; i++) {
      c.step({ ...NO_INPUT, moveY: 1 }, DT);
      p.step();
      mantled ||= c.state.mantledThisStep;
      if (after > 0) after--;
      else if (mantled && after < 0 && !c.state.mantle) after = 10;
    }
    return mantled;
  }

  it('mantles onto a 1 m box by pushing forward', () => {
    const p = flatWorld();
    block(p, 1, 1.0);
    const c = spawn(p);
    settle(p, c);
    expect(walkInto(p, c, 180)).toBe(true);
    expect(c.state.mantle).toBeNull();
    expect(c.state.feet.y).toBeGreaterThan(0.98);
    expect(c.state.feet.y).toBeLessThan(1.06);
    expect(c.state.feet.z).toBeLessThan(-1.2);
    expect(c.state.grounded).toBe(true);
  });

  it('mantles at once when jump is pressed facing a ledge', () => {
    const p = flatWorld();
    block(p, 0.6, 0.8);
    const c = spawn(p);
    settle(p, c);
    c.step({ ...NO_INPUT, moveY: 1, jump: true }, DT);
    p.step();
    expect(c.state.mantledThisStep).toBe(true);
    expect(c.stance).toBe('mantle');
    const d = c.state.mantle!.duration;
    expect(d).toBeGreaterThanOrEqual(DEFAULT_CHARACTER_TUNING.mantleTimeMin);
    expect(d).toBeLessThanOrEqual(DEFAULT_CHARACTER_TUNING.mantleTimeMax);
  });

  it('does not mantle a 1.6 m wall', () => {
    const p = flatWorld();
    block(p, 1, 1.6);
    const c = spawn(p);
    settle(p, c);
    expect(walkInto(p, c, 180)).toBe(false);
    c.step({ ...NO_INPUT, moveY: 1, jump: true }, DT);
    p.step();
    expect(c.state.mantledThisStep).toBe(false);
    run(p, c, {}, 60);
    expect(c.state.feet.y).toBeLessThan(0.05);
  });

  it('does not mantle when there is no headroom on top', () => {
    const p = flatWorld();
    block(p, 1, 1.0);
    // A beam 1.0 m above the box top: the 1.8 m capsule cannot stand there.
    p.addBox({ x: 0, y: 2.0 + 0.1, z: -1.6, hx: 1.5, hy: 0.1, hz: 0.6 });
    const c = spawn(p);
    settle(p, c);
    expect(walkInto(p, c, 180)).toBe(false);
    expect(c.state.feet.y).toBeLessThan(0.05);
  });

  it('finds the ledge only in reach', () => {
    const p = flatWorld();
    block(p, 2.5, 1.0);
    const c = spawn(p);
    settle(p, c);
    expect(c.findLedge(NORTH)).toBeNull();
    expect(c.findLedge(Math.PI)).toBeNull(); // facing away
  });
});

describe('character controller: determinism', () => {
  function script(i: number): CharacterInput {
    return {
      moveX: Math.sin(i * 0.05),
      moveY: i % 200 < 150 ? 1 : -0.5,
      heading: i * 0.01,
      run: i % 300 < 120,
      jump: i % 97 === 0,
      crouch: i % 400 > 340,
    };
  }

  function play(): { x: number; y: number; z: number } {
    const p = flatWorld();
    block(p, 6, 0.3, 2);
    block(p, 12, 1.0);
    const c = spawn(p);
    for (let i = 0; i < 900; i++) {
      c.step(script(i), DT);
      p.step();
    }
    const out = { ...c.state.feet };
    p.dispose();
    return out;
  }

  it('gives identical positions for identical inputs', () => {
    const a = play();
    const b = play();
    expect(b.x).toBe(a.x);
    expect(b.y).toBe(a.y);
    expect(b.z).toBe(a.z);
    expect(Math.hypot(a.x, a.z)).toBeGreaterThan(5);
  });
});
