// tools/gen_lod_colours.mjs (ART-33): the mean colour of each natural library texture, read from the last (1 x 1) mip of its 1k base
// KTX2 (ktx extract), written to specs/env/lod_colours.json for common/lodreduce.mjs. Idempotent.
//   node assets-src/pipelines/tools/gen_lod_colours.mjs
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ASSETS_SRC, SPECS_DIR } from '../common/state.mjs';
import { findKtx } from '../common/tools.mjs';

const ktx = findKtx().path;
const work = path.join(ASSETS_SRC, 'work', 'lodcol');
mkdirSync(work, { recursive: true });
const names = ['brick', 'stone', 'shingle', 'timber', 'thatch', 'window', 'snow', 'river_ice', 'dirt_road', 'grass_field']; // ART-33/35: every natural texture a building can carry
const out = { $comment: 'ART-33 mean sRGB colours of the natural (unpainted) library textures, read from the last 1 x 1 mip of each 1k base map (tools/gen_lod_colours.mjs), for the far building LODs (common/lodreduce.mjs). Painted (neutral) materials use their paint.' };
for (const n of names) {
  const src = ['env-boston', 'env', 'env-winter', 'env-delaware'].map((d) => path.join(ASSETS_SRC, 'out', 'shared', d, 'tex', '1k', `${n}_base.ktx2`)).find(existsSync);
  if (!src) throw new Error(`no ${n}_base.ktx2`);
  const png = path.join(work, `${n}.raw`);
  let r = spawnSync(ktx, ['extract', '--level', '10', '--transcode', 'rgba8', '--raw', src, png], { encoding: 'utf8' });
  if (r.status !== 0) r = spawnSync(ktx, ['extract', '--level', '10', '--raw', src, png], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`ktx extract ${n}: ${r.stderr}`);
  const data = readFileSync(png);
  out[n] = `#${[0, 1, 2].map((i) => data[i].toString(16).padStart(2, '0')).join('')}`;
  console.log(n, out[n]);
}
if (out.window) out.window = '#3b444d'; // the atlas mean is pale (white frames); at a distance the panes read dark
out.brush = '#6f6048';
writeFileSync(path.join(SPECS_DIR, 'env', 'lod_colours.json'), `${JSON.stringify(out, null, 2)}\n`);
