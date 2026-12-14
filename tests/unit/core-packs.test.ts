import { describe, expect, it } from 'vitest';
import {
  assetKey,
  checkPackBudgets,
  downloadBytes,
  packHashInput,
  packKind,
  parsePackPath,
  pickTier,
  storedBytes,
  summarizePack,
  tierForSize,
  tierOfPath,
  validateManifest,
  withTier,
  type PackIndex,
  type PackManifest,
  type PackSummary,
  type TierId,
} from '../../src/core/assets/pack-format';
import {
  builtPackIndex,
  PackLoader,
  parseTierList,
  type CacheStorageLike,
} from '../../src/core/assets/pack-loader';
import { PRESETS } from '../../src/core/presets';

const MB = 1_000_000;

function manifest(id: string, hash: string, files: Array<[string, number]>, blobTiers?: TierId[]) {
  const m: PackManifest = {
    format: 1,
    id,
    hash,
    files: files.map(([path, bytes]) => ({ path, bytes })),
  };
  if (blobTiers) m.blobTiers = blobTiers;
  return m;
}

const HERO: Array<[string, number]> = [
  ['characters/hero_m/hero_m.glb', 1000],
  ['characters/hero_m/tex/512/skin.ktx2', 100],
  ['characters/hero_m/tex/1k/skin.ktx2', 400],
  ['characters/hero_m/tex/2k/skin.ktx2', 1600],
  ['anim/loco_base/loco_base.glb', 300],
  ['anim/loco_base/loco_base.manifest.json', 20],
];

const common = (blobTiers?: TierId[]) => manifest('common', 'aaa111', HERO, blobTiers);

function index(packs: PackManifest[], blobOrigin: string | null = null): PackIndex {
  return { format: 1, blobOrigin, packs: packs.map((m) => summarizePack(m)) };
}

function summary(id: string, base: number, tiers: Partial<Record<TierId, number>>): PackSummary {
  const tierBytes = { '512': 0, '1k': 0, '2k': 0, ...tiers };
  return {
    id,
    hash: 'h',
    kind: packKind(id),
    requires: [],
    baseBytes: base,
    tierBytes,
    tiers: (['512', '1k', '2k'] as const).filter((t) => tierBytes[t] > 0),
    blobTiers: [],
    provides: [],
    fileCount: 1,
  };
}

describe('pack format', () => {
  it('maps presets to tier folders (no 4K)', () => {
    expect(tierForSize(PRESETS.low.textureTier)).toBe('512');
    expect(tierForSize(PRESETS.medium.textureTier)).toBe('1k');
    expect(tierForSize(PRESETS.high.textureTier)).toBe('2k');
    expect(tierForSize(PRESETS.ultra.textureTier)).toBe('2k');
    expect(tierForSize(4096)).toBe('2k');
  });

  it('reads and moves tier folders in paths and URLs', () => {
    expect(tierOfPath('characters/a/tex/1k/x.ktx2')).toBe('1k');
    expect(tierOfPath('tex/2k/x.ktx2')).toBe('2k');
    expect(tierOfPath('characters/a/a.glb')).toBeNull();
    expect(tierOfPath('characters/a/tex/4k/x.ktx2')).toBeNull();
    expect(withTier('https://h/packs/p/h/c/tex/1k/x.ktx2', '512')).toBe(
      'https://h/packs/p/h/c/tex/512/x.ktx2',
    );
    expect(withTier('c/a.glb', '2k')).toBe('c/a.glb');
  });

  it('keys assets by their first two folders and classifies pack ids', () => {
    expect(assetKey('characters/hero_m/tex/1k/x.ktx2')).toBe('characters/hero_m');
    expect(assetKey('anim/loco_base/loco_base.glb')).toBe('anim/loco_base');
    expect(assetKey('terrain/height.bin')).toBe('terrain');
    expect(packKind('common')).toBe('common');
    expect(packKind('title')).toBe('title');
    expect(packKind('set-05-lexington')).toBe('location');
    expect(packKind('a4-north-bridge')).toBe('mission');
    expect(packKind('dev')).toBe('dev');
  });

  it('parses pack URL paths', () => {
    expect(parsePackPath('/packs/common/aaa111/characters/x.glb')).toEqual({
      packId: 'common',
      hash: 'aaa111',
      file: 'characters/x.glb',
    });
    expect(parsePackPath('/packs/common/aaa111')).toBeNull();
    expect(parsePackPath('/assets/x.js')).toBeNull();
  });

  it('hashes the same content to the same input whatever the file order', () => {
    const a = packHashInput([
      { path: 'b', sha256: '2' },
      { path: 'a', sha256: '1' },
    ]);
    const b = packHashInput([
      { path: 'a', sha256: '1' },
      { path: 'b', sha256: '2' },
    ]);
    expect(a).toBe(b);
    expect(a).not.toBe(packHashInput([{ path: 'a', sha256: '1' }]));
  });

  it('validates manifests', () => {
    expect(validateManifest(common())).toEqual([]);
    expect(validateManifest(null)).toEqual(['manifest is not an object']);
    const bad = { ...common(), format: 2, files: [{ path: '../x', bytes: 1 }], blobTiers: ['4k'] };
    expect(validateManifest(bad)).toEqual([
      'format 2 (expected 1)',
      'bad file path ../x',
      'bad blobTiers',
    ]);
    const dup = manifest('p', 'h', [
      ['a/b', 1],
      ['a/b', 1],
    ]);
    expect(validateManifest(dup)).toEqual(['a/b: listed twice']);
  });

  it('summarizes bytes per tier and what a pack provides', () => {
    const s = summarizePack(common(['1k', '2k']), 50);
    expect(s.baseBytes).toBe(1000 + 300 + 20 + 50);
    expect(s.tierBytes).toEqual({ '512': 100, '1k': 400, '2k': 1600 });
    expect(s.tiers).toEqual(['512', '1k', '2k']);
    expect(s.blobTiers).toEqual(['1k', '2k']);
    expect(s.provides).toEqual(['anim/loco_base', 'characters/hero_m']);
    expect(downloadBytes(s, '512')).toBe(1370 + 100);
    expect(downloadBytes(s, '2k')).toBe(1370 + 1600);
    expect(storedBytes(s)).toBe(1370 + 2100);
  });

  it('picks the wanted tier, else the nearest lower, else the lowest', () => {
    expect(pickTier({ tiers: ['512', '1k', '2k'] }, '1k')).toBe('1k');
    expect(pickTier({ tiers: ['512', '1k'] }, '2k')).toBe('1k');
    expect(pickTier({ tiers: ['1k', '2k'] }, '512')).toBe('1k');
    expect(pickTier({ tiers: [] }, '1k')).toBeNull();
    expect(pickTier({ tiers: ['512', '1k', '2k'] }, '2k', (t) => t === '512')).toBe('512');
  });
});

describe('pack budgets (ADR 0007, ADR 0010)', () => {
  it('passes packs at the planning averages', () => {
    const packs = [
      summary('common', 8 * MB, { '512': 4 * MB, '2k': 18 * MB }), // the ART-26 starter
      summary('cast', 17 * MB, { '512': 3 * MB, '2k': 10 * MB }),
      ...Array.from({ length: 10 }, (_, i) =>
        summary(`set-${i}`, 2 * MB, { '512': 5 * MB, '2k': 18 * MB }),
      ),
      ...Array.from({ length: 24 }, (_, i) =>
        summary(`m${i}`, 0.5 * MB, { '512': 1.5 * MB, '2k': 4.5 * MB }),
      ),
    ];
    const report = checkPackBudgets(packs);
    expect(report.problems).toEqual([]);
    expect(report.totals.low).toBe(12 * MB + 20 * MB + 70 * MB + 48 * MB);
  });

  it('fails a pack over its ceiling, any total over its limit and big static files', () => {
    const report = checkPackBudgets(
      [
        summary('a1-mission', 1 * MB, { '512': 4.5 * MB, '2k': 10 * MB }),
        summary('common', 42 * MB, { '512': 1 * MB, '1k': 200 * MB, '2k': 400 * MB }),
      ],
      { common: { path: 'big.glb', bytes: 41 * MB } },
    );
    expect(report.problems).toEqual([
      'a1-mission: Low 5.50 MB over the mission ceiling 5.00 MB',
      'common: Low 43.00 MB over the common ceiling 15.00 MB',
      'common: High 442.00 MB over the common ceiling 30.00 MB',
      'common: big.glb is 41.00 MB; split files over 40 MB',
      'campaign stores 658.50 MB, over 600.00 MB',
      'a High playthrough downloads 453.00 MB, over 400.00 MB',
    ]);
  });

  it('counts location and mission packs against the plan; the dev pack is not campaign content', () => {
    const packs = Array.from({ length: 25 }, (_, i) => summary(`m${i}`, 1000, {}));
    expect(checkPackBudgets(packs).problems).toEqual(['25 mission packs, over the planned 24']);
    const dev = summary('dev', 700 * MB, {});
    const r = checkPackBudgets([dev]);
    expect(r.totals.stored).toBe(0);
    expect(r.problems).toEqual([
      'dev: Low 700.00 MB over the dev ceiling 30.00 MB',
      'dev: High 700.00 MB over the dev ceiling 80.00 MB',
    ]);
  });
});

/** Fake fetch over a map of URL -> bytes; URLs on `deadOrigin` fail like a locked store. */
function fakeNet(files: Record<string, number | object>, deadOrigin?: string) {
  const requests: string[] = [];
  const fetch = async (url: string): Promise<Response> => {
    requests.push(url);
    if (deadOrigin && url.startsWith(deadOrigin)) throw new TypeError('Failed to fetch');
    const v = files[url];
    if (v === undefined) return new Response('missing', { status: 404 });
    if (typeof v === 'object') return new Response(JSON.stringify(v));
    // Two chunks per file, so progress moves inside a file.
    const half = Math.floor(v / 2);
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(new Uint8Array(half));
        c.enqueue(new Uint8Array(v - half));
        c.close();
      },
    });
    return new Response(body);
  };
  return { fetch, requests };
}

function filesOf(m: PackManifest, origin = ''): Record<string, number | object> {
  const out: Record<string, number | object> = {
    [`/packs/${m.id}/${m.hash}/manifest.json`]: m,
  };
  for (const f of m.files) out[`${origin}/packs/${m.id}/${m.hash}/${f.path}`] = f.bytes;
  return out;
}

describe('pack loader', () => {
  it('has no packs without a build index (tests, the thin mission build)', () => {
    expect(builtPackIndex()).toBeNull();
    const loader = new PackLoader({ index: null });
    expect(loader.available).toBe(false);
    expect(loader.has('characters/hero_m')).toBe(false);
  });

  it('finds the pack for an asset; real packs win over the dev pack', () => {
    const dev = manifest('dev', 'ddd', HERO);
    const loader = new PackLoader({ index: index([dev, common()]) });
    expect(loader.packFor('characters/hero_m/hero_m.glb')?.id).toBe('common');
    expect(loader.has('characters/hero_m', 'anim/loco_base/loco_base.glb')).toBe(true);
    expect(loader.has('characters/hero_f')).toBe(false);
    const onlyDev = new PackLoader({ index: index([dev]) });
    expect(onlyDev.packFor('anim/loco_base/x')?.id).toBe('dev');
  });

  it('selects the tier by preset and serves static files from the deploy', () => {
    const loader = new PackLoader({ index: index([common()]) });
    const pack = loader.pack('common')!;
    expect(loader.tierFor(pack, tierForSize(PRESETS.low.textureTier))).toBe('512');
    expect(loader.tierFor(pack, tierForSize(PRESETS.medium.textureTier))).toBe('1k');
    expect(loader.tierFor(pack, tierForSize(PRESETS.high.textureTier))).toBe('2k');
    expect(loader.fileUrl(pack, 'characters/hero_m/hero_m.glb')).toBe(
      '/packs/common/aaa111/characters/hero_m/hero_m.glb',
    );
    expect(loader.fileUrl(pack, 'characters/hero_m/tex/1k/skin.ktx2', '512')).toBe(
      '/packs/common/aaa111/characters/hero_m/tex/512/skin.ktx2',
    );
  });

  it('a held pack answers isHeld for its files until it is released', () => {
    const loader = new PackLoader({ index: index([common()]) });
    const file = 'characters/hero_m/hero_m.glb';
    expect(loader.isHeld(file)).toBe(false);
    loader.hold('common');
    expect(loader.isHeld(file)).toBe(true);
    expect(loader.isHeld('characters/nobody/nobody.glb')).toBe(false);
    loader.release('common');
    expect(loader.isHeld(file)).toBe(false);
  });

  it('rewrites loader URLs to the tier and its host', () => {
    const blob = 'https://store.example';
    const loader = new PackLoader({ index: index([common(['1k', '2k'])], `${blob}/`) });
    expect(loader.blobOrigin).toBe(blob);
    const glbDir = 'http://localhost:4280/packs/common/aaa111/characters/hero_m/';
    expect(loader.rewrite(`${glbDir}tex/1k/skin.ktx2`, '2k')).toBe(
      `${blob}/packs/common/aaa111/characters/hero_m/tex/2k/skin.ktx2`,
    );
    expect(loader.rewrite(`${glbDir}tex/1k/skin.ktx2`, '512')).toBe(
      '/packs/common/aaa111/characters/hero_m/tex/512/skin.ktx2',
    );
    // Shared files stay static whatever the tier.
    expect(loader.rewrite(`${glbDir}hero_m.glb`, '2k')).toBe(
      '/packs/common/aaa111/characters/hero_m/hero_m.glb',
    );
    // Unknown packs, old hashes and other URLs pass through.
    expect(loader.rewrite('/packs/common/old/x/tex/1k/a.ktx2', '2k')).toBe(
      '/packs/common/old/x/tex/1k/a.ktx2',
    );
    expect(loader.rewrite('/assets/basis_transcoder.wasm', '2k')).toBe(
      '/assets/basis_transcoder.wasm',
    );
    expect(loader.isBlobUrl(`${blob}/packs/common/aaa111/x`)).toBe(true);
    expect(loader.isBlobUrl('/packs/common/aaa111/x')).toBe(false);
  });

  it('falls back to the static tiers once the storage origin is down or missing', () => {
    const withBlob = new PackLoader({ index: index([common(['1k', '2k'])], 'https://s') });
    const pack = withBlob.pack('common')!;
    expect(withBlob.tierFor(pack, '2k')).toBe('2k');
    expect(withBlob.originOf(pack, '2k')).toBe('blob');
    withBlob.markBlobDown('HTTP 403');
    withBlob.markBlobDown('ignored: first reason wins');
    expect(withBlob.blobDown).toBe('HTTP 403');
    expect(withBlob.tierFor(pack, '2k')).toBe('512');
    expect(withBlob.fileUrl(pack, 'characters/hero_m/tex/2k/skin.ktx2')).toBe(
      '/packs/common/aaa111/characters/hero_m/tex/512/skin.ktx2',
    );
    // Blob tiers declared but no origin configured: never used.
    const noOrigin = new PackLoader({ index: index([common(['1k', '2k'])]) });
    expect(noOrigin.tierFor(noOrigin.pack('common')!, '2k')).toBe('512');
    // Test override: point tiers at a host and back.
    noOrigin.overrideBlob('https://t/', ['2k']);
    const p2 = noOrigin.pack('common')!;
    expect(noOrigin.tierFor(p2, '2k')).toBe('2k');
    expect(noOrigin.tierFor(p2, '1k')).toBe('1k');
    expect(noOrigin.fileUrl(p2, 'characters/hero_m/tex/1k/skin.ktx2', '2k')).toBe(
      'https://t/packs/common/aaa111/characters/hero_m/tex/2k/skin.ktx2',
    );
    expect(parseTierList('1k, 2k,4k,')).toEqual(['1k', '2k']);
  });

  it('fetches and checks manifests once', async () => {
    const m = common();
    const net = fakeNet(filesOf(m));
    const loader = new PackLoader({ index: index([m]), fetch: net.fetch });
    const [a, b] = await Promise.all([loader.manifest('common'), loader.manifest('common')]);
    expect(a).toBe(b);
    expect(net.requests).toEqual(['/packs/common/aaa111/manifest.json']);
    await expect(loader.manifest('nope')).rejects.toThrow('unknown pack nope');
    const wrong = new PackLoader({
      index: index([m]),
      fetch: fakeNet({ '/packs/common/aaa111/manifest.json': { ...m, hash: 'zzz' } }).fetch,
    });
    await expect(wrong.manifest('common')).rejects.toThrow('manifest is common/zzz');
  });

  it('prefetches shared files plus one tier with byte progress, writing no cache', async () => {
    const m = common();
    const net = fakeNet(filesOf(m));
    const loader = new PackLoader({ index: index([m]), fetch: net.fetch });
    const progress: Array<[number, number]> = [];
    const r = await loader.prefetch('common', '1k', {
      onProgress: (p) => progress.push([p.loaded, p.total]),
      concurrency: 2,
    });
    expect(r).toEqual({ pack: 'common', tier: '1k', files: 4, bytes: 1720, fellBack: false });
    expect(net.requests.filter((u) => u.includes('/tex/')).sort()).toEqual([
      '/packs/common/aaa111/characters/hero_m/tex/1k/skin.ktx2',
    ]);
    expect(progress[0]).toEqual([0, 1720]);
    expect(progress.at(-1)).toEqual([1720, 1720]);
    for (let i = 1; i < progress.length; i++)
      expect(progress[i]![0]).toBeGreaterThanOrEqual(progress[i - 1]![0]);
    expect(progress.length).toBeGreaterThan(5);
    expect(loader.view().prefetchedBytes).toBe(1720);
    expect(loader.bytesFor('common', '1k')).toBe(1720);
  });

  it('prefetch falls back to the static Low tier when the storage origin fails', async () => {
    const m = common(['1k', '2k']);
    const dead = 'https://locked.example';
    const net = fakeNet(filesOf(m), dead);
    const loader = new PackLoader({ index: index([m], dead), fetch: net.fetch });
    const r = await loader.prefetch('common', '2k');
    expect(r.fellBack).toBe(true);
    expect(r.tier).toBe('512');
    expect(loader.blobDown).toBe('Failed to fetch');
    expect(net.requests).toContain(
      `${dead}/packs/common/aaa111/characters/hero_m/tex/2k/skin.ktx2`,
    );
    expect(net.requests).toContain('/packs/common/aaa111/characters/hero_m/tex/512/skin.ktx2');
    expect(r.files).toBe(4);
    expect(loader.view().failures).toBe(1);
    expect(loader.view().fallbacks).toBe(1);
  });

  it('a static failure during prefetch is an error, not a fallback', async () => {
    const m = common();
    const files = filesOf(m);
    delete files['/packs/common/aaa111/characters/hero_m/hero_m.glb'];
    const loader = new PackLoader({ index: index([m]), fetch: fakeNet(files).fetch });
    await expect(loader.prefetch('common', '512')).rejects.toThrow('HTTP 404');
  });
});

/** In-memory Cache API with no `put`: the loader can only read keys and delete. */
function fakeCaches(entries: Record<string, string[]>) {
  const store = new Map(Object.entries(entries).map(([k, v]) => [k, new Set(v)]));
  const api: CacheStorageLike = {
    keys: async () => [...store.keys()],
    open: async (name) => {
      const set = store.get(name) ?? new Set<string>();
      store.set(name, set);
      return {
        keys: async () => [...set].map((url) => ({ url })),
        delete: async (req) => set.delete(typeof req === 'string' ? req : req.url),
      };
    },
    delete: async (name) => store.delete(name),
  };
  return { api, store };
}

describe('pack cache pruning (ADR 0010 §5)', () => {
  const o = 'https://game.example';
  it('deletes entries of old hashes and dropped packs, keeps current ones and other caches', async () => {
    const { api, store } = fakeCaches({
      'arc-sw-packs-v1': [
        `${o}/packs/common/aaa111/characters/hero_m/hero_m.glb`,
        `${o}/packs/common/old999/characters/hero_m/hero_m.glb`,
        'https://store.example/packs/common/old999/characters/hero_m/tex/2k/skin.ktx2',
        `${o}/packs/a1-gone/h1/manifest.json`,
        `${o}/not-a-pack.json`,
      ],
      'arc-shell-1.0.0-x': [`${o}/packs/common/old999/should-stay`],
    });
    const loader = new PackLoader({ index: index([common()]), caches: api });
    expect(await loader.pruneStale()).toBe(3);
    expect([...store.get('arc-sw-packs-v1')!]).toEqual([
      `${o}/packs/common/aaa111/characters/hero_m/hero_m.glb`,
      `${o}/not-a-pack.json`,
    ]);
    expect(store.get('arc-shell-1.0.0-x')!.size).toBe(1);
    expect(loader.view().pruned).toBe(3);
  });

  it('never prunes from a build without packs', async () => {
    const { api, store } = fakeCaches({ 'arc-sw-packs-v1': [`${o}/packs/common/aaa111/x.glb`] });
    expect(await new PackLoader({ index: null, caches: api }).pruneStale()).toBe(0);
    expect(store.get('arc-sw-packs-v1')!.size).toBe(1);
  });

  it('clears every stored pack cache for Settings', async () => {
    const { api, store } = fakeCaches({
      'arc-sw-packs-v1': ['a'],
      'arc-sw-packs-v0': ['b'],
      'arc-shell-1': ['c'],
    });
    expect(await new PackLoader({ index: null, caches: api }).clearDownloaded()).toBe(2);
    expect([...store.keys()]).toEqual(['arc-shell-1']);
  });
});

describe('ART-26: a glb in one pack pointing into another', () => {
  it('rewrite sends a file the named pack does not hold to the pack that does (by asset key)', () => {
    const starter: PackSummary = {
      ...summary('common', 10, { '512': 5, '1k': 5 }),
      hash: 'aaa111',
      provides: ['shared/fabric', 'characters/hero_m'],
    };
    const cast: PackSummary = {
      ...summary('cast', 10, { '512': 5, '1k': 5 }),
      hash: 'bbb222',
      requires: ['common'],
      provides: ['pools/militia-man', 'characters/pool_m09'],
    };
    const loader = new PackLoader({
      index: { format: 1, blobOrigin: null, packs: [starter, cast] },
    });
    // The cast glb's relative `../../../shared/fabric/tex/1k/wool.ktx2` resolves under cast; fabric is the starter's.
    expect(
      loader.rewrite(
        'http://localhost:4280/packs/cast/bbb222/shared/fabric/tex/1k/wool.ktx2',
        '512',
      ),
    ).toBe('/packs/common/aaa111/shared/fabric/tex/512/wool.ktx2');
    // three joins a relative texture path without resolving the dots; the loader does.
    expect(
      loader.rewrite(
        'http://localhost:4280/packs/cast/bbb222/outfits/x/hero_m/../../../shared/fabric/tex/1k/wool.ktx2',
        '512',
      ),
    ).toBe('/packs/common/aaa111/shared/fabric/tex/512/wool.ktx2');
    // A file the named pack does hold stays where it is.
    expect(
      loader.rewrite(
        'http://localhost:4280/packs/cast/bbb222/characters/pool_m09/tex/1k/skin.ktx2',
        '1k',
      ),
    ).toBe('/packs/cast/bbb222/characters/pool_m09/tex/1k/skin.ktx2');
    // A key no pack holds is left alone (a 404 stays a 404 and falls back as before).
    expect(
      loader.rewrite('http://localhost:4280/packs/cast/bbb222/nowhere/x/tex/1k/a.ktx2', '512'),
    ).toBe('/packs/cast/bbb222/nowhere/x/tex/512/a.ktx2');
  });
});
