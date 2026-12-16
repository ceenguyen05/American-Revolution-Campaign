// 71_fabric_textures.mjs: the shared fabric library (specs/fabrics.json) as tiled KTX2 tiers.
//
// For each fabric: the CC0 scan (Poly Haven 2K diffuse, OpenGL normal, ARM) from assets-src/raw/polyhaven/
// becomes
//   <fabric>_basecolor.ktx2  neutral detail albedo (desaturated, mean luminance normalized, contrast set),
//                            so the outfit's tint (baseColorFactor) gives the colour; ETC1S, sRGB
//   <fabric>_normal.ktx2     normal map (OpenGL convention, as glTF); UASTC + zstd, linear
//   <fabric>_orm.ktx2        R occlusion, G roughness (remapped to the fabric's range), B metal = 0; ETC1S
// in out/shared/fabric/tex/{512,1k,2k}/ (tiling textures need fewer texels than unique ones, so the tiers
// are tierPx: 256 / 512 / 1024 px). Writes out/shared/fabric/fabric.json (tile size, mean albedo for the
// tint compensation, normal scale, sheen, bytes per tier) and fails when over budgets.json -> fabric.
//
// Usage: node assets-src/pipelines/71_fabric_textures.mjs

import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ASSETS_SRC, RAW_DIR, SPECS_DIR, describeOutput, log, markDone, readJson, rel } from './common/state.mjs';
import { findKtx, loadGltfSdk } from './common/tools.mjs';

const STEP = '71_fabric_textures';
const TIERS = ['512', '1k', '2k'];

function ktxArgs(codec, linear, mipsWrap) {
  const args = ['create', '--format', `R8G8B8_${linear ? 'UNORM' : 'SRGB'}`, '--assign-tf', linear ? 'linear' : 'srgb', '--generate-mipmap'];
  if (mipsWrap) args.push('--mipmap-wrap', 'wrap');
  if (codec === 'uastc') args.push('--encode', 'uastc', '--uastc-quality', '2', '--uastc-rdo', '--uastc-rdo-l', '2.0', '--zstd', '18');
  else args.push('--encode', 'basis-lz', '--clevel', '2', '--qlevel', linear ? '224' : '200');
  return args;
}

const srgbToLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const linToSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

/** Neutral detail albedo: grey from luminance (saturation keeps some colour), contrast about the mean,
 * mean luminance (sRGB) moved to cfg.meanLuminance. Returns { png, meanLinear }. */
async function neutralAlbedo(sharp, file, cfg) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const n = info.width * info.height;
  const lum = new Float32Array(n);
  let mean = 0;
  for (let i = 0; i < n; i++) {
    const r = data[i * 3] / 255, g = data[i * 3 + 1] / 255, b = data[i * 3 + 2] / 255;
    lum[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    mean += lum[i];
  }
  mean /= n;
  const sat = cfg.saturation ?? 0, contrast = cfg.contrast ?? 1, target = cfg.meanLuminance ?? 0.8;
  const out = Buffer.alloc(n * 3);
  let meanLin = 0;
  for (let i = 0; i < n; i++) {
    const l = Math.min(1, Math.max(0, target + (lum[i] - mean) * contrast));
    for (let k = 0; k < 3; k++) {
      const c = data[i * 3 + k] / 255;
      const v = Math.min(1, Math.max(0, l + (c - lum[i]) * sat));
      out[i * 3 + k] = Math.round(v * 255);
    }
    meanLin += srgbToLin(l);
  }
  const png = await sharp(out, { raw: { width: info.width, height: info.height, channels: 3 } }).png().toBuffer();
  return { png, meanLinear: meanLin / n, sourceMeanSrgb: mean };
}

async function ormMap(sharp, file, cfg) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const n = info.width * info.height;
  const out = Buffer.alloc(n * 3);
  const lo = cfg.min ?? 0, hi = cfg.max ?? 1, scale = cfg.scale ?? 1;
  for (let i = 0; i < n; i++) {
    out[i * 3] = data[i * 3];
    const r = Math.min(1, Math.max(0, (data[i * 3 + 1] / 255) * scale));
    out[i * 3 + 1] = Math.round((lo + (hi - lo) * r) * 255);
    out[i * 3 + 2] = 0;
  }
  return sharp(out, { raw: { width: info.width, height: info.height, channels: 3 } }).png().toBuffer();
}

async function main() {
  const spec = readJson(path.join(SPECS_DIR, 'fabrics.json'));
  const budgets = readJson(path.join(SPECS_DIR, 'budgets.json'));
  const budget = budgets.fabric;
  if (!budget) throw new Error('budgets.json has no "fabric" section');
  const ktx = findKtx();
  if (!ktx) throw new Error('ktx (KTX-Software) not found; fabric textures are KTX2 only');
  const sdk = await loadGltfSdk();
  const { sharp } = sdk;
  const outDir = path.join(ASSETS_SRC, 'out', 'shared', 'fabric');
  rmSync(path.join(outDir, 'tex'), { recursive: true, force: true });
  const tmp = path.join(os.tmpdir(), `artpipe-fabric-${process.pid}`);
  mkdirSync(tmp, { recursive: true });
  const report = { version: spec.version, tierPx: spec.tierPx, fabrics: {}, bytesPerTier: Object.fromEntries(TIERS.map((t) => [t, 0])) };
  const outputs = [];
  try {
    for (const [id, f] of Object.entries(spec.fabrics)) {
      if (f.procedural) continue; // built by its own step (71b_tartan_texture.mjs)
      const src = (m) => path.join(RAW_DIR, 'polyhaven', f.source, `${f.source}_${m}_2k.jpg`);
      const albedo = await neutralAlbedo(sharp, src('diff'), f.albedo ?? {});
      const maps = {
        basecolor: { png: albedo.png, codec: 'etc1s', linear: false },
        normal: { png: await sharp(src('nor_gl')).removeAlpha().png().toBuffer(), codec: 'uastc', linear: true },
        orm: { png: await ormMap(sharp, src('arm'), f.roughness ?? {}), codec: 'etc1s', linear: true },
      };
      const entry = { title: f.title, source: f.source, tileCm: f.tileCm, meanAlbedoLinear: +albedo.meanLinear.toFixed(4), normalScale: f.normalScale, sheen: f.sheen ?? null, maps: {} };
      for (const [slot, m] of Object.entries(maps)) {
        entry.maps[slot] = {};
        for (const tier of TIERS) {
          const px = Math.round(spec.tierPx[tier] * (slot === 'orm' ? (spec.ormScale ?? 0.5) : 1));
          const png = path.join(tmp, `${id}_${slot}_${tier}.png`);
          writeFileSync(png, await sharp(m.png).resize({ width: px, height: px, fit: 'fill', kernel: 'lanczos3' }).png({ compressionLevel: 1 }).toBuffer());
          const file = path.join(outDir, 'tex', tier, `${id}_${slot}.ktx2`);
          mkdirSync(path.dirname(file), { recursive: true });
          const r = spawnSync(ktx.path, [...ktxArgs(m.codec, m.linear, true), png, file], { encoding: 'utf8', windowsHide: true });
          if (r.status !== 0) throw new Error(`ktx create failed for ${id} ${slot} ${tier}: ${r.stderr || r.stdout}`);
          const bytes = readFileSync(file).length;
          entry.maps[slot][tier] = { px, bytes, codec: m.codec };
          report.bytesPerTier[tier] += bytes;
          outputs.push(file);
        }
      }
      report.fabrics[id] = entry;
      log(`  ${id} (${f.source}): ` + Object.entries(entry.maps).map(([s, t]) => `${s} ${TIERS.map((x) => `${t[x].px}px ${(t[x].bytes / 1024).toFixed(0)}KB`).join('/')}`).join(', ') + `; mean albedo ${entry.meanAlbedoLinear}`);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  const failures = [];
  for (const t of TIERS) if (report.bytesPerTier[t] > budget.maxDownloadBytes[t]) failures.push(`tier ${t}: ${report.bytesPerTier[t]} bytes > ${budget.maxDownloadBytes[t]}`);
  report.budget = budget.maxDownloadBytes;
  report.ok = failures.length === 0;
  report.failures = failures;
  const reportFile = path.join(outDir, 'fabric.json');
  writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`);
  outputs.push(reportFile);
  log(`  fabric library per tier: ${TIERS.map((t) => `${t} ${(report.bytesPerTier[t] / 1024).toFixed(0)} KB (cap ${(budget.maxDownloadBytes[t] / 1024).toFixed(0)})`).join(', ')}`);
  if (failures.length) {
    for (const f of failures) log(`  OVER BUDGET: ${f}`);
    throw new Error(`${failures.length} fabric budget failure(s)`);
  }
  const stepKey = process.env.PIPELINE_STEP_KEY;
  const stepHash = process.env.PIPELINE_INPUTS_HASH;
  if (stepKey && stepHash) {
    const desc = {};
    for (const f of outputs) desc[rel(f)] = await describeOutput(f);
    markDone(stepKey, stepHash, { outputs: desc, info: { bytesPerTier: report.bytesPerTier } });
  }
  log(`${STEP}: OK (${Object.keys(report.fabrics).length} fabrics)`);
}

main().catch((err) => {
  console.error(`[pipeline] ${STEP} FAILED: ${err.stack || err}`);
  process.exit(1);
});
