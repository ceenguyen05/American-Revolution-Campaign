// pose_run.mjs: ART-10b orchestrator (state keys `art10:pose:*`). Seated and fallen pose clips on the hero rig:
// 32_pose_anim.py (Blender, writes work/anim/loco_pose.export.glb + .retarget.json) -> 75_optimize_anim.mjs --spec specs/pose/loco_pose.json
// -> out/anim/loco_pose/{loco_pose.glb, .manifest.json, .budget.json}, then a bone-binding check against the hero glb.
// Idempotent: a step is skipped when its input hash and outputs still match. node assets-src/pipelines/pose_run.mjs [--force] [--no-render]
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { ASSETS_SRC, PIPELINES_DIR, SPECS_DIR, describeOutput, entryIsFresh, inputsHash, log, rel } from './common/state.mjs';
import { loadGltfSdk } from './common/tools.mjs';
import { begin, done, fail, getEntry, key } from './common/art10_state.mjs';

const BLENDER = process.env.BLENDER_EXE || 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe';
const force = process.argv.includes('--force');
const noRender = process.argv.includes('--no-render');
const P = (f) => path.join(PIPELINES_DIR, f);
const WORK = path.join(ASSETS_SRC, 'work', 'anim');
const SPEC = path.join(SPECS_DIR, 'pose', 'loco_pose.json');
const OUT = path.join(ASSETS_SRC, 'out', 'anim', 'loco_pose');

async function build() {
  const k = key('pose', 'build');
  const files = ['32_pose_anim.py', 'common/fpkit.py', 'common/state.py', 'specs/pose/loco_pose.json'].map(P).concat([path.join(ASSETS_SRC, 'work', 'characters', 'hero_m.export.blend')]);
  const hash = await inputsHash(files, { noRender });
  const outs = [path.join(WORK, 'loco_pose.export.glb'), path.join(WORK, 'loco_pose.retarget.json')];
  if (!force && (await entryIsFresh(getEntry(k), hash))) { log('  pose build: fresh'); return; }
  begin(k, hash);
  const args = ['-b', '--factory-startup', '-noaudio', '--python-exit-code', '1', '--python', P('32_pose_anim.py'), '--', ...(noRender ? ['--no-render'] : [])];
  const r = spawnSync(BLENDER, args, { encoding: 'utf8', windowsHide: true, timeout: 900_000, maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0 || !/32_pose_anim OK/.test((r.stdout || '') + (r.stderr || ''))) {
    const m = `blender pose build failed: ${(r.stdout || '').split('\n').filter((l) => /Error|Traceback|File "|FAILED/.test(l)).slice(-8).join(' | ')}`;
    fail(k, m); throw new Error(m);
  }
  const desc = {};
  for (const f of outs) desc[rel(f)] = await describeOutput(f);
  done(k, hash, { outputs: desc, info: { stdout: (r.stdout.match(/32_pose_anim OK.*/) || [''])[0] } });
  log(`  pose build: ${(r.stdout.match(/32_pose_anim OK.*/) || [''])[0]}`);
}

async function optimize() {
  const k = key('pose', 'optimize');
  const inputs = [P('75_optimize_anim.mjs'), SPEC, path.join(SPECS_DIR, 'anim-contract.json'), path.join(SPECS_DIR, 'budgets.json'), path.join(WORK, 'loco_pose.export.glb'), path.join(WORK, 'loco_pose.retarget.json')];
  const hash = await inputsHash(inputs, {});
  const outGlb = path.join(OUT, 'loco_pose.glb');
  const man = path.join(OUT, 'loco_pose.manifest.json');
  if (!force && existsSync(outGlb) && (await entryIsFresh(getEntry(k), hash))) { log('  pose optimize: fresh'); return; }
  begin(k, hash);
  try {
    mkdirSync(OUT, { recursive: true });
    const r = spawnSync(process.execPath, [P('75_optimize_anim.mjs'), '--id', 'loco_pose', '--spec', SPEC], { encoding: 'utf8', windowsHide: true, timeout: 300_000, maxBuffer: 64 * 1024 * 1024 });
    if (r.status !== 0) throw new Error(`75 failed: ${(r.stderr || r.stdout || '').slice(-600)}`);
    for (const l of (r.stdout || '').split('\n')) if (l.trim()) log(`  ${l.trim()}`);
    // bone binding: every track target must be a node of the hero glb (clips bind by name)
    const sdk = await loadGltfSdk();
    const io = new sdk.core.NodeIO().registerExtensions(sdk.extensions.ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': sdk.meshopt.MeshoptDecoder });
    const heroNames = new Set((await io.read(path.join(ASSETS_SRC, 'out', 'characters', 'hero_m', 'hero_m.glb'))).getRoot().listNodes().map((n) => n.getName()));
    const clips = await io.read(outGlb);
    const missing = new Set();
    for (const a of clips.getRoot().listAnimations()) for (const ch of a.listChannels()) { const n = ch.getTargetNode()?.getName(); if (n && !heroNames.has(n)) missing.add(n); }
    if (missing.size) throw new Error(`tracks without a bone in hero_m.glb: ${[...missing].join(', ')}`);
    log(`  pose optimize: ${clips.getRoot().listAnimations().length} clips bind to hero_m bones`);
    done(k, hash, { outputs: { [rel(outGlb)]: await describeOutput(outGlb), [rel(man)]: await describeOutput(man) } });
  } catch (err) { fail(k, err); throw err; }
}

try { await build(); await optimize(); log('pose_run: OK'); } catch (e) { console.error(`[pipeline] pose_run FAILED: ${e.stack || e}`); process.exit(1); }
