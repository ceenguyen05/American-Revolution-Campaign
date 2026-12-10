/**
 * Horse test course for `?scene=test&horse=1` (E-10, lazy chunk). South of the spawn, clear
 * of the north props:
 * - the horse stands at (13, 0) facing south; `&horse=1` seats the player, `&horse=2`
 *   leaves it riderless for a mount check;
 * - a mud patch (badness 1, radius 10) 60 m down the line, drawn as a dark disc;
 * - a wall 1.3 m high across x 36..44 at z 40 (collision check);
 * - a bank: a 2.2 m platform at (60, 60) with a 32 degree ramp down its south side (a
 *   steep descent at the gallop is a fall) and a sheer north edge (a drop);
 * - eight posts in a 60 m ring around (20, 130) to ride round.
 * `horse.testCourse` returns these positions for tests.
 */
import {
  BoxGeometry,
  CircleGeometry,
  CylinderGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardNodeMaterial,
} from 'three/webgpu';
import type { Engine } from '../../core/engine';
import type { Rapier } from '../../physics/rapier';
import type { BoxSpec, PhysicsWorld } from '../../physics/world';
import type { TestScene } from '../../render/test-scene';
import type { Player } from '../player/player';
import { physicsGround, type BadGround } from './horse-ground';
import { DEFAULT_HORSE_PROFILE } from './horse-profiles';
import { HorseSystem } from './horse-system';
import type { SabreStriker } from './sabre';
import { attachHorseView, missionHorseFor, type MissionHorse } from './mission-horse';

export interface HorseTestCourse {
  start: { x: number; z: number; heading: number };
  mud: BadGround;
  wall: { x: number; z: number; width: number; height: number };
  bank: { x: number; z: number; top: number; rampDeg: number; rampLength: number };
  ring: { x: number; z: number; radius: number };
}

const RAMP_DEG = 32;
const BANK_TOP = 2.2;

export function horseTestCourse(): HorseTestCourse {
  return {
    start: { x: 13, z: 0, heading: Math.PI },
    mud: { id: 'test-mud', x: 13, z: 60, radius: 10, badness: 1, edge: 2 },
    wall: { x: 40, z: 40, width: 8, height: 1.3 },
    bank: {
      x: 60,
      z: 60,
      top: BANK_TOP,
      rampDeg: RAMP_DEG,
      rampLength: BANK_TOP / Math.sin((RAMP_DEG * Math.PI) / 180),
    },
    ring: { x: 20, z: 130, radius: 60 },
  };
}

/** Physics boxes for the wall and the bank (platform + ramp), on the ground. */
function courseBoxes(c: HorseTestCourse, groundAt: (x: number, z: number) => number): BoxSpec[] {
  const out: BoxSpec[] = [];
  const wg = groundAt(c.wall.x, c.wall.z);
  out.push({
    x: c.wall.x,
    y: wg + c.wall.height / 2 - 0.3,
    z: c.wall.z,
    hx: c.wall.width / 2,
    hy: c.wall.height / 2 + 0.3,
    hz: 0.2,
  });
  // Platform: 6 x 6 m, top at BANK_TOP above the ground at its centre, buried 1 m.
  const b = c.bank;
  const g = groundAt(b.x, b.z);
  const top = g + b.top;
  out.push({ x: b.x, y: (top + g - 1) / 2, z: b.z, hx: 3, hy: (b.top + 1) / 2, hz: 3 });
  // Ramp from the platform's south edge (z + 3) down toward +z.
  const a = (b.rampDeg * Math.PI) / 180;
  const half = b.rampLength / 2;
  const thick = 0.4;
  const z0 = b.z + 3;
  out.push({
    x: b.x,
    y: top - half * Math.sin(a) - (thick / 2) * Math.cos(a),
    z: z0 + half * Math.cos(a) - (thick / 2) * Math.sin(a),
    hx: 3,
    hy: thick / 2,
    hz: half,
    rotX: a,
  });
  return out;
}

export function attachHorseTest(
  engine: Engine,
  scene: TestScene,
  player: Player,
  physics: PhysicsWorld,
  rapier: Rapier,
  params: URLSearchParams,
  striker?: SabreStriker,
): { system: HorseSystem; mission: MissionHorse } {
  const course = horseTestCourse();
  const map = scene.map;
  const groundAt = (x: number, z: number): number => map.sampleSurface(x, z);
  const r = scene.render;

  // Colliders and their meshes.
  const mat = new MeshStandardNodeMaterial({ color: 0x7d6b55, roughness: 0.9 });
  for (const b of courseBoxes(course, groundAt)) {
    physics.addBox(b);
    const m = new Mesh(new BoxGeometry(b.hx * 2, b.hy * 2, b.hz * 2), mat);
    m.position.set(b.x, b.y, b.z);
    m.rotation.set(b.rotX ?? 0, b.rotY ?? 0, 0, 'YXZ');
    m.castShadow = true;
    m.receiveShadow = true;
    m.name = 'horse-course-box';
    r.scene.add(m);
  }
  // Mud: a dark disc laid on the ground (visual only; the badness comes from the zone).
  const mud = new Mesh(
    new CircleGeometry(course.mud.radius, 32),
    new MeshStandardNodeMaterial({ color: 0x2b2118, roughness: 1 }),
  );
  mud.rotation.x = -Math.PI / 2;
  mud.position.set(course.mud.x, groundAt(course.mud.x, course.mud.z) + 0.06, course.mud.z);
  mud.name = 'horse-course-mud';
  r.scene.add(mud);
  // Ring posts: one instanced draw.
  const posts = new InstancedMesh(
    new CylinderGeometry(0.12, 0.12, 1.6, 8),
    new MeshStandardNodeMaterial({ color: 0xd8cfb8, roughness: 0.8 }),
    8,
  );
  const mtx = new Matrix4();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const x = course.ring.x + Math.cos(a) * course.ring.radius;
    const z = course.ring.z + Math.sin(a) * course.ring.radius;
    mtx.makeTranslation(x, groundAt(x, z) + 0.8, z);
    posts.setMatrixAt(i, mtx);
  }
  posts.name = 'horse-course-posts';
  r.scene.add(posts);

  const system = new HorseSystem(engine, {
    player,
    ground: physicsGround(rapier, physics, groundAt),
    badGround: [{ ...course.mud }],
    ...(striker ? { striker } : {}),
  });
  system.attach();
  attachHorseView(engine, system, r.scene, undefined, {
    camera: r.camera,
    held: () => r.cameras.active,
  });
  engine.addCommand('horse.testCourse', () => course);
  r.addStats('horse', () => {
    const v = system.view();
    return { mounted: v.mounted, gait: v.moving, speed: v.speed, stepUs: v.stepUs };
  });

  const mode = params.get('horse');
  if (mode === '1' || mode === '2') {
    system.place({
      profile: params.get('horseprofile') ?? DEFAULT_HORSE_PROFILE,
      x: course.start.x,
      z: course.start.z,
      heading: course.start.heading,
      seatPlayer: mode === '1',
    });
  }
  return { system, mission: missionHorseFor(system, player) };
}
