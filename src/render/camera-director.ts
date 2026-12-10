/**
 * Camera override (E-25). The render camera belongs to whoever drives the player (the first-person
 * rig writes it every frame); a cutscene, a credits flyover or a debug shot claims it here instead
 * of overwriting it from a pre-render hook.
 *
 *   const claim = render.cameras.claim(() => poseAt(shots, t), { name: 'cutscene', blendOut: 0.4 });
 *   ...
 *   claim.release();              // the rig's pose eases back over `blendOut` seconds
 *
 * Rules. A claim gives a look-at pose each frame (`null` means "no shot right now": the claim eases
 * out and holds its last pose meanwhile). Claims stack: each blends the camera pose built by the
 * ones before it, so the last claim wins and a lower one shows again when it ends. The override is
 * applied at the start of the render frame, before the sky follow and the pre-render hooks (terrain
 * LOD, tree bands, dome), so everything that reads the camera sees the shot, and it is taken off
 * again after the draw, so the rig's own pose is never lost and step systems still see the
 * player's eye between frames.
 *
 * Hidden things. While a claim has any weight the first-person arms (children of the camera) and
 * whatever `hide` returns are moved to a layer the camera does not draw, and put back when the
 * claim has gone. Layers rather than `visible`: other drivers set `visible` on their own schedule.
 */
import {
  Matrix4,
  Quaternion,
  Vector3,
  type Mesh,
  type Object3D,
  type PerspectiveCamera,
} from 'three/webgpu';

/** One camera pose: eye, look-at point, and optional field of view (degrees) and roll (radians). */
export interface CameraShot {
  x: number;
  y: number;
  z: number;
  lx: number;
  ly: number;
  lz: number;
  fov?: number;
  roll?: number;
}

/** A pose for this frame, or null for "no shot right now". `dt` is real seconds since the last frame. */
export type ShotProvider = (dt: number) => CameraShot | null;

export interface ClaimOptions {
  name?: string;
  /** Seconds to ease from the rig's pose to the shot (0 = cut). */
  blendIn?: number;
  /** Seconds to ease back to the rig's pose on release (0 = cut). */
  blendOut?: number;
  /** Hide the first-person arms and anything else parented to the camera (default true). */
  hideViewModel?: boolean;
  /** Further objects to keep out of the shot (the player's body); called each frame. */
  hide?: () => Iterable<Object3D>;
}

export interface CameraClaim {
  readonly name: string;
  /** 0..1, how much of the shot is in the picture right now. */
  readonly weight: number;
  /** False once released and eased out. */
  readonly live: boolean;
  release(): void;
}

export interface DirectorState {
  claims: Array<{ name: string; weight: number; released: boolean; hasShot: boolean }>;
  active: boolean;
  framesApplied: number;
  hidden: number;
  /** Objects hanging on the camera at the last shot (the view model's roots). */
  cameraChildren: number;
  lastShot: { x: number; y: number; z: number; fov: number } | null;
}

/** The layer bit the shot's hidden objects move to (the main camera draws layer 0 only). */
export const OUT_OF_SHOT_LAYER = 1 << 6;

const smooth = (t: number): number => t * t * (3 - 2 * t);

class Claim implements CameraClaim {
  weight = 0;
  released = false;
  held: CameraShot | null = null;
  fresh = false;
  readonly moved = new Map<Object3D, number>();

  constructor(
    readonly name: string,
    readonly provider: ShotProvider,
    readonly options: Required<Pick<ClaimOptions, 'blendIn' | 'blendOut' | 'hideViewModel'>> &
      Pick<ClaimOptions, 'hide'>,
  ) {}

  get live(): boolean {
    return !(this.released && this.weight <= 0);
  }

  release(): void {
    this.released = true;
  }
}

const UP = new Vector3(0, 1, 0);
const AXIS_Z = new Vector3(0, 0, 1);

export class CameraDirector {
  private claims: Claim[] = [];
  private framesApplied = 0;
  private cameraChildren = 0;
  private applied = false;
  private readonly basePos = new Vector3();
  private readonly baseQuat = new Quaternion();
  private baseFov = 70;
  private readonly m = new Matrix4();
  private readonly eye = new Vector3();
  private readonly target = new Vector3();
  private readonly q = new Quaternion();
  private readonly qRoll = new Quaternion();
  private lastShot: { x: number; y: number; z: number; fov: number } | null = null;

  /** Takes the camera. The returned claim is released with `release()`. */
  claim(provider: ShotProvider, options: ClaimOptions = {}): CameraClaim {
    const claim = new Claim(options.name ?? `claim-${this.claims.length + 1}`, provider, {
      blendIn: Math.max(0, options.blendIn ?? 0),
      blendOut: Math.max(0, options.blendOut ?? 0),
      hideViewModel: options.hideViewModel !== false,
      hide: options.hide,
    });
    this.claims.push(claim);
    return claim;
  }

  /** True while any claim has weight (the picture is not the rig's own). */
  get active(): boolean {
    return this.claims.some((c) => c.weight > 0);
  }

  get claimCount(): number {
    return this.claims.length;
  }

  /** Releases every claim at once and drops them without easing (device loss, mission unload). */
  clear(): void {
    for (const c of this.claims) this.putBack(c);
    this.claims = [];
  }

  /**
   * Builds this frame's pose into `camera`. Returns true if the camera was changed (then
   * `restore` must follow the draw). `dt` is real seconds.
   */
  apply(camera: PerspectiveCamera, dt: number): boolean {
    this.applied = false;
    if (this.claims.length === 0) return false;
    this.basePos.copy(camera.position);
    this.baseQuat.copy(camera.quaternion);
    this.baseFov = camera.fov;
    let changed = false;
    let fov = camera.fov;
    for (const c of this.claims) {
      const shot = c.released ? null : c.provider(dt);
      c.fresh = shot !== null;
      if (shot) c.held = shot;
      const rising = shot !== null;
      const seconds = rising ? c.options.blendIn : c.options.blendOut;
      if (rising) c.weight = seconds > 0 ? Math.min(1, c.weight + dt / seconds) : 1;
      else c.weight = seconds > 0 ? Math.max(0, c.weight - dt / seconds) : 0;
      if (c.weight <= 0) continue;
      const pose = c.held;
      if (!pose) continue;
      const k = smooth(c.weight);
      this.eye.set(pose.x, pose.y, pose.z);
      this.target.set(pose.lx, pose.ly, pose.lz);
      this.m.lookAt(this.eye, this.target, UP);
      this.q.setFromRotationMatrix(this.m);
      if (pose.roll) this.q.multiply(this.qRoll.setFromAxisAngle(AXIS_Z, pose.roll));
      camera.position.lerp(this.eye, k);
      camera.quaternion.slerp(this.q, k);
      if (pose.fov !== undefined) fov += (pose.fov - fov) * k;
      this.hideFor(c, camera);
      changed = true;
    }
    // Drop claims that are over, giving their objects back.
    if (this.claims.some((c) => !c.live)) {
      for (const c of this.claims) if (!c.live) this.putBack(c);
      this.claims = this.claims.filter((c) => c.live);
    }
    if (!changed) return false;
    if (Math.abs(fov - camera.fov) > 1e-6) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld(true);
    this.applied = true;
    this.framesApplied++;
    this.lastShot = { x: camera.position.x, y: camera.position.y, z: camera.position.z, fov };
    return true;
  }

  /** Puts the rig's pose back after the draw. Safe to call every frame. */
  restore(camera: PerspectiveCamera): void {
    if (!this.applied) return;
    this.applied = false;
    camera.position.copy(this.basePos);
    camera.quaternion.copy(this.baseQuat);
    if (Math.abs(camera.fov - this.baseFov) > 1e-6) {
      camera.fov = this.baseFov;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld(true);
  }

  private hideFor(c: Claim, camera: PerspectiveCamera): void {
    this.cameraChildren = camera.children.length;
    const out = (root: Object3D): void => {
      root.traverse((o) => {
        if (!(o as Mesh).isMesh || c.moved.has(o)) return;
        c.moved.set(o, o.layers.mask);
        o.layers.mask = OUT_OF_SHOT_LAYER;
      });
    };
    if (c.options.hideViewModel) for (const child of camera.children) out(child);
    if (c.options.hide) for (const o of c.options.hide()) out(o);
  }

  private putBack(c: Claim): void {
    for (const [o, mask] of c.moved) o.layers.mask = mask;
    c.moved.clear();
  }

  /**
   * A test shot: orbits the camera's own position at `radius` for `seconds`, looking at the eye
   * the rig had when it started (debug panel, tests). Returns the claim.
   */
  orbit(seconds = 6, radius = 8, options: ClaimOptions = {}): CameraClaim {
    let t = 0;
    let centre: Vector3 | null = null;
    const claim = this.claim(
      (dt) => {
        centre ??= this.basePos.clone();
        t += dt;
        if (t >= seconds) {
          claim.release();
          return null;
        }
        const a = (t / seconds) * Math.PI * 2;
        return {
          x: centre.x + Math.sin(a) * radius,
          y: centre.y + 3,
          z: centre.z + Math.cos(a) * radius,
          lx: centre.x,
          ly: centre.y,
          lz: centre.z,
        };
      },
      { name: 'orbit', blendIn: 0.5, blendOut: 0.5, ...options },
    );
    return claim;
  }

  state(): DirectorState {
    let hidden = 0;
    for (const c of this.claims) hidden += c.moved.size;
    return {
      claims: this.claims.map((c) => ({
        name: c.name,
        weight: Math.round(c.weight * 1000) / 1000,
        released: c.released,
        hasShot: c.fresh,
      })),
      active: this.active,
      framesApplied: this.framesApplied,
      hidden,
      cameraChildren: this.cameraChildren,
      lastShot: this.lastShot,
    };
  }
}
