import { createHash } from 'node:crypto';
import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, relative, resolve, sep } from 'node:path';
import { build, defineConfig, type Plugin, type ResolvedConfig } from 'vite';
import {
  checkPackBudgets,
  DEV_PACK_ID,
  PACK_FORMAT,
  PACK_MANIFEST,
  packHashInput,
  parsePackPath,
  summarizePack,
  tierOfPath,
  validateManifest,
  type PackIndex,
  type PackManifest,
  type PackSummary,
} from './src/core/assets/pack-format.js';
import { buildLicenseEntries, licensesPlainText } from './src/ui/front/licenses-model.js';
import { parseCredits } from './src/ui/front/parse-credits.js';
import { parseFrontMatter } from './src/ui/front/parse-front-matter.js';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

/**
 * Builds the offline service worker (src/ui/sw/worker.ts) to `dist/sw.js` after the main build.
 * The app shell is index.html plus every hashed `/assets/*` file in the bundle. The worker's
 * version is `<package version>-<hash of the file list and index.html>`, so a new deploy
 * gets new cache names and the old caches are removed when it activates (ADR 0006 ruling 2).
 */
function appShellWorker(appVersion: string): Plugin {
  let config: ResolvedConfig;
  let shell: string[] | null = null;
  let hash = '';
  return {
    name: 'app-shell-worker',
    apply: 'build',
    configResolved(resolved) {
      config = resolved;
    },
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle)
        .filter((f) => f.startsWith('assets/'))
        .sort();
      shell = ['/index.html', ...files.map((f) => `/${f}`)];
      const h = createHash('sha256');
      for (const f of files) h.update(f);
      const html = bundle['index.html'];
      if (html && html.type === 'asset') h.update(html.source);
      hash = h.digest('hex').slice(0, 10);
    },
    async closeBundle() {
      if (!shell) return;
      await build({
        configFile: false,
        root: config.root,
        logLevel: 'warn',
        publicDir: false,
        define: {
          __SW_VERSION__: JSON.stringify(`${appVersion}-${hash}`),
          __SW_SHELL__: JSON.stringify(shell),
        },
        build: {
          outDir: resolve(config.root, config.build.outDir),
          emptyOutDir: false,
          target: 'es2022',
          minify: true,
          sourcemap: false,
          lib: {
            entry: resolve(config.root, 'src/ui/sw/worker.ts'),
            formats: ['iife'],
            name: 'appShellWorker',
            fileName: () => 'sw.js',
          },
        },
      });
    },
  };
}

const PUBLIC_PACKS = resolve(import.meta.dirname, 'public/packs');
const PIPELINE_OUT = resolve(import.meta.dirname, 'assets-src/out');
const PACK_TYPES: Record<string, string> = {
  '.glb': 'model/gltf-binary',
  '.json': 'application/json',
  '.ktx2': 'image/ktx2',
};

function listFiles(dir: string, base = dir): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(full, base));
    else if (entry.isFile()) out.push(relative(base, full).split(sep).join('/'));
  }
  return out.sort();
}

function sha256(data: string | Buffer): string {
  return createHash('sha256').update(data).digest('hex');
}

/** Pipeline output files the runtime reads: glb, ktx2 and json, minus previews and reports. */
function isRuntimeFile(path: string): boolean {
  if (!PACK_TYPES[extname(path)] || path.endsWith('.budget.json')) return false;
  return !path.split('/').some((seg) => seg === 'preview' || seg === 'three');
}

/** The `dev` pack: assets-src/out as one pack, content-hashed like a real one. */
function devPackManifest(): PackManifest | null {
  if (!existsSync(PIPELINE_OUT)) return null;
  const files = listFiles(PIPELINE_OUT)
    .filter(isRuntimeFile)
    .map((path) => {
      const data = readFileSync(join(PIPELINE_OUT, path));
      return { path, bytes: data.byteLength, sha256: sha256(data) };
    });
  if (files.length === 0) return null;
  return {
    format: PACK_FORMAT,
    id: DEV_PACK_ID,
    hash: sha256(packHashInput(files)).slice(0, 12),
    files: files.map(({ path, bytes }) => ({ path, bytes })),
  };
}

interface RealPacks {
  summaries: PackSummary[];
  largest: Record<string, { path: string; bytes: number }>;
  problems: string[];
}

/** Packs built into public/packs/<id>/<hash>/ (manifest checked against the files on disk). */
function readRealPacks(): RealPacks {
  const result: RealPacks = { summaries: [], largest: {}, problems: [] };
  if (!existsSync(PUBLIC_PACKS)) return result;
  for (const entry of readdirSync(PUBLIC_PACKS, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const id = entry.name;
    const hashes = readdirSync(join(PUBLIC_PACKS, id), { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name);
    if (hashes.length !== 1) {
      result.problems.push(`${id}: ${hashes.length} hash folders (want exactly one)`);
      continue;
    }
    const dir = join(PUBLIC_PACKS, id, hashes[0]!);
    const file = join(dir, PACK_MANIFEST);
    let manifest: PackManifest;
    let manifestBytes: number;
    try {
      const text = readFileSync(file, 'utf8');
      manifestBytes = Buffer.byteLength(text);
      manifest = JSON.parse(text) as PackManifest;
    } catch (error) {
      result.problems.push(`${id}: unreadable manifest (${String(error)})`);
      continue;
    }
    const bad = validateManifest(manifest);
    if (manifest.id !== id || manifest.hash !== hashes[0])
      bad.push(`manifest says ${manifest.id}/${manifest.hash}`);
    const blobTiers = new Set(manifest.blobTiers ?? []);
    let largest = { path: '', bytes: 0 };
    for (const f of bad.length === 0 ? manifest.files : []) {
      const tier = tierOfPath(f.path);
      if (tier && blobTiers.has(tier)) continue; // lives on the storage origin
      const st = existsSync(join(dir, f.path)) ? statSync(join(dir, f.path)) : null;
      if (!st?.isFile()) bad.push(`${f.path} missing`);
      else if (st.size !== f.bytes)
        bad.push(`${f.path} is ${st.size} bytes, manifest says ${f.bytes}`);
      else if (st.size > largest.bytes) largest = { path: f.path, bytes: st.size };
    }
    if (bad.length > 0) {
      result.problems.push(...bad.map((b) => `${id}: ${b}`));
      continue;
    }
    result.summaries.push(summarizePack(manifest, manifestBytes));
    result.largest[id] = largest;
  }
  return result;
}

/** Storage origin for Blob tiers: `ARC_PACK_BLOB_ORIGIN`, else public/packs/packs.config.json. */
function readBlobOrigin(): string | null {
  if (process.env.ARC_PACK_BLOB_ORIGIN) return process.env.ARC_PACK_BLOB_ORIGIN;
  const file = join(PUBLIC_PACKS, 'packs.config.json');
  if (!existsSync(file)) return null;
  const config = JSON.parse(readFileSync(file, 'utf8')) as { blobOrigin?: string | null };
  return config.blobOrigin ?? null;
}

/**
 * Packs (E-13, ADR 0010). At config time: reads public/packs, checks every manifest against
 * its files and the budgets (a build fails on any problem), and bakes the pack index into
 * the app as `__ARC_PACKS__` (read by src/core/assets/pack-loader.ts). The index rides in a
 * hashed chunk, so the service worker precaches it with the shell and offline play needs no
 * extra request.
 *
 * The `dev` pack is the pipeline output (assets-src/out) served under `/packs/dev/<hash>/` by
 * the dev and preview servers. It is in the index for the dev server and for local builds
 * (so `npm run preview` and the playtests see characters), never on Vercel or CI (neither
 * has assets-src/out). `ARC_DEV_PACK=0` leaves it out, `=1` forces it in. Its files are
 * never copied into the build.
 */
function packs(): Plugin {
  let devManifest: PackManifest | null = null;
  const devManifestNow = (): PackManifest | null => (devManifest ??= devPackManifest());
  const handle = (req: IncomingMessage, res: ServerResponse, next: () => void): void => {
    const url = decodeURIComponent((req.url ?? '').split('?')[0] ?? '');
    const parsed = parsePackPath(url);
    if (!parsed || parsed.packId !== DEV_PACK_ID) return next();
    // The hash in the URL is only a cache key here: always serve the current output.
    if (parsed.file === PACK_MANIFEST) {
      const m = devManifestNow();
      if (!m) return next();
      const body = JSON.stringify({ ...m, hash: parsed.hash });
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'no-cache');
      res.end(body);
      return;
    }
    const file = resolve(PIPELINE_OUT, parsed.file);
    if (!file.startsWith(PIPELINE_OUT + sep) || !isRuntimeFile(parsed.file)) return next();
    try {
      const st = statSync(file);
      if (!st.isFile()) return next();
      res.setHeader('Content-Type', PACK_TYPES[extname(file)]!);
      res.setHeader('Content-Length', st.size);
      res.setHeader('Cache-Control', 'no-cache');
      createReadStream(file).pipe(res);
    } catch {
      res.statusCode = 404;
      res.end();
    }
  };
  return {
    name: 'packs',
    config(_config, env) {
      if (env.isPreview) return;
      const building = env.command === 'build';
      const flag = process.env.ARC_DEV_PACK;
      const withDev = flag === '1' || (flag !== '0' && !process.env.VERCEL && !process.env.CI);
      const real = readRealPacks();
      const budget = checkPackBudgets(real.summaries, real.largest);
      const problems = [...real.problems, ...budget.problems];
      if (problems.length > 0) {
        const text = `pack check failed:\n  ${problems.join('\n  ')}`;
        if (building) throw new Error(text);
        console.warn(text);
      }
      const dev = withDev ? devManifestNow() : null;
      const devSummary = dev ? summarizePack(dev) : null;
      if (devSummary) {
        const devBudget = checkPackBudgets([devSummary]);
        if (devBudget.problems.length > 0)
          console.warn(`dev pack: ${devBudget.problems.join('; ')}`);
      }
      const index: PackIndex = {
        format: PACK_FORMAT,
        blobOrigin: readBlobOrigin(),
        packs: devSummary ? [...real.summaries, devSummary] : real.summaries,
      };
      return { define: { __ARC_PACKS__: JSON.stringify(JSON.stringify(index)) } };
    },
    configureServer: (server) => void server.middlewares.use(handle),
    configurePreviewServer: (server) => void server.middlewares.use(handle),
  };
}

const ROOT = import.meta.dirname;

/**
 * Physics WASM as its own file (E-12b). The Rapier compat build carries its WASM as a
 * 4.4 MB base64 string inside the JS, which the browser must parse as JS, decode, then
 * compile. Its `dist/` also ships the same bytes as `rapier_wasm3d_bg.wasm` (checked here
 * by hash), so for production builds the string is swapped for that file's hashed URL:
 * the WASM downloads as a separate asset (application/wasm, streamed compile, precached
 * by the service worker like every other `/assets/*` file) and the JS chunk shrinks.
 * `init()` already accepts a URL (wasm-bindgen's loader fetches it). Dev and Vitest keep
 * the inline copy. A Rapier update that changes the layout fails the build here.
 */
function rapierWasmFile(): Plugin {
  const DIST = join(ROOT, 'node_modules/@dimforge/rapier3d-simd-compat/dist');
  const MODULE = join(DIST, 'rapier.mjs');
  const WASM = join(DIST, 'rapier_wasm3d_bg.wasm');
  const HEAD = 'toByteArray("AGFzbQ';
  return {
    name: 'rapier-wasm-file',
    apply: 'build',
    transform(code, id) {
      if (resolve(id.split('?')[0]!) !== MODULE) return null;
      const at = code.indexOf(HEAD);
      const open = at + 'toByteArray('.length;
      const close = at < 0 ? -1 : code.indexOf('"', open + 1);
      // `<ident>.toByteArray("<base64>").buffer`, once, as the init() argument.
      const start = at < 0 ? -1 : code.lastIndexOf('module_or_path:', at);
      const tail = '").buffer';
      if (at < 0 || close < 0 || start < 0 || code.slice(close, close + tail.length) !== tail) {
        this.error('rapier-wasm-file: inline WASM not found in rapier.mjs (layout changed)');
      }
      if (code.indexOf(HEAD, at + 1) >= 0) this.error('rapier-wasm-file: two inline WASM copies');
      const inline = Buffer.from(code.slice(open + 1, close), 'base64');
      if (sha256(inline) !== sha256(readFileSync(WASM))) {
        this.error('rapier-wasm-file: rapier_wasm3d_bg.wasm differs from the inline copy');
      }
      const url = JSON.stringify(`${WASM.split(sep).join('/')}?url`);
      const out =
        `import __rapierWasmUrl from ${url};\n` +
        code.slice(0, start) +
        'module_or_path:__rapierWasmUrl' +
        code.slice(close + tail.length);
      return { code: out, map: null };
    },
  };
}

/**
 * Front matter (UI-06). Four build-time modules, each its own lazy chunk, so the main chunk does
 * not grow and nothing is fetched at run time (the app stays offline):
 *   virtual:arc-front     docs/missions/front-matter.md (How to Play, About, notice, credits lines)
 *   virtual:arc-credits   CREDITS.md (creator, libraries, assets, music, Native sources)
 *   virtual:arc-facts     the loading-screen facts from the same document
 *   virtual:arc-licenses  the licence texts the packages carry (read from node_modules)
 * A missing or malformed source fails the build. The licence texts are also written to
 * `licenses.txt` in the build output, so the notices travel with the files that need them.
 */
function frontMatter(): Plugin {
  const FRONT = join(ROOT, 'docs/missions/front-matter.md');
  const CREDITS = join(ROOT, 'CREDITS.md');
  const readNodeModules = (path: string): string =>
    readFileSync(join(ROOT, 'node_modules', path), 'utf8');
  const ids: Record<string, string> = {
    'virtual:arc-front': '\0virtual:arc-front',
    'virtual:arc-credits': '\0virtual:arc-credits',
    'virtual:arc-facts': '\0virtual:arc-facts',
    'virtual:arc-licenses': '\0virtual:arc-licenses',
  };
  const json = (value: unknown): string => `export default ${JSON.stringify(value)};`;
  return {
    name: 'arc-front-matter',
    resolveId: (id) => ids[id],
    load(id) {
      switch (id) {
        case ids['virtual:arc-front']: {
          this.addWatchFile(FRONT);
          const { facts: _facts, ...rest } = parseFrontMatter(readFileSync(FRONT, 'utf8'));
          void _facts;
          return json(rest);
        }
        case ids['virtual:arc-facts']: {
          this.addWatchFile(FRONT);
          return json(parseFrontMatter(readFileSync(FRONT, 'utf8')).facts);
        }
        case ids['virtual:arc-credits']: {
          this.addWatchFile(CREDITS);
          return json(parseCredits(readFileSync(CREDITS, 'utf8')));
        }
        case ids['virtual:arc-licenses']:
          return json(buildLicenseEntries(readNodeModules));
        default:
          return null;
      }
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'licenses.txt',
        source: licensesPlainText(buildLicenseEntries(readNodeModules)),
      });
    },
  };
}

export default defineConfig({
  plugins: [appShellWorker(pkg.version), packs(), frontMatter(), rapierWasmFile()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  // The art pipeline writes and locks files under assets-src while it runs;
  // the dev server must not watch them.
  server: { watch: { ignored: ['**/assets-src/**'] } },
  build: {
    target: 'es2022',
    sourcemap: false,
    assetsInlineLimit: 0,
  },
  worker: { format: 'es' },
  optimizeDeps: {
    // Rapier ships WASM; let it load as-is.
    exclude: ['@dimforge/rapier3d-simd-compat'],
  },
});
