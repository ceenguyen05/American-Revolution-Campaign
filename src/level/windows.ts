/**
 * Lit windows (L-01). A building the script marks lit gets its own copy of the `env_window`
 * material (the kit shares one per glb across every placed building) with a warm emissive on it:
 * colour (1.0, 0.5, 0.16), intensity under 1 at night (higher clips to white). The window atlas carries an emissive map
 * for the panes, so the glow follows the panes; with no map the whole quad glows. Pure over
 * three.js objects, so a unit test can drive it without a renderer.
 */
import type { Material, Mesh, Object3D } from 'three/webgpu';

/** Warm candle colour of the emissive (linear). */
export const WINDOW_GLOW: readonly [number, number, number] = [1.0, 0.5, 0.16];
/**
 * Emissive intensity at night. The brief's figure was about 2; with the grade and the AgX tone
 * map on Low the panes of a close facade clip to white at 2, so the warm colour only reads at
 * about 1 (checked on the Buckman Tavern front, intro shot 3). The panes still read white at 1
 * under the night exposure, so it is 0.75 with a deeper amber.
 */
export const WINDOW_NIGHT_INTENSITY = 0.75;
/** What is left in full daylight: a candle behind glass is still a little warmer than the pane. */
export const WINDOW_DAY_INTENSITY = 0.3;
export const WINDOW_MATERIAL_NAME = 'env_window';

interface Glowing extends Material {
  emissive: { setRGB(r: number, g: number, b: number): unknown };
  emissiveIntensity: number;
  clone(): this;
}

function glowing(m: Material): m is Glowing {
  return 'emissive' in m && 'emissiveIntensity' in m;
}

/**
 * Window glow by mission hour: full from night through the dawn light of the slice (to 05:00),
 * easing down to the daylight value by 05:40.
 */
export function windowIntensity(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  // Evening and night count as dark: only the morning fade matters inside 4 to 6.
  if (h < 5 || h >= 17) return WINDOW_NIGHT_INTENSITY;
  if (h >= 5.67) return WINDOW_DAY_INTENSITY;
  const t = (h - 5) / (5.67 - 5);
  const k = t * t * (3 - 2 * t);
  return WINDOW_NIGHT_INTENSITY + (WINDOW_DAY_INTENSITY - WINDOW_NIGHT_INTENSITY) * k;
}

/**
 * Gives every `env_window` material under `root` its own copy, lit. Returns the copies (to drive
 * later) and leaves the shared materials alone. Safe to call on a clone whose children share
 * materials with the cached glb: the meshes are re-pointed, the originals are untouched.
 */
export function lightWindows(root: Object3D, intensity = WINDOW_NIGHT_INTENSITY): Glowing[] {
  const copies = new Map<Material, Glowing>();
  const swap = (m: Material): Material => {
    if (m.name !== WINDOW_MATERIAL_NAME || !glowing(m)) return m;
    let c = copies.get(m);
    if (!c) {
      c = m.clone();
      c.emissive.setRGB(WINDOW_GLOW[0], WINDOW_GLOW[1], WINDOW_GLOW[2]);
      c.emissiveIntensity = intensity;
      copies.set(m, c);
    }
    return c;
  };
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
  });
  return [...copies.values()];
}
