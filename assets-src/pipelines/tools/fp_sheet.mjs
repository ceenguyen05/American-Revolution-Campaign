// fp_sheet.mjs: compose work/fp/prev/<clip>__<k>_<view>.png into one sheet (rows = frames, columns = views).
//   node tools/fp_sheet.mjs <clip> <out.png> [view,view,...]
import { readdirSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { ASSETS_SRC } from '../common/state.mjs';
import { loadGltfSdk } from '../common/tools.mjs';

const [clip, out, viewArg] = process.argv.slice(2);
const views = (viewArg ?? 'fp,side').split(',');
const dir = path.join(ASSETS_SRC, 'work', 'fp', 'prev');
const { sharp } = await loadGltfSdk();
const files = readdirSync(dir).filter((f) => f.startsWith(`${clip}__`));
const ks = [...new Set(files.map((f) => Number(/__(\d+)_/.exec(f)[1])))].sort((a, b) => a - b);
const W = 480, H = 270;
const comps = [];
for (let r = 0; r < ks.length; r++) {
  for (let c = 0; c < views.length; c++) {
    const f = path.join(dir, `${clip}__${String(ks[r]).padStart(2, '0')}_${views[c]}.png`);
    try {
      comps.push({ input: await sharp(f).resize(W, H, { fit: 'cover' }).toBuffer(), left: c * W, top: r * H });
    } catch { /* missing view */ }
  }
}
mkdirSync(path.dirname(out), { recursive: true });
await sharp({ create: { width: W * views.length, height: H * ks.length, channels: 3, background: '#444' } }).composite(comps).png().toFile(out);
console.log(`sheet ${out} (${ks.length} rows x ${views.length})`);
