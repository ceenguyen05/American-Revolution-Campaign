/** The shapes a sound recipe is written in (shared by the library's three recipe files). */
import type { Rng } from './dsp';

export type BusName = 'music' | 'sfx' | 'ambient';

/** How the backend varies and places a sound; every field is optional. */
export interface RecipeMix {
  /** Distinct takes, rendered from different seeds and never played twice running. */
  readonly variants?: number;
  /** Random playback-rate spread, e.g. 0.05 is plus or minus 5 percent (level too). */
  readonly jitter?: number;
  /** Positional plays arrive late by the speed of sound (gunfire). */
  readonly travel?: boolean;
  /** Share sent to the outdoor or room reverb, 0..1. */
  readonly send?: number;
}

export interface RecipeSpec extends RecipeMix {
  readonly bus: BusName;
  readonly gain: number;
  readonly refDistance: number;
  readonly seconds: number;
  readonly build: (sr: number, rng: Rng) => Float32Array;
}
