// 55_ship_textures.mjs: the two small textures the ship needs that the ART-11 library does not have (ART-13).
//   canvas_base / canvas_normal: furled canvas weave (plain weave, thread slubs, dirt), procedural and seeded, own work.
//   ratlines_base: the shroud and ratline card (vertical shrouds, horizontal ratlines, alpha mask), procedural, own work.
// Hull planking, deck boards and spars use the ART-11 boards and timber textures already in the Boston library.
// Output: out/ships/<key>/tex/{512,1k,2k}/*.ktx2 (own folder: ships/somerset is an asset key of the set-04-boston pack) and
// work/ship/ship-materials.json (sizes per tier, for 59_ship_optimize). State key art13:ship:textures.
// Usage: node assets-src/pipelines/55_ship_textures.mjs [--spec hms_somerset] [--force]
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ASSETS_SRC, SPECS_DIR, describeOutput, entryIsFresh, inputsHash, log, readJson, rel } from './common/state.mjs';
import { findKtx, loadGltfSdk } from './common/tools.mjs';
import { begin, done, fail, getEntry, key } from './common/art13_state.mjs';

const TIERS = ['512', '1k', '2k'];
const argv = process.argv.slice(2);
const specName = argv.includes('--spec') ? argv[argv.indexOf('--spec') + 1] : 'hms_somerset';
const OUT_KEY = `ships/${JSON.parse(readFileSync(path.join(SPECS_DIR, 'ships', `${specName}.json`), 'utf8')).outDir ?? 'somerset'}`; // ART-32: spec.outDir
const OUT = path.join(ASSETS_SRC, 'out', ...OUT_KEY.split('/'));
const WORK = path.join(ASSETS_SRC, 'work', 'ship');
const CACHE = path.join(ASSETS_SRC, 'work', 'env', 'ktxcache');
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function ktxArgs(codec, linear, alpha) {
  const fmt = `R8G8B8${alpha ? 'A8' : ''}_${linear ? 'UNORM' : 'SRGB'}`;
  const args = ['create', '--format', fmt, '--assign-tf', linear ? 'linear' : 'srgb', '--generate-mipmap', '--mipmap-wrap', alpha ? 'clamp' : 'wrap'];
  if (codec === 'uastc') args.push('--encode', 'uastc', '--uastc-quality', '2', '--uastc-rdo', '--uastc-rdo-l', '2.0', '--zstd', '18');
  else args.push('--encode', 'basis-lz', '--clevel', '2', '--qlevel', linear ? '224' : '200');
  return args;
}

// plain weave on an N x N tile with T threads each way; returns albedo RGB and a normal map RGB (both N x N x 3)
function makeCanvas(N, T, seed) {
  const rnd = mulberry(seed);
  const H = new Float32Array(N * N), albedo = Buffer.alloc(N * N * 3);
  const cell = N / T;
  const slubU = new Float32Array(T), slubV = new Float32Array(T);
  for (let i = 0; i < T; i++) { slubU[i] = 0.9 + rnd() * 0.2; slubV[i] = 0.9 + rnd() * 0.2; }
  // low-frequency dirt: a few big soft blotches, tileable by wrapping
  const blots = Array.from({ length: 14 }, () => ({ x: rnd() * N, y: rnd() * N, r: N * (0.08 + rnd() * 0.16), a: (rnd() - 0.5) * 0.2 }));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = Math.floor(x / cell), j = Math.floor(y / cell);
    const fx = (x / cell - i), fy = (y / cell - j);
    const warpOver = (i + j) % 2 === 0; // warp (vertical thread) on top
    const bump = (t) => Math.sin(Math.PI * t) ** 0.8;
    const hw = bump(fx) * (warpOver ? 1 : 0.55) * slubU[i % T];
    const hf = bump(fy) * (warpOver ? 0.55 : 1) * slubV[j % T];
    const h = Math.max(hw, hf) + (warpOver ? hw : hf) * 0.15;
    H[y * N + x] = h;
    let dirt = 0;
    for (const b of blots) {
      let dx = Math.abs(x - b.x); dx = Math.min(dx, N - dx);
      let dy = Math.abs(y - b.y); dy = Math.min(dy, N - dy);
      const d2 = (dx * dx + dy * dy) / (b.r * b.r);
      if (d2 < 4) dirt += b.a * Math.exp(-d2);
    }
    const shade = clamp(0.62 + 0.38 * h + dirt, 0.2, 1);
    const o = (y * N + x) * 3;
    // weathered, unbleached canvas: warm grey-cream, darker in the weave gaps
    albedo[o] = Math.round(clamp(0.74 * shade) * 255); albedo[o + 1] = Math.round(clamp(0.69 * shade) * 255); albedo[o + 2] = Math.round(clamp(0.56 * shade) * 255);
  }
  const normal = Buffer.alloc(N * N * 3), strength = 3.2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const xm = (x + N - 1) % N, xp = (x + 1) % N, ym = (y + N - 1) % N, yp = (y + 1) % N;
    const dx = (H[y * N + xp] - H[y * N + xm]) * 0.5 * strength;
    const dup = -(H[yp * N + x] - H[ym * N + x]) * 0.5 * strength;
    const l = Math.hypot(dx, dup, 1), o = (y * N + x) * 3;
    normal[o] = Math.round((-dx / l * 0.5 + 0.5) * 255); normal[o + 1] = Math.round((-dup / l * 0.5 + 0.5) * 255); normal[o + 2] = Math.round((1 / l * 0.5 + 0.5) * 255);
  }
  return { albedo, normal };
}

function ratlineSvg(S, shrouds, lines, seed) {
  const rnd = mulberry(seed);
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">`];
  const sp = S / shrouds, rp = S / lines;
  for (let k = 0; k < shrouds; k++) {
    const x = (k + 0.5) * sp, w = sp * (0.17 + rnd() * 0.04);
    out.push(`<rect x="${(x - w / 2).toFixed(2)}" y="0" width="${w.toFixed(2)}" height="${S}" fill="#3a2f26"/>`);
  }
  for (let m = 0; m < lines; m++) {
    const y = (m + 0.5) * rp + (rnd() - 0.5) * rp * 0.06, h = rp * (0.07 + rnd() * 0.02);
    out.push(`<rect x="0" y="${(y - h / 2).toFixed(2)}" width="${S}" height="${h.toFixed(2)}" fill="#4a3c2f"/>`);
  }
  out.push('</svg>');
  return out.join('');
}

async function main() {
  const spec = readJson(path.join(SPECS_DIR, 'ships', `${specName}.json`));
  const k = key('ship', 'textures');
  const self = new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
  const hash = await inputsHash([self, path.join(SPECS_DIR, 'ships', `${specName}.json`)], {});
  const files = [];
  for (const t of TIERS) for (const n of ['canvas_base', 'canvas_normal', 'ratlines_base']) files.push(path.join(OUT, 'tex', t, `${n}.ktx2`));
  if (!argv.includes('--force') && (await entryIsFresh(getEntry(k), hash)) && files.every((f) => existsSync(f))) { log('55_ship_textures: fresh'); return; }
  begin(k, hash);
  const tmp = path.join(os.tmpdir(), `artpipe-ship-${process.pid}`);
  mkdirSync(tmp, { recursive: true });
  try {
    const ktx = findKtx();
    if (!ktx) throw new Error('ktx (KTX-Software) not found');
    const { sharp } = await loadGltfSdk();
    const T = spec.shipTextures;
    const report = { version: 1, note: 'ship texture sizes per tier (55_ship_textures.mjs)', materials: { canvas: { ...T.canvas, maps: {} }, ratlines: { ...T.ratlines, maps: {} } }, bytesPerTier: Object.fromEntries(TIERS.map((t) => [t, 0])) };
    const encode = async (png, outFile, codec, linear, alpha) => {
      mkdirSync(path.dirname(outFile), { recursive: true });
      const args = ktxArgs(codec, linear, alpha);
      const ck = createHash('sha256').update(readFileSync(png)).update(JSON.stringify(args)).update(ktx.version ?? '').digest('hex').slice(0, 24);
      const cached = path.join(CACHE, `${ck}.ktx2`);
      if (existsSync(cached)) copyFileSync(cached, outFile);
      else {
        const r = spawnSync(ktx.path, [...args, png, outFile], { encoding: 'utf8', windowsHide: true });
        if (r.status !== 0) throw new Error(`ktx create failed for ${path.basename(outFile)}: ${r.stderr || r.stdout}`);
        mkdirSync(CACHE, { recursive: true });
        copyFileSync(outFile, cached);
      }
      return readFileSync(outFile).length;
    };
    rmSync(path.join(OUT, 'tex'), { recursive: true, force: true });
    const N = 1024;
    const cv = makeCanvas(N, 40, T.canvas.seed);
    for (const tier of TIERS) {
      const px = T.canvas.tierPx[tier], npx = T.canvas.normalTierPx[tier];
      const rs = (raw, p) => sharp(raw, { raw: { width: N, height: N, channels: 3 } }).resize({ width: p, height: p, fit: 'fill', kernel: 'lanczos3' }).png({ compressionLevel: 1 }).toBuffer();
      const pb = path.join(tmp, `canvas_base_${tier}.png`), pn = path.join(tmp, `canvas_normal_${tier}.png`);
      writeFileSync(pb, await rs(cv.albedo, px)); writeFileSync(pn, await rs(cv.normal, npx));
      const bb = await encode(pb, path.join(OUT, 'tex', tier, 'canvas_base.ktx2'), 'etc1s', false, false);
      const bn = await encode(pn, path.join(OUT, 'tex', tier, 'canvas_normal.ktx2'), 'uastc', true, false);
      report.materials.canvas.maps.base ??= {}; report.materials.canvas.maps.base[tier] = { px, bytes: bb, codec: 'etc1s' };
      report.materials.canvas.maps.normal ??= {}; report.materials.canvas.maps.normal[tier] = { px: npx, bytes: bn, codec: 'uastc' };
      // ratline card: rendered large, filtered down, colour filled under the transparent pixels (no dark halo in the mips)
      const rpx = T.ratlines.tierPx[tier];
      const svg = ratlineSvg(2048, T.ratlines.shrouds, T.ratlines.ratlines, T.ratlines.seed);
      const { data, info } = await sharp(Buffer.from(svg)).resize({ width: rpx, height: rpx, kernel: 'lanczos3' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      for (let i = 0; i < info.width * info.height; i++) if (data[i * 4 + 3] < 8) { data[i * 4] = 62; data[i * 4 + 1] = 50; data[i * 4 + 2] = 40; }
      const pr = path.join(tmp, `ratlines_base_${tier}.png`);
      writeFileSync(pr, await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png({ compressionLevel: 1 }).toBuffer());
      const br = await encode(pr, path.join(OUT, 'tex', tier, 'ratlines_base.ktx2'), 'uastc', false, true);
      report.materials.ratlines.maps.base ??= {}; report.materials.ratlines.maps.base[tier] = { px: rpx, bytes: br, codec: 'uastc' };
      report.bytesPerTier[tier] = bb + bn + br;
    }
    mkdirSync(WORK, { recursive: true });
    const reportFile = path.join(WORK, 'ship-materials.json');
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`);
    done(k, hash, { outputs: Object.fromEntries(await Promise.all([...files, reportFile].map(async (f) => [rel(f), await describeOutput(f)]))), info: report.bytesPerTier });
    log(`55_ship_textures: OK, bytes per tier ${TIERS.map((t) => `${t} ${(report.bytesPerTier[t] / 1024).toFixed(0)}KB`).join(', ')}`);
  } catch (err) { fail(k, err); throw err; } finally { rmSync(tmp, { recursive: true, force: true }); }
}
main().catch((e) => { console.error(`[pipeline] 55_ship_textures FAILED: ${e.stack || e}`); process.exit(1); });
