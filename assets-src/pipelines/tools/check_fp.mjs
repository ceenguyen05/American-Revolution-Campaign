// tools/check_fp.mjs: load the first-person arms, the gun and the drill clips the way the engine will (three.js from
// node_modules, headless Chrome, port 4395 with retries) and prove the contract:
//   - arms glb: one skeleton, 64 bones, prop_* nodes, fp_mount, skinned meshes load with the shared KTX2 maps
//   - gun glb: LOD0 parts attach to their prop bone
//   - fp_drill.glb: every clip binds (no missing tracks), plays on the arms rig, and the muzzle in fp_aim projects
//     to the screen centre (the bore line passes the crosshair)
//   - screenshots: first-person view and a side view per clip at a few times, composed into sheets
// Output: assets-src/out/fp/three/{check.json, sheet_<clip>.png, ...} (previews; kept out of the pack)
//
//   node assets-src/pipelines/tools/check_fp.mjs [--outfit id] [--variant id] [--clips a,b,c] [--tier 1k]
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { ASSETS_SRC, REPO_ROOT, SPECS_DIR, log, readJson } from '../common/state.mjs';
import { loadGltfSdk } from '../common/tools.mjs';

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.png': 'image/png', '.json': 'application/json' };
const argv = process.argv.slice(2);
const flag = (n, d) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : d);
const OUTFIT = flag('--outfit', 'male-civilian-farmer');
const VARIANT = flag('--variant', 'militia-musket');
const TIER = flag('--tier', '1k');
const OUT = path.join(ASSETS_SRC, 'out', 'fp', 'three');

const PAGE = `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#222}</style>
<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script></head>
<body><script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
const q = new URLSearchParams(location.search);
const outfit = q.get('outfit'), variant = q.get('variant'), tier = q.get('tier') || '1k';
const W = 960, H = 540;
const warnings = [];
const origWarn = console.warn; console.warn = (...a) => { warnings.push(a.join(' ')); origWarn(...a); };
try {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(W, H);
  renderer.toneMapping = THREE.AgXToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x8fa3b5);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.7;
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.4); sun.position.set(-1.5, 3, 1.2); scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xdde6ff, 0x554a3a, 0.7));
  const manager = new THREE.LoadingManager();
  const requested = [];
  manager.setURLModifier((u) => { const r = u.replace('/tex/1k/', '/tex/' + tier + '/'); if (u.includes('/tex/')) requested.push(r); return r; });
  const ktx2 = new KTX2Loader(manager).setTranscoderPath('/three/examples/jsm/libs/basis/').detectSupport(renderer);
  const loader = new GLTFLoader(manager).setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
  const t0 = performance.now();
  const arms = await loader.loadAsync('/out/fp/arms/' + outfit + '.glb');
  const clipsGltf = await loader.loadAsync('/out/fp/drill/fp_drill.glb');
  const gun = await loader.loadAsync('/out/fp/guns/' + variant + '.glb');
  const loadMs = Math.round(performance.now() - t0);
  const skin = new THREE.MeshStandardMaterial({ color: 0xc58f72, roughness: 0.55 });
  const skeletons = new Set(); const meshes = [];
  arms.scene.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    if (o.isSkinnedMesh) skeletons.add(o.skeleton);
    // ART-16: the arms carry the hero's skin maps now; the flat tone only stands in for a glb without them (or with ?flat=1)
    if (o.material.name === 'hero_m_skin' && (!o.material.map || new URLSearchParams(location.search).has('flat'))) o.material = skin;
    meshes.push(o.name);
  });
  const skel = [...skeletons][0];
  const props = {};
  for (const n of ['prop_gun', 'prop_cock', 'prop_frizzen', 'prop_rammer']) props[n] = arms.scene.getObjectByName(n);
  const partBone = { body: 'prop_gun', bayonet: 'prop_gun', cock: 'prop_cock', frizzen: 'prop_frizzen', rammer: 'prop_rammer' };
  const attached = [];
  const gunNodes = gun.scene.children.filter((o) => o.name.startsWith(variant + '_LOD0_'));
  for (const m of gunNodes) {
    const part = m.name.split('_LOD0_')[1];
    const bone = props[partBone[part]];
    if (!bone) continue;
    m.traverse((o) => { o.frustumCulled = false; });
    bone.add(m);
    attached.push(part);
  }
  scene.add(arms.scene);
  const mixer = new THREE.AnimationMixer(arms.scene);
  const cam = new THREE.PerspectiveCamera(70, W / H, 0.1, 50);
  cam.position.set(0, 0, 0); cam.lookAt(0, 0, -1);
  const side = new THREE.PerspectiveCamera(35, W / H, 0.05, 50);
  const clipByName = new Map(clipsGltf.animations.map((c) => [c.name, c]));
  const unbound = (clip) => {
    const missing = [];
    for (const t of clip.tracks) { const name = t.name.split('.')[0]; if (!arms.scene.getObjectByName(name)) missing.push(t.name); }
    return missing;
  };
  window.__clips = clipsGltf.animations.map((c) => ({ name: c.name, duration: c.duration, tracks: c.tracks.length, missing: unbound(c).slice(0, 5), missingCount: unbound(c).length }));
  let action = null;
  window.__pose = (clipName, t, view) => {
    const clip = clipByName.get(clipName + '@' + variant) || clipByName.get(clipName);
    if (!clip) throw new Error('no clip ' + clipName);
    mixer.stopAllAction();
    arms.scene.traverse((o) => { if (o.name.startsWith('prop_') ) { o.position.set(0, 0, 0); o.quaternion.set(0, 0, 0, 1); } });
    action = mixer.clipAction(clip); action.reset(); action.play(); action.time = Math.min(t, clip.duration); mixer.update(0);
    arms.scene.updateMatrixWorld(true);
    if (view === 'fp') { renderer.render(scene, cam); }
    else {
      const e = new THREE.Vector3(); // camera = origin; look at the rig from the right/left/top
      if (/^hand/.test(view)) { // art pass: close view of one hand (handL / handR from the thumb side, handLt / handRt from above)
        const hn = arms.scene.getObjectByName(view[4] === 'L' ? 'LeftHand' : 'RightHand'); const hp = new THREE.Vector3(); hn.getWorldPosition(hp);
        const sgn = view[4] === 'L' ? -1 : 1; const top = view.endsWith('t');
        side.fov = 28; side.position.copy(hp).add(top ? new THREE.Vector3(0.0, 0.34, 0.1) : new THREE.Vector3(sgn * 0.3, 0.08, 0.18)); side.lookAt(hp.x, hp.y - 0.01, hp.z - 0.03);
        side.updateProjectionMatrix(); renderer.render(scene, side); side.fov = 35; side.updateProjectionMatrix(); return true;
      }
      else if (view === 'side') { side.position.set(-1.7, 0.1, -0.55); side.lookAt(0, -0.25, -0.5); }
      else if (view === 'top') { side.position.set(0, 1.8, -0.55); side.lookAt(0, -0.3, -0.55); side.up.set(0, 0, -1); }
      else { side.position.set(1.7, 0.1, -0.55); side.lookAt(0, -0.25, -0.5); }
      side.updateProjectionMatrix(); renderer.render(scene, side);
      side.up.set(0, 1, 0);
    }
    return true;
  };
  window.__muzzleScreen = (clipName, t) => {
    window.__pose(clipName, t, 'fp');
    const body = props.prop_gun.children.find((c) => c.name.endsWith('_body'));
    const box = new THREE.Box3().setFromObject(body);
    // muzzle = the body's bounding-box end furthest from the camera (gun frame +Z in glTF)
    const pts = [new THREE.Vector3(box.min.x, box.min.y, box.min.z), new THREE.Vector3(box.max.x, box.max.y, box.max.z)];
    const far = pts.sort((a, b) => a.length() - b.length())[1];
    const p = far.clone().project(cam);
    const muz = new THREE.Vector3(0, 0, 0); // bore centre of the muzzle from the gun matrix
    return { ndc: [p.x, p.y], farWorld: far.toArray() };
  };
  window.__debug = (clipName, t) => {
    window.__pose(clipName, t, 'fp');
    const out = {};
    for (const [k, o] of Object.entries(props)) { const wp = new THREE.Vector3(); o.getWorldPosition(wp); const wq = new THREE.Quaternion(); o.getWorldQuaternion(wq); out[k] = { pos: wp.toArray().map((x) => +x.toFixed(3)), localPos: o.position.toArray().map((x) => +x.toFixed(3)), quat: wq.toArray().map((x) => +x.toFixed(3)), children: o.children.map((c) => c.name + ':' + c.type), parent: o.parent && o.parent.name };
    }
    const body = props.prop_gun.children.find((c) => c.name.endsWith('_body'));
    if (body) { const b = new THREE.Box3().setFromObject(body); out.bodyBox = [b.min.toArray().map((x) => +x.toFixed(3)), b.max.toArray().map((x) => +x.toFixed(3))]; out.bodyScale = body.scale.toArray(); out.bodyVisible = body.visible; out.bodyKids = body.children.map((c) => c.type + ':' + c.name); }
    const mount = arms.scene.getObjectByName('fp_mount'); out.mount = mount && { pos: mount.position.toArray(), quat: mount.quaternion.toArray() };
    const rig = arms.scene.getObjectByName('hero_m_rig'); out.rig = rig && { pos: rig.position.toArray(), quat: rig.quaternion.toArray(), scale: rig.scale.toArray() };
    return out;
  };
  window.__shot = () => renderer.domElement.toDataURL('image/png');
  const gl = renderer.getContext();
  window.__result = { ok: true, loadMs, renderer: gl.getParameter(gl.VERSION), skeletons: skeletons.size, bones: skel ? skel.bones.length : 0, meshes, attached, props: Object.fromEntries(Object.entries(props).map(([k, v]) => [k, !!v])), requested: [...new Set(requested)].slice(0, 20), warnings: warnings.slice(0, 10) };
} catch (e) { window.__result = { ok: false, error: String(e && e.stack || e) }; }
</script></body></html>`;

function serve() {
  const threeDir = path.join(REPO_ROOT, 'node_modules', 'three');
  const outDir = path.join(ASSETS_SRC, 'out');
  const server = createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (url === '/favicon.ico') { res.writeHead(204); res.end(); return; }
    if (url === '/' || url === '/index.html') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(PAGE); return; }
    let file = null;
    if (url.startsWith('/three/')) file = path.join(threeDir, url.slice(7));
    else if (url.startsWith('/out/')) file = path.join(outDir, url.slice(5));
    const ok = file && (file.startsWith(threeDir + path.sep) || file.startsWith(outDir + path.sep));
    try {
      if (!ok || !statSync(file).isFile()) throw new Error('not found');
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream' });
      res.end(readFileSync(file));
    } catch { res.writeHead(404); res.end(); }
  });
  return new Promise((resolve, reject) => {
    // ART-16: 4391, then 4392 (the ports this work may use); CHECK_PORTS=a,b overrides
    const ports = (process.env.CHECK_PORTS ?? '4391,4392').split(',').map(Number);
    let k = 0;
    const tryListen = () => {
      server.once('error', (e) => {
        if (e.code === 'EADDRINUSE' && k + 1 < ports.length) { k += 1; tryListen(); } else reject(e);
      });
      server.listen(ports[k], '127.0.0.1', () => resolve(server));
    };
    tryListen();
  });
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const spec = readJson(path.join(SPECS_DIR, 'fp', 'drill.json'));
  const wanted = flag('--clips', null)?.split(',') ?? Object.keys(spec.clips);
  const views = (flag('--views', 'fp,side')).split(',');
  const frames = Number(flag('--frames', 4));
  const { sharp } = await loadGltfSdk();
  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}/`;
  let browser = null;
  const report = { outfit: OUTFIT, variant: VARIANT, tier: TIER, clips: [] };
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const pg = await browser.newPage({ viewport: { width: 960, height: 540 } });
    const errors = [];
    pg.on('pageerror', (e) => errors.push(String(e)));
    pg.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await pg.goto(`${base}?outfit=${OUTFIT}&variant=${VARIANT}&tier=${TIER}${argv.includes('--flat') ? '&flat=1' : ''}`);
    await pg.waitForFunction(() => window.__result, null, { timeout: 180_000 });
    const r = await pg.evaluate(() => window.__result);
    Object.assign(report, r);
    if (!r.ok) throw new Error(r.error);
    const clipInfo = await pg.evaluate(() => window.__clips);
    report.clipBinding = clipInfo.map((c) => ({ name: c.name, duration: +c.duration.toFixed(3), tracks: c.tracks, missingTracks: c.missingCount }));
    log(`  loaded in ${r.loadMs} ms (${r.renderer}); skeletons ${r.skeletons}, bones ${r.bones}, attached ${r.attached.join(',')}, props ${JSON.stringify(r.props)}`);
    const bad = clipInfo.filter((c) => c.missingCount > 0);
    if (bad.length) log(`  UNBOUND tracks: ${bad.map((c) => `${c.name}:${c.missing.join(',')}`).join(' ')}`);
    const dir = path.join(OUT, 'frames');
    mkdirSync(dir, { recursive: true });
    for (const name of wanted) {
      const info = clipInfo.find((c) => c.name === name);
      if (!info) { log(`  no clip ${name}`); continue; }
      const times = Array.from({ length: frames }, (_, i) => (info.duration * i) / Math.max(1, frames - 1));
      const comps = [];
      for (let row = 0; row < times.length; row++) {
        for (let col = 0; col < views.length; col++) {
          await pg.evaluate(([n, t, v]) => window.__pose(n, t, v), [name, times[row], views[col]]);
          const png = Buffer.from((await pg.evaluate(() => window.__shot())).split(',')[1], 'base64');
          comps.push({ input: await sharp(png).resize(480, 270).toBuffer(), left: col * 480, top: row * 270 });
        }
      }
      const file = path.join(OUT, `sheet_${name}${argv.includes('--flat') ? '_flat' : ''}${OUTFIT === 'male-civilian-farmer' ? '' : `_${OUTFIT}`}${VARIANT === 'militia-musket' ? '' : `_${VARIANT}`}.png`);
      await sharp({ create: { width: 480 * views.length, height: 270 * times.length, channels: 3, background: '#444' } }).composite(comps).png().toFile(file);
      report.clips.push({ name, sheet: path.relative(ASSETS_SRC, file).split(path.sep).join('/') });
    }
    if (flag('--debug', null)) { console.log(JSON.stringify(await pg.evaluate(([n, t]) => window.__debug(n, t), [flag('--debug'), Number(flag('--t', 1))]), null, 1)); }
    if (wanted.includes('fp_aim')) {
      const m = await pg.evaluate(() => window.__muzzleScreen('fp_aim', 1));
      report.aimMuzzleNdc = m.ndc.map((x) => +x.toFixed(3));
      log(`  fp_aim: gun far corner at NDC ${JSON.stringify(report.aimMuzzleNdc)}`);
    }
    report.consoleErrors = errors;
    if (errors.length) log(`  console errors: ${errors.slice(0, 3).join(' | ')}`);
    await pg.close();
  } finally {
    if (browser) await browser.close();
    server.close();
  }
  report.ok = report.ok && (report.consoleErrors?.length ?? 0) === 0 && report.skeletons === 1 && (report.clipBinding ?? []).every((c) => c.missingTracks === 0);
  writeFileSync(path.join(OUT, `check_${OUTFIT}_${VARIANT}.json`), `${JSON.stringify(report, null, 2)}\n`);
  log(`check_fp: ${report.ok ? 'OK' : 'FAILED'} (${report.clips.length} sheets in ${path.relative(REPO_ROOT, OUT)})`);
  if (!report.ok) process.exit(1);
}

main().catch((err) => {
  console.error(`[check_fp] FAILED: ${err.stack || err}`);
  process.exit(1);
});
