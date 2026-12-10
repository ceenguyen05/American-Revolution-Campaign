/**
 * Tree level-of-detail rules (ART-12 README, "Using it in the test scene"), pure maths.
 *
 *   band 0  LOD0 mesh   under 26 m
 *   band 1  LOD1 mesh   to 75 m
 *   band 2  impostor    beyond (two crossed alpha-cut quads, or one camera-facing quad
 *                       on the 12-frame azimuth ring)
 *
 * Ring convention: frame i is the tree seen by a camera at azimuth i * 30 degrees; frame 0
 * is seen from +Z looking -Z, frame 3 (90 degrees) from +X looking -X. The azimuth of a
 * camera about a tree is atan2(dx, dz) in degrees (0 at +Z, 90 at +X).
 */

export type TreeBand = 0 | 1 | 2;

export interface TreeLodConfig {
  /** Metres: LOD0 inside this, LOD1 from here. */
  lod0Max: number;
  /** Metres: LOD1 inside this, the impostor from here. */
  lod1Max: number;
  /** Metres a tree must pass an edge by before it changes band again (no flicker at an edge). */
  hysteresis: number;
}

export const TREE_LOD: Readonly<TreeLodConfig> = { lod0Max: 26, lod1Max: 75, hysteresis: 3 };

/** The band for a distance; `previous` (or -1) gives the hysteresis. */
export function treeBand(distance: number, previous: TreeBand | -1, cfg: TreeLodConfig): TreeBand {
  const h = cfg.hysteresis;
  const edge0 = cfg.lod0Max + (previous === 0 ? h : previous === -1 ? 0 : -h);
  const edge1 = cfg.lod1Max + (previous === 2 ? -h : previous === -1 ? 0 : previous === 1 ? h : -h);
  if (distance < edge0) return 0;
  if (distance < edge1) return 1;
  return 2;
}

/** Degrees clockwise from +Z toward +X of the camera about a tree (0..360). */
export function cameraAzimuthDeg(dx: number, dz: number): number {
  const a = (Math.atan2(dx, dz) * 180) / Math.PI;
  return a < 0 ? a + 360 : a;
}

/** Ring frame for a camera azimuth about a tree turned `treeYawDeg` about +Y: `round(az / 30)`. */
export function ringFrame(azimuthDeg: number, treeYawDeg = 0, frames = 12): number {
  const step = 360 / frames;
  const local = (((azimuthDeg - treeYawDeg) % 360) + 360) % 360;
  return Math.round(local / step) % frames;
}

/** Atlas cell of a ring frame (row-major, row 0 at the top of the image). */
export function ringCell(frame: number, cols: number): { col: number; row: number } {
  return { col: frame % cols, row: Math.floor(frame / cols) };
}
