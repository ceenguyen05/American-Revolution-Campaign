// 57_tree_impostor.mjs: billboard impostors for the trees (specs/env/trees.json), baked from the optimized tree glbs.
//
// Per tree: a ring atlas of 12 azimuth frames (4 x 3 grid, frame i seen from azimuth i * 30 degrees: 0 = camera on +Z,
// 90 = camera on +X), orthographic, soft overcast light, transparent background, supersampled 2x and filtered down,
// colour filled under the transparent pixels. UASTC+zstd KTX2 per tier (frame long side 128 / 256 / 256 px) at
// out/shared/env/tex/<tier>/<id>_imp.ktx2. The impostor glb (out/env/<id>/<id>.impostor.glb, 4 triangles, one alpha-cut
// material) is two crossed quads showing frames 0 and 3, so it works as a static far LOD with no engine code; engine
// code that wants the ring reads <id>.impostor.json (ring.frames, cols, rows, azimuthStepDeg, frameWorld, tierPx) and
// turns one camera-facing quad onto the nearest frame. Headless Chrome (WebGL2, port 4395, EADDRINUSE retried; never
// 4173 or 5173), closed in a finally. State key art12:impostor:<id>.
// Usage: node assets-src/pipelines/57_tree_impostor.mjs [--ids a,b] [--force]
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { ASSETS_SRC, REPO_ROOT, SPECS_DIR, describeOutput, entryIsFresh, inputsHash, log, readJson, rel } from './common/state.mjs';
import { findKtx, loadGltfSdk } from './common/tools.mjs';
import { packGlb } from './common/env_glb.mjs';
import { begin, done, fail, getEntry, key } from './common/art12_state.mjs';
import { TIERS, LEAF } from './common/art12_lib.mjs';

const PORT = 4395;
const OUT = path.join(ASSETS_SRC, 'out');
const CACHE = path.join(ASSETS_SRC, 'work', 'env', 'ktxcache');
const FRAMES = 12, COLS = 4, ROWS = 3, LONG = { 512: 128, '1k': 256, '2k': 256 }, SS = 2;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.json': 'application/json' };

function page() {
  return `<!doctype html><html><head><meta charset="utf-8">
<script type="importmap">{"imports":{"three":"/three/build/three.webgpu.js","three/webgpu":"/three/build/three.webgpu.js","three/tsl":"/three/build/three.tsl.js","three/addons/":"/three/examples/jsm/"}}</script></head>
<body><script type="module">
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
window.__bake = async (job) => {
  const renderer = new THREE.WebGPURenderer({ forceWebGL: true, antialias: false, alpha: true });
  await renderer.init();
  renderer.setPixelRatio(1); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;
  renderer.setClearColor(0x000000, 0);
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((u) => u.replace('/tex/1k/', '/tex/' + job.tier + '/'));
  const ktx2 = new KTX2Loader(manager).setTranscoderPath('/three/examples/jsm/libs/basis/').detectSupport(renderer);
  const g = await new GLTFLoader(manager).setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder).loadAsync('/out/' + job.glb);
  g.scene.traverse((o) => { const m = /_LOD(\\d+)$/.exec(o.name); if (m && Number(m[1]) !== 0) o.visible = false; });
  const scene = new THREE.Scene(); scene.add(g.scene);
  scene.add(new THREE.HemisphereLight(0xe8eef8, 0x8a8068, 3.4));
  const sun = new THREE.DirectionalLight(0xfff4e6, 2.2); scene.add(sun); scene.add(sun.target);
  const fw = job.fw * job.ss, fh = job.fh * job.ss;
  renderer.setSize(fw, fh, false);
  const cam = new THREE.OrthographicCamera(-job.world[0] / 2, job.world[0] / 2, job.world[1], 0, 0.1, 400);
  const atlas = document.createElement('canvas'); atlas.width = fw * job.cols; atlas.height = fh * job.rows;
  const ctx = atlas.getContext('2d', { willReadFrequently: true });
  for (let i = 0; i < job.frames; i++) {
    const az = (i / job.frames) * Math.PI * 2;
    cam.position.set(Math.sin(az) * 120, 0, Math.cos(az) * 120); cam.up.set(0, 1, 0); cam.lookAt(0, 0, 0);
    // lookAt(0,0,0) from y=0 keeps the camera level; the frustum covers y in [0, height]
    sun.position.set(Math.sin(az - 0.7) * 60, 90, Math.cos(az - 0.7) * 60); sun.target.position.set(0, 0, 0);
    cam.updateMatrixWorld(true); scene.updateMatrixWorld(true);
    await renderer.renderAsync(scene, cam);
    ctx.drawImage(renderer.domElement, 0, 0, fw, fh, (i % job.cols) * fw, Math.floor(i / job.cols) * fh, fw, fh);
  }
  const url = atlas.toDataURL('image/png');
  renderer.dispose();
  return url;
};
window.__ready = true;
</script></body></html>`;
}

function serve() {
  const threeDir = path.join(REPO_ROOT, 'node_modules', 'three');
  const server = createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (url === '/favicon.ico') return res.writeHead(204).end();
    if (url === '/' || url === '/index.html') return res.writeHead(200, { 'Content-Type': 'text/html' }).end(page());
    let file = null, root = null;
    if (url.startsWith('/three/')) [file, root] = [path.join(threeDir, url.slice(7)), threeDir];
    else if (url.startsWith('/out/')) [file, root] = [path.join(OUT, url.slice(5)), OUT];
    try {
      if (!file || !path.resolve(file).startsWith(root + path.sep) || !statSync(file).isFile()) throw new Error('nf');
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
    } catch { res.writeHead(404).end(); }
  });
  return new Promise((resolve, reject) => {
    let tries = 0;
    const go = () => { server.once('error', (e) => { if (e.code === 'EADDRINUSE' && tries++ < 40) setTimeout(go, 3000); else reject(e); }); server.listen(PORT, '127.0.0.1', () => resolve(server)); };
    go();
  });
}

const up4 = (n) => Math.max(4, Math.ceil(n / 4) * 4);
function frameDims(world, tier) {
  const L = LONG[tier];
  return world[1] >= world[0] ? { fw: up4((L * world[0]) / world[1]), fh: L } : { fw: L, fh: up4((L * world[1]) / world[0]) };
}
function fillUnderAlpha(raw, n) {
  let r = 0, g = 0, b = 0, c = 0;
  for (let i = 0; i < n; i++) if (raw[i * 4 + 3] > 200) { r += raw[i * 4]; g += raw[i * 4 + 1]; b += raw[i * 4 + 2]; c++; }
  const m = c ? [Math.round(r / c), Math.round(g / c), Math.round(b / c)] : [90, 100, 70];
  for (let i = 0; i < n; i++) if (raw[i * 4 + 3] < 8) { raw[i * 4] = m[0]; raw[i * 4 + 1] = m[1]; raw[i * 4 + 2] = m[2]; }
}
const ktxArgs = ['create', '--format', 'R8G8B8A8_SRGB', '--assign-tf', 'srgb', '--generate-mipmap', '--mipmap-wrap', 'clamp', '--encode', 'uastc', '--uastc-quality', '2', '--uastc-rdo', '--uastc-rdo-l', '2.0', '--zstd', '18'];

async function main() {
  const argv = process.argv.slice(2);
  const force = argv.includes('--force');
  const spec = readJson(path.join(SPECS_DIR, 'env', 'trees.json'));
  const propsFile = path.join(SPECS_DIR, 'env', 'props.json'); // ART-18: trees of set-11-props
  if (existsSync(propsFile)) for (const [i, a] of Object.entries(readJson(propsFile).assets)) if (a.kind === 'tree') spec.assets[i] = a;
  const budgets = readJson(path.join(SPECS_DIR, 'env', 'budgets2.json'));
  const setOf = (id) => budgets.sets[spec.assets[id].set ?? 'lexington']; // ART-17: keyDir and libDir per set
  const want = argv.includes('--ids') ? argv[argv.indexOf('--ids') + 1].split(',') : Object.keys(spec.assets);
  const ktx = findKtx();
  if (!ktx) throw new Error('ktx (KTX-Software) not found');
  const sdk = await loadGltfSdk();
  const { sharp } = sdk;
  const { NodeIO, Format } = sdk.core;
  const { ALL_EXTENSIONS, KHRTextureBasisu } = sdk.extensions;
  const self = new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
  const todo = [];
  for (const id of want) {
    const dir = path.join(OUT, ...setOf(id).keyDir.split('/'), id);
    const budgetFile = path.join(dir, `${id}.budget.json`);
    if (!existsSync(budgetFile)) throw new Error(`${id}: no optimized glb (run 74 first)`);
    const hash = await inputsHash([path.join(dir, `${id}.glb`), path.join(OUT, 'shared', 'env', 'tree-materials.json'), path.join(LEAF, 'leaf-materials.json'), self], { set: setOf(id).keyDir });
    if (!force && (await entryIsFresh(getEntry(key('impostor', id)), hash))) { log(`  ${id}: impostor fresh`); continue; }
    todo.push({ id, dir, hash, b: readJson(budgetFile) });
  }
  if (!todo.length) { log('57_tree_impostor: fresh'); return; }
  const tmp = path.join(os.tmpdir(), `artpipe-imp-${process.pid}`);
  mkdirSync(tmp, { recursive: true });
  const server = await serve();
  let browser = null;
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu'] });
    for (const t of todo) {
      const { id, dir, hash, b } = t;
      begin(key('impostor', id), hash);
      try {
        const bb = b.bbox;
        const rad = Math.max(Math.abs(bb.min[0]), Math.abs(bb.max[0]), Math.abs(bb.min[2]), Math.abs(bb.max[2]));
        const world = [+(rad * 2 * 1.06).toFixed(3), +(bb.max[1] * 1.04).toFixed(3)];
        const info = { frames: FRAMES, cols: COLS, rows: ROWS, azimuthStepDeg: 360 / FRAMES, firstAzimuthDeg: 0, convention: 'frame i is the tree seen by a camera at azimuth i*30 degrees: 0 on +Z looking -Z, 90 on +X looking -X', frameWorld: world, baseY: 0, tierPx: {}, bytesPerTier: {} };
        for (const tier of TIERS) {
          const { fw, fh } = frameDims(world, tier);
          const pg = await browser.newPage({ viewport: { width: 800, height: 600 } });
          const errors = [];
          pg.on('pageerror', (e) => errors.push(String(e)));
          await pg.goto(`http://127.0.0.1:${PORT}/`);
          await pg.waitForFunction(() => window.__ready, null, { timeout: 60_000 });
          const url = await pg.evaluate((j) => window.__bake(j).catch((e) => 'ERR ' + String((e && e.stack) || e)), { glb: `${setOf(id).keyDir}/${id}/${id}.glb`, tier, fw, fh, world, cols: COLS, rows: ROWS, frames: FRAMES, ss: SS });
          await pg.close();
          if (url.startsWith('ERR')) throw new Error(`${id} ${tier}: ${url} ${errors.join(' | ')}`);
          const png = Buffer.from(url.split(',')[1], 'base64');
          const { data, info: im } = await sharp(png).resize({ width: fw * COLS, height: fh * ROWS, kernel: 'lanczos3' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
          fillUnderAlpha(data, im.width * im.height);
          const flat = path.join(tmp, `${id}_${tier}.png`);
          writeFileSync(flat, await sharp(data, { raw: { width: im.width, height: im.height, channels: 4 } }).png({ compressionLevel: 1 }).toBuffer());
          if (process.env.ART12_DEBUG_PNG) { mkdirSync(path.join(OUT, 'env2'), { recursive: true }); copyFileSync(flat, path.join(OUT, 'env2', `${id}_imp_${tier}.png`)); }
          const file = path.join(OUT, ...setOf(id).libDir.split('/'), 'tex', tier, `${id}_imp.ktx2`);
          mkdirSync(path.dirname(file), { recursive: true });
          const ck = createHash('sha256').update(readFileSync(flat)).update(JSON.stringify(ktxArgs)).update(ktx.version ?? '').digest('hex').slice(0, 24);
          const cached = path.join(CACHE, `${ck}.ktx2`);
          if (existsSync(cached)) copyFileSync(cached, file);
          else {
            const r = spawnSync(ktx.path, [...ktxArgs, flat, file], { encoding: 'utf8', windowsHide: true });
            if (r.status !== 0) throw new Error(`ktx create failed for ${id} ${tier}: ${r.stderr || r.stdout}`);
            mkdirSync(CACHE, { recursive: true });
            copyFileSync(file, cached);
          }
          info.tierPx[tier] = { frame: [fw, fh], atlas: [fw * COLS, fh * ROWS] };
          info.bytesPerTier[tier] = readFileSync(file).length;
        }
        // the crossed-quad glb: frame 0 on the XY plane (normal +Z), frame 3 (azimuth 90) on the ZY plane (normal +X)
        const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
        const doc = io.createDocument ? io.createDocument() : new sdk.core.Document();
        const buf = doc.createBuffer();
        const hw = world[0] / 2, H = world[1];
        const cell = (i) => { const c = i % COLS, r = Math.floor(i / COLS); return [c / COLS, r / ROWS, (c + 1) / COLS, (r + 1) / ROWS]; };
        const pos = [], uv = [], nor = [], idx = [];
        const quad = (corners, normal, frame) => {
          const [u0, v0, u1, v1] = cell(frame);
          const base = pos.length / 3;
          corners.forEach((p) => { pos.push(...p); nor.push(...normal); });
          uv.push(u0, v1, u1, v1, u1, v0, u0, v0);
          idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        };
        quad([[-hw, 0, 0], [hw, 0, 0], [hw, H, 0], [-hw, H, 0]], [0, 0, 1], 0);
        quad([[0, 0, hw], [0, 0, -hw], [0, H, -hw], [0, H, hw]], [1, 0, 0], 3);
        const prim = doc.createPrimitive()
          .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(pos)).setBuffer(buf))
          .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(nor)).setBuffer(buf))
          .setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(new Float32Array(uv)).setBuffer(buf))
          .setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint16Array(idx)).setBuffer(buf));
        const relLib = path.relative(dir, path.join(OUT, ...setOf(id).libDir.split('/'))).split(path.sep).join('/');
        const tex = doc.createTexture(`${id}_imp`).setImage(readFileSync(path.join(OUT, ...setOf(id).libDir.split('/'), 'tex', '1k', `${id}_imp.ktx2`))).setMimeType('image/ktx2').setURI(`${relLib}/tex/1k/${id}_imp.ktx2`);
        const mat = doc.createMaterial(`env_${id}_imp`).setBaseColorTexture(tex).setAlphaMode('MASK').setAlphaCutoff(0.42).setDoubleSided(true).setMetallicFactor(0).setRoughnessFactor(1);
        prim.setMaterial(mat);
        const mesh = doc.createMesh(`${id}_IMP`).addPrimitive(prim);
        const node = doc.createNode(`${id}_IMP`).setMesh(mesh);
        doc.createScene('s').addChild(node);
        doc.createExtension(KHRTextureBasisu).setRequired(true);
        const { json, resources } = await io.writeJSON(doc, { format: Format.GLTF, basename: `${id}.impostor` });
        const glb = packGlb(json, resources);
        const glbFile = path.join(dir, `${id}.impostor.glb`);
        writeFileSync(glbFile, glb);
        const cap = budgets.assets.impostor.maxGlbBytes;
        if (glb.length > cap) throw new Error(`${id}: impostor glb ${glb.length} > ${cap}`);
        const meta = { glb: `${setOf(id).keyDir}/${id}/${id}.impostor.glb`, glbBytes: glb.length, textureFiles: [`${id}_imp`], tris: 4, ring: info, nodes: [`${id}_IMP`], note: 'two crossed alpha-cut quads (frames 0 and 3); ring atlas for camera-facing billboards' };
        const metaFile = path.join(dir, `${id}.impostor.json`);
        writeFileSync(metaFile, `${JSON.stringify(meta, null, 2)}\n`);
        done(key('impostor', id), hash, { outputs: { [rel(glbFile)]: await describeOutput(glbFile), [rel(metaFile)]: await describeOutput(metaFile) }, info: { glbBytes: glb.length, bytesPerTier: info.bytesPerTier } });
        log(`  ${id}: impostor glb ${glb.length} B, ring atlas ${TIERS.map((x) => `${x} ${info.tierPx[x].atlas.join('x')} ${(info.bytesPerTier[x] / 1024).toFixed(0)}KB`).join(', ')}`);
      } catch (err) { fail(key('impostor', id), err); throw err; }
    }
  } finally {
    if (browser) await browser.close();
    server.close();
    rmSync(tmp, { recursive: true, force: true });
  }
  log('57_tree_impostor: OK');
}
main().catch((e) => { console.error(`[pipeline] 57_tree_impostor FAILED: ${e.stack || e}`); process.exit(1); });
