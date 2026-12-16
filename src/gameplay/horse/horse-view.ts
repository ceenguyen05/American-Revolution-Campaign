/**
 * Horse visuals. E-28: the art horse (`horse/horse.glb` from the common pack, ART-10) driven
 * through its pivot empties by the gait tables of `horse.kit.json` (horse-kit.ts, horse-rig.ts).
 * E-10: the placeholder, a blocky body, neck, head, tail and saddle in one vertex-coloured
 * draw and four legs as one instanced draw that swing with the gait's footfall order, stays
 * as the fallback: it is what shows until the glb lands and for good when the build has no
 * pack holding it. When the horse is down the whole figure lies over on its side. The horse
 * system does not depend on this file. Riderless NPC horses (E-27) use the same view
 * (npc/npc-horse-view.ts).
 *
 * E-10b: a dead horse goes over in `collapseSeconds` and lies still (legs stop). Debug hit
 * zones (wire capsules, one colour per zone) and a blood pool under a dead horse are built
 * only when first asked for; blood shows only with Blood & Gore on.
 *
 * Horse space: nose toward -z (three.js forward), right +x, y up from the ground.
 * Group transform: rotation.y = -yaw, rotation.x = pitch (nose up), rotation.z = -roll.
 */
import {
  BoxGeometry,
  BufferAttribute,
  CapsuleGeometry,
  CircleGeometry,
  Color,
  Euler,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicNodeMaterial,
  MeshStandardNodeMaterial,
  Quaternion,
  Vector3,
  type BufferGeometry,
} from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CARCASS_SHAPE, HORSE_SHAPES, type HorseShape } from './horse-hit';
import { HORSE_HIT } from './horse-hit-tuning';
import type { HorseGait, HorseProfile } from './horse-profiles';
import { gaitAtSpeed, horseAngleDiff, type HorsePose, type HorseSimState } from './horse-sim';
import { horseKit, requestHorseKit } from './horse-kit';
import { HorseRig } from './horse-rig';

/** The part of the sim state the view reads (so a riderless NPC horse can drive it too). */
export type HorseVisualState = Pick<
  HorseSimState,
  'speed' | 'phase' | 'downLeft' | 'dead' | 'deadFor'
>;

/** What the view shows besides the horse (E-10b). */
export interface HorseViewFlags {
  zones: boolean;
  blood: boolean;
}

const ZONE_COLOUR: Record<string, number> = {
  head: 0xff3030,
  neck: 0xffa020,
  body: 0x30c0ff,
  legs: 0x60ff60,
  carcass: 0xc0c0c0,
};

/** A wire capsule for one hit shape, in horse space (f forward = -z, r right = +x). */
function shapeMesh(s: HorseShape): Mesh {
  const ax = s.a[2];
  const ay = s.a[1];
  const az = -s.a[0];
  const bx = s.b[2];
  const by = s.b[1];
  const bz = -s.b[0];
  const len = Math.hypot(bx - ax, by - ay, bz - az);
  const g = new CapsuleGeometry(s.radius, len, 3, 8);
  const m = new Mesh(
    g,
    new MeshBasicNodeMaterial({
      color: ZONE_COLOUR[s.zone ?? 'carcass'] ?? 0xffffff,
      wireframe: true,
      depthTest: false,
      transparent: true,
      opacity: 0.8,
    }),
  );
  m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  m.quaternion.setFromUnitVectors(
    new Vector3(0, 1, 0),
    new Vector3(bx - ax, by - ay, bz - az).normalize(),
  );
  m.renderOrder = 10;
  m.name = `horse-zone-${s.zone ?? 'carcass'}`;
  return m;
}

const MANE = 0x1a1410;
const LEATHER = 0x3b2a1c;
const CLOTH = 0x2a2a35;
/** Leg length (hip to hoof) and the hip and shoulder positions, m. */
const LEG = 0.9;
const HIPS: ReadonlyArray<readonly [number, number]> = [
  [-0.2, -0.75], // left fore
  [0.2, -0.75], // right fore
  [-0.2, 0.72], // left hind
  [0.2, 0.72], // right hind
];
/** Footfall order as a share of the stride per leg [LF, RF, LH, RH], by gait. */
const LEG_PHASE: Record<HorseGait, readonly [number, number, number, number]> = {
  back: [0, 0.5, 0.5, 0],
  halt: [0, 0, 0, 0],
  walk: [0.25, 0.75, 0, 0.5],
  trot: [0, 0.5, 0.5, 0],
  canter: [0.33, 0.5, 0, 0.33],
  gallop: [0.4, 0.5, 0, 0.1],
};
/** Peak leg swing either way, degrees, by gait. */
const SWING_DEG: Record<HorseGait, number> = {
  back: 14,
  halt: 0,
  walk: 18,
  trot: 25,
  canter: 30,
  gallop: 38,
};

function box(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  hex: number,
  rotX = 0,
): BufferGeometry {
  const g = new BoxGeometry(w, h, d).toNonIndexed();
  g.deleteAttribute('uv');
  if (rotX !== 0) g.rotateX(rotX);
  g.translate(x, y, z);
  const n = g.getAttribute('position').count;
  const c = new Float32Array(n * 3);
  const { r, g: gg, b } = new Color().setHex(hex);
  for (let i = 0; i < n; i++) {
    c[i * 3] = r;
    c[i * 3 + 1] = gg;
    c[i * 3 + 2] = b;
  }
  g.setAttribute('color', new BufferAttribute(c, 3));
  return g;
}

/** Body, neck, head, mane, tail and saddle in one geometry. */
export function horseBodyGeometry(profile: HorseProfile): BufferGeometry {
  const coat = profile.coat;
  const parts = [
    box(0.62, 0.6, 1.75, 0, 1.15, 0, coat), // barrel
    box(0.56, 0.52, 0.5, 0, 1.2, -0.82, coat), // chest and shoulders
    box(0.58, 0.55, 0.5, 0, 1.2, 0.75, coat), // quarters
    box(0.3, 0.34, 0.95, 0, 1.68, -1.07, coat, 1.0), // neck, carried high
    box(0.24, 0.28, 0.6, 0, 1.98, -1.42, coat, -0.55), // head
    box(0.07, 0.12, 0.05, -0.07, 2.2, -1.3, coat), // ears
    box(0.07, 0.12, 0.05, 0.07, 2.2, -1.3, coat),
    box(0.08, 0.15, 0.85, 0, 1.85, -1.0, MANE, 1.0), // mane
    box(0.12, 0.62, 0.12, 0, 1.05, 1.08, MANE, 0.35), // tail
    box(0.66, 0.04, 0.62, 0, 1.46, -profile.saddleForward + 0.05, CLOTH), // saddle cloth
    box(0.46, 0.06, 0.48, 0, 1.48, -profile.saddleForward, LEATHER), // saddle (top = seat)
  ];
  const merged = mergeGeometries(parts, false);
  if (!merged) throw new Error('horse merge failed');
  merged.computeVertexNormals();
  return merged;
}

export class HorseVisual {
  readonly root = new Group();
  /**
   * E-08b: the rider's socket on the saddle (origin on the seat surface, +Z the horse's
   * forward, +Y up). It rides the leaning figure, so a rider tips with a falling horse.
   */
  readonly seat = new Group();
  private body: Mesh | null;
  private legs: InstancedMesh | null;
  /** E-28: the art horse once the glb is in (the placeholder body and legs are then gone). */
  private rig: HorseRig | null = null;
  private useKit: boolean;
  private readonly castShadow: boolean;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly e = new Euler();
  private readonly v = new Vector3();
  private readonly s = new Vector3(1, 1, 1);
  private readonly lean = new Group();
  /** E-10b: debug zone capsules (live and carcass), built on first use. */
  private zones: { live: Group; dead: Group } | null = null;
  /** E-10b: blood pool under a dead horse, built on first use. */
  private pool: Mesh | null = null;

  constructor(
    private readonly profile: HorseProfile,
    options: {
      castShadow?: boolean;
      /** Force the placeholder (tests). Default true. */ kit?: boolean;
    } = {},
  ) {
    this.useKit = options.kit !== false;
    this.castShadow = options.castShadow ?? true;
    if (this.useKit) void requestHorseKit();
    const mat = new MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.8 });
    this.body = new Mesh(horseBodyGeometry(profile), mat);
    this.body.castShadow = this.castShadow;
    this.body.name = 'horse-body';
    const lg = new BoxGeometry(0.12, LEG, 0.14);
    lg.translate(0, -LEG / 2, 0);
    const legMat = new MeshStandardNodeMaterial({
      color: new Color().setHex(profile.coat).multiplyScalar(0.7),
      roughness: 0.8,
    });
    this.legs = new InstancedMesh(lg, legMat, 4);
    this.legs.castShadow = this.castShadow;
    this.legs.name = 'horse-legs';
    this.lean.add(this.body, this.legs);
    // Saddle top (horseBodyGeometry: 1.48 + half its 0.06 height); nose is -z, so turn
    // the socket round to face it.
    this.seat.position.set(0, 1.51, -profile.saddleForward);
    this.seat.rotation.set(0, Math.PI, 0);
    this.seat.name = 'horse-seat';
    this.lean.add(this.seat);
    this.root.add(this.lean);
    this.root.name = 'horse';
    this.tryKit();
  }

  /** True once the art horse stands in for the placeholder. */
  get art(): boolean {
    return this.rig !== null;
  }

  /** The art horse's rig (debug, tests); null while the placeholder shows. */
  get artRig(): HorseRig | null {
    return this.rig;
  }

  /** Swaps the placeholder for the art horse as soon as the kit is loaded. */
  private tryKit(): void {
    if (!this.useKit || this.rig) return;
    const kit = horseKit();
    if (!kit) return;
    try {
      this.rig = new HorseRig(kit, this.profile.coat, this.castShadow, {
        map: this.profile.coatMap ? (kit.coatMaps?.[this.profile.coatMap] ?? null) : null,
        tint: this.profile.coatTint,
      });
    } catch {
      // A glb without the pivots: keep the placeholder for good.
      this.useKit = false;
      return;
    }
    if (this.body) {
      this.body.removeFromParent();
      this.body.geometry.dispose();
      (this.body.material as MeshStandardNodeMaterial).dispose();
      this.body = null;
    }
    if (this.legs) {
      this.legs.removeFromParent();
      this.legs.geometry.dispose();
      (this.legs.material as MeshStandardNodeMaterial).dispose();
      this.legs.dispose();
      this.legs = null;
    }
    this.lean.add(this.rig.root);
  }

  /** Viewer distance in metres, for the art horse's LOD (the camera or the player). */
  setViewerDistance(metres: number): void {
    this.rig?.setViewerDistance(metres);
  }

  /** Poses the figure and swings the legs. */
  update(pose: HorsePose, st: HorseVisualState, flags?: HorseViewFlags): void {
    const r = this.root;
    r.position.set(pose.x, pose.y, pose.z);
    r.rotation.set(pose.pitch, -pose.yaw, -pose.roll, 'YXZ');
    // Down after a fall: over on the near side and lowered, eased in and out. Dead: over in
    // the collapse time, then still.
    const p = this.profile;
    const dead = st.dead === true;
    let k = 0;
    if (dead) k = Math.min(1, (st.deadFor ?? 0) / Math.max(0.05, HORSE_HIT.collapseSeconds));
    else if (st.downLeft > 0) {
      const gone = p.downSeconds - st.downLeft;
      k = Math.min(1, gone / 0.4, st.downLeft / 0.8);
    }
    this.updateExtras(dead, k, flags);
    this.lean.rotation.set(0, 0, k * 1.35);
    this.lean.position.set(-0.5 * k, -0.55 * k, 0);
    const gait = gaitAtSpeed(p, st.speed);
    if (!this.rig) this.tryKit();
    if (this.rig) {
      this.rig.update(gait, st.phase, dead ? 0 : k > 0 ? 0.2 : 1);
      return;
    }
    const legs = this.legs;
    if (!legs) return;
    const phases = LEG_PHASE[gait];
    const swing = (SWING_DEG[gait] * Math.PI) / 180;
    for (let i = 0; i < 4; i++) {
      const [hx, hz] = HIPS[i]!;
      const a = dead
        ? 0
        : swing * Math.sin(2 * Math.PI * (st.phase + phases[i]!)) * (k > 0 ? 0.2 : 1);
      this.v.set(hx, LEG, hz);
      this.q.setFromEuler(this.e.set(a, 0, 0));
      this.m.compose(this.v, this.q, this.s);
      legs.setMatrixAt(i, this.m);
    }
    legs.instanceMatrix.needsUpdate = true;
  }

  /** Zones (debug) and the blood pool (Blood & Gore, dead horse lying still). */
  private updateExtras(dead: boolean, k: number, flags: HorseViewFlags | undefined): void {
    const showZones = flags?.zones === true;
    if (showZones && !this.zones) {
      const live = new Group();
      for (const s of HORSE_SHAPES) live.add(shapeMesh(s));
      const deadG = new Group();
      deadG.add(shapeMesh(CARCASS_SHAPE));
      // Zones are tested upright in horse space (and the carcass lying), so they hang on
      // the root, not on the leaning figure.
      this.root.add(live, deadG);
      this.zones = { live, dead: deadG };
    }
    if (this.zones) {
      this.zones.live.visible = showZones && !dead && k === 0;
      this.zones.dead.visible = showZones && (dead || k > 0);
    }
    const showPool = flags?.blood === true && dead && k >= 1;
    if (showPool && !this.pool) {
      const g = new CircleGeometry(0.75, 20);
      g.rotateX(-Math.PI / 2);
      this.pool = new Mesh(
        g,
        new MeshStandardNodeMaterial({ color: 0x3a0606, roughness: 0.25, metalness: 0 }),
      );
      // Under the chest on the near side, just above the ground.
      this.pool.position.set(-0.7, 0.02, -0.4);
      this.pool.scale.set(1, 1, 1.4);
      this.pool.name = 'horse-blood';
      this.root.add(this.pool);
    }
    if (this.pool) this.pool.visible = showPool;
  }

  dispose(): void {
    if (this.zones) {
      for (const grp of [this.zones.live, this.zones.dead])
        for (const m of grp.children as Mesh[]) {
          m.geometry.dispose();
          (m.material as MeshBasicNodeMaterial).dispose();
        }
      this.zones = null;
    }
    if (this.pool) {
      this.pool.geometry.dispose();
      (this.pool.material as MeshStandardNodeMaterial).dispose();
      this.pool = null;
    }
    this.root.removeFromParent();
    if (this.body) {
      this.body.geometry.dispose();
      (this.body.material as MeshStandardNodeMaterial).dispose();
    }
    if (this.legs) {
      this.legs.geometry.dispose();
      (this.legs.material as MeshStandardNodeMaterial).dispose();
      this.legs.dispose();
    }
    this.rig?.dispose();
    this.rig = null;
  }
}

/** Interpolates two horse poses (yaw the short way). */
export function lerpHorsePose(a: HorsePose, b: HorsePose, t: number, out: HorsePose): HorsePose {
  out.x = a.x + (b.x - a.x) * t;
  out.y = a.y + (b.y - a.y) * t;
  out.z = a.z + (b.z - a.z) * t;
  out.yaw = a.yaw + horseAngleDiff(b.yaw, a.yaw) * t;
  out.pitch = a.pitch + (b.pitch - a.pitch) * t;
  out.roll = a.roll + (b.roll - a.roll) * t;
  return out;
}
