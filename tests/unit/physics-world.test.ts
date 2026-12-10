import { beforeAll, describe, expect, it } from 'vitest';
import { Engine } from '../../src/core/engine';
import { parseFlags } from '../../src/core/flags';
import { CollisionGroups } from '../../src/physics/groups';
import { loadRapier, type Rapier } from '../../src/physics/rapier';
import { PhysicsWorld, quatYX } from '../../src/physics/world';

let rapier: Rapier;
beforeAll(async () => {
  rapier = await loadRapier();
});

function engine(search: string): Engine {
  return new Engine({ flags: parseFlags(search, () => 'fixed'), scheduler: null });
}

/** Drives `frames` rendered frames of `ms` each. */
function frames(e: Engine, count: number, ms = 1000 / 60, startMs = 0): number {
  let now = startMs;
  for (let i = 0; i < count; i++) {
    e.frame(now);
    now += ms;
  }
  return now;
}

describe('PhysicsWorld', () => {
  it('runs pre hooks, the solver, then post hooks, in order', () => {
    const p = new PhysicsWorld(rapier);
    const order: string[] = [];
    p.addPrePhysics('a', () => order.push('pre-a'));
    p.addPrePhysics('b', () => order.push('pre-b'));
    const remove = p.addPostPhysics('c', () => order.push('post-c'));
    p.step();
    remove();
    p.step();
    expect(order).toEqual(['pre-a', 'pre-b', 'post-c', 'pre-a', 'pre-b']);
    expect(p.steps).toBe(2);
    expect(p.world.timestep).toBeCloseTo(1 / 60, 6); // stored as f32
  });

  it('lets queries see new colliders before the first step', () => {
    const p = new PhysicsWorld(rapier);
    p.addBox({ x: 0, y: -0.5, z: 0, hx: 5, hy: 0.5, hz: 5, groups: CollisionGroups.terrain });
    p.refreshQueries();
    const hit = p.world.castRay(
      new rapier.Ray({ x: 0, y: 10, z: 0 }, { x: 0, y: -1, z: 0 }),
      100,
      true,
      undefined,
      CollisionGroups.groundQuery,
    );
    expect(hit?.timeOfImpact).toBeCloseTo(10, 4);
  });

  it('builds quaternions that match yaw-then-pitch rotations', () => {
    const q = quatYX(Math.PI / 2, 0);
    expect(q.y).toBeCloseTo(Math.SQRT1_2, 10);
    expect(q.w).toBeCloseTo(Math.SQRT1_2, 10);
    const r = quatYX(0, -Math.PI / 6);
    expect(Math.hypot(r.x, r.y, r.z, r.w)).toBeCloseTo(1, 10);
    expect(r.x).toBeLessThan(0);
  });

  it('round-trips a snapshot and replays identically for 120 steps', () => {
    const p = new PhysicsWorld(rapier);
    p.addBox({ x: 0, y: -0.5, z: 0, hx: 20, hy: 0.5, hz: 20 });
    const ball = p.world.createRigidBody(
      rapier.RigidBodyDesc.dynamic().setTranslation(0.3, 3, 0).setLinvel(1, 0, 0.5),
    );
    p.world.createCollider(rapier.ColliderDesc.ball(0.2).setRestitution(0.4), ball);
    for (let i = 0; i < 30; i++) p.step();
    const restored = rapier.World.restoreSnapshot(p.snapshot());
    for (let i = 0; i < 120; i++) {
      p.world.step();
      restored.step();
    }
    const a = ball.translation();
    const b = restored.getRigidBody(ball.handle).translation();
    expect(b).toEqual(a);
    restored.free();
  });
});

describe('PhysicsWorld on the engine clock', () => {
  it('steps once per fixed step of sim time, not per rendered frame', () => {
    const e = engine('?seed=1');
    const p = new PhysicsWorld(rapier);
    p.attach(e);
    const now = frames(e, 1 + 120, 1000 / 120); // 120 Hz display for one second
    expect(p.steps).toBe(60);
    frames(e, 30, 1000 / 30, now); // 30 Hz display for one more second
    expect(p.steps).toBeGreaterThanOrEqual(117);
    expect(p.steps).toBeLessThanOrEqual(121);
  });

  it('does not step while paused and slows to a crawl in the choice freeze', () => {
    const e = engine('?seed=1');
    const p = new PhysicsWorld(rapier);
    p.attach(e);
    let now = frames(e, 61);
    const before = p.steps;
    e.setPaused(true);
    now = frames(e, 120, 1000 / 60, now);
    expect(p.steps).toBe(before);
    e.setPaused(false);
    e.setChoiceFreeze(true);
    now = frames(e, 30, 1000 / 60, now); // ramp in (0.35 s)
    const frozenStart = p.steps;
    frames(e, 120, 1000 / 60, now); // 2 s at 0.05x = 0.1 s of sim = 6 steps
    expect(p.steps - frozenStart).toBeGreaterThanOrEqual(5);
    expect(p.steps - frozenStart).toBeLessThanOrEqual(7);
  });

  it('steps only on demand in test mode', () => {
    const e = engine('?test=1');
    const p = new PhysicsWorld(rapier);
    p.attach(e);
    frames(e, 100);
    expect(p.steps).toBe(0);
    e.step(42);
    expect(p.steps).toBe(42);
    const s = e.state().sections.physics as { steps: number; colliders: number };
    expect(s.steps).toBe(42);
  });
});
