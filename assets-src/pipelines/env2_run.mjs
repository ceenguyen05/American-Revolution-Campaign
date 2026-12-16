// env2_run.mjs: ART-12 orchestrator (state keys all `art12:*`). Landmarks, set buildings and trees on top of ART-11's kit.
//   [54 tree textures] -> per asset: Blender build (53 landmarks, 56 trees) -> 74 optimize -> [57 impostor bake] -> set kit manifests
// Idempotent (a step is skipped when its input hash and outputs still match), one Blender job at a time.
//   node assets-src/pipelines/env2_run.mjs [--only id,id] [--force] [--list] [--kit-only] [--build-only] [--no-trees] [--no-textures]
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ASSETS_SRC, PIPELINES_DIR, SPECS_DIR, describeOutput, entryIsFresh, inputsHash, log, readJson, rel } from './common/state.mjs';
import { begin, done, fail, getEntry, key } from './common/art12_state.mjs';
import { TIERS, loadLibrary, loadSpecs, texFile } from './common/art12_lib.mjs';

const BLENDER = process.env.BLENDER_EXE || 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe';
const argv = process.argv.slice(2);
const force = argv.includes('--force');
const flag = (n) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : null);
const only = flag('--only')?.split(',') ?? null;
const P = (f) => path.join(PIPELINES_DIR, f);
const WORK = path.join(ASSETS_SRC, 'work', 'env2');
const BUILD_SCRIPT = { tree: '56_tree_build.py' };

function node(script, args) {
  const r = spawnSync(process.execPath, [P(script), ...args], { stdio: 'inherit', windowsHide: true });
  if (r.status !== 0) throw new Error(`${script} ${args.join(' ')} failed (${r.status})`);
}

async function buildAsset(id, spec) {
  const k = key('build', id);
  const script = spec.buildScript ? spec.buildScript : spec.set === 'yorktown' ? '67_yorktown_build.py' : spec.set === 'newyork' ? '65_newyork_build.py' : spec.set === 'delaware' ? '64_delaware_build.py' : spec.set === 'props' ? '63_props_build.py' : (BUILD_SCRIPT[spec.kind] ?? '53_env2_build.py');
  const files = [script, 'common/envgen.py', 'common/envkit.py', 'common/envkit2.py', 'common/treegen.py', 'specs/env/materials.json', ...(spec.buildScript === '69_props_detail_build.py' ? ['common/envkit9.py'] : []), ...(spec.buildScript === '68_fieldgun_build.py' ? ['common/envkit6.py', 'common/envkit8.py'] : spec.set === 'props' ? ['common/envkit3.py', 'common/envkit6.py', 'common/envkit7.py'] : []), ...(spec.set === 'delaware' ? ['common/envkit3.py', 'common/envkit4.py'] : []), ...(spec.set === 'newyork' ? ['common/envkit3.py', 'common/envkit4.py', 'common/envkit5.py'] : []), ...(spec.set === 'yorktown' ? ['common/envkit3.py', 'common/envkit4.py', 'common/envkit5.py', 'common/envkit6.py'] : [])].map(P).filter(existsSync);
  const hash = await inputsHash(files, { spec: JSON.stringify(spec) });
  const outs = [path.join(WORK, `${id}.export.glb`), path.join(WORK, `${id}.build.json`)];
  if (!force && (await entryIsFresh(getEntry(k), hash))) { log(`  build ${id}: fresh`); return false; }
  begin(k, hash);
  mkdirSync(WORK, { recursive: true });
  const r = spawnSync(BLENDER, ['-b', '--factory-startup', '-noaudio', '-P', P(script), '--', '--id', id], { encoding: 'utf8', windowsHide: true, timeout: 900_000 });
  const ok = r.status === 0 && /ENV2BUILD OK/.test(r.stdout || '');
  if (!ok) { const msg = `blender build ${id} failed: ${(r.stdout || '').split('\n').filter((l) => /Error|Traceback|File "/.test(l)).slice(-8).join(' | ')} ${r.stderr || ''}`; fail(k, msg); throw new Error(msg); }
  const desc = {};
  for (const f of outs) desc[rel(f)] = await describeOutput(f);
  done(k, hash, { outputs: desc, info: { stdout: (r.stdout.match(/ENV2BUILD OK.*/) || [''])[0] } });
  log(`  build ${id}: ${(r.stdout.match(/ENV2BUILD OK.*/) || [''])[0]}`);
  return true;
}

function keyDirOf(budgets, spec) { return budgets.sets[spec.set ?? 'lexington'].keyDir; }

async function kits() {
  const { assets: specs } = loadSpecs();
  const budgets = readJson(path.join(SPECS_DIR, 'env', 'budgets2.json'));
  const lib = loadLibrary();
  const bySet = {};
  const failures = [];
  for (const [id, spec] of Object.entries(specs)) {
    const set = spec.set ?? 'lexington';
    const dir = path.join(ASSETS_SRC, 'out', ...keyDirOf(budgets, spec).split('/'), id);
    const f = path.join(dir, `${id}.budget.json`);
    if (!existsSync(f)) { failures.push(`${id}: no budget report (run the build)`); continue; }
    const b = readJson(f);
    if (!b.ok) failures.push(`${id}: ${b.failures.join('; ')}`);
    const imp = path.join(dir, `${id}.impostor.json`);
    const entry = { glb: `${keyDirOf(budgets, spec)}/${id}/${id}.glb`, title: b.title, class: b.class, glbBytes: b.glbBytes, lods: b.lods.map((l) => ({ node: l.node, tris: l.tris, draws: l.draws })), parts: b.parts.map((p) => p.node), bbox: b.bbox, anchors: b.anchors, colliders: b.colliders, textures: b.texturesUsed, textureFiles: b.textureFiles };
    if (b.extra) entry.extra = b.extra;
    if (existsSync(imp)) { const ij = readJson(imp); entry.impostor = ij; entry.glbBytes += ij.glbBytes ?? 0; }
    (bySet[set] ??= {})[id] = entry;
  }
  for (const [set, assets] of Object.entries(bySet)) {
    const info = budgets.sets[set];
    const used = new Set(Object.values(assets).flatMap((a) => a.textureFiles ?? []));
    const impTex = new Set(Object.values(assets).flatMap((a) => (a.impostor?.textureFiles ?? [])));
    const libDir = path.join(ASSETS_SRC, 'out', ...info.libDir.split('/'));
    const bytesPerTier = Object.fromEntries(TIERS.map((t) => [t, 0]));
    if (info.selfContained) {
      // self-contained texture copy for a set pack: drop files no asset of the set uses, write the library index
      for (const f of impTex) used.add(f);
      for (const t of TIERS) {
        const d = path.join(libDir, 'tex', t);
        if (existsSync(d)) for (const fn of readdirSync(d)) if (!used.has(fn.replace(/\.ktx2$/, ''))) rmSync(path.join(d, fn));
        for (const f of used) bytesPerTier[t] += readFileSync(existsSync(path.join(d, `${f}.ktx2`)) ? path.join(d, `${f}.ktx2`) : texFile(t, f)).length;
      }
      const subset = Object.fromEntries(Object.entries(lib.materials).filter(([m]) => [...used].some((f) => f.startsWith(`${m}_`))).map(([m, v]) => [m, v]));
      writeFileSync(path.join(libDir, 'env-materials.json'), `${JSON.stringify({ version: 1, note: set === 'boston' ? 'Boston subset of the ART-11 library (same textures, copied so the pack is self-contained)' : `${set} subset of the ART-11 library and tree cards (same textures, copied so the pack is self-contained)`, paints: lib.paints, materials: subset, bytesPerTier }, null, 2)}\n`);
    } else {
      for (const t of TIERS) {
        const d = path.join(libDir, 'tex', t);
        for (const fn of readdirSync(d)) bytesPerTier[t] += readFileSync(path.join(d, fn)).length;
      }
    }
    void impTex;
    const glbBytes = Object.values(assets).reduce((n, a) => n + a.glbBytes, 0);
    const manifest = {
      version: 1,
      set,
      pack: info.pack,
      notes: 'ART-12 kit manifest (landmarks, set buildings, trees). Same conventions as env.kit.json (ART-11): glb paths relative to out/, Y up, fronts face +Z, anchors and colliders in glTF space, textures at tex/<tier>/ next to the library (swap the tier folder with the loader URL modifier). Dimensions are estimates from building types and published descriptions, not surveys.',
      library: { path: info.libDir, bytesPerTier, shared: set === 'lexington' ? 'ART-11 library plus the tree textures (one folder, shared with env.kit.json)' : (set === 'boston' ? 'self-contained subset (Boston pack)' : `self-contained subset (${info.pack})`) },
      totals: { assets: Object.keys(assets).length, glbBytes },
      assets,
    };
    const file = path.join(ASSETS_SRC, 'out', ...info.kit.split('/'));
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`);
    const k = key('kit', set);
    begin(k, `kit-${Date.now()}`);
    done(k, `kit-${Date.now()}`, { outputs: { [rel(file)]: await describeOutput(file) }, info: manifest.totals });
    log(`  kit ${set}: ${manifest.totals.assets} assets, glb ${(glbBytes / 1024).toFixed(0)} KB`);
  }
  if (failures.length) { failures.forEach((f) => log(`  FAIL ${f}`)); throw new Error(`${failures.length} kit failure(s)`); }
}

async function main() {
  const { assets: specs } = loadSpecs();
  const ids = Object.keys(specs).filter((i) => (!only || only.includes(i)) && !(argv.includes('--no-trees') && specs[i].kind === 'tree'));
  if (argv.includes('--list')) {
    for (const id of Object.keys(specs)) log(`  ${id}: build ${getEntry(key('build', id))?.status ?? '-'}, optimize ${getEntry(key('optimize', id))?.status ?? '-'}${specs[id].kind === 'tree' ? `, impostor ${getEntry(key('impostor', id))?.status ?? '-'}` : ''}`);
    return;
  }
  if (!argv.includes('--kit-only')) {
    if (!argv.includes('--no-textures') && existsSync(P('54_tree_textures.mjs')) && !argv.includes('--no-trees')) node('54_tree_textures.mjs', force ? ['--force'] : []);
    // ART-25: the Lexington library (out/shared/env, shared by set-05 and any set that is not self-contained) takes the leaf cards of the full-leaf
    // trees it now carries (tree_*_leaf); the cards are built in out/shared/env-leaf (54) and copied, never edited.
    if (ids.some((i) => specs[i].kind === 'tree' && /^tree_leaf2?$/.test(specs[i].cardMaterial ?? '') && (specs[i].set ?? 'lexington') === 'lexington')) {
      for (const t of TIERS) for (const f of ['tree_leaf_base', 'tree_leaf2_base']) {
        const src = texFile(t, f);
        const dst = path.join(ASSETS_SRC, 'out', 'shared', 'env', 'tex', t, `${f}.ktx2`);
        if (existsSync(src) && src !== dst) copyFileSync(src, dst);
      }
    }
    for (const id of ids) {
      await buildAsset(id, specs[id]);
      if (!argv.includes('--build-only')) node('74_env2_optimize.mjs', ['--id', id, ...(force ? ['--force'] : [])]);
    }
    if (!argv.includes('--build-only') && !argv.includes('--no-trees') && existsSync(P('57_tree_impostor.mjs'))) {
      const treeIds = ids.filter((i) => specs[i].kind === 'tree');
      if (treeIds.length) node('57_tree_impostor.mjs', ['--ids', treeIds.join(','), ...(force ? ['--force'] : [])]);
    }
  }
  if (!only) await kits();
  log('env2_run: OK');
}
main().catch((e) => { console.error(`[env2_run] FAILED: ${e.stack || e}`); process.exit(1); });
