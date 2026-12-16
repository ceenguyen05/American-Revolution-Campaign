/**
 * L-45: `vercel.json` against what the build emits and what docs/DEPLOY.md promises. Pure file
 * reads (the unit environment has no network and no Vercel). The live headers are the user's check
 * after the first deploy (DEPLOY.md section 5b step 6).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { describe, expect, it } from 'vitest';

interface HeaderRule {
  source: string;
  headers: Array<{ key: string; value: string }>;
}
interface Rewrite {
  source: string;
  destination: string;
}
const config = JSON.parse(readFileSync('vercel.json', 'utf8')) as {
  framework: string;
  buildCommand: string;
  outputDirectory: string;
  rewrites: Rewrite[];
  headers: HeaderRule[];
};
const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as {
  scripts: Record<string, string>;
};

const rule = (source: string): HeaderRule => {
  const found = config.headers.find((h) => h.source === source);
  if (!found) throw new Error(`no header rule for ${source}`);
  return found;
};
const header = (r: HeaderRule, key: string): string | undefined =>
  r.headers.find((h) => h.key.toLowerCase() === key.toLowerCase())?.value;

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );
}

describe('vercel.json build settings', () => {
  it('builds the Vite app into dist with the package script', () => {
    expect(config.framework).toBe('vite');
    expect(config.outputDirectory).toBe('dist');
    expect(config.buildCommand).toBe('npm run build');
    expect(pkg.scripts['build']).toBeTruthy();
  });

  it('stays far under the 2,048 routes a deployment may have', () => {
    expect(config.headers.length + config.rewrites.length).toBe(10);
  });
});

describe('vercel.json headers', () => {
  it('serves wasm, ktx2 and glb with the right content type and no cache override', () => {
    const wasm = rule('/(.*)\\.wasm');
    const ktx2 = rule('/(.*)\\.ktx2');
    const glb = rule('/(.*)\\.glb');
    expect(header(wasm, 'Content-Type')).toBe('application/wasm');
    expect(header(ktx2, 'Content-Type')).toBe('image/ktx2');
    expect(header(glb, 'Content-Type')).toBe('model/gltf-binary');
    // Two rules setting the same key on one path have no documented order, so these three leave
    // Cache-Control to the /assets/ and /packs/ rules.
    for (const r of [wasm, ktx2, glb]) expect(header(r, 'Cache-Control')).toBeUndefined();
  });

  it('caches hashed chunks and packs for a year and never the shell', () => {
    expect(header(rule('/assets/(.*)'), 'Cache-Control')).toBe(
      'public, max-age=31536000, immutable',
    );
    expect(header(rule('/packs/:packId/:hash/:file*'), 'Cache-Control')).toBe(
      'public, max-age=31536000, immutable',
    );
    for (const shell of ['/', '/index.html', '/sw.js']) {
      expect(header(rule(shell), 'Cache-Control')).toBe('public, max-age=0, must-revalidate');
    }
  });

  it('sends nosniff everywhere and never turns on cross-origin isolation', () => {
    expect(header(rule('/(.*)'), 'X-Content-Type-Options')).toBe('nosniff');
    const keys = config.headers.flatMap((h) => h.headers.map((x) => x.key.toLowerCase()));
    // COEP would block the Blob loads; COOP is not needed (Rapier ships no shared memory).
    expect(keys).not.toContain('cross-origin-embedder-policy');
    expect(keys).not.toContain('cross-origin-opener-policy');
  });

  it('the build emits the service worker at the site root, where its no-cache rule is', () => {
    expect(readFileSync('vite.config.ts', 'utf8')).toContain("'sw.js'");
  });
});

describe('vercel.json SPA fallback', () => {
  const rewrite = config.rewrites[0]!;
  const matches = (path: string): boolean => new RegExp(`^${rewrite.source}$`).test(path);

  it('sends everything to the app shell', () => {
    expect(config.rewrites).toHaveLength(1);
    expect(rewrite.destination).toBe('/index.html');
  });

  it('answers unknown page paths with the shell', () => {
    for (const path of ['/', '/play', '/missions/a4-midnight-ride', '/some/deep/page']) {
      expect(matches(path), path).toBe(true);
    }
  });

  it('leaves files, hashed chunks and packs alone, so a missing file is a real 404', () => {
    for (const path of [
      '/index.html',
      '/sw.js',
      '/favicon.svg',
      '/licenses.txt',
      '/assets/index-abc.js',
      '/assets/rapier_wasm3d_bg-abc.wasm',
      '/packs/common/2d0f7e0b0f6e/characters/hero_m/hero_m.glb',
      '/packs/common/2d0f7e0b0f6e/missing',
      '/packs/common/2d0f7e0b0f6e/manifest.json',
    ]) {
      expect(matches(path), path).toBe(false);
    }
  });
});

describe('vercel.json against the packs in git', () => {
  const root = 'public/packs';
  const files = existsSync(root) ? walk(root) : [];

  it('every pack file is a type the rules know (a new type needs a rule and a doc line)', () => {
    const known = new Set(['.glb', '.ktx2', '.json']);
    const unknown = files.filter((f) => !known.has(extname(f))).map((f) => extname(f));
    expect([...new Set(unknown)]).toEqual([]);
  });

  it('every pack file sits at packs/<id>/<hash>/<file>, so the immutable rule reaches it', () => {
    const shallow = files
      .map((f) => f.split(/[\\/]/).slice(2))
      .filter((parts) => parts.length < 3)
      // packs.config.json (the optional Blob origin file) is read at build time, not run time.
      .filter((parts) => parts.join('/') !== 'packs.config.json');
    expect(shallow).toEqual([]);
  });

  it('every folder under packs is a 12 character content hash', () => {
    const hashes = new Set(files.map((f) => f.split(/[\\/]/)[3]).filter(Boolean));
    for (const h of hashes) expect(h, String(h)).toMatch(/^[0-9a-f]{12}$/);
  });
});
