/**
 * How the smoke field is drawn, per quality preset (E-12a). Render only: the field in
 * smoke.ts (puff count, radius, opacity) is the same on every preset, so NPC sight lines,
 * the smoke-bank cone penalty and checkpoints never depend on what the screen shows.
 *
 * Each muzzle puff is drawn as up to three soft blobs (a centre and two offset lobes). On
 * an integrated GPU the cost is fill: a firing line puts a few dozen 5 to 10 m sprites
 * on screen, each layer blended into a half-float target. Low draws fewer, larger blobs,
 * discards the faint rim and corners, and can draw the smoke into a half-resolution
 * layer that the post pipeline composites (render-system.ts `particles`).
 */
import type { PresetId } from '../../core/presets';

export interface SmokeLook {
  /** Draw the smoke at all (debug). */
  visible: boolean;
  /** Blobs per muzzle puff, 1 to 3 (pan puffs are always one). */
  blobs: number;
  /** Size multiplier on every blob. */
  size: number;
  /** Opacity multiplier on every blob (clamped to 1 per blob). */
  alpha: number;
  /** Fragments fainter than this are discarded (rim and quad corners). */
  alphaCut: number;
  /** Puffs whose centre is farther than this from the camera are not drawn, m. */
  maxDistance: number;
  /**
   * Draw into the half-resolution particle layer when the renderer has one (Low).
   * Otherwise the blobs go into the main scene pass.
   */
  lowRes: boolean;
}

/**
 * One blob of a puff, relative to the puff centre, in puff radii. The three-blob cluster
 * is the E-07 look; `single` and `pair` cover the same footprint with fewer layers.
 */
export interface BlobShape {
  /** Offset from the centre in radii (along the puff's seeded angle), and lift. */
  spread: number;
  lift: number;
  /** Sprite width in radii. */
  width: number;
  /** Peak opacity share. */
  alpha: number;
}

const CLUSTER: readonly BlobShape[] = [
  { spread: 0, lift: 0, width: 2.1, alpha: 0.75 },
  { spread: 0.45, lift: 0, width: 1.6, alpha: 0.55 },
  { spread: 0.45, lift: 0.25, width: 1.6, alpha: 0.55 },
];
// Two blobs: a centre a little wider than the cluster's, one lifted lobe.
const PAIR: readonly BlobShape[] = [
  { spread: 0, lift: 0, width: 2.3, alpha: 0.8 },
  { spread: 0.4, lift: 0.2, width: 1.8, alpha: 0.6 },
];
// One blob as wide as the whole cluster and about as thick as its middle.
const SINGLE: readonly BlobShape[] = [{ spread: 0, lift: 0.08, width: 2.5, alpha: 0.9 }];

export function blobShapes(blobs: number): readonly BlobShape[] {
  return blobs >= 3 ? CLUSTER : blobs === 2 ? PAIR : SINGLE;
}

export const SMOKE_LOOKS: Readonly<Record<PresetId, Readonly<SmokeLook>>> = {
  low: {
    visible: true,
    blobs: 1,
    size: 1,
    alpha: 1,
    alphaCut: 0.02,
    maxDistance: 220,
    lowRes: true,
  },
  medium: {
    visible: true,
    blobs: 3,
    size: 1,
    alpha: 1,
    alphaCut: 0.01,
    maxDistance: 400,
    lowRes: false,
  },
  high: {
    visible: true,
    blobs: 3,
    size: 1,
    alpha: 1,
    alphaCut: 0,
    maxDistance: 600,
    lowRes: false,
  },
  ultra: {
    visible: true,
    blobs: 3,
    size: 1,
    alpha: 1,
    alphaCut: 0,
    maxDistance: 800,
    lowRes: false,
  },
};

/** A fresh, editable copy of the preset's look. */
export function smokeLookFor(preset: PresetId): SmokeLook {
  return { ...SMOKE_LOOKS[preset] };
}

/** Applies a debug patch, clamping each field to its range. Unknown keys are ignored. */
export function patchSmokeLook(look: SmokeLook, patch: Partial<SmokeLook>): SmokeLook {
  const num = (v: unknown, lo: number, hi: number, fallback: number): number => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
  };
  if (patch.visible !== undefined) look.visible = patch.visible === true;
  if (patch.blobs !== undefined) look.blobs = Math.round(num(patch.blobs, 1, 3, look.blobs));
  if (patch.size !== undefined) look.size = num(patch.size, 0.25, 3, look.size);
  if (patch.alpha !== undefined) look.alpha = num(patch.alpha, 0, 3, look.alpha);
  if (patch.alphaCut !== undefined) look.alphaCut = num(patch.alphaCut, 0, 0.5, look.alphaCut);
  if (patch.maxDistance !== undefined) {
    look.maxDistance = num(patch.maxDistance, 1, 5000, look.maxDistance);
  }
  if (patch.lowRes !== undefined) look.lowRes = patch.lowRes === true;
  return look;
}
