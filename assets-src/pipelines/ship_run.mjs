// ship_run.mjs: ART-13 orchestrator (state keys all `art13:*`). The HMS Somerset set-dressing model.
//   55 ship textures -> Blender build (59_ship_build.py) -> 59 optimize (meshopt glb, LODs, budget gate) -> 59 impostor (ring atlas + 4-tri glb) -> ship.kit.json
// Idempotent (a step is skipped when its input hash and outputs still match), one Blender job at a time.
//   node assets-src/pipelines/ship_run.mjs [--spec hms_somerset] [--force] [--build-only] [--kit-only] [--no-impostor]
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ASSETS_SRC, PIPELINES_DIR, SPECS_DIR, describeOutput, entryIsFresh, inputsHash, log, readJson, rel } from './common/state.mjs';
import { begin, done, fail, getEntry, key } from './common/art13_state.mjs';

const BLENDER = process.env.BLENDER_EXE || 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe';
const argv = process.argv.slice(2);
const force = argv.includes('--force');
const specName = argv.includes('--spec') ? argv[argv.indexOf('--spec') + 1] : 'hms_somerset';
const P = (f) => path.join(PIPELINES_DIR, f);
const WORK = path.join(ASSETS_SRC, 'work', 'ship');
const SPEC0 = JSON.parse(readFileSync(path.join(SPECS_DIR, 'ships', `${specName}.json`), 'utf8'));
const OUT_DIR = path.join(ASSETS_SRC, 'out', 'ships', SPEC0.outDir ?? 'somerset'); // ART-32: spec.outDir / spec.library
const LIB_NAME = SPEC0.library ?? 'env-boston';

function node(script, args) {
  const r = spawnSync(process.execPath, [P(script), ...args], { stdio: 'inherit', windowsHide: true });
  if (r.status !== 0) throw new Error(`${script} ${args.join(' ')} failed (${r.status})`);
}

async function build(spec) {
  const id = spec.id;
  const k = key('ship', 'build', id);
  const files = ['59_ship_build.py', 'common/shipgen.py', 'common/envgen.py', 'specs/env/materials.json', `specs/ships/${specName}.json`].map(P).filter(existsSync);
  const hash = await inputsHash(files, { spec: JSON.stringify(spec) });
  const outs = [path.join(WORK, `${id}.export.glb`), path.join(WORK, `${id}.build.json`)];
  if (!force && (await entryIsFresh(getEntry(k), hash))) { log(`  build ${id}: fresh`); return false; }
  begin(k, hash);
  mkdirSync(WORK, { recursive: true });
  const r = spawnSync(BLENDER, ['-b', '--factory-startup', '-noaudio', '-P', P('59_ship_build.py'), '--', '--spec', specName], { encoding: 'utf8', windowsHide: true, timeout: 900_000 });
  const ok = r.status === 0 && /SHIPBUILD OK/.test(r.stdout || '');
  if (!ok) { const msg = `blender build ${id} failed: ${(r.stdout || '').split('\n').filter((l) => /Error|Traceback|File "/.test(l)).slice(-8).join(' | ')} ${r.stderr || ''}`; fail(k, msg); throw new Error(msg); }
  const desc = {};
  for (const f of outs) desc[rel(f)] = await describeOutput(f);
  done(k, hash, { outputs: desc, info: { stdout: (r.stdout.match(/SHIPBUILD OK.*/) || [''])[0] } });
  log(`  build ${id}: ${(r.stdout.match(/SHIPBUILD OK.*/) || [''])[0]}`);
  return true;
}

async function kit(spec) {
  const id = spec.id;
  const f = path.join(OUT_DIR, `${id}.budget.json`);
  if (!existsSync(f)) throw new Error(`${id}: no budget report (run the optimize step)`);
  const b = readJson(f);
  if (!b.ok) throw new Error(`${id}: ${b.failures.join('; ')}`);
  const impF = path.join(OUT_DIR, `${id}.impostor.json`);
  const entry = { glb: `ships/${SPEC0.outDir ?? 'somerset'}/${id}.glb`, title: b.title, class: b.class, glbBytes: b.glbBytes, lods: b.lods.map((l) => ({ node: l.node, tris: l.tris, draws: l.draws })), parts: [], bbox: b.bbox, anchors: b.anchors, colliders: b.colliders, textures: b.texturesUsed, textureFiles: b.textureFiles, extra: b.extra };
  if (existsSync(impF)) { const ij = readJson(impF); entry.impostor = ij; entry.glbBytes += ij.glbBytes ?? 0; }
  const manifest = {
    version: 1,
    set: spec.set,
    pack: spec.pack,
    notes: 'ART-13 kit manifest (the HMS Somerset). Same conventions as env-boston.kit.json (ART-12): glb paths relative to out/, Y up, bow +X, starboard +Z (the transverse axis is Z; ART-11 buildings face +Z), waterline y 0, origin at midships on the centreline. Anchors and colliders in glTF space. Hull planking, deck and spars point at the Boston library textures (shared/env-boston/tex/<tier>/), canvas and the ratline card at ships/somerset/tex/<tier>/; swap the tier folder with the loader URL modifier. Anchors: lights (kind stern or riding, point-light positions), watch (standing points for 4 to 6 deck figures), berths (hawse, where the cable leaves the ship and the pivot for a slow yaw on the cable). Dimensions are design estimates from the 160 ft gundeck and 45 ft beam in naval-war.md section 5.1, not a survey.',
    library: { path: `shared/${LIB_NAME}`, ownTextures: `ships/${SPEC0.outDir ?? 'somerset'}/tex` },
    totals: { assets: 1, glbBytes: entry.glbBytes },
    assets: { [id]: entry },
  };
  const out = path.join(OUT_DIR, 'ship.kit.json');
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(out, `${JSON.stringify(manifest, null, 2)}\n`);
  const k = key('ship', 'kit', id);
  begin(k, `kit-${Date.now()}`);
  done(k, `kit-${Date.now()}`, { outputs: { [rel(out)]: await describeOutput(out) }, info: manifest.totals });
  log(`  kit: ${id} glb ${(entry.glbBytes / 1024).toFixed(0)} KB (with impostor)`);
}

async function main() {
  const spec = readJson(path.join(SPECS_DIR, 'ships', `${specName}.json`));
  if (!argv.includes('--kit-only')) {
    const f = force ? ['--force'] : [];
    node('55_ship_textures.mjs', ['--spec', specName, ...f]);
    await build(spec);
    if (!argv.includes('--build-only')) {
      node('59_ship_optimize.mjs', ['--spec', specName, ...f]);
      if (!argv.includes('--no-impostor')) node('59_ship_impostor.mjs', ['--spec', specName, ...f]);
    }
  }
  if (!argv.includes('--build-only')) await kit(spec);
  log('ship_run: OK');
}
main().catch((e) => { console.error(`[ship_run] FAILED: ${e.stack || e}`); process.exit(1); });
