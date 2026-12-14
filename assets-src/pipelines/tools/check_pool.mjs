// tools/check_pool.mjs (step 99): character pools in the game's three.js (three/webgpu), ART-06.
//
// Builds dressed pool members the way the engine is meant to (README "Character pools"): per member a
// clone of the head glb (its skeleton), the outfit's skinned meshes bound to that skeleton by bone name
// with the head's skin material on the outfit body, the base character's LOD2/3 face parts, garment
// materials cloned per colourway (material.color / sheenColor from the manifest), one AnimationMixer.
// Groups come from runtime/pool-pick.ts (the seeded pick E-11c uses), so the sheets show exactly what a
// mission group will look like.
// Sheets, out/pools/three/:
//   faces.png         every head of the library, LOD0, three-quarter and front
//   colorways.png     one head in every colourway, full body
//   g-concord.png     M12 g-concord (14, column of twos): the two Black militiamen of R-E §9 (S-58)
//   g-militia-line.png  M11 g-militia-line (20, one rank)
//   lods.png          one member at LOD0..LOD3
// Perf (Low: WebGL2 960x540, fabric tier 512, head tier 512): the 20-man M11 line at 12 m, all LOD0
// and LOD by distance, mixers updating; rAF fps, GPU-bound ms, GPU timestamps, calls, triangles.
// Headless (or --gpu: a real window parked at -32000,-32000); the browser is always closed. The page
// server listens on 127.0.0.1:4395.
//
// Usage: node assets-src/pipelines/tools/check_pool.mjs [--gpu] [--only faces.png,...] [--perf-only]

import { createServer } from 'node:http';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { ASSETS_SRC, REPO_ROOT, describeOutput, log, markDone, readJson } from '../common/state.mjs';
import { pickGroup } from '../runtime/pool-pick.ts';

const STEP = '99_check_pool';
const PORT = Number((process.env.CHECK_PORTS ?? '4391').split(',')[0]); // ART-16: 4391 (4392 via CHECK_PORTS), was 4395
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
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const q = new URLSearchParams(location.search);
const backend = q.get('backend') || 'webgl2', headTier = q.get('headTier') || '512', fabricTier = q.get('fabricTier') || '512';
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
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0x2c2b29, roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2; scene.add(floor);
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((u) => u.includes('/shared/fabric/') ? u.replace('/tex/1k/', '/tex/' + fabricTier + '/') : u.replace('/tex/1k/', '/tex/' + headTier + '/'));
  const ktx2 = new KTX2Loader(manager).setTranscoderPath('/three/examples/jsm/libs/basis/').detectSupport(renderer);
  const loader = new GLTFLoader(manager).setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
  const M = job.manifest;
  const outfitIds = Object.keys(M.outfits); // ART-25: a pool may wear several outfits (one per colourway) and a colourway may hide parts (a hat)
  const headIds = [...new Set(job.groups.flatMap((g) => g.members.map((e) => e.head)))].sort();
  const t0 = performance.now();
  const [base, anim, ...rest] = await Promise.all([loader.loadAsync('/out/' + M.base.glb),
    loader.loadAsync(job.anim), ...outfitIds.map((o) => loader.loadAsync('/out/' + M.outfits[o].glb)), ...headIds.map((h) => loader.loadAsync('/out/' + M.heads[h].glb)),
    ...headIds.map((h) => (M.heads[h].hair ? loader.loadAsync('/out/' + M.heads[h].hair.glb) : null))]);
  const outfitGltf = Object.fromEntries(outfitIds.map((o, i) => [o, rest[i]]));
  const heads = rest.slice(outfitIds.length, outfitIds.length + headIds.length);
  const hairGltf = Object.fromEntries(headIds.map((h, i) => [h, rest[outfitIds.length + headIds.length + i]])); // ART-26: hair meshes live in their own glb
  const loadMs = Math.round(performance.now() - t0);
  const headGltf = Object.fromEntries(headIds.map((h, i) => [h, heads[i]]));
  const clips = Object.fromEntries(anim.animations.map((c) => [c.name, c]));
  const outfitMeshes = {}; for (const oid of outfitIds) { outfitMeshes[oid] = []; outfitGltf[oid].scene.updateMatrixWorld(true); outfitGltf[oid].scene.traverse((o) => { if (o.isSkinnedMesh) outfitMeshes[oid].push(o); }); }
  const baseFace = []; base.scene.updateMatrixWorld(true);
  base.scene.traverse((o) => { if (o.isSkinnedMesh && /_LOD[23]_/.test(o.name) && !o.name.endsWith('_body')) baseFace.push(o); });
  // Garment materials per colourway (shared by every member in that colourway).
  const partOfMat = Object.fromEntries(outfitIds.flatMap((oid) => Object.entries(M.outfits[oid].materials).map(([p, m]) => [m, p])));
  const cwMats = {};
  const matFor = (orig, cw) => { const part = partOfMat[orig.name]; if (!part || !M.colorways[cw].parts[part]) return orig;
    const k = cw + '/' + part; if (!cwMats[k]) { const c = M.colorways[cw].parts[part]; const m = orig.clone();
      m.color.setRGB(...c.baseColorFactor); if (c.sheenColorFactor && m.sheenColor) m.sheenColor.setRGB(...c.sheenColorFactor); cwMats[k] = m; }
    return cwMats[k]; };
  const lodOf = (o) => { const r = /_LOD(\\d+)_/.exec(o.name); return r ? Number(r[1]) : 0; };
  const build = (entry) => {
    const root = SkeletonUtils.clone(headGltf[entry.head].scene);
    let skel = null, skin = null; const meshes = [];
    root.traverse((o) => { if (o.isSkinnedMesh) { skel ??= o.skeleton; meshes.push(o); } if (o.isMesh && o.material?.name === M.heads[entry.head].skinMaterial) skin = o.material; });
    const byName = Object.fromEntries(skel.bones.map((b) => [b.name, b]));
    let unbound = 0;
    const add = (src, mat) => { const m = new THREE.SkinnedMesh(src.geometry, mat); m.name = src.name;
      const bones = src.skeleton.bones.map((b) => { const hb = byName[b.name]; if (!hb) unbound++; return hb ?? b; });
      root.add(m); m.bind(new THREE.Skeleton(bones, src.skeleton.boneInverses), src.bindMatrix); meshes.push(m); };
    const hide = M.colorways[entry.colorway].hide ?? [];
    for (const s of outfitMeshes[entry.outfit]) { if (hide.some((p) => s.name.endsWith('_' + p))) continue; add(s, s.name.endsWith('_body') ? skin : matFor(s.material, entry.colorway)); }
    for (const s of baseFace) add(s, s.material);
    const hg = hairGltf[entry.head];
    if (hg) { hg.scene.updateMatrixWorld(true); hg.scene.traverse((o) => { if (o.isSkinnedMesh) add(o, o.material); }); }
    for (const m of meshes) m.frustumCulled = false;
    const sc = M.heads[entry.head].scale ?? 1; // ART-25: a child head scales the whole member
    if (sc !== 1) root.scale.setScalar(sc);
    const mixer = new THREE.AnimationMixer(root);
    return { root, meshes, mixer, unbound, entry };
  };
  const setLod = (mem, lod) => { for (const m of mem.meshes) m.visible = lodOf(m) === lod; };
  const people = [];
  const place = (g) => g.members.map((e, i) => { const p = build(e);
    const col = g.formation === 'column' ? i % 2 : i, row = g.formation === 'column' ? Math.floor(i / 2) : 0;
    const sp = g.formation === 'column' ? 0.9 : 0.75;
    p.root.position.set((col - (g.formation === 'column' ? 0.5 : (g.members.length - 1) / 2)) * sp, 0, -row * 1.1);
    const a = p.mixer.clipAction(clips[g.clip ?? 'loco_idle']); a.play(); p.mixer.setTime((i * 0.37) % clips[g.clip ?? 'loco_idle'].duration);
    scene.add(p.root); people.push(p); return p; });
  const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 200);
  const look = (pos, target, fov) => { cam.fov = fov; cam.position.set(...pos); cam.lookAt(new THREE.Vector3(...target)); };
  const lodByDistance = (th) => { for (const p of people) { const d = cam.position.distanceTo(p.root.position);
    setLod(p, d < th[0] ? 0 : d < th[1] ? 1 : d < th[2] ? 2 : 3); } };
  const clear = () => { for (const p of people) scene.remove(p.root); people.length = 0; };
  const result = { ok: true, backend: active, headTier, fabricTier, loadMs, heads: headIds.length, cells: [] };
  const frame = async () => { await new Promise((r) => requestAnimationFrame(r)); await new Promise((r) => requestAnimationFrame(r)); };
  if (job.mode === 'sheet') {
    const out = document.createElement('canvas'); out.id = 'sheet';
    const CW = job.cw, CH = job.ch, LBL = 24, cols = job.cols;
    out.width = CW * cols; out.height = Math.ceil(job.cells.length / cols) * (CH + LBL);
    const ctx = out.getContext('2d'); ctx.fillStyle = '#2a2a2c'; ctx.fillRect(0, 0, out.width, out.height);
    ctx.font = '15px sans-serif'; ctx.textAlign = 'center';
    renderer.setSize(CW * job.scale, CH * job.scale, false);
    for (let i = 0; i < job.cells.length; i++) {
      const c = job.cells[i];
      clear(); const ps = place(job.groups[c.group]);
      for (const p of ps) { p.mixer.update(0); setLod(p, c.lod ?? 0); }
      scene.updateMatrixWorld(true);
      const head = new THREE.Vector3(); ps[c.focus ?? 0].root.getObjectByName('Head')?.getWorldPosition(head);
      const t = c.target === 'head' ? [head.x, head.y + 0.05, head.z] : c.target;
      const pos = c.target === 'head' ? [head.x + c.offset[0], head.y + c.offset[1], head.z + c.offset[2]] : c.pos;
      look(pos, t, c.fov); cam.aspect = CW / CH; cam.updateProjectionMatrix();
      if (c.lodByDistance) lodByDistance(c.lodByDistance);
      await frame(); await renderer.renderAsync(scene, cam);
      const x = (i % cols) * CW, y = Math.floor(i / cols) * (CH + LBL);
      ctx.drawImage(renderer.domElement, 0, 0, CW * job.scale, CH * job.scale, x, y, CW, CH);
      result.cells.push({ label: c.label, calls: renderer.info.render.drawCalls ?? renderer.info.render.calls, triangles: renderer.info.render.triangles, unbound: ps.reduce((s, p) => s + p.unbound, 0) });
      ctx.fillStyle = '#e8e4dc'; ctx.fillText(c.label, x + CW / 2, y + CH + 17);
    }
    renderer.domElement.remove(); document.body.appendChild(out);
  } else {
    renderer.setSize(job.w, job.h, false);
    const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
    const px = new Uint8Array(4);
    clear(); place(job.groups[0]);
    look(job.pos, job.target, 40); cam.aspect = job.w / job.h; cam.updateProjectionMatrix();
    const clock = new THREE.Clock();
    const tick = () => { const dt = Math.min(clock.getDelta(), 0.05); for (const p of people) p.mixer.update(dt); };
    const perf = {};
    for (const mode of job.modes) {
      const apply = () => mode === 'lod0' ? people.forEach((p) => setLod(p, 0)) : lodByDistance(job.lodByDistance);
      apply(); for (let i = 0; i < 10; i++) { tick(); await renderer.renderAsync(scene, cam); }
      const bound = [], gpu = [];
      for (let r = 0; r < job.rounds; r++) {
        const tb = performance.now();
        for (let i = 0; i < job.boundFrames; i++) { tick(); await renderer.renderAsync(scene, cam);
          if (active === 'webgl2') { const gl = renderer.backend.gl; gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } }
        bound.push((performance.now() - tb) / job.boundFrames);
        if (job.timestamps) for (let i = 0; i < 20; i++) { tick(); await renderer.renderAsync(scene, cam);
          const ms = await renderer.resolveTimestampsAsync('render'); if (ms) gpu.push(ms); }
      }
      const frames = await new Promise((resolve) => { const t0 = performance.now(); const times = [];
        const step = async () => { const t = performance.now(); tick(); await renderer.renderAsync(scene, cam); times.push(t);
          if (t - t0 < job.seconds * 1000) requestAnimationFrame(step); else resolve({ ms: t - t0, times }); };
        requestAnimationFrame(step); });
      const dts = frames.times.slice(1).map((t, i) => t - frames.times[i]).sort((a, b) => a - b);
      const lods = [0, 0, 0, 0]; for (const p of people) lods[lodOf(p.meshes.find((m) => m.visible))]++;
      perf[mode] = { members: people.length, lods, fps: +((frames.times.length - 1) / (frames.ms / 1000)).toFixed(1),
        p50Ms: +dts[Math.floor(dts.length * 0.5)].toFixed(2), p95Ms: +dts[Math.floor(dts.length * 0.95)].toFixed(2),
        boundMsPerFrame: +median(bound).toFixed(2), boundRounds: bound.map((x) => +x.toFixed(2)), gpuMs: gpu.length ? +median(gpu).toFixed(3) : null,
        calls: renderer.info.render.drawCalls ?? renderer.info.render.calls, triangles: renderer.info.render.triangles };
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
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(PORT, '127.0.0.1', () => resolve(server));
  });
}

/** Slice groups (mission id, group id, size, formation) the sheets and perf use; members from the seeded pick. */
const BACKLOG_POOLS = ['continental-officer', 'redcoat-officer', 'continental-sergeant', 'continental-artillery', 'continental-dragoon', 'british-dragoon', 'redcoat-grenadier', 'redcoat-drummer', 'militia-winter', 'civilian-gentleman', 'militia-officer', 'sailor', 'civilian-artisan', 'french-officer', 'oneida-man', 'seneca-man', 'mohawk-man', 'oneida-woman', 'haudenosaunee-trade-cloth', 'haudenosaunee-trade-cloth-f', 'lenape-man', 'lenape-woman', 'lenape-plain', 'lenape-plain-f', 'ulster-emigrant', 'ulster-emigrant-f', 'highland-soldier', 'packhorse-driver', 'civilian-surtout', 'militia-minuteman', 'naval-watch', 'civilian-boy', 'virginia-provincial', 'french-marine', 'canadian-militia', 'trade-cloth-man', 'tea-party-man', 'civilian-gown', 'militia-farmer', 'militia-summer'];

function groups() {
  const farmer = readJson(path.join(ASSETS_SRC, 'out', 'pools', 'civilian-farmer', 'civilian-farmer.pool.json'));
  const militia = readJson(path.join(ASSETS_SRC, 'out', 'pools', 'militia-man', 'militia-man.pool.json'));
  const g = (m, mission, id, count, formation, clip) => ({ manifest: m, mission, id, formation, clip, ...pickGroup(m, mission, id, count) });
  const concord = g(farmer, 'a4-north-bridge', 'g-concord', 14, 'column', 'loco_idle');
  const line = g(militia, 'a4-lexington-green', 'g-militia-line', 20, 'line', 'loco_idle');
  // Faces: one member per head; colourways: one head in every colourway.
  const heads = Object.keys(farmer.heads).sort();
  const faces = { manifest: farmer, id: 'faces', formation: 'line', clip: 'loco_idle',
    members: heads.map((h) => farmer.entries.find((e) => e.head === h && e.colorway === 'cw-cloth-colour')) };
  const cws = Object.keys(farmer.colorways).sort();
  const colorways = { manifest: farmer, id: 'colorways', formation: 'line', clip: 'loco_idle',
    members: cws.map((c) => farmer.entries.find((e) => e.head === 'pool_m05' && e.colorway === c)) };
  // ART-07: the British pools (M12: g-percy battalion companies, g-light-column, g-percy-guns).
  const pool = (id) => readJson(path.join(ASSETS_SRC, 'out', 'pools', id, `${id}.pool.json`));
  const rcLine = pool('redcoat-line-infantry');
  const rcLight = pool('redcoat-light-infantry');
  const rcGun = pool('redcoat-gunner');
  const percy = g(rcLine, 'a4-north-bridge', 'g-percy', 24, 'line', 'loco_idle');
  const lightCol = g(rcLight, 'a4-north-bridge', 'g-light-column', 28, 'column', 'loco_idle');
  const guns = g(rcGun, 'a4-north-bridge', 'g-percy-guns', 6, 'line', 'loco_idle');
  const rcCws = (m, head) => Object.keys(m.colorways).sort().map((c) => m.entries.find((e) => e.head === head && e.colorway === c));
  const rcLineCws = { manifest: rcLine, id: 'rc-line-colorways', formation: 'line', clip: 'loco_idle', members: rcCws(rcLine, 'pool_m01') };
  const rcLightCws = { manifest: rcLight, id: 'rc-light-colorways', formation: 'line', clip: 'loco_idle', members: rcCws(rcLight, 'pool_m02') };
  const rcLine_heads = Object.keys(rcLine.heads).sort();
  const rcFaces = { manifest: rcLine, id: 'rc-faces', formation: 'line', clip: 'loco_idle', members: rcLine_heads.map((h) => rcLine.entries.find((e) => e.head === h && e.colorway === 'cw-4th')) };
  const rcLightFaces = { manifest: rcLight, id: 'rc-light-faces', formation: 'line', clip: 'loco_idle', members: rcLine_heads.map((h) => rcLight.entries.find((e) => e.head === h && e.colorway === 'cw-23rd')) };
  // ART-21: the character backlog pools, one head in every colourway (cast-<pool>.png).
  const backlog = {};
  for (const id of BACKLOG_POOLS) {
    const m = pool(id);
    const head = Object.keys(m.heads).sort()[1] ?? Object.keys(m.heads)[0];
    backlog[id] = { manifest: m, id, formation: 'line', clip: 'loco_idle', members: Object.keys(m.colorways).sort().map((c) => m.entries.find((e) => e.head === head && e.colorway === c)) };
  }
  return { backlog, rcLine_heads, rcFaces, rcLightFaces, farmer, militia, concord, line, faces, colorways, heads, cws, rcLine, rcLight, rcGun, percy, lightCol, guns, rcLineCws, rcLightCws };
}

function sheets(G) {
  const strip = (g) => ({ formation: g.formation, clip: g.clip, members: g.members });
  const n = G.heads.length;
  const W = (n - 1) * 0.75;
  return [
    { file: 'faces.png', manifest: G.farmer, groups: [strip(G.faces)], job: { cols: n, cw: 260, ch: 330, scale: 1, cells: [
      ...G.heads.map((h, i) => ({ group: 0, focus: i, target: 'head', offset: [0.35, 0.02, 0.62], fov: 24, label: `${h} (${G.farmer.heads[h].ancestry}, tone ${G.farmer.heads[h].skinTone}, ${G.farmer.heads[h].ageYears})` })),
      ...G.heads.map((h, i) => ({ group: 0, focus: i, target: 'head', offset: [0, 0.02, 0.7], fov: 24, label: `${h}, front` })) ] } },
    // ART-15: the hair of the eight heads from the side and the back, and the British variants on the five European heads.
    { file: 'hair.png', manifest: G.farmer, groups: [strip(G.faces)], job: { cols: n, cw: 260, ch: 330, scale: 1, cells: [
      ...G.heads.map((h, i) => ({ group: 0, focus: i, target: 'head', offset: [0.7, 0.0, 0.05], fov: 24, label: `${h}, side` })),
      ...G.heads.map((h, i) => ({ group: 0, focus: i, target: 'head', offset: [-0.35, 0.05, -0.62], fov: 24, label: `${h}, back` })),
      ...G.heads.map((h, i) => ({ group: 0, focus: i, target: 'head', offset: [0.2, 0.55, 0.45], fov: 24, label: `${h}, from above` })) ] } },
    { file: 'hair-british.png', manifest: G.rcLine, groups: [strip(G.rcFaces)], job: { cols: 5, cw: 300, ch: 380, scale: 1, cells: [
      ...G.rcLine_heads.map((h, i) => ({ group: 0, focus: i, target: 'head', offset: [0.4, 0.02, 0.62], fov: 24, label: `line ${h} (club)` })),
      ...G.rcLine_heads.map((h, i) => ({ group: 0, focus: i, target: 'head', offset: [-0.35, 0.05, -0.62], fov: 24, label: `line ${h}, back` })) ] } },
    { file: 'hair-light.png', manifest: G.rcLight, groups: [strip(G.rcLightFaces)], job: { cols: 5, cw: 300, ch: 380, scale: 1, cells: [
      ...G.rcLine_heads.map((h, i) => ({ group: 0, focus: i, target: 'head', offset: [0.4, 0.02, 0.62], fov: 24, label: `light ${h} (plait, cap)` })),
      ...G.rcLine_heads.map((h, i) => ({ group: 0, focus: i, target: 'head', offset: [-0.35, 0.05, -0.62], fov: 24, label: `light ${h}, back` })) ] } },
    { file: 'colorways.png', manifest: G.farmer, groups: [strip(G.colorways)], job: { cols: 1, cw: 1800, ch: 620, scale: 1, cells: [
      { group: 0, pos: [0, 1.0, 9.5], target: [0, 0.9, 0], fov: 34, label: G.cws.join(', ') }] } },
    { file: 'g-concord.png', manifest: G.farmer, groups: [strip(G.concord)], job: { cols: 2, cw: 900, ch: 640, scale: 1, cells: [
      { group: 0, pos: [-3.2, 1.6, 4.5], target: [0, 1.1, -3], fov: 38, lodByDistance: [8, 25, 50], label: 'M12 g-concord, column of twos from the front left (LOD by distance)' },
      { group: 0, pos: [5.5, 1.6, -3.3], target: [0, 1.1, -3.3], fov: 50, lodByDistance: [8, 25, 50], label: 'M12 g-concord, from the right flank' }] } },
    { file: 'g-militia-line.png', manifest: G.militia, groups: [strip(G.line)], job: { cols: 1, cw: 1800, ch: 560, scale: 1, cells: [
      { group: 0, pos: [0, 1.5, 10.5], target: [0, 1.0, 0], fov: 46, lodByDistance: [8, 25, 50], label: 'M11 g-militia-line, 20 men (LOD by distance)' }] } },
    { file: 'lods.png', manifest: G.farmer, groups: [{ formation: 'line', clip: 'loco_idle', members: [G.concord.members[0]] }], job: { cols: 4, cw: 300, ch: 480, scale: 1, cells:
      [0, 1, 2, 3].map((l) => ({ group: 0, lod: l, pos: [0.9, 1.2, 3.4], target: [0, 1.0, 0], fov: 32, label: `LOD${l}` })) } },
    // ART-07: British pools.
    { file: 'redcoat-colorways.png', manifest: G.rcLine, groups: [strip(G.rcLineCws)], job: { cols: 1, cw: 1800, ch: 620, scale: 1, cells: [
      { group: 0, pos: [0, 1.0, 5.5], target: [0, 0.95, 0], fov: 34, label: `line: ${Object.keys(G.rcLine.colorways).sort().join(', ')}` }] } },
    { file: 'redcoat-light-colorways.png', manifest: G.rcLight, groups: [strip(G.rcLightCws)], job: { cols: 1, cw: 1800, ch: 620, scale: 1, cells: [
      { group: 0, pos: [0, 1.0, 9.5], target: [0, 0.95, 0], fov: 34, label: `light: ${Object.keys(G.rcLight.colorways).sort().join(', ')}` }] } },
    { file: 'g-percy.png', manifest: G.rcLine, groups: [strip(G.percy)], job: { cols: 1, cw: 1800, ch: 560, scale: 1, cells: [
      { group: 0, pos: [0, 1.5, 12.5], target: [0, 1.0, 0], fov: 46, lodByDistance: [8, 25, 50], label: 'M12 g-percy, 24 battalion men (LOD by distance)' }] } },
    { file: 'g-light-column.png', manifest: G.rcLight, groups: [strip(G.lightCol)], job: { cols: 2, cw: 900, ch: 640, scale: 1, cells: [
      { group: 0, pos: [-3.2, 1.6, 4.5], target: [0, 1.1, -4], fov: 38, lodByDistance: [8, 25, 50], label: 'M12 g-light-column, 28 light-company men, from the front left' },
      { group: 0, pos: [5.5, 1.6, -4.5], target: [0, 1.1, -4.5], fov: 50, lodByDistance: [8, 25, 50], label: 'M12 g-light-column, from the right flank' }] } },
    { file: 'g-percy-guns.png', manifest: G.rcGun, groups: [strip(G.guns)], job: { cols: 1, cw: 1200, ch: 560, scale: 1, cells: [
      { group: 0, pos: [0, 1.3, 5.5], target: [0, 1.0, 0], fov: 40, label: 'M12 g-percy-guns, six gunners (Royal Artillery colours, R-23 section 3.7 A)' }] } },
    ...Object.entries(G.backlog).map(([id, g]) => ({ file: `cast-${id}.png`, manifest: g.manifest, groups: [strip(g)], job: { cols: 1, cw: 1800, ch: 620, scale: 1, cells: [
      { group: 0, pos: [0, 1.0, 3.5 + 0.55 * g.members.length], target: [0, 0.95, 0], fov: 34, label: `${id}: ${Object.keys(g.manifest.colorways).sort().join(', ')}` }] } })),
  ].map((s) => ({ ...s, W }));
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
  const gpu = args.includes('--gpu');
  const perfOnly = args.includes('--perf-only');
  const only = perfOnly ? [] : args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null;
  const outDir = path.join(ASSETS_SRC, 'out', 'pools', 'three');
  mkdirSync(outDir, { recursive: true });
  const G = groups();
  const anim = '/out/anim/loco_base/loco_base.glb';
  const server = await serve();
  const base = `http://127.0.0.1:${PORT}/`;
  const results = { groups: {}, sheets: [], perf: null };
  for (const g of [G.concord, G.line, G.percy, G.lightCol, G.guns]) {
    results.groups[`${g.mission}/${g.id}`] = { seed: g.seed, guaranteed: g.guaranteed,
      members: g.members.map((e, i) => `${i}: ${e.head} ${e.colorway} (${g.manifest.heads[e.head].ancestry})`) };
    log(`  ${g.mission}/${g.id}: seed ${g.seed}, guaranteed ${JSON.stringify(g.guaranteed)}; heads ${g.members.map((e) => e.head.replace('pool_', '')).join(' ')}`);
  }
  const outputs = [];
  let failed = 0;
  let browser = null;
  try {
    browser = await chromium.launch(gpu
      ? { channel: 'chrome', headless: false, args: ['--window-position=-32000,-32000', '--enable-unsafe-webgpu', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] }
      : { channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu'] });
    for (const s of sheets(G).filter((x) => !only || only.includes(x.file))) {
      const { pg, r, errors } = await runPage(browser, base, { backend: 'webgl2', headTier: '1k', fabricTier: '1k' },
        { mode: 'sheet', manifest: s.manifest, groups: s.groups, anim: s.manifest?.base?.character === 'hero_f' ? '/out/anim/loco_base_f/loco_base_f.glb' : anim, ...s.job });  // ART-30: the engine drives hero_f with loco_base_f (rigs.ts)
      if (r.ok) await pg.locator('#sheet').screenshot({ path: path.join(outDir, s.file) });
      await pg.close();
      if (r.ok) outputs.push(path.join(outDir, s.file));
      const unbound = r.cells?.reduce((a, c) => a + c.unbound, 0) ?? 0;
      if (!r.ok || errors.length || unbound) failed++;
      results.sheets.push({ file: s.file, ...r, consoleErrors: errors });
      log(`  ${s.file}: ${r.ok ? `ok, ${r.heads} heads loaded in ${r.loadMs} ms, unbound bones ${unbound}, calls ${r.cells.map((c) => c.calls).join('/')}` : `FAILED ${r.error}`}`);
      if (errors.length) log(`    console errors: ${errors.slice(0, 3).join(' | ')}`);
    }
    if (!only || perfOnly) {
      const job = { mode: 'perf', manifest: G.militia, groups: [{ formation: 'line', clip: 'loco_idle', members: G.line.members }], anim,
        pos: [0, 1.6, 12], target: [0, 1.0, 0], lodByDistance: [8, 25, 50], modes: ['lod0', 'lodByDistance'],
        w: 960, h: 540, seconds: 3, boundFrames: 90, rounds: 4, timestamps: true };
      const { pg, r, errors } = await runPage(browser, base, { backend: 'webgl2', headTier: '512', fabricTier: '512' }, job);
      await pg.close();
      results.perf = { headed: gpu, ...r, consoleErrors: errors };
      // ART-07: the same 20-man line in battalion-company dress (28k garment triangles at LOD0, 6 materials).
      const rcJob = { ...job, manifest: G.rcLine, groups: [{ formation: 'line', clip: 'loco_idle', members: G.percy.members.slice(0, 20) }] };
      const rc = await runPage(browser, base, { backend: 'webgl2', headTier: '512', fabricTier: '512' }, rcJob);
      await rc.pg.close();
      results.perfRedcoats = { headed: gpu, ...rc.r, consoleErrors: rc.errors };
      if (rc.r.ok) for (const [k, v] of Object.entries(rc.r.perf)) log(`  perf low redcoat-line ${k}: ${v.members} men (LODs ${v.lods.join('/')}), ${v.fps} fps (rAF), p50 ${v.p50Ms} ms, GPU-bound ${v.boundMsPerFrame} ms/frame, ${v.calls} calls, ${v.triangles} tris`);
      else { log(`  perf redcoat-line FAILED ${rc.r.error}`); failed++; }
      if (r.ok) for (const [k, v] of Object.entries(r.perf)) log(`  perf low ${k}: ${v.members} men (LODs ${v.lods.join('/')}), ${v.fps} fps (rAF), p50 ${v.p50Ms} ms, GPU-bound ${v.boundMsPerFrame} ms/frame (rounds ${v.boundRounds.join('/')}), GPU timestamp ${v.gpuMs ?? 'n/a'} ms, ${v.calls} calls, ${v.triangles} tris; ${r.gpu}`);
      else { log(`  perf FAILED ${r.error}`); failed++; }
    }
  } finally {
    if (browser) await browser.close();
    server.close();
  }
  if (only) {
    if (failed) throw new Error(`${failed} sheet(s) or perf run failed`);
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
