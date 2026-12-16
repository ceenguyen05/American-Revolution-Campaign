/**
 * Gun crew arms (gun-drill-spec section 4, code only): the target pose per drill action, the easing
 * between them and the bones it turns. A bare skeleton, no GPU.
 */
import { describe, expect, it } from 'vitest';
import { Bone, Group, Object3D } from 'three';
import { GunWork, WORK_EASE_S, gunArmPose, type ArmPose } from '../../src/render/anim/gun-work';
import { isGunAction } from '../../src/gameplay/gun/gun-tuning';

const ACTIONS = [
  'gun-sponge',
  'gun-ram',
  'gun-vent',
  'gun-prime',
  'gun-aim',
  'gun-fire',
  'gun-push',
];

function rig(): { model: Group; bones: Record<string, Object3D> } {
  const model = new Group();
  const bones: Record<string, Object3D> = {};
  for (const [name, parent] of [
    ['LeftArm', null],
    ['LeftForeArm', 'LeftArm'],
    ['RightArm', null],
    ['RightForeArm', 'RightArm'],
  ] as const) {
    const b = new Bone();
    b.name = name;
    (parent ? bones[parent]! : model).add(b);
    bones[name] = b;
  }
  return { model, bones };
}

describe('gun crew arm poses', () => {
  it('every drill action the crew uses has a pose, and none else does', () => {
    const p = {} as ArmPose;
    for (const a of ACTIONS) {
      expect(isGunAction(a)).toBe(true);
      expect(gunArmPose(a, 1, p)).toBe(true);
    }
    expect(gunArmPose('none', 1, p)).toBe(false);
    expect(gunArmPose('butt', 1, p)).toBe(false);
  });

  it('the ram pumps: the arms reach out further at the top of the beat than at the bottom', () => {
    const lo = {} as ArmPose;
    const hi = {} as ArmPose;
    gunArmPose('gun-ram', 0, lo);
    gunArmPose('gun-ram', Math.PI / 2 / 2.86, hi);
    expect(hi.liftR).toBeLessThan(lo.liftR); // more negative is more forward
    expect(hi.elbowR).toBeGreaterThan(lo.elbowR); // the elbows straighten as the rammer goes in
  });

  it('a shot: the match arm is out before the touch-off, the other hand is at the ear after it', () => {
    const before = {} as ArmPose;
    const after = {} as ArmPose;
    gunArmPose('gun-fire', 0.05, before);
    gunArmPose('gun-fire', 0.7, after);
    expect(before.liftR).toBeLessThan(-1);
    expect(before.liftL).toBeGreaterThan(-0.3);
    expect(after.liftL).toBeLessThan(-1);
    expect(after.elbowL).toBeLessThan(-1.5);
  });
});

describe('GunWork layer', () => {
  it('eases toward a pose over a fraction of a second and turns the arm bones', () => {
    const { model, bones } = rig();
    const w = new GunWork();
    expect(w.active).toBe(false);
    w.apply(model, 1 / 60, 'gun-sponge', 0.5);
    const first = w.pose.liftR;
    expect(first).toBeLessThan(0);
    expect(first).toBeGreaterThan(-0.95 * 0.3); // one frame is a small step of the way
    for (let i = 0; i < 60; i++) w.apply(model, 1 / 60, 'gun-sponge', 0.5);
    expect(w.pose.liftL).toBeCloseTo(-0.95, 1);
    expect(bones.LeftArm!.quaternion.w).toBeLessThan(0.999);
    expect(bones.RightForeArm!.quaternion.w).toBeLessThan(0.999);
    expect(WORK_EASE_S).toBeLessThan(0.3);
  });

  it('goes back to rest when the work ends and then costs nothing', () => {
    const { model } = rig();
    const w = new GunWork();
    for (let i = 0; i < 60; i++) w.apply(model, 1 / 60, 'gun-ram', 1);
    expect(w.active).toBe(true);
    for (let i = 0; i < 240; i++) w.apply(model, 1 / 60, null, 0);
    expect(w.active).toBe(false);
  });

  it('a rig without arm bones does no harm', () => {
    const w = new GunWork();
    expect(() => w.apply(new Group(), 1 / 60, 'gun-fire', 0.1)).not.toThrow();
  });
});

describe('GunWork allocation', () => {
  it('makes no garbage while a crew works (a handful of scavenges over 400k calls)', async () => {
    const { PerformanceObserver } = await import('node:perf_hooks');
    const { model } = rig();
    const w = new GunWork();
    const actions = ['gun-sponge', 'gun-ram', 'gun-prime', 'gun-fire', 'gun-aim', null];
    // Warm up so JIT and one-time bone lookups are out of the window.
    for (let i = 0; i < 2000; i++) w.apply(model, 1 / 60, actions[i % 6] ?? null, i / 60);
    let scavenges = 0;
    const obs = new PerformanceObserver((list) => (scavenges += list.getEntries().length));
    obs.observe({ entryTypes: ['gc'] });
    for (let i = 0; i < 400_000; i++) w.apply(model, 1 / 60, actions[(i >> 5) % 6] ?? null, i / 60);
    await new Promise((r) => setTimeout(r, 50));
    obs.disconnect();
    // A few boxed numbers are tolerated (about 4 here); the old per-call objects and key arrays gave 13.
    expect(scavenges).toBeLessThanOrEqual(6);
  });
});
