/**
 * One animated character: a clone of a loaded rig with its own skeleton and mixer, the
 * shared clips of its animation set bound by bone name, the locomotion blend, the
 * procedural turn and foot IK. Gameplay writes `params` (speed, stance, view heading,
 * velocity) and a placement each frame; `update` poses the body.
 *
 * E-08b: moving sideways or backwards picks the `loco_dir` loops by the travel direction
 * relative to the wanted facing (`DirBlend`), cross-fading at sector boundaries.
 * `setOverride()` hands the mixer to an `AnimOverride` (assisted walk and body carry in
 * pair.ts, the seated rider in seat.ts) that suspends locomotion and/or foot IK while it
 * runs, and `seat` parents the character to a socket.
 */
import {
  AnimationMixer,
  BufferAttribute,
  Group,
  LoopRepeat,
  MeshPhysicalNodeMaterial,
  MeshStandardNodeMaterial,
  type AnimationAction,
  type AnimationClip,
  type Material,
  type Object3D,
  type Skeleton,
  type SkinnedMesh,
} from 'three/webgpu';
import { attribute } from 'three/tsl';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { LocoBlender } from './blend';
import { buildLadder, dirRungs, turnRule, type Stance } from './contract';
import { DirBlend } from './direction';
import { GunWork } from './gun-work';
import { Life } from './life';
import { MusketHold } from './musket-hold';
import { FootIk, type GroundQuery } from './ik';
import type { CharacterAsset } from './assets';
import { TurnInPlace, wrapAngle, type TurnTuning } from './turn';

/** Layer for meshes the first-person camera must not see (they still cast shadows). */
export const FP_HIDDEN_LAYER = 1;

export interface AnimParams {
  /** Horizontal ground speed, m/s. */
  speed: number;
  /** Horizontal velocity (map axes: x east, z south), m/s. */
  vx: number;
  vz: number;
  stance: Stance;
  /** Facing the character wants (view or path heading), radians. */
  heading: number;
  grounded: boolean;
}

export interface Placement {
  x: number;
  y: number;
  z: number;
}

/** Drives the character instead of (or on top of) locomotion: paired clips, seats (E-08b). */
export interface AnimOverride {
  readonly kind: string;
  /** Locomotion weights fade to zero while active. */
  readonly suspendsLocomotion: boolean;
  readonly suspendsFootIk: boolean;
  /** Called every update after locomotion; drive `ch.action(name)` weights/times here. */
  update(ch: AnimatedCharacter, dt: number): void;
  /** Called after the clips are sampled, before foot IK: procedural bone holds go here. */
  afterPose?(ch: AnimatedCharacter): void;
  /** Called when replaced or cleared. */
  dispose?(ch: AnimatedCharacter): void;
}

/** A socket the character's root follows (saddle, cart seat). */
export interface SeatAttachment {
  parent: Object3D;
  offset?: Placement;
  yaw?: number;
}

export interface CharacterOptions {
  /** Clip names that replace the default at their speed rung (e.g. a formal walk). */
  variants?: readonly string[];
  ground?: GroundQuery | null;
  footIk?: boolean;
  turn?: Partial<TurnTuning>;
  heading?: number;
  /** Meshes per LOD: which LOD to show; null = choose by distance (`setLod`). */
  lod?: number;
  castShadow?: boolean;
  /**
   * 0..1 seed for the per-character variation (idle phase, pace, head wander); default the next
   * of a well-spread sequence, so neighbours differ. `null` = the neutral character.
   */
  seed?: number | null;
}

/** Spreads default seeds evenly (golden ratio), so any run of characters differs. */
let nextSeed = 0;
const GOLDEN = 0.6180339887498949;
/** Seconds a speed change takes to show in the clip blend (idle to walk without a pop). */
const SPEED_RISE_S = 0.12;
const SPEED_FALL_S = 0.1;

export interface MeshPart {
  mesh: SkinnedMesh;
  lod: number;
  part: string;
}

/** The fall pitch the NPC driver tips a man to (a quarter turn less three percent). */
const FALL_PITCH = (Math.PI / 2) * 0.97;

const PART_RE = /_LOD(\d)_([a-z]+)$/i;

/** Per-vertex share of skin weight on the Head bone and its children. */
function headWeights(mesh: SkinnedMesh): BufferAttribute {
  const bones = mesh.skeleton.bones;
  const head = new Set<number>();
  bones.forEach((b, i) => {
    for (let o: Object3D | null = b; o; o = o.parent) {
      if (o.name === 'Head') {
        head.add(i);
        break;
      }
    }
  });
  const idx = mesh.geometry.getAttribute('skinIndex');
  const wgt = mesh.geometry.getAttribute('skinWeight');
  const out = new Float32Array(idx.count);
  for (let v = 0; v < idx.count; v++) {
    let w = 0;
    if (head.has(idx.getX(v))) w += wgt.getX(v);
    if (head.has(idx.getY(v))) w += wgt.getY(v);
    if (head.has(idx.getZ(v))) w += wgt.getZ(v);
    if (head.has(idx.getW(v))) w += wgt.getW(v);
    out[v] = w;
  }
  return new BufferAttribute(out, 1);
}

/**
 * Node-material copy of a loaded material (what the renderer would convert it to). A node
 * material (the skin, E-15) is cloned, which keeps its nodes and lighting model.
 */
function toNodeMaterial(m: Material): MeshStandardNodeMaterial {
  if ((m as { isNodeMaterial?: boolean }).isNodeMaterial === true) {
    const copy = (m as MeshStandardNodeMaterial).clone();
    copy.name = `${m.name}-fp`;
    return copy;
  }
  const nm =
    (m as { isMeshPhysicalMaterial?: boolean }).isMeshPhysicalMaterial === true
      ? new MeshPhysicalNodeMaterial()
      : new MeshStandardNodeMaterial();
  const src = m as unknown as Record<string, unknown>;
  const dst = nm as unknown as Record<string, unknown>;
  for (const key in src) {
    if (key === 'uuid' || key === 'id' || key === 'type' || key.startsWith('is')) continue;
    if (key in dst && typeof src[key] !== 'function') dst[key] = src[key];
  }
  nm.name = `${m.name}-fp`;
  return nm;
}
/** True when two skeletons drive the same bones with the same inverse bind matrices. */
function sameRig(a: Skeleton, b: Skeleton): boolean {
  if (a.bones.length !== b.bones.length) return false;
  for (let i = 0; i < a.bones.length; i++) {
    if (a.bones[i] !== b.bones[i]) return false;
    if (!a.boneInverses[i]!.equals(b.boneInverses[i]!)) return false;
  }
  return true;
}

/** Parts that never cast shadows (small, inside the head, or alpha cards). */
export const NO_SHADOW: ReadonlySet<string> = new Set([
  'eyes',
  'eyebrows',
  'eyelashes',
  'teeth',
  'tongue',
]);

/** Turns the automatic local-matrix update of a node and everything under it on or off. */
function setMatrixAuto(node: Object3D, auto: boolean): void {
  node.matrixAutoUpdate = auto;
  const kids = node.children;
  for (let i = 0; i < kids.length; i++) setMatrixAuto(kids[i]!, auto);
}

export class AnimatedCharacter {
  /** World placement node; the clone sits inside it facing +Z. */
  readonly root = new Group();
  readonly model: Object3D;
  readonly mixer: AnimationMixer;
  readonly blender: LocoBlender;
  /** Directional loop choice; null when the set has no `loco_dir` clips. */
  readonly dir: DirBlend | null;
  /** Debug: use the directional loops (off = forward clips turned or reversed). */
  dirEnabled = true;
  readonly turn: TurnInPlace;
  /** Breathing, head and collapse layer (life.ts); null when the rig lacks the bones. */
  readonly life: Life | null;
  /** A musket in the hands (musket-hold.ts), made by `equipMusket()`; null until then. */
  hold: MusketHold | null = null;
  /**
   * The gun crew's arms (gun-work.ts): the action a crewman is at (`gun-sponge`, `gun-ram`, ...) and the
   * seconds into it; null for none. Set by the dressed crowd each frame; applied up to LOD2.
   */
  workAction: string | null = null;
  workT = 0;
  private work: GunWork | null = null;
  /** Procedural life applies within this camera distance, m (the system sets `lifeNear`). */
  lifeNear = true;
  /** Speed fed to the blend: `params.speed` eased, so starts and stops do not pop. */
  smoothSpeed = 0;
  readonly footIk: FootIk | null;
  readonly parts: MeshPart[] = [];
  readonly params: AnimParams = {
    speed: 0,
    vx: 0,
    vz: 0,
    stance: 'stand',
    heading: 0,
    grounded: true,
  };
  footIkEnabled: boolean;
  ground: GroundQuery | null;
  lod = -1;
  /** Extra offset of the body inside the root (first-person alignment), map axes. */
  readonly bodyOffset = { x: 0, z: 0 };
  seat: SeatAttachment | null = null;
  /** Last update cost, ms (mixer + IK). */
  updateMs = 0;
  /** Seconds of animation advanced (tests). */
  animTime = 0;

  private readonly actions = new Map<string, AnimationAction>();
  private override: AnimOverride | null = null;
  private overrideFade = 0;
  private readonly stepSpeed: number;

  constructor(
    readonly asset: CharacterAsset,
    options: CharacterOptions = {},
  ) {
    this.model = cloneSkinned(asset.template);
    this.root.add(this.model);
    this.root.name = `character-${asset.id}`;
    this.mixer = new AnimationMixer(this.model);
    const m = asset.set.manifest;
    const stand = buildLadder(m, 'stand', options.variants);
    const crouch = buildLadder(m, 'crouch', options.variants);
    this.blender = new LocoBlender(stand, crouch, {
      stand: dirRungs(m, 'stand'),
      crouch: dirRungs(m, 'crouch'),
    });
    const angles = this.blender.dirAngles;
    this.dir = angles.length > 0 ? new DirBlend(angles) : null;
    if (this.dir && this.dir.angles.some((v, i) => Math.abs(v - angles[i]!) > 1e-6))
      throw new Error(`anim ${asset.id}: direction slots disagree`);
    for (const c of this.blender.clips) {
      const clip = asset.set.clips.get(c.name)!;
      const a = this.mixer.clipAction(clip);
      a.setLoop(LoopRepeat, Infinity);
      a.timeScale = 0; // time is driven by the blender
      a.setEffectiveWeight(0);
      a.play();
      this.actions.set(c.name, a);
    }
    if (options.seed !== null) {
      nextSeed = (nextSeed + GOLDEN) % 1;
      this.seed = options.seed ?? nextSeed;
      this.blender.vary(this.seed);
    }
    const rule = turnRule();
    this.turn = new TurnInPlace(options.heading ?? 0, {
      thresholdDeg: rule.thresholdDeg,
      ...options.turn,
    });
    // The rule's stepping clip plays at the slowest allowed rate while feet catch up.
    const stepRung = stand.find((r) => r.name === rule.stepClip) ?? stand.find((r) => r.speed > 0);
    this.stepSpeed = stepRung ? stepRung.speed * 0.8 : 0;

    this.model.traverse((o) => {
      const sm = o as SkinnedMesh;
      if (!sm.isSkinnedMesh) return;
      const hit = PART_RE.exec(sm.name);
      const part = {
        mesh: sm,
        lod: hit ? Number(hit[1]) : 0,
        part: hit ? hit[2]!.toLowerCase() : 'body',
      };
      sm.castShadow = options.castShadow !== false && !NO_SHADOW.has(part.part);
      sm.receiveShadow = true;
      // Skinned bounds are the bind pose; the clip moves limbs past them.
      sm.frustumCulled = false;
      this.parts.push(part);
    });
    this.shareSkeletons();
    const bone = (n: string): Object3D => {
      const b = this.model.getObjectByName(n);
      if (!b) throw new Error(`rig ${asset.id} has no bone ${n}`);
      return b;
    };
    this.footIk =
      options.footIk === false
        ? null
        : new FootIk({
            hips: bone('Hips'),
            upper: [bone('LeftUpLeg'), bone('RightUpLeg')],
            lower: [bone('LeftLeg'), bone('RightLeg')],
            foot: [bone('LeftFoot'), bone('RightFoot')],
          });
    this.footIkEnabled = this.footIk !== null;
    this.life = this.model.getObjectByName('Head') ? new Life(this.model, this.seed) : null;
    this.ground = options.ground ?? null;
    this.setLod(options.lod ?? 0);
    // The clone shares the template's (skinned) materials; tracking keeps it in step when
    // the skin rebuilds for another preset or is switched off.
    this.untrackSkin = asset.skin?.track(this) ?? null;
  }

  private readonly untrackSkin: (() => void) | null;
  /** 0..1 variation seed (0.5 for the neutral character). */
  seed = 0.5;

  /**
   * One skeleton for every skinned mesh on the same bones. `SkeletonUtils.clone` gives each
   * mesh its own copy, and the renderer updates and uploads each copy once per frame it
   * draws: a dressed man with six visible meshes cost six 64-bone updates and uploads for the
   * same pose. Meshes bound to the same bones with the same inverse bind matrices share the
   * first one (what the glTF loader gives the source rig).
   */
  private shareSkeletons(): void {
    let shared: Skeleton | null = null;
    for (const p of this.parts) {
      const sk = p.mesh.skeleton;
      if (!shared) {
        shared = sk;
        continue;
      }
      if (sk === shared || !sameRig(sk, shared)) continue;
      p.mesh.bind(shared, p.mesh.bindMatrix);
      sk.dispose();
    }
  }

  /**
   * Runs `apply` on this character's model with the first-person body copy taken down, then
   * rebuilds the copy from the new materials (skin rebuilds, E-15).
   */
  restyle(apply: (root: Object3D) => void): void {
    const fp = this.fpMaterials !== null;
    if (fp) this.setFirstPerson(false);
    apply(this.model);
    if (fp) this.setFirstPerson(true);
  }

  /** Clips of other sets (the pose set, ART-10b) this character may play by name. */
  private extraClips: ReadonlyMap<string, AnimationClip> | null = null;

  /** Makes the clips of another set playable through `action(name)` (same rig, same bone names). */
  addClips(clips: ReadonlyMap<string, AnimationClip>): void {
    this.extraClips = clips;
  }

  /** The action for a clip of this character's set (overrides drive these). */
  action(name: string): AnimationAction | null {
    const existing = this.actions.get(name);
    if (existing) return existing;
    const clip: AnimationClip | undefined =
      this.asset.set.clips.get(name) ?? this.extraClips?.get(name);
    if (!clip) return null;
    const a = this.mixer.clipAction(clip);
    this.actions.set(name, a);
    return a;
  }

  setOverride(o: AnimOverride | null): void {
    if (this.override === o) return;
    this.override?.dispose?.(this);
    this.override = o;
  }

  get activeOverride(): AnimOverride | null {
    return this.override;
  }

  /** From this LOD on only the far parts draw (eyes and brows are a few pixels). */
  bodyOnlyFromLod = 2;

  private farFilter: (part: string) => boolean = (part) => part === 'body';

  /**
   * Which parts still draw from `bodyOnlyFromLod` on. Default: the body mesh alone (the bare
   * rig). Dressed pool members (E-11c) keep every garment and drop only the face parts. Setting
   * it applies to the detail already shown: a man made far off is set after his first LOD, and
   * would otherwise stand undressed until he changed detail.
   */
  get farPart(): (part: string) => boolean {
    return this.farFilter;
  }

  set farPart(keeps: (part: string) => boolean) {
    this.farFilter = keeps;
    const shown = this.lod;
    if (shown < 0) return;
    this.lod = -1;
    this.setLod(shown);
  }

  /**
   * E-11c crowd budget: the lowest detail this character may draw at (the animation system
   * never picks a finer LOD than this). 0 = no floor; the crowd governor raises it for men
   * past the preset's full-rig and mid-LOD counts.
   */
  lodFloor = 0;

  /**
   * E-11c crowd budget: false keeps this character out of the shadow pass whatever its
   * distance (the crowd governor lets only the nearest men cast).
   */
  shadowAllowed = true;

  /** Shows one LOD's meshes (0 = full). */
  setLod(lod: number): void {
    const maxLod = this.parts.reduce((m, p) => Math.max(m, p.lod), 0);
    const l = Math.max(0, Math.min(maxLod, lod));
    if (l === this.lod) return;
    this.lod = l;
    for (const p of this.parts)
      p.mesh.visible = p.lod === l && (l < this.bodyOnlyFromLod || this.farPart(p.part));
  }

  /** Makes every LOD mesh visible (shader warm-up before the first frame); setLod restores. */
  showAllLods(): void {
    this.lod = -1;
    for (const p of this.parts) p.mesh.visible = true;
  }

  private fpMaterials: Map<SkinnedMesh, Material> | null = null;

  /**
   * First-person view of this character. Head parts (face, eyes, brows, lashes, teeth)
   * go on the FP-hidden layer, and the body mesh, which also carries the scalp and ears,
   * discards every vertex weighted to the head bones in the main pass. The shadow pass
   * draws with its own depth material, so the shadow keeps the whole head.
   */
  setFirstPerson(on: boolean): void {
    for (const p of this.parts) {
      if (p.part === 'body') continue;
      if (on) p.mesh.layers.set(FP_HIDDEN_LAYER);
      else p.mesh.layers.set(0);
    }
    if (on && !this.fpMaterials) {
      this.fpMaterials = new Map();
      for (const p of this.parts) {
        if (p.part !== 'body') continue;
        const original = p.mesh.material as Material;
        this.fpMaterials.set(p.mesh, original);
        if (!p.mesh.geometry.getAttribute('fpHide')) {
          p.mesh.geometry = p.mesh.geometry.clone();
          p.mesh.geometry.setAttribute('fpHide', headWeights(p.mesh));
        }
        const nm = toNodeMaterial(original);
        nm.maskNode = attribute('fpHide', 'float').lessThan(0.5);
        p.mesh.material = nm;
      }
    } else if (!on && this.fpMaterials) {
      for (const [mesh, m] of this.fpMaterials) {
        (mesh.material as Material).dispose();
        mesh.material = m;
      }
      this.fpMaterials = null;
    }
  }

  /** Spawn / teleport: no cross-fades, no turn, IK offsets cleared. */
  snap(heading: number, stance: Stance): void {
    this.turn.snap(heading);
    this.dir?.snap();
    this.blender.snapStance(stance);
    this.footIk?.reset();
  }

  /** Gives him a musket to hold (lazily; the driver then sets `hold.mode` each frame). */
  equipMusket(): MusketHold | null {
    if (!this.hold) this.hold = new MusketHold(this.model, this.seed);
    return this.hold;
  }

  /** Draw calls this character costs in the main pass at its LOD (debug). */
  drawCalls(): number {
    return (
      this.parts.filter((p) => p.mesh.visible && p.mesh.layers.isEnabled(0)).length +
      (this.hold?.visible ? 1 : 0)
    );
  }

  /**
   * While the pose is held (a far man on a half or quarter rate frame, a paused game) the nodes
   * stop composing and multiplying their matrices: three.js does that for every bone of every
   * man on every frame, about 2 ms of M19's frame on Low. The world matrices from the last frame
   * stay valid, and a parent that moves (a horse) still carries the held man along. Call
   * `setPoseHeld(false)` before changing anything on the character.
   */
  setPoseHeld(held: boolean): void {
    if (held === this.poseHeld) return;
    this.poseHeld = held;
    setMatrixAuto(this.root, !held);
  }
  /** True while `setPoseHeld(true)` is in force. */
  poseHeld = false;

  update(dt: number, place: Placement): void {
    const t0 = performance.now();
    const p = this.params;
    const dir = this.dirEnabled ? this.dir : null;
    dir?.update(dt, p.heading, p.vx, p.vz, this.turn.turning);
    this.turn.step(dt, { viewHeading: p.heading, vx: p.vx, vz: p.vz, moveOffset: dir?.warp });
    const o = this.override;
    const fadeStep = dt / 0.2;
    this.overrideFade = o?.suspendsLocomotion
      ? Math.min(1, this.overrideFade + fadeStep)
      : Math.max(0, this.overrideFade - fadeStep);
    // The model tips over about its feet when a man falls (the driver writes the pitch).
    const tip = Math.abs(this.model.rotation.x);
    const fall = Math.min(1, tip / FALL_PITCH);
    // Turning in place feeds a slow walk through the same ladder. The speed eases in and out.
    const turnSpeed = this.turn.stepWeight * this.stepSpeed;
    const wantSpeed = Math.max(p.speed, turnSpeed);
    if (dt > 0) {
      const tau = wantSpeed > this.smoothSpeed ? SPEED_RISE_S : SPEED_FALL_S;
      this.smoothSpeed += (wantSpeed - this.smoothSpeed) * (1 - Math.exp(-dt / tau));
      if (Math.abs(wantSpeed - this.smoothSpeed) < 0.005) this.smoothSpeed = wantSpeed;
    } else this.smoothSpeed = wantSpeed;
    // A man lying still keeps his pose: no idle clock.
    this.blender.update(fall > 0.98 ? 0 : dt, {
      speed: this.smoothSpeed,
      stance: p.stance,
      reverse: this.turn.reverse,
      dir: dir?.weights,
    });
    const k = 1 - this.overrideFade;
    for (const c of this.blender.clips) {
      const a = this.actions.get(c.name)!;
      a.time = c.time;
      a.setEffectiveWeight(c.weight * k);
    }
    o?.update(this, dt);

    if (this.seat) {
      if (this.root.parent !== this.seat.parent) this.seat.parent.add(this.root);
      const off = this.seat.offset ?? { x: 0, y: 0, z: 0 };
      this.root.position.set(off.x, off.y, off.z);
      this.root.rotation.set(0, this.seat.yaw ?? 0, 0);
    } else {
      this.root.position.set(place.x + this.bodyOffset.x, place.y, place.z + this.bodyOffset.z);
      // Model faces +Z; ADR heading h faces (sin h, 0, -cos h): rotation.y = pi - h.
      this.root.rotation.set(0, Math.PI - this.turn.bodyYaw, 0);
    }
    this.mixer.update(0);
    o?.afterPose?.(this);
    this.animTime += dt;
    const life = this.life;
    if (life && !o && !this.seat) {
      life.apply(
        {
          dt,
          still: 1 - Math.min(1, this.smoothSpeed / 1.5),
          lookGap: wrapAngle(p.heading - this.turn.bodyYaw),
          fall,
        },
        this.lifeNear,
      );
      this.model.position.y = life.bounceY - life.dropY;
    }
    if (
      (this.workAction !== null || this.work?.active) &&
      this.lod <= 2 &&
      !o &&
      !this.seat &&
      fall < 0.05
    )
      (this.work ??= new GunWork()).apply(this.model, dt, this.workAction, this.workT);
    this.hold?.apply(
      dt,
      this.lifeNear && this.lod <= 1 && !o && !this.seat && fall < 0.05,
      life?.flinching ?? false,
    );

    const ik = this.footIk;
    if (ik && this.footIkEnabled && this.ground && p.grounded && !this.seat && !o?.suspendsFootIk) {
      ik.update(dt, this.ground, place.y, 1 - this.overrideFade);
    }
    this.updateMs = performance.now() - t0;
  }

  /** Clip weights > 0, for the panel and `state()`. */
  weights(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [name, a] of this.actions) {
      const w = a.getEffectiveWeight();
      if (w > 0.001) out[name] = Math.round(w * 1000) / 1000;
    }
    return out;
  }

  dispose(): void {
    this.untrackSkin?.();
    this.hold?.dispose();
    this.hold = null;
    this.setOverride(null);
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model);
    this.root.removeFromParent();
    // The renderer keeps a render object per mesh and lets it go only on the mesh's own
    // `dispose` event; geometry and materials are shared with the asset and stay. Without this
    // every man the crowd dropped (a stage swap, the cap, a despawn) kept his meshes, skeleton and
    // bones alive for the page's life (E-21: about 650 skinned meshes a swap in M15).
    for (const p of this.parts) {
      p.mesh.dispose();
      p.mesh.skeleton.dispose();
    }
  }
}
