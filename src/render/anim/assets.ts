/**
 * Loads a character rig (ART-02 `hero_m.glb`, meshopt + tiered KTX2) and an animation
 * set (ART-04 `loco_base.glb` + its manifest) and binds the set's clips to the rig by
 * bone name. One loaded asset is shared by every character that uses it: each character
 * clones the rig (own skeleton) and plays the same AnimationClip objects.
 *
 * Files come from packs (E-13, src/core/assets): `characters/<id>/<id>.glb` with
 * `characters/<id>/tex/<tier>/*.ktx2`, and `anim/<set>/<set>.glb` with
 * `anim/<set>/<set>.manifest.json`. The dev and preview servers serve the pipeline output as
 * the `dev` pack (vite.config.ts). The Basis transcoder ships with the app shell: the
 * KTX2Loader's default path makes the bundler emit it as hashed assets.
 */
import {
  AnimationMixer,
  Vector3,
  type AnimationClip,
  type Object3D,
  type WebGPURenderer,
} from 'three/webgpu';
import { getPackLoader, type PackLoader } from '../../core/assets/pack-loader';
import type { TierId } from '../../core/assets/pack-format';
import { log } from '../../core/log';
import type { PresetId } from '../../core/presets';
import type { CharacterSkin } from '../materials/skin-runtime';
import { loadPackGltf } from '../pack-gltf';
import { peakPhase } from './blend';
import { ANIM_CONTRACT, checkManifest, type AnimSetManifest } from './contract';

export type TextureTier = TierId;

/**
 * True when this build's packs hold the character and the animation set. Synchronous and
 * request-free: hosts without packs (the thin mission build) skip the load quietly.
 */
export function characterAssetsAvailable(
  id: string,
  set: string,
  packs: PackLoader = getPackLoader(),
): boolean {
  return packs.has(`characters/${id}`, `anim/${set}`);
}

export interface AnimSet {
  manifest: AnimSetManifest;
  clips: Map<string, AnimationClip>;
  /** Bone-only rig from the set's glb (used to measure sync markers). */
  rig: Object3D;
}

export interface CharacterAsset {
  id: string;
  /** Loaded scene: every LOD mesh, one skeleton. Clone it, never add it to a scene. */
  template: Object3D;
  set: AnimSet;
  /** Texture tier actually loaded (the preset's, or lower after a fallback). */
  tier: TextureTier;
  /**
   * Skin material controller (E-15) when the rig has `*_skin` materials and the packs hold
   * the skin files; the template already wears the skin, and characters track it on creation.
   */
  skin: CharacterSkin | null;
}

/** Loads an animation set and measures sync markers the manifest does not carry. */
export async function loadAnimSet(
  renderer: WebGPURenderer,
  set: string,
  packs: PackLoader = getPackLoader(),
): Promise<AnimSet> {
  const dir = `anim/${set}/`;
  const pack = packs.packFor(dir + set);
  if (!pack) throw new Error(`anim set ${set}: in no pack`);
  const manifest = await packs.json<AnimSetManifest>(pack, `${dir}${set}.manifest.json`);
  const problems = checkManifest(manifest, ANIM_CONTRACT);
  if (problems.length > 0) throw new Error(`anim set ${set}: ${problems.join('; ')}`);
  const { gltf } = await loadPackGltf(renderer, packs, `${dir}${manifest.glb}`, '512');
  const clips = new Map<string, AnimationClip>();
  for (const clip of gltf.animations) clips.set(clip.name, clip);
  for (const m of manifest.clips) {
    if (!clips.has(m.name)) throw new Error(`anim set ${set}: glb has no clip ${m.name}`);
  }
  const result: AnimSet = { manifest, clips, rig: gltf.scene };
  measureClips(result);
  return result;
}

/**
 * Measures what the manifest does not carry: per moving clip a sync marker (the phase
 * where the left foot is furthest forward of the hips, i.e. heel strike; blended clips line
 * up on it so their feet land together), and per clip the mean eye height (the
 * first-person camera matches it).
 */
export function measureClips(set: AnimSet, samples = 48): void {
  const rig = set.rig;
  const foot = rig.getObjectByName('LeftFoot');
  const hips = rig.getObjectByName('Hips');
  const eyes = [rig.getObjectByName('LeftEye'), rig.getObjectByName('RightEye')];
  if (!foot || !hips) return;
  const mixer = new AnimationMixer(rig);
  const f = new Vector3();
  const h = new Vector3();
  for (const m of set.manifest.clips) {
    const clip = set.clips.get(m.name);
    if (!clip) continue;
    const moving = m.rootSpeedMps > 0;
    if ((m.syncPhase !== undefined || !moving) && m.eyeHeight !== undefined) continue;
    mixer.stopAllAction();
    const action = mixer.clipAction(clip);
    action.play();
    const values: number[] = [];
    let eyeSum = 0;
    for (let i = 0; i < samples; i++) {
      action.time = (clip.duration * i) / samples;
      mixer.update(0);
      rig.updateMatrixWorld(true);
      foot.getWorldPosition(f);
      hips.getWorldPosition(h);
      values.push(f.z - h.z); // forward is +Z (contract)
      for (const e of eyes) if (e) eyeSum += e.getWorldPosition(f).y / eyes.length;
    }
    if (moving && m.syncPhase === undefined) m.syncPhase = peakPhase(values);
    if (m.eyeHeight === undefined && eyes[0]) m.eyeHeight = eyeSum / samples;
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(rig);
}

/**
 * Loads a character rig and its animation set from packs. `tier` is the preset's tier
 * (`tierForSize(preset.textureTier)`); the pack loader may give a lower one (tiers the pack
 * lacks, storage origin down).
 */
export async function loadCharacterAsset(
  renderer: WebGPURenderer,
  options: {
    id: string;
    set: string;
    tier: TextureTier;
    packs?: PackLoader;
    /** Preset for the skin material; omitted = glTF materials only. */
    preset?: PresetId;
  },
): Promise<CharacterAsset> {
  const packs = options.packs ?? getPackLoader();
  const [set, rig, skin] = await Promise.all([
    loadAnimSet(renderer, options.set, packs),
    loadPackGltf(renderer, packs, `characters/${options.id}/${options.id}.glb`, options.tier),
    options.preset ? loadSkin(renderer, options.preset, packs) : Promise.resolve(null),
  ]);
  const template = rig.gltf.scene;
  const tracked = skin && hasSkinMaterial(template) ? skin : null;
  tracked?.track(template);
  return { id: options.id, template, set, tier: rig.tier ?? options.tier, skin: tracked };
}

/** True when any mesh under `root` has a `*_skin` material. */
export function hasSkinMaterial(root: Object3D): boolean {
  let found = false;
  root.traverse((o) => {
    const m = (o as Object3D & { material?: { name?: string } | unknown[] }).material;
    if (m && !Array.isArray(m) && /_skin$/.test((m as { name?: string }).name ?? '')) found = true;
  });
  return found;
}

/**
 * The skin controller, from its own lazy chunk; null when the packs lack the skin files or
 * they fail to load (characters then keep the glTF skin material).
 */
async function loadSkin(
  renderer: WebGPURenderer,
  preset: PresetId,
  packs: PackLoader,
): Promise<CharacterSkin | null> {
  if (!packs.has('shared/skin/skin-shader.json')) return null;
  try {
    const { characterSkinFor } = await import('../materials/skin-runtime');
    return await characterSkinFor(renderer, preset, { packs });
  } catch (error) {
    log.warn('skin material unavailable', error);
    return null;
  }
}
