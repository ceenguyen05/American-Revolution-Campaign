import { describe, expect, it } from 'vitest';
import { Bone, Group, Object3D, Vector3 } from 'three/webgpu';
import { buildLadder } from '../../src/render/anim/contract';
import { LocoBlender } from '../../src/render/anim/blend';
import { Life } from '../../src/render/anim/life';
import { modelPosition, reach, turnBone } from '../../src/render/anim/model-space';
import { FpMotion } from '../../src/gameplay/weapons/fp/fp-motion';
import type { AnimSetManifest } from '../../src/render/anim/contract';
import { ANIM_CONTRACT } from '../../src/render/anim/contract';

function rig(): { model: Group; bones: Record<string, Bone> } {
  const model = new Group();
  const bones: Record<string, Bone> = {};
  const add = (name: string, parent: Object3D, x: number, y: number, z: number): Bone => {
    const b = new Bone();
    b.name = name;
    b.position.set(x, y, z);
    parent.add(b);
    bones[name] = b;
    return b;
  };
  const hips = add('Hips', model, 0, 0.95, 0);
  const spine = add('Spine', hips, 0, 0.1, 0);
  const s1 = add('Spine1', spine, 0, 0.1, 0);
  const s2 = add('Spine2', s1, 0, 0.1, 0);
  const neck = add('Neck', s2, 0, 0.3, 0);
  add('Head', neck, 0, 0.1, 0);
  for (const [side, sx] of [
    ['Left', 0.1],
    ['Right', -0.1],
  ] as const) {
    const up = add(`${side}UpLeg`, hips, sx, -0.05, 0);
    const leg = add(`${side}Leg`, up, 0, -0.42, 0);
    add(`${side}Foot`, leg, 0, -0.42, 0);
    const arm = add(`${side}Arm`, s2, sx * 2, 0.25, 0);
    const fore = add(`${side}ForeArm`, arm, 0, -0.28, 0);
    add(`${side}Hand`, fore, 0, -0.25, 0);
  }
  model.updateMatrixWorld(true);
  return { model, bones };
}

describe('model-space bone maths', () => {
  it('turns a bone about a model axis and the children follow', () => {
    const { model, bones } = rig();
    const before = modelPosition(bones.LeftHand!, model, new Vector3()).clone();
    turnBone(bones.LeftArm!, model, 1, 0, 0, -Math.PI / 2); // forward and up
    const after = modelPosition(bones.LeftHand!, model, new Vector3());
    // The hanging arm now points forward (+Z) from the shoulder.
    const shoulder = modelPosition(bones.LeftArm!, model, new Vector3());
    expect(after.z - shoulder.z).toBeGreaterThan(0.4);
    expect(Math.abs(after.y - shoulder.y)).toBeLessThan(0.05);
    expect(before.y).toBeLessThan(shoulder.y - 0.4);
  });

  it('reach() puts the hand on a reachable target and clamps a far one', () => {
    const { model, bones } = rig();
    const target = new Vector3(0.15, 1.45, 0.3);
    reach(
      bones.LeftArm!,
      bones.LeftForeArm!,
      bones.LeftHand!,
      model,
      target,
      new Vector3(0, -1, 0),
      1,
    );
    expect(modelPosition(bones.LeftHand!, model, new Vector3()).distanceTo(target)).toBeLessThan(
      0.01,
    );
    const far = new Vector3(0, 1.45, 3);
    reach(
      bones.RightArm!,
      bones.RightForeArm!,
      bones.RightHand!,
      model,
      far,
      new Vector3(0, -1, 0),
      1,
    );
    const hand = modelPosition(bones.RightHand!, model, new Vector3());
    const shoulder = modelPosition(bones.RightArm!, model, new Vector3());
    expect(hand.distanceTo(shoulder)).toBeLessThan(0.54);
  });
});

describe('life layer', () => {
  const input = (dt: number, over: Partial<Parameters<Life['apply']>[0]> = {}) => ({
    dt,
    still: 1,
    lookGap: 0,
    fall: 0,
    ...over,
  });

  it('breathes: the chest rocks over a breath and comes back', () => {
    const { model, bones } = rig();
    const life = new Life(model, 0.3);
    const q0 = bones.Spine2!.quaternion.clone();
    let max = 0;
    for (let i = 0; i < 300; i++) {
      bones.Spine2!.quaternion.copy(q0);
      life.apply(input(1 / 60), true);
      max = Math.max(max, bones.Spine2!.quaternion.angleTo(q0));
    }
    expect(max).toBeGreaterThan(0.008);
    expect(max).toBeLessThan(0.05);
  });

  it('the head leads a turn: a view to the right turns the head right', () => {
    const { model, bones } = rig();
    const life = new Life(model, 0.3);
    const q0 = bones.Head!.quaternion.clone();
    for (let i = 0; i < 60; i++) {
      bones.Head!.quaternion.copy(q0); // the mixer rewrites the pose every frame
      life.apply(input(1 / 60, { lookGap: 0.6, still: 0 }), true);
    }
    // Forward after the turn: model +Z; right is -X (the character's left is +X).
    const fwd = new Vector3(0, 0, 1).applyQuaternion(bones.Head!.quaternion);
    expect(fwd.x).toBeLessThan(-0.15);
    expect(life.headYaw).toBeLessThan(-0.3);
  });

  it('does nothing past the life distance, and when disabled', () => {
    const { model, bones } = rig();
    const life = new Life(model, 0.3);
    const q = bones.Head!.quaternion.clone();
    life.apply(input(0.5, { lookGap: 0.6 }), false);
    expect(bones.Head!.quaternion.equals(q)).toBe(true);
    life.enabled = false;
    life.apply(input(0.5, { lookGap: 0.6 }), true);
    expect(bones.Head!.quaternion.equals(q)).toBe(true);
  });

  it('a fall buckles the knees, flings then slackens the arms and bounces once', () => {
    const { model, bones } = rig();
    const life = new Life(model, 0.7);
    const rest = new Map(Object.entries(bones).map(([k, b]) => [k, b.quaternion.clone()]));
    const reset = (): void => {
      for (const [k, q] of rest) bones[k]!.quaternion.copy(q);
    };
    let kneeMax = 0;
    let armMid = 0;
    let bounce = 0;
    let drop = 0;
    for (let i = 0; i <= 60; i++) {
      reset();
      const f = i / 36; // 0.6 s of fall, then lying
      life.apply(input(1 / 60, { fall: Math.min(1, f * f) }), false);
      kneeMax = Math.max(kneeMax, bones.LeftLeg!.quaternion.angleTo(rest.get('LeftLeg')!));
      if (i === 20) armMid = bones.LeftArm!.quaternion.angleTo(rest.get('LeftArm')!);
      bounce = Math.max(bounce, life.bounceY);
      drop = Math.max(drop, life.dropY);
    }
    expect(kneeMax).toBeGreaterThan(0.7);
    expect(armMid).toBeGreaterThan(0.8);
    expect(bounce).toBeGreaterThan(0.01);
    expect(drop).toBeGreaterThan(0.05);
    expect(life.dropY).toBeLessThan(0.01); // lying: no sinking into the ground
    // Back upright: the memory clears.
    reset();
    life.apply(input(1 / 60), true);
    expect(life.fallTime).toBe(-1);
    expect(life.dropY).toBe(0);
  });
});

describe('crowd variation', () => {
  const manifest = (): AnimSetManifest => ({
    set: 'f',
    contractVersion: ANIM_CONTRACT.version,
    glb: 'f.glb',
    bytes: 0,
    sampleFps: 30,
    clips: ANIM_CONTRACT.clips
      .filter((c) => c.name === 'loco_idle' || c.name === 'loco_walk_fwd')
      .map((c) => ({
        name: c.name,
        loop: c.loop,
        stance: c.stance,
        durationS: c.name === 'loco_idle' ? 2.5 : 1.3333,
        frames: 40,
        rootSpeedMps: c.name === 'loco_idle' ? 0 : 1.0189,
      })),
  });
  const make = (seed: number): LocoBlender => {
    const b = new LocoBlender(buildLadder(manifest(), 'stand'), []);
    b.vary(seed);
    return b;
  };

  it('different seeds start idles at different times and walk at slightly different paces', () => {
    const times = [0.1, 0.4, 0.8].map((s) => {
      const b = make(s);
      b.update(1 / 60, { speed: 0, stance: 'stand' });
      return b.clips.find((c) => c.name === 'loco_idle')!.time;
    });
    expect(new Set(times.map((t) => t.toFixed(2))).size).toBe(3);
    const rates = [0.1, 0.4, 0.8].map((s) => {
      const b = make(s);
      b.update(1 / 60, { speed: 1.0189, stance: 'stand' });
      return b.rate;
    });
    expect(Math.max(...rates) - Math.min(...rates)).toBeGreaterThan(0.01);
    for (const r of rates) expect(Math.abs(r - 1)).toBeLessThanOrEqual(0.026);
  });

  it('the neutral character plays the clip at its own pace', () => {
    const b = make(0.5);
    b.vary(0.5, 0, 0);
    b.idleRate = 1;
    b.update(1 / 60, { speed: 1.0189, stance: 'stand' });
    expect(b.rate).toBeCloseTo(1, 6);
    expect(b.phase).toBeCloseTo((1 / 60 / 1.3333) % 1, 6);
  });
});

describe('first-person weight', () => {
  const cam = (x: number, y: number, z: number, yaw = 0, pitch = 0) => ({ x, y, z, yaw, pitch });

  it('is still when the camera is still, apart from breathing', () => {
    const m = new FpMotion();
    let max = 0;
    for (let i = 0; i < 600; i++) {
      const o = m.update(1 / 60, cam(0, 1.6, 0), 0);
      max = Math.max(max, Math.abs(o.x), Math.abs(o.z), Math.abs(o.yaw), Math.abs(o.y));
    }
    expect(max).toBeLessThan(0.003);
  });

  it('trails a turn (the piece lags the view) and settles after', () => {
    const m = new FpMotion();
    let yaw = 0;
    let peak = 0;
    for (let i = 0; i < 30; i++) {
      yaw += 0.04; // 144 deg/s to the left in three.js terms
      peak = Math.max(peak, Math.abs(m.update(1 / 60, cam(0, 1.6, 0, yaw), 0).yaw));
    }
    expect(peak).toBeGreaterThan(0.02);
    expect(peak).toBeLessThanOrEqual(0.07 + 1e-9);
    let last = 1;
    for (let i = 0; i < 120; i++) last = Math.abs(m.update(1 / 60, cam(0, 1.6, 0, yaw), 0).yaw);
    expect(last).toBeLessThan(0.002);
  });

  it('walking bobs the piece on its own beat; aiming steadies it', () => {
    const run = (aim: number): number => {
      const m = new FpMotion();
      let z = 0;
      let max = 0;
      for (let i = 0; i < 240; i++) {
        z -= 2 / 60; // walking forward at 2 m/s (three.js forward is -z)
        const o = m.update(1 / 60, cam(0, 1.6, z), aim);
        if (i > 60) max = Math.max(max, Math.abs(o.y), Math.abs(o.roll) * 0.3);
      }
      return max;
    };
    const free = run(0);
    expect(free).toBeGreaterThan(0.002);
    expect(run(1)).toBeLessThan(free * 0.6);
  });

  it('a shot shoves the piece back and climbs, then settles; a teleport is not motion', () => {
    const m = new FpMotion();
    m.update(1 / 60, cam(0, 1.6, 0), 0);
    m.recoil(1, 1);
    let backMax = 0;
    let climbMax = 0;
    for (let i = 0; i < 20; i++) {
      const o = m.update(1 / 60, cam(0, 1.6, 0), 0);
      backMax = Math.max(backMax, o.z);
      climbMax = Math.max(climbMax, o.pitch);
    }
    expect(backMax).toBeGreaterThan(0.01);
    expect(climbMax).toBeGreaterThan(0.01);
    for (let i = 0; i < 120; i++) m.update(1 / 60, cam(0, 1.6, 0), 0);
    expect(Math.abs(m.out.z)).toBeLessThan(0.002);
    m.update(1 / 60, cam(500, 1.6, 0), 0);
    expect(Math.abs(m.out.x)).toBeLessThan(1e-9);
  });

  it('a landing dips the piece, and scale 0 silences it all', () => {
    const m = new FpMotion();
    let y = 5;
    let dip = 0;
    for (let i = 0; i < 40; i++) {
      const vy = y > 1.6 ? -6 : 0;
      y = Math.max(1.6, y + (vy * 1) / 60);
      dip = Math.min(dip, m.update(1 / 60, cam(0, y, 0), 0).y);
    }
    expect(m.landings).toBe(1);
    expect(dip).toBeLessThan(-0.01);
    const off = new FpMotion();
    off.scale = 0;
    off.recoil(1);
    let max = 0;
    for (let i = 0; i < 30; i++)
      max = Math.max(max, Math.abs(off.update(1 / 60, cam(i * 0.03, 1.6, 0, i * 0.1), 0).x));
    expect(max).toBeLessThan(1e-9);
  });
});
