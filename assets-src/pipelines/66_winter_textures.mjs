// 66_winter_textures.mjs: procedural winter ground materials (own work, seeded, no third-party data) as tiled KTX2 tiers.
//   snow       fresh and wind-packed snow with blue hollows and a few trampled grey patches (snow ground, drifts, snow roofs)
//   river_ice  grey-blue river ice with fine cracks, pressure ridges and a snow dusting (ice floes, the frozen shore edge)
// Same recipe and tier sizes as 51_env_textures.mjs (base ETC1S sRGB, normal UASTC, ORM ETC1S). Output goes to
//   out/shared/env-winter/tex/{512,1k,2k}/<mat>_{base,normal,orm}.ktx2 and out/shared/env-winter/winter-materials.json
// (not an asset key of any pack; the set build copies the files it uses into its own library, like the ART-17 leaf cards).
// State key env:winter-textures. Usage: node assets-src/pipelines/66_winter_textures.mjs [--force]
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ASSETS_SRC, SPECS_DIR, describeOutput, entryIsFresh, inputsHash, log, readJson, rel } from './common/state.mjs';
import { findKtx, loadGltfSdk } from './common/tools.mjs';
import { begin, done, fail, getEntry, key } from './common/env_state.mjs';

const TIERS = ['512', '1k', '2k'];
const OUT = path.join(ASSETS_SRC, 'out', 'shared', 'env-winter');
const CACHE = path.join(ASSETS_SRC, 'work', 'env', 'ktxcache');
const N = 1024; // source resolution; the 2k tier is a mild upscale, which suits soft snow and ice
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const srgbToLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Tileable value noise on a period-`p` lattice, bilinear with smoothstep; returns f(x, y) for x, y in [0, 1). */
function lattice(seed, p) {
  const r = mulberry(seed), g = new Float32Array(p * p);
  for (let i = 0; i < g.length; i++) g[i] = r();
  return (x, y) => {
    const fx = x * p, fy = y * p, ix = Math.floor(fx), iy = Math.floor(fy);
    const tx = fx - ix, ty = fy - iy, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const a = g[(iy % p) * p + (ix % p)], b = g[(iy % p) * p + ((ix + 1) % p)], c = g[((iy + 1) % p) * p + (ix % p)], d = g[((iy + 1) % p) * p + ((ix + 1) % p)];
    return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
  };
}
function fbm(seed, base, oct) {
  const fs = []; for (let o = 0; o < oct; o++) fs.push(lattice(seed + o * 101, base * 2 ** o));
  let norm = 0; for (let o = 0; o < oct; o++) norm += 0.5 ** o;
  return (x, y) => { let s = 0; for (let o = 0; o < oct; o++) s += fs[o](x, y) * 0.5 ** o; return s / norm; };
}
/** Tileable Worley noise, grid g: returns [F1, F2] in tile units (0..1 of the cell). */
function worley(seed, g) {
  const r = mulberry(seed), pts = [];
  for (let i = 0; i < g * g; i++) pts.push([r(), r()]);
  return (x, y) => {
    const cx = Math.floor(x * g), cy = Math.floor(y * g);
    let f1 = 9, f2 = 9;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const gx = cx + dx, gy = cy + dy, p = pts[(((gy % g) + g) % g) * g + (((gx % g) + g) % g)];
      const d = Math.hypot(gx + p[0] - x * g, gy + p[1] - y * g);
      if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
    }
    return [f1, f2];
  };
}
function normalFromHeight(H, strength) {
  const out = Buffer.alloc(N * N * 3);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const xm = (x + N - 1) % N, xp = (x + 1) % N, ym = (y + N - 1) % N, yp = (y + 1) % N;
    const dx = (H[y * N + xp] - H[y * N + xm]) * 0.5 * strength;
    const dup = -(H[yp * N + x] - H[ym * N + x]) * 0.5 * strength;
    const l = Math.hypot(dx, dup, 1), o = (y * N + x) * 3;
    out[o] = Math.round((-dx / l * 0.5 + 0.5) * 255); out[o + 1] = Math.round((-dup / l * 0.5 + 0.5) * 255); out[o + 2] = Math.round((1 / l * 0.5 + 0.5) * 255);
  }
  return out;
}
const mix = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

function makeSnow(seed) {
  const big = fbm(seed, 3, 5), mid = fbm(seed + 7, 9, 4), fine = fbm(seed + 13, 48, 2), warp = fbm(seed + 19, 4, 3), patch = fbm(seed + 23, 5, 4);
  const albedo = Buffer.alloc(N * N * 3), orm = Buffer.alloc(N * N * 3), H = new Float32Array(N * N);
  const hi = [0.90, 0.92, 0.96], lo = [0.74, 0.80, 0.90], dirt = [0.62, 0.61, 0.60];
  let meanLin = 0;
  const rnd = mulberry(seed + 31);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N;
    const w = warp(u, v) * 0.35;
    const ripple = 0.5 + 0.5 * Math.sin((u * 6 + v * 2 + w) * 2 * Math.PI); // wind-packed ridges, long and shallow
    const h = big(u, v) * 0.5 + mid(u, v) * 0.22 + ripple * 0.06 + fine(u, v) * 0.045;
    const i = y * N + x;
    H[i] = h;
    const hollow = smooth(0.38, 0.62, 1 - h * 1.15);
    let c = lerp3(hi, lo, hollow * 0.7);
    const tr = smooth(0.66, 0.78, patch(u, v)) * 0.32; // a few trampled grey patches
    c = lerp3(c, dirt, tr);
    const sp = rnd() < 0.0012 ? 0.06 : 0; // ice-crystal glints
    const k = 0.97 + (fine(u, v) - 0.5) * 0.08 + sp;
    for (let ch = 0; ch < 3; ch++) albedo[i * 3 + ch] = Math.round(clamp(c[ch] * k) * 255);
    meanLin += srgbToLin(c[0] * k) * 0.2126 + srgbToLin(c[1] * k) * 0.7152 + srgbToLin(c[2] * k) * 0.0722;
    orm[i * 3] = Math.round(clamp(0.82 + 0.18 * smooth(0.2, 0.8, h)) * 255);
    orm[i * 3 + 1] = Math.round(clamp(0.74 + 0.14 * (1 - hollow) - 0.06 * sp * 10) * 255);
    orm[i * 3 + 2] = 0;
  }
  return { albedo, orm, normal: normalFromHeight(H, 2.4), meanLinear: meanLin / (N * N) };
}

function makeRiverIce(seed) {
  const big = fbm(seed, 3, 4), mid = fbm(seed + 5, 10, 4), fine = fbm(seed + 11, 40, 2), warp = fbm(seed + 17, 3, 3), dust = fbm(seed + 23, 6, 4);
  const crackA = worley(seed + 29, 5), crackB = worley(seed + 31, 11);
  const albedo = Buffer.alloc(N * N * 3), orm = Buffer.alloc(N * N * 3), H = new Float32Array(N * N);
  const clear = [0.40, 0.50, 0.57], milky = [0.66, 0.73, 0.78], snow = [0.88, 0.90, 0.94];
  let meanLin = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N;
    const wu = (u + (warp(u, v) - 0.5) * 0.08 + 1) % 1, wv = (v + (warp(v, u) - 0.5) * 0.08 + 1) % 1;
    const [a1, a2] = crackA(wu, wv), [b1, b2] = crackB(wu, wv);
    const ridge = 1 - smooth(0, 0.07, a2 - a1); // pressure ridges: broad plate edges
    const crack = (1 - smooth(0, 0.035, b2 - b1)) * smooth(0.25, 0.6, mid(u, v)); // fine hairline cracks, only in places
    const cloud = smooth(0.35, 0.7, big(u, v) * 0.7 + mid(u, v) * 0.3); // milky, bubbled ice
    const sn = smooth(0.52, 0.66, dust(u, v)) * 0.85 + ridge * 0.35; // snow dusting, heavier along the ridges
    const i = y * N + x;
    H[i] = big(u, v) * 0.15 + ridge * 0.45 + fine(u, v) * 0.03 - crack * 0.18 + sn * 0.06;
    let c = lerp3(clear, milky, cloud * 0.8);
    c = lerp3(c, [c[0] * 0.55, c[1] * 0.62, c[2] * 0.7], crack * 0.8);
    c = lerp3(c, snow, clamp(sn));
    const k = 0.96 + (fine(u, v) - 0.5) * 0.1;
    for (let ch = 0; ch < 3; ch++) albedo[i * 3 + ch] = Math.round(clamp(c[ch] * k) * 255);
    meanLin += srgbToLin(c[0] * k) * 0.2126 + srgbToLin(c[1] * k) * 0.7152 + srgbToLin(c[2] * k) * 0.0722;
    orm[i * 3] = Math.round(clamp(1 - crack * 0.5) * 255);
    orm[i * 3 + 1] = Math.round(clamp(mix(0.32, 0.8, clamp(sn + cloud * 0.25))) * 255);
    orm[i * 3 + 2] = 0;
  }
  return { albedo, orm, normal: normalFromHeight(H, 4.0), meanLinear: meanLin / (N * N) };
}

/**
 * ART-28: brush (fascine and gabion bundles of cut brushwood): long straight twigs laid side by side along u, each lane its own grey-brown,
 * round in section, with a slow wobble, broken ends where a lane stops and starts, dark gaps between lanes and a few darker knots. Tileable in u and v.
 * (Not winter: it lives in this generator because it is the same recipe, a procedural tiled material in out/shared/env-winter.)
 */
function makeBrush(seed) {
  const LANES = 56;
  const wob = fbm(seed, 3, 3), brk = fbm(seed + 5, 14, 3), tone = fbm(seed + 9, 6, 4), fine = fbm(seed + 13, 64, 2), knot = fbm(seed + 17, 22, 2);
  const rnd = mulberry(seed + 21);
  const lane = Array.from({ length: LANES }, () => ({ h: rnd(), s: 0.7 + rnd() * 0.5, off: rnd() }));
  const albedo = Buffer.alloc(N * N * 3), orm = Buffer.alloc(N * N * 3), H = new Float32Array(N * N);
  const pal = [[0.36, 0.27, 0.18], [0.30, 0.23, 0.16], [0.42, 0.33, 0.23], [0.27, 0.22, 0.17], [0.47, 0.39, 0.29]];
  let meanLin = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N;
    const vv = v * LANES + (wob(u, v) - 0.5) * 1.6; // lanes drift a little along their length
    const li = Math.floor(vv), fr = vv - li;
    const L = lane[((li % LANES) + LANES) % LANES];
    const round = Math.sqrt(Math.max(0, 1 - ((fr - 0.5) * 2) ** 2)); // twig section
    const gap = 1 - smooth(0.0, 0.2, round);
    const broken = smooth(0.62, 0.68, brk((u + L.off) % 1, ((li % LANES) + LANES) % LANES / LANES)); // lane ends
    const base = pal[Math.floor(L.h * pal.length) % pal.length];
    const k0 = 0.8 + 0.4 * tone(u, v) + (fine(u, v) - 0.5) * 0.25;
    const kn = smooth(0.7, 0.8, knot(u, v)) * 0.35;
    let c = [base[0] * k0 * (0.75 + 0.25 * round) * (1 - kn), base[1] * k0 * (0.75 + 0.25 * round) * (1 - kn), base[2] * k0 * (0.75 + 0.25 * round) * (1 - kn)];
    const dark = clamp(gap * 0.85 + broken * 0.5);
    c = lerp3(c, [0.07, 0.055, 0.045], dark);
    const i = y * N + x;
    H[i] = round * 0.7 * (1 - broken * 0.4) + fine(u, v) * 0.05;
    for (let ch = 0; ch < 3; ch++) albedo[i * 3 + ch] = Math.round(clamp(c[ch]) * 255);
    meanLin += srgbToLin(c[0]) * 0.2126 + srgbToLin(c[1]) * 0.7152 + srgbToLin(c[2]) * 0.0722;
    orm[i * 3] = Math.round(clamp(1 - dark * 0.8) * 255);
    orm[i * 3 + 1] = Math.round(clamp(0.82 + 0.12 * fine(u, v)) * 255);
    orm[i * 3 + 2] = 0;
  }
  return { albedo, orm, normal: normalFromHeight(H, 3.2), meanLinear: meanLin / (N * N) };
}

function ktxArgs(codec, linear) {
  const args = ['create', '--format', `R8G8B8_${linear ? 'UNORM' : 'SRGB'}`, '--assign-tf', linear ? 'linear' : 'srgb', '--generate-mipmap', '--mipmap-wrap', 'wrap'];
  if (codec === 'uastc') args.push('--encode', 'uastc', '--uastc-quality', '2', '--uastc-rdo', '--uastc-rdo-l', '2.0', '--zstd', '18');
  else args.push('--encode', 'basis-lz', '--clevel', '2', '--qlevel', linear ? '224' : '200');
  return args;
}

async function main() {
  const spec = readJson(path.join(SPECS_DIR, 'env', 'winter.json'));
  const matSpec = readJson(path.join(SPECS_DIR, 'env', 'materials.json')); // tier pixel sizes shared with the library
  const ktx = findKtx();
  if (!ktx) throw new Error('ktx (KTX-Software) not found; environment textures are KTX2 only');
  const { sharp } = await loadGltfSdk();
  const self = new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
  const hash = await inputsHash([path.join(SPECS_DIR, 'env', 'winter.json'), path.join(SPECS_DIR, 'env', 'materials.json'), self], {});
  const k = key('winter-textures');
  if (!process.argv.includes('--force') && (await entryIsFresh(getEntry(k), hash))) { log('66_winter_textures: fresh'); return; }
  begin(k, hash);
  rmSync(path.join(OUT, 'tex'), { recursive: true, force: true });
  const tmp = path.join(os.tmpdir(), `artpipe-winter-${process.pid}`);
  mkdirSync(tmp, { recursive: true });
  const report = { version: 1, note: 'Procedural winter materials (own work). Same format as env-materials.json.', materials: {}, bytesPerTier: Object.fromEntries(TIERS.map((t) => [t, 0])) };
  const outputs = [];
  const encode = async (raw, px, codec, linear, name, tier) => {
    const png = path.join(tmp, `${name}_${tier}.png`);
    writeFileSync(png, await sharp(raw, { raw: { width: N, height: N, channels: 3 } }).resize({ width: px, height: px, fit: 'fill', kernel: 'lanczos3' }).png({ compressionLevel: 1 }).toBuffer());
    const file = path.join(OUT, 'tex', tier, `${name}.ktx2`);
    mkdirSync(path.dirname(file), { recursive: true });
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
      const t = id === 'snow' ? makeSnow(m.seed) : id === 'brush' ? makeBrush(m.seed) : makeRiverIce(m.seed);
      const maps = { base: { raw: t.albedo, codec: 'etc1s', linear: false, tierPx: matSpec.tierPx }, normal: { raw: t.normal, codec: 'uastc', linear: true, tierPx: matSpec.normalTierPx }, orm: { raw: t.orm, codec: 'etc1s', linear: true, tierPx: matSpec.ormTierPx } };
      const entry = { title: m.title, source: null, procedural: true, tileM: m.tileM, mode: 'natural', meanAlbedoLinear: +t.meanLinear.toFixed(4), normalScale: m.normalScale, defaultTint: null, suggestedFactor: null, maps: {} };
      for (const [slot, mp] of Object.entries(maps)) {
        entry.maps[slot] = {};
        for (const tier of TIERS) entry.maps[slot][tier] = { px: mp.tierPx[tier], bytes: await encode(mp.raw, mp.tierPx[tier], mp.codec, mp.linear, `${id}_${slot}`, tier), codec: mp.codec };
      }
      report.materials[id] = entry;
      log(`  ${id}: ` + Object.entries(entry.maps).map(([s, tt]) => `${s} ${TIERS.map((x) => `${(tt[x].bytes / 1024).toFixed(0)}KB`).join('/')}`).join(', '));
    }
  } catch (err) { fail(k, err); throw err; } finally { rmSync(tmp, { recursive: true, force: true }); }
  const reportFile = path.join(OUT, 'winter-materials.json');
  writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`);
  outputs.push(reportFile);
  const desc = {};
  for (const f of outputs) desc[rel(f)] = await describeOutput(f);
  done(k, hash, { outputs: desc, info: { bytesPerTier: report.bytesPerTier } });
  log(`66_winter_textures: OK (${TIERS.map((t) => `${t} ${(report.bytesPerTier[t] / 1048576).toFixed(2)} MB`).join(', ')})`);
}
main().catch((e) => { console.error(`[pipeline] 66_winter_textures FAILED: ${e.stack || e}`); process.exit(1); });
