// tools/art_audit_jobs.mjs: builds the sheet job list for art_audit_sheets.mjs from the static audit stats (read-only).
// Usage: node assets-src/pipelines/tools/art_audit_jobs.mjs  -> assets-src/out/audit/jobs.json
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ASSETS_SRC } from '../common/state.mjs';
const rows = JSON.parse(readFileSync(path.join(ASSETS_SRC, 'out', 'audit', 'stats.json'), 'utf8')).rows;
const glbs = rows.filter((r) => r.pack.startsWith('set-') && !/\/tex\//.test(r.file));
const isImpostor = (r) => r.lods[-1] && !r.lods[0];
const name = (f) => f.split('/').pop().replace(/\.glb$/, '');
const cell = (r, o = {}) => ({ pack: r.pack, file: r.file, label: name(r.file), ...o });
const sheets = [];
const pick = (pred) => glbs.filter((r) => !isImpostor(r) && pred(r));
const chunk = (arr, n) => { const o = []; for (let i = 0; i < arr.length; i += n) o.push(arr.slice(i, i + n)); return o; };
const isTree = (r) => /tree_/.test(r.file);
const add = (nm, list, o = {}) => sheets.push({ name: nm, cells: list, ...o });
// M10: Boston
add('env-m10-boston.jpg', pick((r) => r.pack === 'set-04-boston' && /env-boston/.test(r.file)).map((r) => cell(r, { az: 35 })));
add('env-m10-boston-low512.jpg', pick((r) => r.pack === 'set-04-boston' && /env-boston/.test(r.file)).slice(0, 8).map((r) => cell(r, { az: 35 })), { tier: '512' });
// M11/M12: Lexington (buildings, landmarks)
const lex = pick((r) => r.pack === 'set-05-lexington');
add('env-m11-lexington-buildings.jpg', lex.filter((r) => /bldg_|lm_/.test(r.file) && !/headstone|lantern|milestone/.test(r.file)).map((r) => cell(r)));
add('env-m11-lexington-small.jpg', lex.filter((r) => /wall_|fence_|headstone|lantern|milestone|bridge/.test(r.file)).map((r) => cell(r, { dist: 3.0 })));
add('env-m11-lexington-trees.jpg', lex.filter(isTree).slice(0, 8).flatMap((r) => [cell(r, { lod: 0, label: name(r.file) + ' L0', dist: 3.0, focusY: 0.5 }), cell(r, { lod: 1, label: name(r.file) + ' L1', dist: 3.0, focusY: 0.5 })]).slice(0, 12), { cols: 4 });
// props
add('env-props-set11.jpg', pick((r) => r.pack === 'set-11-props' && !isTree(r)).map((r) => cell(r, { dist: 3.0 })));
// trees from each set, LOD0/LOD1 + impostor
const treeRows = glbs.filter((r) => isTree(r) && !isImpostor(r));
const seen = new Set(); const treeUniq = treeRows.filter((r) => { const k = name(r.file); if (seen.has(k)) return false; seen.add(k); return true; });
chunk(treeUniq, 6).forEach((c, i) => add(`trees-${i + 1}.jpg`, c.flatMap((r) => [cell(r, { lod: 0, label: name(r.file) + ' L0', dist: 3.0, focusY: 0.5 }), cell(r, { lod: 1, label: name(r.file) + ' L1', dist: 3.0, focusY: 0.5 })]), { cols: 4 }));
// ships
add('ships.jpg', glbs.filter((r) => /ships\//.test(r.file) && !isImpostor(r)).flatMap((r) => [0, 1, 2].map((l) => cell(r, { lod: l, label: name(r.file) + ' L' + l, az: 50, el: 10, dist: 2.6, ground: 0x2c4a63 }))), { cols: 3 });
// remaining sets
for (const [pack, nm] of [['set-03-frontier', 'frontier'], ['set-06-new-york', 'newyork'], ['set-07-delaware', 'delaware'], ['set-08-saratoga', 'saratoga'], ['set-09-carolinas', 'carolinas'], ['set-10-yorktown', 'yorktown']]) {
  const l = pick((r) => r.pack === pack && !isTree(r) && !/ships\//.test(r.file));
  const step = Math.max(1, Math.ceil(l.length / 12));
  add(`env-${nm}.jpg`, l.filter((_, i) => i % step === 0).slice(0, 12).map((r) => cell(r)));
}
// horse, guns, arms
const horse = rows.find((r) => r.file === 'horse/horse.glb');
add('horse.jpg', [0, 1, 2].flatMap((l) => [cell(horse, { lod: l, az: 90, el: 6, label: 'horse L' + l + ' side', dist: 2.6, noGround: true }), cell(horse, { lod: l, az: 30, el: 8, label: 'horse L' + l + ' 3/4', dist: 2.6 })]), { cols: 3, cw: 520, ch: 400 });
const guns = rows.filter((r) => /^fp\/guns\//.test(r.file));
add('fp-guns-2k.jpg', guns.map((r) => cell(r, { az: 70, el: 8, dist: 2.3, noGround: true })), { tier: '2k', cols: 3, cw: 560, ch: 330 });
add('fp-guns-512-low.jpg', guns.slice(0, 3).map((r) => cell(r, { az: 70, el: 8, dist: 2.3, noGround: true })), { tier: '512', cols: 3, cw: 560, ch: 330 });
writeFileSync(path.join(ASSETS_SRC, 'out', 'audit', 'jobs.json'), JSON.stringify({ sheets }, null, 1));
console.log('jobs', sheets.map((s) => `${s.name}:${s.cells.length}`).join(' '));
