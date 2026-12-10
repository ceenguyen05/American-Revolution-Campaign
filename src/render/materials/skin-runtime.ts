/**
 * Character skin at runtime (E-15): loads the shared skin textures and parameters from packs
 * for the preset's tier, applies the skin material (`skin.ts`) to every `*_skin` material of
 * the characters it tracks, and rebuilds them when the preset changes.
 *
 * Files (pack asset `shared/skin`, ART-05b): `shared/skin/skin-shader.json` and
 * `shared/skin/tex/<tier>/{skin_detail_normal,skin_mask}.ktx2`. The tier is the preset's
 * `presets.<id>.tex` (512 / 1k / 2k); the pack loader gives a lower one when the pack lacks
 * it or the storage origin is down, and any failure retries on the static Low tier (ADR 0010).
 * Without the files (a build whose packs lack them) characters keep their glTF materials.
 *
 * One controller per renderer (`characterSkinFor`), shared by every character asset: the
 * textures serve every MPFB character. Lazy: `loadCharacterAsset` imports this module only
 * when a pack holds the skin files, so it stays out of the main chunk.
 *
 * Preset changes apply when the next mission starts (UI-02b); the mission load calls
 * `characterSkinFor(renderer, preset)` again and the controller rebuilds. `setPreset` is the
 * same path for the debug panel and tests (`__game.command('skin', 'preset', 'high')`).
 */
import type { Object3D, Texture, WebGPURenderer } from 'three/webgpu';
import type { TierId } from '../../core/assets/pack-format';
import { getPackLoader, type PackLoader } from '../../core/assets/pack-loader';
import type { Engine } from '../../core/engine';
import { log } from '../../core/log';
import { PRESET_IDS, PRESETS, type PresetId } from '../../core/presets';
import { loadPackTextures, type KtxLike } from '../pack-gltf';
import {
  applySkinMaterial,
  checkSkinParams,
  prepareSkinTextures,
  removeSkinMaterial,
  skinTierOf,
  type SkinPresetSettings,
  type SkinShaderParams,
  type SkinTextures,
  type SkinView,
} from './skin';

export const SKIN_PARAMS_PATH = 'shared/skin/skin-shader.json';

/** Pack paths of the two shared skin textures at a tier. */
export function skinTexturePaths(tier: TierId): [string, string] {
  return [
    `shared/skin/tex/${tier}/skin_detail_normal.ktx2`,
    `shared/skin/tex/${tier}/skin_mask.ktx2`,
  ];
}

/** True when this build's packs hold the skin files (sync, no request). */
export function skinAssetsAvailable(packs: PackLoader = getPackLoader()): boolean {
  return packs.has(SKIN_PARAMS_PATH);
}

/**
 * Something whose materials can be restyled as a whole: an animated character, which takes
 * its first-person body copy down while `apply` runs and rebuilds it from the new materials.
 */
export interface SkinTarget {
  restyle(apply: (root: Object3D) => void): void;
  /** Everything the target draws, first-person copies included (for `wearing`). */
  readonly root?: Object3D;
}

type Tracked = Object3D | SkinTarget;

function isTarget(t: Tracked): t is SkinTarget {
  return typeof (t as SkinTarget).restyle === 'function';
}

export interface SkinDeps {
  packs?: PackLoader;
  /** KTX2 loader stand-in (tests). */
  ktx2?: KtxLike;
}

interface LoadedTier {
  /** Tier actually loaded (lower than the preset's after a fallback). */
  tier: TierId;
  textures: SkinTextures;
  fellBack: boolean;
  ms: number;
}

export interface SkinState {
  enabled: boolean;
  view: SkinView;
  preset: PresetId;
  /** Preset's tier and the tier loaded. */
  wantedTier: TierId | null;
  tier: TierId | null;
  fellBack: boolean;
  targets: number;
  /** Meshes wearing the skin material after the last apply. */
  meshes: number;
  rebuilds: number;
  loadMs: number;
  error: string | null;
}

export class CharacterSkin {
  private readonly targets = new Set<Tracked>();
  private loaded: LoadedTier | null = null;
  private presetId: PresetId;
  private enabledValue = true;
  private viewValue: SkinView = 'lit';
  private meshes = 0;
  private rebuilds = 0;
  private error: string | null = null;
  private revision = 0;
  private queue: Promise<void> = Promise.resolve();

  private constructor(
    private readonly renderer: WebGPURenderer | null,
    private readonly packs: PackLoader,
    readonly params: SkinShaderParams,
    private readonly ktx2: KtxLike | undefined,
    preset: PresetId,
  ) {
    this.presetId = preset;
  }

  /** Loads the parameters and the preset's textures. Throws when either is unusable. */
  static async create(
    renderer: WebGPURenderer | null,
    preset: PresetId,
    deps: SkinDeps = {},
  ): Promise<CharacterSkin> {
    const packs = deps.packs ?? getPackLoader();
    const pack = packs.packFor(SKIN_PARAMS_PATH);
    if (!pack) throw new Error('skin: no pack holds shared/skin');
    const params = await packs.json<SkinShaderParams>(pack, SKIN_PARAMS_PATH);
    const problems = checkSkinParams(params);
    if (problems.length > 0) throw new Error(`skin: bad skin-shader.json (${problems.join(', ')})`);
    const skin = new CharacterSkin(renderer, packs, params, deps.ktx2, preset);
    skin.loaded = await skin.loadTier(preset);
    return skin;
  }

  get preset(): PresetId {
    return this.presetId;
  }

  get enabled(): boolean {
    return this.enabledValue;
  }

  get view(): SkinView {
    return this.viewValue;
  }

  get textures(): SkinTextures | null {
    return this.loaded?.textures ?? null;
  }

  /** Applies the skin to `target` now and on every rebuild. Returns the untrack function. */
  track(target: Tracked): () => void {
    this.targets.add(target);
    this.meshes += this.applyTo(target);
    return () => {
      this.targets.delete(target);
    };
  }

  /**
   * Rebuilds every tracked character for a preset: loads that preset's tier first when it
   * differs (the old textures are freed after the swap), then rebuilds the materials.
   * Calls run one after another.
   */
  setPreset(preset: PresetId): Promise<void> {
    const run = async (): Promise<void> => {
      if (!PRESET_IDS.includes(preset)) throw new RangeError(`skin: unknown preset ${preset}`);
      const wanted = skinTierOf(this.params, preset);
      let old: LoadedTier | null = null;
      if (wanted !== null && (!this.loaded || wanted !== this.wantedTier())) {
        const next = await this.loadTier(preset);
        if (next.tier !== this.loaded?.tier) {
          old = this.loaded;
          this.loaded = next;
        } else {
          for (const t of [next.textures.detailNormal, next.textures.mask]) t.dispose();
        }
      }
      this.presetId = preset;
      if (this.loaded) prepareSkinTextures(this.loaded.textures, PRESETS[preset].anisotropy);
      this.rebuild();
      if (old) for (const t of [old.textures.detailNormal, old.textures.mask]) t.dispose();
    };
    const next = this.queue.then(run);
    this.queue = next.catch((error: unknown) => {
      this.error = error instanceof Error ? error.message : String(error);
      log.warn('skin rebuild failed', error);
    });
    return next;
  }

  /** Skin on (built material) or off (glTF material); debug. */
  setEnabled(on: boolean): void {
    if (on === this.enabledValue) return;
    this.enabledValue = on;
    this.rebuild();
  }

  /** Lit skin or the mask channels as colour; debug. */
  setView(view: SkinView): void {
    if (view === this.viewValue) return;
    this.viewValue = view;
    this.rebuild();
  }

  /**
   * Tuning (debug, art review in game lighting): merges values into the current preset's
   * settings and rebuilds. Lasts until reload; the shipped values live in skin-shader.json.
   */
  tune(override: Partial<SkinPresetSettings>): SkinPresetSettings {
    const p = this.params.presets[this.presetId];
    if (!p) throw new Error(`skin: no preset ${this.presetId}`);
    Object.assign(p, override);
    this.revision++;
    this.rebuild();
    return { ...p };
  }

  /** Re-applies the current preset, view and switch to every tracked target. */
  rebuild(): void {
    let meshes = 0;
    for (const t of this.targets) meshes += this.applyTo(t);
    this.meshes = meshes;
    this.rebuilds++;
  }

  state(): SkinState {
    return {
      enabled: this.enabledValue,
      view: this.viewValue,
      preset: this.presetId,
      wantedTier: skinTierOf(this.params, this.presetId),
      tier: this.loaded?.tier ?? null,
      fellBack: this.loaded?.fellBack ?? false,
      targets: this.targets.size,
      meshes: this.meshes,
      rebuilds: this.rebuilds,
      loadMs: this.loaded?.ms ?? 0,
      error: this.error,
    };
  }

  /**
   * Meshes per material kind across the tracked targets: `<preset>:<view>` for skin
   * materials (first-person copies included), `gltf` for glTF skin materials. Debug and tests.
   */
  wearing(): Record<string, number> {
    const out: Record<string, number> = {};
    const seen = new Set<Object3D>();
    for (const t of this.targets) {
      const root = isTarget(t) ? t.root : t;
      root?.traverse((o) => {
        if (seen.has(o)) return;
        seen.add(o);
        const m = (o as Object3D & { material?: unknown }).material as
          | { name?: string; userData?: { skinShader?: { preset: string; view: string } } }
          | undefined;
        if (!m || Array.isArray(m)) return;
        const tag = m.userData?.skinShader;
        const key = tag ? `${tag.preset}:${tag.view}` : /_skin$/.test(m.name ?? '') ? 'gltf' : null;
        if (key) out[key] = (out[key] ?? 0) + 1;
      });
    }
    return out;
  }

  /** Puts the glTF materials back everywhere and frees the textures. */
  dispose(): void {
    for (const t of this.targets) {
      if (isTarget(t)) t.restyle(removeSkinMaterial);
      else removeSkinMaterial(t);
    }
    this.targets.clear();
    if (this.loaded)
      for (const t of [this.loaded.textures.detailNormal, this.loaded.textures.mask]) t.dispose();
    this.loaded = null;
  }

  private wantedTier(): TierId | null {
    return skinTierOf(this.params, this.presetId);
  }

  private async loadTier(preset: PresetId): Promise<LoadedTier> {
    const wanted = skinTierOf(this.params, preset);
    if (wanted === null) throw new Error(`skin: no tier for preset ${preset}`);
    const t0 = performance.now();
    const deps = this.ktx2 ? { ktx2: this.ktx2 } : {};
    const got = await loadPackTextures(
      this.renderer,
      this.packs,
      skinTexturePaths(wanted),
      wanted,
      deps,
    );
    const [detailNormal, mask] = got.textures as [Texture, Texture];
    const textures = { detailNormal, mask };
    prepareSkinTextures(textures, PRESETS[preset].anisotropy);
    return {
      tier: got.tier ?? wanted,
      textures,
      fellBack: got.fellBack || got.tier !== wanted,
      ms: Math.round(performance.now() - t0),
    };
  }

  private applyTo(target: Tracked): number {
    const loaded = this.loaded;
    let n = 0;
    const apply = (root: Object3D): void => {
      if (!loaded || !this.enabledValue) {
        removeSkinMaterial(root);
        return;
      }
      n += applySkinMaterial(root, loaded.textures, this.params, this.presetId, {
        view: this.viewValue,
        revision: this.revision,
      });
    };
    if (isTarget(target)) target.restyle(apply);
    else apply(target);
    return n;
  }
}

const controllers = new WeakMap<object, Promise<CharacterSkin>>();

/**
 * The renderer's skin controller, made on first use. A later call with another preset
 * rebuilds every tracked character for it (next mission after a Settings change).
 */
export async function characterSkinFor(
  renderer: WebGPURenderer | null,
  preset: PresetId,
  deps: SkinDeps = {},
): Promise<CharacterSkin> {
  const key: object = renderer ?? deps.packs ?? getPackLoader();
  let pending = controllers.get(key);
  if (!pending) {
    pending = CharacterSkin.create(renderer, preset, deps);
    controllers.set(key, pending);
    pending.catch(() => controllers.delete(key));
    return pending;
  }
  const skin = await pending;
  if (skin.preset !== preset) await skin.setPreset(preset);
  return skin;
}

/**
 * The "Skin" debug panel, the `skin` state section and the `skin` command
 * (`'enabled', bool` · `'view', 'lit' | 'mask'` · `'preset', id` (async rebuild) ·
 * `'tune', { ...preset settings }` · `'state'`).
 */
export function attachSkinPanel(engine: Engine, skin: CharacterSkin): () => void {
  const full = (): SkinState & { wearing: Record<string, number> } => ({
    ...skin.state(),
    wearing: skin.wearing(),
  });
  const disposers = [
    engine.addStateSection('skin', full),
    engine.addCommand('skin', (key, value) => {
      if (key === 'enabled') skin.setEnabled(value === true);
      else if (key === 'view') skin.setView(value === 'mask' ? 'mask' : 'lit');
      else if (key === 'preset') return skin.setPreset(value as PresetId).then(full);
      else if (key === 'tune') skin.tune(value as Partial<SkinPresetSettings>);
      else if (key !== 'state') throw new RangeError(`skin: unknown ${String(key)}`);
      return full();
    }),
    engine.debug.register('Skin', (ui) => {
      ui.toggle(
        'skin shader',
        () => skin.enabled,
        (v) => skin.setEnabled(v),
      );
      ui.toggle(
        'show mask (R detail, G thin, B lid)',
        () => skin.view === 'mask',
        (v) => skin.setView(v ? 'mask' : 'lit'),
      );
      ui.text('preset / tier', () => {
        const s = skin.state();
        return `${s.preset} / ${s.tier ?? '-'}${s.fellBack ? ` (wanted ${s.wantedTier})` : ''}`;
      });
      ui.number('characters', () => skin.state().targets);
      ui.number('skin meshes', () => skin.state().meshes);
      ui.number('rebuilds', () => skin.state().rebuilds);
      ui.number('texture load ms', () => skin.state().loadMs);
      ui.text('last error', () => skin.state().error ?? '-');
      const rebuild = ui.folder('Rebuild for preset');
      for (const id of PRESET_IDS) rebuild.button(id, () => void skin.setPreset(id));
    }),
  ];
  return () => {
    for (const d of disposers) d();
  };
}
