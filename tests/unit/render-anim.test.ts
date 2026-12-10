import { describe, expect, it } from 'vitest';
import { Group, Object3D, Quaternion, Vector3 } from 'three/webgpu';
import {
  IDLE_EPS,
  LocoBlender,
  ladderBlend,
  peakPhase,
  RATE_MAX,
  RATE_MIN,
  type RungWeight,
} from '../../src/render/anim/blend';
import {
  ANIM_CONTRACT,
  buildLadder,
  checkManifest,
  turnRule,
  type AnimSetManifest,
} from '../../src/render/anim/contract';
import { applyTwoBone, FootIk, solveTwoBone } from '../../src/render/anim/ik';
import { TurnInPlace, wrapAngle } from '../../src/render/anim/turn';

const DEG = Math.PI / 180;

/**
 * A manifest shaped like ART-04b's loco_base build, derived from the contract (no clip
 * names spelled here): moving clips get the measured speeds in contract order. Stand, in
 * order: walk, formal walk, jog, run, brisk walk, then the loco_dir loops (backpedal, left,
 * right), which the speed ladder skips. Crouch: forward walk, then the side-steps.
 */
function fixtureManifest(): AnimSetManifest {
  const standSpeeds = [1.0189, 1.0189, 2.9251, 4.1165, 2.0901, 1.6321, 1.6503, 1.5416];
  const durations = [1.3333, 1.3333, 0.8, 0.7, 0.9, 1.2333, 1.3667, 1.3333];
  const crouchSpeeds = [1.0119, 1.1205, 1.2113];
  const crouchDurations = [1.1, 0.9667, 1.0];
  let k = 0;
  let kc = 0;
  return {
    set: 'fixture',
    contractVersion: ANIM_CONTRACT.version,
    glb: 'fixture.glb',
    bytes: 0,
    sampleFps: 30,
    clips: ANIM_CONTRACT.clips.map((c) => {
      const moving = c.blend.speed === 'manifest';
      let speed = 0;
      let duration = 2.5;
      if (moving && c.stance === 'stand') {
        speed = standSpeeds[k] ?? 2;
        duration = durations[k] ?? 1;
        k++;
      } else if (moving) {
        speed = crouchSpeeds[kc] ?? 1;
        duration = crouchDurations[kc] ?? 1;
        kc++;
      }
      return {
        name: c.name,
        loop: c.loop,
        stance: c.stance,
        durationS: duration,
        frames: Math.round(duration * 30) + 1,
        rootSpeedMps: speed,
      };
    }),
  };
}

describe('anim contract + manifest', () => {
  it('accepts a manifest built to the contract and names problems otherwise', () => {
    const m = fixtureManifest();
    expect(checkManifest(m)).toEqual([]);
    const bad = fixtureManifest();
    bad.contractVersion = 99;
    bad.clips[0]!.name = 'not_a_clip';
    const moving = bad.clips.find((c) => c.rootSpeedMps > 0)!;
    moving.rootSpeedMps = 0;
    const problems = checkManifest(bad);
    expect(problems.join('\n')).toMatch(/contract v99/);
    expect(problems.join('\n')).toMatch(/not_a_clip is not in the contract/);
    expect(problems.join('\n')).toMatch(/has no root speed/);
  });

  it('builds speed ladders per stance, variants swap a rung', () => {
    const m = fixtureManifest();
    const stand = buildLadder(m, 'stand');
    // idle + walk + brisk walk + jog + run: the formal walk shares the walk rung, and the
    // loco_dir loops (backpedal, side-steps) stay off the ladder.
    expect(stand.map((r) => r.speed)).toEqual([0, 1.0189, 2.0901, 2.9251, 4.1165]);
    const crouch = buildLadder(m, 'crouch');
    expect(crouch.map((r) => r.speed)).toEqual([0, 1.0119]);
    const sameSpeed = m.clips.filter((c) => c.stance === 'stand' && c.rootSpeedMps === 1.0189);
    expect(sameSpeed.length).toBe(2);
    expect(stand[1]!.name).toBe(sameSpeed[0]!.name);
    const formal = buildLadder(m, 'stand', [sameSpeed[1]!.name]);
    expect(formal[1]!.name).toBe(sameSpeed[1]!.name);
    expect(formal.length).toBe(5);
  });

  it('parses the turning rule: procedural, ~45 degrees, a stand moving clip steps', () => {
    const rule = turnRule();
    expect(rule.procedural).toBe(true);
    expect(rule.thresholdDeg).toBe(45);
    const clip = ANIM_CONTRACT.clips.find((c) => c.name === rule.stepClip);
    expect(clip?.stance).toBe('stand');
    expect(clip?.blend.speed).toBe('manifest');
  });
});

describe('speed blend', () => {
  const ladder = buildLadder(fixtureManifest(), 'stand');
  const out: RungWeight[] = [];

  it('weights sum to 1, at most two neighbours, rates inside the clamp', () => {
    let prev: number[] | null = null;
    for (let v = 0; v <= 10; v += 0.05) {
      ladderBlend(ladder, v, out);
      const w = out.map((o) => o.weight);
      expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
      const nz = w.map((x, i) => (x > 1e-9 ? i : -1)).filter((i) => i >= 0);
      expect(nz.length).toBeLessThanOrEqual(2);
      if (nz.length === 2) expect(nz[1]! - nz[0]!).toBe(1);
      for (const o of out) {
        expect(o.rate).toBeGreaterThanOrEqual(RATE_MIN - 1e-9);
        expect(o.rate).toBeLessThanOrEqual(RATE_MAX + 1e-9);
      }
      // Continuous: a cross-fade never spans less than 10% of the upper clip's speed, so a
      // 5 cm/s step moves a weight by at most 0.05 / (0.1 * 2.09) (brisk walk, the slowest
      // upper rung that cross-fades) plus a sampling margin.
      if (prev)
        for (let i = 0; i < w.length; i++) expect(Math.abs(w[i]! - prev[i]!)).toBeLessThan(0.25);
      prev = w;
    }
  });

  it('plays one clip at rate speed/rootSpeed inside its own range', () => {
    ladderBlend(ladder, 1.0189, out);
    expect(out[1]).toEqual({ weight: 1, rate: 1 });
    ladderBlend(ladder, 1.2, out);
    expect(out[1]!.weight).toBe(1);
    expect(out[1]!.rate).toBeCloseTo(1.2 / 1.0189, 6);
    ladderBlend(ladder, 0, out);
    expect(out[0]!.weight).toBe(1);
    ladderBlend(ladder, IDLE_EPS / 2, out);
    expect(out[0]!.weight).toBe(1);
  });

  it('clamps rates and blends the neighbour in where one clip cannot reach', () => {
    // The player's 2 m/s walk is the brisk walk on its own, near its natural rate.
    ladderBlend(ladder, 2.0, out);
    expect(out[2]!.weight).toBe(1);
    expect(out[2]!.rate).toBeCloseTo(2.0 / 2.0901, 6);
    // 1.5 m/s is past the walk clip's 1.25x and below the brisk walk's 0.8x: walk at 1.25,
    // brisk at 0.8, weighted so the blended speed is the ground speed.
    ladderBlend(ladder, 1.5, out);
    expect(out[1]!.rate).toBe(RATE_MAX);
    expect(out[2]!.rate).toBe(RATE_MIN);
    const eff = out[1]!.weight * 1.0189 * out[1]!.rate + out[2]!.weight * 2.0901 * out[2]!.rate;
    expect(eff).toBeCloseTo(1.5, 6);
    // Faster than the fastest clip: rate stops at the clamp.
    ladderBlend(ladder, 20, out);
    expect(out[4]).toEqual({ weight: 1, rate: RATE_MAX });
    // Slower than a walk can go: idle and walk share it.
    ladderBlend(ladder, 0.4, out);
    expect(out[0]!.weight).toBeGreaterThan(0);
    expect(out[1]!.weight).toBeGreaterThan(0);
    expect(out[1]!.rate).toBe(RATE_MIN);
  });

  it('finds a peak phase between samples', () => {
    const n = 32;
    const s = Array.from({ length: n }, (_, i) => Math.cos(2 * Math.PI * (i / n - 0.3)));
    expect(peakPhase(s)).toBeCloseTo(0.3, 2);
    expect(peakPhase([])).toBe(0);
  });

  it('LocoBlender keeps moving clips phase-synced and cross-fades stance', () => {
    const m = fixtureManifest();
    const stand = buildLadder(m, 'stand').map((r, i) => ({ ...r, syncPhase: i * 0.1 }));
    const crouch = buildLadder(m, 'crouch');
    const b = new LocoBlender(stand, crouch);
    for (let i = 0; i < 30; i++) b.update(1 / 60, { speed: 1.5, stance: 'stand' });
    const walk = b.clips.find((c) => c.name === stand[1]!.name)!;
    const jog = b.clips.find((c) => c.name === stand[2]!.name)!;
    expect(walk.weight).toBeGreaterThan(0);
    expect(jog.weight).toBeGreaterThan(0);
    const nw = (walk.time / walk.duration - walk.syncPhase + 1) % 1;
    const nj = (jog.time / jog.duration - jog.syncPhase + 1) % 1;
    expect(nw).toBeCloseTo(b.phase, 6);
    expect(nj).toBeCloseTo(b.phase, 6);
    expect(b.totalWeight()).toBeCloseTo(1, 9);
    // The shared cycle runs between the two clips' own frequencies.
    expect(b.rate).toBeGreaterThan(0.8);
    // Reverse runs the phase backwards.
    const p0 = b.phase;
    b.update(0.05, { speed: 1.5, stance: 'stand', reverse: true });
    expect((p0 - b.phase + 1) % 1).toBeGreaterThan(0);
    expect((p0 - b.phase + 1) % 1).toBeLessThan(0.5);
    // Crouch fades in over stanceFadeSeconds, not at once.
    b.update(0.1, { speed: 0, stance: 'crouch' });
    expect(b.crouch).toBeCloseTo(0.4, 6);
    for (let i = 0; i < 10; i++) b.update(0.05, { speed: 0, stance: 'crouch' });
    expect(b.crouch).toBe(1);
    const crouchIdle = b.clips.find((c) => c.stance === 'crouch' && c.speed === 0)!;
    expect(crouchIdle.weight).toBeCloseTo(1, 9);
    expect(b.totalWeight()).toBeCloseTo(1, 9);
  });
});

describe('turn in place', () => {
  it('does not turn below the threshold, turns past it and settles on the view', () => {
    const t = new TurnInPlace(0, { thresholdDeg: 45 });
    t.step(1 / 60, { viewHeading: 40 * DEG, vx: 0, vz: 0 });
    expect(t.turning).toBe(false);
    expect(t.bodyYaw).toBe(0);
    t.step(1 / 60, { viewHeading: 50 * DEG, vx: 0, vz: 0 });
    expect(t.turning).toBe(true);
    expect(t.turns).toBe(1);
    let steps = 0;
    while (t.turning && steps < 600) {
      t.step(1 / 60, { viewHeading: 50 * DEG, vx: 0, vz: 0 });
      steps++;
    }
    expect(t.turning).toBe(false);
    expect(Math.abs(wrapAngle(t.bodyYaw - 50 * DEG))).toBeLessThan(3.1 * DEG);
    // Took about 50 deg / 220 deg/s.
    expect(steps).toBeLessThan(30);
    expect(t.stepWeight).toBeGreaterThan(0);
    for (let i = 0; i < 20; i++) t.step(1 / 60, { viewHeading: 50 * DEG, vx: 0, vz: 0 });
    expect(t.stepWeight).toBe(0);
  });

  it('turns the short way across north', () => {
    const t = new TurnInPlace(350 * DEG);
    t.step(1 / 60, { viewHeading: 50 * DEG, vx: 0, vz: 0 });
    expect(t.turning).toBe(true);
    const before = t.bodyYaw;
    t.step(1 / 60, { viewHeading: 50 * DEG, vx: 0, vz: 0 });
    expect(wrapAngle(t.bodyYaw - before)).toBeGreaterThan(0);
  });

  it('faces the travel direction when moving and reverses for backwards travel', () => {
    const t = new TurnInPlace(0);
    // Strafing east (heading 90) while looking north: body turns toward travel, capped.
    for (let i = 0; i < 120; i++) t.step(1 / 60, { viewHeading: 0, vx: 2, vz: 0 });
    expect(t.bodyYaw / DEG).toBeCloseTo(70, 0);
    expect(t.reverse).toBe(false);
    // Walking backwards (south) while looking north: face north, cycle reversed.
    for (let i = 0; i < 120; i++) t.step(1 / 60, { viewHeading: 0, vx: 0, vz: 2 });
    expect(Math.abs(t.bodyYaw)).toBeLessThan(1 * DEG);
    expect(t.reverse).toBe(true);
  });
});

describe('two-bone IK', () => {
  const a = new Vector3(0, 1, 0);
  const b = new Vector3(0, 0.55, 0.05);
  const c = new Vector3(0, 0.1, 0);
  const l1 = a.distanceTo(b);
  const l2 = b.distanceTo(c);

  it('reaches a reachable target, keeps lengths and the bend side', () => {
    const mid = new Vector3();
    const end = new Vector3();
    const target = new Vector3(0, 0.3, 0);
    expect(solveTwoBone(a, b, c, target, mid, end)).toBe(true);
    expect(end.distanceTo(target)).toBeLessThan(1e-6);
    expect(mid.distanceTo(a)).toBeCloseTo(l1, 6);
    expect(mid.distanceTo(end)).toBeCloseTo(l2, 6);
    // Knee stays forward (+z) like the input pose.
    expect(mid.z).toBeGreaterThan(0.05);
    const t2 = new Vector3(0.1, 0.3, 0.1);
    expect(solveTwoBone(a, b, c, t2, mid, end)).toBe(true);
    expect(end.distanceTo(t2)).toBeLessThan(1e-6);
    expect(mid.distanceTo(a)).toBeCloseTo(l1, 6);
  });

  it('clamps an out-of-reach target along the line to it', () => {
    const mid = new Vector3();
    const end = new Vector3();
    const target = new Vector3(0, -2, 0);
    expect(solveTwoBone(a, b, c, target, mid, end)).toBe(false);
    expect(end.distanceTo(a)).toBeCloseTo(l1 + l2, 3);
    expect(end.x).toBeCloseTo(0, 6);
    expect(mid.distanceTo(a)).toBeCloseTo(l1, 6);
  });

  function leg(x: number): { upper: Object3D; lower: Object3D; foot: Object3D } {
    const upper = new Object3D();
    upper.position.set(x, 0, 0);
    const lower = new Object3D();
    lower.position.set(0, -0.45, 0.04);
    const foot = new Object3D();
    foot.position.set(0, -0.45, -0.04);
    foot.quaternion.setFromAxisAngle(new Vector3(1, 0, 0), 0.3);
    upper.add(lower);
    lower.add(foot);
    return { upper, lower, foot };
  }

  it('poses bones onto a target and keeps the foot world rotation', () => {
    const root = new Group();
    const l = leg(0);
    l.upper.position.y = 1;
    root.add(l.upper);
    root.updateMatrixWorld(true);
    const qBefore = l.foot.getWorldQuaternion(new Quaternion());
    const target = l.foot.getWorldPosition(new Vector3()).add(new Vector3(0, 0.15, 0.05));
    const left = applyTwoBone(l.upper, l.lower, l.foot, target);
    expect(left).toBeLessThan(1e-4);
    const qAfter = l.foot.getWorldQuaternion(new Quaternion());
    expect(qAfter.angleTo(qBefore)).toBeLessThan(1e-5);
  });

  it('FootIk lifts a foot onto a step and drops the pelvis for a lower foot', () => {
    const root = new Group();
    const hips = new Object3D();
    hips.position.set(0, 0.92, 0);
    root.add(hips);
    const L = leg(0.1);
    const R = leg(-0.1);
    hips.add(L.upper, R.upper);
    root.updateMatrixWorld(true);
    const ankleY = L.foot.getWorldPosition(new Vector3()).y;
    const ik = new FootIk({
      hips,
      upper: [L.upper, R.upper],
      lower: [L.lower, R.lower],
      foot: [L.foot, R.foot],
    });
    // Left foot over a 10 cm step: the foot rises, the pelvis stays.
    ik.update(0, (x) => (x > 0 ? 0.1 : 0), 0);
    expect(L.foot.getWorldPosition(new Vector3()).y).toBeCloseTo(ankleY + 0.1, 3);
    expect(R.foot.getWorldPosition(new Vector3()).y).toBeCloseTo(ankleY, 3);
    expect(ik.stats.pelvisCm).toBe(0);
    expect(ik.stats.errorCm).toBe(10);
    expect(ik.stats.residualCm).toBeLessThan(0.1);
    // Right foot over a 12 cm dip: the pelvis drops to it.
    hips.position.set(0, 0.92, 0);
    for (const l of [L, R]) {
      l.upper.quaternion.identity();
      l.lower.quaternion.identity();
    }
    root.updateMatrixWorld(true);
    ik.reset();
    ik.update(0, (x) => (x > 0 ? 0 : -0.12), 0);
    expect(ik.stats.pelvisCm).toBeCloseTo(-12, 3);
    expect(R.foot.getWorldPosition(new Vector3()).y).toBeCloseTo(ankleY - 0.12, 3);
    expect(L.foot.getWorldPosition(new Vector3()).y).toBeCloseTo(ankleY, 3);
  });
});
