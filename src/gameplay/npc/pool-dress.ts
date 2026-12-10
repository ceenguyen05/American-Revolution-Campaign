/**
 * Dressed pool members at runtime (E-11c): turns a pool entry (ART-06a manifest) into a
 * `CharacterAsset` the animation system can clone, the way tools/check_pool.mjs composes a
 * member: a clone of the entry's head glb (its skeleton and head parts at LOD0 and LOD1), the
 * outfit's skinned meshes bound to that skeleton by bone name (the outfit's body wears the
 * head's skin material, so neck and hands match the face), the base character's LOD2 and LOD3
 * face parts, and garment materials cloned once per colourway (`material.color` and
 * `sheenColor` from the manifest) and shared by every member in that colourway.
 *
 * `composeMember` is pure over loaded scenes (unit tested with synthetic rigs). `PoolDresser`
 * does the loading: heads and outfits come from packs through the shared glTF loader at the
 * preset's texture tier, once per file, in the background; `request` returns the asset when
 * its parts are in and null while they load (the crowd keeps a placeholder meanwhile).
 */
import {
  Group,
  Skeleton,
  SkinnedMesh,
  type Material,
  type MeshStandardMaterial,
  type Object3D,
  type WebGPURenderer,
} from 'three/webgpu';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import type { PackLoader } from '../../core/assets/pack-loader';
import type { TierId } from '../../core/assets/pack-format';
import { log } from '../../core/log';
import type { CharacterAsset } from '../../render/anim/assets';
import { loadPackGltf } from '../../render/pack-gltf';
import type { PoolEntry, PoolManifest } from './pool-source';

const LOD_FACE_RE = /_LOD[23]_/;

/** Garment materials per colourway, shared by every member wearing it. */
export class ColorwayMaterials {
  private readonly made = new Map<string, Material>();
  private readonly partOfMaterial = new Map<string, string>();

  constructor(private readonly manifest: PoolManifest) {
    for (const outfit of Object.values(manifest.outfits))
      for (const [part, material] of Object.entries(outfit.materials))
        this.partOfMaterial.set(material, part);
  }

  /** The material of `original` in `colorway`, or `original` itself for an uncoloured part. */
  get(original: Material, colorway: string): Material {
    const part = this.partOfMaterial.get(original.name);
    const color = part ? this.manifest.colorways[colorway]?.parts[part] : undefined;
    if (!part || !color) return original;
    const key = `${colorway}/${part}`;
    let m = this.made.get(key);
    if (!m) {
      const c = original.clone() as MeshStandardMaterial & {
        sheenColor?: MeshStandardMaterial['color'];
      };
      c.color.setRGB(...color.baseColorFactor);
      if (color.sheenColorFactor && c.sheenColor) c.sheenColor.setRGB(...color.sheenColorFactor);
      c.name = `${original.name}@${colorway}`;
      this.made.set(key, c);
      m = c;
    }
    return m;
  }

  get count(): number {
    return this.made.size;
  }

  dispose(): void {
    for (const m of this.made.values()) m.dispose();
    this.made.clear();
  }
}

export interface ComposeSources {
  /** The entry's head glb scene (skeleton plus head parts). */
  head: Object3D;
  /** The outfit glb scene (body and garment meshes per LOD, same bone names). */
  outfit: Object3D;
  /** The base character's scene (supplies the LOD2 and LOD3 face parts). */
  base: Object3D;
}

export interface Composed {
  template: Group;
  /** Bones of an added mesh the head's skeleton lacks (0 for a well-formed pool). */
  unbound: number;
  /** Mesh names in the template, by LOD, for tests and the panel. */
  meshes: string[];
}

function skinnedMeshes(root: Object3D): SkinnedMesh[] {
  const out: SkinnedMesh[] = [];
  root.traverse((o) => {
    if ((o as SkinnedMesh).isSkinnedMesh) out.push(o as SkinnedMesh);
  });
  return out;
}

/**
 * One member's template. `head` is cloned (its skeleton is the member's); outfit and base
 * meshes share their geometry and are bound to the clone's bones.
 */
export function composeMember(
  src: ComposeSources,
  entry: PoolEntry,
  manifest: PoolManifest,
  materials: ColorwayMaterials,
): Composed {
  const head = manifest.heads[entry.head];
  if (!head) throw new Error(`pool ${manifest.id}: no head ${entry.head}`);
  const root = cloneSkinned(src.head) as Group;
  const meshes = skinnedMeshes(root);
  const skeleton = meshes[0]?.skeleton;
  if (!skeleton) throw new Error(`head ${entry.head}: no skinned mesh`);
  let skin: Material | null = null;
  for (const m of meshes) {
    const mat = m.material as Material;
    if (mat.name === head.skinMaterial) skin = mat;
  }
  const byName = new Map(skeleton.bones.map((b) => [b.name, b]));
  let unbound = 0;
  const added: string[] = [];
  const add = (source: SkinnedMesh, material: Material): void => {
    const mesh = new SkinnedMesh(source.geometry, material);
    mesh.name = source.name;
    const bones = source.skeleton.bones.map((b) => {
      const own = byName.get(b.name);
      if (!own) unbound++;
      return own ?? b;
    });
    root.add(mesh);
    mesh.bind(new Skeleton(bones, source.skeleton.boneInverses), source.bindMatrix);
    added.push(mesh.name);
  };
  for (const s of skinnedMeshes(src.outfit)) {
    const isBody = s.name.endsWith('_body');
    add(
      s,
      isBody
        ? (skin ?? (s.material as Material))
        : materials.get(s.material as Material, entry.colorway),
    );
  }
  for (const s of skinnedMeshes(src.base))
    if (LOD_FACE_RE.test(s.name) && !s.name.endsWith('_body')) add(s, s.material as Material);
  return { template: root, unbound, meshes: [...meshes.map((m) => m.name), ...added] };
}

export interface DresserOptions {
  renderer: WebGPURenderer | null;
  packs: PackLoader;
  /** Texture tier for heads and fabric (the preset's). */
  tier: TierId;
  /** The loaded base character (hero_m): skeleton rest pose, LOD2/3 face parts, animation set. */
  base: CharacterAsset;
  manifests: ReadonlyMap<string, PoolManifest>;
  /**
   * E-30: loads another base character (a manifest whose `base.character` is not `base.id`,
   * e.g. `hero_f` with `loco_base_f`). Without it such pools stay placeholders.
   */
  loadBase?: (character: string) => Promise<CharacterAsset | null>;
  /** Test seam: replaces the pack glTF load. */
  load?: (path: string) => Promise<{ scene: Object3D }>;
}

export class PoolDresser {
  private readonly files = new Map<string, Promise<{ scene: Object3D }>>();
  private readonly loaded = new Map<string, { scene: Object3D }>();
  private readonly assets = new Map<string, CharacterAsset>();
  private readonly materials = new Map<string, ColorwayMaterials>();
  private readonly failed = new Set<string>();
  private readonly bases = new Map<string, CharacterAsset | null | 'loading'>();
  /** Files requested, files in, templates composed, failures (debug). */
  readonly stats = { requested: 0, loaded: 0, composed: 0, failed: 0 };

  constructor(private readonly opts: DresserOptions) {}

  private file(path: string): void {
    if (this.files.has(path)) return;
    this.stats.requested++;
    const load =
      this.opts.load ??
      (async (p: string) => {
        const r = await loadPackGltf(this.opts.renderer, this.opts.packs, p, this.opts.tier);
        return { scene: r.gltf.scene };
      });
    this.files.set(
      path,
      load(path).then(
        (g) => {
          this.loaded.set(path, g);
          this.stats.loaded++;
          return g;
        },
        (error: unknown) => {
          this.failed.add(path);
          this.stats.failed++;
          log.warn(`pool file ${path} failed`, error);
          throw error;
        },
      ),
    );
    // A failure is handled by `request` staying null; keep it from surfacing unhandled.
    this.files.get(path)!.catch(() => undefined);
  }

  /** The base character of a manifest: the shared one, or an extra one loading (null until in). */
  private baseFor(m: PoolManifest): CharacterAsset | null {
    const id = m.base.character;
    if (id === this.opts.base.id) return this.opts.base;
    const have = this.bases.get(id);
    if (have === undefined && this.opts.loadBase) {
      this.bases.set(id, 'loading');
      this.opts.loadBase(id).then(
        (a) => this.bases.set(id, a),
        (error: unknown) => {
          log.warn(`base character ${id} failed`, error);
          this.bases.set(id, null);
        },
      );
    }
    return have && have !== 'loading' ? have : null;
  }

  /** Starts loading what `entry` needs (head and outfit) without composing. */
  preload(entry: PoolEntry, pool: string): void {
    const m = this.opts.manifests.get(pool);
    if (m) this.baseFor(m);
    const head = m?.heads[entry.head];
    const outfit = m?.outfits[entry.outfit];
    if (head) this.file(head.glb);
    if (outfit) this.file(outfit.glb);
  }

  /**
   * The asset for `entry`, or null while its files load (or when one failed: the man stays a
   * placeholder). Composed on the call after the files arrive.
   */
  request(entry: PoolEntry, pool: string): CharacterAsset | null {
    const have = this.assets.get(entry.id);
    if (have) return have;
    if (this.failed.has(entry.id)) return null;
    const m = this.opts.manifests.get(pool);
    const head = m?.heads[entry.head];
    const outfit = m?.outfits[entry.outfit];
    if (!m || !head || !outfit) return null;
    this.preload(entry, pool);
    if (this.failed.has(head.glb) || this.failed.has(outfit.glb)) return null;
    const h = this.loaded.get(head.glb);
    const o = this.loaded.get(outfit.glb);
    const base = this.baseFor(m);
    if (!h || !o || !base) return null;
    let mats = this.materials.get(pool);
    if (!mats) {
      mats = new ColorwayMaterials(m);
      this.materials.set(pool, mats);
    }
    try {
      const composed = composeMember(
        { head: h.scene, outfit: o.scene, base: base.template },
        entry,
        m,
        mats,
      );
      if (composed.unbound > 0)
        log.warn(`pool member ${entry.id}: ${composed.unbound} bones unbound`);
      const asset: CharacterAsset = {
        id: entry.id,
        template: composed.template,
        set: base.set,
        tier: base.tier,
        skin: null,
      };
      this.assets.set(entry.id, asset);
      this.stats.composed++;
      return asset;
    } catch (error) {
      this.failed.add(entry.id);
      this.stats.failed++;
      log.warn(`pool member ${entry.id} failed`, error);
      return null;
    }
  }

  /**
   * Where `entry` stands: 'ready' (composed, or both files in), 'loading', 'failed' (a file or
   * the composition failed: the man stays a placeholder for good) or 'none' (no such head or
   * outfit in the manifest). Does not compose.
   */
  status(entry: PoolEntry, pool: string): 'ready' | 'loading' | 'failed' | 'none' {
    if (this.assets.has(entry.id)) return 'ready';
    if (this.failed.has(entry.id)) return 'failed';
    const m = this.opts.manifests.get(pool);
    const head = m?.heads[entry.head];
    const outfit = m?.outfits[entry.outfit];
    if (!m || !head || !outfit) return 'none';
    if (this.failed.has(head.glb) || this.failed.has(outfit.glb)) return 'failed';
    if (m.base.character !== this.opts.base.id) {
      const b = this.bases.get(m.base.character);
      if (b === null || (b === undefined && !this.opts.loadBase)) return 'failed';
      if (!b || b === 'loading') return 'loading';
    }
    return this.loaded.has(head.glb) && this.loaded.has(outfit.glb) ? 'ready' : 'loading';
  }

  /** Files still loading. */
  get pending(): number {
    return this.files.size - this.loaded.size - this.failed.size;
  }

  dispose(): void {
    for (const a of this.assets.values()) disposeTemplate(a.template);
    this.assets.clear();
    for (const g of this.loaded.values()) disposeScene(g.scene);
    this.loaded.clear();
    for (const m of this.materials.values()) m.dispose();
    this.materials.clear();
  }
}

/** Composed templates share geometry and materials with the loaded files; only skeletons go. */
function disposeTemplate(root: Object3D): void {
  for (const m of skinnedMeshes(root)) m.skeleton.dispose();
}

function disposeScene(root: Object3D): void {
  root.traverse((o) => {
    const mesh = o as SkinnedMesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    const mat = mesh.material as Material | Material[];
    for (const m of Array.isArray(mat) ? mat : [mat]) {
      for (const v of Object.values(m)) {
        if (v && typeof v === 'object' && (v as { isTexture?: boolean }).isTexture)
          (v as { dispose(): void }).dispose();
      }
      m.dispose();
    }
  });
}
