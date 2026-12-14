// tools/check_ship.mjs: ART-13 HMS Somerset in the game's three.js (three/webgpu, WebGL2, KTX2 + meshopt), with the Boston mood sky, grade LUT and
// lit-lantern anchors from specs/env/skies.json. Loads out/ships/somerset/ship.kit.json (and the Boston kit for context). Sheets go to
// out/ships/somerset/three/<name>.png (kept out of the pack by the 'three' folder name). Perf (Low: WebGL2 960x540, tier 512, no shadows): rAF fps,
// GPU-bound ms, timestamps, calls, triangles for the ship alone and for the ship in a Boston harbour scene (LOD0, then LOD by distance).
// Headless (or --gpu: window parked at -32000,-32000); the browser is always closed. Page server on 127.0.0.1:4391 then 4392 (never 4173 or 5173).
// Usage: node assets-src/pipelines/tools/check_ship.mjs [--gpu] [--only name.png,...] [--perf-only] [--tier 1k]
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { ASSETS_SRC, REPO_ROOT, SPECS_DIR, log, readJson } from '../common/state.mjs';

const PORTS = [4391, 4392];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.json': 'application/json', '.png': 'image/png' };
const OUT = path.join(ASSETS_SRC, 'out');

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
  const skies = await (await fetch('/specs/env/skies.json')).json();
  const kits = {};
  for (const f of ['env/env.kit.json', 'env/env2.kit.json', 'env-boston/env-boston.kit.json', 'env-newyork/env-newyork.kit.json', 'ships/somerset/ship.kit.json', 'ships/transport/ship.kit.json']) { try { const r = await fetch('/out/' + f); if (r.ok) Object.assign(kits, (await r.json()).assets); } catch {} }
  const need = job.need ?? Object.keys(kits);
  const t0 = performance.now();
  const G = {}; const IMP = {};
  await Promise.all(need.filter((id) => kits[id]).map(async (id) => { G[id] = await loader.loadAsync('/out/' + kits[id].glb); if (kits[id].impostor?.glb) IMP[id] = await loader.loadAsync('/out/' + kits[id].impostor.glb); }));
  const loadMs = Math.round(performance.now() - t0);
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  const sun = new THREE.DirectionalLight(0xfff0dd, 3.0); scene.add(sun); scene.add(sun.target);
  const hemi = new THREE.HemisphereLight(0xcfe0ff, 0x4a4030, 0.5); scene.add(hemi);
  let moodName = null;
  const setMood = (name) => {
    const m = skies.moods[name]; moodName = name;
    const dir = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); };
    const L = m.light; const d = dir(L.azimuthDeg, L.elevationDeg);
    sun.position.copy(d.multiplyScalar(80)); sun.color.set(L.color); sun.intensity = L.intensity;
    hemi.color.set(m.hemisphere.sky); hemi.groundColor.set(m.hemisphere.ground); hemi.intensity = m.hemisphere.intensity;
    scene.environmentIntensity = m.envIntensity;
    scene.background = new THREE.Color(m.background.horizon);
    scene.fog = new THREE.Fog(m.fog.color, m.fog.near, m.fog.far);
    renderer.toneMappingExposure = Math.pow(2, m.exposureEV);
    if (job.shadows) { sun.castShadow = L.intensity > 0.4; sun.shadow.mapSize.set(2048, 2048); const c = sun.shadow.camera; c.left = -60; c.right = 60; c.top = 60; c.bottom = -60; c.near = 1; c.far = 220; sun.shadow.bias = -0.0004; }
  };
  const texLoad = async (name, srgb) => { const t = await ktx2.loadAsync('/out/shared/env/tex/' + tier + '/' + name + '.ktx2'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; return t; };
  const lib = (await (await fetch('/out/shared/env/env-materials.json')).json()).materials;
  const ground = async (name, w, h, tileM, y = 0, rotY = 0, tint = null) => {
    const [b, n] = await Promise.all([texLoad(name + '_base', true), texLoad(name + '_normal', false)]);
    for (const t of [b, n]) t.repeat.set(w / tileM, h / tileM);
    const f = tint ?? lib[name].suggestedFactor ?? [1, 1, 1];
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: b, normalMap: n, roughness: 0.95, metalness: 0, color: new THREE.Color().setRGB(...f, THREE.LinearSRGBColorSpace) }));
    m.rotation.x = -Math.PI / 2; m.rotation.z = rotY; m.position.y = y; m.receiveShadow = true; return m;
  };
  const grass = await ground('grass_field', 500, 500, 2.0, 0);
  const dirt = await ground('dirt_road', 500, 5.5, 2.0, 0.015);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.MeshStandardMaterial({ color: 0x1a2a38, roughness: 0.18, metalness: 0.0 })); water.rotation.x = -Math.PI / 2; water.position.y = -0.05;
  const lodOf = (o) => { const r = /_LOD(\\d+)$/.exec(o.name); return r ? Number(r[1]) : null; };
  const lit = new Map();
  const lightWindows = (g) => g.traverse((o) => { if (o.isMesh && o.material && o.material.name === 'env_window') { if (!lit.has(o.material)) { const m = o.material.clone(); m.emissive.setRGB(1.0, 0.62, 0.26); m.emissiveIntensity = 2.2; lit.set(o.material, m); } o.material = lit.get(o.material); } });
  const glow = new Map();
  const boostGlow = (g, k) => g.traverse((o) => { if (o.isMesh && o.material && /flat_(glow|ember|lamp)/.test(o.material.name)) { if (!glow.has(o.material)) { const m = o.material.clone(); m.emissiveIntensity = k; glow.set(o.material, m); } o.material = glow.get(o.material); } });
  const inst = (p) => {
    const g = new THREE.Group(); g.add(G[p.id].scene.clone(true)); g.position.set(p.x ?? 0, p.y ?? 0, p.z ?? 0); g.rotation.y = p.ry ?? 0; g.scale.setScalar(p.s ?? 1);
    const lods = []; g.traverse((o) => { const l = lodOf(o); if (l !== null) lods.push({ o, l }); if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.userData = { id: p.id, lods, imp: null };
    if (IMP[p.id]) { const im = IMP[p.id].scene.clone(true); im.visible = false; g.add(im); g.userData.imp = im; }
    if (p.lit) lightWindows(g);
    if (p.glow) boostGlow(g, p.glow);
    setLod(g, p.lod ?? 0); return g;
  };
  const setLod = (g, l) => { const lods = g.userData.lods; const max = Math.max(...lods.map((x) => x.l)); if (l === 'imp' && g.userData.imp) { for (const { o } of lods) o.visible = false; g.userData.imp.visible = true; return; } if (g.userData.imp) g.userData.imp.visible = false; const want = typeof l === 'number' ? Math.min(l, max) : 0; for (const { o, l: ol } of lods) o.visible = ol === want; };
  const objs = [];
  const clear = () => { for (const o of objs) scene.remove(o); objs.length = 0; };
  const put = (g) => { scene.add(g); objs.push(g); return g; };
  const lights = [];
  const clearLights = () => { for (const l of lights) scene.remove(l); lights.length = 0; };
  scene.add(grass); scene.add(dirt); scene.add(water);
  const cam = new THREE.PerspectiveCamera(35, 1, 0.3, 6000);
  const look = (pos, target, fov) => { cam.fov = fov; cam.position.set(...pos); cam.lookAt(new THREE.Vector3(...target)); };
  const bboxOf = (id) => kits[id].bbox;
  const frameAsset = (id, az = 0.7, el = 0.35, k = 1.15) => { const b = bboxOf(id); const c = [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2];
    const r = Math.hypot(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]) / 2; const d = r * k / Math.tan(cam.fov * Math.PI / 360);
    cam.position.set(c[0] + Math.sin(az) * Math.cos(el) * d, c[1] + Math.sin(el) * d, c[2] + Math.cos(az) * Math.cos(el) * d); cam.lookAt(new THREE.Vector3(...c)); };
  const frame = async () => { await new Promise((r) => requestAnimationFrame(r)); await new Promise((r) => requestAnimationFrame(r)); };
  // grade: sample the LUT strip written by 76_env_sky.mjs (preview PNG, same pixels as the packed KTX2), trilinear
  const lutCache = {};
  const lutFor = async (mood) => { if (lutCache[mood]) return lutCache[mood]; const img = new Image(); img.src = '/out/shared/sky/preview/' + mood + '_lut.png'; await img.decode(); const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0); return (lutCache[mood] = cx.getImageData(0, 0, img.width, img.height).data); };
  const applyLut = (d, lut, N = 32) => {
    const W = N * N, M = N - 1;
    const at = (r, g, b, c) => lut[(g * W + b * N + r) * 4 + c];
    for (let p = 0; p < d.length; p += 4) {
      const fr = d[p] / 255 * M, fg = d[p + 1] / 255 * M, fb = d[p + 2] / 255 * M;
      const r0 = Math.min(M - 1, Math.floor(fr)), g0 = Math.min(M - 1, Math.floor(fg)), b0 = Math.min(M - 1, Math.floor(fb));
      const tr = fr - r0, tg = fg - g0, tb = fb - b0;
      for (let c = 0; c < 3; c++) {
        let v = 0;
        for (let i = 0; i < 8; i++) { const dr = i & 1, dg = (i >> 1) & 1, db = (i >> 2) & 1; v += at(r0 + dr, g0 + dg, b0 + db, c) * (dr ? tr : 1 - tr) * (dg ? tg : 1 - tg) * (db ? tb : 1 - tb); }
        d[p + c] = Math.round(v);
      }
    }
  };
  const dirOf = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); };
  const skyGroup = new THREE.Group(); scene.add(skyGroup);
  const sTex = async (name) => { try { const t = await ktx2.loadAsync('/out/shared/sky/tex/' + tier + '/' + name + '.ktx2'); t.colorSpace = THREE.SRGBColorSpace; return t; } catch { return null; } };
  const mwTex = await sTex('milkyway'); const moonTex = await sTex('moon');
  const sf = (await (await fetch('/out/shared/sky/skies.json')).json()).starfield;
  const starPoints = (() => { const b = Uint8Array.from(atob(sf.records), (c) => c.charCodeAt(0)); const dv = new DataView(b.buffer); const n = sf.count; const pos = new Float32Array(n * 3), col = new Float32Array(n * 3); const tints = [[1, 0.82, 0.62], [1, 0.97, 0.92], [0.78, 0.86, 1]]; for (let i = 0; i < n; i++) { const az = dv.getUint16(i * 6, true) / 65535 * Math.PI * 2, el = dv.getInt16(i * 6 + 2, true) / 32767 * Math.PI / 2, mag = b[i * 6 + 4] / 255, t = tints[b[i * 6 + 5]]; pos[i * 3] = Math.sin(az) * Math.cos(el) * 850; pos[i * 3 + 1] = Math.sin(el) * 850; pos[i * 3 + 2] = -Math.cos(az) * Math.cos(el) * 850; const k = 0.25 + 0.75 * Math.sqrt(mag); col.set([t[0] * k, t[1] * k, t[2] * k], i * 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g; })();
  const glowTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d'); const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.08, 'rgba(255,250,235,0.95)'); g.addColorStop(0.25, 'rgba(255,220,170,0.35)'); g.addColorStop(1, 'rgba(255,200,140,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const buildSky = (c) => {
    skyGroup.clear();
    if (c.sky === false) return;
    const m = skies.moods[moodName];
    const R = 900; const geo = new THREE.SphereGeometry(R, 40, 20); const pos = geo.attributes.position; const cols = new Float32Array(pos.count * 3);
    const zen = new THREE.Color(m.background.zenith), hor = new THREE.Color(m.background.horizon), tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) { const t = Math.max(0, pos.getY(i) / R); tmp.copy(hor).lerp(zen, Math.pow(t, 0.5)); cols.set([tmp.r, tmp.g, tmp.b], i * 3); }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    const dome = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false })); dome.renderOrder = -3; skyGroup.add(dome);
    if (m.background.stars > 0) {
      if (mwTex) { const st = new THREE.Mesh(new THREE.SphereGeometry(R * 0.98, 48, 24), new THREE.MeshBasicMaterial({ map: mwTex, side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, opacity: m.background.stars, depthWrite: false, fog: false, toneMapped: false })); st.scale.x = -1; st.renderOrder = -2; skyGroup.add(st); }
      const pts = new THREE.Points(starPoints, new THREE.PointsMaterial({ size: 1.8, sizeAttenuation: false, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, opacity: Math.min(1, m.background.stars * 1.3), depthWrite: false, fog: false, toneMapped: false })); pts.renderOrder = -2; pts.frustumCulled = false; skyGroup.add(pts);
    }
    const L = m.light; const d = dirOf(L.azimuthDeg, L.elevationDeg);
    if (m.body === 'moon' && moonTex) {
      const mt = moonTex.clone(); mt.repeat.set(0.5, 1); mt.offset.set(0, 0); mt.needsUpdate = true;
      const ang = 0.52 * 2.4 * 2; const size = 2 * R * 0.95 * Math.tan(ang * Math.PI / 360);
      const sp = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: mt, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
      sp.position.copy(d).multiplyScalar(R * 0.95); sp.lookAt(0, 0, 0); sp.renderOrder = -1; skyGroup.add(sp);
    } else if (m.body === 'sun') {
      const size = R * (L.elevationDeg < 12 ? 0.55 : 0.3);
      const sp = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, opacity: L.elevationDeg < 12 ? 0.9 : 0.55 }));
      sp.position.copy(d).multiplyScalar(R * 0.95); sp.lookAt(0, 0, 0); sp.renderOrder = -1; skyGroup.add(sp);
    }
  };
  const result = { ok: true, tier, loadMs, assets: Object.keys(G).length, cells: [] };
  const buildCell = async (c) => {
    clear(); clearLights(); setMood(c.mood ?? 'noon');
    grass.visible = c.ground !== 'none' && c.ground !== 'water'; dirt.visible = !!c.road; water.visible = c.ground === 'water' || !!c.water;
    if (c.road) { dirt.position.set(c.road.x ?? 0, 0.015, c.road.z ?? 0); dirt.rotation.z = c.road.rot ?? 0; }
    for (const p of c.place ?? []) if (G[p.id]) put(inst(p));
    buildSky(c);
    for (const l of c.lamps ?? []) { const pl = new THREE.PointLight(0xffa04a, l.i ?? 6, l.d ?? 14, 1.6); pl.position.set(...l.p); scene.add(pl); lights.push(pl); }
    return c;
  };
  const shoot = async (c) => {
    cam.fov = c.fov || 35; cam.updateProjectionMatrix(); scene.updateMatrixWorld(true);
    if (c.pos && c.lookAz != null) { const dd = dirOf(c.lookAz, c.lookEl ?? 0); look(c.pos, [c.pos[0] + dd.x * 60, c.pos[1] + dd.y * 60, c.pos[2] + dd.z * 60], c.fov || 35); } else if (c.pos) look(c.pos, c.target, c.fov || 35); else frameAsset(c.id ?? c.place[0].id, c.az ?? 0.7, c.el ?? 0.35, c.k ?? 1.15);
    cam.updateProjectionMatrix(); scene.updateMatrixWorld(true);
    await frame(); await renderer.renderAsync(scene, cam);
  };
  if (job.mode === 'sheet') {
    const out = document.createElement('canvas'); out.id = 'sheet';
    const CW = job.cw, CH = job.ch, LBL = 24, cols = job.cols;
    out.width = CW * cols; out.height = Math.ceil(job.cells.length / cols) * (CH + LBL);
    const ctx = out.getContext('2d'); ctx.fillStyle = '#202224'; ctx.fillRect(0, 0, out.width, out.height); ctx.font = '15px sans-serif'; ctx.textAlign = 'center';
    renderer.setSize(CW, CH, false);
    for (let i = 0; i < job.cells.length; i++) {
      const c = job.cells[i]; cam.aspect = CW / CH;
      await buildCell(c); await shoot(c);
      const x = (i % cols) * CW, y = Math.floor(i / cols) * (CH + LBL);
      ctx.drawImage(renderer.domElement, 0, 0, CW, CH, x, y, CW, CH);
      if (c.grade !== false && moodName) { const lut = await lutFor(moodName); const img = ctx.getImageData(x, y, CW, CH); applyLut(img.data, lut); ctx.putImageData(img, x, y); }
      result.cells.push({ label: c.label, calls: renderer.info.render.drawCalls ?? renderer.info.render.calls, triangles: renderer.info.render.triangles });
      ctx.fillStyle = '#e8e4dc'; ctx.fillText(c.label, x + CW / 2, y + CH + 17);
    }
    renderer.domElement.remove(); document.body.appendChild(out);
  } else {
    // perf: one scene, every mode, 960x540
    const c = job.scene; renderer.setSize(job.w, job.h, false); cam.aspect = job.w / job.h;
    await buildCell(c); look(c.pos, c.target, c.fov); cam.updateProjectionMatrix(); scene.updateMatrixWorld(true);
    const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
    const px = new Uint8Array(4); const perf = {};
    const byDist = () => { for (const g of objs) { const d = cam.position.distanceTo(g.position); const id = g.userData.id; const th = id.startsWith('ship_') ? [130, 380, 900] : id.startsWith('tree_') ? [26, 75] : id.startsWith('bldg_') || id.startsWith('lm_') || id.startsWith('bos_') ? [35, 90] : [14, 40]; setLod(g, d < th[0] ? 0 : d < th[1] ? 1 : (th[2] && d >= th[2] && g.userData.imp) ? 'imp' : (!th[2] && g.userData.imp) ? 'imp' : 2); } };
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
      perf[mode] = { objects: objs.length, fps: +((frames.times.length - 1) / (frames.ms / 1000)).toFixed(1), p50Ms: +dts[Math.floor(dts.length * 0.5)].toFixed(2), p95Ms: +dts[Math.floor(dts.length * 0.95)].toFixed(2), boundMsPerFrame: +median(bound).toFixed(2), boundRounds: bound.map((x) => +x.toFixed(2)), gpuMs: gpu.length ? +median(gpu).toFixed(3) : null, calls: renderer.info.render.drawCalls ?? renderer.info.render.calls, triangles: renderer.info.render.triangles };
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
  const threeDir = path.join(REPO_ROOT, 'node_modules', 'three');
  const server = createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (url === '/favicon.ico') return res.writeHead(204).end();
    if (url === '/' || url === '/index.html') return res.writeHead(200, { 'Content-Type': 'text/html' }).end(page());
    let file = null, root = null;
    if (url.startsWith('/three/')) [file, root] = [path.join(threeDir, url.slice(7)), threeDir];
    else if (url.startsWith('/out/')) [file, root] = [path.join(OUT, url.slice(5)), OUT];
    else if (url.startsWith('/specs/')) [file, root] = [path.join(SPECS_DIR, url.slice(7)), SPECS_DIR];
    try {
      if (!file || !path.resolve(file).startsWith(root + path.sep) || !statSync(file).isFile()) throw new Error('nf');
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
    } catch { res.writeHead(404).end(); }
  });
  return new Promise((resolve, reject) => {
    let tries = 0;
    const go = () => { const port = PORTS[tries % PORTS.length]; server.once('error', (e) => { if (e.code === 'EADDRINUSE' && tries++ < 40) setTimeout(go, 3000); else reject(e); }); server.listen(port, '127.0.0.1', () => { server.port = port; resolve(server); }); };
    go();
  });
}

const needOf = (job) => { const ids = new Set(); for (const c of job.cells ?? [job.scene]) { if (c.id) ids.add(c.id); for (const p of c.place ?? []) ids.add(p.id); } return [...ids]; };
const kitFiles = ['env/env.kit.json', 'env/env2.kit.json', 'env-boston/env-boston.kit.json', 'env-newyork/env-newyork.kit.json', 'ships/somerset/ship.kit.json', 'ships/transport/ship.kit.json'];
function allKit() {
  const out = {};
  for (const f of kitFiles) { const p = path.join(OUT, f); if (existsSync(p)) Object.assign(out, readJson(p).assets); }
  return out;
}

const SHIP = process.argv.includes('--ship') ? process.argv[process.argv.indexOf('--ship') + 1] : 'ship_hms_somerset'; // ART-32: --ship ship_merchant_transport
// ship anchor (glTF space, local) -> world for a placement { x, z, ry }
const toWorld = (p, a) => { const c = Math.cos(p.ry ?? 0), sn = Math.sin(p.ry ?? 0); return [p.x + a[0] * c + a[2] * sn, (p.y ?? 0) + a[1], p.z - a[0] * sn + a[2] * c]; };
function lampsFor(kit, p, strength = 1) {
  const A = kit[SHIP]?.anchors?.lights ?? [];
  return A.map((l) => ({ p: toWorld(p, l.p), i: (l.kind === 'stern' ? 22 : 9) * strength, d: l.kind === 'stern' ? 40 : 22 }));
}
export function sheets() {
  const kit = allKit();
  const ship = (x, z, ry = 0, extra = {}) => ({ id: SHIP, x, z, ry, glow: 2.2, ...extra });
  const night = (label, pos, target, fov, extra = {}) => { const p = ship(0, 0, extra.ry ?? 0); return { mood: 'night_moonrise', ground: 'water', place: [p], lamps: lampsFor(kit, p), pos, target, fov, label, ...extra }; };
  const day = (label, pos, target, fov, mood = 'noon', extra = {}) => ({ mood, ground: 'water', place: [ship(0, 0, extra.ry ?? 0, { glow: 0 })], pos, target, fov, label, ...extra });
  const strip = [ship(-111, 0, 0, { lod: 0, glow: 0 }), ship(-37, 0, 0, { lod: 1, glow: 0 }), ship(37, 0, 0, { lod: 2, glow: 0 }), ship(111, 0, 0, { lod: 'imp', glow: 0 })];
  const out = [];
  if (SHIP === 'ship_merchant_transport') {
    // ART-32: the merchant transport off the Hudson quay (ny_quay's end at the origin, the ship 28 m beyond it, bow to the south)
    const quay = { id: 'ny_quay', x: 14, z: 0, ry: Math.PI / 2 };
    const qs = (extra = {}) => ({ id: SHIP, x: -4, z: 0, ry: 0, glow: 0, ...extra });
    const cell = (label, pos, target, fov, mood = 'noon', extra = {}) => ({ mood, ground: 'water', place: [qs(extra.ship ?? {}), ...(extra.quay === false ? [] : [quay])], pos, target, fov, label, ...extra });
    out.push({ file: 'transport_day.png', job: { cols: 2, cw: 900, ch: 506, cells: [
      cell('Starboard beam at 60 m, noon', [4, 5, 62], [0, 8, 0], 42),
      cell('From the quay end at 26 m, looking out at the ship', [20, 3.2, 10], [-3, 7, 0], 58, 'morning'),
      cell('Port bow quarter at 48 m, morning', [38, 6, -28], [4, 8, 0], 46, 'morning'),
      cell('Stern at 34 m, noon', [-40, 6, 6], [-14, 6, 0], 50),
    ] } });
    out.push({ file: 'transport_lods.png', job: { cols: 2, cw: 900, ch: 440, cells: [0, 1, 2].map((lod) => cell('LOD' + lod, [10, 6, 80], [0, 9, 0], 40, 'morning', { quay: false, ship: { lod } })) } });
    return out;
  }
  out.push({ file: 'somerset_night.png', job: { cols: 2, cw: 900, ch: 506, cells: [
    night('Starboard beam at 70 m, moonrise (22:00): ochre gunport band, lit stern, riding lamps', [12, 3.5, 74], [0, 12, 0], 44),
    night('Stern quarter at 60 m: lit transom windows and three stern lanterns', [-58, 5.5, 34], [-10, 9, 0], 46),
    night('From a boat at 18 m, looking up the side', [-3, 1.4, 20], [-1, 6.5, 6.6], 62),
    night('Bow quarter at 65 m: beakhead, cable into the water, bowsprit', [60, 4.5, 34], [12, 9, 0], 46),
  ] } });
  out.push({ file: 'somerset_day.png', job: { cols: 2, cw: 900, ch: 506, cells: [
    day('Starboard beam at 90 m, noon', [10, 6, 92], [0, 14, 0], 42),
    day('Port bow quarter at 70 m, morning', [58, 8, -34], [8, 12, 0], 46, 'morning'),
    day('Deck and tops from above, 40 m', [-14, 36, 38], [-2, 8, 0], 52),
    day('Stern at 38 m, noon', [-55, 8, 6], [-24, 7, 0], 50),
  ] } });
  const lodCell = (label, lod) => day(label, [14, 8, 118], [0, 16, 0], 44, 'morning', { place: [ship(0, 0, 0, { lod, glow: 0 })] });
  out.push({ file: 'somerset_lods.png', job: { cols: 2, cw: 900, ch: 440, cells: [lodCell('LOD0 (14.7k tris, inside about 130 m)', 0), lodCell('LOD1 (5.6k tris, to about 380 m)', 1), lodCell('LOD2 (1.6k tris, to about 900 m)', 2), lodCell('Ring impostor (2 crossed quads, beyond 900 m)', 'imp')] } });
  const p1 = ship(0, 0, 0.5, { lod: 1 });
  out.push({ file: 'somerset_far.png', job: { cols: 1, cw: 1500, ch: 520, cells: [{ mood: 'night_moonrise', ground: 'water', place: [p1, ship(310, -520, 1.2, { lod: 'imp' })], lamps: lampsFor(kit, p1), pos: [-170, 7, 170], target: [0, 15, 0], fov: 34, label: 'Title-scene distance: LOD1 at about 240 m with its lanterns lit, a second ship as the ring impostor at about 900 m, harbour at moonrise' }] } });
  return out;
}

export function perfScenes(kit) {
  const p = (x, z, ry, extra = {}) => ({ id: SHIP, x, z, ry, glow: 4, ...extra });
  const wharf = ['lm_wharf_pier_a', 'lm_wharf_pier_b'].filter((id) => kit[id]);
  const bos = [...wharf.map((id, i) => ({ id, x: -30 + i * 20, z: 40, ry: -Math.PI / 2 })), ...(kit.lm_old_north_church ? [{ id: 'lm_old_north_church', x: -60, z: 180, ry: Math.PI }] : [])];
  return [
    { name: 'ship_alone_close', scene: { mood: 'night_moonrise', ground: 'water', place: [p(0, 0, 0)], lamps: lampsFor(kit, p(0, 0, 0)), pos: [10, 3.5, 60], target: [0, 12, 0], fov: 58, label: 'perf' } },
    { name: 'harbour_two_ships', scene: { mood: 'night_moonrise', ground: 'water', place: [p(0, -90, 0.1), p(-180, -420, 0.6), ...bos], lamps: lampsFor(kit, p(0, -90, 0.1)), pos: [-30, 1.7, 40], target: [0, 14, -90], fov: 62, label: 'perf' } },
  ];
}

async function main() {
  const args = process.argv.slice(2);
  const gpu = args.includes('--gpu');
  const perfOnly = args.includes('--perf-only');
  const only = perfOnly ? [] : args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null;
  const tier = args.includes('--tier') ? args[args.indexOf('--tier') + 1] : '1k';
  const outDir = path.join(OUT, 'ships', SHIP === 'ship_merchant_transport' ? 'transport' : 'somerset', 'three');
  mkdirSync(outDir, { recursive: true });
  
  const server = await serve();
  const base = `http://127.0.0.1:${server.port}/`;
  const results = { sheets: [], perf: null };
  let browser = null, failed = 0;
  try {
    browser = await chromium.launch(gpu ? { channel: 'chrome', headless: false, args: ['--window-position=-32000,-32000', '--enable-unsafe-webgpu', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] } : { channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu'] });
    const run = async (tr, job) => {
      const pg = await browser.newPage({ viewport: { width: 1920, height: 2400 } });
      const errors = [];
      pg.on('pageerror', (e) => errors.push(String(e)));
      pg.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      await pg.goto(`${base}?tier=${tr}`);
      await pg.waitForFunction(() => window.__ready, null, { timeout: 60_000 });
      job.need ??= needOf(job);
      const r = await pg.evaluate((j) => window.__run(j).catch((e) => ({ ok: false, error: String((e && e.stack) || e) })), job);
      return { pg, r, errors };
    };
    const all = sheets();
    for (const s of all.filter((x) => !only || only.includes(x.file))) {
      const { pg, r, errors } = await run(s.tier ?? tier, { mode: 'sheet', ...s.job });
      if (r.ok) await pg.locator('#sheet').screenshot({ path: path.join(outDir, s.file) });
      await pg.close();
      if (!r.ok || errors.length) failed++;
      results.sheets.push({ file: s.file, ...r, consoleErrors: errors });
      log(`  ${s.file}: ${r.ok ? `ok, ${r.assets} assets loaded in ${r.loadMs} ms, calls ${r.cells.map((c) => c.calls).join('/')}, tris ${r.cells.map((c) => c.triangles).join('/')}` : `FAILED ${r.error}`}`);
      if (errors.length) log(`    console errors: ${errors.slice(0, 3).join(' | ')}`);
    }
    if (!only || perfOnly) {
            for (const ps of perfScenes(allKit())) {
        const { pg, r, errors } = await run('512', { mode: 'perf', modes: ['lod0', 'lodByDistance'], w: 960, h: 540, seconds: 3, boundFrames: 60, rounds: 4, timestamps: true, shadows: false, ...ps });
        await pg.close();
        results.perf = { ...(results.perf ?? {}), [ps.name]: { headed: gpu, ...r, consoleErrors: errors } };
        if (r.ok) for (const [k, v] of Object.entries(r.perf)) log(`  perf low ${ps.name} ${k}: ${v.objects} objects, ${v.fps} fps (rAF), p50 ${v.p50Ms} ms, GPU-bound ${v.boundMsPerFrame} ms/frame (rounds ${v.boundRounds.join('/')}), GPU timestamp ${v.gpuMs ?? 'n/a'} ms, ${v.calls} calls, ${v.triangles} tris; ${r.gpu}`);
        else { log(`  perf ${ps.name} FAILED ${r.error}`); failed++; }
      }
    }
  } finally {
    if (browser) await browser.close();
    server.close();
  }
  if (!only) writeFileSync(path.join(outDir, gpu ? 'check_gpu.json' : 'check.json'), `${JSON.stringify(results, null, 2)}\n`);
  if (failed) throw new Error(`${failed} sheet(s) or perf run failed`);
  log('check_ship: OK');
}
main().catch((e) => { log(`check_ship FAILED: ${e.stack || e}`); process.exitCode = 1; });
