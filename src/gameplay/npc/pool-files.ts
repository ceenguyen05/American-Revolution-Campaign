/**
 * Head and outfit glbs of the pools, loaded once per renderer: the crowd and the player's own body
 * wear the same files.
 */
import type { Object3D, WebGPURenderer } from 'three/webgpu';
import type { TierId } from '../../core/assets/pack-format';
import type { PackLoader } from '../../core/assets/pack-loader';
import { loadPackGltf } from '../../render/pack-gltf';

export interface PoolFile {
  scene: Object3D;
}

const FILES = new WeakMap<object, Map<string, Promise<PoolFile>>>();

export function loadPoolFile(
  renderer: WebGPURenderer | null,
  packs: PackLoader,
  path: string,
  tier: TierId,
): Promise<PoolFile> {
  const owner: object = renderer ?? packs;
  let files = FILES.get(owner);
  if (!files) FILES.set(owner, (files = new Map()));
  const key = `${tier}|${path}`;
  let file = files.get(key);
  if (!file) {
    file = loadPackGltf(renderer, packs, path, tier).then((r) => ({ scene: r.gltf.scene }));
    files.set(key, file);
    const held = files;
    // A failed load is asked for again next time.
    file.catch(() => held.delete(key));
  }
  return file;
}
