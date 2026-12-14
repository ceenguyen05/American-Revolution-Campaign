/**
 * E-31: the pose clip set (ART-10b loco_pose) played by name: rider clips by gait, the one-shot
 * heat collapse chained into the lying loop, `collapse-heat` as a mission behavior, the prop kit
 * in the kit list and the horse tack node under the existing `_LOD` rule. Fake rig, no GPU.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AnimationClip,
  Bone,
  Group,
  Mesh,
  MeshBasicMaterial,
  BoxGeometry,
  QuaternionKeyframeTrack,
  Quaternion,
  Vector3,
  type Object3D,
} from 'three/webgpu';
import { AnimatedCharacter } from '../../src/render/anim/character';
import type { AnimSet, CharacterAsset } from '../../src/render/anim/assets';
import { ANIM_CONTRACT, checkManifest, type AnimSetManifest } from '../../src/render/anim/contract';
import {
  COLLAPSE_BEHAVIOR,
  POSE_CLIPS,
  PoseClips,
  collapseHeat,
  rideTimeScale,
  rowTimeScale,
  seatRider,
} from '../../src/render/anim/pose-clips';
import { SeatedPose, seatCharacter } from '../../src/render/anim/seat';
import { KIT_FILES } from '../../src/render/env/kits';
import { BEHAVIORS_V1 } from '../../src/missions/registries';
import { MODE_OF } from '../../src/gameplay/npc/npc-tuning';
import { HorseRig } from '../../src/gameplay/horse/horse-rig';
import { parseHorseKit } from '../../src/gameplay/horse/horse-kit';

const DT = 1 / 60;
const DURATION: Record<string, number> = {
  ride_seat_idle: 3,
  ride_seat_gait: 1,
  ride_seat_gallop: 1,
  row_stroke: 2.4,
  sit_boat_idle: 4,
  collapse_heat: 4.2,
  lie_heat: 3,
};

function rig(): Group {
  const root = new Group();
  const bone = (name: string, parent: Object3D, y: number): Bone => {
    const b = new Bone();
    b.name = name;
    b.position.set(0, y, 0);
    parent.add(b);
    return b;
  };
  const hips = bone('Hips', root, 0.95);
  for (const s of ['Left', 'Right']) {
    const up = bone(`${s}UpLeg`, hips, -0.05);
    const leg = bone(`${s}Leg`, up, -0.42);
    bone(`${s}Foot`, leg, -0.42);
  }
  bone('Spine', hips, 0.3);
  return root;
}

function clip(name: string, duration: number): AnimationClip {
  return new AnimationClip(name, duration, [
    new QuaternionKeyframeTrack('Spine.quaternion', [0, duration], [0, 0, 0, 1, 0, 0, 0, 1]),
  ]);
}

function asset(): CharacterAsset {
  const root = rig();
  const clips = new Map<string, AnimationClip>();
  const manifest: AnimSetManifest = {
    set: 'fixture',
    contractVersion: ANIM_CONTRACT.version,
    glb: 'f.glb',
    bytes: 0,
    sampleFps: 30,
    clips: ANIM_CONTRACT.clips
      .filter((c) => c.group !== 'pose' && c.group !== 'pair' && c.blend.speed === 0)
      .map((c) => ({
        name: c.name,
        loop: c.loop,
        stance: c.stance,
        durationS: 2,
        frames: 61,
        rootSpeedMps: 0,
      })),
  };
  for (const c of manifest.clips) clips.set(c.name, clip(c.name, c.durationS));
  return {
    id: 'fake',
    template: root,
    set: { manifest, clips, rig: root },
    tier: '512' as CharacterAsset['tier'],
    skin: null,
  };
}

function poseSet(): AnimSet {
  const clips = new Map(POSE_CLIPS.map((n) => [n, clip(n, DURATION[n]!)]));
  const manifest: AnimSetManifest = {
    set: 'loco_pose',
    contractVersion: ANIM_CONTRACT.version,
    glb: 'loco_pose.glb',
    bytes: 0,
    sampleFps: 30,
    clips: POSE_CLIPS.map((n) => ({
      name: n,
      loop: n !== 'collapse_heat',
      stance: 'stand' as const,
      durationS: DURATION[n]!,
      frames: 31,
      rootSpeedMps: 0,
    })),
  };
  return { manifest, clips, rig: rig() };
}

function run(ch: AnimatedCharacter, seconds: number): void {
  const place = { x: 0, y: 0, z: 0 };
  for (let t = 0; t < seconds; t += DT) ch.update(DT, place);
}

describe('pose clips by name', () => {
  it('the contract lists every pose clip and the real manifest passes it', () => {
    const names = new Set(ANIM_CONTRACT.clips.map((c) => c.name));
    for (const n of POSE_CLIPS) expect(names.has(n)).toBe(true);
    const path = join(process.cwd(), 'assets-src', 'out', 'anim', 'loco_pose');
    const file = join(path, 'loco_pose.manifest.json');
    if (!existsSync(file)) return;
    const m = JSON.parse(readFileSync(file, 'utf8')) as AnimSetManifest;
    expect(checkManifest(m)).toEqual([]);
    expect(m.clips.map((c) => c.name).sort()).toEqual([...POSE_CLIPS].sort());
  });

  it('rate formulas: one riding cycle per stride, one stroke per strokeSeconds', () => {
    expect(rideTimeScale(1, 2.2)).toBeCloseTo(2.2, 6);
    expect(rideTimeScale(1, -1)).toBe(0);
    expect(rowTimeScale(2.4)).toBeCloseTo(1, 6);
    expect(rowTimeScale(3.6)).toBeCloseTo(2 / 3, 6);
  });

  it('plays a clip by name, takes locomotion out and ignores an unknown name', () => {
    const ch = new AnimatedCharacter(asset(), { footIk: false });
    const pose = new PoseClips(poseSet());
    expect(pose.play(ch, 'no_such_clip')).toBe(false);
    expect(pose.play(ch, 'row_stroke', { timeScale: rowTimeScale(1.2) })).toBe(true);
    ch.setOverride(pose);
    run(ch, 1);
    const w = ch.weights();
    expect(w.row_stroke).toBeCloseTo(1, 2);
    expect(Object.keys(w).filter((n) => n.startsWith('loco_'))).toEqual([]);
    // 1 s at twice the rate = 2 s into a 2.4 s loop.
    expect(pose.time).toBeGreaterThan(1.8);
    expect(pose.time).toBeLessThan(2.4);
    ch.setOverride(null);
    expect(ch.weights().row_stroke).toBeUndefined();
  });

  it('collapse_heat plays once, holds, then lies on lie_heat without a stance blend', () => {
    const ch = new AnimatedCharacter(asset(), { footIk: false });
    const pose = collapseHeat(ch, poseSet());
    run(ch, 2);
    expect(pose.current).toBe('collapse_heat');
    expect(pose.finished).toBe(false);
    run(ch, 2.4);
    expect(pose.current).toBe('lie_heat');
    run(ch, 0.5);
    const w = ch.weights();
    expect(w.lie_heat).toBeCloseTo(1, 2);
    expect(w.collapse_heat ?? 0).toBeLessThan(0.01);
    expect(Object.keys(w).filter((n) => n.startsWith('loco_'))).toEqual([]);
  });

  it('a man who starts down lies at once, with no fall', () => {
    const ch = new AnimatedCharacter(asset(), { footIk: false });
    const pose = collapseHeat(ch, poseSet(), false, true);
    expect(pose.current).toBe('lie_heat');
    run(ch, 0.5);
    expect(ch.weights().lie_heat).toBeCloseTo(1, 2);
    expect(ch.weights().collapse_heat ?? 0).toBe(0);
  });

  it('a seated rider switches idle, gait and gallop by the horse and rates the stride', () => {
    const ch = new AnimatedCharacter(asset(), { footIk: false });
    const socket = new Group();
    const handle = seatRider(ch, socket, poseSet());
    const { ride } = handle;
    ride.drive(ch, 0, false, true);
    expect(ride.current).toBe('ride_seat_idle');
    ride.drive(ch, 1.6, false, false);
    expect(ride.current).toBe('ride_seat_gait');
    run(ch, 1);
    expect(ride.time).toBeCloseTo(0.6, 0); // 1 s at 1.6 cycles a second, less the fade-in
    ride.drive(ch, 2.4, true, false);
    expect(ride.current).toBe('ride_seat_gallop');
    run(ch, 0.5);
    expect(ch.seat?.parent).toBe(socket);
    expect(ch.seat?.offset).toEqual({ x: 0, y: 0, z: 0 });
    handle.stand();
    expect(ch.seat).toBeNull();
    expect(ch.activeOverride).toBeNull();
  });
});

describe('the rider leans with the horse', () => {
  const spineAngles = (ch: AnimatedCharacter): { pitch: number; roll: number } => {
    const spine = ch.model.getObjectByName('Spine')!;
    ch.root.updateWorldMatrix(true, true);
    const up = new Vector3(0, 1, 0).applyQuaternion(spine.getWorldQuaternion(new Quaternion()));
    const rest = new Vector3(0, 1, 0).applyQuaternion(
      ch.model.getWorldQuaternion(new Quaternion()),
    );
    // + pitch: the top of the trunk toward the model's forward (+z); + roll: toward its left (+x).
    const fwd = new Vector3(0, 0, 1).applyQuaternion(ch.model.getWorldQuaternion(new Quaternion()));
    const left = new Vector3(1, 0, 0).applyQuaternion(
      ch.model.getWorldQuaternion(new Quaternion()),
    );
    return { pitch: up.dot(fwd) - rest.dot(fwd), roll: up.dot(left) - rest.dot(left) };
  };

  it('pitches forward with the pace, rolls into the turn, rocks with the stride and eases back at a halt', () => {
    const ch = new AnimatedCharacter(asset(), { footIk: false });
    const handle = seatRider(ch, new Group(), poseSet());
    const { ride } = handle;
    // A halt: upright.
    ride.drive(ch, 0, false, true);
    run(ch, 1);
    expect(Math.abs(spineAngles(ch).pitch)).toBeLessThan(0.01);
    // A canter, then a gallop: leaning forward more at the gallop.
    ride.drive(ch, 1.6, false, false);
    run(ch, 2);
    const canter = spineAngles(ch).pitch;
    expect(canter).toBeGreaterThan(0.03);
    ride.drive(ch, 2.4, true, false);
    run(ch, 2);
    const gallop = ride.motion.pitch;
    expect(gallop).toBeGreaterThan(0.15);
    expect(gallop).toBeLessThan(0.25);
    // No lean to the side on a straight run; a left turn leans the trunk left, a right turn right.
    expect(Math.abs(ride.motion.roll)).toBeLessThan(0.01);
    ride.drive(ch, 2.4, true, false, 1.2);
    run(ch, 2);
    expect(ride.motion.roll).toBeGreaterThan(0.1);
    expect(spineAngles(ch).roll).toBeGreaterThan(0.05);
    ride.drive(ch, 2.4, true, false, -1.2);
    run(ch, 3);
    expect(ride.motion.roll).toBeLessThan(-0.1);
    // The roll is capped, and a halt eases everything back.
    ride.drive(ch, 2.4, true, false, 9);
    run(ch, 3);
    expect(ride.motion.roll).toBeLessThanOrEqual(0.2 + 1e-9);
    ride.drive(ch, 0, false, true);
    run(ch, 3);
    expect(Math.abs(ride.motion.pitch)).toBeLessThan(0.01);
    expect(Math.abs(ride.motion.roll)).toBeLessThan(0.01);
    // The change is gradual: one frame of a gallop does not snap the trunk forward.
    ride.drive(ch, 2.4, true, false);
    run(ch, DT);
    expect(ride.motion.pitch).toBeLessThan(0.02);
    handle.stand();
  });

  it('the procedural seated hold takes the same lean', () => {
    const ch = new AnimatedCharacter(asset(), { footIk: false });
    const stand = seatCharacter(ch, new Group());
    const pose = ch.activeOverride as SeatedPose;
    pose.motion.drive(1, 0, 2.4);
    run(ch, 3);
    expect(pose.motion.pitch).toBeGreaterThan(0.15);
    expect(spineAngles(ch).pitch).toBeGreaterThan(0.1);
    // The lean does not stack frame on frame: a held pose stays at the same angle.
    const held = ch.model.getObjectByName('Spine')!.quaternion.angleTo(new Quaternion());
    run(ch, 2);
    const later = ch.model.getObjectByName('Spine')!.quaternion.angleTo(new Quaternion());
    // (the stride rock moves it a little either way)
    expect(Math.abs(later - held)).toBeLessThan(0.06);
    expect(later).toBeLessThan(0.3);
    // Stepping down takes the lean off.
    stand();
    expect(ch.model.getObjectByName('Spine')!.quaternion.angleTo(new Quaternion())).toBeLessThan(
      0.01,
    );
  });
});

describe('collapse-heat behavior and the prop kit', () => {
  it('is a registry behavior with no argument that runs as a standing idle', () => {
    expect(BEHAVIORS_V1[COLLAPSE_BEHAVIOR]).toBe('none');
    expect(MODE_OF[COLLAPSE_BEHAVIOR]).toBe('idle');
  });

  it('lists the set-11 prop kit', () => {
    expect(KIT_FILES).toContain('env-props/env-props.kit.json');
  });
});

describe('horse tack under the _LOD rule', () => {
  it('keeps the tack out of the coat tint and shows it by LOD', () => {
    const scene = new Group();
    const body = new MeshBasicMaterial({ color: 0xffffff });
    const mk = (name: string): Mesh => {
      const m = new Mesh(new BoxGeometry(1, 1, 1), body);
      m.name = name;
      return m;
    };
    for (let l = 0; l < 3; l++) {
      scene.add(mk(`horse_body_LOD${l}`), mk(`horse_tack_LOD${l}`));
    }
    for (const id of ['FL', 'FR', 'HL', 'HR']) {
      const hip = new Group();
      hip.name = `leg_${id}`;
      const joint = new Group();
      joint.name = `${id[0] === 'F' ? 'knee' : 'hock'}_${id}`;
      scene.add(hip, joint);
    }
    const kit = {
      scene,
      data: parseHorseKit({
        gaits: Object.fromEntries(
          ['walk', 'trot', 'canter', 'gallop'].map((g) => [
            g,
            { speed: 1, stride: 1, phase: { FL: 0, FR: 0.5, HL: 0.25, HR: 0.75 } },
          ]),
        ),
      })!,
    };
    const r = new HorseRig(kit, 0x303030, false);
    const tint = (n: string): number =>
      ((r.root.getObjectByName(n) as Mesh).material as MeshBasicMaterial).color.r;
    expect(tint('horse_body_LOD0')).toBeLessThan(1);
    expect(tint('horse_tack_LOD0')).toBe(1);
    r.setLod(2);
    const vis = (n: string): boolean => r.root.getObjectByName(n)!.visible;
    expect(vis('horse_tack_LOD2')).toBe(true);
    expect(vis('horse_tack_LOD0')).toBe(false);
    r.dispose();
  });
});
