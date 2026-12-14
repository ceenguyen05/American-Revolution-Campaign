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
  BufferAttribute,
  Group,
  Skeleton,
  SkinnedMesh,
  type BufferGeometry,
  type Material,
  type MeshStandardMaterial,
  type Object3D,
  type WebGPURenderer,
} from 'three/webgpu';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PackLoader } from '../../core/assets/pack-loader';
import type { TierId } from '../../core/assets/pack-format';
import { log } from '../../core/log';
import type { CharacterAsset } from '../../render/anim/assets';
import { loadPackGltf } from '../../render/pack-gltf';
import type { PoolEntry, PoolHead, PoolManifest } from './pool-source';

const LOD_FACE_RE = /_LOD[23]_/;
/** An outfit mesh name: `<outfit>_LOD<n>_<part>`. */
const LOD_PART_RE = /_LOD\d_/;
const LOD_OF_RE = /_LOD(\d)_/;
/** Outfit parts of one material are drawn as one mesh from this LOD on (LOD0 stays as built). */
export const MERGE_FROM_LOD = 1;

/** Garment materials per colourway, shared by every member wearing it. */
export class ColorwayMaterials {
  private readonly made = new Map<string, Material>();
  private readonly partOfMaterial = new Map<string, string>();
  /** Joined outfit geometry by the source geometries it joins (null: they could not be joined). */
  readonly merged = new Map<string, BufferGeometry | null>();
  /** Meshes (draws) the joining took off the men composed so far (debug). */
  mergedAway = 0;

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

  /**
   * ART-27: the skin material of a colourway that tints skin (`skinTint`, a linear RGB factor,
   * the tea-party disguise), or `original` itself when it does not. One clone per original and
   * colourway, shared by the members who wear it; the shared head material is never changed.
   */
  skin(original: Material, colorway: string): Material {
    const tint = this.manifest.colorways[colorway]?.skinTint;
    if (!tint) return original;
    const key = `skin/${colorway}/${original.uuid}`;
    let m = this.made.get(key);
    if (!m) {
      const c = original.clone() as MeshStandardMaterial;
      c.color.setRGB(c.color.r * tint[0], c.color.g * tint[1], c.color.b * tint[2]);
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
    for (const g of this.merged.values()) g?.dispose();
    this.merged.clear();
  }
}

/** Pack path of the hair glb an entry wears (ART-26), or null for a bare head: the `.hair-<variant>.glb` in its file list, else the head's default. */
export function hairPathOf(entry: PoolEntry, head: PoolHead | undefined): string | null {
  for (const lod of entry.lods)
    for (const f of lod.files) if (/\.hair-[^/]+\.glb$/.test(f)) return f;
  return head?.hair?.glb ?? null;
}

export interface ComposeSources {
  /** The entry's head glb scene (skeleton plus head parts). */
  head: Object3D;
  /** The hair glb scene (hair meshes per LOD skinned to the head's bones), or null/absent for a bare head. */
  hair?: Object3D | null;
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

/** True when two skinned meshes are bound to the same bones with the same inverse bind matrices. */
function sameBinding(a: SkinnedMesh, b: SkinnedMesh): boolean {
  const ab = a.skeleton.bones;
  const bb = b.skeleton.bones;
  if (ab.length !== bb.length || !a.bindMatrix.equals(b.bindMatrix)) return false;
  for (let i = 0; i < ab.length; i++) {
    if (ab[i]!.name !== bb[i]!.name) return false;
    if (!a.skeleton.boneInverses[i]!.equals(b.skeleton.boneInverses[i]!)) return false;
  }
  return true;
}

/**
 * mergeGeometries over what the geometries have in common: the glb parts do not all carry the
 * same optional attributes (`tangent`), and a mismatch would make three log an error and fail.
 */
export function mergeCommon(geometries: BufferGeometry[]): BufferGeometry | null {
  const first = geometries[0]!;
  const names = Object.keys(first.attributes).filter((n) =>
    geometries.every((g) => g.attributes[n] !== undefined),
  );
  if (!geometries.every((g) => (g.index !== null) === (first.index !== null))) return null;
  // Quantised glb parts may store one attribute as Int16 and another part's as Float32 (uv,
  // position): attributes that differ in storage are widened to Float32 (skin indices to Uint16).
  const unify = new Set<string>();
  for (const n of names) {
    const a = first.attributes[n]!;
    for (const g of geometries) {
      const b = g.attributes[n]!;
      if (
        a.array.constructor !== b.array.constructor ||
        a.normalized !== b.normalized ||
        a.itemSize !== b.itemSize
      )
        unify.add(n);
    }
  }
  const trimmed = geometries.map((g) => {
    if (Object.keys(g.attributes).length === names.length && unify.size === 0) return g;
    const c = g.clone();
    for (const n of Object.keys(c.attributes)) if (!names.includes(n)) c.deleteAttribute(n);
    for (const n of unify) {
      const src = c.attributes[n]!;
      const wide =
        n === 'skinIndex'
          ? new Uint16Array(src.count * src.itemSize)
          : new Float32Array(src.count * src.itemSize);
      for (let v = 0; v < src.count; v++) {
        wide[v * src.itemSize] = src.getX(v);
        if (src.itemSize > 1) wide[v * src.itemSize + 1] = src.getY(v);
        if (src.itemSize > 2) wide[v * src.itemSize + 2] = src.getZ(v);
        if (src.itemSize > 3) wide[v * src.itemSize + 3] = src.getW(v);
      }
      c.setAttribute(n, new BufferAttribute(wide, src.itemSize));
    }
    return c;
  });
  const joined = mergeGeometries(trimmed);
  for (let i = 0; i < trimmed.length; i++) if (trimmed[i] !== geometries[i]) trimmed[i]!.dispose();
  return joined;
}

/** The joined geometry of parts that share a binding (cached by its sources), or null if they cannot join. */
function joinGeometries(
  sources: SkinnedMesh[],
  materials: ColorwayMaterials,
): BufferGeometry | null {
  const first = sources[0]!;
  if (!sources.every((s) => sameBinding(first, s))) return null;
  const key = sources.map((s) => s.geometry.uuid).join('+');
  let geometry = materials.merged.get(key);
  if (geometry === undefined) {
    geometry = mergeCommon(sources.map((s) => s.geometry));
    materials.merged.set(key, geometry);
  }
  return geometry;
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
  // ART-25: a child is a head on the adult rig scaled as a whole (civilian-boy: 0.74).
  if (head.scale !== undefined && head.scale > 0 && head.scale !== 1)
    root.scale.setScalar(head.scale);
  const meshes = skinnedMeshes(root);
  const skeleton = meshes[0]?.skeleton;
  if (!skeleton) throw new Error(`head ${entry.head}: no skinned mesh`);
  let skin: Material | null = null;
  for (const m of meshes) {
    const mat = m.material as Material;
    if (mat.name === head.skinMaterial) {
      // The face and the body share one (tinted) skin material, so face and hands match.
      skin = materials.skin(mat, entry.colorway);
      m.material = skin;
    }
  }
  const byName = new Map(skeleton.bones.map((b) => [b.name, b]));
  let unbound = 0;
  const added: string[] = [];
  const add = (
    source: SkinnedMesh,
    material: Material,
    geometry: BufferGeometry = source.geometry,
  ): void => {
    const mesh = new SkinnedMesh(geometry, material);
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
  // ART-26: the hair is its own file now; each mesh binds to the head's skeleton and keeps its own material.
  if (src.hair) for (const s of skinnedMeshes(src.hair)) add(s, s.material as Material);
  // ART-24: parts this colourway does not wear (a bare-headed man: `hide: ['hat']`) are not composed.
  const hidden = manifest.colorways[entry.colorway]?.hide ?? [];
  // Perf (Low audit): from MERGE_FROM_LOD on, the outfit parts of one LOD that wear the same
  // material are one mesh (one draw instead of several). The joined geometry is cached per outfit.
  const pending = new Map<string, Array<{ source: SkinnedMesh; material: Material }>>();
  for (const s of skinnedMeshes(src.outfit)) {
    const isBody = s.name.endsWith('_body');
    if (!isBody && hidden.some((part) => s.name.endsWith(`_${part}`) && LOD_PART_RE.test(s.name)))
      continue;
    const material = isBody
      ? (skin ?? (s.material as Material))
      : materials.get(s.material as Material, entry.colorway);
    const lod = Number(LOD_OF_RE.exec(s.name)?.[1] ?? 0);
    if (lod < MERGE_FROM_LOD) {
      add(s, material);
      continue;
    }
    const key = `${lod}|${material.uuid}`;
    const group = pending.get(key);
    if (group) group.push({ source: s, material });
    else pending.set(key, [{ source: s, material }]);
  }
  for (const group of pending.values()) {
    const first = group[0]!;
    const joined =
      group.length > 1
        ? joinGeometries(
            group.map((p) => p.source),
            materials,
          )
        : null;
    if (joined) {
      add(first.source, first.material, joined);
      materials.mergedAway += group.length - 1;
    } else for (const p of group) add(p.source, p.material);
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
  /** Men seen waiting for a held pack; their files start the moment it is released. */
  private readonly heldEntries = new Set<string>();
  /** Files requested, files in, templates composed, failures (debug). */
  readonly stats = { requested: 0, loaded: 0, composed: 0, failed: 0, mergedMeshes: 0 };

  constructor(private readonly opts: DresserOptions) {}

  /** The loader's hold (a test may pass no loader at all). */
  private packHeld(path: string): boolean {
    return this.opts.packs?.isHeld(path) === true;
  }

  /** True while the pack holding `path` is being downloaded whole in the background. */
  private held(path: string): boolean {
    return !this.files.has(path) && this.packHeld(path);
  }

  private file(path: string): void {
    if (this.files.has(path) || this.packHeld(path)) return;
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
    const hair = hairPathOf(entry, head);
    if (hair) this.file(hair);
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
    // The hair: wait for it; if its file failed the man is made bald rather than left a placeholder.
    const hairPath = hairPathOf(entry, head);
    const hair = hairPath ? this.loaded.get(hairPath) : undefined;
    if (hairPath && !hair && !this.failed.has(hairPath)) return null;
    let mats = this.materials.get(pool);
    if (!mats) {
      mats = new ColorwayMaterials(m);
      this.materials.set(pool, mats);
    }
    try {
      const composed = composeMember(
        { head: h.scene, outfit: o.scene, base: base.template, hair: hair?.scene ?? null },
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
      let away = 0;
      for (const set of this.materials.values()) away += set.mergedAway;
      this.stats.mergedMeshes = away;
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
  status(entry: PoolEntry, pool: string): 'ready' | 'loading' | 'failed' | 'none' | 'deferred' {
    if (this.assets.has(entry.id)) return 'ready';
    if (this.failed.has(entry.id)) return 'failed';
    const m = this.opts.manifests.get(pool);
    const head = m?.heads[entry.head];
    const outfit = m?.outfits[entry.outfit];
    if (!m || !head || !outfit) return 'none';
    if (this.failed.has(head.glb) || this.failed.has(outfit.glb)) return 'failed';
    // E-next: the pack is coming whole in the background; do not fetch its files one by one now.
    const hairHeld = hairPathOf(entry, head);
    if (this.held(head.glb) || this.held(outfit.glb) || (hairHeld && this.held(hairHeld))) {
      this.heldEntries.add(entry.id);
      return 'deferred';
    }
    if (this.heldEntries.delete(entry.id)) this.preload(entry, pool);
    if (m.base.character !== this.opts.base.id) {
      const b = this.bases.get(m.base.character);
      if (b === null || (b === undefined && !this.opts.loadBase)) return 'failed';
      if (!b || b === 'loading') return 'loading';
    }
    const hairPath = hairPathOf(entry, head);
    if (hairPath && !this.loaded.has(hairPath) && !this.failed.has(hairPath)) return 'loading';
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
