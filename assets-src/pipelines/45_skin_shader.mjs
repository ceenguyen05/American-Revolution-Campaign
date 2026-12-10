// 45_skin_shader.mjs: shared skin-shader textures and runtime parameters.
//
// 1. Generates the tiling skin detail normal procedurally from specs/skin-shader.json (detailNormal):
//    a periodic height field of pores (jittered grid of small dimples), furrows (grooves along the
//    edges of a domain-warped periodic Voronoi diagram, two scales, broken into fading segments: the
//    rhombic skin-line pattern), fine grain and a soft undulation, seeded so every run is byte-identical. Normals are computed per tier from the
//    height field downsampled to that tier (glTF convention: +X right, +Y up in the image).
// 2. Encodes the detail normal (RGB normal + A cavity) and the mask from 40_skin_mask.py into KTX2
//    tiers (UASTC + zstd, linear; the detail normal gets wrap-around mipmaps).
// 3. Writes out/shared/skin/skin-shader.json: texture paths per tier, detail UV repeat (from the
//    measured face texel density and tileMm), per-preset shader settings, bytes per tier.
// Budget: specs/budgets.json -> skinShader (download and GPU bytes per tier); exits 1 when over.
//
// Usage: node assets-src/pipelines/45_skin_shader.mjs
// Output: assets-src/out/shared/skin/{skin-shader.json, tex/<tier>/skin_detail_normal.ktx2,
//         tex/<tier>/skin_mask.ktx2, preview/detail_normal.png, preview/detail_height.png}

import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ASSETS_SRC, SPECS_DIR, describeOutput, log, markDone, readJson, rel } from './common/state.mjs';
import { findKtx, loadGltfSdk } from './common/tools.mjs';

const STEP = '45_skin_shader';
const OUT = path.join(ASSETS_SRC, 'out', 'shared', 'skin');
const MASK_DIR = path.join(ASSETS_SRC, 'work', 'shared', 'skin');
const TIERS = ['512', '1k', '2k'];

// ---------- deterministic noise ----------

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const wrap = (i, n) => ((i % n) + n) % n;

/** Periodic value noise on an n x n lattice, sampled on a size x size grid (smoothstep interpolation). */
function valueNoise(size, n, rand) {
  const lat = Float32Array.from({ length: n * n }, () => rand() * 2 - 1);
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const fy = (y / size) * n;
    const y0 = Math.floor(fy);
    const ty = fy - y0;
    const sy = ty * ty * (3 - 2 * ty);
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * n;
      const x0 = Math.floor(fx);
      const tx = fx - x0;
      const sx = tx * tx * (3 - 2 * tx);
      const a = lat[wrap(y0, n) * n + wrap(x0, n)];
      const b = lat[wrap(y0, n) * n + wrap(x0 + 1, n)];
      const c = lat[wrap(y0 + 1, n) * n + wrap(x0, n)];
      const d = lat[wrap(y0 + 1, n) * n + wrap(x0 + 1, n)];
      out[y * size + x] = (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
    }
  }
  return out;
}

/** Distance (in pixels) to the nearest edge of a periodic Voronoi diagram with n x n jittered sites. */
function voronoiEdges(size, n, jitter, rand, warp = null) {
  const sites = Array.from({ length: n * n }, () => [rand() * jitter + (1 - jitter) / 2, rand() * jitter + (1 - jitter) / 2]);
  const cell = size / n;
  const out = new Float32Array(size * size);
  for (let yy = 0; yy < size; yy++) {
    for (let xx = 0; xx < size; xx++) {
      // Domain warp (periodic) bends the straight cell edges into the softer curves of skin lines.
      const i0 = yy * size + xx;
      const x = warp ? xx + warp[0][i0] : xx;
      const y = warp ? yy + warp[1][i0] : yy;
      const cx = Math.floor(x / cell);
      const cy = Math.floor(y / cell);
      let f1 = Infinity;
      let f2 = Infinity;
      let p1 = null;
      const cand = [];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const s = sites[wrap(cy + dy, n) * n + wrap(cx + dx, n)];
          const sx = (cx + dx + s[0]) * cell;
          const sy = (cy + dy + s[1]) * cell;
          const d = Math.hypot(sx - x - 0.5, sy - y - 0.5);
          cand.push([sx, sy, d]);
          if (d < f1) {
            f2 = f1;
            f1 = d;
            p1 = [sx, sy];
          } else if (d < f2) f2 = d;
        }
      }
      // Exact distance to the bisector between the nearest site and each other site; take the minimum.
      let e = Infinity;
      for (const [sx, sy, d] of cand) {
        if (d === f1) continue;
        const mx = (sx - p1[0]);
        const my = (sy - p1[1]);
        const len = Math.hypot(mx, my);
        if (len < 1e-6) continue;
        const px = x + 0.5 - (p1[0] + sx) / 2;
        const py = y + 0.5 - (p1[1] + sy) / 2;
        e = Math.min(e, Math.abs((px * mx + py * my) / len));
      }
      out[i0] = e;
    }
  }
  return out;
}

/**
 * Height field (arbitrary units, ~[-1, 0.3]) for the tile, periodic in both axes, and the cavity map
 * (1 = skin surface, 0 = the bottom of a full-depth pore; pores and furrows only, no undulation).
 */
export function skinHeight(cfg) {
  const size = cfg.workSize;
  const pxMm = cfg.tileMm / size;
  const rand = mulberry32(cfg.seed);
  const h = new Float32Array(size * size);

  // Furrows: grooves along Voronoi edges, depth modulated so the lines fade in and out.
  const fz = cfg.furrows;
  const furrowCavity = new Float32Array(size * size);
  for (const [cells, depth, widthMm] of [[fz.cells, fz.depth, fz.widthMm], [fz.fineCells, fz.fineDepth, fz.fineWidthMm ?? fz.widthMm]]) {
    if (!cells || !depth) continue;
    const amp = (fz.warp * size) / cells;
    const warp = [valueNoise(size, fz.warpCells, rand).map((v) => v * amp), valueNoise(size, fz.warpCells, rand).map((v) => v * amp)];
    const edges = voronoiEdges(size, cells, 0.9, rand, warp);
    // Segments fade in and out (value noise at about two cells per segment), as real skin lines do.
    const mod = valueNoise(size, Math.max(2, Math.round(cells * fz.breakup)), rand);
    const w = widthMm / pxMm;
    for (let i = 0; i < h.length; i++) {
      const g = Math.exp(-((edges[i] / w) ** 2));
      const fade = Math.min(1, Math.max(0, 0.55 + 0.9 * mod[i]));
      h[i] -= depth * g * fade;
      furrowCavity[i] += depth * g * fade;
    }
  }

  // Pores: one per jittered grid cell (some cells empty), gaussian dimple.
  const pz = cfg.pores;
  const cell = size / pz.cells;
  for (let cy = 0; cy < pz.cells; cy++) {
    for (let cx = 0; cx < pz.cells; cx++) {
      const keep = rand() < pz.keep;
      const ox = (cx + 0.5 + (rand() - 0.5) * pz.jitter) * cell;
      const oy = (cy + 0.5 + (rand() - 0.5) * pz.jitter) * cell;
      const r = (pz.radiusMm[0] + rand() * (pz.radiusMm[1] - pz.radiusMm[0])) / pxMm;
      const depth = pz.depth[0] + rand() * (pz.depth[1] - pz.depth[0]);
      if (!keep) continue;
      const reach = Math.ceil(r * 3);
      for (let dy = -reach; dy <= reach; dy++) {
        const py = Math.floor(oy) + dy;
        for (let dx = -reach; dx <= reach; dx++) {
          const px = Math.floor(ox) + dx;
          const d2 = ((px + 0.5 - ox) ** 2 + (py + 0.5 - oy) ** 2) / (r * r);
          const v = -depth * Math.exp(-2 * d2);
          h[wrap(py, size) * size + wrap(px, size)] += v;
        }
      }
    }
  }

  // Furrows count less than pores in the cavity map (dark lines read as cracks).
  const cw = fz.cavityWeight ?? 1;
  const cavity = Float32Array.from(h, (v, i) => Math.min(1, Math.max(0, 1 + v + (1 - cw) * furrowCavity[i])));
  // Undulation: soft periodic value noise; grain: fine value noise (micro relief between the lines).
  const un = valueNoise(size, cfg.undulation.cells, rand);
  const gr = valueNoise(size, cfg.grain.cells, rand);
  for (let i = 0; i < h.length; i++) h[i] += cfg.undulation.depth * un[i] + cfg.grain.depth * gr[i];
  return { height: h, cavity };
}

/** Box-downsample a periodic square field by an integer factor. */
function downsample(h, size, out) {
  if (out === size) return h;
  const f = size / out;
  if (!Number.isInteger(f)) throw new Error(`tier ${out} does not divide ${size}`);
  const r = new Float32Array(out * out);
  for (let y = 0; y < out; y++)
    for (let x = 0; x < out; x++) {
      let s = 0;
      for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) s += h[(y * f + j) * size + x * f + i];
      r[y * out + x] = s / (f * f);
    }
  return r;
}

/**
 * Tangent-space normal map from a periodic height field; rows top-down, +Y = image up. With a cavity
 * field the result is RGBA (A = cavity), otherwise RGB.
 */
function normalsFromHeight(h, size, tileMm, bumpMm, cavity = null) {
  const pxMm = tileMm / size;
  const k = bumpMm / (2 * pxMm);
  const ch = cavity ? 4 : 3;
  const rgb = Buffer.alloc(size * size * ch);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (h[y * size + wrap(x + 1, size)] - h[y * size + wrap(x - 1, size)]) * k;
      const dDown = (h[wrap(y + 1, size) * size + x] - h[wrap(y - 1, size) * size + x]) * k;
      let nx = -dx;
      let ny = dDown; // d/d(up) = -d/d(down)
      let nz = 1;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;
      const o = (y * size + x) * ch;
      rgb[o] = Math.round((nx * 0.5 + 0.5) * 255);
      rgb[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      rgb[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      if (cavity) rgb[o + 3] = Math.round(cavity[y * size + x] * 255);
    }
  return rgb;
}

// ---------- encoding ----------

function encodeKtx(ktx, png, out, { tiling, alpha }) {
  // No --normalize: it would overwrite the cavity alpha, and the shader renormalizes anyway (shorter
  // mip normals fade the detail with distance, which is what we want).
  const args = ['create', '--format', alpha ? 'R8G8B8A8_UNORM' : 'R8G8B8_UNORM', '--assign-tf', 'linear', '--generate-mipmap',
    '--mipmap-wrap', tiling ? 'wrap' : 'clamp',
    '--encode', 'uastc', '--uastc-quality', '2', '--uastc-rdo', '--uastc-rdo-l', '1.0', '--zstd', '18', png, out];
  const r = spawnSync(ktx.path, args, { encoding: 'utf8', windowsHide: true });
  if (r.status !== 0) throw new Error(`ktx create failed for ${path.basename(out)}: ${r.stderr || r.stdout}`);
  return readFileSync(out).length;
}

/** GPU bytes once transcoded (UASTC -> BC7 / ASTC 4x4 / ETC2: 1 byte per texel) with a full mip chain. */
const gpuBytes = (px) => Math.round((px * px * 4) / 3);

async function main() {
  const spec = readJson(path.join(SPECS_DIR, 'skin-shader.json'));
  const budgets = readJson(path.join(SPECS_DIR, 'budgets.json')).skinShader;
  if (!budgets) throw new Error('no skinShader block in budgets.json');
  const ktx = findKtx();
  if (!ktx) throw new Error('ktx (KTX-Software) not found; the skin textures need KTX2 (see README)');
  const { sharp } = await loadGltfSdk();
  const dn = spec.detailNormal;
  const maskInfo = readJson(path.join(MASK_DIR, 'skin_mask.json'));
  const maskPng = path.join(MASK_DIR, 'skin_mask.png');

  mkdirSync(path.join(OUT, 'preview'), { recursive: true });
  for (const t of TIERS) mkdirSync(path.join(OUT, 'tex', t), { recursive: true });
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'skin-shader-'));
  const outputs = [];
  const tierReport = {};
  try {
    const t0 = Date.now();
    const { height, cavity } = skinHeight(dn);
    log(`  detail height ${dn.workSize}px generated in ${((Date.now() - t0) / 1000).toFixed(1)} s`);

    // Review images: height (normalized) and the full-resolution normal tile.
    let lo = Infinity;
    let hi = -Infinity;
    for (const v of height) {
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    const hb = Buffer.from(Array.from(height, (v) => Math.round(((v - lo) / (hi - lo)) * 255)));
    const previewHeight = path.join(OUT, 'preview', 'detail_height.png');
    await sharp(hb, { raw: { width: dn.workSize, height: dn.workSize, channels: 1 } }).png().toFile(previewHeight);
    const previewNormal = path.join(OUT, 'preview', 'detail_normal.png');
    await sharp(normalsFromHeight(height, dn.workSize, dn.tileMm, dn.bumpMm), { raw: { width: dn.workSize, height: dn.workSize, channels: 3 } })
      .png()
      .toFile(previewNormal);
    outputs.push(previewHeight, previewNormal);

    for (const tier of TIERS) {
      const dpx = dn.tiers[tier];
      const rgba = normalsFromHeight(downsample(height, dn.workSize, dpx), dpx, dn.tileMm, dn.bumpMm, downsample(cavity, dn.workSize, dpx));
      const dPng = path.join(tmp, `detail_${dpx}.png`);
      await sharp(rgba, { raw: { width: dpx, height: dpx, channels: 4 } }).png({ compressionLevel: 1 }).toFile(dPng);
      const dOut = path.join(OUT, 'tex', tier, 'skin_detail_normal.ktx2');
      const dBytes = encodeKtx(ktx, dPng, dOut, { tiling: true, alpha: true });

      const mpx = spec.mask.tiers[tier];
      const mPng = path.join(tmp, `mask_${mpx}.png`);
      await sharp(maskPng).removeAlpha().resize({ width: mpx, height: mpx, fit: 'fill', kernel: 'lanczos3' }).png({ compressionLevel: 1 }).toFile(mPng);
      const mOut = path.join(OUT, 'tex', tier, 'skin_mask.ktx2');
      const mBytes = encodeKtx(ktx, mPng, mOut, { tiling: false, alpha: false });
      outputs.push(dOut, mOut);
      tierReport[tier] = {
        detailNormal: { px: dpx, bytes: dBytes, gpuBytes: gpuBytes(dpx) },
        mask: { px: mpx, bytes: mBytes, gpuBytes: gpuBytes(mpx) },
        downloadBytes: dBytes + mBytes,
        gpuBytes: gpuBytes(dpx) + gpuBytes(mpx),
      };
      log(`  tier ${tier}: detail ${dpx}px ${(dBytes / 1024).toFixed(0)} KB, mask ${mpx}px ${(mBytes / 1024).toFixed(0)} KB; GPU ${((gpuBytes(dpx) + gpuBytes(mpx)) / 1024).toFixed(0)} KB`);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }

  // Detail repeat: tiles per UV unit so one tile spans tileMm of facial skin.
  const uvRepeat = Math.round((maskInfo.density.faceMetresPerUv / (dn.tileMm / 1000)) * 100) / 100;
  const { shared, ...presetBlocks } = spec.presets;
  const presets = Object.fromEntries(Object.entries(presetBlocks).filter(([k]) => !k.startsWith('$')));
  const runtime = {
    $comment: 'Runtime parameters for the skin material (generated by 45_skin_shader.mjs from specs/skin-shader.json; do not edit). Textures are shared by every MPFB character; replace {tier} with the preset tex folder. Material code: assets-src/pipelines/runtime/skin-material.ts.',
    version: spec.version,
    textures: {
      detailNormal: 'tex/{tier}/skin_detail_normal.ktx2',
      detailChannels: { rgb: 'tangent-space normal (glTF convention)', a: 'cavity (1 = surface, 0 = pore bottom)' },
      mask: 'tex/{tier}/skin_mask.ktx2',
      maskChannels: { r: 'detail strength', g: 'thinness (subsurface tint)', b: 'closed-lid weight' },
      detailWrap: 'repeat',
      maskWrap: 'clamp',
      colorSpace: 'linear (NoColorSpace)',
    },
    uvRepeat,
    tileMm: dn.tileMm,
    faceMetresPerUv: maskInfo.density.faceMetresPerUv,
    presets,
    shared,
    tiers: tierReport,
  };

  // Budget.
  const failures = [];
  for (const tier of TIERS) {
    const r = tierReport[tier];
    if (r.downloadBytes > budgets.maxDownloadBytes[tier]) failures.push(`${tier} download ${r.downloadBytes} > ${budgets.maxDownloadBytes[tier]}`);
    if (r.gpuBytes > budgets.maxGpuBytes[tier]) failures.push(`${tier} GPU ${r.gpuBytes} > ${budgets.maxGpuBytes[tier]}`);
  }
  runtime.budget = { ok: failures.length === 0, failures, caps: budgets };
  const runtimeFile = path.join(OUT, 'skin-shader.json');
  writeFileSync(runtimeFile, `${JSON.stringify(runtime, null, 2)}\n`);
  outputs.push(runtimeFile);
  log(`  uvRepeat ${uvRepeat} (face ${maskInfo.density.faceMetresPerUv} m/UV, tile ${dn.tileMm} mm)`);
  if (failures.length) {
    for (const f of failures) log(`  OVER BUDGET: ${f}`);
    throw new Error(`skin shader textures over budget (${failures.length})`);
  }

  const stepKey = process.env.PIPELINE_STEP_KEY;
  const stepHash = process.env.PIPELINE_INPUTS_HASH;
  if (stepKey && stepHash) {
    const desc = {};
    for (const f of outputs) desc[rel(f)] = await describeOutput(f);
    markDone(stepKey, stepHash, { outputs: desc, info: { uvRepeat, tiers: tierReport } });
  }
  log(`${STEP}: OK`);
}

main().catch((err) => {
  log(`${STEP} FAILED: ${err.stack || err}`);
  process.exitCode = 1;
});
