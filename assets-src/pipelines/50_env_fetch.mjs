// 50_env_fetch.mjs: downloads the CC0 Poly Haven scans named in specs/env/materials.json (2K JPG diffuse,
// OpenGL normal, ARM) into assets-src/raw/polyhaven/<id>/. Resumable (existing files with a pinned sha256
// are kept), the first download pins the sha256 in specs/env/sources.lock.json. State keys env:fetch:<id>.
// Usage: node assets-src/pipelines/50_env_fetch.mjs [--force]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { RAW_DIR, SPECS_DIR, describeOutput, inputsHash, log, readJson, rel, sha256File } from './common/state.mjs';
import { begin, done, fail, getEntry, key } from './common/env_state.mjs';

const LOCK = path.join(SPECS_DIR, 'env', 'sources.lock.json');
const SLOTS = { diff: 'Diffuse', nor_gl: 'nor_gl', arm: 'arm' };

async function getJson(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'campaign-asset-pipeline' } });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.json();
}

async function download(url, file) {
  const r = await fetch(url, { headers: { 'User-Agent': 'campaign-asset-pipeline' } });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  writeFileSync(file, Buffer.from(await r.arrayBuffer()));
}

async function main() {
  const force = process.argv.includes('--force');
  const spec = readJson(path.join(SPECS_DIR, 'env', 'materials.json'));
  const lock = existsSync(LOCK) ? readJson(LOCK) : { version: 1, files: {} };
  const ids = [...new Set(Object.values(spec.materials).map((m) => m.source).filter(Boolean))];
  for (const id of ids) {
    const k = key('fetch', id);
    const dir = path.join(RAW_DIR, 'polyhaven', id);
    const files = Object.keys(SLOTS).map((s) => path.join(dir, `${id}_${s}_2k.jpg`));
    const hash = await inputsHash([], { id });
    const e = getEntry(k);
    if (!force && e?.status === 'done' && files.every(existsSync)) { log(`  ${id}: fresh`); continue; }
    begin(k, hash);
    try {
      mkdirSync(dir, { recursive: true });
      const info = await getJson(`https://api.polyhaven.com/files/${id}`);
      const outputs = {};
      for (const [slot, apiKey] of Object.entries(SLOTS)) {
        const file = path.join(dir, `${id}_${slot}_2k.jpg`);
        const url = info[apiKey]?.['2k']?.jpg?.url;
        if (!url) throw new Error(`${id}: no 2k jpg for ${apiKey}`);
        const pinned = lock.files[rel(file)];
        if (!existsSync(file) || (pinned && (await sha256File(file)) !== pinned.sha256)) {
          log(`  ${id}: downloading ${slot}`);
          await download(url, file);
        }
        const sha = await sha256File(file);
        if (pinned && pinned.sha256 !== sha) throw new Error(`${rel(file)}: sha256 differs from the pinned value`);
        lock.files[rel(file)] = { sha256: sha, url, license: 'CC0-1.0', licenseUrl: 'https://polyhaven.com/license', page: `https://polyhaven.com/a/${id}` };
        outputs[rel(file)] = await describeOutput(file);
      }
      writeFileSync(LOCK, `${JSON.stringify(lock, null, 2)}\n`);
      done(k, hash, { outputs });
      log(`  ${id}: ok`);
    } catch (err) {
      fail(k, err);
      throw err;
    }
  }
  log('50_env_fetch: OK');
}
main().catch((e) => { console.error(`[pipeline] 50_env_fetch FAILED: ${e.stack || e}`); process.exit(1); });
