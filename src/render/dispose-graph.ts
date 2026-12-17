/**
 * Frees what a part of the scene held on the GPU when it is taken down (a level on a stage swap).
 * `removeFromParent()` alone leaves every geometry uploaded: the renderer only lets go on
 * `dispose()`, so each swap used to strand the level's props (about 100 geometries and 30 MB of
 * heap per swap in M15).
 *
 * Geometries are disposed. A geometry that something else still draws is simply uploaded again
 * on its next frame, so a shared one costs one re-upload, never a wrong picture. Materials and
 * textures are NOT touched: packs share them across levels, and a texture costs far more to
 * decode than a geometry costs to upload (the caller disposes materials it created itself).
 *
 * Every object also gets its own `dispose` event (E-21): the renderer keeps a render object per
 * mesh and pass, and only an event on the object, its geometry or its material lets it go. A
 * shared geometry that is not disposed (a character's) would otherwise keep every removed mesh
 * and its parents alive.
 */
import type { BufferGeometry, Object3D } from 'three/webgpu';

/** Disposes every geometry under `root` (once each) and detaches it; returns how many. */
export function disposeGraph(root: Object3D): number {
  const seen = new Set<BufferGeometry>();
  const objects: Object3D[] = [];
  root.traverse((o) => {
    objects.push(o);
    const g = (o as { geometry?: BufferGeometry }).geometry;
    if (g && typeof g.dispose === 'function') seen.add(g);
  });
  for (const o of objects) o.dispose();
  for (const g of seen) g.dispose();
  root.removeFromParent();
  return seen.size;
}
