/**
 * E-08b: directional loop choice, paired animation (assisted walk, placeholder carry) and
 * the seated rider, on a small fake rig (no GPU, no packs).
 */
import { describe, expect, it } from 'vitest';
import {
  AnimationClip,
  Bone,
  Group,
  QuaternionKeyframeTrack,
  Vector3,
  type Object3D,
} from 'three/webgpu';
import { LocoBlender } from '../../src/render/anim/blend';
import { AnimatedCharacter } from '../../src/render/anim/character';
import type { CharacterAsset } from '../../src/render/anim/assets';
import {
  ANIM_CONTRACT,
  buildLadder,
  clipTravelAngle,
  dirRungs,
  pairClips,
  type AnimSetManifest,
} from '../../src/render/anim/contract';
import { DirBlend, sectorWeights } from '../../src/render/anim/direction';
import { PairController, pairSpec, partnerPosition } from '../../src/render/anim/pair';
import { legSegments, segmentError, armSegments } from '../../src/render/anim/pose';
import { hipHeight, RIDE_HOLD, seatCharacter } from '../../src/render/anim/seat';
import { TurnInPlace } from '../../src/render/anim/turn';
import { PAIR_WITH_PLAYER } from '../../src/gameplay/npc/npc-tuning';

const DEG = Math.PI / 180;
const DT = 1 / 60;

/** ART-04b's measured loco_base numbers, by clip name (speed, duration, rootVelocity). */
const MEASURED: Record<string, [number, number, [number, number, number]?]> = {
  loco_idle: [0, 2.5],
  loco_walk_fwd: [1.0189, 1.3333, [0, 0, 1.0189]],
  loco_walk_formal: [1.0189, 1.3333, [0, 0, 1.0189]],
  loco_walk_brisk: [2.0901, 0.9, [0, 0, 2.0901]],
  loco_jog_fwd: [2.9251, 0.8, [0, 0, 2.9251]],
  loco_run_fwd: [4.1165, 0.7, [0, 0, 4.1165]],
  loco_crouch_idle: [0, 2.0333],
  loco_crouch_fwd: [1.0119, 1.1, [0, 0, 1.0119]],
  loco_walk_bwd: [1.6321, 1.2333, [0, 0, -1.6321]],
  loco_walk_left: [1.6503, 1.3667, [1.6503, 0, 0]],
  loco_walk_right: [1.5416, 1.3333, [-1.5416, 0, 0]],
  loco_crouch_left: [1.1205, 0.9667, [1.1205, 0, 0]],
  loco_crouch_right: [1.2113, 1.0, [-1.2113, 0, 0]],
  pair_assist_wounded: [0.6651, 1.2667, [0, 0, 0.6651]],
  pair_assist_helper: [0.6651, 1.2667, [0, 0, 0.6651]],
};

function manifest(options: { rootVelocity?: boolean; pairs?: boolean } = {}): AnimSetManifest {
  return {
    set: 'fixture',
    contractVersion: ANIM_CONTRACT.version,
    glb: 'fixture.glb',
    bytes: 0,
    sampleFps: 30,
    clips: ANIM_CONTRACT.clips
      .filter((c) => options.pairs !== false || c.group !== 'pair')
      .map((c) => {
        const [speed, durationS, rv] = MEASURED[c.name] ?? [1, 1];
        return {
          name: c.name,
          loop: c.loop,
          stance: c.stance,
          durationS,
          frames: Math.round(durationS * 30) + 1,
          rootSpeedMps: speed,
          ...(options.rootVelocity !== false && rv ? { rootVelocity: rv } : {}),
        };
      }),
  };
}

/** A minimal hero-shaped rig: hips, legs, spine and arms with Mixamo names. */
function fakeAsset(m = manifest()): CharacterAsset {
  const root = new Group();
  const bone = (name: string, parent: Object3D, x: number, y: number, z: number): Bone => {
    const b = new Bone();
    b.name = name;
    b.position.set(x, y, z);
    parent.add(b);
    return b;
  };
  const hips = bone('Hips', root, 0, 0.95, 0);
  for (const [side, sx] of [
    ['Left', 0.1],
    ['Right', -0.1],
  ] as const) {
    const up = bone(`${side}UpLeg`, hips, sx, -0.05, 0);
    const leg = bone(`${side}Leg`, up, 0, -0.42, 0);
    bone(`${side}Foot`, leg, 0, -0.42, 0);
  }
  const spine = bone('Spine', hips, 0, 0.3, 0);
  for (const [side, sx] of [
    ['Left', 0.18],
    ['Right', -0.18],
  ] as const) {
    const arm = bone(`${side}Arm`, spine, sx, 0.25, 0);
    const fore = bone(`${side}ForeArm`, arm, 0, -0.28, 0);
    bone(`${side}Hand`, fore, 0, -0.25, 0);
  }
  const clips = new Map<string, AnimationClip>();
  for (const c of m.clips) {
    const q = [0, 0, 0, 1, 0, 0, 0, 1];
    clips.set(
      c.name,
      new AnimationClip(c.name, c.durationS, [
        new QuaternionKeyframeTrack('Spine.quaternion', [0, c.durationS], q),
      ]),
    );
  }
  return {
    id: 'fake',
    template: root,
    set: { manifest: m, clips, rig: root },
    tier: '512' as CharacterAsset['tier'],
    skin: null,
  };
}

describe('contract: directional loops and pairs', () => {
  it('reads travel directions from rootVelocity, else from the name', () => {
    expect(clipTravelAngle({ name: 'x', rootVelocity: [0, 0, -1] })).toBeCloseTo(Math.PI, 6);
    expect(clipTravelAngle({ name: 'x', rootVelocity: [1, 0, 0] })).toBeCloseTo(-Math.PI / 2, 6);
    expect(clipTravelAngle({ name: 'x', rootVelocity: [-1, 0, 0] })).toBeCloseTo(Math.PI / 2, 6);
    expect(clipTravelAngle({ name: 'loco_walk_left' })).toBeCloseTo(-Math.PI / 2, 6);
    expect(Number.isNaN(clipTravelAngle({ name: 'loco_idle' }))).toBe(true);
    for (const opts of [{}, { rootVelocity: false }]) {
      const stand = dirRungs(manifest(opts), 'stand');
      expect(stand.map((r) => Math.round(r.angle / DEG)).sort((a, b) => a - b)).toEqual([
        -90, 90, 180,
      ]);
      expect(dirRungs(manifest(opts), 'crouch').map((r) => Math.round(r.angle / DEG))).toEqual([
        -90, 90,
      ]);
    }
    // The speed ladder never takes a directional or pair loop.
    const ladder = buildLadder(manifest(), 'stand').map((r) => r.name);
    expect(ladder.some((n) => /_bwd|_left|_right|^pair_/.test(n))).toBe(false);
  });

  it('pairs the assisted-walk clips with their offsets, equal speed and duration', () => {
    const pairs = pairClips(manifest());
    const wounded = pairs.find((p) => p.role === 'wounded')!;
    const helper = pairs.find((p) => p.role === 'helper')!;
    expect(wounded.partnerRole).toBe('helper');
    expect(wounded.partnerOffset).toEqual([0.45, 0, 0]);
    expect(helper.partnerOffset).toEqual([-0.45, 0, 0]);
    expect(wounded.duration).toBe(helper.duration);
    expect(wounded.speed).toBe(helper.speed);
    expect(pairClips(manifest({ pairs: false }))).toEqual([]);
  });

  it('keeps the NPC pair slots equal to the animation pair offsets', () => {
    const assist = pairSpec('assist', manifest())!;
    const helper = assist.roles.find((r) => r.role === 'helper')!;
    // Helper (the player) offset x is glTF left; the NPC table counts metres to the right.
    expect(PAIR_WITH_PLAYER.assist.right).toBeCloseTo(-helper.partnerOffset[0], 6);
    expect(PAIR_WITH_PLAYER.assist.forward).toBeCloseTo(helper.partnerOffset[2], 6);
    expect(PAIR_WITH_PLAYER.assist.cap).toBeCloseTo(assist.speed * assist.capRate, 2);
    const carry = pairSpec('carry', manifest())!;
    const shoulders = carry.roles.find((r) => r.role === 'shoulders')!;
    expect(PAIR_WITH_PLAYER.carry.forward).toBeCloseTo(shoulders.partnerOffset[2], 6);
    expect(PAIR_WITH_PLAYER.carry.right).toBeCloseTo(-shoulders.partnerOffset[0], 6);
  });
});

describe('direction blend', () => {
  const angles = [-Math.PI / 2, 0, Math.PI / 2, Math.PI];
  const w: number[] = [];

  it('one direction inside its sector, half and half on the boundary, sums to 1', () => {
    sectorWeights(angles, 10 * DEG, 20 * DEG, w);
    expect(w).toEqual([0, 1, 0, 0]);
    sectorWeights(angles, 45 * DEG, 20 * DEG, w);
    expect(w[1]).toBeCloseTo(0.5, 6);
    expect(w[2]).toBeCloseTo(0.5, 6);
    sectorWeights(angles, 100 * DEG, 20 * DEG, w);
    expect(w).toEqual([0, 0, 1, 0]);
    sectorWeights(angles, -170 * DEG, 20 * DEG, w);
    expect(w[3]).toBe(1);
    sectorWeights(angles, -135 * DEG, 20 * DEG, w);
    expect(w[0]).toBeCloseTo(0.5, 6);
    expect(w[3]).toBeCloseTo(0.5, 6);
    for (let d = -180; d <= 180; d += 7) {
      sectorWeights(angles, d * DEG, 20 * DEG, w);
      expect(w.reduce((s, v) => s + v, 0)).toBeCloseTo(1, 9);
      expect(w.filter((v) => v > 0).length).toBeLessThanOrEqual(2);
    }
  });

  it('turns the body by the leftover angle with no jump across boundaries', () => {
    const d = new DirBlend([-Math.PI / 2, Math.PI / 2, Math.PI], { smoothSeconds: 0 });
    let last = NaN;
    let maxJump = 0;
    for (let deg = -179; deg <= 179; deg += 1) {
      const rel = deg * DEG;
      d.update(DT, 0, Math.sin(rel), -Math.cos(rel));
      if (!Number.isNaN(last)) maxJump = Math.max(maxJump, Math.abs(d.warp - last));
      last = d.warp;
      expect(Math.abs(d.warp)).toBeLessThanOrEqual(46 * DEG);
    }
    expect(maxJump / DEG).toBeLessThan(3);
    // Inside a sector the clip's direction plus the warp is the travel direction.
    d.update(DT, 0, Math.sin(100 * DEG), -Math.cos(100 * DEG));
    expect(d.view().right).toBe(1);
    expect(d.warp / DEG).toBeCloseTo(10, 4);
    d.update(DT, 0, Math.sin(-160 * DEG), -Math.cos(-160 * DEG));
    expect(d.view().bwd).toBe(1);
    expect(d.warp / DEG).toBeCloseTo(20, 4);
  });

  it('eases weights in over its smoothing time and back to forward when still', () => {
    const d = new DirBlend([-Math.PI / 2, Math.PI / 2, Math.PI]);
    d.update(DT, 0, 1, 0); // strafe right
    expect(d.view().right).toBeGreaterThan(0);
    expect(d.view().right).toBeLessThan(0.3);
    for (let i = 0; i < 60; i++) d.update(DT, 0, 1, 0);
    expect(d.view().right).toBeGreaterThan(0.99);
    for (let i = 0; i < 60; i++) d.update(DT, 0, 0, 0);
    expect(d.view().fwd).toBeGreaterThan(0.99);
    expect(d.warp).toBe(0);
  });

  it('the blender plays the strafe loop for a strafe, and a reversed forward loop when crouched', () => {
    const m = manifest();
    const b = new LocoBlender(buildLadder(m, 'stand'), buildLadder(m, 'crouch'), {
      stand: dirRungs(m, 'stand'),
      crouch: dirRungs(m, 'crouch'),
    });
    expect(b.dirAngles.map((a) => Math.round(a / DEG))).toEqual([-90, 0, 90, 180]);
    const left = [1, 0, 0, 0];
    b.update(DT, { speed: 1.6, stance: 'stand', dir: left });
    const byName = (n: string) => b.clips.find((c) => c.name === n)!;
    expect(byName('loco_walk_left').weight).toBeCloseTo(1, 6);
    expect(byName('loco_walk_left').rate).toBeCloseTo(1.6 / 1.6503, 3);
    expect(b.totalWeight()).toBeCloseTo(1, 6);
    // Crouched backpedal: no clip, so the crouch walk runs backwards.
    b.snapStance('crouch');
    const back = [0, 0, 0, 1];
    b.update(DT, { speed: 0.66, stance: 'crouch', dir: back });
    const cf = byName('loco_crouch_fwd');
    expect(cf.reversed).toBe(true);
    const t0 = cf.time;
    b.update(DT, { speed: 0.66, stance: 'crouch', dir: back });
    const dtClip = (((t0 - cf.time) % cf.duration) + cf.duration) % cf.duration;
    expect(dtClip).toBeGreaterThan(0);
    expect(dtClip).toBeLessThan(0.05);
    // Without direction weights the blender behaves as before (forward ladder only).
    b.snapStance('stand');
    b.update(DT, { speed: 1.6, stance: 'stand' });
    expect(byName('loco_walk_left').weight).toBe(0);
  });

  it('TurnInPlace follows the given move offset and never reverses with it', () => {
    const t = new TurnInPlace(0);
    for (let i = 0; i < 120; i++) t.step(DT, { viewHeading: 0, vx: 0, vz: 1.2, moveOffset: 0.2 });
    expect(t.reverse).toBe(false);
    expect(t.bodyYaw).toBeCloseTo(0.2, 3);
  });
});

describe('characters: direction, pairs, seats', () => {
  it('a strafing character plays its strafe loop with the body facing the view', () => {
    const ch = new AnimatedCharacter(fakeAsset(), { footIk: false });
    const p = ch.params;
    p.heading = 0;
    p.vx = 1.6; // east = right of a north view
    p.vz = 0;
    p.speed = 1.6;
    for (let i = 0; i < 60; i++) ch.update(DT, { x: 0, y: 0, z: 0 });
    expect(ch.weights().loco_walk_right).toBeGreaterThan(0.95);
    expect(Math.abs(ch.turn.bodyYaw)).toBeLessThan(2 * DEG);
    ch.dirEnabled = false;
    for (let i = 0; i < 60; i++) ch.update(DT, { x: 0, y: 0, z: 0 });
    expect(ch.weights().loco_walk_right ?? 0).toBeLessThan(0.01);
    expect(ch.turn.bodyYaw / DEG).toBeGreaterThan(60); // legacy: turned toward travel
  });

  it('partnerPosition puts the partner on the anchor side the offset names', () => {
    const out = { x: 0, y: 0, z: 0 };
    partnerPosition({ x: 0, y: 0, z: 0 }, 0, [-0.45, 0, 0], out);
    expect(out.x).toBeCloseTo(0.45, 6); // helper facing north: wounded man to the east
    expect(out.z).toBeCloseTo(0, 6);
    partnerPosition({ x: 1, y: 2, z: 3 }, Math.PI / 2, [-0.45, 0, 0], out);
    expect(out.x).toBeCloseTo(1, 6);
    expect(out.z).toBeCloseTo(3.45, 6); // facing east: to the south
    expect(out.y).toBe(2);
    partnerPosition({ x: 0, y: 0, z: 0 }, 0, [0, 0, 1.7], out);
    expect(out.z).toBeCloseTo(-1.7, 6); // ahead = north
  });

  it('the assisted walk keeps both in phase (partner at half rate) and at the offset', () => {
    const asset = fakeAsset();
    const spec = pairSpec('assist', asset.set.manifest)!;
    expect(spec.placeholder).toBe(false);
    const pair = new PairController(spec, 'helper');
    expect(pair.speedCap).toBeCloseTo(0.6651 * 1.1, 4);
    const helper = new AnimatedCharacter(asset, { footIk: false });
    const wounded = new AnimatedCharacter(asset, { footIk: false });
    pair.bind('helper', helper);
    pair.bind('wounded', wounded);
    expect(helper.activeOverride?.kind).toBe('pair-assist');
    const at = { x: 0, y: 0, z: 0 };
    const place = { x: 0, y: 0, z: 0 };
    let pending = 0;
    for (let i = 0; i < 150; i++) {
      const hp = helper.params;
      hp.heading = 0;
      hp.speed = 0.6651;
      hp.vx = 0;
      hp.vz = -0.6651;
      at.z -= 0.6651 * DT;
      helper.update(DT, at);
      pending += DT;
      if (i % 2 === 1) {
        // The partner updates every other frame (distance LOD) and still poses in phase.
        pair.partnerPlace(place);
        wounded.params.heading = pair.heading;
        wounded.update(pending, place);
        pending = 0;
        const th = helper.action('pair_assist_helper')!.time;
        const tw = wounded.action('pair_assist_wounded')!.time;
        expect(Math.abs(th - tw)).toBeLessThan(1e-9);
        const v = pair.view();
        expect(v.phaseSpread).toBe(0);
        expect(v.offsetErrorCm).toBeLessThan(0.1);
      }
    }
    const v = pair.view();
    expect(v.rate).toBeCloseTo(1, 3);
    // 150 frames at rate 1 over a 1.2667 s cycle.
    expect(v.phase).toBeCloseTo(((150 * DT) / 1.2667) % 1, 2);
    expect(helper.weights().pair_assist_helper).toBeCloseTo(1, 3);
    expect(Object.keys(helper.weights()).filter((k) => k.startsWith('loco_'))).toEqual([]);
    expect(wounded.root.position.x - helper.root.position.x).toBeCloseTo(0.45, 3);
    pair.release();
    expect(helper.activeOverride).toBeNull();
    expect(wounded.activeOverride).toBeNull();
  });

  it('the body carry is a placeholder: locomotion on the pair phase plus an arm grip', () => {
    const asset = fakeAsset(manifest({ pairs: false }));
    const spec = pairSpec('carry', asset.set.manifest)!;
    expect(spec.placeholder).toBe(true);
    expect(spec.roles.map((r) => r.clip)).toEqual([null, null]);
    expect(spec.speed).toBeCloseTo(1.0189, 4);
    const pair = new PairController(spec, 'shoulders');
    expect(pair.load).not.toBeNull();
    const a = new AnimatedCharacter(asset, { footIk: false });
    const b = new AnimatedCharacter(asset, { footIk: false });
    pair.bind('shoulders', a);
    pair.bind('feet', b);
    const at = { x: 0, y: 0, z: 0 };
    const place = { x: 0, y: 0, z: 0 };
    for (let i = 0; i < 60; i++) {
      a.params.speed = 1;
      a.params.vz = -1;
      a.params.heading = 0;
      at.z -= DT;
      a.update(DT, at);
      pair.partnerPlace(place);
      b.params.speed = 1;
      b.params.vz = -1;
      b.params.heading = pair.heading;
      b.update(DT, place);
    }
    expect(place.z - at.z).toBeCloseTo(-1.7, 3);
    expect(a.blender.phase).toBe(b.blender.phase);
    expect(a.weights().loco_walk_fwd).toBeGreaterThan(0.9);
    const arms = armSegments(a.model)!;
    const hold = spec.roles[0].hold!;
    const dir = new Vector3(...hold.upper).normalize();
    expect(segmentError(arms.upper[0], dir, a.model)).toBeLessThan(1);
    expect(pair.load!.position.z).toBeCloseTo(at.z - 0.85, 3);
  });

  it('E-08c: a stopped assisted walk settles both clips to their first frame, not mid-stride', () => {
    const asset = fakeAsset();
    const spec = pairSpec('assist', asset.set.manifest)!;
    const pair = new PairController(spec, 'helper');
    const helper = new AnimatedCharacter(asset, { footIk: false });
    const wounded = new AnimatedCharacter(asset, { footIk: false });
    pair.bind('helper', helper);
    pair.bind('wounded', wounded);
    const at = { x: 0, y: 0, z: 0 };
    const place = { x: 0, y: 0, z: 0 };
    const frame = (speed: number): void => {
      helper.params.heading = 0;
      helper.params.speed = speed;
      helper.params.vz = -speed;
      at.z -= speed * DT;
      helper.update(DT, at);
      pair.partnerPlace(place);
      wounded.params.heading = pair.heading;
      wounded.update(DT, place);
    };
    for (let i = 0; i < 40; i++) frame(0.6651); // about half a cycle: mid-stride
    expect(pair.phase).toBeGreaterThan(0.3);
    expect(pair.view().stopped).toBe(false);
    frame(0);
    expect(pair.view()).toMatchObject({ stopped: true, idle: false, rate: 0 });
    for (let i = 0; i < 90; i++) frame(0);
    const v = pair.view();
    expect(v).toMatchObject({ stopped: true, idle: true, phase: 0 });
    expect(helper.action('pair_assist_helper')!.time).toBe(0);
    expect(wounded.action('pair_assist_wounded')!.time).toBe(0);
    expect(helper.weights().pair_assist_helper).toBeCloseTo(1, 3); // still in the pair
    // Moving again starts from the first frame.
    frame(0.6651);
    expect(pair.view().stopped).toBe(false);
    expect(pair.phase).toBeGreaterThan(0);
    expect(pair.phase).toBeLessThan(0.05);
  });

  it('E-08c: a stopped carry placeholder settles to the idle with the grip held', () => {
    const asset = fakeAsset(manifest({ pairs: false }));
    const spec = pairSpec('carry', asset.set.manifest)!;
    const pair = new PairController(spec, 'shoulders');
    const a = new AnimatedCharacter(asset, { footIk: false });
    const b = new AnimatedCharacter(asset, { footIk: false });
    pair.bind('shoulders', a);
    pair.bind('feet', b);
    const at = { x: 0, y: 0, z: 0 };
    const place = { x: 0, y: 0, z: 0 };
    const frame = (speed: number): void => {
      for (const ch of [a, b]) {
        ch.params.speed = speed;
        ch.params.vz = -speed;
        ch.params.heading = 0;
      }
      at.z -= speed * DT;
      a.update(DT, at);
      pair.partnerPlace(place);
      b.update(DT, place);
    };
    for (let i = 0; i < 37; i++) frame(1);
    expect(pair.phase).toBeGreaterThan(0.3);
    for (let i = 0; i < 120; i++) frame(0);
    expect(pair.view()).toMatchObject({ stopped: true, idle: true, phase: 0 });
    expect(a.blender.phase).toBe(0);
    expect(Object.keys(a.weights()).some((k) => k.includes('idle'))).toBe(true);
    expect(a.weights().loco_walk_fwd ?? 0).toBeLessThan(0.01);
    const arms = armSegments(a.model)!;
    const dir = new Vector3(...spec.roles[0].hold!.upper).normalize();
    expect(segmentError(arms.upper[0], dir, a.model)).toBeLessThan(1);
  });

  it('a seated rider rides the socket with hips on the seat and legs round the barrel', () => {
    const ch = new AnimatedCharacter(fakeAsset(), { footIk: false });
    const scene = new Group();
    scene.add(ch.root);
    const horse = new Group();
    horse.position.set(5, 0, 3);
    horse.rotation.y = 0.7;
    const socket = new Group();
    socket.position.set(0, 1.51, -0.1);
    horse.add(socket);
    scene.add(horse);
    expect(hipHeight(ch)).toBeCloseTo(0.95, 6);
    const stand = seatCharacter(ch, socket);
    for (let i = 0; i < 30; i++) ch.update(DT, { x: 0, y: 0, z: 0 });
    expect(ch.root.parent).toBe(socket);
    expect(ch.activeOverride?.kind).toBe('seat');
    scene.updateMatrixWorld(true);
    const hips = ch.model.getObjectByName('Hips')!.getWorldPosition(new Vector3());
    expect(hips.y).toBeCloseTo(1.51 + 0.1, 3);
    const legs = legSegments(ch.model)!;
    const thigh = new Vector3(...RIDE_HOLD.legs.upper).normalize();
    expect(segmentError(legs.upper[0], thigh, ch.model)).toBeLessThan(1);
    // The socket moves: so does the rider.
    horse.position.x += 2;
    ch.update(DT, { x: 0, y: 0, z: 0 });
    scene.updateMatrixWorld(true);
    expect(ch.model.getObjectByName('Hips')!.getWorldPosition(new Vector3()).x).toBeCloseTo(
      hips.x + 2,
      3,
    );
    stand();
    expect(ch.root.parent).toBe(scene);
    expect(ch.seat).toBeNull();
    expect(ch.activeOverride).toBeNull();
  });
});
