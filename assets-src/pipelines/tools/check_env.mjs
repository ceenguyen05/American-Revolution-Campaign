// tools/check_env.mjs: the environment kit in the game's three.js (three/webgpu, WebGL2, KTX2 + meshopt), ART-11.
// Sheets in out/env/three/: assets.png (every asset, LOD0, three-quarter view), lods.png (LOD0..2 of the big ones),
// lexington_block.png (eye level and overview of a Lexington green block built from the kit), north_bridge.png,
// night_tavern.png (window emissive mask lit with a warm colour under a moon), materials.png (each material on a
// metre-scale slab). Perf (Low: WebGL2 960x540, tier 512, no shadows): the block with all LOD0 and with LOD by
// distance: rAF fps, GPU-bound ms, GPU timestamps, calls, triangles. Headless (or --gpu: window parked at
// -32000,-32000); the browser is always closed. Page server on 127.0.0.1:4395 only.
// Usage: node assets-src/pipelines/tools/check_env.mjs [--gpu] [--only assets.png,...] [--perf-only] [--tier 1k]
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { ASSETS_SRC, REPO_ROOT, log, readJson } from '../common/state.mjs';

const PORT = 4395;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.json': 'application/json', '.png': 'image/png' };

function page() {
  return `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#202224}</style>
<script type="importmap">{"imports":{"three":"/three/build/three.webgpu.js","three/webgpu":"/three/build/three.webgpu.js","three/tsl":"/three/build/three.tsl.js","three/addons/":"/three/examples/jsm/"}}</script></head>
<body><script type="module">
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
const q = new URLSearchParams(location.search);
const tier = q.get('tier') || '1k';
window.__run = async (job) => {
  const renderer = new THREE.WebGPURenderer({ forceWebGL: true, antialias: false, trackTimestamp: !!job.timestamps });
  await renderer.init();
  renderer.setPixelRatio(1);
  renderer.toneMapping = THREE.AgXToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = !!job.shadows; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.appendChild(renderer.domElement);
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((u) => u.replace('/tex/1k/', '/tex/' + tier + '/'));
  const ktx2 = new KTX2Loader(manager).setTranscoderPath('/three/examples/jsm/libs/basis/').detectSupport(renderer);
  const loader = new GLTFLoader(manager).setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
  const kit = await (await fetch('/out/env/env.kit.json')).json();
  const t0 = performance.now();
  const ids = Object.keys(kit.assets);
  const gl = await Promise.all(ids.map((id) => loader.loadAsync('/out/' + kit.assets[id].glb)));
  const loadMs = Math.round(performance.now() - t0);
  const G = Object.fromEntries(ids.map((id, i) => [id, gl[i]]));
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  const sun = new THREE.DirectionalLight(0xfff0dd, 3.0); scene.add(sun); scene.add(sun.target);
  const hemi = new THREE.HemisphereLight(0xcfe0ff, 0x4a4030, 0.5); scene.add(hemi);
  const setLight = (night) => {
    if (night) { sun.color.set(0xaab8d8); sun.intensity = 0.7; sun.position.set(30, 40, -20); hemi.intensity = 0.18; scene.environmentIntensity = 0.08; scene.background = new THREE.Color(0x0b1020); scene.fog = new THREE.Fog(0x0b1020, 40, 160); }
    else { sun.color.set(0xfff0dd); sun.intensity = 3.0; sun.position.set(-30, 45, 35); hemi.intensity = 0.5; scene.environmentIntensity = 0.35; scene.background = new THREE.Color(0xa9bdd0); scene.fog = new THREE.Fog(0xb7c6d2, 90, 320); }
    if (job.shadows) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const c = sun.shadow.camera; c.left = -50; c.right = 50; c.top = 50; c.bottom = -50; c.near = 1; c.far = 160; sun.shadow.bias = -0.0004; }
  };
  const texLoad = async (name, srgb) => { const t = await ktx2.loadAsync('/out/shared/env/tex/' + tier + '/' + name + '.ktx2'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; return t; };
  const lib = (await (await fetch('/out/' + kit.library.path + '/env-materials.json')).json()).materials; const tile = {};
  const ground = async (name, w, h, tileM, y = 0, rotY = 0) => {
    const [b, n] = await Promise.all([texLoad(name + '_base', true), texLoad(name + '_normal', false)]);
    for (const t of [b, n]) t.repeat.set(w / tileM, h / tileM);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: b, normalMap: n, roughness: 0.95, metalness: 0, color: new THREE.Color().setRGB(...(lib[name].suggestedFactor ?? [1, 1, 1]), THREE.LinearSRGBColorSpace) }));
    m.rotation.x = -Math.PI / 2; m.rotation.z = rotY; m.position.y = y; m.receiveShadow = true; return m;
  };
  const grass = await ground('grass_field', 400, 400, 2.0, 0);
  const dirt = await ground('dirt_road', 400, 5.5, 2.0, 0.015);
  const lodOf = (o) => { const r = /_LOD(\\d+)$/.exec(o.name); return r ? Number(r[1]) : null; };
  const inst = (id, x, z, rotY = 0, scale = 1) => {
    const g = new THREE.Group(); g.add(G[id].scene.clone(true)); g.position.set(x, 0, z); g.rotation.y = rotY; g.scale.setScalar(scale);
    const lods = []; g.traverse((o) => { const l = lodOf(o); if (l !== null) lods.push({ o, l }); if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.userData = { id, lods }; setLod(g, 0); return g;
  };
  const setLod = (g, l) => { const max = Math.max(...g.userData.lods.map((x) => x.l)); for (const { o, l: ol } of g.userData.lods) o.visible = ol === Math.min(l, max); };
  const objs = [];
  const clear = () => { for (const o of objs) scene.remove(o); objs.length = 0; };
  const put = (g) => { scene.add(g); objs.push(g); return g; };
  scene.add(grass); scene.add(dirt);
  const cam = new THREE.PerspectiveCamera(35, 1, 0.1, 900);
  const look = (pos, target, fov) => { cam.fov = fov; cam.position.set(...pos); cam.lookAt(new THREE.Vector3(...target)); };
  const bboxOf = (id) => kit.assets[id].bbox;
  const compose = {
    asset: (c) => { put(inst(c.id, 0, 0)); },
    lods: (c) => { c.lods.forEach((l, n) => { const g = put(inst(c.id, (n - (c.lods.length - 1) / 2) * c.spacing, 0)); setLod(g, l); }); },
    lex: () => {
      put(inst('bldg_tavern', -20, -12)); put(inst('bldg_farmhouse_saltbox', 8, -13)); put(inst('bldg_farmhouse_cape', 32, -12)); put(inst('bldg_barn', 46, -22, Math.PI * 0.5 * 0)); put(inst('bldg_outbuilding_thatch', 22, -10, 0.2));
      put(inst('bldg_meetinghouse', -4, 44, Math.PI));
      let x = -38; const ws = ['wall_stone_a', 'wall_stone_b', 'wall_stone_c'];
      for (let i = 0; i < 18; i++) { put(inst(ws[i % 3], x, -6.4)); x += 4; }
      x = -26; for (let i = 0; i < 12; i++) { put(inst(i % 2 ? 'fence_split_rail_b' : 'fence_split_rail_a', x, 9)); x += 3; }
      x = 10; for (let i = 0; i < 6; i++) { put(inst('fence_post_rail', x, 10.5)); x += 3; } put(inst('fence_post_end', x, 10.5));
      put(inst('wall_stone_gap', 22, 30)); put(inst('wall_stone_a', -40, 28)); put(inst('wall_stone_b', -36, 28));
    },
    bridge: () => {
      put(inst('bridge_north_bridge', 0, 0));
      let x = -48; for (let i = 0; i < 12; i++) { put(inst('wall_stone_causeway', x, -2.9)); x += 4; }
      x = -30; for (let i = 0; i < 8; i++) { put(inst(i % 2 ? 'fence_split_rail_b' : 'fence_split_rail_a', x, 12)); x += 3; }
      put(inst('bldg_farmhouse_cape', -40, -25)); put(inst('bldg_barn', 38, -22, 0.3));
    },
    night: () => {
      const t = put(inst('bldg_tavern', 0, 0)); put(inst('bldg_farmhouse_saltbox', 22, -4)); 
      const lit = new Map();
      t.traverse((o) => { if (o.isMesh && o.material && o.material.name === 'env_window') { if (!lit.has(o.material)) { const m = o.material.clone(); m.emissive.setRGB(1.0, 0.62, 0.26); m.emissiveIntensity = 2.2; lit.set(o.material, m); } o.material = lit.get(o.material); } });
    },
  };
  const frameAsset = (id, az = 0.7, el = 0.4, k = 1.15) => { const b = bboxOf(id); const c = [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2];
    const r = Math.hypot(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]) / 2; const d = r * k / Math.tan(cam.fov * Math.PI / 360);
    cam.position.set(c[0] + Math.sin(az) * Math.cos(el) * d, c[1] + Math.sin(el) * d, c[2] + Math.cos(az) * Math.cos(el) * d); cam.lookAt(new THREE.Vector3(...c)); };
  const frame = async () => { await new Promise((r) => requestAnimationFrame(r)); await new Promise((r) => requestAnimationFrame(r)); };
  const result = { ok: true, tier, loadMs, assets: ids.length, cells: [] };
  if (job.mode === 'sheet') {
    const out = document.createElement('canvas'); out.id = 'sheet';
    const CW = job.cw, CH = job.ch, LBL = 24, cols = job.cols;
    out.width = CW * cols; out.height = Math.ceil(job.cells.length / cols) * (CH + LBL);
    const ctx = out.getContext('2d'); ctx.fillStyle = '#202224'; ctx.fillRect(0, 0, out.width, out.height); ctx.font = '15px sans-serif'; ctx.textAlign = 'center';
    renderer.setSize(CW, CH, false);
    for (let i = 0; i < job.cells.length; i++) {
      const c = job.cells[i]; clear(); setLight(!!c.night); cam.aspect = CW / CH; cam.fov = c.fov || 35;
      compose[c.kind](c); scene.updateMatrixWorld(true);
      if (c.pos) look(c.pos, c.target, c.fov || 35); else frameAsset(c.id, c.az ?? 0.7, c.el ?? 0.35, c.k ?? 1.15);
      cam.updateProjectionMatrix();
      scene.updateMatrixWorld(true);
      await frame(); await renderer.renderAsync(scene, cam);
      const x = (i % cols) * CW, y = Math.floor(i / cols) * (CH + LBL);
      ctx.drawImage(renderer.domElement, 0, 0, CW, CH, x, y, CW, CH);
      result.cells.push({ label: c.label, calls: renderer.info.render.drawCalls ?? renderer.info.render.calls, triangles: renderer.info.render.triangles });
      ctx.fillStyle = '#e8e4dc'; ctx.fillText(c.label, x + CW / 2, y + CH + 17);
    }
    renderer.domElement.remove(); document.body.appendChild(out);
  } else {
    clear(); setLight(false); renderer.setSize(job.w, job.h, false); compose.lex(); look([-6, 1.7, 14], [4, 3, -6], 55); cam.aspect = job.w / job.h; cam.updateProjectionMatrix(); scene.updateMatrixWorld(true);
    const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
    const px = new Uint8Array(4); const perf = {};
    const byDist = () => { for (const g of objs) { const d = cam.position.distanceTo(g.position); const big = g.userData.id.startsWith('bldg_'); const th = big ? [35, 90] : [14, 40]; setLod(g, d < th[0] ? 0 : d < th[1] ? 1 : 2); } };
    for (const mode of job.modes) {
      if (mode === 'lod0') objs.forEach((g) => setLod(g, 0)); else byDist();
      for (let i = 0; i < 10; i++) await renderer.renderAsync(scene, cam);
      const bound = [], gpu = [];
      for (let r = 0; r < job.rounds; r++) {
        const tb = performance.now();
        for (let i = 0; i < job.boundFrames; i++) { await renderer.renderAsync(scene, cam); const g2 = renderer.backend.gl; g2.readPixels(0, 0, 1, 1, g2.RGBA, g2.UNSIGNED_BYTE, px); }
        bound.push((performance.now() - tb) / job.boundFrames);
        if (job.timestamps) for (let i = 0; i < 20; i++) { await renderer.renderAsync(scene, cam); const ms = await renderer.resolveTimestampsAsync('render'); if (ms) gpu.push(ms); }
      }
      const frames = await new Promise((resolve) => { const t0 = performance.now(); const times = []; const step = async () => { const t = performance.now(); await renderer.renderAsync(scene, cam); times.push(t); if (t - t0 < job.seconds * 1000) requestAnimationFrame(step); else resolve({ ms: t - t0, times }); }; requestAnimationFrame(step); });
      const dts = frames.times.slice(1).map((t, i) => t - frames.times[i]).sort((a, b) => a - b);
      const lods = [0, 0, 0]; for (const g of objs) { const l = g.userData.lods.find((x) => x.o.visible)?.l ?? 0; lods[Math.min(l, 2)]++; }
      perf[mode] = { objects: objs.length, lods, fps: +((frames.times.length - 1) / (frames.ms / 1000)).toFixed(1), p50Ms: +dts[Math.floor(dts.length * 0.5)].toFixed(2), p95Ms: +dts[Math.floor(dts.length * 0.95)].toFixed(2), boundMsPerFrame: +median(bound).toFixed(2), boundRounds: bound.map((x) => +x.toFixed(2)), gpuMs: gpu.length ? +median(gpu).toFixed(3) : null, calls: renderer.info.render.drawCalls ?? renderer.info.render.calls, triangles: renderer.info.render.triangles };
    }
    result.perf = perf; result.size = [job.w, job.h];
  }
  const g = renderer.backend.gl; const d = g.getExtension('WEBGL_debug_renderer_info'); result.gpu = d ? g.getParameter(d.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER);
  return result;
};
window.__ready = true;
</script></body></html>`;
}

function serve() {
  const outDir = path.join(ASSETS_SRC, 'out');
  const threeDir = path.join(REPO_ROOT, 'node_modules', 'three');
  const server = createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (url === '/favicon.ico') return res.writeHead(204).end();
    if (url === '/' || url === '/index.html') return res.writeHead(200, { 'Content-Type': 'text/html' }).end(page());
    let file = null, root = null;
    if (url.startsWith('/three/')) [file, root] = [path.join(threeDir, url.slice(7)), threeDir];
    else if (url.startsWith('/out/')) [file, root] = [path.join(outDir, url.slice(5)), outDir];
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

function sheets() {
  const A = (id, label, o = {}) => ({ kind: 'asset', id, label: label ?? id, ...o });
  const kit = readJson(path.join(ASSETS_SRC, 'out', 'env', 'env.kit.json'));
  const ids = Object.keys(kit.assets);
  return [
    { file: 'assets.png', job: { cols: 4, cw: 480, ch: 340, cells: ids.map((id) => A(id, id, { fov: 35, shadows: false })) } },
    { file: 'views.png', job: { cols: 4, cw: 480, ch: 340, cells: [
      A('bldg_barn', 'barn, left gable', { az: -1.3, el: 0.25, shadows: false }), A('bldg_barn', 'barn, rear', { az: 3.0, el: 0.25, shadows: false }), A('bldg_farmhouse_saltbox', 'saltbox, rear', { az: 2.7, el: 0.3, shadows: false }), A('bldg_meetinghouse', 'meetinghouse, rear', { az: 2.7, el: 0.3, shadows: false }),
      A('bldg_tavern', 'tavern, rear ell', { az: 2.5, el: 0.3, shadows: false }), A('bldg_townhouse_brick', 'townhouse, rear', { az: 2.7, el: 0.3, shadows: false }), A('bridge_north_bridge', 'bridge, end', { az: 1.4, el: 0.15, k: 0.6, shadows: false }), A('bridge_north_bridge', 'bridge, side', { az: 0.4, el: 0.12, k: 0.55, shadows: false })] } },
    { file: 'lods.png', job: { cols: 1, cw: 1500, ch: 380, cells: ['bldg_tavern', 'bldg_farmhouse_saltbox', 'bldg_meetinghouse', 'bldg_townhouse_brick', 'wall_stone_a', 'bridge_north_bridge', 'fence_split_rail_a'].filter((id) => kit.assets[id]).map((id) => {
      const b = kit.assets[id].bbox, w = Math.max(b.max[0] - b.min[0], b.max[2] - b.min[2]), h = b.max[1], n = Math.min(3, kit.assets[id].lods.length);
      return { kind: 'lods', id, lods: [0, 1, 2].slice(0, n), spacing: w * 1.2, pos: [0, h * 0.7 + 0.5, w * 2.0 + 3], target: [0, h * 0.4, 0], fov: 38, label: id + ' LOD0 / LOD1 / LOD2 (tris ' + kit.assets[id].lods.map((l) => l.tris).join(' / ') + ')' }; }) } },
    { file: 'lexington_block.png', job: { cols: 1, cw: 1500, ch: 640, shadows: true, cells: [
      { kind: 'lex', pos: [-4, 1.7, 17], target: [2, 3.5, -8], fov: 62, label: 'Lexington block, eye level (tavern left, farmhouses, wall line, rail fences)' },
      { kind: 'lex', pos: [34, 20, 52], target: [2, 1, -2], fov: 42, label: 'Lexington block, overview' },
      { kind: 'lex', pos: [-30, 2.2, -2], target: [0, 4, -12], fov: 50, label: 'Along the road toward the tavern' }] } },
    { file: 'north_bridge.png', job: { cols: 1, cw: 1500, ch: 640, shadows: true, cells: [
      { kind: 'bridge', pos: [-17, 1.8, 0.4], target: [0, 0.8, 0], fov: 58, label: 'North Bridge from the causeway, eye level' },
      { kind: 'bridge', pos: [11, 4.2, 12], target: [-1, 0.8, 0], fov: 46, label: 'North Bridge, three-quarter' },
      { kind: 'bridge', pos: [-3, 1.5, 4.5], target: [3, 0.9, 0], fov: 60, label: 'North Bridge deck and rails, close' }] } },
    { file: 'night_tavern.png', job: { cols: 1, cw: 1500, ch: 600, shadows: false, cells: [
      { kind: 'night', night: true, pos: [-3, 1.7, 14], target: [3, 3.5, -2], fov: 58, label: 'Tavern and farmhouse at night, window emissive lit' }] } },
  ];
}

async function main() {
  const args = process.argv.slice(2);
  const gpu = args.includes('--gpu');
  const perfOnly = args.includes('--perf-only');
  const only = perfOnly ? [] : args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null;
  const tier = args.includes('--tier') ? args[args.indexOf('--tier') + 1] : '1k';
  const outDir = path.join(ASSETS_SRC, 'out', 'env', 'three');
  mkdirSync(outDir, { recursive: true });
  const server = await serve();
  const base = `http://127.0.0.1:${PORT}/`;
  const results = { sheets: [], perf: null };
  let browser = null, failed = 0;
  try {
    browser = await chromium.launch(gpu ? { channel: 'chrome', headless: false, args: ['--window-position=-32000,-32000', '--enable-unsafe-webgpu', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] } : { channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu'] });
    const run = async (tr, job) => {
      const pg = await browser.newPage({ viewport: { width: 1920, height: 1800 } });
      const errors = [];
      pg.on('pageerror', (e) => errors.push(String(e)));
      pg.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      await pg.goto(`${base}?tier=${tr}`);
      await pg.waitForFunction(() => window.__ready, null, { timeout: 60_000 });
      const r = await pg.evaluate((j) => window.__run(j).catch((e) => ({ ok: false, error: String((e && e.stack) || e) })), job);
      return { pg, r, errors };
    };
    for (const s of sheets().filter((x) => !only || only.includes(x.file))) {
      const { pg, r, errors } = await run(tier, { mode: 'sheet', ...s.job });
      if (r.ok) await pg.locator('#sheet').screenshot({ path: path.join(outDir, s.file) });
      await pg.close();
      if (!r.ok || errors.length) failed++;
      results.sheets.push({ file: s.file, ...r, consoleErrors: errors });
      log(`  ${s.file}: ${r.ok ? `ok, ${r.assets} assets loaded in ${r.loadMs} ms, calls ${r.cells.map((c) => c.calls).join('/')}, tris ${r.cells.map((c) => c.triangles).join('/')}` : `FAILED ${r.error}`}`);
      if (errors.length) log(`    console errors: ${errors.slice(0, 3).join(' | ')}`);
    }
    if (!only || perfOnly) {
      const { pg, r, errors } = await run('512', { mode: 'perf', modes: ['lod0', 'lodByDistance'], w: 960, h: 540, seconds: 3, boundFrames: 60, rounds: 4, timestamps: true, shadows: false });
      await pg.close();
      results.perf = { headed: gpu, ...r, consoleErrors: errors };
      if (r.ok) for (const [k, v] of Object.entries(r.perf)) log(`  perf low ${k}: ${v.objects} objects (LODs ${v.lods.join('/')}), ${v.fps} fps (rAF), p50 ${v.p50Ms} ms, GPU-bound ${v.boundMsPerFrame} ms/frame (rounds ${v.boundRounds.join('/')}), GPU timestamp ${v.gpuMs ?? 'n/a'} ms, ${v.calls} calls, ${v.triangles} tris; ${r.gpu}`);
      else { log(`  perf FAILED ${r.error}`); failed++; }
    }
  } finally {
    if (browser) await browser.close();
    server.close();
  }
  if (!only) writeFileSync(path.join(outDir, gpu ? 'check_gpu.json' : 'check.json'), `${JSON.stringify(results, null, 2)}\n`);
  if (failed) throw new Error(`${failed} sheet(s) or perf run failed`);
  log('check_env: OK');
}
main().catch((e) => { log(`check_env FAILED: ${e.stack || e}`); process.exitCode = 1; });
