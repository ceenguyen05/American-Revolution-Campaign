// tools/check_outfit.mjs (step 98): an outfit on its character in the game's three.js (three/webgpu).
//
// Loads the character glb, the outfit glb and the animation set, binds the outfit's skinned meshes to the
// character's skeleton by bone name, hides the character's own body (the outfit carries the body with the
// hidden faces removed) and gives that body the character's skin material.
// Sheets (before = bare character, after = dressed), out/outfits/<id>/<character>/three/:
//   bind.png    front, side, back in the bind pose, before and after
//   motion.png  crouch and walk frames (25 / 50 / 75 %), before and after, to show clipping
//   close.png   upper body three-quarter and sleeve/knee close-ups (fabric detail, Low and High tiers)
//   lods.png    LOD0..LOD3 dressed
//   lods_close.png  LOD0..LOD3 chest close-up (front opening, neck and armhole edges)
//   armpit.png  both underarms, front and back, in bind, idle, walk 25/75 %, crouch and crouch forward (ART-05h)
//   edges.png   neck slit (bind, idle) and the waistcoat back strap (bind, walk)
// Perf: Low preset (WebGL2, 960x540, fabric tier 512, hero tier 1k), bare vs dressed, rAF fps + GPU-bound
// ms + GPU timestamps, medians of alternating rounds (same method as 97_check_skin, ART-05b).
// Browsers are headless (or --gpu: a real window parked at -32000,-32000) and always closed.
//
// Usage: node assets-src/pipelines/tools/check_outfit.mjs --id male-civilian-farmer [--gpu] [--only bind.png]
//        [--only a.png,b.png [--out <subfolder of three/>]]
//        [--perf-only [--outfit <path under assets-src/out>]]  Low perf only, logged, nothing written (A/B runs of a
//        kept copy of an older outfit glb, placed at the same folder depth so its fabric URIs resolve).

import { createServer } from 'node:http';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { ASSETS_SRC, REPO_ROOT, SPECS_DIR, describeOutput, log, markDone, readJson } from '../common/state.mjs';

const STEP = '98_check_outfit';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.json': 'application/json', '.png': 'image/png' };

function page() {
  return `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#2a2a2c}</style>
<script type="importmap">{"imports":{"three":"/three/build/three.webgpu.js","three/webgpu":"/three/build/three.webgpu.js","three/tsl":"/three/build/three.tsl.js","three/addons/":"/three/examples/jsm/"}}</script></head>
<body><script type="module">
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const q = new URLSearchParams(location.search);
const backend = q.get('backend') || 'webgl2', heroTier = q.get('heroTier') || '1k', fabricTier = q.get('fabricTier') || '512';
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
  const key = new THREE.DirectionalLight(0xfff1e0, 2.6); key.position.set(-1.8, 3.2, 2.4); scene.add(key); scene.add(key.target);
  const rim = new THREE.DirectionalLight(0xdde6ff, 1.0); rim.position.set(1.5, 2.5, -2.5); scene.add(rim);
  scene.add(new THREE.HemisphereLight(0xdde6ff, 0x3a3530, 0.45));
  const floor = new THREE.Mesh(new THREE.CircleGeometry(3, 48), new THREE.MeshStandardMaterial({ color: 0x2c2b29, roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2; scene.add(floor);
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((u) => u.includes('/shared/fabric/') ? u.replace('/tex/1k/', '/tex/' + fabricTier + '/') : u.replace('/tex/1k/', '/tex/' + heroTier + '/'));
  const ktx2 = new KTX2Loader(manager).setTranscoderPath('/three/examples/jsm/libs/basis/').detectSupport(renderer);
  const loader = new GLTFLoader(manager).setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
  const t0 = performance.now();
  const [hero, outfit, anim] = await Promise.all([loader.loadAsync(job.hero), loader.loadAsync(job.outfit), loader.loadAsync(job.anim)]);
  const loadMs = Math.round(performance.now() - t0);
  const root = hero.scene; scene.add(root);
  let skel = null, skinMat = null;
  root.traverse((o) => { if (o.isSkinnedMesh && !skel) skel = o.skeleton; if (o.isMesh && o.material?.name === job.character + '_skin') skinMat = o.material; });
  const byName = Object.fromEntries(skel.bones.map((b) => [b.name, b]));
  const outfitMeshes = [];
  outfit.scene.updateMatrixWorld(true);
  outfit.scene.traverse((o) => { if (o.isSkinnedMesh) outfitMeshes.push(o); });
  let unbound = 0;
  for (const m of outfitMeshes) {
    const bones = m.skeleton.bones.map((b) => { const hb = byName[b.name]; if (!hb) unbound++; return hb ?? b; });
    const s = new THREE.Skeleton(bones, m.skeleton.boneInverses);
    root.add(m); m.bind(s, m.bindMatrix); m.frustumCulled = false;
    if (m.name.endsWith('_body') && skinMat) m.material = skinMat;
  }
  const lodOf = (o) => { const r = /_LOD(\\d+)_/.exec(o.name); return r ? Number(r[1]) : 0; };
  const heroBodies = []; root.traverse((o) => { if (o.isMesh && o.name.startsWith(job.character + '_LOD') && o.name.endsWith('_body') && !outfitMeshes.includes(o)) heroBodies.push(o); });
  const setView = (dressed, lod) => {
    root.traverse((o) => { if (!o.isMesh) return; o.frustumCulled = false;
      const l = lodOf(o), isOutfit = outfitMeshes.includes(o), isHeroBody = heroBodies.includes(o);
      o.visible = l === lod && (isOutfit ? dressed : !(dressed && isHeroBody)); });
  };
    const clips = Object.fromEntries(anim.animations.map((c) => [c.name, c]));
  const rest = skel.bones.map((b) => [b.position.clone(), b.quaternion.clone(), b.scale.clone()]);
  const pose = (clip, t) => { skel.bones.forEach((b, i) => { b.position.copy(rest[i][0]); b.quaternion.copy(rest[i][1]); b.scale.copy(rest[i][2]); });
    if (!clip) { root.updateMatrixWorld(true); return; }
    if (!clips[clip]) throw new Error('clip ' + clip + ' not in the animation set');
    const m = new THREE.AnimationMixer(root); m.clipAction(clips[clip]).play(); m.update(clips[clip].duration * t); root.updateMatrixWorld(true); };
  const P = (n) => { const v = new THREE.Vector3(); byName[n].getWorldPosition(v); return v; };
  const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
  const look = (yaw, target, dist, fov, dy = 0.05) => { cam.fov = fov; const a = yaw * Math.PI / 180;
    cam.position.set(target.x + dist * Math.sin(a), target.y + dy, target.z + dist * Math.cos(a)); cam.lookAt(target); };
  // Armpit target: below the shoulder joint, toward the chest (the sleeve-to-body junction under the arm).
  const pit = (side) => { const a = P(side + 'Arm'), s2 = P('Spine2'); return a.clone().lerp(s2, 0.25).add(new THREE.Vector3(0, -0.07, 0)); };
  const views = {
    front: () => look(0, new THREE.Vector3(0, 0.95, 0), 3.6, 32), side: () => look(90, new THREE.Vector3(0, 0.95, 0), 3.6, 32),
    back: () => look(180, new THREE.Vector3(0, 0.95, 0), 3.6, 32), three_q: () => look(35, new THREE.Vector3(0, 0.95, 0), 3.6, 32),
    crouch_side: () => look(70, new THREE.Vector3(0, 0.6, 0), 3.0, 32), walk_side: () => look(80, new THREE.Vector3(0, 0.95, 0), 3.6, 32),
    upper: () => { const c = P('Spine2'); look(30, c, 1.35, 30); },
    sleeve: () => { const e = P('LeftForeArm'); look(70, e, 0.8, 30); },
    knee: () => { const k = P('LeftLeg'); look(25, k, 0.9, 30); },
    chest: () => { const c = P('Spine1'); look(0, c.add(new THREE.Vector3(0, 0.06, 0)), 0.95, 30); },
    armhole: () => { const a = P('LeftArm'); look(55, a.add(new THREE.Vector3(-0.04, -0.08, 0)), 0.6, 30); },
    mid: () => look(20, new THREE.Vector3(0, 1.0, 0), 3.0, 30),
    // ART-05h detail views: both armpits from the front, low and to the side; neck slit; waistcoat back strap.
    pit_L: () => look(60, pit('Left'), 0.62, 30, -0.12), pit_R: () => look(-60, pit('Right'), 0.62, 30, -0.12),
    pit_L_back: () => look(130, pit('Left'), 0.62, 30, -0.1), pit_R_back: () => look(-130, pit('Right'), 0.62, 30, -0.1),
    neck: () => { const n = P('Neck'); look(8, n.add(new THREE.Vector3(0, -0.07, 0)), 0.55, 30, 0.02); },
    back_upper: () => { const c = P('Spine2'); look(180, c.add(new THREE.Vector3(0, 0.08, 0)), 1.0, 30, 0.15); },
    strap_L: () => { const t = P('LeftShoulder').lerp(P('LeftArm'), 0.6).add(new THREE.Vector3(0, -0.06, 0)); look(150, t, 0.5, 30, 0.12); },
    strap_R: () => { const t = P('RightShoulder').lerp(P('RightArm'), 0.6).add(new THREE.Vector3(0, -0.06, 0)); look(-150, t, 0.5, 30, 0.12); },
  };
  pose(null); const hipsY = P('Hips').y, footY = P('LeftFoot').y, headY = P('Head').y;
  const result = { ok: true, backend: active, heroTier, fabricTier, loadMs, unbound, outfitMeshes: outfitMeshes.length, bones: { hipsY, footY, headY }, cells: [] };
  if (job.mode === 'sheet') {
    const out = document.createElement('canvas'); out.id = 'sheet';
    const CW = job.cw, CH = job.ch, LBL = 24, cols = job.cols;
    out.width = CW * cols; out.height = Math.ceil(job.cells.length / cols) * (CH + LBL);
    const ctx = out.getContext('2d'); ctx.fillStyle = '#2a2a2c'; ctx.fillRect(0, 0, out.width, out.height);
    ctx.font = '16px sans-serif'; ctx.textAlign = 'center';
    renderer.setSize(CW * job.scale, CH * job.scale, false);
    for (let i = 0; i < job.cells.length; i++) {
      const c = job.cells[i];
      pose(c.clip, c.t ?? 0.5); setView(c.dressed, c.lod ?? 0); views[c.view](); cam.aspect = CW / CH; cam.updateProjectionMatrix();
      // Skinning matrices upload once per node frame, which advances on animation frames.
      await new Promise((r) => requestAnimationFrame(r)); await new Promise((r) => requestAnimationFrame(r));
      await renderer.renderAsync(scene, cam);
      const x = (i % cols) * CW, y = Math.floor(i / cols) * (CH + LBL);
      ctx.drawImage(renderer.domElement, 0, 0, CW * job.scale, CH * job.scale, x, y, CW, CH);
      result.cells.push({ label: c.label, knee: +byName['LeftLeg'].quaternion.x.toFixed(3), kneeY: +P('LeftLeg').y.toFixed(3), calls: renderer.info.render.drawCalls ?? renderer.info.render.calls, triangles: renderer.info.render.triangles });
      ctx.fillStyle = '#e8e4dc'; ctx.fillText(c.label, x + CW / 2, y + CH + 17);
    }
    renderer.domElement.remove(); document.body.appendChild(out);
  } else {
    renderer.setSize(job.w, job.h, false);
    const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
    const px = new Uint8Array(4);
    const prep = async (view, dressed) => { pose(null); setView(dressed, 0); views[view](); cam.aspect = job.w / job.h; cam.updateProjectionMatrix();
      for (let i = 0; i < 10; i++) await renderer.renderAsync(scene, cam); };
    const perf = {};
    for (const view of job.views) {
      const acc = { false: { bound: [], gpu: [] }, true: { bound: [], gpu: [] } };
      for (let r = 0; r < job.rounds; r++) for (const dressed of [false, true]) {
        await prep(view, dressed);
        const tb = performance.now();
        for (let i = 0; i < job.boundFrames; i++) { await renderer.renderAsync(scene, cam);
          if (active === 'webgl2') { const gl = renderer.backend.gl; gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } }
        acc[dressed].bound.push((performance.now() - tb) / job.boundFrames);
        if (job.timestamps) for (let i = 0; i < 20; i++) { await renderer.renderAsync(scene, cam);
          const ms = await renderer.resolveTimestampsAsync('render'); if (ms) acc[dressed].gpu.push(ms); }
      }
      for (const dressed of [false, true]) {
        await prep(view, dressed);
        const frames = await new Promise((resolve) => { const t0 = performance.now(); const times = [];
          const tick = async () => { const t = performance.now(); await renderer.renderAsync(scene, cam); times.push(t);
            if (t - t0 < job.seconds * 1000) requestAnimationFrame(tick); else resolve({ ms: t - t0, times }); };
          requestAnimationFrame(tick); });
        const dts = frames.times.slice(1).map((t, i) => t - frames.times[i]).sort((a, b) => a - b);
        const a = acc[dressed];
        perf[view + (dressed ? '_dressed' : '_bare')] = { fps: +((frames.times.length - 1) / (frames.ms / 1000)).toFixed(1),
          p50Ms: +dts[Math.floor(dts.length * 0.5)].toFixed(2), p95Ms: +dts[Math.floor(dts.length * 0.95)].toFixed(2),
          boundMsPerFrame: +median(a.bound).toFixed(2), boundRounds: a.bound.map((x) => +x.toFixed(2)),
          gpuMs: a.gpu.length ? +median(a.gpu).toFixed(3) : null,
          calls: renderer.info.render.drawCalls ?? renderer.info.render.calls, triangles: renderer.info.render.triangles };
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

function serve() {
  const outDir = path.join(ASSETS_SRC, 'out');
  const threeDir = path.join(REPO_ROOT, 'node_modules', 'three');
  const server = createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (url === '/favicon.ico') return res.writeHead(204).end();
    if (url === '/' || url === '/index.html') return res.writeHead(200, { 'Content-Type': 'text/html' }).end(page());
    let file = null;
    let root = null;
    if (url.startsWith('/three/')) [file, root] = [path.join(threeDir, url.slice(7)), threeDir];
    else if (url.startsWith('/out/')) [file, root] = [path.join(outDir, url.slice(5)), outDir];
    try {
      if (!file || !path.resolve(file).startsWith(root + path.sep) || !statSync(file).isFile()) throw new Error('not found');
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
    } catch {
      res.writeHead(404).end();
    }
  });
  // ART-16: the pages are served on 4391, 4392 when that is taken (the ports this work is allowed to use); CHECK_PORTS=a,b overrides
  const ports = (process.env.CHECK_PORTS ?? '4391,4392').split(',').map(Number);
  return new Promise((resolve, reject) => {
    const go = (i) => {
      server.once('error', (e) => (e.code === 'EADDRINUSE' && i + 1 < ports.length ? go(i + 1) : reject(e)));
      server.listen(ports[i], '127.0.0.1', () => resolve(server));
    };
    go(0);
  });
}

const both = (cell) => [{ ...cell, dressed: false, label: `before, ${cell.label}` }, { ...cell, dressed: true, label: `after, ${cell.label}` }];

function sheets() {
  const bind = ['front', 'side', 'back'].map((v) => ({ view: v, clip: null, label: `bind ${v}` }));
  const motion = [
    { view: 'crouch_side', clip: 'loco_crouch_idle', t: 0.5, label: 'crouch' },
    { view: 'three_q', clip: 'loco_crouch_idle', t: 0.5, label: 'crouch 3/4' },
    { view: 'walk_side', clip: 'loco_walk_fwd', t: 0.25, label: 'walk 25%' },
    { view: 'walk_side', clip: 'loco_walk_fwd', t: 0.5, label: 'walk 50%' },
    { view: 'walk_side', clip: 'loco_walk_fwd', t: 0.75, label: 'walk 75%' },
  ];
  // ART-05h: arms-down idle, walk and the musket crouch are the poses that load the underarm.
  const pits = [{ clip: null, label: 'bind' }, { clip: 'loco_idle', t: 0.5, label: 'idle' }, { clip: 'loco_walk_fwd', t: 0.25, label: 'walk 25%' },
    { clip: 'loco_walk_fwd', t: 0.75, label: 'walk 75%' }, { clip: 'loco_crouch_idle', t: 0.5, label: 'crouch' }, { clip: 'loco_crouch_fwd', t: 0.5, label: 'crouch fwd' }];
  return [
    { file: 'bind.png', q: { backend: 'webgl2', heroTier: '1k', fabricTier: '512' }, job: { cols: 6, cw: 300, ch: 520, scale: 1, cells: bind.flatMap(both) } },
    { file: 'motion.png', q: { backend: 'webgl2', heroTier: '1k', fabricTier: '512' }, job: { cols: 5, cw: 320, ch: 480, scale: 1, cells: [...motion.map((c) => ({ ...c, dressed: false, label: `before, ${c.label}` })), ...motion.map((c) => ({ ...c, dressed: true, label: `after, ${c.label}` }))] } },
    { file: 'close_low.png', q: { backend: 'webgl2', heroTier: '1k', fabricTier: '512' }, job: { cols: 5, cw: 420, ch: 520, scale: 1, cells: [{ view: 'upper', dressed: true, label: 'Low: upper body' }, { view: 'sleeve', dressed: true, label: 'Low: sleeve' }, { view: 'knee', dressed: true, label: 'Low: knee band, stocking' }, { view: 'chest', dressed: true, label: 'Low: front opening' }, { view: 'armhole', dressed: true, label: 'Low: armhole, edges' }] } },
    { file: 'close_high.png', q: { backend: 'webgpu', heroTier: '2k', fabricTier: '2k' }, job: { cols: 5, cw: 420, ch: 520, scale: 2, cells: [{ view: 'upper', dressed: true, label: 'High: upper body' }, { view: 'sleeve', dressed: true, label: 'High: sleeve' }, { view: 'knee', dressed: true, label: 'High: knee band, stocking' }, { view: 'chest', dressed: true, label: 'High: front opening' }, { view: 'armhole', dressed: true, label: 'High: armhole, edges' }] } },
    { file: 'lods.png', q: { backend: 'webgl2', heroTier: '1k', fabricTier: '512' }, job: { cols: 4, cw: 300, ch: 520, scale: 1, cells: [0, 1, 2, 3].map((l) => ({ view: 'three_q', dressed: true, lod: l, label: `LOD${l}` })) } },
    { file: 'armpit.png', q: { backend: 'webgl2', heroTier: '1k', fabricTier: '512' }, job: { cols: 6, cw: 300, ch: 340, scale: 1, cells: ['pit_L', 'pit_R', 'pit_L_back', 'pit_R_back'].flatMap((v) => pits.map((p) => ({ ...p, view: v, dressed: true, label: `${p.label}, ${v.replace('pit_', '').replace('_back', ' back')}` }))) } },
    { file: 'edges.png', q: { backend: 'webgl2', heroTier: '1k', fabricTier: '512' }, job: { cols: 4, cw: 360, ch: 420, scale: 1, cells: [
      { view: 'neck', clip: null, dressed: true, label: 'neck slit, bind' }, { view: 'neck', clip: 'loco_idle', t: 0.5, dressed: true, label: 'neck slit, idle' },
      { view: 'back_upper', clip: null, dressed: true, label: 'back strap, bind' }, { view: 'back_upper', clip: 'loco_walk_fwd', t: 0.25, dressed: true, label: 'back strap, walk 25%' },
      { view: 'strap_L', clip: null, dressed: true, label: 'left back strap, bind' }, { view: 'strap_R', clip: null, dressed: true, label: 'right back strap, bind' },
      { view: 'strap_L', clip: 'loco_idle', t: 0.5, dressed: true, label: 'left back strap, idle' }, { view: 'strap_R', clip: 'loco_idle', t: 0.5, dressed: true, label: 'right back strap, idle' }] } },
    { file: 'lods_close.png', q: { backend: 'webgl2', heroTier: '1k', fabricTier: '512' }, job: { cols: 4, cw: 360, ch: 440, scale: 1, cells: [0, 1, 2, 3].map((l) => ({ view: 'chest', dressed: true, lod: l, label: `LOD${l}: front, edges` })) } },
  ];
}

async function runPage(browser, base, q, job) {
  const pg = await browser.newPage({ viewport: { width: 1920, height: 1600 } });
  const errors = [];
  pg.on('pageerror', (e) => errors.push(String(e)));
  pg.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  try {
    await pg.goto(`${base}?${new URLSearchParams(q)}`);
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
  const id = args.includes('--id') ? args[args.indexOf('--id') + 1] : 'male-civilian-farmer';
  if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`bad id ${id}`);
  const gpu = args.includes('--gpu');
  const perfOnly = args.includes('--perf-only');
  const only = perfOnly ? [] : args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null;
  const outfit = readJson(path.join(SPECS_DIR, 'outfits', `${id}.json`));
  const cid = outfit.character;
  const set = outfit.fitPoses.find((p) => p.set)?.set ?? 'loco_base';
  const urls = { hero: `/out/characters/${cid}/${cid}.glb`, outfit: `/out/outfits/${id}/${cid}/${id}.glb`, anim: `/out/anim/${set}/${set}.glb`, character: cid };
  if (perfOnly && args.includes('--outfit')) {
    const rel = args[args.indexOf('--outfit') + 1].split(path.sep).join('/');
    if (!/^[\w./-]+\.glb$/.test(rel) || rel.includes('..')) throw new Error(`bad --outfit ${rel}`);
    urls.outfit = `/out/${rel}`;
  }
  // --out <name> (with --only): write the sheets to three/<name>/ (before/after sets), nothing marked done.
  const sub = only && args.includes('--out') ? args[args.indexOf('--out') + 1] : '';
  if (sub && !/^[\w-]+$/.test(sub)) throw new Error(`bad --out ${sub}`);
  const outDir = path.join(ASSETS_SRC, 'out', 'outfits', id, cid, 'three', sub);
  mkdirSync(outDir, { recursive: true });
  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}/`;
  const results = { id, character: cid, sheets: [], perf: null };
  const outputs = [];
  let failed = 0;
  let browser = null;
  try {
    browser = await chromium.launch(gpu
      ? { channel: 'chrome', headless: false, args: ['--window-position=-32000,-32000', '--enable-unsafe-webgpu', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] }
      : { channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu'] });
    for (const s of sheets().filter((x) => !only || only.includes(x.file))) {
      const { pg, r, errors } = await runPage(browser, base, s.q, { ...urls, mode: 'sheet', ...s.job });
      if (r.ok) await pg.locator('#sheet').screenshot({ path: path.join(outDir, s.file) });
      await pg.close();
      if (r.ok) outputs.push(path.join(outDir, s.file));
      if (!r.ok || errors.length || r.unbound) failed++;
      results.sheets.push({ file: s.file, ...r, consoleErrors: errors });
      log(`  ${s.file}: ${r.ok ? `ok, bones ${JSON.stringify(r.bones)}, backend ${r.backend}, fabric tier ${r.fabricTier}, load ${r.loadMs} ms, ${r.outfitMeshes} outfit meshes, unbound bones ${r.unbound}` : `FAILED ${r.error}`}`);
      if (only && r.ok) log('    cells ' + JSON.stringify(r.cells.map((c) => [c.label, c.knee, c.kneeY])));
      if (errors.length) log(`    console errors: ${errors.slice(0, 3).join(' | ')}`);
    }
    if (!only || perfOnly) {
      const perfJob = { ...urls, mode: 'perf', views: ['mid', 'upper'], w: 960, h: 540, seconds: 3, boundFrames: 90, rounds: 4, timestamps: true };
      const { pg, r, errors } = await runPage(browser, base, { backend: 'webgl2', heroTier: '1k', fabricTier: '512' }, perfJob);
      await pg.close();
      results.perf = { headed: gpu, ...r, consoleErrors: errors };
      if (r.ok) for (const [k, v] of Object.entries(r.perf)) log(`  perf low ${k}: ${v.fps} fps (rAF), p50 ${v.p50Ms} ms, GPU-bound ${v.boundMsPerFrame} ms/frame (rounds ${v.boundRounds.join('/')}), GPU timestamp ${v.gpuMs ?? 'n/a'} ms, ${v.calls} calls, ${v.triangles} tris`);
      else { log(`  perf FAILED ${r.error}`); failed++; }
    }
  } finally {
    if (browser) await browser.close();
    server.close();
  }
  if (only) {
    if (failed) throw new Error(`${failed} sheet(s) or perf run failed`);
    if (perfOnly) log(`${STEP}: perf only (${urls.outfit}), nothing written`);
    return;
  }
  const checkFile = path.join(outDir, gpu ? 'check_gpu.json' : 'check.json');
  writeFileSync(checkFile, `${JSON.stringify(results, null, 2)}\n`);
  outputs.push(checkFile);
  if (failed) throw new Error(`${failed} sheet(s) or perf run failed`);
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
