// hair_run.mjs: the ART-15 hair pipeline, idempotent and resumable (state keys `art15:*` in assets-src/.pipeline-state.json).
//
//   node assets-src/pipelines/hair_run.mjs              run every stage (fresh ones are skipped)
//   node assets-src/pipelines/hair_run.mjs --force      re-run all stages
//   node assets-src/pipelines/hair_run.mjs --only 58    one stage: 76 textures, 58 build, 79 attach, 78 manifests
//   node assets-src/pipelines/hair_run.mjs --id pool_m03   one head
//
// Stages, in order:
//   76_hair_textures   shared strand and curl maps (Node, KTX2 at three tiers) -> out/shared/hair
//   58_hair_build      per head, Blender: hair meshes for every style the head wears -> work/hair/<id>/<style>.json
//   79_hair_attach     per head and variant: head glb + hair -> out/characters/<id>/<id>.hair-<variant>.glb
//   78_pool_manifest   pool manifests pick the variants up (spec.hair in specs/pools/*.json)
// The face paint (stubble, flush, age, scalp tint) is not here: it is the faceDetail entry of a head's
// skinTextureFixes (specs/characters/pool_m*.json), run by 60_export_gltf, so `run.mjs --id <head>` rebuilds it.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { ASSETS_SRC, PIPELINES_DIR, SPECS_DIR, entryIsFresh, inputsHash, log, readJson } from './common/state.mjs';
import { begin, done, fail, getEntry } from './common/hair_state.mjs';

const BLENDER = process.env.BLENDER_EXE || 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe';
const argv = process.argv.slice(2);
const force = argv.includes('--force');
const only = argv.includes('--only') ? argv[argv.indexOf('--only') + 1] : null;
const idArg = argv.includes('--id') ? argv[argv.indexOf('--id') + 1] : null;
const P = (...p) => path.join(PIPELINES_DIR, ...p);
const want = (n) => !only || only === n;

function run(cmd, args, label) {
  log(`  ${label}`);
  const r = spawnSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', windowsHide: true, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
  const text = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  for (const l of text.split(/\r?\n/)) if (l.startsWith('[pipeline]')) console.log(l);
  if (r.status !== 0) throw new Error(`${label} failed (exit ${r.status})\n${text.split(/\r?\n/).slice(-15).join('\n')}`);
}

async function main() {
  const heads = readJson(path.join(SPECS_DIR, 'hair', 'heads.json'));
  const ids = Object.keys(heads.heads).filter((i) => !idArg || i === idArg);
  if (want('76')) run('node', [P('76_hair_textures.mjs'), ...(force ? ['--force'] : [])], '76 textures');
  if (want('58')) {
    for (const id of ids) {
      const blend = path.join(ASSETS_SRC, 'work', 'characters', `${id}.blend`);
      const key = `art15:build:${id}`;
      const hash = await inputsHash([P('58_hair_build.py'), P('common/hairgen.py'), path.join(SPECS_DIR, 'hair', 'styles.json'), path.join(SPECS_DIR, 'hair', 'heads.json'), blend]);
      if (!force && (await entryIsFresh(getEntry(key), hash))) { log(`  58 ${id}: fresh`); continue; }
      begin(key, hash);
      try {
        run(BLENDER, ['-b', blend, '--factory-startup', '-noaudio', '--python-exit-code', '1', '--python', P('58_hair_build.py'), '--', '--id', id, '--preview'], `58 hair ${id}`);
      } catch (e) { fail(key, String(e.message).slice(0, 300)); throw e; }
      done(key, hash, { outputs: {} });
    }
  }
  if (want('79')) for (const id of ids) run('node', [P('79_hair_attach.mjs'), '--id', id, ...(force ? ['--force'] : [])], `79 attach ${id}`);
  if (want('78')) run('node', [P('78_pool_manifest.mjs')], '78 pool manifests');
  void existsSync; void readFileSync; void statSync;
  log('hair_run: OK');
}

main().catch((e) => { console.error(`[pipeline] hair_run FAILED: ${e.stack || e}`); process.exit(1); });
