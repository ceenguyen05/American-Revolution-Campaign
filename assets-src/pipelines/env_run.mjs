// env_run.mjs: ART-11 environment kit orchestrator (separate from run.mjs; state keys all `env:*`).
//   50 fetch scans -> 51 material library (KTX2 tiers) -> per asset 52 Blender build -> 73 optimize -> kit manifest
// Idempotent: a step is skipped when its inputs hash and outputs still match. One Blender job at a time.
//   node assets-src/pipelines/env_run.mjs [--only id,id] [--force] [--list] [--no-textures] [--kit-only]
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { ASSETS_SRC, PIPELINES_DIR, SPECS_DIR, describeOutput, entryIsFresh, inputsHash, log, readJson, rel } from './common/state.mjs';
import { begin, done, fail, getEntry, key } from './common/env_state.mjs';

const BLENDER = process.env.BLENDER_EXE || 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe';
const argv = process.argv.slice(2);
const force = argv.includes('--force');
const flag = (n) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : null);
const only = flag('--only')?.split(',') ?? null;
const spec = readJson(path.join(SPECS_DIR, 'env', 'assets.json')).assets;
const ids = Object.keys(spec).filter((i) => !only || only.includes(i));
const P = (f) => path.join(PIPELINES_DIR, f);
const WORK = path.join(ASSETS_SRC, 'work', 'env');

function node(script, args) {
  const r = spawnSync(process.execPath, [P(script), ...args], { stdio: 'inherit', windowsHide: true });
  if (r.status !== 0) throw new Error(`${script} ${args.join(' ')} failed (${r.status})`);
}

async function buildAsset(id) {
  const k = key('build', id);
  const files = ['52_env_build.py', 'common/envgen.py', 'common/envkit.py', 'specs/env/materials.json'].map(P);
  const hash = await inputsHash(files, { spec: JSON.stringify(spec[id]) });
  const outs = [path.join(WORK, `${id}.export.glb`), path.join(WORK, `${id}.build.json`)];
  const e = getEntry(k);
  if (!force && (await entryIsFresh(e, hash))) { log(`  build ${id}: fresh`); return false; }
  begin(k, hash);
  mkdirSync(WORK, { recursive: true });
  const r = spawnSync(BLENDER, ['-b', '--factory-startup', '-P', P('52_env_build.py'), '--', '--id', id], { encoding: 'utf8', windowsHide: true, timeout: 600_000 });
  const ok = r.status === 0 && /ENVBUILD OK/.test(r.stdout || '');
  if (!ok) { const msg = `blender build ${id} failed: ${(r.stdout || '').split('\n').filter((l) => /Error|Traceback|File "/.test(l)).slice(-8).join(' | ')} ${r.stderr || ''}`; fail(k, msg); throw new Error(msg); }
  const desc = {};
  for (const f of outs) desc[rel(f)] = await describeOutput(f);
  done(k, hash, { outputs: desc, info: { stdout: (r.stdout.match(/ENVBUILD OK.*/) || [''])[0] } });
  log(`  build ${id}: ${(r.stdout.match(/ENVBUILD OK.*/) || [''])[0]}`);
  return true;
}

async function kit() {
  const budgets = readJson(path.join(SPECS_DIR, 'env', 'budgets.json'));
  const lib = readJson(path.join(ASSETS_SRC, 'out', 'shared', 'env', 'env-materials.json'));
  const assets = {};
  let glbTotal = 0;
  const failures = [];
  for (const id of Object.keys(spec)) {
    const f = path.join(ASSETS_SRC, 'out', 'env', id, `${id}.budget.json`);
    if (!existsSync(f)) { failures.push(`${id}: no budget report (run the build)`); continue; }
    const b = readJson(f);
    glbTotal += b.glbBytes;
    if (!b.ok) failures.push(`${id}: ${b.failures.join('; ')}`);
    assets[id] = { glb: `env/${id}/${id}.glb`, title: b.title, class: b.class, glbBytes: b.glbBytes, lods: b.lods.map((l) => ({ node: l.node, tris: l.tris, draws: l.draws })), parts: b.parts.map((p) => p.node), bbox: b.bbox, anchors: b.anchors, colliders: b.colliders, textures: b.texturesUsed };
  }
  if (glbTotal > budgets.kit.maxGlbBytesTotal) failures.push(`kit glb bytes ${glbTotal} > ${budgets.kit.maxGlbBytesTotal}`);
  const manifest = {
    version: 1,
    notes: 'Environment kit (ART-11). glb paths are relative to out/; textures are the shared library out/shared/env/tex/<tier>/ (glb URIs say tex/1k, swap the tier folder with the loader URL modifier). Y up, building fronts face +Z. Anchors and colliders are in glTF space (colliders: centre, half extents, rotY). Dimensions are estimates from building types and mission notes, not surveys.',
    library: { path: 'shared/env', materials: Object.keys(lib.materials), paints: lib.paints, bytesPerTier: lib.bytesPerTier },
    totals: { assets: Object.keys(assets).length, glbBytes: glbTotal, downloadBytesPerTier: Object.fromEntries(['512', '1k', '2k'].map((t) => [t, glbTotal + lib.bytesPerTier[t]])) },
    assets,
  };
  const file = path.join(ASSETS_SRC, 'out', 'env', 'env.kit.json');
  writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`);
  const k = key('kit');
  begin(k, `kit-${Date.now()}`);
  done(k, `kit-${Date.now()}`, { outputs: { [rel(file)]: await describeOutput(file) }, info: manifest.totals });
  log(`  kit: ${manifest.totals.assets} assets, glb ${(glbTotal / 1024).toFixed(0)} KB (cap ${(budgets.kit.maxGlbBytesTotal / 1024).toFixed(0)}); download per tier incl. library: ` + Object.entries(manifest.totals.downloadBytesPerTier).map(([t, b]) => `${t} ${(b / 1048576).toFixed(2)} MB`).join(', '));
  if (failures.length) { failures.forEach((f) => log(`  FAIL ${f}`)); throw new Error(`${failures.length} kit failure(s)`); }
}

async function main() {
  if (argv.includes('--list')) {
    for (const id of Object.keys(spec)) log(`  ${id}: build ${getEntry(key('build', id))?.status ?? '-'}, optimize ${getEntry(key('optimize', id))?.status ?? '-'}`);
    log(`  textures ${getEntry(key('textures'))?.status ?? '-'}`);
    return;
  }
  if (!argv.includes('--kit-only')) {
    if (!argv.includes('--no-textures')) { node('50_env_fetch.mjs', []); node('51_env_textures.mjs', force ? ['--force'] : []); }
    for (const id of ids) {
      await buildAsset(id);
      if (!argv.includes('--build-only')) node('73_env_optimize.mjs', ['--id', id, ...(force ? ['--force'] : [])]);
    }
  }
  if (!only) await kit();
  log('env_run: OK');
}
main().catch((e) => { console.error(`[env_run] FAILED: ${e.stack || e}`); process.exit(1); });
