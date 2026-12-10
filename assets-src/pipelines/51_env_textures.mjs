// 51_env_textures.mjs: the environment material library (specs/env/materials.json) as tiled KTX2 tiers.
//
// Scans (Poly Haven CC0, fetched by 50) become <mat>_base (neutral or natural albedo, ETC1S sRGB),
// <mat>_normal (OpenGL normal, UASTC + zstd, linear) and <mat>_orm (R occlusion, G roughness remapped,
// B metal 0; ETC1S linear). Two materials are procedural (own work, seeded): `shingle` (split wood shingles
// in 8 courses, random widths, butt ledges, grain) and `window` (a 2x2 atlas of sash patterns 6/6, 9/6,
// 12/12 and 4-pane, with an emissive mask so night scenes can light panes). Output:
//   out/shared/env/tex/{512,1k,2k}/<mat>_{base,normal,orm}.ktx2 (+ window_emissive.ktx2)
//   out/shared/env/env-materials.json   tile size, mean albedo (tint compensation), paints, bytes per tier
// Fails when over specs/env/budgets.json -> library. State key env:textures.
// Usage: node assets-src/pipelines/51_env_textures.mjs

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ASSETS_SRC, RAW_DIR, SPECS_DIR, describeOutput, inputsHash, log, readJson, rel } from './common/state.mjs';
import { findKtx, loadGltfSdk } from './common/tools.mjs';
import { begin, done, fail, getEntry, key } from './common/env_state.mjs';
import { entryIsFresh } from './common/state.mjs';

const TIERS = ['512', '1k', '2k'];
const OUT = path.join(ASSETS_SRC, 'out', 'shared', 'env');
const CACHE = path.join(ASSETS_SRC, 'work', 'env', 'ktxcache');
const srgbToLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const linToSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function ktxArgs(codec, linear) {
  const args = ['create', '--format', `R8G8B8_${linear ? 'UNORM' : 'SRGB'}`, '--assign-tf', linear ? 'linear' : 'srgb', '--generate-mipmap', '--mipmap-wrap', 'wrap'];
  if (codec === 'uastc') args.push('--encode', 'uastc', '--uastc-quality', '2', '--uastc-rdo', '--uastc-rdo-l', '2.0', '--zstd', '18');
  else args.push('--encode', 'basis-lz', '--clevel', '2', '--qlevel', linear ? '224' : '200');
  return args;
}

async function neutralAlbedo(sharp, file, cfg) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const n = info.width * info.height;
  const lum = new Float32Array(n);
  let mean = 0;
  for (let i = 0; i < n; i++) { lum[i] = (0.2126 * data[i * 3] + 0.7152 * data[i * 3 + 1] + 0.0722 * data[i * 3 + 2]) / 255; mean += lum[i]; }
  mean /= n;
  const sat = cfg.saturation ?? 0.1, contrast = cfg.contrast ?? 1, target = cfg.meanLuminance ?? 0.8;
  const out = Buffer.alloc(n * 3);
  let meanLin = 0;
  for (let i = 0; i < n; i++) {
    const l = clamp(target + (lum[i] - mean) * contrast);
    for (let k = 0; k < 3; k++) out[i * 3 + k] = Math.round(clamp(l + (data[i * 3 + k] / 255 - lum[i]) * sat) * 255);
    meanLin += srgbToLin(l);
  }
  return { raw: out, w: info.width, h: info.height, meanLinear: meanLin / n };
}

async function naturalAlbedo(sharp, file) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let m = 0;
  const n = info.width * info.height;
  for (let i = 0; i < n; i++) m += srgbToLin(data[i * 3] / 255) * 0.2126 + srgbToLin(data[i * 3 + 1] / 255) * 0.7152 + srgbToLin(data[i * 3 + 2] / 255) * 0.0722;
  return { raw: Buffer.from(data), w: info.width, h: info.height, meanLinear: m / n };
}

async function ormFromArm(sharp, file, cfg) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const n = info.width * info.height, out = Buffer.alloc(n * 3);
  const lo = cfg.min ?? 0.6, hi = cfg.max ?? 0.95;
  for (let i = 0; i < n; i++) { out[i * 3] = data[i * 3]; out[i * 3 + 1] = Math.round((lo + (hi - lo) * (data[i * 3 + 1] / 255)) * 255); out[i * 3 + 2] = 0; }
  return { raw: out, w: info.width, h: info.height };
}

// ---------- procedural: split wood shingles ----------
function normalFromHeight(H, N, strength) {
  const out = Buffer.alloc(N * N * 3);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const xm = (x + N - 1) % N, xp = (x + 1) % N, ym = (y + N - 1) % N, yp = (y + 1) % N;
    const dx = (H[y * N + xp] - H[y * N + xm]) * 0.5 * strength;
    const dup = -(H[yp * N + x] - H[ym * N + x]) * 0.5 * strength; // image rows run down, texture up = -row
    const l = Math.hypot(dx, dup, 1);
    const o = (y * N + x) * 3;
    out[o] = Math.round((-dx / l * 0.5 + 0.5) * 255); out[o + 1] = Math.round((-dup / l * 0.5 + 0.5) * 255); out[o + 2] = Math.round((1 / l * 0.5 + 0.5) * 255);
  }
  return out;
}

function makeShingle(N, courses, seed) {
  const rnd = mulberry(seed);
  const albedo = Buffer.alloc(N * N * 3), orm = Buffer.alloc(N * N * 3), H = new Float32Array(N * N);
  const band = N / courses;
  const pal = [[0.40, 0.33, 0.27], [0.33, 0.29, 0.25], [0.47, 0.40, 0.33], [0.36, 0.34, 0.31], [0.30, 0.26, 0.22]];
  // streaky grain: 1D noise along x, long in y
  const grain = new Float32Array(N); for (let i = 0; i < N; i++) grain[i] = rnd();
  const smoothGrain = (x) => { const f = x * 0.5; const i = Math.floor(f); const t = f - i; return grain[((i % N) + N) % N] * (1 - t) + grain[(((i + 1) % N) + N) % N] * t; };
  for (let c = 0; c < courses; c++) {
    // shingle edges across the tile (wrapping), widths 7..14 cm of a 1 m tile
    const edges = []; let x = rnd() * 0.1;
    while (x < 1 + 0.2) { edges.push(x); x += 0.07 + rnd() * 0.07; }
    const total = edges[edges.length - 1] - edges[0];
    // scale so the pattern closes exactly: stretch the widths to fill [e0, e0+1]
    const e0 = edges[0]; const k = 1 / total;
    const shingles = [];
    let acc = e0, last = null;
    // rebuild widths scaled until the sum is 1
    const widths = []; for (let i = 0; i + 1 < edges.length; i++) widths.push(edges[i + 1] - edges[i]);
    let sum = widths.reduce((a, b) => a + b, 0); const scale = 1 / sum;
    for (const w of widths) { shingles.push({ x0: acc, x1: acc + w * scale, c: pal[Math.floor(rnd() * pal.length)], tint: 0.85 + rnd() * 0.3, tiltX: (rnd() - 0.5) * 0.25, tiltY: (rnd() - 0.2) * 0.2, buttOff: (rnd() - 0.5) * 0.05, crack: rnd() < 0.08 ? 0.3 + rnd() * 0.4 : -1 }); acc += w * scale; }
    void last; void k;
    const yTop = Math.round(c * band), yBot = Math.round((c + 1) * band);
    for (let y = yTop; y < yBot; y++) {
      const t0 = (yBot - 1 - y) / (yBot - yTop); // 0 at the butt (bottom), 1 at the top of the band
      for (let xi = 0; xi < N; xi++) {
        const u = (xi / N - e0 + 1) % 1; const uu = u + e0; // position in [e0, e0+1)
        let s = shingles.find((q) => uu >= q.x0 && uu < q.x1) ?? shingles[shingles.length - 1];
        const fx = (uu - s.x0) / (s.x1 - s.x0);
        const t = clamp(t0 - s.buttOff * (1 - fx * 0.5)); // ragged butt
        const edgeDist = Math.min(uu - s.x0, s.x1 - uu) * N; // px to the nearest side joint
        let h = 0.6 * t + s.tiltX * (fx - 0.5) + s.tiltY * (t - 0.5);
        h -= 0.45 * smooth(0.965, 1.0, t0);                  // groove under the overlying butt
        h -= 0.35 * (1 - smooth(0, 2.2, edgeDist));          // joint between shingles
        let ao = 0.55 + 0.45 * smooth(0.0, 0.45, 1 - t0);    // darker under the overlying course
        ao *= 0.35 + 0.65 * smooth(0, 3.0, edgeDist);
        let g = 0.82 + 0.4 * smoothGrain(xi * 1.3 + c * 17) * (0.6 + 0.4 * Math.sin(y * 0.02 + xi * 0.31));
        g *= 1 - 0.25 * smooth(0.0, 0.08, t0) * (1 - smooth(0.08, 0.14, t0)) * 0; // reserved
        const wear = 0.9 + 0.2 * smoothGrain(xi * 0.4 + y * 0.05);
        const i = y * N + xi;
        H[i] = h;
        const crackDark = s.crack > 0 && Math.abs(fx - s.crack) < 0.012 ? 0.3 : 1;
        for (let ch = 0; ch < 3; ch++) albedo[i * 3 + ch] = Math.round(clamp(s.c[ch] * s.tint * g * wear * (0.55 + 0.45 * ao) * crackDark) * 255);
        orm[i * 3] = Math.round(clamp(ao) * 255); orm[i * 3 + 1] = Math.round((0.82 + 0.1 * wear * 0.5) * 255); orm[i * 3 + 2] = 0;
      }
    }
  }
  return { albedo, orm, normal: normalFromHeight(H, N, 6.0), w: N, meanLinear: 0.12 };
}

// ---------- procedural: sash window atlas ----------
const WIN = { '6x6': { cols: 2, upper: 3, lower: 3 }, '9x6': { cols: 3, upper: 3, lower: 2 }, '12x12': { cols: 3, upper: 4, lower: 4 }, '4x4': { cols: 2, upper: 2, lower: 2, single: true } };
function makeWindows(N, cells, seed) {
  const rnd = mulberry(seed);
  const albedo = Buffer.alloc(N * N * 3), orm = Buffer.alloc(N * N * 3), emi = Buffer.alloc(N * N * 3), H = new Float32Array(N * N);
  const cn = N / 2;
  for (let ci = 0; ci < 4; ci++) {
    const cfg = WIN[cells[ci]], ox = (ci % 2) * cn, oy = Math.floor(ci / 2) * cn;
    const frame = 0.075, mun = 0.018, rail = 0.05;
    // pane rows from the top: upper sash then lower sash, meeting rail between
    const sashes = cfg.single ? [{ y0: frame, y1: 1 - frame, rows: cfg.upper }] : [{ y0: frame, y1: 0.5 - rail / 2, rows: cfg.upper }, { y0: 0.5 + rail / 2, y1: 1 - frame, rows: cfg.lower }];
    const paneTone = []; for (let i = 0; i < 64; i++) paneTone.push(0.7 + rnd() * 0.6);
    for (let py = 0; py < cn; py++) for (let px = 0; px < cn; px++) {
      const u = (px + 0.5) / cn, v = (py + 0.5) / cn; // v from the top
      let isFrame = u < frame || u > 1 - frame || v < frame || v > 1 - frame, isMun = false, pane = 0, inGlass = false;
      if (!isFrame) {
        let inSash = false;
        for (const s of sashes) if (v >= s.y0 && v <= s.y1) {
          inSash = true; inGlass = true;
          const lv = (v - s.y0) / (s.y1 - s.y0), lu = (u - frame) / (1 - 2 * frame);
          const gx = lu * cfg.cols, gy = lv * s.rows;
          const dxm = Math.min(gx - Math.floor(gx), Math.ceil(gx) - gx) / cfg.cols * (1 - 2 * frame);
          const dym = Math.min(gy - Math.floor(gy), Math.ceil(gy) - gy) / s.rows * (s.y1 - s.y0);
          if ((dxm < mun / 2 && gx > 0.001 && gx < cfg.cols - 0.001) || (dym < mun / 2 && gy > 0.001 && gy < s.rows - 0.001)) isMun = true;
          pane = Math.floor(gx) + Math.floor(gy) * 7;
        }
        if (!inSash) isFrame = true; // meeting rail
      }
      const i = (oy + py) * N + ox + px;
      const solid = isFrame || isMun;
      H[i] = solid ? (isFrame ? 1.0 : 0.75) : 0.1;
      if (solid) {
        const paint = 0.78 + 0.08 * (rnd() - 0.5);
        albedo[i * 3] = albedo[i * 3 + 1] = albedo[i * 3 + 2] = Math.round(clamp(paint) * 255);
        orm[i * 3] = 255; orm[i * 3 + 1] = Math.round(0.6 * 255); orm[i * 3 + 2] = 0;
      } else if (inGlass) {
        const tone = paneTone[pane % 64], sky = 0.06 + 0.05 * (1 - v) * tone;
        albedo[i * 3] = Math.round(sky * 0.9 * 255); albedo[i * 3 + 1] = Math.round(sky * 255); albedo[i * 3 + 2] = Math.round(sky * 1.15 * 255);
        orm[i * 3] = Math.round(0.8 * 255); orm[i * 3 + 1] = Math.round((0.18 + 0.1 * rnd()) * 255); orm[i * 3 + 2] = 0;
        emi[i * 3] = emi[i * 3 + 1] = emi[i * 3 + 2] = Math.round(clamp(0.6 + 0.4 * tone * (0.6 + 0.4 * (1 - v))) * 255);
      }
    }
  }
  // cell normals must not wrap across cells; the 2x2 atlas has solid frames at every cell border, so wrapping is harmless
  return { albedo, orm, emi, normal: normalFromHeight(H, N, 5.0), w: N };
}

async function main() {
  const spec = readJson(path.join(SPECS_DIR, 'env', 'materials.json'));
  const budget = readJson(path.join(SPECS_DIR, 'env', 'budgets.json')).library;
  const ktx = findKtx();
  if (!ktx) throw new Error('ktx (KTX-Software) not found; environment textures are KTX2 only');
  const sdk = await loadGltfSdk();
  const { sharp } = sdk;
  const raws = Object.values(spec.materials).map((m) => m.source).filter(Boolean).flatMap((id) => ['diff', 'nor_gl', 'arm'].map((s) => path.join(RAW_DIR, 'polyhaven', id, `${id}_${s}_2k.jpg`)));
  const hash = await inputsHash([...raws, path.join(SPECS_DIR, 'env', 'materials.json'), path.join(SPECS_DIR, 'env', 'budgets.json'), new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')], {});
  const k = key('textures');
  if (!process.argv.includes('--force') && (await entryIsFresh(getEntry(k), hash))) { log('51_env_textures: fresh'); return; }
  begin(k, hash);
  rmSync(path.join(OUT, 'tex'), { recursive: true, force: true });
  const tmp = path.join(os.tmpdir(), `artpipe-env-${process.pid}`);
  mkdirSync(tmp, { recursive: true });
  const report = { version: spec.version, tierPx: spec.tierPx, normalTierPx: spec.normalTierPx, ormTierPx: spec.ormTierPx, paints: spec.paints, materials: {}, bytesPerTier: Object.fromEntries(TIERS.map((t) => [t, 0])) };
  const outputs = [];
  const encode = async (rawBuf, w, px, codec, linear, name, tier) => {
    const png = path.join(tmp, `${name}_${tier}.png`);
    writeFileSync(png, await sharp(rawBuf, { raw: { width: w, height: w, channels: 3 } }).resize({ width: px, height: px, fit: 'fill', kernel: 'lanczos3' }).png({ compressionLevel: 1 }).toBuffer());
    const file = path.join(OUT, 'tex', tier, `${name}.ktx2`);
    mkdirSync(path.dirname(file), { recursive: true });
    // cache by input pixels + ktx arguments: a re-run only re-encodes what changed
    const ck = createHash('sha256').update(readFileSync(png)).update(JSON.stringify(ktxArgs(codec, linear))).update(ktx.version ?? '').digest('hex').slice(0, 24);
    const cached = path.join(CACHE, `${ck}.ktx2`);
    if (existsSync(cached)) copyFileSync(cached, file);
    else {
      const r = spawnSync(ktx.path, [...ktxArgs(codec, linear), png, file], { encoding: 'utf8', windowsHide: true });
      if (r.status !== 0) throw new Error(`ktx create failed for ${name} ${tier}: ${r.stderr || r.stdout}`);
      mkdirSync(CACHE, { recursive: true });
      copyFileSync(file, cached);
    }
    const bytes = readFileSync(file).length;
    outputs.push(file);
    report.bytesPerTier[tier] += bytes;
    return bytes;
  };
  try {
    for (const [id, m] of Object.entries(spec.materials)) {
      let maps, mean;
      if (m.source) {
        const src = (s) => path.join(RAW_DIR, 'polyhaven', m.source, `${m.source}_${s}_2k.jpg`);
        const alb = m.mode === 'neutral' || m.adjustAlbedo ? await neutralAlbedo(sharp, src('diff'), m.albedo ?? {}) : await naturalAlbedo(sharp, src('diff'));
        const nor = await sharp(src('nor_gl')).removeAlpha().raw().toBuffer({ resolveWithObject: true });
        const orm = await ormFromArm(sharp, src('arm'), m.roughness ?? {});
        maps = { base: { ...alb, codec: 'etc1s', linear: false, tierPx: spec.tierPx }, normal: { raw: nor.data, w: nor.info.width, codec: 'uastc', linear: true, tierPx: m.lowNormal ? spec.lowNormalTierPx : spec.normalTierPx }, orm: { raw: orm.raw, w: orm.w, codec: 'etc1s', linear: true, tierPx: spec.ormTierPx } };
        mean = alb.meanLinear;
      } else if (id === 'shingle') {
        const s = makeShingle(2048, m.procedural.courses, m.procedural.seed);
        maps = { base: { raw: s.albedo, w: 2048, codec: 'etc1s', linear: false, tierPx: spec.tierPx }, normal: { raw: s.normal, w: 2048, codec: 'uastc', linear: true, tierPx: spec.normalTierPx }, orm: { raw: s.orm, w: 2048, codec: 'etc1s', linear: true, tierPx: spec.ormTierPx } };
        mean = 0; for (let i = 0; i < s.albedo.length; i += 3) mean += srgbToLin(s.albedo[i] / 255) * 0.2126 + srgbToLin(s.albedo[i + 1] / 255) * 0.7152 + srgbToLin(s.albedo[i + 2] / 255) * 0.0722;
        mean /= s.albedo.length / 3;
        if (process.env.ENV_DEBUG_PNG) writeFileSync(path.join(tmp, 'shingle_debug.png'), await sharp(s.albedo, { raw: { width: 2048, height: 2048, channels: 3 } }).png().toBuffer());
      } else if (id === 'window') {
        const w = makeWindows(2048, m.procedural.cells, m.procedural.seed);
        maps = { base: { raw: w.albedo, w: 2048, codec: 'etc1s', linear: false, tierPx: spec.tierPx }, normal: { raw: w.normal, w: 2048, codec: 'uastc', linear: true, tierPx: spec.normalTierPx }, orm: { raw: w.orm, w: 2048, codec: 'etc1s', linear: true, tierPx: spec.ormTierPx }, emissive: { raw: w.emi, w: 2048, codec: 'etc1s', linear: false, tierPx: spec.ormTierPx } };
        mean = 0.5;
      } else throw new Error(`material ${id}: no source and no procedural generator`);
      const entry = { title: m.title, source: m.source, procedural: !m.source, tileM: m.tileM, mode: m.mode, meanAlbedoLinear: +mean.toFixed(4), normalScale: m.normalScale, defaultTint: m.tint ?? null, suggestedFactor: m.factor ?? null, maps: {} };
      for (const [slot, mp] of Object.entries(maps)) {
        entry.maps[slot] = {};
        for (const tier of TIERS) {
          const px = mp.tierPx[tier];
          const bytes = await encode(mp.raw, mp.w, px, mp.codec, mp.linear, `${id}_${slot}`, tier);
          entry.maps[slot][tier] = { px, bytes, codec: mp.codec };
        }
      }
      report.materials[id] = entry;
      log(`  ${id}: ` + Object.entries(entry.maps).map(([s, t]) => `${s} ${TIERS.map((x) => `${(t[x].bytes / 1024).toFixed(0)}KB`).join('/')}`).join(', '));
    }
  } catch (err) { fail(k, err); throw err; } finally { rmSync(tmp, { recursive: true, force: true }); }
  const failures = TIERS.filter((t) => report.bytesPerTier[t] > budget.maxDownloadBytes[t]).map((t) => `tier ${t}: ${report.bytesPerTier[t]} bytes > ${budget.maxDownloadBytes[t]}`);
  report.budget = budget.maxDownloadBytes; report.ok = failures.length === 0; report.failures = failures;
  const reportFile = path.join(OUT, 'env-materials.json');
  writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`);
  outputs.push(reportFile);
  log(`  library per tier: ${TIERS.map((t) => `${t} ${(report.bytesPerTier[t] / 1048576).toFixed(2)} MB (cap ${(budget.maxDownloadBytes[t] / 1048576).toFixed(1)})`).join(', ')}`);
  if (failures.length) { for (const f of failures) log(`  OVER BUDGET: ${f}`); fail(k, failures.join('; ')); throw new Error('env texture budget failure'); }
  const desc = {};
  for (const f of outputs) desc[rel(f)] = await describeOutput(f);
  done(k, hash, { outputs: desc, info: { bytesPerTier: report.bytesPerTier } });
  log('51_env_textures: OK');
}
main().catch((e) => { console.error(`[pipeline] 51_env_textures FAILED: ${e.stack || e}`); process.exit(1); });
