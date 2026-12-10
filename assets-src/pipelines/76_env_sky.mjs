// 76_env_sky.mjs: ART-12 skies and colour grade (specs/env/skies.json) -> out/shared/sky/
//   lut/<mood>.ktx2            32^3 colour-grade strip per mood (RGBA8 uncompressed + zstd; 1024 x 32, x = blue*32 + red, y = green)
//   starfield.json             star catalogue (2400 stars as 6-byte base64 records inside skies.json; the engine draws THREE.Points)
//   tex/<tier>/milkyway.ktx2   faint Milky Way band (equirect haze), additive
//   tex/<tier>/moon.ktx2       moon sprite atlas (2 cells: waning gibbous 88 and 86 percent lit), additive, glow ring in the sprite
//   tex/<tier>/clouds.ktx2     tileable cloud coverage (fbm) for the day moods
//   skies.json                 the spec as the engine reads it
//   preview/<mood>_lut.png     lossless LUT strips for tools/check_env2.mjs (never packed)
// All procedural (own work): no HDR, no third-party sky. Tier sizes follow ADR 0007 (512 / 1k / 2k). State key art12:sky.
// Usage: node assets-src/pipelines/76_env_sky.mjs [--force]
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ASSETS_SRC, SPECS_DIR, describeOutput, entryIsFresh, inputsHash, log, readJson, rel } from './common/state.mjs';
import { findKtx, loadGltfSdk } from './common/tools.mjs';
import { begin, done, fail, getEntry, key } from './common/art12_state.mjs';
import { lutStrip } from './common/grade.mjs';
import { TIERS } from './common/art12_lib.mjs';

const OUT = path.join(ASSETS_SRC, 'out', 'shared', 'sky');
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lin2srgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function hash3(x, y, z, seed) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 2147483647) + Math.imul(seed, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const fade = (t) => t * t * (3 - 2 * t);
function vnoise3(x, y, z, seed) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = fade(x - xi), yf = fade(y - yi), zf = fade(z - zi);
  const l = (a, b, t) => a + (b - a) * t;
  const c = (dx, dy, dz) => hash3(xi + dx, yi + dy, zi + dz, seed);
  return l(l(l(c(0, 0, 0), c(1, 0, 0), xf), l(c(0, 1, 0), c(1, 1, 0), xf), yf), l(l(c(0, 0, 1), c(1, 0, 1), xf), l(c(0, 1, 1), c(1, 1, 1), xf), yf), zf);
}
const fbm3 = (x, y, z, seed, oct = 5) => { let s = 0, a = 0.5, f = 1; for (let i = 0; i < oct; i++) { s += a * vnoise3(x * f, y * f, z * f, seed + i * 31); a *= 0.5; f *= 2.03; } return s; };

// periodic 2D fbm (tileable): value noise on a wrapped lattice
function tileNoise(x, y, period, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = fade(x - xi), yf = fade(y - yi);
  const h = (a, b) => hash3(((a % period) + period) % period, ((b % period) + period) % period, 7, seed);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(h(xi, yi), h(xi + 1, yi), xf), l(h(xi, yi + 1), h(xi + 1, yi + 1), xf), yf);
}
function tileFbm(u, v, base, seed, oct = 6) {
  let s = 0, a = 0.5, f = base, norm = 0;
  for (let i = 0; i < oct; i++) { s += a * tileNoise(u * f, v * f, f, seed + i * 17); norm += a; a *= 0.52; f *= 2; }
  return s / norm;
}

// ---------- stars (equirect, linear light) ----------
function makeMilkyWay(W, H, seed) {
  const rnd = rng(seed);
  const img = new Float32Array(W * H * 3);
  // Milky Way: a band around a great circle, noisy, with a dust lane; deliberately faint
  const pole = [Math.sin(1.05) * Math.cos(2.2), Math.cos(1.05), Math.sin(1.05) * Math.sin(2.2)];
  for (let y = 0; y < H; y++) {
    const lat = (0.5 - (y + 0.5) / H) * Math.PI;
    for (let x = 0; x < W; x++) {
      const lon = ((x + 0.5) / W) * Math.PI * 2;
      const v = [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)];
      const d = Math.abs(v[0] * pole[0] + v[1] * pole[1] + v[2] * pole[2]);
      const n = fbm3(v[0] * 3.2 + 9, v[1] * 3.2, v[2] * 3.2, 5, 5);
      const dust = fbm3(v[0] * 6.5, v[1] * 6.5 + 3, v[2] * 6.5, 9, 4);
      const band = Math.exp(-((d / 0.13) ** 2)) * (0.15 + 1.3 * n * n) * (1 - 0.6 * clamp((dust - 0.5) * 3.0 + 0.5, 0, 1) * Math.exp(-((d / 0.07) ** 2)));
      const k = 0.05 * band;
      const o = (y * W + x) * 3;
      img[o] = k * 0.82; img[o + 1] = k * 0.9; img[o + 2] = k * 1.08;
    }
  }
  const out = Buffer.alloc(W * H * 3);
  for (let i = 0; i < out.length; i++) out[i] = Math.round(lin2srgb(clamp(img[i])) * 255);
  return out;
}

function makeStarfield(count, seed) {
  const rnd = rng(seed);
  const buf = Buffer.alloc(count * 6);
  for (let i = 0; i < count; i++) {
    const az = rnd() * 360, el = Math.asin(2 * rnd() - 1) * 180 / Math.PI;
    const mag = Math.round(255 * clamp(0.06 + 0.94 * Math.pow(rnd(), 9), 0, 1));
    const t = rnd(), tint = t < 0.18 ? 0 : t < 0.4 ? 2 : 1;
    buf.writeUInt16LE(Math.round(az / 360 * 65535), i * 6); buf.writeInt16LE(Math.round(el / 90 * 32767), i * 6 + 2); buf.writeUInt8(mag, i * 6 + 4); buf.writeUInt8(tint, i * 6 + 5);
  }
  return buf;
}

// ---------- moon sprite atlas ----------
function makeMoon(N, phases) {
  const W = N * phases.length, out = Buffer.alloc(W * N * 3);
  phases.forEach((ph, ci) => {
    const alpha = Math.acos(2 * ph.lit - 1);
    const L = [(ph.waning ? -1 : 1) * Math.sin(alpha), 0.0, Math.cos(alpha)];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const nx = ((x + 0.5) / N - 0.5) * 4, ny = (0.5 - (y + 0.5) / N) * 4; // disc radius 1 is half the sprite
      const rho = Math.hypot(nx, ny);
      let v = 0;
      if (rho <= 1) {
        const nz = Math.sqrt(1 - rho * rho);
        const lam = clamp(nx * L[0] + ny * L[1] + nz * L[2]);
        // surface: maria (dark patches), crater pits, limb brightening is tiny on the real moon
        const mare = clamp((fbm3(nx * 2.4 + 4, ny * 2.4 + 1, nz * 2.4, 3, 5) - 0.46) * 4.5) * 0.34;
        const pits = Math.max(0, vnoise3(nx * 14, ny * 14, nz * 14, 11) - 0.8) * 0.9;
        const alb = clamp(0.82 - mare + pits * 0.4 + (fbm3(nx * 9, ny * 9, nz * 9, 8, 4) - 0.5) * 0.18);
        const earthshine = 0.025;
        v = alb * (Math.pow(lam, 0.55) * 0.97 + earthshine) * 1.15;
        v *= 1 - clamp((rho - 0.985) / 0.015) * 1; // soft rim
      }
      const glow = rho > 0.98 ? 0.2 * ph.lit * Math.exp(-(rho - 1) * 5.5) * (1 - clamp((rho - 2) / 0.001)) : 0;
      const o = (y * W + ci * N + x) * 3;
      const r = clamp(v * 1.0 + glow * 0.95), g = clamp(v * 0.97 + glow * 0.9), b = clamp(v * 0.9 + glow * 0.85);
      out[o] = Math.round(lin2srgb(r) * 255); out[o + 1] = Math.round(lin2srgb(g) * 255); out[o + 2] = Math.round(lin2srgb(b) * 255);
    }
  });
  return { raw: out, w: W, h: N };
}

// ---------- clouds (tileable) ----------
function makeClouds(N, seed) {
  const out = Buffer.alloc(N * N * 3);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N;
    const base = tileFbm(u, v, 4, seed, 6);
    const warp = tileFbm(u + 0.13, v + 0.37, 3, seed + 99, 4);
    const cov = clamp((base * 0.8 + warp * 0.35 - 0.2) * 1.25);
    const detail = tileFbm(u * 1.0, v * 1.0, 16, seed + 5, 3);
    const o = (y * N + x) * 3;
    out[o] = Math.round(cov * 255); out[o + 1] = Math.round(clamp(detail) * 255); out[o + 2] = 0;
  }
  return out;
}

async function main() {
  const force = process.argv.includes('--force');
  const specFile = path.join(SPECS_DIR, 'env', 'skies.json');
  const spec = readJson(specFile);
  const ktx = findKtx();
  if (!ktx) throw new Error('ktx (KTX-Software) not found');
  const self = new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
  const hash = await inputsHash([specFile, self, path.join(path.dirname(self), 'common', 'grade.mjs')], {});
  const k = key('sky');
  if (!force && (await entryIsFresh(getEntry(k), hash))) { log('76_env_sky: fresh'); return; }
  begin(k, hash);
  const sdk = await loadGltfSdk();
  const { sharp } = sdk;
  const tmp = path.join(os.tmpdir(), `artpipe-sky-${process.pid}`);
  mkdirSync(tmp, { recursive: true });
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(path.join(OUT, 'lut'), { recursive: true });
  mkdirSync(path.join(OUT, 'preview'), { recursive: true });
  const outputs = [];
  const bytes = { base: 0, tiers: Object.fromEntries(TIERS.map((t) => [t, 0])) };
  const ktxCreate = (png, file, args) => {
    mkdirSync(path.dirname(file), { recursive: true });
    const r = spawnSync(ktx.path, ['create', ...args, png, file], { encoding: 'utf8', windowsHide: true });
    if (r.status !== 0) throw new Error(`ktx create ${path.basename(file)}: ${r.stderr || r.stdout}`);
    outputs.push(file);
    return readFileSync(file).length;
  };
  try {
    // LUT strips
    const size = spec.lut.size;
    const lutFiles = {};
    for (const [name, mood] of Object.entries(spec.moods)) {
      const buf = lutStrip(mood.grade, size);
      const png = path.join(OUT, 'preview', `${name}_lut.png`);
      await sharp(buf, { raw: { width: size * size, height: size, channels: 4 } }).png({ compressionLevel: 9 }).toFile(png);
      const f = path.join(OUT, 'lut', `${name}.ktx2`);
      const b = ktxCreate(png, f, ['--format', 'R8G8B8A8_UNORM', '--assign-tf', 'linear', '--zstd', '19']);
      bytes.base += b; lutFiles[name] = { path: `lut/${name}.ktx2`, bytes: b };
    }
    // identity strip (for the engine's "no grade" and the checks)
    const idn = { gain: [1, 1, 1], tint: [1, 1, 1], lift: [0, 0, 0], gamma: 1, saturation: 1, shadowTint: [0, 0, 0], blackLift: 0 };
    await sharp(lutStrip(idn, size), { raw: { width: size * size, height: size, channels: 4 } }).png().toFile(path.join(OUT, 'preview', 'identity_lut.png'));
    // textures per tier
    const tex = {};
    const enc = async (name, raw, w, h, tier, codecArgs, linear) => {
      const png = path.join(tmp, `${name}_${tier}.png`);
      await sharp(raw, { raw: { width: w, height: h, channels: 3 } }).png({ compressionLevel: 1 }).toFile(png);
      const f = path.join(OUT, 'tex', tier, `${name}.ktx2`);
      const b = ktxCreate(png, f, ['--format', `R8G8B8_${linear ? 'UNORM' : 'SRGB'}`, '--assign-tf', linear ? 'linear' : 'srgb', '--generate-mipmap', ...codecArgs]);
      bytes.tiers[tier] += b; (tex[name] ??= {})[tier] = { w, h, bytes: b };
    };
    const uastc = ['--encode', 'uastc', '--uastc-quality', '2', '--uastc-rdo', '--uastc-rdo-l', '1.5', '--zstd', '18'];
    const etc1s = (q) => ['--encode', 'basis-lz', '--clevel', '2', '--qlevel', String(q)];
    const phases = Object.entries(spec.textures.moon.phases).map(([id, v]) => ({ id, ...v }));
    for (const tier of TIERS) {
      const [sw, sh] = spec.textures.milkyway.tierPx[tier];
      await enc('milkyway', makeMilkyWay(sw, sh, spec.textures.milkyway.seed), sw, sh, tier, etc1s(200), false);
      const mn = spec.textures.moon.tierPx[tier];
      const m = makeMoon(mn, phases);
      await enc('moon', m.raw, m.w, m.h, tier, uastc, false);
      const cn = spec.textures.clouds.tierPx[tier];
      await enc('clouds', makeClouds(cn, spec.textures.clouds.seed), cn, cn, tier, etc1s(180), true);
      log(`  ${tier}: milkyway ${(tex.milkyway[tier].bytes / 1024).toFixed(0)} KB, moon ${(tex.moon[tier].bytes / 1024).toFixed(0)} KB, clouds ${(tex.clouds[tier].bytes / 1024).toFixed(0)} KB`);
      if (tier === '1k' && process.env.SKY_DEBUG_PNG) {
        await sharp(makeMilkyWay(sw, sh, spec.textures.milkyway.seed), { raw: { width: sw, height: sh, channels: 3 } }).png().toFile(path.join(OUT, 'preview', 'milkyway_1k.png'));
        await sharp(m.raw, { raw: { width: m.w, height: m.h, channels: 3 } }).png().toFile(path.join(OUT, 'preview', 'moon_1k.png'));
      }
    }
    const runtime = { ...spec };
    delete runtime.$comment; delete runtime['$comment-keyframes'];
    runtime.lutFiles = lutFiles;
    runtime.starfield = { ...spec.textures.starfield, records: makeStarfield(spec.textures.starfield.count, spec.textures.starfield.seed).toString('base64') };
    runtime.moonCells = phases.map((p, i) => ({ phase: p.id, cell: i, cols: phases.length }));
    runtime.lutLayout = { width: size * size, height: size, order: 'x = blue * size + red, y = green (top row green 0)', format: 'RGBA8 uncompressed, zstd', space: 'display-referred sRGB in and out' };
    const skyJson = path.join(OUT, 'skies.json');
    writeFileSync(skyJson, JSON.stringify(runtime));
    outputs.push(skyJson);
    bytes.base += readFileSync(skyJson).length;
    writeFileSync(path.join(OUT, 'preview', 'sky-sizes.json'), JSON.stringify({ bytes, tex }, null, 1));
    const desc = {};
    for (const f of outputs) desc[rel(f)] = await describeOutput(f);
    done(k, hash, { outputs: desc, info: { baseBytes: bytes.base, tierBytes: bytes.tiers } });
    log(`76_env_sky: OK, shared ${(bytes.base / 1024).toFixed(0)} KB (9 LUTs + skies.json), tiers ${TIERS.map((t) => `${t} ${(bytes.tiers[t] / 1024).toFixed(0)} KB`).join(', ')}`);
  } catch (err) { fail(k, err); throw err; } finally { rmSync(tmp, { recursive: true, force: true }); }
}
main().catch((e) => { console.error(`[pipeline] 76_env_sky FAILED: ${e.stack || e}`); process.exit(1); });
