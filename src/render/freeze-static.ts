/**
 * Static transforms: stops three.js recomposing the local matrix and re-multiplying the world
 * matrix of every placed object on every frame.
 *
 * A placed building or prop never moves, yet `Object3D.matrixAutoUpdate` (true by default) has the
 * renderer call `updateMatrix()` for it on each frame, which marks the world matrix stale and has
 * `updateMatrixWorld` multiply it again, down every mesh of the model. On M15 (about 270 draws)
 * that walk was 8 to 10 percent of the CPU frame. `freezeStatic` settles each matrix once and
 * turns the automatic update off; the subtree costs one flag test a frame afterwards.
 *
 * Moving a frozen object does nothing until `thawStatic` (or `matrixAutoUpdate = true`) runs, so
 * only call it on things that stay where they are. `userData.dynamic = true` on a node keeps it
 * and its subtree live; skinned meshes and bones are always left alone.
 */
import type { Object3D } from 'three/webgpu';

interface SkinnedLike {
  isSkinnedMesh?: boolean;
  isBone?: boolean;
}

function movable(o: Object3D): boolean {
  const k = o as Object3D & SkinnedLike;
  return k.isSkinnedMesh === true || k.isBone === true || o.userData.dynamic === true;
}

/** Freezes `root` and its descendants; returns how many nodes were frozen. */
export function freezeStatic(root: Object3D): number {
  root.updateWorldMatrix(true, true);
  let n = 0;
  const walk = (o: Object3D): void => {
    if (movable(o)) return;
    if (o.matrixAutoUpdate) {
      o.matrixAutoUpdate = false;
      o.matrixWorldNeedsUpdate = false;
      n++;
    }
    for (const c of o.children) walk(c);
  };
  walk(root);
  return n;
}

/** Undoes `freezeStatic`: the nodes compose their matrix again each frame. */
export function thawStatic(root: Object3D): number {
  let n = 0;
  root.traverse((o) => {
    if (!o.matrixAutoUpdate) {
      o.matrixAutoUpdate = true;
      o.matrixWorldNeedsUpdate = true;
      n++;
    }
  });
  return n;
}
