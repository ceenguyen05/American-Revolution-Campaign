import { describe, expect, it } from 'vitest';
import { Group, Mesh, MeshStandardMaterial, Texture } from 'three';
import type { GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { summarizePack, type PackManifest, type TierId } from '../../src/core/assets/pack-format';
import { PackLoader } from '../../src/core/assets/pack-loader';
import { ktx2View, loadPackGltf, type KtxLike } from '../../src/render/pack-gltf';

const BLOB = 'https://store.example';

function loader(blobTiers?: TierId[], blobOrigin: string | null = BLOB): PackLoader {
  const m: PackManifest = {
    format: 1,
    id: 'common',
    hash: 'aaa111',
    files: [
      { path: 'characters/hero_m/hero_m.glb', bytes: 1000 },
      { path: 'characters/hero_m/tex/512/skin.ktx2', bytes: 1 },
      { path: 'characters/hero_m/tex/1k/skin.ktx2', bytes: 1 },
      { path: 'characters/hero_m/tex/2k/skin.ktx2', bytes: 1 },
    ],
  };
  if (blobTiers) m.blobTiers = blobTiers;
  return new PackLoader({ index: { format: 1, blobOrigin, packs: [summarizePack(m)] } });
}

/** KTX2 stand-in: records URLs; storage-origin URLs fail like a locked store. */
function fakeKtx(): KtxLike & { urls: string[] } {
  const urls: string[] = [];
  return {
    urls,
    load(url, onLoad, _progress, onError) {
      urls.push(url);
      if (url.startsWith(BLOB)) onError?.(new Error('Failed to fetch'));
      else onLoad(new Texture() as never);
    },
  };
}

/**
 * GLTFLoader stand-in: resolves the glb's canonical texture (tex/1k/) next to the glb, the
 * way GLTFLoader does, and hands it to the KTX2 loader it was given.
 */
function fakeGltf(glbUrls: string[]) {
  return (gl: GLTFLoader, url: string): Promise<GLTF> => {
    glbUrls.push(gl.manager.resolveURL(url));
    const ktx = (gl as unknown as { ktx2Loader: KtxLike }).ktx2Loader;
    const dir = url.slice(0, url.lastIndexOf('/') + 1);
    return new Promise((resolve) => {
      const mat = new MeshStandardMaterial();
      const done = (tex: Texture | null): void => {
        mat.map = tex;
        const scene = new Group();
        scene.add(new Mesh(undefined, mat));
        resolve({ scene } as unknown as GLTF);
      };
      ktx.load(
        `${dir}tex/1k/skin.ktx2`,
        (t) => done(t as unknown as Texture),
        undefined,
        () => done(null),
      );
    });
  };
}

describe('pack glTF loading', () => {
  it('ktx2View rewrites URLs and reports failures', () => {
    const shared = fakeKtx();
    const failed: string[] = [];
    let errors = 0;
    const view = ktx2View(
      shared,
      (u) => u.replace('/a/', `${BLOB}/b/`),
      (u) => failed.push(u),
    );
    view.load(
      '/a/x.ktx2',
      () => undefined,
      undefined,
      () => errors++,
    );
    expect(shared.urls).toEqual([`${BLOB}/b/x.ktx2`]);
    expect(failed).toEqual([`${BLOB}/b/x.ktx2`]);
    expect(errors).toBe(1);
  });

  it('loads the preset tier from the static deploy (Low)', async () => {
    const packs = loader();
    const ktx = fakeKtx();
    const glbs: string[] = [];
    const r = await loadPackGltf(null, packs, 'characters/hero_m/hero_m.glb', '512', {
      ktx2: ktx,
      load: fakeGltf(glbs),
    });
    expect(glbs).toEqual(['/packs/common/aaa111/characters/hero_m/hero_m.glb']);
    expect(ktx.urls).toEqual(['/packs/common/aaa111/characters/hero_m/tex/512/skin.ktx2']);
    expect(r).toMatchObject({ pack: 'common', tier: '512', origin: 'static', fellBack: false });
    expect(r.missing).toEqual([]);
    expect(packs.view().loads).toEqual([
      {
        pack: 'common',
        asset: 'characters/hero_m/hero_m.glb',
        tier: '512',
        origin: 'static',
        fellBack: false,
      },
    ]);
  });

  it('falls back to the static Low tier when the storage origin fails, and stays there', async () => {
    const packs = loader(['1k', '2k']);
    const ktx = fakeKtx();
    const r = await loadPackGltf(null, packs, 'characters/hero_m/hero_m.glb', '2k', {
      ktx2: ktx,
      load: fakeGltf([]),
    });
    expect(ktx.urls).toEqual([
      `${BLOB}/packs/common/aaa111/characters/hero_m/tex/2k/skin.ktx2`,
      '/packs/common/aaa111/characters/hero_m/tex/512/skin.ktx2',
    ]);
    expect(r).toMatchObject({ tier: '512', origin: 'static', fellBack: true, missing: [] });
    expect(packs.blobDown).toContain('texture failed');
    expect(packs.view()).toMatchObject({ failures: 1, fallbacks: 1 });
    // The next load goes straight to the static tier.
    ktx.urls.length = 0;
    const again = await loadPackGltf(null, packs, 'characters/hero_m/hero_m.glb', '2k', {
      ktx2: ktx,
      load: fakeGltf([]),
    });
    expect(ktx.urls).toEqual(['/packs/common/aaa111/characters/hero_m/tex/512/skin.ktx2']);
    expect(again.fellBack).toBe(false);
  });

  it('a static Low failure leaves the texture missing instead of retrying', async () => {
    const packs = loader();
    let calls = 0;
    const ktx: KtxLike = {
      load(_url, _onLoad, _p, onError) {
        calls++;
        onError?.(new Error('HTTP 404'));
      },
    };
    const r = await loadPackGltf(null, packs, 'characters/hero_m/hero_m.glb', '512', {
      ktx2: ktx,
      load: fakeGltf([]),
    });
    expect(calls).toBe(1);
    expect(r.missing).toEqual(['/packs/common/aaa111/characters/hero_m/tex/512/skin.ktx2']);
    expect(packs.blobDown).toBeNull();
  });

  it('rejects assets no pack holds', async () => {
    await expect(
      loadPackGltf(null, loader(), 'characters/nobody/nobody.glb', '512', { ktx2: fakeKtx() }),
    ).rejects.toThrow('no pack holds characters/nobody/nobody.glb');
  });
});
