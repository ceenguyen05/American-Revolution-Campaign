/**
 * Where the sky data comes from (the seam). Everything is looked up by asset key through the
 * pack loader, so nothing here names a pack:
 *
 *   shared/sky/skies.json                 moods, keyframes, star catalogue
 *   shared/sky/tex/<tier>/milkyway.ktx2   Milky Way haze (equirect)
 *   shared/sky/tex/<tier>/moon.ktx2       moon atlas (2 x 1 cells)
 *
 * Until `common` is rebuilt with `shared/sky` (ART-09 first), the files come from the staged
 * pipeline output, which the dev and local-build servers publish as the `dev` pack. Once a real
 * pack holds the key, the loader serves it from there (real packs outrank the dev pack) and no
 * code changes. A build with neither has no sky data: `loadSkySource` returns null and the
 * analytic sky stays.
 */
import type { PackLoader } from '../../core/assets/pack-loader';
import type { TierId } from '../../core/assets/pack-format';
import { log } from '../../core/log';
import { loadPackTextures } from '../pack-gltf';
import { parseSkies, type SkiesData } from './sky-data';
import type { Texture, WebGPURenderer } from 'three/webgpu';

export const SKY_JSON = 'shared/sky/skies.json';
export const SKY_MILKYWAY = 'shared/sky/tex/512/milkyway.ktx2';
export const SKY_MOON = 'shared/sky/tex/512/moon.ktx2';

export interface SkySource {
  skies: SkiesData;
  /** The pack that answered (for the debug panel). */
  pack: string;
}

/** Reads and checks `skies.json`; null when no pack holds it or it is malformed. */
export async function loadSkySource(packs: PackLoader): Promise<SkySource | null> {
  const pack = packs.packFor(SKY_JSON);
  if (!pack) return null;
  try {
    const raw = await packs.json<unknown>(pack, SKY_JSON);
    return { skies: parseSkies(raw), pack: pack.id };
  } catch (error) {
    log.warn('sky data failed to load', error);
    return null;
  }
}

export interface SkyTextures {
  milkyway: Texture | null;
  moon: Texture | null;
  tier: TierId | null;
}

/** The haze and moon textures at the preset tier; each may come back null on its own. */
export async function loadSkyTextures(
  renderer: WebGPURenderer,
  packs: PackLoader,
  tier: TierId,
): Promise<SkyTextures> {
  const result: SkyTextures = { milkyway: null, moon: null, tier: null };
  for (const [key, path] of [
    ['milkyway', SKY_MILKYWAY],
    ['moon', SKY_MOON],
  ] as const) {
    if (!packs.packFor(path)) continue;
    try {
      const got = await loadPackTextures(renderer, packs, [path], tier);
      result[key] = got.textures[0] ?? null;
      result.tier = got.tier;
    } catch (error) {
      log.warn(`sky texture ${path} failed to load`, error);
    }
  }
  return result;
}
