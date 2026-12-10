import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ClampToEdgeWrapping,
  Group,
  Mesh,
  MeshStandardMaterial,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
  type Material,
} from 'three/webgpu';
import { summarizePack, type PackManifest, type TierId } from '../../src/core/assets/pack-format';
import { PackLoader } from '../../src/core/assets/pack-loader';
import { loadPackTextures, type KtxLike } from '../../src/render/pack-gltf';
import { hasSkinMaterial } from '../../src/render/anim/assets';
import {
  applySkinMaterial,
  checkSkinParams,
  createSkinMaterial,
  isAppliedSkin,
  isSkinMaterialName,
  originalMaterial,
  prepareSkinTextures,
  removeSkinMaterial,
  SkinLightingModel,
  SkinNodeMaterial,
  skinTierOf,
  type SkinPresetSettings,
  type SkinShaderParams,
} from '../../src/render/materials/skin';
import {
  CharacterSkin,
  characterSkinFor,
  SKIN_PARAMS_PATH,
  skinAssetsAvailable,
  skinTexturePaths,
  type SkinTarget,
} from '../../src/render/materials/skin-runtime';

function preset(tex: string, over: Partial<SkinPresetSettings> = {}): SkinPresetSettings {
  return {
    tex,
    detailStrength: 1,
    cavityAlbedo: 0.25,
    cavityRoughness: 0.2,
    detailOctave2: 0,
    lidDetail: true,
    lidScale: [1, 2],
    wrap: 0.35,
    wrapThin: 0.9,
    scatterColor: [0.95, 0.32, 0.2],
    scatterStrength: 0.6,
    transmission: 0,
    ...over,
  };
}

/** Same shape as the pipeline's skin-shader.json (ART-05b). */
const PARAMS: SkinShaderParams = {
  uvRepeat: 36.53,
  presets: {
    low: preset('512'),
    medium: preset('1k', { transmission: 1 }),
    high: preset('2k', { detailOctave2: 0.45, transmission: 1.6 }),
    ultra: preset('2k', { detailOctave2: 0.5, transmission: 2 }),
  },
  shared: {
    octave2Scale: 2.7,
    octave2RotDeg: 37,
    transmissionDistortion: 0.3,
    transmissionPower: 2,
    transmissionColor: [1, 0.25, 0.12],
  },
};

const textures = (): { detailNormal: Texture; mask: Texture } => ({
  detailNormal: new Texture(),
  mask: new Texture(),
});

function skinSource(name = 'hero_m_skin'): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ name, roughness: 0.6, metalness: 0 });
  m.map = new Texture();
  m.normalMap = new Texture();
  m.normalScale.set(1, -1);
  return m;
}

/** A character-like tree: body + head share the skin material, eyes keep their own. */
function rig(skin = skinSource()): { root: Group; body: Mesh; head: Mesh; eyes: Mesh } {
  const root = new Group();
  const body = new Mesh(undefined, skin);
  const head = new Mesh(undefined, skin);
  const eyes = new Mesh(undefined, new MeshStandardMaterial({ name: 'hero_m_eyes' }));
  root.add(body, head, eyes);
  return { root, body, head, eyes };
}

function disposed(m: Material): { value: boolean } {
  const flag = { value: false };
  m.addEventListener('dispose', () => (flag.value = true));
  return flag;
}

describe('skin material (E-15)', () => {
  it('names, tiers and parameter checks', () => {
    expect(isSkinMaterialName('hero_m_skin')).toBe(true);
    expect(isSkinMaterialName('hero_m_skin_fp')).toBe(false);
    expect(isSkinMaterialName('hero_m_eyes')).toBe(false);
    expect(skinTierOf(PARAMS, 'low')).toBe('512');
    expect(skinTierOf(PARAMS, 'medium')).toBe('1k');
    expect(skinTierOf(PARAMS, 'ultra')).toBe('2k');
    expect(skinTierOf(PARAMS, 'potato')).toBeNull();
    expect(checkSkinParams(PARAMS)).toEqual([]);
    expect(checkSkinParams(null)).toEqual(['not an object']);
    const bad = structuredClone(PARAMS) as unknown as { presets: { low: { tex: string } } };
    bad.presets.low.tex = '4k';
    expect(checkSkinParams(bad)).toEqual(['presets.low.tex']);
  });

  it('accepts the pipeline output when it is present', () => {
    const file = 'assets-src/out/shared/skin/skin-shader.json';
    if (!existsSync(file)) return; // CI has no pipeline output
    const params = JSON.parse(readFileSync(file, 'utf8')) as SkinShaderParams;
    expect(checkSkinParams(params)).toEqual([]);
    for (const id of ['low', 'medium', 'high', 'ultra'])
      expect(skinTierOf(params, id)).not.toBeNull();
  });

  it('prepares textures: detail tiles, mask clamps, both linear', () => {
    const t = textures();
    t.detailNormal.colorSpace = SRGBColorSpace;
    const v0 = t.mask.version;
    prepareSkinTextures(t, 8);
    expect(t.detailNormal.wrapS).toBe(RepeatWrapping);
    expect(t.detailNormal.wrapT).toBe(RepeatWrapping);
    expect(t.detailNormal.anisotropy).toBe(8);
    expect(t.mask.wrapS).toBe(ClampToEdgeWrapping);
    expect(t.detailNormal.colorSpace).toBe(NoColorSpace);
    expect(t.mask.colorSpace).toBe(NoColorSpace);
    expect(t.mask.version).toBeGreaterThan(v0);
  });

  it('builds from the glTF material and uses the skin lighting model', () => {
    const src = skinSource();
    const m = createSkinMaterial(src, textures(), PARAMS, 'low');
    expect(m).toBeInstanceOf(SkinNodeMaterial);
    expect(m.name).toBe('hero_m_skin');
    expect(m.map).toBe(src.map);
    expect(m.roughness).toBe(0.6);
    expect(m.colorNode).not.toBeNull();
    expect(m.normalNode).not.toBeNull();
    expect(m.roughnessNode).not.toBeNull();
    expect(m.skinLight?.transmission).toBe(0);
    expect(m.setupLightingModel()).toBeInstanceOf(SkinLightingModel);
    expect(m.userData.skinShader).toEqual({ preset: 'low', uvRepeat: 36.53, view: 'lit' });
    // Medium and up compile the back-light term.
    expect(createSkinMaterial(src, textures(), PARAMS, 'high').skinLight?.transmission).toBe(1.6);
    expect(() => createSkinMaterial(src, textures(), PARAMS, 'potato')).toThrow(/no preset/);
  });

  it('builds without a baked normal map', () => {
    const src = skinSource();
    src.normalMap = null;
    expect(createSkinMaterial(src, textures(), PARAMS, 'ultra').normalNode).not.toBeNull();
  });

  it('mask view draws the mask unlit, with the standard lighting model', () => {
    const m = createSkinMaterial(skinSource(), textures(), PARAMS, 'low', { view: 'mask' });
    expect(m.emissiveNode).not.toBeNull();
    expect(m.skinLight).toBeNull();
    expect(m.setupLightingModel()).not.toBeInstanceOf(SkinLightingModel);
    expect(m.userData.skinShader.view).toBe('mask');
  });

  it('a clone keeps the skin nodes and lighting (first-person body copy)', () => {
    const m = createSkinMaterial(skinSource(), textures(), PARAMS, 'medium');
    const c = m.clone();
    expect(c).toBeInstanceOf(SkinNodeMaterial);
    expect(c.skinLight).toBe(m.skinLight);
    expect(c.normalNode).toBe(m.normalNode);
    expect(c.userData.skinShader.preset).toBe('medium');
    expect(c.setupLightingModel()).toBeInstanceOf(SkinLightingModel);
    expect(isAppliedSkin(c)).toBe(false); // a copy is not re-applied to
  });

  it('applies to *_skin meshes only, sharing one material per original', () => {
    const { root, body, head, eyes } = rig();
    const eyeMat = eyes.material;
    expect(applySkinMaterial(root, textures(), PARAMS, 'low')).toBe(2);
    expect(body.material).toBeInstanceOf(SkinNodeMaterial);
    expect(head.material).toBe(body.material);
    expect(eyes.material).toBe(eyeMat);
    expect(isAppliedSkin(body.material as Material)).toBe(true);
    expect(originalMaterial(body.material as Material).name).toBe('hero_m_skin');
  });

  it('reuses the built material, rebuilds and disposes on a preset change', () => {
    const { root, body } = rig();
    const t = textures();
    applySkinMaterial(root, t, PARAMS, 'low');
    const low = body.material as Material;
    applySkinMaterial(root, t, PARAMS, 'low');
    expect(body.material).toBe(low);
    const lowGone = disposed(low);
    applySkinMaterial(root, t, PARAMS, 'high');
    expect(body.material).not.toBe(low);
    expect(lowGone.value).toBe(true);
    expect((body.material as Material).userData.skinShader.preset).toBe('high');
    // A clone of the rig (another character) picks up the cached build.
    const other = new Mesh(undefined, originalMaterial(body.material as Material));
    applySkinMaterial(other, t, PARAMS, 'high');
    expect(other.material).toBe(body.material);
  });

  it('removes back to the glTF material and re-applies without a rebuild', () => {
    const src = skinSource();
    const { root, body, head } = rig(src);
    const t = textures();
    applySkinMaterial(root, t, PARAMS, 'medium');
    const built = body.material;
    expect(removeSkinMaterial(root)).toBe(2);
    expect(body.material).toBe(src);
    expect(head.material).toBe(src);
    expect(removeSkinMaterial(root)).toBe(0);
    applySkinMaterial(root, t, PARAMS, 'medium');
    expect(body.material).toBe(built);
  });

  it('finds skin materials in a loaded rig', () => {
    expect(hasSkinMaterial(rig().root)).toBe(true);
    const plain = new Group();
    plain.add(new Mesh(undefined, new MeshStandardMaterial({ name: 'coat' })));
    expect(hasSkinMaterial(plain)).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------
// Loading from packs and the runtime controller

const BLOB = 'https://store.example';

function skinPack(blobTiers?: TierId[]): PackManifest {
  const files = [{ path: SKIN_PARAMS_PATH, bytes: 100 }];
  for (const t of ['512', '1k', '2k'] as TierId[])
    for (const p of skinTexturePaths(t)) files.push({ path: p, bytes: 10 });
  const m: PackManifest = { format: 1, id: 'common', hash: 'abc123', files };
  if (blobTiers) m.blobTiers = blobTiers;
  return m;
}

function packs(blobTiers?: TierId[], params: unknown = PARAMS): PackLoader {
  return new PackLoader({
    index: { format: 1, blobOrigin: BLOB, packs: [summarizePack(skinPack(blobTiers))] },
    fetch: async (url) =>
      url.endsWith('skin-shader.json')
        ? new Response(JSON.stringify(params))
        : new Response('', { status: 404 }),
  });
}

/** KTX2 stand-in: a Texture per URL; storage-origin URLs (or `failAll`) fail. */
function fakeKtx(failAll = false): KtxLike & { urls: string[]; made: Texture[] } {
  const urls: string[] = [];
  const made: Texture[] = [];
  return {
    urls,
    made,
    load(url, onLoad, _progress, onError) {
      urls.push(url);
      if (failAll || url.startsWith(BLOB)) {
        onError?.(new Error('Failed to fetch'));
        return;
      }
      const t = new Texture();
      t.name = url;
      made.push(t);
      onLoad(t as never);
    },
  };
}

describe('skin textures from packs', () => {
  it('loads both textures at the wanted tier from the static deploy', async () => {
    const ktx = fakeKtx();
    const p = packs();
    const got = await loadPackTextures(null, p, skinTexturePaths('1k'), '1k', { ktx2: ktx });
    expect(got.tier).toBe('1k');
    expect(got.fellBack).toBe(false);
    expect(ktx.urls).toEqual([
      '/packs/common/abc123/shared/skin/tex/1k/skin_detail_normal.ktx2',
      '/packs/common/abc123/shared/skin/tex/1k/skin_mask.ktx2',
    ]);
    expect(got.textures.map((t) => t.name)).toEqual(ktx.urls);
  });

  it('falls back to the static Low tier when the storage origin fails', async () => {
    const ktx = fakeKtx();
    const p = packs(['1k', '2k']);
    const got = await loadPackTextures(null, p, skinTexturePaths('2k'), '2k', { ktx2: ktx });
    expect(ktx.urls[0]).toBe(
      `${BLOB}/packs/common/abc123/shared/skin/tex/2k/skin_detail_normal.ktx2`,
    );
    expect(got.tier).toBe('512');
    expect(got.fellBack).toBe(true);
    expect(got.origin).toBe('static');
    expect(p.blobDown).not.toBeNull();
    expect(p.view().fallbacks).toBe(1);
  });

  it('throws when the static tier fails too', async () => {
    await expect(
      loadPackTextures(null, packs(), skinTexturePaths('512'), '512', { ktx2: fakeKtx(true) }),
    ).rejects.toThrow(/textures failed/);
  });
});

/** A target like AnimatedCharacter: restyle wraps the apply (first-person copy down and up). */
function target(): SkinTarget & { calls: number; model: Group } {
  const { root } = rig();
  return {
    calls: 0,
    model: root,
    root,
    restyle(apply) {
      this.calls++;
      apply(this.model);
    },
  };
}

describe('CharacterSkin controller', () => {
  it('needs the skin files in a pack', async () => {
    const none = new PackLoader({ index: null });
    expect(skinAssetsAvailable(none)).toBe(false);
    expect(skinAssetsAvailable(packs())).toBe(true);
    await expect(
      CharacterSkin.create(null, 'low', { packs: none, ktx2: fakeKtx() }),
    ).rejects.toThrow(/no pack/);
    await expect(
      CharacterSkin.create(null, 'low', {
        packs: packs(undefined, { uvRepeat: 0 }),
        ktx2: fakeKtx(),
      }),
    ).rejects.toThrow(/bad skin-shader/);
  });

  it('applies on track, rebuilds on preset change and frees the old tier', async () => {
    const ktx = fakeKtx();
    const skin = await CharacterSkin.create(null, 'low', { packs: packs(), ktx2: ktx });
    expect(skin.state().tier).toBe('512');
    const template = rig();
    skin.track(template.root);
    const ch = target();
    const untrack = skin.track(ch);
    expect(ch.calls).toBe(1);
    expect(skin.state().meshes).toBe(4);
    expect(skin.wearing()).toEqual({ 'low:lit': 4 });
    const [lowDetail] = ktx.made;
    let lowFreed = false;
    lowDetail!.addEventListener('dispose', () => (lowFreed = true));

    await skin.setPreset('high');
    const s = skin.state();
    expect(s.preset).toBe('high');
    expect(s.tier).toBe('2k');
    expect(s.rebuilds).toBe(1);
    expect(ch.calls).toBe(2);
    expect(lowFreed).toBe(true);
    expect(skin.textures?.detailNormal.anisotropy).toBe(8);
    expect(skin.wearing()).toEqual({ 'high:lit': 4 });
    expect((template.body.material as Material).userData.skinShader.preset).toBe('high');

    // Same tier: no texture load, materials rebuilt for the preset.
    const loads = ktx.urls.length;
    await skin.setPreset('ultra');
    expect(ktx.urls.length).toBe(loads);
    expect(skin.wearing()).toEqual({ 'ultra:lit': 4 });

    untrack();
    expect(skin.state().targets).toBe(1);
  });

  it('switches off, shows the mask and back', async () => {
    const skin = await CharacterSkin.create(null, 'medium', { packs: packs(), ktx2: fakeKtx() });
    const { root, body } = rig();
    const src = body.material;
    skin.track(root);
    skin.setEnabled(false);
    expect(body.material).toBe(src);
    expect(skin.wearing()).toEqual({ gltf: 2 });
    skin.setEnabled(true);
    skin.setView('mask');
    expect(skin.wearing()).toEqual({ 'medium:mask': 2 });
    skin.setView('lit');
    expect(skin.wearing()).toEqual({ 'medium:lit': 2 });
    skin.dispose();
    expect(body.material).toBe(src);
  });

  it('tuning rebuilds with the new values instead of reusing the cached build', async () => {
    const params = structuredClone(PARAMS);
    const skin = await CharacterSkin.create(null, 'low', {
      packs: packs(undefined, params),
      ktx2: fakeKtx(),
    });
    const { root, body } = rig();
    skin.track(root);
    const before = body.material as SkinNodeMaterial;
    expect(before.skinLight?.transmission).toBe(0);
    const out = skin.tune({ transmission: 0.5 });
    expect(out.transmission).toBe(0.5);
    const after = body.material as SkinNodeMaterial;
    expect(after).not.toBe(before);
    expect(after.skinLight?.transmission).toBe(0.5);
  });

  it('keeps the old preset when a rebuild fails', async () => {
    const skin = await CharacterSkin.create(null, 'low', { packs: packs(), ktx2: fakeKtx() });
    await expect(skin.setPreset('potato' as never)).rejects.toThrow(/unknown preset/);
    expect(skin.state().preset).toBe('low');
    expect(skin.state().error).toMatch(/unknown preset/);
    await skin.setPreset('medium'); // the queue keeps working
    expect(skin.state().tier).toBe('1k');
  });

  it('one controller per renderer; a later preset rebuilds it', async () => {
    const p = packs();
    const ktx = fakeKtx();
    const a = await characterSkinFor(null, 'low', { packs: p, ktx2: ktx });
    const b = await characterSkinFor(null, 'low', { packs: p, ktx2: ktx });
    expect(b).toBe(a);
    const { root } = rig();
    a.track(root);
    const c = await characterSkinFor(null, 'high', { packs: p, ktx2: ktx });
    expect(c).toBe(a);
    expect(a.wearing()).toEqual({ 'high:lit': 2 });
  });
});
