// tools/art_audit_sheets.mjs: READ-ONLY contact sheets of shipped glb assets (ART audit, 2026-12-15).
// Loads glbs straight from public/packs (textures: tex/512 in public, 1k and 2k from assets-src/blob-packs) in the game's three.js
// (three/webgpu, WebGL2 backend, KTX2 + meshopt) and renders labelled cells. Writes only into the --out directory (default docs/qa/art-audit).
// Usage: node assets-src/pipelines/tools/art_audit_sheets.mjs --job <jobs.json> [--out dir]
// A cell may carry "look": [x, y, z, r] (fixed camera target) and "coat": "horse/tex/1k/coat_grey.ktx2" (horse coat variant swap). A job file is { "sheets": [ { "name": "x.jpg", "tier": "1k", "cols": 4, "cw": 400, "ch": 320, "ground": "59673a", "cells": [ { "pack": "set-05-lexington", "file": "env/bldg_barn/bldg_barn.glb", "lod": 0, "az": 35, "el": 11, "label": "..." } ] } ] }
// Headless; page server on 127.0.0.1:4397 (retried while busy). Never opens a visible window.
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { ASSETS_SRC, REPO_ROOT, log } from '../common/state.mjs';

const PACKS = path.join(REPO_ROOT, 'public', 'packs');
const BLOB = path.join(ASSETS_SRC, 'blob-packs');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.json': 'application/json' };
const hashOf = (pack) => readdirSync(path.join(PACKS, pack)).find((h) => statSync(path.join(PACKS, pack, h)).isDirectory());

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
  manager.setURLModifier((u) => u.replace(/\\/tex\\/(512|1k|2k)\\//, '/tex/' + job.tier + '/'));
  const ktx2 = new KTX2Loader(manager).setTranscoderPath('/three/examples/jsm/libs/basis/').detectSupport(renderer);
  const loader = new GLTFLoader(manager).setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  const W = job.cw, H = job.ch, cols = job.cols, cells = job.cells;
  const sheet = document.createElement('canvas'); sheet.width = W * cols; sheet.height = Math.ceil(cells.length / cols) * H; sheet.id = 'sheet';
  const ctx = sheet.getContext('2d'); ctx.fillStyle = '#202224'; ctx.fillRect(0, 0, sheet.width, sheet.height); ctx.font = '14px sans-serif';
  renderer.setSize(W, H, false);
  const out = [];
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    let tris = 0, note = '';
    try {
      const g = await loader.loadAsync('/packs/' + c.pack + '/' + c.file);
      const scene = new THREE.Scene(); scene.background = new THREE.Color(job.bg ?? 0x9fb4c8); scene.environment = env; scene.environmentIntensity = 0.5;
      scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x4a4030, 0.6));
      const sun = new THREE.DirectionalLight(0xfff0dd, 3.0); scene.add(sun); scene.add(sun.target);
      const root = g.scene; scene.add(root);
      if (c.coat) { // horse coat variant, as the engine rig does it: a clone of the glb material with the variant map, the tack keeps its own
        const tex = await ktx2.loadAsync('/packs/' + c.pack + '/' + c.coat);
        const swapped = new Map();
        root.traverse((o) => { if (o.isMesh && !o.name.startsWith('horse_tack')) { let m = swapped.get(o.material); if (!m) { m = o.material.clone(); m.map = tex; swapped.set(o.material, m); } o.material = m; } });
      }
      const lods = new Set(); root.traverse((o) => { const m = /_LOD(\\d+)/.exec(o.name); if (m) lods.add(Number(m[1])); });
      const want = c.lod ?? 0;
      root.traverse((o) => { const m = /_LOD(\\d+)/.exec(o.name); if (m) o.visible = Number(m[1]) === want; });
      root.updateMatrixWorld(true);
      const box = new THREE.Box3(); root.traverse((o) => { if (o.isMesh && o.visible && (!o.parent || o.parent.visible)) { o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); box.union(b); } });
      if (box.isEmpty()) box.setFromObject(root);
      // "look": [x, y, z, halfHeight] frames a fixed point (skinned, quantized head glbs have no usable static bounds)
      if (c.look) box.setFromCenterAndSize(new THREE.Vector3(c.look[0], c.look[1], c.look[2]), new THREE.Vector3(c.look[3] * 2, c.look[3] * 2 / 1.1, c.look[3] * 2));
      const size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
      const R = Math.max(size.x, size.y * 1.1, size.z) * 0.5;
      if (!job.noGround) { const ground = new THREE.Mesh(new THREE.PlaneGeometry(R * 8, R * 8), new THREE.MeshStandardMaterial({ color: job.ground ?? 0x59673a, roughness: 1 })); ground.rotation.x = -Math.PI / 2; ground.position.y = box.min.y - 0.01; scene.add(ground); }
      const az = (c.az ?? 35) * Math.PI / 180, el = (c.el ?? 11) * Math.PI / 180, dist = R * (c.dist ?? 3.4);
      const cam = new THREE.PerspectiveCamera(c.fov ?? 32, W / H, 0.02, 800);
      const ty = c.focusY != null ? box.min.y + size.y * c.focusY : ctr.y;
      cam.position.set(ctr.x + Math.sin(az) * Math.cos(el) * dist, ty + Math.sin(el) * dist, ctr.z + Math.cos(az) * Math.cos(el) * dist); cam.lookAt(ctr.x, ty, ctr.z);
      sun.position.set(ctr.x - 40, 60, ctr.z + 30); sun.target.position.copy(ctr);
      await renderer.renderAsync(scene, cam);
      root.traverse((o) => { if (o.isMesh && o.visible && (!o.parent || o.parent.visible)) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
      note = (lods.size ? 'LOD' + want : '') + ' ' + Math.round(tris) + 't';
      ctx.drawImage(renderer.domElement, 0, 0, W, H, (i % cols) * W, Math.floor(i / cols) * H, W, H);
      renderer.info.reset();
    } catch (e) { note = 'LOAD FAILED ' + String(e).slice(0, 60); }
    const x = (i % cols) * W, y = Math.floor(i / cols) * H;
    ctx.fillStyle = 'rgba(16,20,26,0.82)'; ctx.fillRect(x, y + H - 22, W, 22); ctx.fillStyle = '#e8e4dc'; ctx.fillText((c.label ?? c.file) + '  ' + note, x + 6, y + H - 6);
    out.push({ file: c.file, tris: Math.round(tris), note });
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
    else if (url.startsWith('/packs/')) {
      const rel = url.slice(7); // <pack>/<path inside the hash folder>, any shape the glb's relative uris resolve to
      const pack = rel.split('/')[0];
      const inner = rel.slice(pack.length + 1);
      const h = hashOf(pack);
      const cands = [path.join(PACKS, pack, h, inner), path.join(BLOB, pack, h, inner)];
      file = cands.find((f) => existsSync(f) && statSync(f).isFile()) ?? null; root = file ? path.dirname(file) : null;
      if (file) { try { return void res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file)); } catch { /* fallthrough */ } }
      return void res.writeHead(404).end();
    }
    try {
      if (!file || !path.resolve(file).startsWith(root + path.sep) || !statSync(file).isFile()) throw new Error('nf');
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
    } catch { res.writeHead(404).end(); }
  });
  return new Promise((resolve, reject) => {
    let tries = 0;
    const go = () => { server.once('error', (e) => { if (e.code === 'EADDRINUSE' && tries++ < 40) setTimeout(go, 3000); else reject(e); }); server.listen(4397, '127.0.0.1', () => resolve(server)); };
    go();
  });
}

async function main() {
  const a = process.argv.slice(2);
  const arg = (n, d) => (a.includes(n) ? a[a.indexOf(n) + 1] : d);
  const jobFile = arg('--job', null);
  if (!jobFile) throw new Error('--job <jobs.json>');
  const outDir = path.resolve(arg('--out', path.join(REPO_ROOT, 'docs', 'qa', 'art-audit')));
  const only = arg('--only', null);
  const jobs = JSON.parse(readFileSync(jobFile, 'utf8')).sheets.filter((s) => !only || only.split(',').includes(s.name));
  mkdirSync(outDir, { recursive: true });
  const server = await serve();
  let browser = null;
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu'] });
    for (const s of jobs) {
      const pg = await browser.newPage({ viewport: { width: 1800, height: 1400 } });
      const errors = [];
      pg.on('pageerror', (e) => errors.push(String(e)));
      pg.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      await pg.goto(`http://127.0.0.1:${server.address().port}/`);
      await pg.waitForFunction(() => window.__ready, null, { timeout: 60_000 });
      const r = await pg.evaluate((j) => window.__run(j).catch((e) => ({ ok: false, error: String((e && e.stack) || e) })), { tier: '1k', cols: 4, cw: 400, ch: 320, ...s });
      if (!r.ok) throw new Error(r.error + ' ' + errors.join(' | '));
      const png = await pg.locator('#sheet').screenshot({ type: 'jpeg', quality: 80 });
      writeFileSync(path.join(outDir, s.name), png);
      log(`art_audit_sheets: ${s.name} ${(png.length / 1024).toFixed(0)} KB, ${r.out.length} cells${r.out.some((o) => /FAILED/.test(o.note)) ? ' | FAILED: ' + r.out.filter((o) => /FAILED/.test(o.note)).map((o) => o.file + ' ' + o.note).join('; ') : ''}`);
      await pg.close();
    }
  } finally { if (browser) await browser.close(); server.close(); }
}
main().catch((e) => { console.error(`[art_audit_sheets] FAILED: ${e.stack || e}`); process.exit(1); });
