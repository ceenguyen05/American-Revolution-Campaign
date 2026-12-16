// tools/art_audit_montage.mjs: composes existing check sheets (assets-src/out/**/three) into small JPG contact sheets under docs/qa/art-audit (read-only on assets).
// Usage: node assets-src/pipelines/tools/art_audit_montage.mjs
import { mkdirSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { ASSETS_SRC, REPO_ROOT, log } from '../common/state.mjs';
import { loadGltfSdk } from '../common/tools.mjs';
const { sharp } = await loadGltfSdk();
const OUT = path.join(REPO_ROOT, 'docs', 'qa', 'art-audit');
mkdirSync(OUT, { recursive: true });
const pools = path.join(ASSETS_SRC, 'out', 'pools', 'three');
const fp = path.join(ASSETS_SRC, 'out', 'fp', 'three');
async function jpg(src, name, w, crop) {
  let s = sharp(src); if (crop) s = s.extract(crop);
  await s.resize({ width: w }).jpeg({ quality: 78 }).toFile(path.join(OUT, name));
  log(`montage ${name}`);
}
async function stack(files, name, { cols, cell, w, crop, labelHeight = 0 }) {
  const comps = [];
  const cellW = Math.floor(w / cols);
  for (let i = 0; i < files.length; i++) {
    let s = sharp(files[i]); if (crop) s = s.extract(crop);
    const buf = await s.resize({ width: cellW }).toBuffer();
    comps.push({ input: buf, left: (i % cols) * cellW, top: Math.floor(i / cols) * cell });
  }
  const rows = Math.ceil(files.length / cols);
  await sharp({ create: { width: cellW * cols, height: rows * cell, channels: 3, background: '#2a2a2c' } }).composite(comps).jpeg({ quality: 78 }).toFile(path.join(OUT, name));
  log(`montage ${name}`);
}
await jpg(path.join(pools, 'faces.png'), 'chars-faces.jpg', 1800);
await jpg(path.join(pools, 'colorways.png'), 'chars-colorways.jpg', 1400);
await jpg(path.join(pools, 'g-concord.png'), 'chars-g-concord.jpg', 1800);
await jpg(path.join(pools, 'g-militia-line.png'), 'chars-g-militia-line.jpg', 1800);
await jpg(path.join(pools, 'lods.png'), 'chars-lods.jpg', 1200);
const crop = { left: 300, top: 150, width: 1200, height: 360 };
const has = (n) => path.join(pools, `cast-${n}.png`);
const A = ['redcoat-line-infantry', 'redcoat-grenadier', 'redcoat-officer', 'british-dragoon', 'continental-line', 'continental-dragoon', 'french-grenadier', 'highland-soldier'];
const B = ['civilian-boy', 'naval-watch', 'sailor', 'lenape-man', 'trade-cloth-man', 'haudenosaunee-trade-cloth', 'oneida-man', 'woman-with-army'];
const present = new Set(readdirSync(pools));
const ex = (l) => l.filter((n) => present.has(`cast-${n}.png`)).map(has);
await stack(ex(A), 'chars-cast-a.jpg', { cols: 2, cell: 360 * 0.5 * 1, w: 1200, crop });
await stack(ex(B), 'chars-cast-b.jpg', { cols: 2, cell: 180, w: 1200, crop });
const f = readdirSync(fp).filter((n) => /^sheet_fp_aim_.*\.png$/.test(n) && /(british-line|militia-minuteman|lenape-plain|continental-worn)/.test(n) || n === 'sheet_fp_aim_male-civilian-farmer_militia-musket.png');
await stack(f.map((n) => path.join(fp, n)), 'fp-arms-aim.jpg', { cols: 1, cell: 270, w: 960 });
