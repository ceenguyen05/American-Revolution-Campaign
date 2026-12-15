import { beforeAll, describe, expect, it } from 'vitest';
import { CharacterController, NO_INPUT } from '../../src/physics/character';
import { CollisionGroups } from '../../src/physics/groups';
import { loadRapier, type Rapier } from '../../src/physics/rapier';
import { PhysicsWorld } from '../../src/physics/world';
import {
  MAX_PUSH_SPEED,
  MIN_DISTANCE,
  personalSpacePush,
  type PlayerBodies,
} from '../../src/gameplay/player/personal-space';

let rapier: Rapier;
beforeAll(async () => {
  rapier = await loadRapier();
});

const DT = 1 / 60;

const bodiesOf = (pts: Array<[number, number]>): PlayerBodies => ({
  near: (_px, _pz, _r, visit) => {
    for (const [x, z] of pts) visit(x, z);
  },
});

describe('personalSpacePush', () => {
  it('pushes straight away from a man who is too close, by the overlap', () => {
    const out = { x: 0, z: 0 };
    personalSpacePush(0, 0.4, bodiesOf([[0, 0]]), 1, out);
    expect(out.x).toBeCloseTo(0, 6);
    expect(out.z).toBeCloseTo(MIN_DISTANCE - 0.4, 6);
  });

  it('does nothing outside the personal space', () => {
    const out = { x: 9, z: 9 };
    personalSpacePush(0, MIN_DISTANCE + 0.01, bodiesOf([[0, 0]]), 1, out);
    expect(out).toEqual({ x: 0, z: 0 });
  });

  it('caps one step, and leaves by a fixed side when exactly on top of a man', () => {
    const out = { x: 0, z: 0 };
    personalSpacePush(0, 0, bodiesOf([[0, 0]]), 0.05, out);
    expect(Math.hypot(out.x, out.z)).toBeCloseTo(0.05, 6);
    expect(out.x).toBeGreaterThan(0);
  });
});

describe('player against a standing man', () => {
  function world(): PhysicsWorld {
    const p = new PhysicsWorld(rapier);
    p.addBox({ x: 0, y: -0.5, z: 0, hx: 50, hy: 0.5, hz: 50, groups: CollisionGroups.terrain });
    p.addPrePhysics('test', () => {});
    return p;
  }

  /** One fixed step the way Player.step does it: controller, then the personal-space push. */
  function stepWith(
    c: CharacterController,
    bodies: PlayerBodies,
    input: Partial<typeof NO_INPUT>,
  ): void {
    c.step({ ...NO_INPUT, ...input }, DT);
    const f = c.state.feet;
    const p = personalSpacePush(f.x, f.z, bodies, MAX_PUSH_SPEED * DT, { x: 0, z: 0 });
    if (p.x !== 0 || p.z !== 0) c.nudge(p.x, p.z);
  }

  it('running straight at a standing man stops at his personal space and does not get stuck', () => {
    const p = world();
    const c = new CharacterController(p, { x: 0, y: 0.05, z: 3 });
    const man = bodiesOf([[0, 0]]);
    for (let i = 0; i < 30; i++) {
      c.step(NO_INPUT, DT);
      p.step();
    }
    let closest = 99;
    for (let i = 0; i < 240; i++) {
      stepWith(c, man, { moveY: 1, heading: 0, run: true });
      p.step();
      closest = Math.min(closest, Math.hypot(c.state.feet.x, c.state.feet.z));
    }
    expect(closest).toBeGreaterThan(MIN_DISTANCE - 0.1);
    // Aimed a little off-centre, the player slides round him and carries on north.
    const q = world();
    const d = new CharacterController(q, { x: 0.15, y: 0.05, z: 3 });
    for (let i = 0; i < 30; i++) {
      d.step(NO_INPUT, DT);
      q.step();
    }
    for (let i = 0; i < 420; i++) {
      stepWith(d, man, { moveY: 1, heading: 0, run: true });
      q.step();
    }
    expect(d.state.feet.z).toBeLessThan(-2);
  });

  it('never pushes the player into a wall', () => {
    const p = world();
    // A wall 0.4 m behind the player (south), a man on his north side pushing him into it.
    p.addBox({ x: 0, y: 1, z: 3.7, hx: 5, hy: 1, hz: 0.2 });
    const c = new CharacterController(p, { x: 0, y: 0.05, z: 3 });
    for (let i = 0; i < 30; i++) {
      c.step(NO_INPUT, DT);
      p.step();
    }
    const man = bodiesOf([[0, 2.6]]);
    for (let i = 0; i < 120; i++) {
      stepWith(c, man, {});
      p.step();
    }
    expect(c.state.feet.z).toBeLessThan(3.5 + 1e-3);
  });
});
