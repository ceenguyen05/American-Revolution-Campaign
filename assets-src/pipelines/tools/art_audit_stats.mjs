// tools/art_audit_stats.mjs: READ-ONLY static audit of every shipped glb in public/packs (ART audit, 2026-12-15).
// Per glb: bytes, triangles and draws per LOD, skinned/morph flags, LOD0 bounds, textures at each tier (KTX2 header dims),
// and LOD0 texel density (px per cm of world surface) for the base-colour map at 512, 1k and 2k.
// Never writes under public/ or packs: output is assets-src/out/audit/stats.json (generated, ignored by git).
// Usage: node assets-src/pipelines/tools/art_audit_stats.mjs [--pack common] [--out <file>]
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ASSETS_SRC, REPO_ROOT, log } from '../common/state.mjs';
import { loadGltfSdk } from '../common/tools.mjs';

const PACKS = path.join(REPO_ROOT, 'public', 'packs');
const BLOB = path.join(ASSETS_SRC, 'blob-packs');
const TIERS = ['512', '1k', '2k'];

function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.glb')) out.push(p);
  }
  return out;
}

const ktxCache = new Map();
/** KTX2 header: pixelWidth at 20, pixelHeight at 24. Looks in public/packs, then in blob-packs (1k and 2k tiers live there). */
function ktxInfo(file) {
  if (ktxCache.has(file)) return ktxCache.get(file);
  let r = null;
  const rel = path.relative(PACKS, file);
  // a cast pack's glb points at shared/ and characters/ of the pack that holds them (the loader resolves by key): search every pack
  const tail = rel.split(path.sep).slice(2).join('/').replace(/^(\.\.\/)+/, '');
  const cands = [file, path.join(BLOB, rel)];
  if (!existsSync(file)) for (const root of [PACKS, BLOB]) for (const p of readdirSync(root)) { const pd = path.join(root, p); if (!statSync(pd).isDirectory()) continue; for (const h of readdirSync(pd)) cands.push(path.join(pd, h, tail.replace(/^.*?((shared|characters|anim|fp|horse|outfits)\/)/, '$1'))); }
  for (const cand of cands) {
    if (existsSync(cand)) {
      const fd = readFileSync(cand);
      if (fd.length > 28 && fd[0] === 0xab && fd[1] === 0x4b) r = { w: fd.readUInt32LE(20), h: fd.readUInt32LE(24), bytes: fd.length };
      else r = { w: 0, h: 0, bytes: fd.length };
      break;
    }
  }
  ktxCache.set(file, r);
  return r;
}

function tierFile(glbDir, uri, tier) {
  const u = uri.replace(/\/tex\/(512|1k|2k)\//, `/tex/${tier}/`).replace(/^tex\/(512|1k|2k)\//, `tex/${tier}/`);
  return path.resolve(glbDir, u);
}

/** GLB -> JSONDocument without resolving external images (their 1k and 2k tiers live in blob-packs, not in public/). */
function parseGlb(buf) {
  const jl = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jl).toString('utf8'));
  const bo = 20 + jl;
  const bin = buf.subarray(bo + 8, bo + 8 + buf.readUInt32LE(bo));
  const resources = { '@bin': new Uint8Array(bin) };
  json.buffers[0].uri = '@bin';
  for (const im of json.images ?? []) if (im.uri) resources[im.uri] = new Uint8Array(0);
  return { json, resources };
}
const m4 = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];

async function main() {
  const a = process.argv.slice(2);
  const arg = (n, d) => (a.includes(n) ? a[a.indexOf(n) + 1] : d);
  const only = arg('--pack', null);
  const outFile = arg('--out', path.join(ASSETS_SRC, 'out', 'audit', 'stats.json'));
  const sdk = await loadGltfSdk();
  const { NodeIO } = sdk.core;
  const io = new NodeIO().registerExtensions(sdk.extensions.ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': sdk.meshopt.MeshoptDecoder });
  const rows = [];
  for (const pack of readdirSync(PACKS)) {
    if (only && pack !== only) continue;
    const pd = path.join(PACKS, pack);
    if (!statSync(pd).isDirectory()) continue;
    for (const hash of readdirSync(pd)) {
      const hd = path.join(pd, hash);
      if (!statSync(hd).isDirectory()) continue;
      for (const glb of walk(hd)) {
        const relp = path.relative(hd, glb).replace(/\\/g, '/');
        const row = { pack, file: relp, bytes: statSync(glb).size, lods: {}, textures: [], skinned: false, morphs: 0, anim: 0 };
        try {
          const doc = await io.readJSON(parseGlb(readFileSync(glb)));
          const root = doc.getRoot();
          row.anim = root.listAnimations().length;
          const lodRe = /LOD(\d)/;
          const dens = { '512': [], '1k': [], '2k': [] };
          const texSeen = new Map();
          let bboxMin = [1e9, 1e9, 1e9], bboxMax = [-1e9, -1e9, -1e9];
          const glbDir = path.dirname(glb);
          for (const node of root.listNodes()) {
            const mesh = node.getMesh();
            if (!mesh) continue;
            const lm = lodRe.exec(node.getName()) ?? lodRe.exec(mesh.getName());
            const lod = lm ? Number(lm[1]) : -1;
            const L = (row.lods[lod] ??= { tris: 0, draws: 0, verts: 0 });
            if (node.getSkin()) row.skinned = true;
            const wm = node.getWorldMatrix();
            for (const prim of mesh.listPrimitives()) {
              const pos = prim.getAttribute('POSITION');
              if (!pos) continue;
              const idx = prim.getIndices();
              const n = idx ? idx.getCount() : pos.getCount();
              const tris = Math.floor(n / 3);
              L.tris += tris; L.draws += 1; L.verts += pos.getCount();
              if (prim.listTargets().length) row.morphs = Math.max(row.morphs, prim.listTargets().length);
              const mat = prim.getMaterial();
              const tex = mat?.getBaseColorTexture();
              const uv = prim.getAttribute('TEXCOORD_0');
              if (tex && !texSeen.has(tex)) {
                const uri = tex.getURI();
                const t = { material: mat.getName(), uri, dims: {} };
                if (uri) for (const tier of TIERS) { const k = ktxInfo(tierFile(glbDir, uri, tier)); if (k) t.dims[tier] = [k.w, k.h]; }
                texSeen.set(tex, t); row.textures.push(t);
              }
              if (lod === 0 || (lod === -1 && !row.lods[0])) {
                const p = [0, 0, 0];
                for (let i = 0; i < pos.getCount(); i += Math.max(1, Math.floor(pos.getCount() / 400))) {
                  pos.getElement(i, p);
                  const w = m4(wm, p[0], p[1], p[2]);
                  for (let k = 0; k < 3; k++) { bboxMin[k] = Math.min(bboxMin[k], w[k]); bboxMax[k] = Math.max(bboxMax[k], w[k]); }
                }
              }
              if (uv && tex && lod <= 0 && tris > 0) {
                // area weighted: world surface area vs UV area (UV repeats count: fabric tiles are physical size)
                let a3 = 0, a2 = 0;
                const ia = idx ? (i) => idx.getScalar(i) : (i) => i;
                const step = Math.max(1, Math.floor(tris / 2500));
                const P = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], U = [[0, 0], [0, 0], [0, 0]];
                for (let t = 0; t < tris; t += step) {
                  for (let k = 0; k < 3; k++) { const vi = ia(t * 3 + k); pos.getElement(vi, P[k]); uv.getElement(vi, U[k]); P[k] = m4(wm, P[k][0], P[k][1], P[k][2]); }
                  const e1 = [P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]], e2 = [P[2][0] - P[0][0], P[2][1] - P[0][1], P[2][2] - P[0][2]];
                  const cx = e1[1] * e2[2] - e1[2] * e2[1], cy = e1[2] * e2[0] - e1[0] * e2[2], cz = e1[0] * e2[1] - e1[1] * e2[0];
                  a3 += 0.5 * Math.hypot(cx, cy, cz);
                  a2 += 0.5 * Math.abs((U[1][0] - U[0][0]) * (U[2][1] - U[0][1]) - (U[2][0] - U[0][0]) * (U[1][1] - U[0][1]));
                }
                const info = texSeen.get(tex);
                if (a3 > 1e-6 && a2 > 0) for (const tier of TIERS) {
                  const d = info.dims[tier]; if (!d) continue;
                  dens[tier].push({ a3, pxcm: Math.sqrt((a2 * d[0] * d[1]) / a3) / 100, mat: mat.getName() });
                }
              }
            }
          }
          row.height = bboxMax[1] > -1e8 ? +(bboxMax[1] - bboxMin[1]).toFixed(3) : null;
          row.size = bboxMax[0] > -1e8 ? bboxMax.map((v, i) => +(v - bboxMin[i]).toFixed(3)) : null;
          row.density = {};
          for (const tier of TIERS) {
            const d = dens[tier]; if (!d.length) continue;
            const tot = d.reduce((s, x) => s + x.a3, 0);
            row.density[tier] = { mean: +(d.reduce((s, x) => s + x.pxcm * x.a3, 0) / tot).toFixed(3), min: +Math.min(...d.map((x) => x.pxcm)).toFixed(3), area: +tot.toFixed(3) };
          }
        } catch (e) { row.error = String(e.message || e).slice(0, 160); }
        rows.push(row);
      }
    }
  }
  mkdirSync(path.dirname(outFile), { recursive: true });
  writeFileSync(outFile, JSON.stringify({ generated: new Date().toISOString(), count: rows.length, rows }, null, 1));
  log(`art_audit_stats: ${rows.length} glb files -> ${path.relative(REPO_ROOT, outFile)}; errors ${rows.filter((r) => r.error).length}`);
}
main().catch((e) => { console.error(`[art_audit_stats] FAILED: ${e.stack || e}`); process.exit(1); });
