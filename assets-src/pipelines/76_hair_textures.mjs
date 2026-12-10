// 76_hair_textures.mjs: procedural hair maps shared by every pool head (ART-15). Own work, nothing third-party.
//
//   node assets-src/pipelines/76_hair_textures.mjs [--force]
//
// Two tiling maps, light grey (mean about 0.75 linear, so even powdered hair is reachable) so the head glb's baseColorFactor sets the hair colour (the mean linear albedo goes in hair.json,
// the way 72 does for fabric): `strands` (combed locks and fine strands running along v; alpha 0.6..1 so the shell's rim
// alpha, which fades with vertex colour, breaks into ragged strand ends at the 0.5 cut) and `coily` (tight curl tufts,
// dark gaps between them). Each has a basecolor (RGBA, sRGB, UASTC) and a normal (UASTC) map at 512 / 1k / 2k
// (256 / 512 / 1024 px) in out/shared/hair/tex/<tier>/ and out/shared/hair/hair.json.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ASSETS_SRC, describeOutput, entryIsFresh, inputsHash, log, rel } from './common/state.mjs';
import { begin, done, fail, getEntry } from './common/hair_state.mjs';
import { findKtx, loadGltfSdk } from './common/tools.mjs';

const STEP = '76_hair_textures';
const TIERS = ['512', '1k', '2k'];
const TIER_PX = { 512: 256, '1k': 512, '2k': 1024 };
const OUT = path.join(ASSETS_SRC, 'out', 'shared', 'hair');
const N = 1024;

function hash2(ix, iy, seed) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return ((h >>> 0) % 100000) / 100000;
}
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
function vnoise(x, y, px, py, seed) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = fade(x - x0), fy = fade(y - y0);
  const ix0 = ((x0 % px) + px) % px, iy0 = ((y0 % py) + py) % py;
  const ix1 = (ix0 + 1) % px, iy1 = (iy0 + 1) % py;
  const a = hash2(ix0, iy0, seed), b = hash2(ix1, iy0, seed), c = hash2(ix0, iy1, seed), d = hash2(ix1, iy1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const lin = (c) => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };

/** Tile where strands run along v (image y). Returns RGBA bytes, height field, mean linear albedo. */
function strands(n) {
  const rgba = new Uint8Array(n * n * 4), h = new Float32Array(n * n);
  let sum = 0;
  const LOCKS = 14, FINE = 96;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const u = i / n, v = j / n;
      // locks: broad bands across u that drift slowly along v
      const lock = vnoise(u * LOCKS + 3 * Math.sin(v * 6.283 * 2) * 0.15, v * 2, LOCKS, 2, 11);
      // fine strands: per-column random values, slowly varying along v
      const fc = Math.floor(u * FINE);
      const fr = hash2(fc, 0, 5);
      const fv = vnoise(fc * 0.37 + 100, v * 6, 4096, 6, 7);
      const fine = 0.5 * fr + 0.5 * fv;
      // a thin dark line between neighbouring strands
      const frac = u * FINE - fc;
      const edge = Math.min(frac, 1 - frac);
      const groove = 1 - 0.55 * clamp01(1 - edge / 0.18);
      // sheen band that streaks along the strands: a fixed brighter lock pattern
      const sheen = vnoise(u * 5, v * 1.2, 5, 1, 23);
      let g = 0.5 + 0.42 * (lock - 0.5) * 2 * 0.6 + 0.3 * (fine - 0.5) + 0.1 * (sheen - 0.5);
      g = clamp01(g) * (0.78 + 0.22 * groove);
      const a = clamp01(0.58 + 0.42 * (0.6 * fine + 0.4 * groove) + 0.12 * (lock - 0.5));
      const p = j * n + i;
      const val = Math.round(255 * Math.min(1, g * 1.45 + 0.36));
      rgba[p * 4] = rgba[p * 4 + 1] = rgba[p * 4 + 2] = val;
      rgba[p * 4 + 3] = Math.round(255 * a);
      h[p] = 0.6 * (fine - 0.5) + 0.8 * (groove - 0.8) + 0.25 * (lock - 0.5);
      sum += lin(val);
    }
  }
  return { rgba, h, mean: sum / (n * n), normalStrength: 2.2 };
}

/** Tight curl tufts: Worley cells with dark creases, periodic. */
function coily(n) {
  const rgba = new Uint8Array(n * n * 4), h = new Float32Array(n * n);
  const CELLS = 44;
  const pts = [];
  for (let cy = 0; cy < CELLS; cy++) for (let cx = 0; cx < CELLS; cx++) pts.push([cx + hash2(cx, cy, 31), cy + hash2(cx, cy, 37), hash2(cx, cy, 41)]);
  let sum = 0;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = (i / n) * CELLS, y = (j / n) * CELLS;
      const cx0 = Math.floor(x), cy0 = Math.floor(y);
      let f1 = 9, f2 = 9, tone = 0.5;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const cx = cx0 + dx, cy = cy0 + dy;
          const q = pts[(((cy % CELLS) + CELLS) % CELLS) * CELLS + (((cx % CELLS) + CELLS) % CELLS)];
          const px = cx + (q[0] - Math.floor(q[0])), py = cy + (q[1] - Math.floor(q[1]));
          const d = Math.hypot(x - px, y - py);
          if (d < f1) { f2 = f1; f1 = d; tone = q[2]; } else if (d < f2) f2 = d;
        }
      }
      const crease = clamp01((f2 - f1) / 0.35);
      const dome = clamp01(1 - f1 / 0.8);
      const wob = vnoise(x * 3.1, y * 3.1, CELLS * 3, CELLS * 3, 13);
      let g = (0.32 + 0.5 * dome + 0.18 * (tone - 0.5)) * (0.35 + 0.65 * crease) + 0.08 * (wob - 0.5);
      g = clamp01(g);
      const p = j * n + i;
      const val = Math.round(255 * Math.min(1, g * 1.35 + 0.34));
      rgba[p * 4] = rgba[p * 4 + 1] = rgba[p * 4 + 2] = val;
      rgba[p * 4 + 3] = Math.round(255 * clamp01(0.62 + 0.38 * crease + 0.1 * (wob - 0.5)));
      h[p] = 0.9 * dome * crease + 0.3 * (wob - 0.5);
      sum += lin(val);
    }
  }
  return { rgba, h, mean: sum / (n * n), normalStrength: 3.0 };
}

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
      out[p + 1] = Math.round((dy / l * 0.5 + 0.5) * 255);
      out[p + 2] = Math.round((1 / l * 0.5 + 0.5) * 255);
    }
  }
  return out;
}

function ktxArgs(format, linear) {
  return ['create', '--format', format, '--assign-tf', linear ? 'linear' : 'srgb', '--generate-mipmap', '--mipmap-wrap', 'wrap',
    '--encode', 'uastc', '--uastc-quality', '2', '--uastc-rdo', '--uastc-rdo-l', '2.0', '--zstd', '18'];
}

async function main() {
  const force = process.argv.includes('--force');
  const k = 'texture';
  const hash = await inputsHash([fileURLToPath(import.meta.url)], { tiers: TIER_PX, N });
  if (!force && (await entryIsFresh(getEntry(`art15:${k}`), hash))) { log(`${STEP}: fresh`); return; }
  begin(`art15:${k}`, hash);
  const ktx = findKtx();
  if (!ktx) { fail(`art15:${k}`, 'ktx not found'); throw new Error('ktx (KTX-Software) not found'); }
  const { sharp } = await loadGltfSdk();
  rmSync(path.join(OUT, 'tex'), { recursive: true, force: true });
  const tmp = path.join(os.tmpdir(), `artpipe-hair-${process.pid}`);
  mkdirSync(tmp, { recursive: true });
  const report = { version: 1, formatNote: 'tiling maps; set baseColorFactor = hexLinear / meanAlbedoLinear', maps: {}, bytesPerTier: Object.fromEntries(TIERS.map((t) => [t, 0])) };
  const outputs = [];
  try {
    for (const [id, make] of [['strands', strands], ['coily', coily]]) {
      const g = make(N);
      const normal = normalFromHeight(g.h, N, g.normalStrength);
      report.maps[id] = { meanAlbedoLinear: Math.round(g.mean * 1e5) / 1e5, bytes: {} };
      for (const [slot, raw, ch, fmt, linear] of [['basecolor', g.rgba, 4, 'R8G8B8A8_SRGB', false], ['normal', normal, 3, 'R8G8B8_UNORM', true]]) {
        report.maps[id].bytes[slot] = {};
        for (const tier of TIERS) {
          const px = TIER_PX[tier];
          const png = path.join(tmp, `hair_${id}_${slot}_${tier}.png`);
          writeFileSync(png, await sharp(Buffer.from(raw), { raw: { width: N, height: N, channels: ch } }).resize({ width: px, height: px, fit: 'fill', kernel: 'lanczos3' }).png({ compressionLevel: 1 }).toBuffer());
          const file = path.join(OUT, 'tex', tier, `hair_${id}_${slot}.ktx2`);
          mkdirSync(path.dirname(file), { recursive: true });
          const r = spawnSync(ktx.path, [...ktxArgs(fmt, linear), png, file], { encoding: 'utf8', windowsHide: true });
          if (r.status !== 0) { fail(`art15:${k}`, 'ktx create failed'); throw new Error(`ktx create failed ${id} ${slot} ${tier}: ${r.stderr || r.stdout}`); }
          const bytes = readFileSync(file).length;
          report.maps[id].bytes[slot][tier] = { px, bytes };
          report.bytesPerTier[tier] += bytes;
          outputs.push(file);
        }
      }
      log(`  hair_${id}: mean albedo ${report.maps[id].meanAlbedoLinear}`);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  const reportFile = path.join(OUT, 'hair.json');
  writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`);
  outputs.push(reportFile);
  const desc = {};
  for (const f of outputs) desc[rel(f)] = await describeOutput(f);
  done(`art15:${k}`, hash, { outputs: desc, info: { bytesPerTier: report.bytesPerTier } });
  log(`${STEP}: OK (bytes per tier ${TIERS.map((t) => `${t} ${(report.bytesPerTier[t] / 1024).toFixed(0)} KB`).join(', ')})`);
}

main().catch((err) => { console.error(`[pipeline] ${STEP} FAILED: ${err.stack || err}`); process.exit(1); });
