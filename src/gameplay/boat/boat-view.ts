/**
 * Placeholder boat visuals (E-14): a lofted hull with thwarts in one vertex-coloured draw,
 * the oars as one instanced draw that sweeps with the stroke (blades lift on the
 * recovery, lie along the gunwales when shipped), and a flat water plane until E-12's
 * water. Art replaces the hull later; the boat system does not depend on this file.
 *
 * Boat space: bow toward -z (three.js forward), starboard +x, y up from the waterline.
 * Group transform: rotation.y = -yaw, rotation.x = pitch (bow up), rotation.z = -roll.
 */
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicNodeMaterial,
  MeshStandardNodeMaterial,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  Vector3,
  type Object3D,
} from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BoatProfile } from './boat-profiles';
import type { BoatPose, BoatSimState } from './boat-sim';
import { angleDiff } from './boat-sim';
import { crewSeats } from './aboard';
import type { BoatKit } from './boat-kit';

const HULL = 0x3a2c20;
const THWART = 0x6e5638;
const OAR = 0x8a7350;
/** Gunwale height above the waterline and keel depth, m. */
const FREEBOARD = 0.42;
const DRAFT = 0.28;

/** Hull + thwarts for a length and beam, one geometry with vertex colours. */
export function hullGeometry(
  length: number,
  beam: number,
  thwartsZ: readonly number[],
): BufferGeometry {
  const stations = 14;
  const half = length / 2;
  const ring = (t: number): Array<[number, number]> => {
    // t: 0 stern .. 1 bow. Width: a transom at the stern, a fine entry at the bow.
    const w =
      (beam / 2) *
      Math.max(
        0.04,
        t < 0.55
          ? 0.72 + 0.28 * Math.sin((t / 0.55) * (Math.PI / 2))
          : Math.cos(((t - 0.55) / 0.45) * (Math.PI / 2)) ** 0.8,
      );
    const sheer = FREEBOARD + 0.12 * (t - 0.4) ** 2 * 4;
    const d = DRAFT * (t > 0.85 ? 1 - ((t - 0.85) / 0.15) * 0.6 : 1);
    return [
      [-w, sheer],
      [-w * 0.85, -d * 0.55],
      [-w * 0.35, -d * 0.95],
      [0, -d],
      [w * 0.35, -d * 0.95],
      [w * 0.85, -d * 0.55],
      [w, sheer],
    ];
  };
  const pos: number[] = [];
  const rings: Array<Array<[number, number, number]>> = [];
  for (let i = 0; i <= stations; i++) {
    const t = i / stations;
    const z = half - t * length; // stern at +z, bow at -z
    rings.push(ring(t).map(([x, y]) => [x, y, z]));
  }
  const tri = (a: number[], b: number[], c: number[]): void => {
    pos.push(...a, ...b, ...c);
  };
  for (let i = 0; i < stations; i++) {
    const r0 = rings[i]!;
    const r1 = rings[i + 1]!;
    for (let k = 0; k < r0.length - 1; k++) {
      tri(r0[k]!, r1[k]!, r1[k + 1]!);
      tri(r0[k]!, r1[k + 1]!, r0[k + 1]!);
    }
  }
  // Transom: a fan across the stern ring.
  const st = rings[0]!;
  for (let k = 1; k < st.length - 1; k++) tri(st[0]!, st[k + 1]!, st[k]!);
  const hull = new BufferGeometry();
  hull.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  hull.computeVertexNormals();
  paint(hull, HULL);
  const parts: BufferGeometry[] = [hull];
  for (const tz of thwartsZ) {
    const g = new BoxGeometry(beam * 0.82, 0.05, 0.24).toNonIndexed();
    g.deleteAttribute('uv');
    g.translate(0, FREEBOARD - 0.12, -tz);
    paint(g, THWART);
    parts.push(g);
  }
  const merged = mergeGeometries(parts, false);
  if (!merged) throw new Error('hull merge failed');
  return merged;
}

/** Vertex colours are linear; `Color.setHex` converts from sRGB. */
export function paint(g: BufferGeometry, hex: number): void {
  const n = g.getAttribute('position').count;
  const c = new Float32Array(n * 3);
  const { r, g: gg, b } = new Color().setHex(hex);
  for (let i = 0; i < n; i++) {
    c[i * 3] = r;
    c[i * 3 + 1] = gg;
    c[i * 3 + 2] = b;
  }
  g.setAttribute('color', new BufferAttribute(c, 3));
}

/** Oar angles for a stroke phase: sweep (rad, + toward the bow) and blade lift (rad, + up). */
export function oarAngles(
  stroke: number,
  rowing: boolean,
  shipped: boolean,
): { sweep: number; lift: number; inboard: boolean } {
  if (shipped) return { sweep: 0, lift: 0, inboard: true };
  if (!rowing) return { sweep: 0, lift: -0.18, inboard: false };
  const ph = (stroke % 1) * Math.PI * 2;
  // Catch at phase 0 (blade forward), drive to the back, recover with the blade lifted.
  const sweep = 0.5 * Math.cos(ph);
  const lift = Math.sin(ph) > 0 ? -0.22 : -0.22 + 0.2 * Math.sin(-ph);
  return { sweep, lift, inboard: false };
}

export class BoatVisual {
  readonly root = new Group();
  private readonly hull: Mesh;
  private readonly oars: InstancedMesh;
  /** The kit hull and its oar pivots (art pack), once `useKit` has run; the procedural pair is then off. */
  private kitHull: Object3D | null = null;
  private kitOars: Object3D[] = [];
  private kitSide: number[] = [];
  /** E-20: the bow lantern (a bright warm ball and a soft halo; no real light, so Low pays only two small draws). */
  private readonly lantern: Group;
  /** Oar pivots in boat view space and the side each works (the procedural pairs, or the kit's oarlocks). */
  private slots: Array<{ x: number; y: number; z: number; side: number }> = [];
  private readonly capacity: number;
  private readonly profile: BoatProfile;
  /** The rower's benches of a kit hull (one instanced draw), once `useKit` has run. */
  private benches: InstancedMesh | null = null;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly v = new Vector3();
  private readonly one = new Vector3(1, 1, 1);
  private readonly axisY = new Vector3(0, 1, 0);
  private readonly axisZ = new Vector3(0, 0, 1);
  private readonly qa = new Quaternion();

  constructor(profile: BoatProfile, options: { castShadow?: boolean } = {}) {
    this.profile = profile;
    for (const pz of profile.oarPairs)
      for (const side of [1, -1])
        this.slots.push({ x: (side * profile.beam) / 2, y: FREEBOARD, z: -pz, side });
    this.capacity = this.slots.length;
    const hullMat = new MeshStandardNodeMaterial({
      vertexColors: true,
      roughness: 0.85,
      side: DoubleSide,
    });
    this.hull = new Mesh(
      hullGeometry(profile.length, profile.beam, [...profile.oarPairs, profile.seat.z]),
      hullMat,
    );
    this.hull.castShadow = options.castShadow ?? true;
    this.hull.name = 'boat-hull';
    this.root.add(this.hull);
    const oarLen = Math.max(2.4, profile.beam * 1.7);
    const og = new BoxGeometry(oarLen, 0.045, 0.06);
    // Pivot about 30% from the handle end.
    og.translate(oarLen * 0.2, 0, 0);
    const oarMat = new MeshStandardNodeMaterial({ color: OAR, roughness: 0.8 });
    this.oars = new InstancedMesh(og, oarMat, profile.oarPairs.length * 2);
    this.oars.name = 'boat-oars';
    this.oars.castShadow = false;
    this.root.add(this.oars);
    this.lantern = lanternMesh();
    this.lantern.position.set(
      profile.seat.x * 0.5 + 0.25,
      FREEBOARD + 0.45,
      -(profile.seat.z + 0.9),
    );
    this.lantern.visible = false;
    this.root.add(this.lantern);
    this.root.name = 'boat';
  }

  /** True once a kit hull replaced the procedural one. */
  get usesKit(): boolean {
    return this.kitHull !== null;
  }

  /**
   * Swaps the procedural hull and oars for the kit's (Durham boat). The kit faces +Z, so the
   * hull turns by PI to the boat's -z bow; each oar hangs on a pivot group at its oarlock, in
   * boat space, and takes the same sweep and lift as the procedural oars. `oars: 'instanced'`
   * (the NPC boats, E-34) keeps the one instanced oar draw and moves its pivots to the oarlocks,
   * so a boat costs the hull's draws and one more instead of twelve; a rower's bench goes under
   * every seat the kit's thwarts miss.
   */
  useKit(kit: BoatKit, options: { oars?: 'nodes' | 'instanced'; everySeat?: boolean } = {}): void {
    if (this.kitHull) return;
    this.hull.visible = false;
    kit.hull.rotation.y = Math.PI;
    this.root.add(kit.hull);
    this.kitHull = kit.hull;
    if (options.oars === 'instanced') {
      this.slots = kit.pivots
        .slice(0, this.capacity)
        .map((p) => ({ x: p.x, y: p.y, z: p.z, side: p.x >= 0 ? 1 : -1 }));
      this.oars.count = this.slots.length;
    } else {
      this.oars.visible = false;
      for (const pivot of kit.pivots) {
        const oar = kit.makeOar();
        oar.position.copy(pivot);
        this.root.add(oar);
        this.kitOars.push(oar);
        this.kitSide.push(pivot.x >= 0 ? 1 : -1);
      }
    }
    this.addBenches(kit.thwartsZ, options.everySeat ?? false);
  }

  /** Benches under the rowers where the kit has no thwart within 0.15 m (the player's own included). */
  private addBenches(thwartsZ: readonly number[], everySeat: boolean): void {
    const p = this.profile;
    const spots = crewSeats(p, everySeat);
    if (!everySeat)
      spots.push({ x: p.seat.x, y: p.thwartY, z: p.seat.z, heading: 0, rowing: true });
    const missing = spots.filter((s) => !thwartsZ.some((tz) => Math.abs(tz - s.z) < 0.15));
    if (missing.length === 0) return;
    const geo = new BoxGeometry(0.6, 0.04, 0.26).toNonIndexed();
    geo.deleteAttribute('uv');
    const mat = new MeshStandardNodeMaterial({ color: THWART, roughness: 0.85 });
    const mesh = new InstancedMesh(geo, mat, missing.length);
    mesh.name = 'boat-benches';
    mesh.castShadow = false;
    missing.forEach((s, i) => {
      this.m.makeTranslation(s.x, p.thwartY - 0.02, -s.z);
      mesh.setMatrixAt(i, this.m);
    });
    mesh.instanceMatrix.needsUpdate = true;
    this.root.add(mesh);
    this.benches = mesh;
  }

  /** E-20: shows the lantern while it is lit. */
  setLantern(lit: boolean): void {
    this.lantern.visible = lit;
  }

  /** Poses the group and the oars. */
  update(pose: BoatPose, st: Pick<BoatSimState, 'holdLow' | 'effective' | 'stroke'> | null): void {
    const r = this.root;
    r.position.set(pose.x, pose.y, pose.z);
    r.rotation.set(pose.pitch, -pose.yaw, -pose.roll, 'YXZ');
    const rowing = st !== null && !st.holdLow && st.effective !== 'rest';
    const a = oarAngles(st?.stroke ?? 0, rowing, st?.holdLow ?? false);
    if (this.kitOars.length > 0) {
      for (let k = 0; k < this.kitOars.length; k++) this.poseKitOar(k, a);
      return;
    }
    let i = 0;
    for (const slot of this.slots) {
      const side = slot.side;
      this.v.set(slot.x, slot.y, slot.z);
      if (a.inboard) {
        // Shipped: along the gunwale, blade toward the bow.
        this.q.setFromAxisAngle(this.axisY, (side * Math.PI) / 2);
      } else {
        // Out over the side (starboard +x, port -x), swept fore and aft, blade dipped.
        this.q.setFromAxisAngle(this.axisY, side > 0 ? a.sweep : Math.PI - a.sweep);
        this.qa.setFromAxisAngle(this.axisZ, side > 0 ? a.lift : -a.lift);
        this.q.multiply(this.qa);
      }
      this.m.compose(this.v, this.q, this.one);
      this.oars.setMatrixAt(i++, this.m);
    }
    this.oars.instanceMatrix.needsUpdate = true;
  }

  private poseKitOar(k: number, a: { sweep: number; lift: number; inboard: boolean }): void {
    const side = this.kitSide[k]!;
    const oar = this.kitOars[k]!;
    if (a.inboard) {
      this.q.setFromAxisAngle(this.axisY, (side * Math.PI) / 2);
    } else {
      this.q.setFromAxisAngle(this.axisY, side > 0 ? a.sweep : Math.PI - a.sweep);
      this.qa.setFromAxisAngle(this.axisZ, side > 0 ? a.lift : -a.lift);
      this.q.multiply(this.qa);
    }
    oar.quaternion.copy(this.q);
  }

  dispose(): void {
    this.root.removeFromParent();
    this.lantern.traverse((o) => {
      const m = o as Mesh;
      if (m.isMesh) {
        m.geometry.dispose();
        (m.material as MeshBasicNodeMaterial).dispose();
      }
    });
    this.hull.geometry.dispose();
    (this.hull.material as MeshStandardNodeMaterial).dispose();
    this.oars.geometry.dispose();
    (this.oars.material as MeshStandardNodeMaterial).dispose();
    this.oars.dispose();
    if (this.benches) {
      this.benches.geometry.dispose();
      (this.benches.material as MeshStandardNodeMaterial).dispose();
      this.benches.dispose();
    }
  }
}

/** A hand lantern: a small hot core and a larger faint halo (additive-looking, depth-write off). */
export function lanternMesh(): Group {
  const g = new Group();
  const core = new Mesh(
    new SphereGeometry(0.09, 8, 6),
    new MeshBasicNodeMaterial({ color: 0xffd58a }),
  );
  const halo = new Mesh(
    new SphereGeometry(0.4, 8, 6),
    new MeshBasicNodeMaterial({
      color: 0xff9a3c,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    }),
  );
  core.castShadow = false;
  halo.castShadow = false;
  g.add(core, halo);
  g.name = 'boat-lantern';
  return g;
}

/** Interpolates two boat poses (yaw the short way). */
export function lerpPose(a: BoatPose, b: BoatPose, t: number, out: BoatPose): BoatPose {
  out.x = a.x + (b.x - a.x) * t;
  out.y = a.y + (b.y - a.y) * t;
  out.z = a.z + (b.z - a.z) * t;
  out.yaw = a.yaw + angleDiff(b.yaw, a.yaw) * t;
  out.pitch = a.pitch + (b.pitch - a.pitch) * t;
  out.roll = a.roll + (b.roll - a.roll) * t;
  return out;
}

/** Flat water until E-12: one opaque plane, no shadows received. */
export function waterPlane(width: number, depth: number, y: number, cx = 0, cz = 0): Mesh {
  const g = new PlaneGeometry(width, depth);
  g.rotateX(-Math.PI / 2);
  const mat = new MeshStandardNodeMaterial({ color: 0x1a2731, roughness: 0.14, metalness: 0 });
  const m = new Mesh(g, mat);
  m.position.set(cx, y, cz);
  m.name = 'water-plane';
  m.receiveShadow = false;
  return m;
}

/** A watch boat for tests: a small hull and a bow lantern (unlit sprite, no light). */
export function watchBoatMesh(profile: BoatProfile): Object3D {
  const g = new Group();
  const hull = new Mesh(
    hullGeometry(profile.length, profile.beam, profile.oarPairs),
    new MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.85, side: DoubleSide }),
  );
  g.add(hull);
  const lantern = new Mesh(
    new SphereGeometry(0.12, 8, 6),
    new MeshBasicNodeMaterial({ color: 0xffc46a }),
  );
  lantern.position.set(0, FREEBOARD + 0.5, -profile.length / 2 + 0.3);
  g.add(lantern);
  g.name = 'watch-boat';
  return g;
}
