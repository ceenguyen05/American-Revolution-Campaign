// 71b_tartan_texture.mjs: the tartan fabric (specs/fabrics.json "wool_tartan", procedural), own work.
// A woven 2/2 twill of a simplified Government (Black Watch) sett: dark blue, black and green bands, drawn thread by thread with a
// twill line, yarn slubs and fine noise, tiled seamlessly. Only the base colour is new; the normal and ORM maps of the plain wool
// (wool_broadcloth) are reused by 72_optimize_outfit.mjs, so this adds one map per tier. Output (its own asset key, so the pack that
// holds the Highland pools carries it and the starter pack does not): out/shared/fabric_tartan/tex/<tier>/wool_tartan_basecolor.ktx2
// and out/shared/fabric_tartan/fabric.json (merged into the fabric library by 72). State key `71b_tartan`.
// The thread count is a simplification (blue 24, black 4, blue 4, black 4, blue 4, black 24, green 24, black 24); the research
// notes only say the 42nd wore the kilt (docs/research/uniforms-and-clothing.md section 5), so the sett is flagged for the historian.
// Usage: node assets-src/pipelines/71b_tartan_texture.mjs [--force]
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ASSETS_SRC, SPECS_DIR, describeOutput, entryIsFresh, getEntry, inputsHash, log, markDone, markFailed, markRunning, readJson, rel } from './common/state.mjs';
import { findKtx, loadGltfSdk } from './common/tools.mjs';

const STEP = '71b_tartan';
const TIERS = ['512', '1k', '2k'];
const force = process.argv.includes('--force');
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const srgbToLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const hash2 = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

const COLOURS = { B: [46, 68, 124], K: [32, 32, 35], G: [42, 100, 74] };
const SETT = [['B', 24], ['K', 4], ['B', 4], ['K', 4], ['B', 4], ['K', 24], ['G', 24], ['K', 24]];

function thread(seq, i) { // colour letter of thread i of the sett
  let k = i % seq.total;
  for (const [c, n] of seq.bands) { if (k < n) return c; k -= n; }
  return 'K';
}

/** One tile, N x N, with the sett repeated so it tiles: the tile holds `repeat` setts each way. */
function paint(N) {
  const total = SETT.reduce((s, [, n]) => s + n, 0);
  const seq = { bands: SETT, total };
  const threads = total; // one sett per tile
  const per = N / threads;
  const buf = Buffer.alloc(N * N * 3);
  const slub = new Float32Array(threads * 2);
  for (let i = 0; i < slub.length; i++) slub[i] = 0.93 + hash2(i, 5, 17) * 0.14;
  let meanLin = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const ti = Math.floor(x / per), tj = Math.floor(y / per);
    const warp = thread(seq, ti), weft = thread(seq, tj);
    // 2/2 twill: warp shows on the diagonal where (ti + tj) mod 4 < 2, weft elsewhere
    const warpUp = ((ti + tj) % 4) < 2;
    const c = warpUp ? COLOURS[warp] : COLOURS[weft];
    // blend a little of the other thread (yarn twist and the cloth's mixed colours at the crossing)
    const o = warpUp ? COLOURS[weft] : COLOURS[warp];
    const fx = (x / per) - ti, fy = (y / per) - tj;
    const round = 0.78 + 0.22 * Math.sin(Math.PI * (warpUp ? fx : fy)) ** 0.6; // thread is brighter at the crown
    const sl = slub[(warpUp ? ti : tj) + (warpUp ? 0 : threads)];
    const n = 0.95 + 0.1 * hash2(x, y, 3);
    const mixk = 0.12;
    const ix = (y * N + x) * 3;
    for (let k = 0; k < 3; k++) {
      const v = clamp(((c[k] * (1 - mixk) + o[k] * mixk) / 255) * round * sl * n);
      buf[ix + k] = Math.round(v * 255);
      meanLin += srgbToLin(v);
    }
  }
  return { buf, meanLinear: meanLin / (N * N * 3) };
}

async function main() {
  const spec = readJson(path.join(SPECS_DIR, 'fabrics.json'));
  const fab = spec.fabrics.wool_tartan;
  if (!fab) throw new Error('fabrics.json has no wool_tartan');
  const self = new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
  const outDir = path.join(ASSETS_SRC, 'out', 'shared', 'fabric_tartan');
  const reportFile = path.join(outDir, 'fabric.json');
  const files = TIERS.map((t) => path.join(outDir, 'tex', t, 'wool_tartan_basecolor.ktx2'));
  const hash = await inputsHash([self, path.join(SPECS_DIR, 'fabrics.json')], {});
  const stepKey = `${STEP}`;
  if (!force && (await entryIsFresh(getEntry(stepKey), hash)) && files.every(existsSync) && existsSync(reportFile)) { log(`${STEP}: fresh`); return; }
  markRunning(stepKey, hash);
  const tmp = path.join(os.tmpdir(), `artpipe-tartan-${process.pid}`);
  mkdirSync(tmp, { recursive: true });
  try {
    const ktx = findKtx();
    if (!ktx) throw new Error('ktx (KTX-Software) not found');
    const { sharp } = await loadGltfSdk();
    const master = paint(2048);
    const base = readJson(path.join(ASSETS_SRC, 'out', 'shared', 'fabric', 'fabric.json')).fabrics.wool_broadcloth;
    const entry = { title: fab.title, source: 'procedural tartan (own work)', dir: 'fabric_tartan', slots: { normal: 'wool_broadcloth', orm: 'wool_broadcloth' }, tileCm: fab.tileCm, meanAlbedoLinear: +master.meanLinear.toFixed(4), normalScale: fab.normalScale, sheen: fab.sheen ?? null, maps: { basecolor: {}, normal: base.maps.normal, orm: base.maps.orm } };
    rmSync(path.join(outDir, 'tex'), { recursive: true, force: true });
    let total = {};
    for (const tier of TIERS) {
      const px = Math.round(spec.tierPx[tier]);
      const png = path.join(tmp, `tartan_${tier}.png`);
      writeFileSync(png, await sharp(master.buf, { raw: { width: 2048, height: 2048, channels: 3 } }).resize({ width: px, height: px, fit: 'fill', kernel: 'lanczos3' }).png({ compressionLevel: 1 }).toBuffer());
      const file = path.join(outDir, 'tex', tier, 'wool_tartan_basecolor.ktx2');
      mkdirSync(path.dirname(file), { recursive: true });
      const args = ['create', '--format', 'R8G8B8A8_SRGB', '--assign-tf', 'srgb', '--generate-mipmap', '--mipmap-wrap', 'wrap', '--encode', 'basis-lz', '--clevel', '2', '--qlevel', '200'];
      const r = spawnSync(ktx.path, [...args, png, file], { encoding: 'utf8', windowsHide: true });
      if (r.status !== 0) throw new Error(`ktx create failed (${tier}): ${r.stderr || r.stdout}`);
      const bytes = readFileSync(file).length;
      entry.maps.basecolor[tier] = { px, bytes, codec: 'etc1s' };
      total[tier] = bytes;
    }
    mkdirSync(outDir, { recursive: true });
    writeFileSync(reportFile, `${JSON.stringify({ version: 1, note: 'tartan base colour (71b_tartan_texture.mjs); normal and orm are the wool_broadcloth files', fabrics: { wool_tartan: entry } }, null, 2)}\n`);
    const desc = {};
    for (const f of [...files, reportFile]) desc[rel(f)] = await describeOutput(f);
    markDone(stepKey, hash, { outputs: desc, info: total });
    log(`${STEP}: OK, ${TIERS.map((t) => `${t} ${(total[t] / 1024).toFixed(0)} KB`).join(', ')}, mean albedo ${entry.meanAlbedoLinear}`);
  } catch (err) { markFailed(stepKey, err); throw err; } finally { rmSync(tmp, { recursive: true, force: true }); }
}
main().catch((e) => { console.error(`[pipeline] ${STEP} FAILED: ${e.stack || e}`); process.exit(1); });
