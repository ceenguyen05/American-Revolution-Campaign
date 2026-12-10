// fp_run.mjs: ART-09 orchestrator (state keys all `art09:*`). First-person arms, long arms and drill clips.
//   33 gun build (Blender) -> 31 drill clips (Blender) -> 76 gun textures -> 77 optimize (guns, clips, arms, manifest)
//   -> check_fp (headless three.js load + sheets)
// Idempotent: a step is skipped when its input hash and outputs still match. One Blender job at a time.
//   node assets-src/pipelines/fp_run.mjs [--force] [--list] [--only guns,drill,textures,optimize,check] [--no-render]
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { ASSETS_SRC, PIPELINES_DIR, describeOutput, entryIsFresh, inputsHash, log, readJson, rel } from './common/state.mjs';
import { begin, done, fail, getEntry, key } from './common/fp_state.mjs';

const BLENDER = process.env.BLENDER_EXE || 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe';
const argv = process.argv.slice(2);
const force = argv.includes('--force');
const flag = (n) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : null);
const only = flag('--only')?.split(',') ?? null;
const P = (f) => path.join(PIPELINES_DIR, f);
const WORK = path.join(ASSETS_SRC, 'work', 'fp');
const OUT = path.join(ASSETS_SRC, 'out', 'fp');
const want = (s) => !only || only.includes(s);

const specs = (...f) => f.map((x) => P(`specs/fp/${x}`));
const outfitInputs = () => readJson(P('specs/fp/arms.json')).outfits.map((id) => path.join(ASSETS_SRC, 'out', 'outfits', id, 'hero_m', `${id}.glb`)).filter(existsSync);
const walkOut = (dir) => (existsSync(dir) ? readdirSync(dir, { recursive: true }).map((f) => path.join(dir, String(f))).filter((f) => statSync(f).isFile()) : []);

function blender(script, args) {
  const r = spawnSync(BLENDER, ['-b', '--factory-startup', '-noaudio', '--python-exit-code', '1', '-P', P(script), '--', ...args], { encoding: 'utf8', windowsHide: true, timeout: 1_800_000 });
  return { ok: r.status === 0, out: `${r.stdout || ''}${r.stderr || ''}` };
}
function nodeStep(script, args) {
  const r = spawnSync(process.execPath, [P(script), ...args], { encoding: 'utf8', windowsHide: true, timeout: 1_800_000 });
  return { ok: r.status === 0, out: `${r.stdout || ''}${r.stderr || ''}` };
}

async function step(name, inputFiles, params, outputs, run) {
  const k = key(name);
  const hash = await inputsHash(inputFiles, params);
  if (!force && (await entryIsFresh(getEntry(k), hash))) { log(`  ${name}: fresh`); return false; }
  begin(k, hash);
  const r = run();
  const outLines = r.out.split(String.fromCharCode(10));
  const summary = (outLines.filter((l) => l.includes(' OK')).slice(-1)[0] ?? outLines.filter((l) => l.trim()).slice(-1)[0] ?? '').trim();
  if (!r.ok) {
    const msg = `${name} failed: ${r.out.split('\n').filter((l) => /Error|Traceback|FAIL|File "/.test(l)).slice(-8).join(' | ')}`;
    fail(k, msg);
    throw new Error(msg);
  }
  const files = typeof outputs === 'function' ? outputs() : outputs;
  const desc = {};
  for (const f of files) if (existsSync(f)) desc[rel(f)] = await describeOutput(f);
  done(k, hash, { outputs: desc, info: { summary } });
  log(`  ${name}: ${summary}`);
  return true;
}

async function main() {
  if (argv.includes('--list')) {
    for (const s of ['guns', 'drill', 'textures', 'optimize', 'check']) log(`  ${s}: ${getEntry(key(s))?.status ?? '-'}`);
    return;
  }
  const render = argv.includes('--no-render') ? ['--no-render'] : [];
  if (want('guns')) {
    await step('guns', [P('33_gun_build.py'), P('common/gungen.py'), ...specs('guns.json')], { render }, [path.join(WORK, 'guns.export.glb'), path.join(WORK, 'guns.build.json')], () => blender('33_gun_build.py', render));
  }
  if (want('drill')) {
    const base = readJson(P('specs/fp/drill.json')).base.blend;
    await step('drill', [P('31_drill_anim.py'), P('common/fpkit.py'), ...specs('drill.json'), path.join(WORK, 'guns.build.json'), path.join(ASSETS_SRC, '..', base)], { render }, [path.join(WORK, 'drill.export.glb'), path.join(WORK, 'drill.report.json')], () => blender('31_drill_anim.py', render));
  }
  if (want('textures')) {
    await step('textures', [P('76_fp_textures.mjs')], {}, () => walkOut(path.join(OUT, 'guns', 'tex')).concat(path.join(OUT, 'guns', 'gun-textures.json')), () => nodeStep('76_fp_textures.mjs', ['--force']));
  }
  if (want('optimize')) {
    await step('optimize', [P('77_fp_optimize.mjs'), ...specs('guns.json', 'drill.json', 'arms.json', 'stages.json'), path.join(WORK, 'guns.export.glb'), path.join(WORK, 'drill.export.glb'), ...outfitInputs()], {}, () => walkOut(OUT).filter((f) => /\.(glb|json)$/.test(f) && !f.includes(`${path.sep}three${path.sep}`) && !f.includes(`${path.sep}preview${path.sep}`)), () => nodeStep('77_fp_optimize.mjs', ['--step', 'all']));
  }
  if (want('check')) {
    await step('check', [path.join(OUT, 'drill', 'fp.manifest.json'), P('tools/check_fp.mjs')], {}, () => walkOut(path.join(OUT, 'three')).filter((f) => f.endsWith('.json')), () => nodeStep('tools/check_fp.mjs', ['--clips', 'fp_idle,fp_aim,fp_fire,fp_load_half_cock,fp_load_cartridge,fp_load_prime,fp_load_ram,fp_butt_strike,fp_bayonet_thrust']));
  }
  log('fp_run: OK');
}

main().catch((e) => { console.error(`[fp_run] FAILED: ${e.stack || e}`); process.exit(1); });
