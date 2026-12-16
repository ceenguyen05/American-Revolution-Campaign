/**
 * The environment kits (ART-11 and ART-12): `env.kit.json`, `env2.kit.json` and
 * `env-boston.kit.json`, `env-frontier.kit.json` and `env-saratoga.kit.json` list every landmark, building, wall, fence and tree with its glb, LOD
 * nodes, anchors, colliders and (for trees) the impostor. They are read through the pack
 * loader, so the real packs (`set-05-lexington`, `set-04-boston`, `set-03-frontier`, `set-08-saratoga`) answer when they hold the
 * file and the staged pipeline output (the `dev` pack) answers until then.
 *
 * Rendering helpers: `loadKitModel` loads a glb at the preset's texture tier (with the
 * pack loader's Low fallback); `buildingLod` wraps the LOD0..2 nodes of a landmark in a
 * three.js `LOD`; trees go to `TreeField` (tree-field.ts).
 */
import { LOD, Matrix4, Mesh, type Object3D, type WebGPURenderer } from 'three/webgpu';
import type { PackLoader } from '../../core/assets/pack-loader';
import type { TierId } from '../../core/assets/pack-format';
import { log } from '../../core/log';
import { loadPackGltf } from '../pack-gltf';

export const KIT_FILES: readonly string[] = [
  'env/env.kit.json',
  'env/env2.kit.json',
  'env-boston/env-boston.kit.json',
  'env-frontier/env-frontier.kit.json',
  'env-saratoga/env-saratoga.kit.json',
  'env-props/env-props.kit.json',
  'env-delaware/env-delaware.kit.json',
  'env-carolinas/env-carolinas.kit.json',
  'env-newyork/env-newyork.kit.json',
  'env-yorktown/env-yorktown.kit.json',
];

export interface KitLod {
  node: string;
  tris: number;
  draws: number;
}

export interface ImpostorRing {
  frames: number;
  cols: number;
  rows: number;
  azimuthStepDeg: number;
  /** Quad size in metres (width, height); the base sits at y 0. */
  frameWorld: readonly [number, number];
}

export interface KitImpostor {
  glb: string;
  tris: number;
  ring: ImpostorRing;
}

export interface KitAsset {
  id: string;
  /** Pack path of the glb, e.g. `env/tree_oak_a/tree_oak_a.glb`. */
  glb: string;
  /** `tree`, `building`, `wall`, `fence`, `prop`, ... (the kit's own class). */
  cls: string;
  lods: readonly KitLod[];
  bbox: { min: readonly [number, number, number]; max: readonly [number, number, number] };
  impostor: KitImpostor | null;
  /** Named anchor points in kit (glb) space, e.g. `oarlocks`, `thwarts` (empty when the kit lists none). */
  anchors: Readonly<Record<string, ReadonlyArray<readonly [number, number, number]>>>;
  /** Which kit file listed it. */
  kit: string;
}

function isTriple(v: unknown): v is [number, number, number] {
  return Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number');
}

/** `{ name: [{ p: [x, y, z] }, ...] }` to `{ name: [[x, y, z], ...] }`; malformed points are dropped. */
function parseAnchors(raw: unknown): KitAsset['anchors'] {
  const out: Record<string, Array<readonly [number, number, number]>> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [name, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!Array.isArray(list)) continue;
    const pts: Array<readonly [number, number, number]> = [];
    for (const item of list) {
      const p = (item as { p?: unknown } | null)?.p;
      if (isTriple(p)) pts.push(p);
    }
    out[name] = pts;
  }
  return out;
}

/** Reads the `assets` table of one kit file; skips (and reports) entries that are malformed. */
export function parseKit(raw: unknown, kit: string): { assets: KitAsset[]; skipped: string[] } {
  const out: KitAsset[] = [];
  const skipped: string[] = [];
  const table = (raw as { assets?: Record<string, unknown> } | null)?.assets;
  if (!table || typeof table !== 'object')
    return { assets: out, skipped: [`${kit}: no assets table`] };
  for (const [id, value] of Object.entries(table)) {
    const a = value as Record<string, unknown> | null;
    const bbox = a?.bbox as { min?: unknown; max?: unknown } | undefined;
    if (!a || typeof a.glb !== 'string' || !bbox || !isTriple(bbox.min) || !isTriple(bbox.max)) {
      skipped.push(`${kit}: ${id}`);
      continue;
    }
    const lods = Array.isArray(a.lods)
      ? (a.lods as Array<Record<string, unknown>>)
          .filter((l) => typeof l.node === 'string')
          .map((l) => ({
            node: String(l.node),
            tris: Number(l.tris ?? 0),
            draws: Number(l.draws ?? 1),
          }))
      : [];
    let impostor: KitImpostor | null = null;
    const imp = a.impostor as Record<string, unknown> | undefined;
    const ring = imp?.ring as Record<string, unknown> | undefined;
    if (imp && typeof imp.glb === 'string' && ring) {
      const fw = ring.frameWorld;
      if (Array.isArray(fw) && fw.length === 2) {
        impostor = {
          glb: imp.glb,
          tris: Number(imp.tris ?? 4),
          ring: {
            frames: Number(ring.frames ?? 12),
            cols: Number(ring.cols ?? 4),
            rows: Number(ring.rows ?? 3),
            azimuthStepDeg: Number(ring.azimuthStepDeg ?? 30),
            frameWorld: [Number(fw[0]), Number(fw[1])],
          },
        };
      }
    }
    out.push({
      id,
      anchors: parseAnchors(a.anchors),
      glb: a.glb,
      cls: typeof a.class === 'string' ? a.class : 'prop',
      lods,
      bbox: { min: bbox.min, max: bbox.max },
      impostor,
      kit,
    });
  }
  return { assets: out, skipped };
}

export interface KitCatalogView {
  loaded: string[];
  missing: string[];
  skipped: string[];
  assets: number;
  trees: number;
  buildings: number;
}

/** Every asset of the loaded kits by id. Later kits do not replace earlier ids. */
export class KitCatalog {
  readonly assets = new Map<string, KitAsset>();
  readonly loaded: string[] = [];
  readonly missing: string[] = [];
  readonly skipped: string[] = [];

  add(assets: readonly KitAsset[], kit: string): void {
    this.loaded.push(kit);
    for (const a of assets) if (!this.assets.has(a.id)) this.assets.set(a.id, a);
  }

  get(id: string): KitAsset | undefined {
    return this.assets.get(id);
  }

  byClass(cls: string): KitAsset[] {
    return [...this.assets.values()].filter((a) => a.cls === cls);
  }

  view(): KitCatalogView {
    return {
      loaded: [...this.loaded],
      missing: [...this.missing],
      skipped: [...this.skipped],
      assets: this.assets.size,
      trees: this.byClass('tree').length,
      buildings: this.byClass('building').length,
    };
  }
}

/** Loads the kit files that some pack holds; files no pack has are listed in `missing`. */
export async function loadKits(
  packs: PackLoader,
  files: readonly string[] = KIT_FILES,
): Promise<KitCatalog> {
  const catalog = new KitCatalog();
  await Promise.all(
    files.map(async (file) => {
      const pack = packs.packFor(file);
      if (!pack) {
        catalog.missing.push(file);
        return;
      }
      try {
        const raw = await packs.json<unknown>(pack, file);
        const { assets, skipped } = parseKit(raw, file);
        catalog.skipped.push(...skipped);
        catalog.add(assets, file);
      } catch (error) {
        catalog.missing.push(file);
        log.warn(`kit ${file} failed to load`, error);
      }
    }),
  );
  // Promise.all finishes in any order; keep the declared order so earlier kits win an id.
  const order = new Map(files.map((f, i) => [f, i]));
  catalog.loaded.sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
  return catalog;
}

/** A glb loaded from a pack, cached by id. */
export class KitModels {
  private readonly cache = new Map<string, Promise<Object3D>>();

  constructor(
    private readonly renderer: WebGPURenderer | null,
    private readonly packs: PackLoader,
    private readonly tier: TierId,
  ) {}

  /** The glb scene of a pack path (shared; clone it to place it). */
  scene(path: string): Promise<Object3D> {
    let pending = this.cache.get(path);
    if (!pending) {
      pending = loadPackGltf(this.renderer, this.packs, path, this.tier).then((r) => {
        r.gltf.scene.updateMatrixWorld(true);
        return r.gltf.scene;
      });
      pending.catch(() => this.cache.delete(path));
      this.cache.set(path, pending);
    }
    return pending;
  }

  /**
   * Frees the GPU side of every glb this cache loaded: geometries, materials and their textures.
   * Each load makes its own textures (nothing is shared between two caches), and the renderer
   * lets go of a texture only on `dispose()`: a stage swap used to strand about 30 per swap.
   */
  dispose(): void {
    const loaded = [...this.cache.values()];
    this.cache.clear();
    for (const pending of loaded) {
      void pending.then(
        (root) => disposeLoaded(root),
        () => undefined,
      );
    }
  }
}

/** Disposes the geometries, materials and material textures under a loaded glb scene. */
export function disposeLoaded(root: Object3D): void {
  const seen = new Set<{ dispose(): void }>();
  root.traverse((o) => {
    const m = o as { geometry?: { dispose(): void }; material?: unknown };
    if (m.geometry) seen.add(m.geometry);
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      if (!mat || typeof (mat as { dispose?: unknown }).dispose !== 'function') continue;
      seen.add(mat as { dispose(): void });
      for (const v of Object.values(mat as Record<string, unknown>)) {
        if (v && (v as { isTexture?: boolean }).isTexture) seen.add(v as { dispose(): void });
      }
    }
  });
  for (const d of seen) d.dispose();
}

/** The LOD level of a node name (`..._LOD2` is 2), or null. */
export function lodIndex(name: string): number | null {
  const m = /_LOD(\d+)$/.exec(name);
  return m ? Number(m[1]) : null;
}

/** Default switch distances (metres) of a building's LOD0, LOD1, LOD2. */
export const BUILDING_LOD_DISTANCES: readonly number[] = [0, 70, 180];
/**
 * Low draws the far building level sooner: LOD2 is 2 to 4 draws against 5 to 8 at LOD0 and LOD1,
 * so bringing it in from 180 m to 110 m cuts the draws of every building in that band.
 */
export const LOW_BUILDING_LOD_DISTANCES: readonly number[] = [0, 55, 110];

/** Building LOD switch distances for a preset id. */
export function buildingLodDistancesFor(presetId: string): readonly number[] {
  return presetId === 'low' ? LOW_BUILDING_LOD_DISTANCES : BUILDING_LOD_DISTANCES;
}

/** three's LOD hysteresis is a fraction of the switch distance (5 would make the exit negative). */
export const LOD_HYSTERESIS = 0.05;

/**
 * A placed landmark: a three.js `LOD` over a clone of the glb's `_LOD<n>` nodes (geometry and
 * materials stay shared). Nodes without a LOD suffix (walls, fences) are one level.
 */
export function buildingLod(
  source: Object3D,
  distances: readonly number[] = BUILDING_LOD_DISTANCES,
  castShadow = true,
): LOD {
  const clone = source.clone(true);
  const lod = new LOD();
  const levels: Array<{ index: number; node: Object3D }> = [];
  for (const child of [...clone.children]) {
    levels.push({ index: lodIndex(child.name) ?? 0, node: child });
  }
  levels.sort((a, b) => a.index - b.index);
  for (const { index, node } of levels) {
    lod.add(node);
    lod.addLevel(node, distances[Math.min(index, distances.length - 1)] ?? 0, LOD_HYSTERESIS);
    node.traverse((o) => {
      if (o instanceof Mesh) {
        o.castShadow = castShadow && index <= 1;
        o.receiveShadow = true;
      }
    });
  }
  lod.name = source.name || 'building';
  return lod;
}

/** The mesh parts under every `_LOD<n>` node: geometry, material and the node-to-scene matrix. */
export interface LodPart {
  mesh: Mesh;
  /** `mesh.matrixWorld` inside the loaded scene (glb node transforms, such as the quantization scale). */
  base: Matrix4;
}

export function lodParts(scene: Object3D): LodPart[][] {
  scene.updateMatrixWorld(true);
  const out: LodPart[][] = [];
  scene.traverse((o) => {
    const idx = lodIndex(o.name);
    if (idx === null) return;
    const parts: LodPart[] = [];
    if (o instanceof Mesh) parts.push({ mesh: o, base: o.matrixWorld.clone() });
    o.traverse((c) => {
      if (c !== o && c instanceof Mesh) parts.push({ mesh: c, base: c.matrixWorld.clone() });
    });
    out[idx] = parts;
  });
  return out;
}
