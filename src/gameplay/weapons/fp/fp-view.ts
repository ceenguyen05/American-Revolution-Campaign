/**
 * First-person arms and gun (E-23, ART-09): the skinned arms glb of the player's outfit on
 * the camera, the gun's parts on the arms' prop bones, the drill clips on an
 * `AnimationMixer`, driven by `FpDriver`.
 *
 * Binding (README "First-person arms and drill clips"): the arms scene goes on the camera as
 * it is (`fp_mount` puts the camera at the origin looking down -Z); skinned meshes are never
 * culled; `hero_m_skin` wears the skin material like the body; each `<variant>_LOD0_<part>`
 * node of the gun glb parents to its bone (`prop_gun`, `prop_cock`, `prop_frizzen`,
 * `prop_rammer`); clips play with crossfades.
 *
 * Depth: the view-model has its own depth range. Every material gets a clip-space depth
 * squash (`z * depthScale`), so the arms and gun lie in the front 5 percent of the depth
 * range, sort among themselves as usual and never lose to a wall the muzzle pokes into. One
 * uniform turns it off (scale 1) without a recompile.
 *
 * Loading: `FpView.create` takes an `FpAssets` (packs in the game, synthetic scenes in
 * tests). Nothing here is in the main chunk.
 */
import {
  AnimationMixer,
  Group,
  LoopOnce,
  LoopRepeat,
  MeshPhysicalNodeMaterial,
  MeshStandardNodeMaterial,
  Object3D,
  type AnimationAction,
  type AnimationClip,
  type Material,
  type Mesh,
  type MeshStandardMaterial,
  type SkinnedMesh,
  type WebGPURenderer,
} from 'three/webgpu';
import { cameraProjectionMatrix, positionView, uniform, vec4 } from 'three/tsl';
import type { UniformNode } from 'three/webgpu';
import type { PackLoader } from '../../../core/assets/pack-loader';
import type { TierId } from '../../../core/assets/pack-format';
import { log } from '../../../core/log';
import { loadPackGltf, type PackGltfDeps } from '../../../render/pack-gltf';
import {
  FP_CLIPS_PATH,
  FP_MANIFEST_PATH,
  FP_PART_BONES,
  checkFpManifest,
  clipSecondsFrom,
  fpArmsPath,
  armsForOutfit,
  fpGunPath,
  variantForItem,
  type FpManifest,
} from './fp-contract';
import { FpDriver, type FpFrameInput } from './fp-driver';
import { FpMotion } from './fp-motion';

/** Skin tone of the hands and forearms (sRGB), the colour the ART-09 check sheets use. */
export const FP_SKIN_TONE = 0xc58f72;

/** Where the view-model sits in the depth range (fraction of it): front 5 percent. */
export const FP_DEPTH_SCALE = 0.05;

/** Files the view loads; the game reads packs, tests pass synthetic scenes. */
export interface FpAssets {
  manifest(): Promise<FpManifest | null>;
  clips(): Promise<AnimationClip[]>;
  /** The arms scene of an outfit (a fresh load or clone each call). */
  arms(outfit: string): Promise<Object3D>;
  /** The gun scene of a variant (kept: its parts are moved between bones). */
  gun(variant: string): Promise<Object3D>;
}

/** Pack-backed assets at a texture tier. Each file loads once. */
export function packAssets(
  renderer: WebGPURenderer | null,
  packs: PackLoader,
  tier: TierId,
  deps: PackGltfDeps = {},
): FpAssets {
  const guns = new Map<string, Promise<Object3D>>();
  let clips: Promise<AnimationClip[]> | null = null;
  return {
    async manifest() {
      const pack = packs.packFor(FP_MANIFEST_PATH);
      if (!pack) return null;
      const m = await packs.json<unknown>(pack, FP_MANIFEST_PATH);
      const problems = checkFpManifest(m);
      if (problems.length > 0) {
        log.warn(`fp manifest unusable (${problems.join(', ')})`);
        return null;
      }
      return m as FpManifest;
    },
    clips() {
      clips ??= loadPackGltf(renderer, packs, FP_CLIPS_PATH, tier, deps).then(
        (r) => r.gltf.animations,
      );
      return clips;
    },
    async arms(outfit) {
      return (await loadPackGltf(renderer, packs, fpArmsPath(outfit), tier, deps)).gltf.scene;
    },
    gun(variant) {
      let g = guns.get(variant);
      if (!g) {
        g = loadPackGltf(renderer, packs, fpGunPath(variant), tier, deps).then((r) => r.gltf.scene);
        guns.set(variant, g);
        g.catch(() => guns.delete(variant));
      }
      return g;
    },
  };
}

/** Anything that can wear the skin material on the arms (`CharacterSkin`). */
export interface FpSkin {
  track(target: { root?: Object3D; restyle(apply: (root: Object3D) => void): void }): () => void;
}

export interface FpViewOptions {
  /** The camera (or any object that looks down -Z); the view-model is its child. */
  camera: Object3D;
  assets: FpAssets;
  outfit: string;
  /** Gun variant to show (see `variantForItem`). */
  variant: string;
  skin?: FpSkin | null;
  /** Start with the depth squash on (default true). */
  ownDepth?: boolean;
  depthScale?: number;
  /**
   * Clip-space depth range of the backend (E-24): `zero-one` (WebGPU, depth 0..w, the default) or
   * `minus-one` (the WebGL2 fallback, depth -w..w). The squash maps the view-model into the front
   * slice of either; getting it wrong parks the arms mid-range, behind a wall 12 cm away.
   */
  clipRange?: 'zero-one' | 'minus-one';
  /** Compiles what is in the scene (the render system's warm-up); run after an outfit change. */
  warm?: () => Promise<void>;
}

type NodeLike = Material & { isNodeMaterial?: boolean; vertexNode?: unknown };

/** Where the muzzle and pan are, in the gun frame, for the variant on the arms. */
export interface FpAnchors {
  muzzle: [number, number, number];
  pan: [number, number, number];
}

const DEG = Math.PI / 180;
const r4 = (v: number): number => Math.round(v * 10000) / 10000;
const ZERO3: [number, number, number] = [0, 0, 0];

export class FpView {
  readonly root = new Group();
  readonly driver: FpDriver;
  /** Weight on the view-model: lag, walking bob, breathing, recoil (`motion.scale` 0 turns it off). */
  readonly motion = new FpMotion();
  /** The mounts the muzzle flash and pan flash hang on (children of `prop_gun`). */
  readonly muzzleMount = new Object3D();
  readonly panMount = new Object3D();
  /** Fraction of the depth range the view-model uses; 1 turns the squash off. */
  readonly depth: UniformNode<'float', number>;
  /** Clip-depth offset in units of w that goes with `depth` (0 on a 0..w backend). */
  readonly depthBias: UniformNode<'float', number>;
  outfit: string;
  manifest: FpManifest | null = null;
  gunLoads = 0;
  armsLoads = 0;
  disposed = false;

  private readonly tilt = new Group();
  private arms: Object3D | null = null;
  private mixer: AnimationMixer | null = null;
  private clips = new Map<string, AnimationClip>();
  private readonly actions = new Map<string, AnimationAction>();
  private current: AnimationAction | null = null;
  private serial = -1;
  private props: Record<string, Object3D> = {};
  private attached: Object3D[] = [];
  private bayonetNodes: Object3D[] = [];
  private untrackSkin: (() => void) | null = null;
  private readonly converted = new WeakMap<Material, Material>();
  private unbound = 0;
  private missingClip: string | null = null;
  private ownDepthOn: boolean;
  private readonly depthScale: number;
  private dipRad = 0;
  private shots = 0;
  private parked = false;
  private skinTone: MeshStandardNodeMaterial | null = null;
  private outfitToken = 0;

  private constructor(
    private readonly options: FpViewOptions,
    clips: AnimationClip[],
    manifest: FpManifest | null,
  ) {
    this.outfit = options.outfit;
    this.manifest = manifest;
    this.depthScale = options.depthScale ?? FP_DEPTH_SCALE;
    this.ownDepthOn = options.ownDepth !== false;
    this.depth = uniform(this.ownDepthOn ? this.depthScale : 1);
    this.depthBias = uniform(0);
    this.applyDepth();
    this.root.name = 'fp-view';
    this.root.add(this.tilt);
    this.setClips(clips);
    this.driver = new FpDriver({
      variant: options.variant,
      seconds: clipSecondsFrom(manifest),
      names: new Set(this.clips.keys()),
    });
    this.driver.setClips(this.driverSeconds(), new Set(this.clips.keys()));
  }

  static async create(options: FpViewOptions): Promise<FpView> {
    const [manifest, clips, arms, gun] = await Promise.all([
      options.assets.manifest().catch(() => null),
      options.assets.clips(),
      options.assets.arms(options.outfit),
      options.assets.gun(options.variant),
    ]);
    const view = new FpView(options, clips, manifest);
    view.armsLoads++;
    view.gunLoads++;
    view.build(arms);
    view.attachGun(options.variant, gun);
    options.camera.add(view.root);
    return view;
  }

  /** Arms of a new outfit (a role switch): loaded in the background, swapped in when ready. */
  async setOutfit(roleOutfit: string): Promise<boolean> {
    const outfit = armsForOutfit(roleOutfit);
    if (outfit === this.outfit || this.disposed) return false;
    const token = ++this.outfitToken;
    const next = await this.options.assets.arms(outfit);
    const variant = this.driver.variant;
    const gun = await this.options.assets.gun(variant);
    if (this.disposed || token !== this.outfitToken) return false;
    this.armsLoads++;
    this.outfit = outfit;
    this.build(next);
    this.attachGun(variant, gun);
    this.serial = -1;
    const warm = this.options.warm;
    if (warm) {
      // New materials compile out of sight, then the arms come up.
      this.park(true);
      try {
        await warm();
      } finally {
        if (!this.disposed) this.park(false);
      }
    }
    return true;
  }

  /** Arms and gun are in and drawn (the placeholder musket hides). */
  get ready(): boolean {
    return this.arms !== null && !this.disposed && !this.parked;
  }

  /** The piece changed: stow, swap the parts, draw. */
  setItem(id: string): void {
    this.driver.setVariant(variantForItem(id));
  }

  onTrigger(): void {
    this.driver.onTrigger();
  }

  onShot(): void {
    this.driver.onShot();
    this.motion.recoil(1, this.shots++ % 2 === 0 ? 1 : -1);
  }

  get ownDepth(): boolean {
    return this.ownDepthOn;
  }

  setOwnDepth(on: boolean): void {
    this.ownDepthOn = on;
    this.applyDepth();
  }

  /** z' = z * scale + w * bias: front `scale` of the range on a 0..w backend (bias 0) or a -w..w one. */
  private applyDepth(): void {
    const s = this.ownDepthOn ? this.depthScale : 1;
    this.depth.value = s;
    this.depthBias.value = this.options.clipRange === 'minus-one' ? s - 1 : 0;
  }

  /** Muzzle and pan positions (gun frame) of the variant on the arms now. */
  anchors(): FpAnchors {
    const g = this.manifest?.guns[this.driver.variant]?.anchors;
    return { muzzle: g?.muzzle ?? [0, 0, 1.03], pan: g?.pan ?? [-0.022, 0.012, 0.012] };
  }

  /** Warm-up: park the view well below the ground so the shaders compile unseen. */
  park(on: boolean): void {
    this.parked = on;
    this.root.position.y = on ? -100 : 0;
  }

  /** One rendered frame. `dipRad`: how far the view dips now (the arms keep their world place). */
  update(input: FpFrameInput, simDt: number, dipRad: number): void {
    if (this.disposed || !this.arms) return;
    this.root.visible = !input.stowed;
    const d = this.driver;
    d.update(input, simDt);
    for (const ev of d.events) {
      if (ev.type === 'swap') this.swapGun(ev.variant);
    }
    this.dipRad = dipRad;
    // The piece has weight: it trails the camera, bobs on its own beat and kicks on a shot.
    const cam = this.options.camera;
    const sway = this.motion.update(
      simDt,
      {
        x: cam.position.x,
        y: cam.position.y,
        z: cam.position.z,
        yaw: cam.rotation.y,
        pitch: cam.rotation.x,
      },
      input.aim,
    );
    this.tilt.position.set(sway.x, sway.y, sway.z);
    this.tilt.rotation.set(dipRad + sway.pitch, sway.yaw, sway.roll);
    const bayonet = d.bayonetFixed;
    for (const n of this.bayonetNodes) n.visible = bayonet;
    this.apply();
    this.mixer?.update(simDt > 0 ? simDt : 0);
  }

  state(): Record<string, unknown> {
    let meshes = 0;
    let tris = 0;
    let skinned = 0;
    let skinMats = 0;
    this.tilt.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      meshes++;
      if ((m as SkinnedMesh).isSkinnedMesh) skinned++;
      const g = m.geometry;
      tris += (g.index ? g.index.count : (g.attributes.position?.count ?? 0)) / 3;
      const mat = m.material as Material & { userData?: { skinShader?: unknown } };
      if (mat.userData?.skinShader) skinMats++;
    });
    return {
      outfit: this.outfit,
      variant: this.driver.variant,
      meshes,
      skinned,
      tris: Math.round(tris),
      skinMaterials: skinMats,
      flatSkin: this.skinTone !== null,
      attached: this.attached.map((o) => o.name),
      clips: this.clips.size,
      unboundTracks: this.unbound,
      missingClip: this.missingClip,
      ownDepth: this.ownDepthOn,
      depthScale: Math.round(this.depth.value * 1000) / 1000,
      dipDeg: Math.round(((this.dipRad * 180) / Math.PI) * 10) / 10,
      armsLoads: this.armsLoads,
      gunLoads: this.gunLoads,
      motion: {
        scale: this.motion.scale,
        speed: Math.round(this.motion.speed * 100) / 100,
        landings: this.motion.landings,
        x: r4(this.motion.out.x),
        y: r4(this.motion.out.y),
        z: r4(this.motion.out.z),
        pitch: r4(this.motion.out.pitch),
        yaw: r4(this.motion.out.yaw),
        roll: r4(this.motion.out.roll),
      },
      driver: this.driver.state(),
    };
  }

  dispose(): void {
    this.disposed = true;
    this.untrackSkin?.();
    this.mixer?.stopAllAction();
    this.root.removeFromParent();
    this.arms?.traverse((o) => {
      const m = o as Mesh;
      if (m.isMesh) {
        m.geometry.dispose();
        (m.material as Material).dispose();
      }
    });
  }

  // --- internals ----------------------------------------------------------------

  private setClips(list: AnimationClip[]): void {
    this.clips = new Map(list.map((c) => [c.name, c]));
  }

  private driverSeconds(): Record<string, number> {
    const out = clipSecondsFrom(this.manifest);
    for (const c of this.clips.values()) out[c.name] = c.duration;
    return out;
  }

  /** Puts `scene` (an arms glb) on the view in place of the old arms. */
  private build(scene: Object3D): void {
    this.untrackSkin?.();
    this.untrackSkin = null;
    this.mixer?.stopAllAction();
    if (this.arms) {
      this.tilt.remove(this.arms);
      this.arms.traverse((o) => {
        const m = o as Mesh;
        if (m.isMesh) m.geometry.dispose();
      });
    }
    this.actions.clear();
    this.current = null;
    this.detachGun();
    this.arms = scene;
    scene.name = scene.name || 'fp-arms';
    this.props = {};
    scene.traverse((o) => {
      const m = o as Mesh;
      if (m.isMesh) {
        m.frustumCulled = false;
        m.castShadow = false;
        m.receiveShadow = false;
      }
      if (o.name.startsWith('prop_')) this.props[o.name] = o;
    });
    // The skin. Arms that ship the skin texture and UVs go through the shared skin material as
    // the body does; any `_skin` mesh without them wears one flat skin tone (a fallback only).
    let textured = false;
    scene.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh || !m.material || Array.isArray(m.material)) return;
      const mat = m.material as MeshStandardMaterial;
      if (!/_skin$/.test(mat.name)) return;
      if (mat.map && m.geometry.attributes.uv) textured = true;
      else m.material = this.flatSkin(mat);
    });
    const skin = textured ? this.options.skin : null;
    if (skin) {
      const arms = scene;
      this.untrackSkin = skin.track({
        root: arms,
        restyle: (apply) => {
          apply(arms);
          this.rangeDepth(arms);
        },
      });
    }
    this.rangeDepth(scene);
    this.tilt.add(scene);
    this.mixer = new AnimationMixer(scene);
    this.unbound = 0;
    for (const c of this.clips.values())
      for (const t of c.tracks) {
        const node = t.name.split('.')[0] ?? '';
        if (!scene.getObjectByName(node)) this.unbound++;
      }
    if (this.unbound > 0) log.warn(`fp: ${this.unbound} clip tracks have no bone on the arms`);
    // The flash mounts follow the gun.
    const gun = this.props['prop_gun'];
    gun?.add(this.muzzleMount, this.panMount);
  }

  /** One opaque skin-tone material for every untextured skin mesh of the arms. */
  private flatSkin(source: MeshStandardMaterial): Material {
    this.skinTone ??= new MeshStandardNodeMaterial({
      color: FP_SKIN_TONE,
      roughness: 0.55,
      metalness: 0,
    });
    this.skinTone.name = `${source.name}_flat`;
    return this.skinTone;
  }

  private detachGun(): void {
    for (const o of this.attached) o.removeFromParent();
    this.attached = [];
    this.bayonetNodes = [];
  }

  private swapGun(variant: string): void {
    this.options.assets.gun(variant).then(
      (gun) => {
        if (!this.disposed) {
          this.gunLoads++;
          this.attachGun(variant, gun);
        }
      },
      (error: unknown) => log.warn(`fp: gun ${variant} did not load`, error),
    );
  }

  /** Parents the variant's LOD0 parts to their bones; materials get the depth range. */
  attachGun(variant: string, gun: Object3D): void {
    this.detachGun();
    const prefix = `${variant}_LOD0_`;
    for (const node of [...gun.children]) {
      if (!node.name.startsWith(prefix)) continue;
      const part = node.name.slice(prefix.length);
      const bone = this.props[FP_PART_BONES[part] ?? ''];
      if (!bone) continue;
      node.traverse((o) => {
        const m = o as Mesh;
        if (m.isMesh) {
          m.frustumCulled = false;
          m.castShadow = false;
          m.receiveShadow = false;
        }
      });
      this.rangeDepth(node);
      bone.add(node);
      this.attached.push(node);
      if (part === 'bayonet') {
        this.bayonetNodes.push(node);
        node.visible = this.driver.bayonetFixed;
      }
    }
    const a = this.anchors();
    this.muzzleMount.position.set(...(a.muzzle ?? ZERO3));
    this.panMount.position.set(...(a.pan ?? ZERO3));
  }

  /** Every material under `root` becomes a node material with the depth squash. */
  private rangeDepth(root: Object3D): void {
    root.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh || !mesh.material || Array.isArray(mesh.material)) return;
      const next = this.ranged(mesh.material);
      if (next) mesh.material = next;
    });
  }

  private ranged(material: Material): Material | null {
    const src = material as NodeLike;
    let node = (this.converted.get(material) as NodeLike | undefined) ?? null;
    if (!node) {
      if (src.isNodeMaterial) node = src;
      else node = toNodeMaterial(material) as NodeLike | null;
      if (!node) return null;
      this.converted.set(material, node);
    }
    if (node.vertexNode == null) {
      const clip = cameraProjectionMatrix.mul(positionView);
      node.vertexNode = vec4(
        clip.x,
        clip.y,
        clip.z.mul(this.depth).add(clip.w.mul(this.depthBias)),
        clip.w,
      );
      node.needsUpdate = true;
    }
    return node;
  }

  private action(name: string): AnimationAction | null {
    const mixer = this.mixer;
    if (!mixer) return null;
    let a = this.actions.get(name) ?? null;
    if (!a) {
      const clip = this.clips.get(name);
      if (!clip) return null;
      a = mixer.clipAction(clip);
      this.actions.set(name, a);
    }
    return a;
  }

  /** Turns the driver's playback into mixer actions. */
  private apply(): void {
    const pb = this.driver.playback;
    let next = this.action(pb.clip);
    if (!next && pb.clip !== pb.base) next = this.action(pb.base);
    if (!next) {
      if (this.missingClip !== pb.clip) {
        this.missingClip = pb.clip;
        log.warn(`fp: no clip ${pb.clip}`);
      }
      return;
    }
    if (pb.serial !== this.serial) {
      this.serial = pb.serial;
      const prev = this.current;
      next.reset();
      next.setLoop(pb.loop ? LoopRepeat : LoopOnce, Infinity);
      next.clampWhenFinished = true;
      next.enabled = true;
      next.setEffectiveWeight(1);
      next.timeScale = pb.scrub ? 0 : pb.timeScale;
      next.time = pb.time === null ? 0 : Math.min(pb.time, next.getClip().duration);
      next.play();
      if (prev && prev !== next) {
        if (pb.fade > 0) prev.crossFadeTo(next, pb.fade, false);
        else prev.stop();
      }
      this.current = next;
      return;
    }
    const cur = this.current ?? next;
    cur.timeScale = pb.scrub ? 0 : pb.timeScale;
    if (pb.time !== null) {
      const target = Math.min(pb.time, cur.getClip().duration);
      if (pb.scrub) {
        cur.paused = false;
        cur.time = target;
      } else if (Math.abs(cur.time - target) > 0.05) {
        cur.time = target;
      }
    }
  }
}

const SKIP_KEYS = new Set(['uuid', 'id', 'type']);

/** The node material that stands in for a glTF standard or physical material. */
export function toNodeMaterial(material: Material): Material | null {
  const type = (material as Material & { type: string }).type;
  const Cls =
    type === 'MeshPhysicalMaterial'
      ? MeshPhysicalNodeMaterial
      : type === 'MeshStandardMaterial'
        ? MeshStandardNodeMaterial
        : null;
  if (!Cls) return null;
  const out = new Cls();
  const into = out as unknown as Record<string, unknown>;
  const from = material as unknown as Record<string, unknown>;
  for (const key in from) if (!SKIP_KEYS.has(key)) into[key] = from[key];
  return out;
}

/** Radians for a dip in degrees (the view dips, the arms keep their place in the world). */
export const dipRadians = (deg: number): number => deg * DEG;
