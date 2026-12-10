import { describe, expect, it } from 'vitest';
import {
  buildVersion,
  chooseStrategy,
  isCacheableResponse,
  packCacheName,
  parsePackPath,
  shellCacheName,
  staleCaches,
} from '../../src/ui/sw/strategy';

const ORIGIN = 'https://game.example';
const route = (url: string, extra: { method?: string; mode?: string; hasRange?: boolean } = {}) =>
  chooseStrategy({ url, method: 'GET', mode: 'cors', origin: ORIGIN, ...extra });

describe('service worker routing', () => {
  it('navigations are network-first (navigation)', () => {
    expect(route(`${ORIGIN}/`, { mode: 'navigate' })).toBe('navigation');
    expect(route(`${ORIGIN}/?test=1&seed=3`, { mode: 'navigate' })).toBe('navigation');
    expect(route(`${ORIGIN}/some/deep/link`, { mode: 'navigate' })).toBe('navigation');
  });

  it('cross-origin navigations are left alone', () => {
    expect(route('https://other.example/', { mode: 'navigate' })).toBe('network');
  });

  it('hashed build files are cache-first', () => {
    expect(route(`${ORIGIN}/assets/index-B5vSXtit.css`, { mode: 'no-cors' })).toBe('asset');
    expect(route(`${ORIGIN}/assets/chunk-abc.js`)).toBe('asset');
  });

  it('packs are cache-first on this origin and on a storage origin', () => {
    expect(route(`${ORIGIN}/packs/m01/ab12cd/manifest.json`)).toBe('pack');
    expect(route(`${ORIGIN}/packs/common/ff00/tex/512/skin.ktx2`)).toBe('pack');
    expect(route('https://store.public.blob.example/packs/m01/ab12cd/geo.glb')).toBe('pack');
  });

  it('everything else goes to the network', () => {
    expect(route(`${ORIGIN}/sw.js`)).toBe('network');
    expect(route(`${ORIGIN}/favicon.svg`)).toBe('network');
    expect(route(`${ORIGIN}/api/anything`)).toBe('network');
    expect(route('https://cdn.example/assets/x.js')).toBe('network');
    expect(route(`${ORIGIN}/assets/`)).toBe('network');
    expect(route(`${ORIGIN}/packs/m01/manifest.json`)).toBe('network');
  });

  it('non-GET, range and non-http requests are never handled', () => {
    expect(route(`${ORIGIN}/assets/a.js`, { method: 'POST' })).toBe('network');
    expect(route(`${ORIGIN}/packs/m01/ab/geo.glb`, { hasRange: true })).toBe('network');
    expect(route('chrome-extension://abc/assets/a.js')).toBe('network');
    expect(route('not a url')).toBe('network');
  });

  it('parses pack identities', () => {
    expect(parsePackPath('/packs/m01/ab12/tex/512/a.ktx2')).toEqual({
      packId: 'm01',
      hash: 'ab12',
    });
    expect(parsePackPath('/packs/m01/ab12')).toBeNull();
    expect(parsePackPath('/assets/x.js')).toBeNull();
  });
});

describe('service worker caching rules', () => {
  it('stores only complete basic or CORS responses', () => {
    expect(isCacheableResponse({ status: 200, type: 'basic' })).toBe(true);
    expect(isCacheableResponse({ status: 200, type: 'cors' })).toBe(true);
    expect(isCacheableResponse({ status: 200, type: 'opaque' })).toBe(false);
    expect(isCacheableResponse({ status: 0, type: 'opaque' })).toBe(false);
    expect(isCacheableResponse({ status: 206, type: 'cors' })).toBe(false);
    expect(isCacheableResponse({ status: 404, type: 'basic' })).toBe(false);
    expect(isCacheableResponse({ status: 200, type: 'opaqueredirect' })).toBe(false);
  });

  it('names caches by build and format version', () => {
    const version = buildVersion('1.0.0', 'abc123');
    expect(version).toBe('1.0.0-abc123');
    expect(shellCacheName(version)).toBe('arc-shell-1.0.0-abc123');
    expect(packCacheName()).toBe('arc-sw-packs-v1');
  });

  it('deletes old shell caches and other pack-format versions only', () => {
    const current = shellCacheName('1.0.1-new');
    const packs = packCacheName('v2');
    const names = [
      'arc-shell-1.0.0-old',
      current,
      'arc-sw-packs-v1',
      packs,
      'packs-v1', // the engine's own pack cache: never touched
      'something-else',
    ];
    expect(staleCaches(names, current, packs)).toEqual(['arc-shell-1.0.0-old', 'arc-sw-packs-v1']);
    expect(staleCaches([current, packs], current, packs)).toEqual([]);
  });
});

describe('service worker precache reuse', () => {
  it('copies only hashed build files from an older shell cache', async () => {
    const { reusableShellUrl } = await import('../../src/ui/sw/strategy');
    expect(reusableShellUrl('/assets/basis_transcoder-VXdx5NbI.wasm')).toBe(true);
    expect(reusableShellUrl('/assets/index-CCNE6TD7.js')).toBe(true);
    expect(reusableShellUrl('/index.html')).toBe(false);
    expect(reusableShellUrl('/packs/common/aaa/x.glb')).toBe(false);
  });
});
