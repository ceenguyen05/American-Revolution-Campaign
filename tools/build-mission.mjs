/**
 * Thin single-mission build:
 *   npm run build:mission -- <mission-id> [--out <dir>] [--no-typecheck]
 *
 * Output: `dist-mission/<mission-id>/`, a self-contained static site (relative asset paths) that
 * boots the test scene and starts that one mission through the MissionHost with the stub
 * backend. No menus. The mission is resolved and validated here, at build time, and only that
 * definition is embedded in the bundle.
 *
 *   <mission-id>   an id exported by src/missions/data/index.ts, or `fixture:<name>`
 *                  (a test fixture from tests/unit/fixtures: `sample`, `staged`).
 *
 * The normal `npm run build` never includes any of this (separate entry under tools/mission-build).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, createServer } from 'vite';
import { pickMission } from './lib/pick-mission.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

/** Fixture missions: name -> [module, export]. Never imported by the normal build. */
const FIXTURES = {
  sample: ['tests/unit/fixtures/sample-mission.ts', 'sampleMission'],
  staged: ['tests/unit/fixtures/staged-mission.ts', 'stagedMission'],
};

function fail(message) {
  console.error(`build:mission: ${message}`);
  process.exit(1);
}

function parseArgs(argv) {
  const args = { id: null, out: null, typecheck: true };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--out') args.out = argv[++i] ?? fail('--out needs a directory');
    else if (a === '--no-typecheck') args.typecheck = false;
    else if (a.startsWith('--')) fail(`unknown option ${a}`);
    else if (args.id === null) args.id = a;
    else fail(`unexpected argument ${a}`);
  }
  if (!args.id) {
    fail(
      'usage: npm run build:mission -- <mission-id | fixture:name> [--out <dir>] [--no-typecheck]',
    );
  }
  if (!/^(fixture:)?[a-z0-9][a-z0-9-]{0,63}$/.test(args.id)) {
    fail(`"${args.id}" is not a valid mission id (lowercase letters, digits and hyphens)`);
  }
  return args;
}

/** Loads the mission through Vite's SSR loader (it handles the TypeScript sources), validates it. */
async function resolveMission(id) {
  const server = await createServer({
    root,
    configFile: false,
    logLevel: 'error',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  try {
    let def;
    let dirName;
    let source;
    if (id.startsWith('fixture:')) {
      const name = id.slice('fixture:'.length);
      const entry = FIXTURES[name];
      if (!entry) fail(`unknown fixture "${name}". Known: ${Object.keys(FIXTURES).join(', ')}`);
      const mod = await server.ssrLoadModule(`/${entry[0]}`);
      def = mod[entry[1]]();
      dirName = `fixture-${name}`;
      source = entry[0];
    } else {
      const index = 'src/missions/data/index.ts';
      if (!existsSync(join(root, index))) {
        fail(
          `${index} does not exist yet, so "${id}" cannot be resolved. ` +
            'Use fixture:sample to try the pipeline.',
        );
      }
      const mod = await server.ssrLoadModule(`/${index}`);
      const found = pickMission(mod, id);
      if (!found.def) {
        fail(`${found.error}. Available: ${found.available.join(', ') || '(none found)'}`);
      }
      def = found.def;
      dirName = id;
      source = `${index} (${found.via})`;
    }
    const { validateMission } = await server.ssrLoadModule('/src/missions/validate.ts');
    const result = validateMission(def);
    if (!result.ok) {
      fail(
        `mission ${def.id} fails validation:\n` +
          result.errors.map((e) => `  ${e.path}: ${e.message}`).join('\n'),
      );
    }
    return { def, dirName, source };
  } finally {
    await server.close();
  }
}

function typecheck() {
  const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc');
  const r = spawnSync(process.execPath, [tsc, '-p', 'tools/tsconfig.json', '--noEmit'], {
    cwd: root,
    stdio: 'inherit',
  });
  if (r.status !== 0) fail('typecheck of tools/mission-build failed');
}

function listFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...listFiles(p));
    else out.push(p);
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
if (args.typecheck) typecheck();
const { def, dirName, source } = await resolveMission(args.id);
const outDir = resolve(root, args.out ?? join('dist-mission', dirName));
if (outDir === root || outDir === join(root, 'dist') || outDir === join(root, 'src')) {
  fail(`refusing to write to ${outDir}`);
}

await build({
  configFile: false,
  root: join(root, 'tools', 'mission-build'),
  base: './',
  logLevel: 'warn',
  publicDir: false,
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  optimizeDeps: { exclude: ['@dimforge/rapier3d-simd-compat'] },
  worker: { format: 'es' },
  plugins: [
    {
      name: 'mission-def',
      resolveId: (id) => (id === 'virtual:mission-def' ? '\0virtual:mission-def' : null),
      load: (id) =>
        id === '\0virtual:mission-def' ? `export default ${JSON.stringify(def)};` : null,
    },
  ],
  build: {
    outDir,
    emptyOutDir: true,
    target: 'es2022',
    sourcemap: false,
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 6000,
  },
});

const files = listFiles(outDir).map((f) => ({
  file: relative(outDir, f).split(sep).join('/'),
  bytes: statSync(f).size,
}));
const total = files.reduce((n, f) => n + f.bytes, 0);
writeFileSync(
  join(outDir, 'mission-build.json'),
  JSON.stringify(
    {
      missionId: def.id,
      source,
      appVersion: pkg.version,
      entry: 'index.html',
      files,
      totalBytes: total,
    },
    null,
    2,
  ) + '\n',
);
const rel = relative(root, outDir).split(sep).join('/');
console.log(`build:mission: ${def.id} (${source})`);
console.log(`  output  ${rel}/  ${files.length} files, ${(total / 1024).toFixed(0)} kB`);
console.log(`  preview npx vite preview --outDir ${rel} --port 4174 --strictPort`);
console.log('  open    http://localhost:4174/?skipIntro=1   (add &test=1 for the __game hook)');
