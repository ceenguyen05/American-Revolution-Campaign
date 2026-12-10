// tools/check_skin_shader.mjs: before/after renders and cost of the skin shader (detail normal + mask +
// subsurface tint) on a built character, with the game's three.js WebGPURenderer.
//
// "Before" is the glTF skin material as three/webgpu renders it by default; "after" is
// runtime/skin-material.ts (transpiled on the fly) with the shared textures from 45_skin_shader.
// Low renders on the WebGL2 backend (forceWebGL) at the Low preset's settings; High asks for WebGPU
// and records which backend actually ran (headless Chrome here has no WebGPU adapter, so High falls
// back to WebGL2 unless --gpu is given). Browsers are headless, or with --gpu a real window parked
// off-screen at -32000,-32000; always closed in `finally`.
//
// Usage: node assets-src/pipelines/tools/check_skin_shader.mjs [--id hero_m] [--gpu] [--perf-only]
// Output: assets-src/out/shared/skin/three/{face_low.png, face_high.png, eyes_blink.png, mid.png,
//         backlit.png, check.json (load/compile results, texture bytes, perf)}

import { createServer } from 'node:http';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import ts from 'typescript';
import { ASSETS_SRC, PIPELINES_DIR, REPO_ROOT, describeOutput, log, markDone } from '../common/state.mjs';

const STEP = '97_check_skin';
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json',
};

function page() {
  return `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#2a2a2c}</style>
<script type="importmap">{"imports":{"three":"/three/build/three.webgpu.js","three/webgpu":"/three/build/three.webgpu.js","three/tsl":"/three/build/three.tsl.js","three/addons/":"/three/examples/jsm/"}}</script></head>
<body><script type="module">
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as TSL from 'three/tsl';
import { applySkinMaterial, prepareSkinTextures } from '/runtime/skin-material.js';

const q = new URLSearchParams(location.search);
const backend = q.get('backend') || 'webgl2', preset = q.get('preset') || 'low', mode = q.get('mode') || 'sheet';
const heroTier = q.get('heroTier') || '1k';
window.__run = async (job) => {
  const renderer = new THREE.WebGPURenderer({ forceWebGL: backend === 'webgl2', antialias: false, trackTimestamp: !!job.timestamps });
  await renderer.init();
  const active = renderer.backend.isWebGPUBackend ? 'webgpu' : 'webgl2';
  renderer.setPixelRatio(1);
  renderer.toneMapping = THREE.AgXToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x3a3a3c);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.45;
  const key = new THREE.DirectionalLight(0xfff1e0, 2.6); scene.add(key); scene.add(key.target);
  const hemi = new THREE.HemisphereLight(0xdde6ff, 0x3a3530, 0.45); scene.add(hemi);
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((u) => u.replace('/tex/1k/', '/tex/' + heroTier + '/'));
  const ktx2 = new KTX2Loader(manager).setTranscoderPath('/three/examples/jsm/libs/basis/').detectSupport(renderer);
  const gltf = await new GLTFLoader(manager).setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder).loadAsync('/asset/' + job.id + '.glb');
  const root = gltf.scene; scene.add(root);
  root.traverse((o) => { if (o.isMesh) { const m = /_LOD(\\d+)_/.exec(o.name); o.visible = (m ? Number(m[1]) : 0) === 0; o.frustumCulled = false; } });
  const params = await (await fetch('/skin/skin-shader.json')).json();
  // Tuning: job.override merges into this preset (and job.shared into shared) without rebuilding.
  if (job.override) Object.assign(params.presets[preset], job.override);
  if (job.shared) Object.assign(params.shared, job.shared);
  const tier = params.presets[preset].tex;
  const t0 = performance.now();
  const [detailNormal, mask] = await Promise.all([
    ktx2.loadAsync('/skin/tex/' + tier + '/skin_detail_normal.ktx2'), ktx2.loadAsync('/skin/tex/' + tier + '/skin_mask.ktx2')]);
  prepareSkinTextures({ detailNormal, mask }, preset === 'low' ? 4 : 8);
  const texMs = Math.round(performance.now() - t0);
  const originals = new Map();
  root.traverse((o) => { if (o.isMesh) originals.set(o, o.material); });
  const setMode = (after) => {
    if (after) {
      const n = applySkinMaterial(root, { detailNormal, mask }, params, preset);
      // Diagnostics: job.debug = 'mask' (R,G,B as emissive) or 'uv' (UV as emissive) on the skin.
      if (job.debug) root.traverse((o) => { if (o.isMesh && o.material.userData.skinShader && !o.material.userData.debugSet) {
        const m = o.material; m.userData.debugSet = true; m.colorNode = TSL.vec3(0);
        m.emissiveNode = job.debug === 'uv' ? TSL.vec3(TSL.uv().mul(params.uvRepeat).fract(), 0) : job.debug === 'geom' ? TSL.normalViewGeometry.mul(0.5).add(0.5)
          : job.debug === 'normal' ? TSL.normalView.mul(0.5).add(0.5) : TSL.texture(mask, TSL.uv()).rgb; m.needsUpdate = true; } });
      return n;
    }
    for (const [o, m] of originals) o.material = m; return 0;
  };
  const faceMeshes = []; root.traverse((o) => { if (o.isMesh && o.visible && o.morphTargetDictionary) faceMeshes.push(o); });
  const setMorphs = (w) => { for (const m of faceMeshes) { m.morphTargetInfluences.fill(0); for (const [n, v] of Object.entries(w)) { const k = m.morphTargetDictionary[n]; if (k !== undefined) m.morphTargetInfluences[k] = v; } } };
  root.updateMatrixWorld(true);
  let skel = null; root.traverse((o) => { if (o.isSkinnedMesh && !skel) skel = o.skeleton; });
  const P = (name) => { const v = new THREE.Vector3(); skel.getBoneByName(name).getWorldPosition(v); return v; };
  const head = P('Head'), le = P('LeftEye'), re = P('RightEye');
  const eyes = le.clone().add(re).multiplyScalar(0.5);
  const face = head.clone(); face.y += 0.035; face.z += 0.04;
  const cam = new THREE.PerspectiveCamera(20, 1, 0.02, 50);
  const views = {
    face: () => { cam.fov = 20; cam.position.set(face.x + 0.2, face.y + 0.03, face.z + 0.62); cam.lookAt(face.x + 0.005, face.y - 0.005, face.z);
      key.position.set(face.x - 1.6, face.y + 1.4, face.z + 1.6); key.target.position.copy(face); key.intensity = 2.6; },
    eyes: () => { cam.fov = 20; cam.position.set(eyes.x, eyes.y + 0.012, eyes.z + 0.24); cam.lookAt(eyes.x, eyes.y + 0.004, eyes.z);
      key.position.set(eyes.x - 1.2, eyes.y + 1.8, eyes.z + 1.6); key.target.position.copy(eyes); key.intensity = 2.6; },
    mid: () => { cam.fov = 30; cam.position.set(0.35, 1.52, 1.55); cam.lookAt(0, 1.42, 0);
      key.position.set(-1.8, 3.2, 2.4); key.target.position.set(0, 1.3, 0); key.intensity = 2.6; },
    // ART-05e: face-on shots under a low (about 10 degrees, 7:30 sun) and a high (60 degrees, noon) directional light from the side.
    lowsun: () => { cam.fov = 18; cam.position.set(face.x + 0.03, face.y + 0.01, face.z + 0.7); cam.lookAt(face.x, face.y, face.z);
      key.position.set(face.x - 2.0, face.y + 0.35, face.z + 0.5); key.target.position.copy(face); key.intensity = 3.2; hemi.intensity = 0.25; },
    highsun: () => { cam.fov = 18; cam.position.set(face.x + 0.03, face.y + 0.01, face.z + 0.7); cam.lookAt(face.x, face.y, face.z);
      key.position.set(face.x - 0.9, face.y + 1.8, face.z + 0.6); key.target.position.copy(face); key.intensity = 3.2; hemi.intensity = 0.45; },
    // sun almost side-on (the terminator crosses the face): where the wrap tint shows
    grazing: () => { cam.fov = 18; cam.position.set(face.x + 0.03, face.y + 0.01, face.z + 0.7); cam.lookAt(face.x, face.y, face.z);
      key.position.set(face.x - 2.0, face.y + 0.12, face.z - 0.1); key.target.position.copy(face); key.intensity = 3.4; hemi.intensity = 0.2; },
    forehead: () => { cam.fov = 8; cam.position.set(face.x, face.y + 0.03, face.z + 0.7); cam.lookAt(face.x, face.y + 0.03, face.z);
      key.position.set(face.x - 2.0, face.y + 0.6, face.z + 0.5); key.target.position.copy(face); key.intensity = 3.2; hemi.intensity = 0.25; },
    foreheadR: () => { cam.fov = 8; cam.position.set(face.x, face.y + 0.03, face.z + 0.7); cam.lookAt(face.x, face.y + 0.03, face.z);
      key.position.set(face.x + 2.0, face.y + 0.6, face.z + 0.5); key.target.position.copy(face); key.intensity = 3.2; hemi.intensity = 0.25; },
    // Rim light: sun behind and above the head, camera at the side, slightly behind the ear.
    backlit: () => { cam.fov = 22; cam.position.set(head.x + 0.58, head.y + 0.02, head.z + 0.05); cam.lookAt(head.x + 0.03, head.y, head.z - 0.02);
      key.position.set(head.x - 0.35, head.y + 0.45, head.z - 2.0); key.target.position.copy(head); key.intensity = 3.2; },
  };
  const result = { ok: true, backend: active, preset, tier, heroTier, texMs, cells: [] };
  const hemiBase = hemi.intensity;

  if (mode === 'sheet') {
    const out = document.createElement('canvas'); out.id = 'sheet';
    const CW = job.cw, CH = job.ch, LBL = 24, cols = job.cols;
    out.width = CW * cols; out.height = Math.ceil(job.cells.length / cols) * (CH + LBL);
    const ctx = out.getContext('2d'); ctx.fillStyle = '#2a2a2c'; ctx.fillRect(0, 0, out.width, out.height);
    ctx.font = '16px sans-serif'; ctx.textAlign = 'center';
    renderer.setSize(CW * job.scale, CH * job.scale, false);
    for (let i = 0; i < job.cells.length; i++) {
      const c = job.cells[i];
      const swapped = setMode(c.after); setMorphs(c.morphs || {}); hemi.intensity = hemiBase; views[c.view](); cam.aspect = CW / CH; cam.updateProjectionMatrix();
      const tc = performance.now();
      await renderer.renderAsync(scene, cam);
      const x = (i % cols) * CW, y = Math.floor(i / cols) * (CH + LBL);
      ctx.drawImage(renderer.domElement, 0, 0, CW * job.scale, CH * job.scale, x, y, CW, CH);
      result.cells.push({ label: c.label, ms: Math.round(performance.now() - tc), skinMeshes: swapped, calls: renderer.info.render.drawCalls ?? renderer.info.render.calls, triangles: renderer.info.render.triangles });
      ctx.fillStyle = '#e8e4dc'; ctx.fillText(c.label, x + CW / 2, y + CH + 17);
    }
    renderer.domElement.remove(); document.body.appendChild(out);
  } else {
    // Perf: same view, before vs after, at the job size. rAF frames for job.seconds (vsync when headed),
    // then job.rounds alternating rounds of GPU-bound timing (each render followed by a 1-pixel readback,
    // which waits for the GPU) and, when the backend supports it, GPU timestamp queries. Medians.
    renderer.setSize(job.w, job.h, false);
    const perf = {};
    const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
    const px = new Uint8Array(4);
    const prep = async (view, after) => { setMode(after); setMorphs({}); views[view](); cam.aspect = job.w / job.h; cam.updateProjectionMatrix();
      for (let i = 0; i < 10; i++) await renderer.renderAsync(scene, cam); };
    for (const view of job.views) {
      const acc = { false: { bound: [], gpu: [] }, true: { bound: [], gpu: [] } };
      for (let r = 0; r < job.rounds; r++) for (const after of [false, true]) {
        await prep(view, after);
        const tb = performance.now();
        for (let i = 0; i < job.boundFrames; i++) { await renderer.renderAsync(scene, cam);
          if (active === 'webgl2') { const gl = renderer.backend.gl; gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } }
        acc[after].bound.push((performance.now() - tb) / job.boundFrames);
        if (job.timestamps) for (let i = 0; i < 20; i++) { await renderer.renderAsync(scene, cam);
          const ms = await renderer.resolveTimestampsAsync('render'); if (ms) acc[after].gpu.push(ms); }
      }
      for (const after of [false, true]) {
        await prep(view, after);
        const frames = await new Promise((resolve) => {
          const t0 = performance.now(); const times = [];
          const tick = async () => { const t = performance.now(); await renderer.renderAsync(scene, cam); times.push(t);
            if (t - t0 < job.seconds * 1000) requestAnimationFrame(tick); else resolve({ ms: t - t0, times }); };
          requestAnimationFrame(tick);
        });
        const dts = frames.times.slice(1).map((t, i) => t - frames.times[i]).sort((a, b) => a - b);
        const a = acc[after];
        perf[view + (after ? '_after' : '_before')] = { fps: +((frames.times.length - 1) / (frames.ms / 1000)).toFixed(1),
          p50Ms: +dts[Math.floor(dts.length * 0.5)].toFixed(2), p95Ms: +dts[Math.floor(dts.length * 0.95)].toFixed(2),
          boundMsPerFrame: +median(a.bound).toFixed(2), boundRounds: a.bound.map((x) => +x.toFixed(2)),
          gpuMs: a.gpu.length ? +median(a.gpu).toFixed(3) : null };
      }
    }
    result.perf = perf; result.size = [job.w, job.h];
  }
  if (active === 'webgl2') { const gl = renderer.backend.gl; const d = gl.getExtension('WEBGL_debug_renderer_info'); result.gpu = d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); }
  return result;
};
window.__ready = true;
</script></body></html>`;
}

function transpileRuntime() {
  // ART-05e: the game's own file (src/render/materials/skin.ts); runtime/skin-material.ts only re-exports it.
  const src = readFileSync(path.join(REPO_ROOT, 'src', 'render', 'materials', 'skin.ts'), 'utf8');
  const out = ts.transpileModule(src, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, verbatimModuleSyntax: true, useDefineForClassFields: true },
  });
  return out.outputText;
}

function serve(id) {
  const assetDir = path.join(ASSETS_SRC, 'out', 'characters', id);
  const skinDir = path.join(ASSETS_SRC, 'out', 'shared', 'skin');
  const threeDir = path.join(REPO_ROOT, 'node_modules', 'three');
  const runtimeJs = transpileRuntime();
  const server = createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (url === '/favicon.ico') return res.writeHead(204).end();
    if (url === '/' || url === '/index.html') return res.writeHead(200, { 'Content-Type': 'text/html' }).end(page());
    if (url === '/runtime/skin-material.js') return res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(runtimeJs);
    let file = null;
    let root = null;
    if (url.startsWith('/three/')) [file, root] = [path.join(threeDir, url.slice(7)), threeDir];
    else if (url.startsWith('/asset/')) [file, root] = [path.join(assetDir, url.slice(7)), assetDir];
    else if (url.startsWith('/skin/')) [file, root] = [path.join(skinDir, url.slice(6)), skinDir];
    try {
      if (!file || !file.startsWith(root + path.sep) || !statSync(file).isFile()) throw new Error('not found');
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
    } catch {
      res.writeHead(404).end();
    }
  });
  // ART-16: 4391, then 4392 (the ports this work may use); CHECK_PORTS=a,b overrides
  const ports = (process.env.CHECK_PORTS ?? '4391,4392').split(',').map(Number);
  return new Promise((resolve, reject) => {
    const go = (i) => {
      server.once('error', (e) => (e.code === 'EADDRINUSE' && i + 1 < ports.length ? go(i + 1) : reject(e)));
      server.listen(ports[i], '127.0.0.1', () => resolve(server));
    };
    go(0);
  });
}

const BLINK = { blink_L: 1, blink_R: 1 };

function faceCells() {
  return [
    { view: 'face', after: false, label: 'before, neutral' },
    { view: 'face', after: true, label: 'after, neutral' },
    { view: 'face', after: false, morphs: BLINK, label: 'before, blink 1' },
    { view: 'face', after: true, morphs: BLINK, label: 'after, blink 1' },
  ];
}

const SHEETS = [
  // ART-05e: wrap tuning under a low and a high sun (render with --only sun.png [--override ...]).
  { file: 'sun.png', backend: 'webgl2', preset: 'low', heroTier: '1k', job: { cols: 4, cw: 400, ch: 500, scale: 1, cells: [
    { view: 'lowsun', after: false, label: 'low sun, before' }, { view: 'lowsun', after: true, label: 'low sun, after' },
    { view: 'highsun', after: false, label: 'high sun, before' }, { view: 'highsun', after: true, label: 'high sun, after' }] } },
  { file: 'grazing.png', backend: 'webgl2', preset: 'low', heroTier: '1k', job: { cols: 3, cw: 400, ch: 500, scale: 1, cells: [
    { view: 'grazing', after: false, label: 'grazing sun, before' }, { view: 'grazing', after: true, label: 'grazing sun, after' }] } },
  { file: 'forehead.png', backend: 'webgl2', preset: 'low', heroTier: '1k', job: { cols: 4, cw: 400, ch: 400, scale: 2, cells: [
    { view: 'forehead', after: false, label: 'from left, before' }, { view: 'forehead', after: true, label: 'from left, after' },
    { view: 'foreheadR', after: false, label: 'from right, before' }, { view: 'foreheadR', after: true, label: 'from right, after' }] } },
  // Low: WebGL2, hero face textures at 1K (ADR 0005: Low uses 1K for hero faces), 960x540-class pixels.
  { file: 'face_low.png', backend: 'webgl2', preset: 'low', heroTier: '1k', job: { cells: faceCells(), cols: 4, cw: 400, ch: 500, scale: 1 } },
  { file: 'face_high.png', backend: 'webgpu', preset: 'high', heroTier: '2k', job: { cells: faceCells(), cols: 4, cw: 400, ch: 500, scale: 2 } },
  {
    file: 'eyes_blink.png', backend: 'webgl2', preset: 'low', heroTier: '1k', label: 'Low',
    job: { cols: 2, cw: 640, ch: 300, scale: 1, cells: [
      { view: 'eyes', after: false, morphs: BLINK, label: 'Low before, blink 1' }, { view: 'eyes', after: true, morphs: BLINK, label: 'Low after, blink 1' },
      { view: 'eyes', after: false, label: 'Low before, open' }, { view: 'eyes', after: true, label: 'Low after, open' }] },
  },
  {
    file: 'eyes_blink_high.png', backend: 'webgpu', preset: 'high', heroTier: '2k',
    job: { cols: 2, cw: 640, ch: 300, scale: 2, cells: [
      { view: 'eyes', after: false, morphs: BLINK, label: 'High before, blink 1' }, { view: 'eyes', after: true, morphs: BLINK, label: 'High after, blink 1' },
      { view: 'eyes', after: false, label: 'High before, open' }, { view: 'eyes', after: true, label: 'High after, open' }] },
  },
  {
    file: 'mid_low.png', backend: 'webgl2', preset: 'low', heroTier: '1k',
    job: { cols: 2, cw: 480, ch: 540, scale: 1, cells: [{ view: 'mid', after: false, label: 'Low before' }, { view: 'mid', after: true, label: 'Low after' }] },
  },
  {
    file: 'mid_high.png', backend: 'webgpu', preset: 'high', heroTier: '2k',
    job: { cols: 2, cw: 480, ch: 540, scale: 2, cells: [{ view: 'mid', after: false, label: 'High before' }, { view: 'mid', after: true, label: 'High after' }] },
  },
  {
    file: 'backlit.png', backend: 'webgpu', preset: 'high', heroTier: '2k',
    job: { cols: 3, cw: 420, ch: 420, scale: 2, cells: [{ view: 'backlit', after: false, label: 'before (backlit)' }, { view: 'backlit', after: true, label: 'High after' }] },
    extra: { backend: 'webgl2', preset: 'low', heroTier: '1k', cell: { view: 'backlit', after: true, label: 'Low after (no transmission)' } },
  },
];

async function runPage(browser, base, s, job) {
  const pg = await browser.newPage({ viewport: { width: 1920, height: 1600 } });
  const errors = [];
  pg.on('pageerror', (e) => errors.push(String(e)));
  pg.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  try {
    await pg.goto(`${base}?backend=${s.backend}&preset=${s.preset}&heroTier=${s.heroTier}&mode=${job.mode ?? 'sheet'}`);
    await pg.waitForFunction(() => window.__ready, null, { timeout: 60_000 });
    const r = await pg.evaluate((j) => window.__run(j).catch((e) => ({ ok: false, error: String(e && e.stack || e) })), job);
    return { pg, r, errors };
  } catch (e) {
    await pg.close();
    throw e;
  }
}

async function main() {
  const args = process.argv.slice(2);
  const id = args.includes('--id') ? args[args.indexOf('--id') + 1] : 'hero_m';
  if (!/^[a-z0-9_]+$/.test(id)) throw new Error(`bad id ${id}`);
  const gpu = args.includes('--gpu');
  const perfOnly = args.includes('--perf-only');
  // Tuning: --only <file,...> renders just those sheets (to --out-dir, no state update);
  // --override '{"detailStrength":2}' and --shared '{...}' change the preset parameters.
  const only = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null;
  const override = args.includes('--override') ? JSON.parse(args[args.indexOf('--override') + 1]) : null;
  const sharedOverride = args.includes('--shared') ? JSON.parse(args[args.indexOf('--shared') + 1]) : null;
  const debug = args.includes('--debug') ? args[args.indexOf('--debug') + 1] : null;
  const tuning = Boolean(only || override || sharedOverride || debug);
  const outDir = args.includes('--out-dir') ? path.resolve(args[args.indexOf('--out-dir') + 1]) : path.join(ASSETS_SRC, 'out', 'shared', 'skin', 'three');
  mkdirSync(outDir, { recursive: true });
  const server = await serve(id);
  const base = `http://127.0.0.1:${server.address().port}/`;
  const results = { id, sheets: [], perf: null };
  const outputs = [];
  let browser = null;
  let failed = 0;
  try {
    browser = await chromium.launch(
      gpu
        ? { channel: 'chrome', headless: false, args: ['--window-position=-32000,-32000', '--enable-unsafe-webgpu', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] }
        : { channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu'] },
    );
    if (!perfOnly) {
      for (const s of SHEETS.filter((x) => !only || only.includes(x.file))) {
        const job = { id, ...s.job, override, shared: sharedOverride, debug };
        if (s.extra) job.cells = [...job.cells];
        const { pg, r, errors } = await runPage(browser, base, s, job);
        let extra = null;
        if (r.ok && s.extra) {
          // A cell from another preset/backend: render it in its own page, then paste into this sheet.
          const e = await runPage(browser, base, s.extra, { id, ...s.job, cells: [s.extra.cell], cols: 1, override, shared: sharedOverride });
          if (e.r.ok) {
            await e.pg.locator('#sheet').screenshot({ path: path.join(outDir, '_extra.png') });
            extra = readFileSync(path.join(outDir, '_extra.png')).toString('base64');
          }
          errors.push(...e.errors);
          await e.pg.close();
        }
        if (r.ok && extra) {
          await pg.evaluate(async ([b64, cw, ch]) => {
            const img = new Image();
            img.src = `data:image/png;base64,${b64}`;
            await img.decode();
            const c = document.getElementById('sheet');
            c.getContext('2d').drawImage(img, cw * 2, 0, cw, ch + 24);
          }, [extra, s.job.cw, s.job.ch]);
        }
        if (r.ok) await pg.locator('#sheet').screenshot({ path: path.join(outDir, s.file) });
        await pg.close();
        if (r.ok) outputs.push(path.join(outDir, s.file));
        if (!r.ok || errors.length) failed++;
        results.sheets.push({ file: s.file, requested: s.backend, ...r, consoleErrors: errors });
        log(`  ${s.file}: ${r.ok ? `ok, backend ${r.backend}, preset ${r.preset}, skin tier ${r.tier}, cells ${r.cells.map((c) => `${c.ms}ms`).join(' ')}` : `FAILED ${r.error}`}`);
        if (errors.length) log(`    console errors: ${errors.slice(0, 3).join(' | ')}`);
      }
    }
    if (tuning) return;
    // Perf on Low (WebGL2, 960x540): mid shot (the test view) and the face close-up (worst case).
    const perfJob = { id, mode: 'perf', views: ['mid', 'face', 'eyes'], w: 960, h: 540, seconds: 3, boundFrames: 90, rounds: 4, timestamps: true };
    const { pg, r, errors } = await runPage(browser, base, { backend: 'webgl2', preset: 'low', heroTier: '1k' }, perfJob);
    await pg.close();
    results.perf = { headed: gpu, ...r, consoleErrors: errors };
    if (r.ok) for (const [k, v] of Object.entries(r.perf)) log(`  perf low ${k}: ${v.fps} fps (rAF), p50 ${v.p50Ms} ms, p95 ${v.p95Ms} ms, GPU-bound ${v.boundMsPerFrame} ms/frame (rounds ${v.boundRounds.join('/')}), GPU timestamp ${v.gpuMs ?? 'n/a'} ms`);
    else log(`  perf FAILED ${r.error}`);
  } finally {
    if (browser) await browser.close();
    server.close();
  }
  if (tuning) {
    if (failed) throw new Error(`${failed} sheet(s) failed`);
    return;
  }
  const checkFile = path.join(outDir, gpu ? 'check_gpu.json' : 'check.json');
  writeFileSync(checkFile, `${JSON.stringify(results, null, 2)}\n`);
  outputs.push(checkFile);
  if (failed) throw new Error(`${failed} sheet(s) failed`);
  const stepKey = process.env.PIPELINE_STEP_KEY;
  const stepHash = process.env.PIPELINE_INPUTS_HASH;
  if (stepKey && stepHash) {
    const desc = {};
    for (const f of outputs) desc[path.relative(REPO_ROOT, f).split(path.sep).join('/')] = await describeOutput(f);
    markDone(stepKey, stepHash, { outputs: desc, info: { perf: results.perf?.perf ?? null } });
  }
  log(`${STEP}: OK`);
}

main().catch((err) => {
  log(`${STEP} FAILED: ${err.stack || err}`);
  process.exitCode = 1;
});
