// horse_textures.mjs: the five horse coat maps (bay, chestnut, black, grey, dun), procedural, own work.
// One atlas per coat, painted as a function of (y, z) in the horse's Blender space (the glb UVs are a side projection, see
// 34_horse_build.py uv_body and specs/horse.json coatUv): body colour, lighter belly, darker topline and (dun) dorsal stripe,
// points (legs below the knee and hock), hooves, muzzle, ear tips. The right edge holds two flat patches: the hair patch (mane
// and tail locks) and a white patch (the tack keeps its own vertex colours). Fine shading (umbra, muscle sheen, patchiness) is
// COLOR_0 in the glb (neutral grey), so the maps carry hue and pattern only.
// Output: out/horse/tex/{512,1k,2k}/coat_<name>.ktx2 (512 = 512x256, 1k and 2k = 1024x512: the coat has no detail finer than that,
// and the 2k tier counts against common's High ceiling). State key art10:horse:textures.
// Usage: node assets-src/pipelines/horse_textures.mjs [--force]
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { ASSETS_SRC, PIPELINES_DIR, SPECS_DIR, describeOutput, entryIsFresh, inputsHash, log, readJson, rel } from './common/state.mjs';
import { findKtx, loadGltfSdk } from './common/tools.mjs';
import { begin, done, fail, getEntry, key } from './common/art10_state.mjs';

const force = process.argv.includes('--force');
const OUT = path.join(ASSETS_SRC, 'out', 'horse');
const WORK = path.join(ASSETS_SRC, 'work', 'horse');
const CACHE = path.join(ASSETS_SRC, 'work', 'env', 'ktxcache');
const spec = readJson(path.join(SPECS_DIR, 'horse.json'));
const CU = spec.coatUv;
const TIERS = { '512': [512, 256], '1k': [1024, 512], '2k': [1024, 512] };
export const COATS = ['bay', 'chestnut', 'black', 'grey', 'dun'];

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sstep = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };
const mixc = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
const hash2 = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y, s) => vnoise(x, y, s) * 0.55 + vnoise(x * 2.1, y * 2.1, s + 7) * 0.3 + vnoise(x * 4.3, y * 4.3, s + 13) * 0.15;

// sRGB 0..255
const COAT = {
  bay: { body: [110, 63, 36], belly: [148, 100, 62], top: 0.88, points: [36, 29, 27], pointsFrom: 0.62, hoof: [60, 50, 44], muzzle: [74, 58, 48], ear: [52, 39, 31], hair: [31, 27, 26] },
  chestnut: { body: [122, 62, 30], belly: [146, 92, 52], top: 0.93, points: [110, 55, 27], pointsFrom: 0.62, hoof: [88, 68, 54], muzzle: [112, 68, 46], ear: [120, 64, 33], hair: [168, 106, 58] },
  black: { body: [38, 34, 33], belly: [56, 46, 40], top: 0.9, points: [34, 30, 29], pointsFrom: 0.62, hoof: [42, 36, 32], muzzle: [66, 52, 44], ear: [30, 27, 26], hair: [26, 23, 22] },
  grey: { body: [166, 164, 160], belly: [190, 188, 184], top: 0.94, points: [108, 104, 100], pointsFrom: 0.6, hoof: [74, 68, 63], muzzle: [98, 92, 88], ear: [112, 107, 102], hair: [192, 190, 186], dapple: 0.1 },
  dun: { body: [178, 140, 88], belly: [208, 178, 130], top: 0.93, points: [54, 41, 33], pointsFrom: 0.6, hoof: [62, 52, 44], muzzle: [90, 68, 52], ear: [76, 56, 42], hair: [50, 40, 33], stripe: [102, 74, 48] },
};

function makeBuild() {
  const b = readJson(path.join(WORK, 'horse.build.json'));
  const spineTop = b.spineTop ?? [];
  const topAt = (y) => {
    if (spineTop.length === 0) return 1.5;
    let best = spineTop[0], bd = 9;
    for (const p of spineTop) { const d = Math.abs(p[0] - y); if (d < bd) { bd = d; best = p; } }
    return best[1];
  };
  return { nose: b.nose ?? [0, 1.47, 1.43], topAt };
}

/** Renders one coat at w x h: Buffer RGB. */
function paintCoat(name, w, h, geo) {
  const c = COAT[name];
  const buf = Buffer.alloc(w * h * 3);
  const sc = w / 1024;
  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
    const u = (px + 0.5) / w, v = 1 - (py + 0.5) / h;
    let col;
    if (u > CU.uBlock + 0.005) col = v > 0.47 ? c.hair : [255, 255, 255];
    else {
      const y = CU.y0 + (u / CU.uBlock) * (CU.y1 - CU.y0), z = v * CU.z1;
      col = c.body;
      // belly and inner thigh lighter
      col = mixc(col, c.belly, sstep(1.0, 0.78, z) * 0.9);
      // darker topline
      const top = geo.topAt(y);
      col = mixc(col, col.map((k) => k * c.top), sstep(top - 0.22, top - 0.02, z) * sstep(-0.9, -0.5, y));
      if (c.stripe) col = mixc(col, c.stripe, sstep(top - 0.11, top - 0.05, z) * sstep(-0.85, -0.6, y) * sstep(1.15, 0.95, y));
      // points: legs below the knee and hock
      col = mixc(col, c.points, sstep(c.pointsFrom, c.pointsFrom - 0.14, z));
      col = mixc(col, c.hoof, sstep(0.105, 0.075, z));
      // muzzle and ear tips
      const dn = Math.hypot((y - geo.nose[1]) * 1.0, (z - geo.nose[2]) * 1.25);
      col = mixc(col, c.muzzle, sstep(0.19, 0.08, dn));
      col = mixc(col, c.ear, sstep(2.03, 2.08, z) * sstep(0.9, 1.05, y));
      // coat patchiness: very fine grain and large soft patches
      const gx = (px / sc), gy = (py / sc);
      const grain = (fbm(gx / 6, gy / 6, 3) - 0.5) * 0.07 + (fbm(gx / 60, gy / 40, 9) - 0.5) * 0.08;
      let k = 1 + grain;
      if (c.dapple) {
        const d = fbm(gx / 11, gy / 8, 21);
        k *= 1 - c.dapple * sstep(0.52, 0.66, d) + 0.05 * sstep(0.46, 0.4, d);
        k *= 1 - 0.1 * sstep(0.3, 0.9, 1 - z / 1.6) * 0; // belly stays clean grey
      }
      col = col.map((q) => q * k);
    }
    const o = (py * w + px) * 3;
    buf[o] = Math.round(clamp(col[0] / 255) * 255); buf[o + 1] = Math.round(clamp(col[1] / 255) * 255); buf[o + 2] = Math.round(clamp(col[2] / 255) * 255);
  }
  return buf;
}

async function main() {
  const k = key('horse', 'textures');
  const self = new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
  const buildJson = path.join(WORK, 'horse.build.json');
  const hash = await inputsHash([self, buildJson, path.join(SPECS_DIR, 'horse.json')], {});
  const files = [];
  for (const t of Object.keys(TIERS)) for (const n of COATS) files.push(path.join(OUT, 'tex', t, `coat_${n}.ktx2`));
  if (!force && (await entryIsFresh(getEntry(k), hash)) && files.every((f) => existsSync(f))) { log('  horse textures: fresh'); return; }
  begin(k, hash);
  const tmp = path.join(os.tmpdir(), `artpipe-horse-${process.pid}`);
  mkdirSync(tmp, { recursive: true });
  try {
    const ktx = findKtx();
    if (!ktx) throw new Error('ktx (KTX-Software) not found');
    const { sharp } = await loadGltfSdk();
    const geo = makeBuild();
    rmSync(path.join(OUT, 'tex'), { recursive: true, force: true });
    const bytes = {};
    const args = ['create', '--format', 'R8G8B8_SRGB', '--assign-tf', 'srgb', '--generate-mipmap', '--mipmap-wrap', 'clamp', '--encode', 'basis-lz', '--clevel', '2', '--qlevel', '200'];
    mkdirSync(path.join(OUT, 'preview'), { recursive: true });
    for (const name of COATS) {
      const master = paintCoat(name, 1024, 512, geo);
      writeFileSync(path.join(OUT, 'preview', `coat_${name}.png`), await sharp(master, { raw: { width: 1024, height: 512, channels: 3 } }).png().toBuffer());
      for (const [tier, [w, h]] of Object.entries(TIERS)) {
        const png = path.join(tmp, `coat_${name}_${tier}.png`);
        const buf = w === 1024 ? master : await sharp(master, { raw: { width: 1024, height: 512, channels: 3 } }).resize({ width: w, height: h, kernel: 'lanczos3' }).raw().toBuffer();
        writeFileSync(png, await sharp(buf, { raw: { width: w, height: h, channels: 3 } }).png({ compressionLevel: 1 }).toBuffer());
        const outFile = path.join(OUT, 'tex', tier, `coat_${name}.ktx2`);
        mkdirSync(path.dirname(outFile), { recursive: true });
        const ck = createHash('sha256').update(readFileSync(png)).update(JSON.stringify(args)).update(ktx.version ?? '').digest('hex').slice(0, 24);
        const cached = path.join(CACHE, `${ck}.ktx2`);
        if (existsSync(cached)) copyFileSync(cached, outFile);
        else {
          const r = spawnSync(ktx.path, [...args, png, outFile], { encoding: 'utf8', windowsHide: true });
          if (r.status !== 0) throw new Error(`ktx create failed for ${path.basename(outFile)}: ${r.stderr || r.stdout}`);
          mkdirSync(CACHE, { recursive: true });
          copyFileSync(outFile, cached);
        }
        bytes[`${name}@${tier}`] = readFileSync(outFile).length;
      }
    }
    const perTier = Object.fromEntries(Object.keys(TIERS).map((t) => [t, COATS.reduce((s, n) => s + bytes[`${n}@${t}`], 0)]));
    done(k, hash, { outputs: Object.fromEntries(await Promise.all(files.map(async (f) => [rel(f), await describeOutput(f)]))), info: perTier });
    log(`  horse textures: OK, bytes per tier ${Object.entries(perTier).map(([t, b]) => `${t} ${(b / 1024).toFixed(0)}KB`).join(', ')}`);
  } catch (err) { fail(k, err); throw err; } finally { rmSync(tmp, { recursive: true, force: true }); }
}
main().catch((e) => { console.error(`[pipeline] horse_textures FAILED: ${e.stack || e}`); process.exit(1); });
