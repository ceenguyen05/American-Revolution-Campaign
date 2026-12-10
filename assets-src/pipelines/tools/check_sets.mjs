// tools/check_sets.mjs: contact sheet of set assets (ART-17) in the game's three.js (three/webgpu, WebGL2, KTX2 + meshopt).
// Each asset is loaded from out/<keyDir>/<id>/<id>.glb (its own set library next to it), shown alone on a grass plane at LOD0
// (or --lod 1/2) from a fixed three-quarter view fitted to its bounding box, with an optional second view from the side.
// Usage: node assets-src/pipelines/tools/check_sets.mjs --ids fr_log_cabin,tree_fr_oak_a [--ground e6ecf2 (snow)] [--lod 0] [--name sets.png] [--tier 1k] [--sun low]
// Output: out/env2/three/<name> (kept out of the packs). Headless, port 4396 (EADDRINUSE retried; never 4173 or 5173).
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { ASSETS_SRC, REPO_ROOT, SPECS_DIR, log, readJson } from '../common/state.mjs';
import { loadSpecs } from '../common/art12_lib.mjs';

const OUT = path.join(ASSETS_SRC, 'out');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.json': 'application/json', '.png': 'image/png' };
const page = () => `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#202224}</style>
<script type="importmap">{"imports":{"three":"/three/build/three.webgpu.js","three/webgpu":"/three/build/three.webgpu.js","three/tsl":"/three/build/three.tsl.js","three/addons/":"/three/examples/jsm/"}}</script></head>
<body><script type="module">
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
window.__run = async (job) => {
  const renderer = new THREE.WebGPURenderer({ forceWebGL: true, antialias: true });
  await renderer.init();
  renderer.setPixelRatio(1); renderer.toneMapping = THREE.AgXToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((u) => u.replace('/tex/1k/', '/tex/' + job.tier + '/'));
  const ktx2 = new KTX2Loader(manager).setTranscoderPath('/three/examples/jsm/libs/basis/').detectSupport(renderer);
  const loader = new GLTFLoader(manager).setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  const W = job.cw, H = job.ch, cols = job.cols;
  const cells = job.cells;
  const sheet = document.createElement('canvas'); sheet.width = W * cols; sheet.height = Math.ceil(cells.length / cols) * H; sheet.id = 'sheet';
  const ctx = sheet.getContext('2d'); ctx.fillStyle = '#202224'; ctx.fillRect(0, 0, sheet.width, sheet.height); ctx.font = '15px sans-serif';
  renderer.setSize(W, H, false);
  const out = [];
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    const g = await loader.loadAsync('/out/' + c.glb);
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x9fb4c8); scene.environment = env; scene.environmentIntensity = 0.5;
    const hemi = new THREE.HemisphereLight(0xcfe0ff, 0x4a4030, 0.6); scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff0dd, job.sun === 'low' ? 2.6 : 3.2); scene.add(sun); scene.add(sun.target);
    const root = g.scene; scene.add(root);
    root.traverse((o) => { const m = /_LOD(\\d+)$/.exec(o.name); if (m) o.visible = Number(m[1]) === job.lod; });
    const box = new THREE.Box3().setFromObject(root); const size = box.getSize(new THREE.Vector3()); const ctr = box.getCenter(new THREE.Vector3());
    const R = Math.max(size.x, size.y * 1.1, size.z) * 0.5;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(R * 8, R * 8), new THREE.MeshStandardMaterial({ color: job.ground ?? 0x59673a, roughness: 1 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; scene.add(ground);
    const az = (c.az ?? 35) * Math.PI / 180, el = (c.el ?? 11) * Math.PI / 180, dist = R * 3.7;
    const cam = new THREE.PerspectiveCamera(32, W / H, 0.1, 500);
    cam.position.set(ctr.x + Math.sin(az) * Math.cos(el) * dist, ctr.y + Math.sin(el) * dist * 0.9 + size.y * 0.1, ctr.z + Math.cos(az) * Math.cos(el) * dist); cam.lookAt(ctr.x, ctr.y - size.y * 0.04, ctr.z);
    sun.position.set(ctr.x - 40, 60, ctr.z + 30); sun.target.position.copy(ctr);
    if (job.sun === 'low') sun.position.set(ctr.x - 60, 14, ctr.z + 40);
    await renderer.renderAsync(scene, cam);
    ctx.drawImage(renderer.domElement, 0, 0, W, H, (i % cols) * W, Math.floor(i / cols) * H, W, H);
    ctx.fillStyle = '#10141a'; ctx.fillRect((i % cols) * W, Math.floor(i / cols) * H + H - 22, W, 22); ctx.fillStyle = '#e8e4dc'; ctx.fillText(c.label, (i % cols) * W + 8, Math.floor(i / cols) * H + H - 6);
    let tris = 0; root.traverse((o) => { if (o.isMesh && o.visible) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
    out.push({ id: c.id, tris: Math.round(tris), size: [size.x, size.y, size.z].map((v) => +v.toFixed(2)) });
  }
  document.body.appendChild(sheet);
  return { ok: true, out };
};
window.__ready = true;
</script></body></html>`;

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
    const go = () => { server.once('error', (e) => { if (e.code === 'EADDRINUSE' && tries++ < 40) setTimeout(go, 3000); else reject(e); }); server.listen(4396, '127.0.0.1', () => resolve(server)); };
    go();
  });
}

async function main() {
  const a = process.argv.slice(2);
  const arg = (n, d) => (a.includes(n) ? a[a.indexOf(n) + 1] : d);
  const ids = arg('--ids', '').split(',').filter(Boolean);
  if (!ids.length) throw new Error('--ids a,b,c');
  const { assets } = loadSpecs();
  const budgets = readJson(path.join(SPECS_DIR, 'env', 'budgets2.json'));
  const lod = Number(arg('--lod', '0'));
  const cells = ids.map((id) => {
    const set = assets[id]?.set ?? 'lexington';
    const keyDir = budgets.sets[set].keyDir;
    return { id, glb: `${keyDir}/${id}/${id}.glb`, label: `${id} LOD${lod}`, az: id.includes('stockade') || id.includes('breast') || id.includes('abatis') || id.includes('rail') ? 25 : 35 };
  });
  const cols = Number(arg('--cols', String(Math.min(3, cells.length))));
  const name = arg('--name', 'sets.png');
  const outDir = path.join(OUT, 'env2', 'three');
  mkdirSync(outDir, { recursive: true });
  const server = await serve();
  let browser = null;
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu'] });
    const pg = await browser.newPage({ viewport: { width: 1800, height: 1400 } });
    const errors = [];
    pg.on('pageerror', (e) => errors.push(String(e)));
    pg.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await pg.goto(`http://127.0.0.1:${server.address().port}/`);
    await pg.waitForFunction(() => window.__ready, null, { timeout: 60_000 });
    const r = await pg.evaluate((j) => window.__run(j).catch((e) => ({ ok: false, error: String((e && e.stack) || e) })), { cells, cols, cw: Number(arg('--cw', '560')), ch: Number(arg('--ch', '440')), lod, tier: arg('--tier', '1k'), ground: arg('--ground', null) ? parseInt(arg('--ground', '0'), 16) : null, sun: arg('--sun', 'high') });
    if (!r.ok) throw new Error(r.error + ' ' + errors.join(' | '));
    await pg.locator('#sheet').screenshot({ path: path.join(outDir, name) });
    log(`check_sets: ${name} ${r.out.map((o) => `${o.id} ${o.tris}t`).join(', ')}${errors.length ? ` | console: ${errors.slice(0, 3).join(' | ')}` : ''}`);
    await pg.close();
  } finally { if (browser) await browser.close(); server.close(); }
}
main().catch((e) => { console.error(`[check_sets] FAILED: ${e.stack || e}`); process.exit(1); });
