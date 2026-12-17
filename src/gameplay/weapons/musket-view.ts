/**
 * Placeholder first-person musket and its effects (E-07): a box-and-cylinder musket on
 * the camera, a muzzle flash sprite and light, a pan flash sprite, and the smoke puffs as
 * one instanced sprite draw. No art assets; ART replaces the mesh later and keeps the
 * pose hooks (aim blend, reload stage and progress, cock).
 *
 * Draw cost: 4 view-model meshes (no shadows), 2 flash sprites (only while flashing),
 * 1 smoke draw for every puff (in the particle layer on Low, E-12a). The flash light is added before the first shader compile
 * and only changes intensity, so firing never recompiles materials.
 */
import {
  BoxGeometry,
  CylinderGeometry,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  Mesh,
  MeshStandardNodeMaterial,
  type Object3D,
  type PerspectiveCamera,
  PointLight,
  Vector3,
  type Scene,
  Sprite,
  SpriteNodeMaterial,
  AdditiveBlending,
  AddEquation,
  CustomBlending,
  OneMinusSrcAlphaFactor,
  SrcAlphaFactor,
  OneFactor,
  type TextureNode,
  type UniformNode,
} from 'three/webgpu';
import {
  cameraFar,
  cameraNear,
  color,
  float,
  instancedBufferAttribute,
  mix,
  perspectiveDepthToViewZ,
  positionView,
  screenUV,
  uniform,
  uv,
  vec2,
} from 'three/tsl';
import { StrikeField, StrikeView } from './ball-strikes';
import type { ReloadStageId } from './musket-tuning';
import type { FpFrameInput } from './fp/fp-driver';
import type { SmokeField } from './smoke';
import { blobShapes, smokeLookFor, type BlobShape, type SmokeLook } from './smoke-look';

export interface MusketViewPose {
  /** 0 lowered .. 1 at the shoulder. */
  aim: number;
  stage: ReloadStageId | null;
  /** 0..1 within the current stage. */
  stageProgress: number;
  cock: 'down' | 'half' | 'full';
  /** Horizontal speed (sway), m/s. */
  speed: number;
  /**
   * E-19: the butt stroke, 0..1 through wind-up and recovery (0 or absent: none), and the
   * wind-up's share of it (the blow lands at that point).
   */
  melee?: number;
  meleeStrikeAt?: number;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const ease = (t: number): number => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Hip, aim and reload poses in camera space (x right, y up, -z forward), metres/radians. */
const HIP = { x: 0.2, y: -0.24, z: -0.42, pitch: 0.06, yaw: 0.1, roll: -0.12 };
const AIM = { x: 0.045, y: -0.1, z: -0.3, pitch: 0.015, yaw: -0.02, roll: 0 };
const LOAD = { x: 0.06, y: -0.36, z: -0.5, pitch: 1.05, yaw: 0.15, roll: -0.3 };
const PRIME = { x: 0.12, y: -0.3, z: -0.38, pitch: 0.12, yaw: 0.5, roll: -0.5 };
/**
 * E-19 butt stroke (placeholder until art's first-person clip): drawn back with the muzzle
 * over the right shoulder, then the butt driven forward and down at the blow.
 */
const BUTT_BACK = { x: 0.18, y: -0.05, z: -0.1, pitch: 2.0, yaw: 0.35, roll: 0.4 };
const BUTT_BLOW = { x: 0.04, y: -0.12, z: -0.5, pitch: 2.5, yaw: -0.1, roll: 0.1 };

type Pose6 = { x: number; y: number; z: number; pitch: number; yaw: number; roll: number };
const BUTT_POSE: Pose6 = { ...BUTT_BACK };

/**
 * E-19: the view-model pose `base` blends to through a butt stroke at swing progress `p`
 * (0..1), the blow landing at `strikeAt`: drawn back over the first 70 percent of the
 * wind-up, driven forward over the rest, held a moment, then eased back to guard. Returns
 * the blend weight and the target pose (shared object).
 */
export function buttPose(p: number, strikeAt: number): { k: number; pose: Pose6 } {
  const out = BUTT_POSE;
  const at = Math.min(0.95, Math.max(0.05, strikeAt));
  const back = at * 0.7;
  let from: Pose6 = BUTT_BACK;
  let to: Pose6 = BUTT_BACK;
  let f = 1;
  let k = 1;
  if (p <= 0 || p >= 1) {
    k = 0;
  } else if (p < back) {
    k = ease(p / back);
  } else if (p < at) {
    to = BUTT_BLOW;
    f = ease((p - back) / (at - back));
  } else {
    from = BUTT_BLOW;
    to = BUTT_BLOW;
    // Held for the first fifth of the recovery, then back to guard.
    const r = (p - at) / (1 - at);
    k = r < 0.2 ? 1 : 1 - ease((r - 0.2) / 0.8);
  }
  out.x = lerp(from.x, to.x, f);
  out.y = lerp(from.y, to.y, f);
  out.z = lerp(from.z, to.z, f);
  out.pitch = lerp(from.pitch, to.pitch, f);
  out.yaw = lerp(from.yaw, to.yaw, f);
  out.roll = lerp(from.roll, to.roll, f);
  return { k, pose: out };
}

export class MusketView {
  readonly root = new Group();
  private readonly gun = new Group();
  private readonly rammer: Mesh;
  private readonly cockMesh: Mesh;
  private readonly flash: Sprite;
  private readonly panFlash: Sprite;
  readonly light: PointLight;
  /** Where the flash light belongs: a point on the gun, or on the first-person muzzle mount. */
  private lightAnchor: Object3D;
  private readonly lightOffset = new Vector3();
  private readonly camera: PerspectiveCamera;
  private flashT = 0;
  /** Test hook (`musket.holdFlash`): keeps the muzzle flash lit so a slow headless frame can show it. */
  holdFlash = false;
  private panT = 0;
  private swayPhase = 0;
  private kickBack = 0;
  /** Frames left with the flash sprites drawn (tiny) so their shader compiles at load. */
  private warm = 3;
  private readonly barrel: number;

  constructor(
    camera: PerspectiveCamera,
    scene: Scene,
    options: { barrel: number; light: boolean },
  ) {
    this.barrel = options.barrel;
    if (!camera.parent) scene.add(camera);
    camera.add(this.root);
    this.root.add(this.gun);

    const wood = new MeshStandardNodeMaterial({ color: 0x5a3a22, roughness: 0.7 });
    const iron = new MeshStandardNodeMaterial({ color: 0x2c2c2e, roughness: 0.45, metalness: 0.8 });
    const L = options.barrel;
    // Gun local frame: muzzle toward -z, the butt at +z, origin at the lock.
    const stock = new Mesh(new BoxGeometry(0.045, 0.07, L * 0.95), wood);
    stock.position.set(0, -0.025, -L * 0.25);
    const butt = new Mesh(new BoxGeometry(0.05, 0.13, 0.36), wood);
    butt.position.set(0, -0.06, 0.32);
    butt.rotation.x = 0.12;
    const barrelMesh = new Mesh(new CylinderGeometry(0.011, 0.013, L, 10, 1, false), iron);
    barrelMesh.rotation.x = Math.PI / 2;
    barrelMesh.position.set(0, 0.012, -L / 2 + 0.05);
    this.rammer = new Mesh(new CylinderGeometry(0.004, 0.004, L * 0.95, 6, 1, false), iron);
    this.rammer.rotation.x = Math.PI / 2;
    this.rammer.position.set(0, -0.012, -L / 2 + 0.02);
    this.cockMesh = new Mesh(new BoxGeometry(0.012, 0.035, 0.03), iron);
    this.cockMesh.position.set(0.026, 0.02, 0.02);
    // One merged-ish set: 4 draws (stock+butt share material but stay separate for clarity).
    this.gun.add(stock, butt, barrelMesh, this.rammer);
    stock.add(this.cockMesh);
    this.cockMesh.position.set(0.026, 0.045, L * 0.25 + 0.02);
    for (const m of [stock, butt, barrelMesh, this.rammer, this.cockMesh]) {
      m.castShadow = false;
      m.receiveShadow = false;
      m.frustumCulled = false;
    }

    const flashMat = new SpriteNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    const fp = uv().sub(0.5).mul(2);
    const r = fp.length();
    const core = float(1).sub(r).clamp(0, 1).pow(2);
    // Art pass: a bright white-yellow core with orange falloff and four short, uneven streaks (the burst of a
    // priming and main charge), still one cheap sprite.
    const streakH = float(1)
      .sub(fp.y.abs().mul(9))
      .clamp(0, 1)
      .pow(2)
      .mul(float(1).sub(fp.x.abs()).clamp(0, 1))
      .mul(fp.x.mul(3.1).sin().mul(0.25).add(0.75));
    const streakV = float(1)
      .sub(fp.x.abs().mul(9))
      .clamp(0, 1)
      .pow(2)
      .mul(float(1).sub(fp.y.abs()).clamp(0, 1))
      .mul(fp.y.mul(2.3).sin().mul(0.25).add(0.7));
    const burst = core.add(streakH.add(streakV).mul(0.55)).clamp(0, 1);
    flashMat.colorNode = mix(color(1.0, 0.5, 0.16), color(1.0, 0.95, 0.72), core).mul(burst.mul(3));
    flashMat.opacityNode = burst;
    this.flash = new Sprite(flashMat);
    this.flash.scale.set(0.45, 0.45, 1);
    this.flash.position.set(0, 0.012, -L + 0.02);
    this.panFlash = new Sprite(flashMat);
    this.panFlash.scale.set(0.12, 0.12, 1);
    this.panFlash.position.set(0.035, 0.035, 0.0);
    this.gun.add(this.flash, this.panFlash);

    this.light = new PointLight(0xffb060, 0, 14, 2);
    this.light.castShadow = false;
    this.light.visible = options.light;
    // On the camera itself, never under the gun: the gun is hidden when stowed, unarmed or
    // replaced by the arms, and a light that leaves the scene's light list rebuilds the shader
    // of every lit material (a stall of many seconds on Medium and High).
    camera.add(this.light);
    this.camera = camera;
    this.lightAnchor = this.gun;
    this.lightOffset.set(0, 0.02, -L - 0.1);
    this.light.position.copy(this.lightOffset);
  }

  /**
   * E-23: the first-person gun carries the flashes. Moves the muzzle flash, the pan flash and
   * the flash light onto the gun's mounts (null puts them back on the placeholder). The
   * sprites ignore depth so a wall right in front of the muzzle does not hide them.
   */
  adoptFlash(mounts: { muzzle: Object3D; pan: Object3D } | null): void {
    const L = this.barrel;
    if (mounts) {
      mounts.muzzle.add(this.flash);
      mounts.pan.add(this.panFlash);
      this.flash.position.set(0, 0, 0.02);
      this.lightAnchor = mounts.muzzle;
      this.lightOffset.set(0, 0.02, 0.1);
      this.panFlash.position.set(0, 0.03, 0);
    } else {
      this.gun.add(this.flash, this.panFlash);
      this.flash.position.set(0, 0.012, -L + 0.02);
      this.panFlash.position.set(0.035, 0.035, 0.0);
      this.lightAnchor = this.gun;
      this.lightOffset.set(0, 0.02, -L - 0.1);
    }
    for (const s of [this.flash, this.panFlash]) {
      s.material.depthTest = !mounts;
      s.renderOrder = mounts ? 20 : 0;
    }
  }

  /** Muzzle flash, light and recoil shove. */
  fireFlash(): void {
    this.flashT = 0.06;
    this.kickBack = 1;
  }

  panFlashNow(): void {
    this.panT = 0.08;
  }

  /** Per rendered frame. `dt` real seconds (flash timing), `simDt` sim seconds (sway). */
  update(pose: MusketViewPose, dt: number, simDt: number): void {
    // Base pose: hip -> aim by the raise blend; reload overrides with its stage pose.
    const a = ease(clamp01(pose.aim));
    let x = lerp(HIP.x, AIM.x, a);
    let y = lerp(HIP.y, AIM.y, a);
    let z = lerp(HIP.z, AIM.z, a);
    let pitch = lerp(HIP.pitch, AIM.pitch, a);
    let yaw = lerp(HIP.yaw, AIM.yaw, a);
    let roll = lerp(HIP.roll, AIM.roll, a);
    let rammerOut = 0;
    if (pose.stage) {
      const p = clamp01(pose.stageProgress);
      const target =
        pose.stage === 'half-cock' ||
        pose.stage === 'handle-cartridge' ||
        pose.stage === 'prime' ||
        pose.stage === 'shut-pan' ||
        pose.stage === 'check-flint' ||
        pose.stage === 'pick-vent' ||
        pose.stage === 'change-flint'
          ? PRIME
          : LOAD;
      // Ease into the stage pose over the first 30 percent of a stage that changes pose.
      const k = pose.stage === 'half-cock' || pose.stage === 'cast-about' ? ease(p) : 1;
      x = lerp(x, target.x, k);
      y = lerp(y, target.y, k);
      z = lerp(z, target.z, k);
      pitch = lerp(pitch, target.pitch, k);
      yaw = lerp(yaw, target.yaw, k);
      roll = lerp(roll, target.roll, k);
      if (pose.stage === 'draw-rammer') rammerOut = ease(p);
      else if (pose.stage === 'ram') rammerOut = 1 - 0.5 * (0.5 + 0.5 * Math.cos(p * Math.PI * 6));
      else if (pose.stage === 'return-rammer') rammerOut = 1 - ease(p);
    }
    // E-19: the butt stroke overrides the rest.
    if (pose.melee && pose.melee > 0) {
      const { k, pose: b } = buttPose(pose.melee, pose.meleeStrikeAt ?? 0.375);
      x = lerp(x, b.x, k);
      y = lerp(y, b.y, k);
      z = lerp(z, b.z, k);
      pitch = lerp(pitch, b.pitch, k);
      yaw = lerp(yaw, b.yaw, k);
      roll = lerp(roll, b.roll, k);
      rammerOut = 0;
    }
    // Sway with movement, less when raised.
    this.swayPhase += simDt * (2 + pose.speed * 2.2);
    const sway = Math.min(1, pose.speed / 4) * (1 - a * 0.7);
    x += Math.sin(this.swayPhase) * 0.008 * sway;
    y += Math.abs(Math.cos(this.swayPhase)) * 0.01 * sway;
    // Recoil: shove back and up, spring out over about 0.25 s.
    this.kickBack = Math.max(0, this.kickBack - dt * 4);
    const kb = this.kickBack * this.kickBack;
    z += kb * 0.09;
    pitch += kb * 0.18;

    this.gun.position.set(x, y, z);
    this.gun.rotation.set(pitch, yaw, roll, 'YXZ');
    // The rammer slides out of the pipes toward the muzzle (and beyond when drawn).
    this.rammer.position.z = -this.barrel / 2 + 0.02 - rammerOut * this.barrel * 0.9;
    this.cockMesh.rotation.x = pose.cock === 'full' ? -0.7 : pose.cock === 'half' ? -0.35 : 0;

    this.flashT = this.holdFlash ? 0.06 : Math.max(0, this.flashT - dt);
    this.panT = Math.max(0, this.panT - dt);
    if (this.warm > 0) {
      this.warm--;
      this.flash.visible = this.panFlash.visible = true;
      this.flash.scale.setScalar(this.warm > 0 ? 1e-4 : 0.45);
      this.panFlash.scale.setScalar(this.warm > 0 ? 1e-4 : 0.12);
      if (this.warm === 0) this.flash.visible = this.panFlash.visible = false;
    } else {
      this.flash.visible = this.flashT > 0;
      this.panFlash.visible = this.panT > 0;
    }
    const f = this.flashT / 0.06;
    this.light.intensity = this.light.visible ? 60 * f * f + 6 * (this.panT / 0.08) : 0;
    if (this.light.intensity > 0) this.placeLight();
  }

  /** Puts the camera-held light at its anchor on the gun. */
  private placeLight(): void {
    this.lightAnchor.updateWorldMatrix(true, false);
    this.light.position.copy(this.lightOffset).applyMatrix4(this.lightAnchor.matrixWorld);
    this.camera.worldToLocal(this.light.position);
  }

  dispose(): void {
    this.root.removeFromParent();
    this.light.removeFromParent();
  }
}

/** Where smoke can be drawn: the scene pass, or the renderer's reduced-resolution layer. */
export interface SmokeTarget {
  scene: Scene;
  /** The particle layer (render-system.ts `particles`), or null when the preset has none. */
  particles?: Scene | null;
  /** The scene pass depth as the particle layer sees it (`particleDepth`). */
  particleDepth?: TextureNode | null;
}

interface SmokeAttributes {
  offsets: InstancedBufferAttribute;
  sizes: InstancedBufferAttribute;
  alphas: InstancedBufferAttribute;
  rotations: InstancedBufferAttribute;
}

/** Soft distance over which smoke fades into the ground and walls (particle layer), m. */
const SOFT_EDGE_M = 1.2;

/** A pan flash puff: one small centred blob (the E-07 look on every preset). */
const PAN_SHAPE: BlobShape = { spread: 0, lift: 0, width: 2.1, alpha: 0.75 };

/**
 * The smoke blob material. With `depth` it is the particle-layer variant: that layer has no
 * depth buffer, so it fades against the sampled scene depth itself (occlusion and soft
 * edges), and it blends colour premultiplied and coverage into alpha (pipeline.ts
 * composites `scene * (1 - a) + rgb`).
 */
function smokeMaterial(
  a: SmokeAttributes,
  cut: UniformNode<'float', number>,
  depth: TextureNode | null,
): SpriteNodeMaterial {
  const mat = new SpriteNodeMaterial({ transparent: true, depthWrite: false });
  mat.positionNode = instancedBufferAttribute(a.offsets);
  const size = instancedBufferAttribute<'float'>(a.sizes);
  mat.scaleNode = vec2(size, size);
  mat.rotationNode = instancedBufferAttribute(a.rotations);
  const p = uv().sub(0.5).mul(2);
  // Art pass: the blob's coordinates are warped twice (large and small swirl) so the outline billows and no two
  // puffs look alike (the sprite rotation is per puff); density thins and thickens inside, the underside is
  // darker and the core is greyer than the edge. Still a handful of ALU ops per fragment (Low draws one blob).
  const warp = vec2(
    p.y.mul(4.3).add(1.7).sin().mul(0.13).add(p.y.mul(9.1).sin().mul(0.05)),
    p.x.mul(3.7).add(0.6).sin().mul(0.13).add(p.x.mul(8.3).add(2.0).sin().mul(0.05)),
  );
  const q = p.add(warp);
  const r = q.length();
  // Fade by the unwarped radius as well: the warp can pull the shape past the sprite quad, and a puff
  // must reach zero alpha at the quad edge or a near puff shows a straight edge.
  const soft = float(1).sub(r.max(p.length())).clamp(0, 1).pow(1.35);
  const billow = q.x.mul(6.3).sin().mul(q.y.mul(5.1).add(1.0).sin()).mul(0.18).add(0.82);
  const shade = float(0.7).add(uv().y.mul(0.2)).add(float(1).sub(r).clamp(0, 1).mul(-0.08));
  mat.colorNode = mix(
    color(0.9, 0.89, 0.86),
    color(0.72, 0.72, 0.72),
    float(1).sub(r).clamp(0, 1),
  ).mul(shade);
  let opacity = soft.mul(billow).mul(instancedBufferAttribute<'float'>(a.alphas));
  if (depth) {
    const sceneZ = perspectiveDepthToViewZ(depth.sample(screenUV).x, cameraNear, cameraFar);
    opacity = opacity.mul(positionView.z.sub(sceneZ).div(SOFT_EDGE_M).clamp(0, 1));
    mat.depthTest = false;
    mat.blending = CustomBlending;
    mat.blendEquation = AddEquation;
    mat.blendSrc = SrcAlphaFactor;
    mat.blendDst = OneMinusSrcAlphaFactor;
    mat.blendSrcAlpha = OneFactor;
    mat.blendDstAlpha = OneMinusSrcAlphaFactor;
  }
  mat.opacityNode = opacity;
  // The faint rim and the quad corners are discarded (saves blending on fill-bound GPUs).
  mat.alphaTestNode = cut;
  return mat;
}

/**
 * All smoke puffs in one instanced sprite draw. The look (blobs per puff, size, cut-off,
 * distance, particle layer) comes from the preset (smoke-look.ts) and can be edited live;
 * the field itself is never touched here, so NPC sight lines do not depend on it.
 */
export class SmokeView {
  readonly sprite: Sprite;
  readonly look: SmokeLook;
  private readonly attrs: SmokeAttributes;
  private readonly max: number;
  private readonly cut = uniform(0);
  private readonly mainMat: SpriteNodeMaterial;
  private layerMat: SpriteNodeMaterial | null = null;
  private inLayer = false;

  constructor(
    private readonly target: SmokeTarget,
    private readonly field: SmokeField,
    look: SmokeLook = smokeLookFor('high'),
    private readonly camera: { position: { x: number; y: number; z: number } } | null = null,
  ) {
    this.look = look;
    this.max = field.tuning.maxPuffs * 3;
    const mk = (size: number): InstancedBufferAttribute => {
      const a = new InstancedBufferAttribute(new Float32Array(this.max * size), size);
      a.setUsage(DynamicDrawUsage);
      return a;
    };
    this.attrs = { offsets: mk(3), sizes: mk(1), alphas: mk(1), rotations: mk(1) };
    this.mainMat = smokeMaterial(this.attrs, this.cut, null);
    this.sprite = new Sprite(this.mainMat);
    // One transparent blob until the first update, so the shader compiles with the scene.
    this.sprite.count = 1;
    this.sprite.frustumCulled = false;
    this.sprite.renderOrder = 10;
    this.sprite.name = 'musket-smoke';
    target.scene.add(this.sprite);
    this.place();
  }

  /** True while the smoke draws into the reduced-resolution particle layer. */
  get lowRes(): boolean {
    return this.inLayer;
  }

  /** Puts the sprite in the scene pass or the particle layer, as the look asks. */
  private place(): void {
    const t = this.target;
    const want = this.look.lowRes && !!t.particles && !!t.particleDepth;
    if (want === this.inLayer) return;
    if (want && t.particles && t.particleDepth) {
      this.layerMat ??= smokeMaterial(this.attrs, this.cut, t.particleDepth);
      this.sprite.material = this.layerMat;
      t.particles.add(this.sprite);
    } else {
      this.sprite.material = this.mainMat;
      t.scene.add(this.sprite);
    }
    this.inLayer = want;
  }

  /** Copies the field into the instance buffers (per rendered frame). */
  update(): number {
    this.place();
    const f = this.field;
    const look = this.look;
    this.cut.value = look.alphaCut;
    const o = this.attrs.offsets.array as Float32Array;
    const s = this.attrs.sizes.array as Float32Array;
    const al = this.attrs.alphas.array as Float32Array;
    const ro = this.attrs.rotations.array as Float32Array;
    const shapes = blobShapes(look.blobs);
    const cam = this.camera?.position ?? null;
    const far2 = look.maxDistance * look.maxDistance;
    let n = 0;
    if (look.visible) {
      for (const p of f.puffs) {
        if (cam) {
          const dx = p.x - cam.x;
          const dy = p.y - cam.y;
          const dz = p.z - cam.z;
          if (dx * dx + dy * dy + dz * dz > far2) continue;
        }
        const r = f.radius(p);
        const op = f.opacity(p);
        const count = p.kind === 'pan' ? 1 : shapes.length;
        for (let b = 0; b < count && n < this.max; b++) {
          const shape = p.kind === 'pan' ? PAN_SHAPE : (shapes[b] as BlobShape);
          // Blobs spread around the centre with fixed per-puff offsets.
          const ang = p.seed * 6.283 + b * 2.094;
          const spread = shape.spread * r;
          o[n * 3] = p.x + Math.cos(ang) * spread;
          o[n * 3 + 1] = p.y + shape.lift * r;
          o[n * 3 + 2] = p.z + Math.sin(ang) * spread;
          s[n] = r * shape.width * look.size;
          al[n] = Math.min(1, op * shape.alpha * look.alpha);
          ro[n] = ang + p.age * 0.05 * (b - 1);
          n++;
        }
      }
    }
    this.sprite.count = n;
    this.sprite.visible = n > 0;
    if (n > 0) {
      this.attrs.offsets.needsUpdate = true;
      this.attrs.sizes.needsUpdate = true;
      this.attrs.alphas.needsUpdate = true;
      this.attrs.rotations.needsUpdate = true;
    }
    return n;
  }

  dispose(): void {
    this.sprite.removeFromParent();
  }
}

/**
 * E-23: the first-person arms and gun (fp/fp-view.ts) as the visuals see them. Type only here:
 * the view is its own lazy chunk and registers itself with `PlayerMusketVisuals.setFp`.
 */
export interface FpHooks {
  /** Arms and gun are loaded and drawn; the placeholder musket hides. */
  readonly ready: boolean;
  /** Mounts the muzzle flash and the pan flash hang on (they follow the gun). */
  readonly muzzleMount: Object3D;
  readonly panMount: Object3D;
  /** How far the view should dip now, degrees. */
  readonly driver: { readonly viewDipDeg: number };
  update(input: FpFrameInput, simDt: number, dipRad: number): void;
  /** The piece changed (item id): stow, swap the gun parts, draw. */
  setItem(id: string): void;
  setOutfit(outfit: string): void;
  /** Trigger fell (pan flash) and the ball left (muzzle event). */
  onTrigger(): void;
  onShot(): void;
}

/** Placeholder visuals for a `PlayerMusket` (view model, flashes, smoke); ART-09 arms take over (E-23). */
export class PlayerMusketVisuals {
  readonly view: MusketView;
  readonly smoke: SmokeView;
  /** E-15: dirt thrown up where balls land. */
  readonly strikeView: StrikeView;
  private blobs = 0;
  private fp: FpHooks | null = null;
  private readonly fpInput: FpFrameInput = {
    phase: 'idle',
    stage: null,
    stageSeconds: 1,
    stageFraction: 0,
    aim: 0,
    makeReadySeconds: 0.9,
    raiseSeconds: 0.25,
    lockSeconds: 0.07,
    meleeProgress: 0,
    meleeSeconds: 0.8,
    stowed: false,
  };

  constructor(
    camera: PerspectiveCamera,
    scene: Scene,
    field: SmokeField,
    options: {
      barrel: number;
      light: boolean;
      /** Smoke look for the preset (smoke-look.ts); default the E-07 look. */
      smokeLook?: SmokeLook;
      /** The renderer's particle layer, when the preset has one. */
      particles?: Scene | null;
      particleDepth?: TextureNode | null;
    },
  ) {
    this.view = new MusketView(camera, scene, options);
    this.smoke = new SmokeView(
      { scene, particles: options.particles ?? null, particleDepth: options.particleDepth ?? null },
      field,
      options.smokeLook,
      camera,
    );
    this.strikeView = new StrikeView(scene, new StrikeField(), camera);
  }

  /** E-15: a ball (the player's or anyone's) struck the ground, a wall or timber. */
  strike(at: { x: number; y: number; z: number }): void {
    this.strikeView.field.spawn(at);
  }

  /** Strikes shown so far (debug). */
  strikes(): number {
    return this.strikeView.field.spawned;
  }

  /** The live smoke look (debug panel and `musket.smokeLook`). */
  get smokeLook(): SmokeLook {
    return this.smoke.look;
  }

  /** True while the smoke draws into the reduced-resolution particle layer. */
  get smokeLowRes(): boolean {
    return this.smoke.lowRes;
  }

  /** The first-person view (null = back to the placeholder musket). */
  get firstPerson(): FpHooks | null {
    return this.fp;
  }

  /** E-23: the view dip the arms want now, degrees (the player's camera rig eases it in). */
  get viewDipDeg(): number {
    return this.fp?.ready ? this.fp.driver.viewDipDeg : 0;
  }

  setFp(fp: FpHooks | null): void {
    this.fp = fp;
    this.view.adoptFlash(fp ? { muzzle: fp.muzzleMount, pan: fp.panMount } : null);
  }

  setOutfit(outfit: string): void {
    this.fp?.setOutfit(outfit);
  }

  fireFlash(): void {
    this.view.fireFlash();
    this.fp?.onShot();
  }

  holdFlash(on: boolean): void {
    this.view.holdFlash = on;
  }

  panFlashNow(): void {
    this.view.panFlashNow();
    this.fp?.onTrigger();
  }

  smokeBlobs(): number {
    return this.blobs;
  }

  frame(
    m: {
      musket: {
        aim: number;
        stage: ReloadStageId | null;
        cock: 'down' | 'half' | 'full';
        stageFraction: number;
        context: { speed: number };
        /** E-23 (first-person clips): the phase, stage seconds and timings. */
        phase?: FpFrameInput['phase'];
        currentStageSeconds?: number;
        makeReadyDuration?: () => number;
        makeReadyFraction?: number;
        tuning?: { raiseSeconds: number; lockTime: number };
      };
      /** E-23: the firearm's item id, and how far the camera rig dips the view (rad). */
      item?: { id: string };
      viewDipRad?: number;
      /** Laid down while seated (E-14): the view model is hidden. */
      stowed?: boolean;
      /** E-19: the butt stroke's swing clock. */
      butt?: {
        progress: number;
        tuning: { windup: number; recover: number };
      };
      /** E-24: the bayonet is on the muzzle, and which weapon a swing is. */
      bayonet?: { mounted: boolean };
      meleeWeapon?: 'butt' | 'bayonet';
    },
    realDt: number,
    simDt: number,
  ): void {
    const mu = m.musket;
    const fp = this.fp;
    const fpOn = fp?.ready === true;
    this.strikeView.update(simDt);
    this.view.root.visible = !fpOn && m.stowed !== true;
    if (fp && fpOn) {
      if (m.item) fp.setItem(m.item.id);
      const inp = this.fpInput;
      inp.phase = mu.phase ?? 'idle';
      inp.stage = mu.stage;
      inp.stageSeconds = mu.currentStageSeconds ?? 1;
      inp.stageFraction = mu.stageFraction;
      inp.aim = mu.aim;
      inp.makeReadySeconds = mu.makeReadyDuration?.() ?? 0.9;
      if (mu.makeReadyFraction !== undefined) inp.makeReadyFraction = mu.makeReadyFraction;
      else delete inp.makeReadyFraction;
      inp.raiseSeconds = mu.tuning?.raiseSeconds ?? 0.25;
      inp.lockSeconds = mu.tuning?.lockTime ?? 0.07;
      inp.meleeProgress = m.butt?.progress ?? 0;
      inp.meleeSeconds = m.butt ? m.butt.tuning.windup + m.butt.tuning.recover : 0.8;
      if (m.bayonet) inp.bayonet = m.bayonet.mounted;
      else delete inp.bayonet;
      inp.meleeWeapon = m.meleeWeapon ?? 'butt';
      inp.stowed = m.stowed === true;
      fp.update(inp, simDt, m.viewDipRad ?? 0);
    }
    this.view.update(
      {
        aim: mu.aim,
        stage: mu.stage,
        stageProgress: mu.stageFraction,
        cock: mu.cock,
        speed: mu.context.speed,
        melee: m.butt?.progress ?? 0,
        meleeStrikeAt: m.butt
          ? m.butt.tuning.windup / Math.max(1e-6, m.butt.tuning.windup + m.butt.tuning.recover)
          : 0.375,
      },
      realDt,
      simDt,
    );
    this.blobs = this.smoke.update();
  }

  dispose(): void {
    this.view.dispose();
    this.smoke.dispose();
    this.strikeView.dispose();
  }
}
