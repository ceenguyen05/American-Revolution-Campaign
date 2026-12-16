/**
 * The art horse's pivots driven by the kit's gait tables (E-28). One `HorseRig` is one clone
 * of the glb scene: geometry is shared with the cached glb, the material is this horse's own
 * (coat tint).
 *
 * Convention (horse.kit.json `pitchConvention`): rotation.x positive swings the foot toward
 * the nose (-Z). The hip pivot (`leg_FL`) swings `swing * sin(2 pi (cycle + phase))`; the knee
 * or hock pivot bends `-flex * max(0, cos(...))`, so a leg folds while it swings forward and
 * is straight on the stance. A gait change blends the leg angles over BLEND_FRAMES updates.
 *
 * Allocation-free after construction.
 */
import { Color, Mesh, type Material, type Object3D, type Texture } from 'three/webgpu';
import {
  LEG_IDS,
  horseLodFor,
  type GaitTable,
  type HorseKit,
  type KitGait,
  type LegId,
} from './horse-kit';
import type { HorseGait } from './horse-profiles';

/** Updates a gait change takes to blend (about a quarter second at 60 fps). */
export const BLEND_FRAMES = 14;
/** Reins back reuses the walk table at this share. */
const BACK_SCALE = 0.7;
/** The coat the glb is painted in (profile coat of the default bay), for tinting. */
const BAY_REFERENCE = 0x4a2f1e;

interface LegNodes {
  hip: Object3D;
  joint: Object3D;
  front: boolean;
}

export interface TinyMaterial extends Material {
  color?: Color;
  map?: Texture | null;
}

/** What a horse wears over the glb's own coat. */
export interface CoatOptions {
  /** A coat variant texture (the kit's `coatMaps`), replacing the base coat map. */
  map?: Texture | null;
  /** Multiplies the coat (sRGB hex): 0xffffff leaves it, a grey makes a textured coat greyer or darker. */
  tint?: number;
}

/** Tint that turns the glb's baked bay into `coat` (sRGB hex), per linear channel. */
export function coatTint(coat: number, out: Color = new Color()): Color {
  const want = new Color().setHex(coat);
  const ref = new Color().setHex(BAY_REFERENCE);
  const k = (a: number, b: number): number => Math.min(8, Math.max(0.2, a / Math.max(1e-3, b)));
  return out.setRGB(k(want.r, ref.r), k(want.g, ref.g), k(want.b, ref.b));
}

export class HorseRig {
  readonly root: Object3D;
  private readonly legs = {} as Record<LegId, LegNodes>;
  private readonly tail: Object3D | null;
  private readonly lods: Object3D[][] = [[], [], []];
  private readonly materials: Material[] = [];
  private readonly tables: Record<KitGait, GaitTable>;
  private readonly lodDistances: readonly number[];
  private lod = 0;
  private gait: HorseGait = 'halt';
  private prev: HorseGait = 'halt';
  private blend = 1;
  /** Scratch: [hip, joint] of one leg in one gait. */
  private readonly pair: [number, number] = [0, 0];
  readonly stats = { gait: 'halt' as HorseGait, blend: 1, lod: 0, bob: 0 };

  constructor(kit: HorseKit, coat: number, castShadow: boolean, coatOptions: CoatOptions = {}) {
    this.root = kit.scene.clone(true);
    this.tables = kit.data.gaits;
    this.lodDistances = kit.data.lodDistances;
    const tint = coatTint(coat);
    const extra = new Color().setHex(coatOptions.tint ?? 0xffffff);
    // ART-10b: the tack (`horse_tack_LOD<n>`) shares the coat material but keeps its own colours,
    // so it gets an untinted copy: a grey or black coat must not dye the saddle.
    const swapped = new Map<Material, Material>();
    const tack = new Map<Material, Material>();
    this.root.traverse((o) => {
      const m = /_LOD(\d)$/.exec(o.name);
      if (m && this.lods[Number(m[1])]) this.lods[Number(m[1])]!.push(o);
      if (o instanceof Mesh) {
        const src = o.material as Material;
        const isTack = o.name.startsWith('horse_tack');
        const cache = isTack ? tack : swapped;
        let own = cache.get(src);
        if (!own) {
          own = src.clone();
          if (!isTack) {
            const mat = own as TinyMaterial;
            if (mat.map) {
              // A textured coat carries its own colour: no bay-to-coat ratio, only the variant map and the tint.
              if (coatOptions.map) mat.map = coatOptions.map;
              mat.color?.copy(extra);
            } else {
              // Vertex-colour coat (the shipped glb): the bay in COLOR_0, turned to the profile coat.
              mat.color?.multiply(tint).multiply(extra);
            }
          }
          cache.set(src, own);
          this.materials.push(own);
        }
        o.material = own;
        o.castShadow = castShadow;
        o.receiveShadow = true;
      }
    });
    for (const id of LEG_IDS) {
      const hip = this.root.getObjectByName(`leg_${id}`);
      const joint = this.root.getObjectByName(id[0] === 'F' ? `knee_${id}` : `hock_${id}`);
      if (!hip || !joint) throw new Error(`horse glb has no pivots for ${id}`);
      this.legs[id] = { hip, joint, front: id[0] === 'F' };
    }
    this.tail = this.root.getObjectByName('tail') ?? null;
    this.setLod(0);
  }

  /** Shows one LOD level (clamped to what the glb has). */
  setLod(level: number): void {
    const l = Math.max(0, Math.min(2, level | 0));
    this.lod = l;
    for (let i = 0; i < this.lods.length; i++) for (const n of this.lods[i]!) n.visible = i === l;
    this.stats.lod = l;
  }

  /** LOD from the viewer's distance (kit `lodDistances`). */
  setViewerDistance(metres: number): void {
    const l = horseLodFor(metres, this.lodDistances);
    if (l !== this.lod) this.setLod(l);
  }

  /** Hip and joint angle of `leg` in `gait` at stride `cycle` (radians), into `this.pair`. */
  private legAngles(gait: HorseGait, leg: LegId, cycle: number, amp: number): [number, number] {
    const out = this.pair;
    if (gait === 'halt') {
      out[0] = 0;
      out[1] = 0;
      return out;
    }
    const t = this.tables[gait === 'back' ? 'walk' : (gait as KitGait)];
    const scale = (gait === 'back' ? BACK_SCALE : 1) * amp;
    const front = this.legs[leg].front;
    const phi = 2 * Math.PI * (cycle + t.phase[leg]);
    out[0] = (front ? t.swingFront : t.swingHind) * Math.sin(phi) * scale;
    out[1] = -(front ? t.flexFront : t.flexHind) * Math.max(0, Math.cos(phi)) * scale;
    return out;
  }

  /**
   * Poses the pivots. `cycle` is the sim's stride count (fraction = phase), `amp` scales the
   * motion (0 for a dead horse, small for one going down).
   */
  update(gait: HorseGait, cycle: number, amp: number): void {
    if (gait !== this.gait) {
      this.prev = this.gait;
      this.gait = gait;
      this.blend = 0;
    }
    this.blend = Math.min(1, this.blend + 1 / BLEND_FRAMES);
    const w = this.blend * this.blend * (3 - 2 * this.blend);
    for (const id of LEG_IDS) {
      const leg = this.legs[id];
      let h1 = 0;
      let j1 = 0;
      if (w < 1) {
        const p = this.legAngles(this.prev, id, cycle, amp);
        h1 = p[0];
        j1 = p[1];
      }
      const c = this.legAngles(gait, id, cycle, amp);
      leg.hip.rotation.x = h1 + (c[0] - h1) * w;
      leg.joint.rotation.x = j1 + (c[1] - j1) * w;
    }
    // Tail: sways with the stride, streams out a little at the fast gaits.
    const tw = gait === 'halt' || gait === 'back' ? this.tables.walk : this.tables[gait as KitGait];
    const stream = gait === 'canter' || gait === 'gallop' ? -0.5 * tw.tail : 0;
    if (this.tail)
      this.tail.rotation.x =
        gait === 'halt' ? 0 : (stream + tw.tail * Math.sin(2 * Math.PI * (cycle + 0.1))) * amp;
    // Body bob, twice a stride, at the gait's authored height.
    const bob = gait === 'halt' ? 0 : tw.bob * Math.abs(Math.sin(2 * Math.PI * cycle)) * amp;
    this.root.position.y = bob;
    this.stats.gait = gait;
    this.stats.blend = this.blend;
    this.stats.bob = bob;
  }

  /** Current hip rotation of each leg (tests, debug). */
  hipAngles(): Record<LegId, number> {
    const out = {} as Record<LegId, number>;
    for (const id of LEG_IDS) out[id] = this.legs[id].hip.rotation.x;
    return out;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const m of this.materials) m.dispose();
    this.materials.length = 0;
  }
}
