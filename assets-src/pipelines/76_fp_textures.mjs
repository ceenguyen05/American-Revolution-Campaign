// 76_fp_textures.mjs: procedural gun-furniture textures for the first-person long arms (ART-09).
//
// Walnut stock (grain runs along u, like the stock UVs from gungen.py: u = along the gun, v = round it), blued
// iron and brass. All generated here from periodic value noise (no scans, nothing third-party), as tiling
// KTX2 maps in out/fp/guns/tex/{512,1k,2k}/ :
//   gun_<m>_basecolor.ktx2  sRGB, ETC1S      gun_<m>_normal.ktx2  linear, UASTC + zstd
//   gun_<m>_orm.ktx2        R occlusion, G roughness, B metal; linear, ETC1S (half resolution)
// Tile sizes match gungen.py (WOOD_TILE 0.4 m, METAL_TILE 0.3 m). Writes out/fp/guns/gun-textures.json.
//
//   node assets-src/pipelines/76_fp_textures.mjs [--force]
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ASSETS_SRC, describeOutput, inputsHash, log, rel, entryIsFresh } from './common/state.mjs';
import { begin, done, fail, getEntry, key } from './common/fp_state.mjs';
import { findKtx, loadGltfSdk } from './common/tools.mjs';

const STEP = '76_fp_textures';
const TIERS = ['512', '1k', '2k'];
const OUT = path.join(ASSETS_SRC, 'out', 'fp', 'guns');
const SRC_PX = 1024; // generated size; tiers resample from it (2k = 2048 for the walnut)
const TIER_PX = { wood: { 512: 512, '1k': 1024, '2k': 2048 }, iron: { 512: 256, '1k': 512, '2k': 1024 }, brass: { 512: 256, '1k': 512, '2k': 1024 } };

// ---------- periodic value noise ----------
function hash2(ix, iy, seed) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return ((h >>> 0) % 100000) / 100000;
}
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
/** Value noise periodic in x with period px and in y with period py (integers). */
function vnoise(x, y, px, py, seed) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = fade(x - x0), fy = fade(y - y0);
  const ix0 = ((x0 % px) + px) % px, iy0 = ((y0 % py) + py) % py;
  const ix1 = (ix0 + 1) % px, iy1 = (iy0 + 1) % py;
  const a = hash2(ix0, iy0, seed), b = hash2(ix1, iy0, seed), c = hash2(ix0, iy1, seed), d = hash2(ix1, iy1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
/** fbm of periodic noise on the unit square with base frequency (fx, fy) cells; returns 0..1. */
function fbm(u, v, fx, fy, oct, seed) {
  let s = 0, amp = 0.5, norm = 0;
  for (let o = 0; o < oct; o++) {
    const k = 2 ** o;
    s += amp * vnoise(u * fx * k, v * fy * k, fx * k, fy * k, seed + o * 17);
    norm += amp;
    amp *= 0.5;
  }
  return s / norm;
}
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const mix = (a, b, t) => a + (b - a) * t;
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

/** Walnut: rings across the grain, fine streaks along it, dark pores. u along the grain (image x), v across (image y). */
function walnut(n) {
  const col = new Uint8Array(n * n * 3), h = new Float32Array(n * n), rough = new Float32Array(n * n), ao = new Float32Array(n * n);
  const dark = hex('#2a170c'), mid = hex('#5a3a1f'), light = hex('#7d5530');
  for (let j = 0; j < n; j++) {
    const v = j / n;
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const warp = fbm(u, v, 2, 6, 3, 3) - 0.5;
      const rings = 0.5 + 0.5 * Math.sin(2 * Math.PI * (v * 9 + 2.6 * warp));
      const ringSharp = rings ** 1.7;
      const streak = fbm(u, v, 4, 96, 4, 11);
      const fine = fbm(u, v, 8, 220, 2, 29);
      const pore = clamp01((fine - 0.62) * 5.5) * clamp01(streak * 1.3 - 0.25);
      const t = clamp01(0.18 + 0.42 * ringSharp + 0.34 * (streak - 0.5) + 0.12 * (warp + 0.5));
      const c = t < 0.5 ? dark.map((d, k) => mix(d, mid[k], t * 2)) : mid.map((m, k) => mix(m, light[k], (t - 0.5) * 2));
      const p = j * n + i;
      for (let k = 0; k < 3; k++) col[p * 3 + k] = Math.round(c[k] * (1 - 0.45 * pore));
      h[p] = 0.45 * ringSharp + 0.3 * streak - 0.5 * pore;
      rough[p] = clamp01(0.36 + 0.14 * (1 - t) + 0.12 * pore + 0.05 * (fine - 0.5));
      ao[p] = 1 - 0.55 * pore;
    }
  }
  return { col, h, rough, ao, metal: 0, normalStrength: 2.2 };
}

/** Blued/browned iron: dark, slightly mottled, with fine brushing along the grain direction. */
function iron(n) {
  const col = new Uint8Array(n * n * 3), h = new Float32Array(n * n), rough = new Float32Array(n * n), ao = new Float32Array(n * n);
  const a = hex('#26272b'), b = hex('#3b3b3e'), rust = hex('#4a3a2f');
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const u = i / n, v = j / n;
      const mott = fbm(u, v, 3, 3, 4, 41);
      const brush = fbm(u, v, 2, 120, 2, 53);
      const pit = clamp01((fbm(u, v, 24, 24, 2, 67) - 0.68) * 5);
      const t = clamp01(mott * 0.8 + 0.1 * brush);
      const p = j * n + i;
      for (let k = 0; k < 3; k++) {
        const base = mix(a[k], b[k], t);
        col[p * 3 + k] = Math.round(mix(base, rust[k], 0.35 * pit * mott));
      }
      h[p] = 0.2 * brush - 0.5 * pit;
      rough[p] = clamp01(0.5 + 0.18 * (mott - 0.5) + 0.25 * pit + 0.08 * (brush - 0.5));
      ao[p] = 1 - 0.3 * pit;
    }
  }
  return { col, h, rough, ao, metal: 1, normalStrength: 1.2 };
}

/** Brass: warm gold, light brushing and slight tarnish patches. */
function brass(n) {
  const col = new Uint8Array(n * n * 3), h = new Float32Array(n * n), rough = new Float32Array(n * n), ao = new Float32Array(n * n);
  const a = hex('#a98234'), b = hex('#c9a455'), tar = hex('#6e5527');
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const u = i / n, v = j / n;
      const mott = fbm(u, v, 3, 3, 4, 71);
      const brush = fbm(u, v, 2, 140, 2, 83);
      const tarnish = clamp01((fbm(u, v, 5, 5, 3, 97) - 0.55) * 3);
      const p = j * n + i;
      for (let k = 0; k < 3; k++) col[p * 3 + k] = Math.round(mix(mix(a[k], b[k], mott), tar[k], 0.5 * tarnish));
      h[p] = 0.25 * brush;
      rough[p] = clamp01(0.3 + 0.12 * mott + 0.2 * tarnish + 0.05 * (brush - 0.5));
      ao[p] = 1;
    }
  }
  return { col, h, rough, ao, metal: 1, normalStrength: 0.8 };
}

/** Tangent-space normal (OpenGL, +Y up in the image sense of the height gradient) from a height field, wrapping. */
function normalFromHeight(h, n, strength) {
  const out = new Uint8Array(n * n * 3);
  const at = (x, y) => h[((y + n) % n) * n + ((x + n) % n)];
  const s = strength * (n / 512);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * s;
      const dy = (at(x, y + 1) - at(x, y - 1)) * s;
      const l = Math.hypot(dx, dy, 1);
      const p = (y * n + x) * 3;
      out[p] = Math.round((-dx / l * 0.5 + 0.5) * 255);
      out[p + 1] = Math.round((dy / l * 0.5 + 0.5) * 255); // glTF/OpenGL: green up, image y runs down
      out[p + 2] = Math.round((1 / l * 0.5 + 0.5) * 255);
    }
  }
  return out;
}

function ktxArgs(codec, linear) {
  const args = ['create', '--format', `R8G8B8_${linear ? 'UNORM' : 'SRGB'}`, '--assign-tf', linear ? 'linear' : 'srgb', '--generate-mipmap', '--mipmap-wrap', 'wrap'];
  if (codec === 'uastc') args.push('--encode', 'uastc', '--uastc-quality', '2', '--uastc-rdo', '--uastc-rdo-l', '2.0', '--zstd', '18');
  else args.push('--encode', 'basis-lz', '--clevel', '2', '--qlevel', linear ? '224' : '200');
  return args;
}

const MATERIALS = { wood: { make: walnut, px: (t) => TIER_PX.wood[t], srcPx: 2048 }, iron: { make: iron, srcPx: SRC_PX }, brass: { make: brass, srcPx: SRC_PX } };

async function main() {
  const force = process.argv.includes('--force');
  const k = key('textures');
  const hash = await inputsHash([fileURLToPath(import.meta.url)], { tiers: TIER_PX });
  const reportFile = path.join(OUT, 'gun-textures.json');
  if (!force && (await entryIsFresh(getEntry(k), hash))) { log(`${STEP}: fresh`); return; }
  begin(k, hash);
  const ktx = findKtx();
  if (!ktx) { fail(k, 'ktx not found'); throw new Error('ktx (KTX-Software) not found; gun textures are KTX2 only'); }
  const { sharp } = await loadGltfSdk();
  rmSync(path.join(OUT, 'tex'), { recursive: true, force: true });
  const tmp = path.join(os.tmpdir(), `artpipe-fp-${process.pid}`);
  mkdirSync(tmp, { recursive: true });
  const report = { version: 1, tileM: { wood: 0.4, iron: 0.3, brass: 0.3 }, maps: {}, bytesPerTier: Object.fromEntries(TIERS.map((t) => [t, 0])) };
  const outputs = [];
  try {
    for (const [id, m] of Object.entries(MATERIALS)) {
      const n = m.srcPx;
      const g = m.make(n);
      const maps = {
        basecolor: { raw: Buffer.from(g.col), codec: 'etc1s', linear: false },
        normal: { raw: Buffer.from(normalFromHeight(g.h, n, g.normalStrength)), codec: 'uastc', linear: true },
        orm: (() => {
          const o = Buffer.alloc(n * n * 3);
          for (let p = 0; p < n * n; p++) { o[p * 3] = Math.round(g.ao[p] * 255); o[p * 3 + 1] = Math.round(g.rough[p] * 255); o[p * 3 + 2] = g.metal ? 255 : 0; }
          return { raw: o, codec: 'etc1s', linear: true };
        })(),
      };
      report.maps[id] = {};
      for (const [slot, mp] of Object.entries(maps)) {
        report.maps[id][slot] = {};
        for (const tier of TIERS) {
          const px = Math.round(TIER_PX[id][tier] * (slot === 'orm' ? 0.5 : 1));
          const png = path.join(tmp, `gun_${id}_${slot}_${tier}.png`);
          writeFileSync(png, await sharp(mp.raw, { raw: { width: n, height: n, channels: 3 } }).resize({ width: px, height: px, fit: 'fill', kernel: 'lanczos3' }).png({ compressionLevel: 1 }).toBuffer());
          const file = path.join(OUT, 'tex', tier, `gun_${id}_${slot}.ktx2`);
          mkdirSync(path.dirname(file), { recursive: true });
          const r = spawnSync(ktx.path, [...ktxArgs(mp.codec, mp.linear), png, file], { encoding: 'utf8', windowsHide: true });
          if (r.status !== 0) { fail(k, `ktx create failed for ${id} ${slot} ${tier}`); throw new Error(`ktx create failed for ${id} ${slot} ${tier}: ${r.stderr || r.stdout}`); }
          const bytes = readFileSync(file).length;
          report.maps[id][slot][tier] = { px, bytes, codec: mp.codec };
          report.bytesPerTier[tier] += bytes;
          outputs.push(file);
        }
      }
      log(`  gun_${id}: ` + Object.entries(report.maps[id]).map(([s, t]) => `${s} ${TIERS.map((x) => `${t[x].px}px ${(t[x].bytes / 1024).toFixed(0)}KB`).join('/')}`).join(', '));
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`);
  outputs.push(reportFile);
  const desc = {};
  for (const f of outputs) desc[rel(f)] = await describeOutput(f);
  done(k, hash, { outputs: desc, info: { bytesPerTier: report.bytesPerTier } });
  log(`${STEP}: OK (bytes per tier ${TIERS.map((t) => `${t} ${(report.bytesPerTier[t] / 1024).toFixed(0)} KB`).join(', ')})`);
}

main().catch((err) => {
  console.error(`[pipeline] ${STEP} FAILED: ${err.stack || err}`);
  process.exit(1);
});
