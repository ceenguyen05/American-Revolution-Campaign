/**
 * The rider's sabre in first person (E-34): a forearm and a curved blade on the camera, one
 * draw, shown while the player is in the saddle. It rests low at the right with the point up,
 * rises and draws back over the wind-up, sweeps across to the left on the cut and comes back
 * over the recovery, on the same clock as the swing (`Sabre.stroke`), so the blow reads before
 * the camera kick does. Placeholder art in the sense of the musket's box view: no bones, no
 * textures; art's arm clips replace it when they exist. Lazy (the horse chunk only).
 */
import {
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardNodeMaterial,
  SphereGeometry,
  type BufferGeometry,
  type PerspectiveCamera,
  type Scene,
} from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint } from '../boat/boat-view';

/** A pose of the grip in camera space: position (m) and rotation (rad): pitch + raises the point, yaw + swings it left. */
export interface SabrePose {
  x: number;
  y: number;
  z: number;
  pitch: number;
  yaw: number;
  roll: number;
}

const REST: SabrePose = { x: 0.3, y: -0.3, z: -0.5, pitch: 0.55, yaw: 0.12, roll: -0.25 };
const RAISED: SabrePose = { x: 0.4, y: -0.04, z: -0.32, pitch: 1.15, yaw: -0.65, roll: -0.7 };
const CUT: SabrePose = { x: -0.12, y: -0.24, z: -0.56, pitch: -0.15, yaw: 0.95, roll: 0.45 };
/** The wind-up spends this much of itself rising, then snaps across. */
const RISE_SHARE = 0.7;

const ease = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

function mix(a: SabrePose, b: SabrePose, t: number, out: SabrePose): SabrePose {
  out.x = a.x + (b.x - a.x) * t;
  out.y = a.y + (b.y - a.y) * t;
  out.z = a.z + (b.z - a.z) * t;
  out.pitch = a.pitch + (b.pitch - a.pitch) * t;
  out.yaw = a.yaw + (b.yaw - a.yaw) * t;
  out.roll = a.roll + (b.roll - a.roll) * t;
  return out;
}

/** The first share of the rise spent dipping the hand down and in (the draw-back before the lift). */
const DIP_SHARE = 0.3;
/** How far the dip takes the hand, and how far the lunge pushes it on the cut. */
const DIP = { y: -0.05, z: 0.05, pitch: -0.14 };
const LUNGE_Z = -0.07;
/** The follow-through carries the blade past the cut, then settles: share of the recovery, size. */
const FOLLOW_SHARE = 0.32;
const FOLLOW = { yaw: 0.22, pitch: -0.14, roll: 0.18 };

/** Slow start, fast finish: the blade gathers speed through the cut. */
const accelerate = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c;
};

/**
 * The grip pose at `progress` (0..1 through the swing, 0 = idle) when the blow lands at `strikeAt`
 * (the share of the swing spent winding up). Rest, a small dip and draw-back, rise, an accelerating
 * cut with a lunge into it, a follow-through past the cut, recover. The keyframes (rest, raised at
 * the end of the rise, cut at the blow) are the same as before; the extra motion is zero at each
 * of them, so the swing stays continuous.
 */
export function sabrePose(progress: number, strikeAt: number, out: SabrePose): SabrePose {
  if (!(progress > 0)) return mix(REST, REST, 0, out);
  const sa = Math.min(0.95, Math.max(0.05, strikeAt));
  const riseEnd = sa * RISE_SHARE;
  if (progress < riseEnd) {
    const u = progress / riseEnd;
    mix(REST, RAISED, ease(u), out);
    const dip = Math.sin(Math.PI * Math.min(1, u / DIP_SHARE)) * (u < DIP_SHARE ? 1 : 0);
    out.y += DIP.y * dip;
    out.z += DIP.z * dip;
    out.pitch += DIP.pitch * dip;
    return out;
  }
  if (progress < sa) {
    const t = (progress - riseEnd) / (sa - riseEnd);
    mix(RAISED, CUT, accelerate(t), out);
    // The hand drives forward as the blade comes round (zero at the top, full at the blow).
    out.z += LUNGE_Z * t * t;
    return out;
  }
  const r = (progress - sa) / (1 - sa);
  mix(CUT, REST, ease(r), out);
  const follow = Math.sin(Math.PI * Math.min(1, r / FOLLOW_SHARE)) * (r < FOLLOW_SHARE ? 1 : 0);
  out.yaw += FOLLOW.yaw * follow;
  out.pitch += FOLLOW.pitch * follow;
  out.roll += FOLLOW.roll * follow;
  // The lunge eases out over the same stretch rather than snapping back at the blow.
  out.z += LUNGE_Z * (1 - ease(r / FOLLOW_SHARE));
  return out;
}

const STEEL = 0xb9bec6;
const BRASS = 0x9c7d3c;
const LEATHER = 0x2b1b11;
const SLEEVE = 0x3a4150;
const SKIN = 0xc79a78;

/** Hilt, curved blade (three segments), sleeve and fist, grip at the origin, point toward -z. */
export function sabreGeometry(): BufferGeometry {
  const part = (
    g: BufferGeometry,
    x: number,
    y: number,
    z: number,
    hex: number,
  ): BufferGeometry => {
    const out = g.index ? g.toNonIndexed() : g;
    out.deleteAttribute('uv');
    out.translate(x, y, z);
    paint(out, hex);
    return out;
  };
  const blade = (len: number, z: number, y: number, tilt: number): BufferGeometry => {
    const g = new BoxGeometry(0.032, 0.007, len).toNonIndexed();
    g.rotateX(tilt);
    return part(g, 0, y, z, STEEL);
  };
  const parts = [
    part(new BoxGeometry(0.03, 0.034, 0.11), 0, 0, 0.01, LEATHER),
    part(new BoxGeometry(0.1, 0.014, 0.02), 0, 0.005, -0.06, BRASS),
    part(new BoxGeometry(0.014, 0.05, 0.02), 0, -0.03, -0.06, BRASS),
    blade(0.3, -0.21, 0, 0),
    blade(0.3, -0.5, -0.004, -0.03),
    blade(0.2, -0.74, -0.017, -0.09),
    part(new SphereGeometry(0.045, 6, 4), 0, 0, 0.02, SKIN),
    part(new BoxGeometry(0.1, 0.1, 0.42), 0, -0.02, 0.33, SLEEVE),
  ];
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error('sabre geometry merge failed');
  return merged;
}

export class SabreViewModel {
  readonly root = new Group();
  private readonly mesh: Mesh;
  private readonly pose: SabrePose = { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0 };
  private clock = 0;

  constructor(camera: PerspectiveCamera, scene: Scene) {
    if (!camera.parent) scene.add(camera);
    this.mesh = new Mesh(
      sabreGeometry(),
      new MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2 }),
    );
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.frustumCulled = false;
    this.mesh.name = 'sabre-view';
    this.root.add(this.mesh);
    this.root.visible = false;
    this.root.name = 'sabre-view-root';
    camera.add(this.root);
  }

  get visible(): boolean {
    return this.root.visible;
  }

  /** Poses the sabre for this frame; `shown` false hides it (afoot, a cutscene camera, a dead horse). */
  update(shown: boolean, progress: number, strikeAt: number, dt: number, gaitSpeed: number): void {
    this.root.visible = shown;
    if (!shown) return;
    this.clock += dt;
    const p = sabrePose(progress, strikeAt, this.pose);
    // At rest the blade rides with the horse: a slow sway that grows with the pace.
    const sway = progress > 0 ? 0 : Math.min(1, gaitSpeed / 8);
    const t = this.clock;
    this.mesh.position.set(
      p.x + sway * 0.006 * Math.sin(t * 7.5),
      p.y + sway * 0.012 * Math.sin(t * 11),
      p.z,
    );
    this.mesh.rotation.set(
      p.pitch + sway * 0.03 * Math.sin(t * 9),
      p.yaw,
      p.roll + sway * 0.02 * Math.sin(t * 6.3),
      'YXZ',
    );
  }

  dispose(): void {
    this.root.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshStandardNodeMaterial).dispose();
  }
}
