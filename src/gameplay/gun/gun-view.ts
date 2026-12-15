/**
 * What a gun drill looks like (E-19): the sponge-rammer, the cartridge and the linstock moving on
 * the drill's timeline, the muzzle and vent flashes, and the recoil of the piece.
 *
 * The piece is the art prop `pr_gun_6pdr` (set-11-props), placed by the level as a LOD whose
 * levels 0 and 1 carry the tube and the two wheels on their own pivot nodes. On a shot the whole
 * piece rolls back along its trail with the wheels turning, the tube kicks on its trunnions, and
 * the run-up brings it forward again (the far level is one mesh: it only rolls). The tools sit in
 * their own group at the piece's rest position, so they do not roll with it.
 *
 * Cost: three small meshes and two flash sprites per piece, drawn only while a crew works or the
 * piece has just fired; materials and geometry are shared by every piece. Nothing allocates per frame.
 */
import {
  AdditiveBlending,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicNodeMaterial,
  MeshStandardNodeMaterial,
  SphereGeometry,
  Sprite,
  SpriteNodeMaterial,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three/webgpu';
import { color, float, mix, uv } from 'three/tsl';
import type { DrillProps, Pt } from './gun-drill';
import type { GunPiece } from './gun-crew';
import { CARTRIDGE, GUN_POINTS, LINSTOCK, RECOIL, STAFF } from './gun-tuning';

/** The prop's moving parts, of every detail level that has them. */
export interface GunNodes {
  barrels: Object3D[];
  wheels: Object3D[];
}

/** Finds the pivot nodes by the art kit's names (`..._barrel`, `..._wheel_negx`, `..._wheel_posx`). */
export function findNodes(root: Object3D): GunNodes {
  const out: GunNodes = { barrels: [], wheels: [] };
  root.traverse((n) => {
    if (/_barrel$/.test(n.name)) out.barrels.push(n);
    else if (/_wheel_(negx|posx)$/.test(n.name)) out.wheels.push(n);
  });
  return out;
}

/** The pose a piece is drawn in: where it stands, its turn on the trail and how far it has rolled. */
export interface RecoilPose {
  x: number;
  z: number;
  /** Added to the placed prop's rotation about +Y. */
  yaw: number;
  /** Turn of each wheel about its hub (model +X), radians. */
  wheel: number;
}

/** Rest position `(x, z)`, gun frame rotation, recoil 0..1 and the trail swing to the drawn pose. */
export function recoilPose(
  x: number,
  z: number,
  rotY: number,
  recoil: number,
  yaw: number,
  out: RecoilPose,
): RecoilPose {
  // The carriage rolls toward the trail (+Z in the gun frame): x' = z sin r, z' = z cos r.
  const back = RECOIL.back * recoil;
  out.x = x + back * Math.sin(rotY);
  out.z = z + back * Math.cos(rotY);
  out.yaw = yaw;
  // Rolling toward the model's -Z turns the wheels negatively about its +X.
  out.wheel = -back / GUN_POINTS.wheelRadius;
  return out;
}

const UP = new Vector3(0, 1, 0);
const tmpA = new Vector3();
const tmpB = new Vector3();

/** Stands a unit-Y stick (centred, `length` m) between two points. */
export function placeStick(obj: Object3D, base: Pt, tip: Pt, length: number): void {
  tmpA.set(base.x, base.y, base.z);
  tmpB.set(tip.x, tip.y, tip.z);
  tmpB.sub(tmpA);
  const d = tmpB.length();
  if (d < 1e-5) return;
  obj.position.set((base.x + tip.x) / 2, (base.y + tip.y) / 2, (base.z + tip.z) / 2);
  obj.quaternion.setFromUnitVectors(UP, tmpB.multiplyScalar(1 / d));
  obj.scale.set(1, d / length, 1);
}

/** Geometry and materials shared by every piece's tools. */
export class GunKit {
  readonly stick: BufferGeometry;
  readonly head: BufferGeometry;
  readonly linstock: BufferGeometry;
  readonly cartridge: BufferGeometry;
  readonly tip: BufferGeometry;
  readonly wood = new MeshStandardNodeMaterial({ color: 0x6a4e2c, roughness: 0.85, metalness: 0 });
  readonly sponge = new MeshStandardNodeMaterial({ color: 0x3b3328, roughness: 1, metalness: 0 });
  readonly paper = new MeshStandardNodeMaterial({ color: 0xcdbf9b, roughness: 0.95, metalness: 0 });
  readonly match = new MeshBasicNodeMaterial({ color: 0xff7a2a, toneMapped: false });
  readonly flash: SpriteNodeMaterial;

  constructor() {
    this.stick = new CylinderGeometry(STAFF.radius, STAFF.radius, STAFF.length, 6);
    this.head = new CylinderGeometry(STAFF.headRadius, STAFF.headRadius, STAFF.headLength, 8);
    this.linstock = new CylinderGeometry(LINSTOCK.radius, LINSTOCK.radius, LINSTOCK.length, 6);
    this.cartridge = new CylinderGeometry(CARTRIDGE.radius, CARTRIDGE.radius, CARTRIDGE.length, 8);
    this.tip = new SphereGeometry(0.03, 6, 4);
    // A bright core with an orange fall-off; additive, no depth write, one cheap sprite.
    const flash = new SpriteNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    const p = uv().sub(0.5).mul(2);
    const core = float(1).sub(p.length()).clamp(0, 1).pow(2);
    flash.colorNode = mix(color(1.0, 0.45, 0.12), color(1.0, 0.95, 0.7), core).mul(core.mul(3.5));
    flash.opacityNode = core;
    this.flash = flash;
  }

  dispose(): void {
    for (const g of [this.stick, this.head, this.linstock, this.cartridge, this.tip]) g.dispose();
    for (const m of [this.wood, this.sponge, this.paper, this.match, this.flash] as Material[])
      m.dispose();
  }
}

/** Frames the tools and flashes are drawn at near-zero size so their shaders compile with the scene. */
const WARM_FRAMES = 2;
/** Muzzle flash lit for this long after the touch-off, s; the vent's is shorter. */
const MUZZLE_FLASH = 0.09;
const VENT_FLASH = 0.06;

export class GunPieceView {
  readonly tools = new Group();
  private readonly staff = new Group();
  private readonly linstock = new Group();
  private readonly cartridge: Mesh;
  private readonly muzzleFlash: Sprite;
  private readonly ventFlash: Sprite;
  private readonly nodes: GunNodes;
  private readonly baseRotY: number;
  private readonly pose: RecoilPose = { x: 0, z: 0, yaw: 0, wheel: 0 };
  private warm = WARM_FRAMES;
  /** Test hook: keeps the muzzle flash lit (as `musket.holdFlash`). */
  holdFlash = false;

  constructor(
    readonly piece: GunPiece,
    readonly root: Object3D,
    kit: GunKit,
  ) {
    this.nodes = findNodes(root);
    this.baseRotY = root.rotation.y;
    const stick = new Mesh(kit.stick, kit.wood);
    const head = new Mesh(kit.head, kit.sponge);
    head.position.y = STAFF.length / 2;
    this.staff.add(stick, head);
    const ls = new Mesh(kit.linstock, kit.wood);
    const tip = new Mesh(kit.tip, kit.match);
    tip.position.y = LINSTOCK.length / 2;
    this.linstock.add(ls, tip);
    this.cartridge = new Mesh(kit.cartridge, kit.paper);
    this.cartridge.rotation.x = Math.PI / 2;
    for (const m of [stick, head, ls, tip, this.cartridge]) {
      m.castShadow = false;
      m.receiveShadow = false;
      m.frustumCulled = false;
    }
    this.tools.name = 'gun-tools';
    this.tools.position.set(piece.site.x, piece.site.y, piece.site.z);
    this.tools.rotation.y = piece.site.rotY;
    this.tools.add(this.staff, this.linstock, this.cartridge);
    this.muzzleFlash = new Sprite(kit.flash);
    this.ventFlash = new Sprite(kit.flash);
    // On the prop, in its own frame (muzzle toward +Z: the gun frame turned half round).
    const m = GUN_POINTS.muzzle;
    const v = GUN_POINTS.vent;
    this.muzzleFlash.position.set(-m.x, m.y, -m.z + 0.3);
    this.ventFlash.position.set(-v.x, v.y + 0.08, -v.z);
    this.muzzleFlash.name = 'gun-flash';
    this.ventFlash.name = 'gun-flash';
    root.add(this.muzzleFlash, this.ventFlash);
    this.hideAll();
  }

  private hideAll(): void {
    this.staff.visible = false;
    this.linstock.visible = false;
    this.cartridge.visible = false;
    this.muzzleFlash.visible = false;
    this.ventFlash.visible = false;
  }

  /** Adds the tools to the level (the prop's parent). */
  mount(parent: Object3D): void {
    parent.add(this.tools);
  }

  /** Per rendered frame: the piece, its tools and flashes at the drill's moment. */
  update(): void {
    const p = this.piece;
    const d = p.drill;
    if (this.warm > 0) {
      // Compile the tools' and flashes' shaders while nothing is firing: drawn, but tiny.
      this.warm--;
      this.staff.visible = this.linstock.visible = this.cartridge.visible = true;
      this.muzzleFlash.visible = this.ventFlash.visible = true;
      for (const o of [this.staff, this.linstock, this.cartridge]) o.scale.setScalar(1e-4);
      this.muzzleFlash.scale.setScalar(1e-4);
      this.ventFlash.scale.setScalar(1e-4);
      if (this.warm > 0) return;
      this.hideAll();
    }
    const shown = p.lod !== 'audio';
    const full = p.lod === 'full';
    // Recoil is part of the piece, so it shows whenever the piece is drawn at all.
    const rp = recoilPose(
      p.site.x,
      p.site.z,
      p.site.rotY,
      shown ? d.recoil01 : 0,
      full ? p.props.yaw : 0,
      this.pose,
    );
    this.root.position.x = rp.x;
    this.root.position.z = rp.z;
    this.root.rotation.y = this.baseRotY + rp.yaw;
    for (const w of this.nodes.wheels) w.rotation.x = rp.wheel;
    const nod = shown ? -RECOIL.nod * d.nod01 : 0;
    for (const b of this.nodes.barrels) b.rotation.x = nod;
    // Flashes.
    const age = shown ? d.flashAge : -1;
    const hold = this.holdFlash && shown;
    this.muzzleFlash.visible = hold || (age >= 0 && age < MUZZLE_FLASH);
    this.ventFlash.visible = hold || (age >= 0 && age < VENT_FLASH);
    if (this.muzzleFlash.visible) {
      const k = hold ? 1 : 1 - age / MUZZLE_FLASH;
      this.muzzleFlash.scale.setScalar(1.2 + 1.2 * k);
    }
    if (this.ventFlash.visible)
      this.ventFlash.scale.setScalar(hold ? 0.5 : 0.35 + 0.25 * (1 - age / VENT_FLASH));
    // Tools.
    this.tools.visible = full;
    if (!full) {
      this.staff.visible = this.linstock.visible = this.cartridge.visible = false;
      return;
    }
    this.placeTools(p.props);
  }

  private placeTools(props: DrillProps): void {
    this.staff.visible = true;
    placeStick(this.staff, props.staffBase, props.staffTip, STAFF.length);
    this.linstock.visible = props.linstockOn;
    if (props.linstockOn)
      placeStick(this.linstock, props.linstockBase, props.linstockTip, LINSTOCK.length);
    this.cartridge.visible = props.cartridgeOn;
    if (props.cartridgeOn)
      this.cartridge.position.set(props.cartridge.x, props.cartridge.y, props.cartridge.z);
    // Scale a cartridge back to full size after the warm-up shrink.
    this.cartridge.scale.set(1, 1, 1);
  }

  /** Puts the piece back at its rest pose and removes what was added. */
  dispose(): void {
    this.root.position.x = this.piece.site.x;
    this.root.position.z = this.piece.site.z;
    this.root.rotation.y = this.baseRotY;
    for (const n of [...this.nodes.wheels, ...this.nodes.barrels]) n.rotation.x = 0;
    this.muzzleFlash.removeFromParent();
    this.ventFlash.removeFromParent();
    this.tools.removeFromParent();
  }
}
