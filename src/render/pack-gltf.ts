/**
 * glTF loading from packs (E-13). The glb's external KTX2 images are moved to the wanted
 * tier folder and onto the host that serves that tier (`PackLoader.rewrite`). If any texture
 * fails, a storage-origin failure switches that origin off for the session, and the asset is
 * loaded again on the static Low tier (ADR 0010 §3), so the game keeps playing.
 *
 * One KTX2Loader (one transcoder worker pool) serves every load. GLTFLoader hands texture
 * URLs straight to it, past the glTF loader's own LoadingManager, so each load gets a thin
 * view of the shared loader that rewrites the URL first and records failures.
 */
import {
  LoadingManager,
  type Material,
  type Object3D,
  type Texture,
  type WebGPURenderer,
} from 'three/webgpu';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { PackLoader } from '../core/assets/pack-loader';
import type { PackOrigin, TierId } from '../core/assets/pack-format';
import { log } from '../core/log';
import { applyTextureAnisotropy, currentTextureAnisotropy } from './texture-filter';

type KtxLoad = KTX2Loader['load'];

export interface KtxLike {
  load: KtxLoad;
}

/**
 * A KTX2 loader view: `modify` runs on every URL before the shared loader sees it and
 * `onFail` hears about every failed URL. Only `load` is used by GLTFLoader for external images.
 */
export function ktx2View(
  shared: KtxLike,
  modify: (url: string) => string,
  onFail: (url: string, error: unknown) => void,
): KTX2Loader {
  const view: KtxLike = {
    load(url, onLoad, onProgress, onError) {
      const target = modify(url);
      shared.load(target, onLoad, onProgress, (error: unknown) => {
        onFail(target, error);
        onError?.(error);
      });
    },
  };
  return view as unknown as KTX2Loader;
}

let sharedKtx2: KTX2Loader | null = null;

/**
 * The running renderer, registered by the render system, for loads that are asked for without one (the
 * horse kit is requested by gameplay code that has no renderer). `tier` is the highest texture tier such
 * background assets take (Low 512). Null when no renderer is up.
 */
let registered: { renderer: WebGPURenderer; tier: TierId } | null = null;

export function setPackRenderer(renderer: WebGPURenderer | null, tier: TierId = '512'): void {
  registered = renderer ? { renderer, tier } : null;
  if (registered) for (const done of waiting.splice(0)) done(registered);
}

const waiting: Array<(r: { renderer: WebGPURenderer; tier: TierId }) => void> = [];

/** The registered renderer, now or as soon as one is (a load asked for before the render system starts). */
export function whenPackRenderer(): Promise<{ renderer: WebGPURenderer; tier: TierId }> {
  return registered
    ? Promise.resolve(registered)
    : new Promise((resolve) => void waiting.push(resolve));
}

/** The registered renderer and the tier it asks background assets for, or null. */
export function packRenderer(): { renderer: WebGPURenderer; tier: TierId } | null {
  return registered;
}

function ktx2For(renderer: WebGPURenderer): KTX2Loader {
  if (!sharedKtx2) sharedKtx2 = new KTX2Loader().detectSupport(renderer);
  return sharedKtx2;
}

export interface PackGltf {
  gltf: GLTF;
  pack: string;
  /** Texture tier actually loaded (null for a glb without tiered textures). */
  tier: TierId | null;
  origin: PackOrigin;
  /** The first try failed and the asset was loaded again on the static Low tier. */
  fellBack: boolean;
  /** Texture URLs still missing after the fallback (the asset renders without them). */
  missing: string[];
}

/** Loaders a test can swap in (no renderer, no network). */
export interface PackGltfDeps {
  ktx2?: KtxLike;
  load?: (loader: GLTFLoader, url: string) => Promise<GLTF>;
}

export async function loadPackGltf(
  renderer: WebGPURenderer | null,
  packs: PackLoader,
  path: string,
  wanted: TierId,
  deps: PackGltfDeps = {},
): Promise<PackGltf> {
  const pack = packs.packFor(path);
  if (!pack) throw new Error(`no pack holds ${path}`);
  const shared =
    deps.ktx2 ??
    ((renderer ?? registered?.renderer)
      ? ktx2For((renderer ?? registered?.renderer) as WebGPURenderer)
      : null);
  if (!shared) throw new Error('KTX2 needs a renderer');
  const load = deps.load ?? ((loader, url) => loader.loadAsync(url));

  const attempt = async (tier: TierId | null): Promise<{ gltf: GLTF; failed: string[] }> => {
    const failed: string[] = [];
    const modify = (url: string): string => packs.rewrite(url, tier);
    const manager = new LoadingManager();
    manager.setURLModifier(modify);
    const loader = new GLTFLoader(manager)
      .setKTX2Loader(ktx2View(shared, modify, (url) => failed.push(url)))
      .setMeshoptDecoder(MeshoptDecoder);
    const gltf = await load(loader, packs.fileUrl(pack, path));
    applyTextureAnisotropy(gltf.scene);
    return { gltf, failed };
  };

  const first = packs.tierFor(pack, wanted);
  let tier = first;
  let result = await attempt(tier);
  let fellBack = false;
  if (result.failed.length > 0) {
    for (const url of result.failed) {
      packs.noteFailure(url, 'texture failed to load');
      if (packs.isBlobUrl(url)) packs.markBlobDown(`texture failed: ${url}`);
    }
    const low = packs.tierFor(pack, '512');
    if (low !== tier || packs.originOf(pack, tier) === 'blob') {
      disposeTextures(result.gltf.scene);
      tier = low;
      fellBack = true;
      result = await attempt(tier);
      for (const url of result.failed) packs.noteFailure(url, 'texture failed on the static tier');
    }
    if (result.failed.length > 0) log.warn(`${path}: ${result.failed.length} textures missing`);
  }
  const origin = packs.originOf(pack, tier);
  packs.noteLoad({ pack: pack.id, asset: path, tier, origin, fellBack });
  return { gltf: result.gltf, pack: pack.id, tier, origin, fellBack, missing: result.failed };
}

export interface PackTextures {
  /** In the order of the requested paths. */
  textures: Texture[];
  pack: string;
  tier: TierId | null;
  origin: PackOrigin;
  fellBack: boolean;
}

/**
 * Loads standalone KTX2 textures from one pack (shared character textures such as the skin
 * detail normal and mask) at the pack's tier for `wanted`, with the same fallback as glTF
 * loads: any failure retries every file on the static Low tier. Throws when the static
 * tier fails too (the caller decides what renders without them).
 */
export async function loadPackTextures(
  renderer: WebGPURenderer | null,
  packs: PackLoader,
  paths: readonly string[],
  wanted: TierId,
  deps: { ktx2?: KtxLike } = {},
): Promise<PackTextures> {
  const first = paths[0];
  const pack = first === undefined ? null : packs.packFor(first);
  if (!pack) throw new Error(`no pack holds ${first ?? '(no paths)'}`);
  for (const p of paths)
    if (packs.packFor(p) !== pack) throw new Error(`${p} is not in pack ${pack.id}`);
  const shared =
    deps.ktx2 ??
    ((renderer ?? registered?.renderer)
      ? ktx2For((renderer ?? registered?.renderer) as WebGPURenderer)
      : null);
  if (!shared) throw new Error('KTX2 needs a renderer');

  const loadOne = (url: string): Promise<Texture> =>
    new Promise((resolve, reject) => shared.load(url, resolve, undefined, reject));
  const attempt = async (
    tier: TierId | null,
  ): Promise<{ textures: Array<Texture | null>; failed: string[] }> => {
    const failed: string[] = [];
    const textures = await Promise.all(
      paths.map(async (p) => {
        const url = packs.fileUrl(pack, p, tier);
        try {
          return await loadOne(url);
        } catch (error) {
          failed.push(url);
          packs.noteFailure(url, error instanceof Error ? error.message : 'texture failed');
          if (packs.isBlobUrl(url)) packs.markBlobDown(`texture failed: ${url}`);
          return null;
        }
      }),
    );
    return { textures, failed };
  };

  let tier = packs.tierFor(pack, wanted);
  let result = await attempt(tier);
  let fellBack = false;
  if (result.failed.length > 0) {
    const low = packs.tierFor(pack, '512');
    if (low !== tier || packs.originOf(pack, tier) === 'blob') {
      for (const t of result.textures) t?.dispose();
      tier = low;
      fellBack = true;
      result = await attempt(tier);
    }
  }
  if (result.failed.length > 0) {
    for (const t of result.textures) t?.dispose();
    throw new Error(`textures failed: ${result.failed.join(', ')}`);
  }
  const level = currentTextureAnisotropy();
  if (level > 1) for (const t of result.textures) if (t) t.anisotropy = level;
  const origin = packs.originOf(pack, tier);
  packs.noteLoad({ pack: pack.id, asset: paths.join(' + '), tier, origin, fellBack });
  return { textures: result.textures as Texture[], pack: pack.id, tier, origin, fellBack };
}

/** Frees every texture a discarded load created (they were never uploaded). */
export function disposeTextures(root: Object3D): void {
  root.traverse((o) => {
    const mat = (o as Object3D & { material?: Material | Material[] }).material;
    for (const m of Array.isArray(mat) ? mat : mat ? [mat] : []) {
      for (const value of Object.values(m)) {
        if (value && typeof value === 'object' && (value as { isTexture?: boolean }).isTexture) {
          (value as { dispose(): void }).dispose();
        }
      }
    }
  });
}
