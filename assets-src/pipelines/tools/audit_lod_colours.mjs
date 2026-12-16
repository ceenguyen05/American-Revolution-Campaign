// tools/audit_lod_colours.mjs (BT-L40-01): compares the average colour LOD0 and LOD1 (and LOD2) of every building glb give to
// the roof (faces looking up, normal.y > 0.5) and to the walls, from the shipped meshes in assets-src/out (read-only).
// The colour of a surface is material factor x texture mean (natural textures: specs/env/lod_colours.json, neutral textures:
// the library's meanAlbedoLinear) x COLOR_0, the same model common/lodreduce.mjs uses.
//   node assets-src/pipelines/tools/audit_lod_colours.mjs [--all] [--threshold 0.25] [--ids a,b]
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { ASSETS_SRC, SPECS_DIR, readJson } from '../common/state.mjs';
import { loadGltfSdk } from '../common/tools.mjs';
import { loadLibrary } from '../common/art12_lib.mjs';
import { hexToLinear } from '../common/env_glb.mjs';

const argv = process.argv.slice(2);
const threshold = Number(argv.includes('--threshold') ? argv[argv.indexOf('--threshold') + 1] : 0.25);
const ids = argv.includes('--ids') ? argv[argv.indexOf('--ids') + 1].split(',') : null;
const lib = loadLibrary();
const colours = readJson(path.join(SPECS_DIR, 'env', 'lod_colours.json'));
const sdk = await loadGltfSdk();
const { NodeIO } = sdk.core;
const io = new NodeIO().registerExtensions(sdk.extensions.ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': sdk.meshopt.MeshoptDecoder });
await sdk.meshopt.MeshoptDecoder.ready;

const textureMean = (matName) => {
  const m = /^env_([a-z_0-9]+?)(?:__([a-z_0-9]+))?(?:_lod1)?$/.exec(matName);
  const tex = m?.[1];
  const L = tex ? lib.materials[tex] : null;
  if (L && L.mode === 'neutral') return [L.meanAlbedoLinear, L.meanAlbedoLinear, L.meanAlbedoLinear];
  if (tex && colours[tex]) return hexToLinear(colours[tex]);
  return [0.18, 0.18, 0.18];
};

function surfaceColours(doc, lod) {
  const node = doc.getRoot().listNodes().find((n) => n.getMesh() && new RegExp(`_LOD${lod}$`).test(n.getName()));
  const acc = { roof: [0, 0, 0, 0], wall: [0, 0, 0, 0] };
  if (!node) return null;
  for (const p of node.getMesh().listPrimitives()) {
    const mat = p.getMaterial();
    const name = mat?.getName() ?? '';
    if (/window|lamp|glow/.test(name)) continue;
    const f = mat?.getBaseColorFactor() ?? [1, 1, 1, 1];
    const tm = mat?.getBaseColorTexture() ? textureMean(name) : [1, 1, 1];
    const pos = p.getAttribute('POSITION');
    const col = p.getAttribute('COLOR_0');
    const idx = p.getIndices();
    const A = [0, 0, 0], B = [0, 0, 0], C = [0, 0, 0], c = [1, 1, 1, 1];
    for (let i = 0; i + 2 < idx.getCount(); i += 3) {
      const a = idx.getScalar(i), b = idx.getScalar(i + 1), d = idx.getScalar(i + 2);
      pos.getElement(a, A); pos.getElement(b, B); pos.getElement(d, C);
      const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz);
      if (!len) continue;
      const area = len / 2;
      let cc = [1, 1, 1];
      if (col) { cc = [0, 0, 0]; for (const v of [a, b, d]) { col.getElement(v, c); cc[0] += c[0] / 3; cc[1] += c[1] / 3; cc[2] += c[2] / 3; } }
      const eff = [f[0] * tm[0] * cc[0], f[1] * tm[1] * cc[1], f[2] * tm[2] * cc[2]];
      const slot = ny / len > 0.5 ? acc.roof : Math.abs(ny / len) < 0.5 ? acc.wall : null;
      if (!slot) continue;
      slot[0] += eff[0] * area; slot[1] += eff[1] * area; slot[2] += eff[2] * area; slot[3] += area;
    }
  }
  const fin = (s) => (s[3] > 0 ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : null);
  return { roof: fin(acc.roof), wall: fin(acc.wall) };
}

const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const files = [];
const outRoot = path.join(ASSETS_SRC, 'out');
for (const dir of readdirSync(outRoot)) {
  if (!/^env/.test(dir) || dir === 'env2') continue;
  const d = path.join(outRoot, dir);
  if (!statSync(d).isDirectory()) continue;
  for (const id of readdirSync(d)) {
    const glb = path.join(d, id, `${id}.glb`);
    if (existsSync(glb) && (!ids || ids.includes(id))) files.push([id, glb]);
  }
}
const rows = [];
for (const [id, glb] of files) {
  const doc = await io.read(glb);
  const n0 = doc.getRoot().listNodes().some((n) => n.getMesh() && /_LOD1$/.test(n.getName()));
  if (!n0) continue;
  const l0 = surfaceColours(doc, 0), l1 = surfaceColours(doc, 1), l2 = surfaceColours(doc, 2);
  if (!l0 || !l1) continue;
  const rel = (a, b) => (a && b ? lum(b) / Math.max(1e-4, lum(a)) - 1 : null);
  rows.push({ id, roof1: rel(l0.roof, l1.roof), roof2: rel(l0.roof, l2?.roof), wall1: rel(l0.wall, l1.wall), wall2: rel(l0.wall, l2?.wall) });
}
const fmt = (v) => (v === null || v === undefined ? '   n/a' : `${(v * 100).toFixed(0).padStart(5)}%`);
let bad = 0;
for (const r of rows) {
  const worst = Math.max(...[r.roof1, r.wall1].filter((v) => v !== null).map(Math.abs), 0);
  if (argv.includes('--all') || worst > threshold) console.log(`${r.id.padEnd(30)} roof LOD1 ${fmt(r.roof1)} LOD2 ${fmt(r.roof2)}  wall LOD1 ${fmt(r.wall1)} LOD2 ${fmt(r.wall2)}`);
  if (worst > threshold) bad++;
}
console.log(`${rows.length} buildings, ${bad} with a LOD1 roof or wall luminance off by more than ${(threshold * 100).toFixed(0)}% from LOD0`);
