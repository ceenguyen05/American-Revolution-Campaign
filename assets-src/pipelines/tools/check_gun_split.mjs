// tools/check_gun_split.mjs: ART-37 check of the split field gun (pr_gun_6pdr, pack set-11-props) in three.js (WebGL2, KTX2 + meshopt).
// Loads out/env-props/pr_gun_6pdr/pr_gun_6pdr.glb exactly as the engine does, then:
//   1. asserts the node contract (LOD0 and LOD1 carry the carriage mesh plus _barrel, _wheel_negx and _wheel_posx pivot nodes, each with one mesh child; LOD2 is one fused mesh),
//      the pivot positions (barrel on the trunnion axis, wheels on the hubs) and that the rest pose bbox matches the kit manifest;
//   2. renders out/env2/three/gun_split_poses.png (rest, barrel recoil slid back and up, whole gun rolled back with the wheels turned) and gun_split_lods.png (LOD0, LOD1, LOD2).
// Page server on 127.0.0.1:4396 (never 4173 or 5173); headless; the browser is always closed.
// Usage: node assets-src/pipelines/tools/check_gun_split.mjs [--tier 1k]
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { ASSETS_SRC, REPO_ROOT, log } from '../common/state.mjs';

const PORT = 4396;
const OUT = path.join(ASSETS_SRC, 'out');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.json': 'application/json' };

const page = () => `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#202224}</style>
<script type="importmap">{"imports":{"three":"/three/build/three.webgpu.js","three/webgpu":"/three/build/three.webgpu.js","three/addons/":"/three/examples/jsm/"}}</script></head>
<body><script type="module">
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
const tier = new URLSearchParams(location.search).get('tier') || '1k';
window.__run = async (row) => {
  const renderer = new THREE.WebGPURenderer({ forceWebGL: true, antialias: true });
  await renderer.init();
  renderer.setPixelRatio(1); renderer.setSize(2400, 700);
  renderer.toneMapping = THREE.AgXToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.body.appendChild(renderer.domElement);
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((u) => u.replace('/tex/1k/', '/tex/' + tier + '/'));
  const ktx2 = new KTX2Loader(manager).setTranscoderPath('/three/examples/jsm/libs/basis/').detectSupport(renderer);
  const loader = new GLTFLoader(manager).setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
  const kit = (await (await fetch('/out/env-props/env-props.kit.json')).json()).assets.pr_gun_6pdr;
  const gltf = await loader.loadAsync('/out/' + kit.glb);
  const root = gltf.scene; root.updateMatrixWorld(true);
  const byName = {}; root.traverse((o) => { byName[o.name] = o; });
  const report = { nodes: Object.keys(byName).filter((n) => n.startsWith('pr_gun_6pdr')), kitLods: kit.lods.map((l) => l.node), kitParts: kit.parts, anchors: kit.anchors, bbox: kit.bbox, errors: [] };
  const need = (n) => { if (!byName[n]) report.errors.push('missing node ' + n); return byName[n]; };
  const world = (o) => { const v = new THREE.Vector3(); o.getWorldPosition(v); return v.toArray().map((x) => +x.toFixed(3)); };
  for (const l of [0, 1]) for (const s of ['', '_barrel', '_wheel_negx', '_wheel_posx']) need('pr_gun_6pdr_LOD' + l + s);
  need('pr_gun_6pdr_LOD2');
  if (report.nodes.some((n) => /LOD2_(barrel|wheel)/.test(n))) report.errors.push('LOD2 carries pivot nodes (it is one fused mesh)');
  const b0 = byName.pr_gun_6pdr_LOD0_barrel, wn = byName.pr_gun_6pdr_LOD0_wheel_negx, wp = byName.pr_gun_6pdr_LOD0_wheel_posx;
  if (b0 && wn && wp) report.pivotsWorld = { barrel: world(b0), wheelNeg: world(wn), wheelPos: world(wp) };
  const expect = { barrel: kit.anchors.pivots[0].p, wheelNeg: kit.anchors.pivots[1].p, wheelPos: kit.anchors.pivots[2].p };
  for (const [k, p] of Object.entries(expect)) if (!report.pivotsWorld || report.pivotsWorld[k].some((x, i) => Math.abs(x - p[i]) > 0.002)) report.errors.push('pivot ' + k + ' is not at the kit anchor ' + JSON.stringify(p));
  for (const s2 of ['_barrel', '_wheel_negx', '_wheel_posx']) { const n = byName['pr_gun_6pdr_LOD0' + s2]; if (n && (Math.abs(n.scale.x - 1) > 1e-6 || n.children.length !== 1)) report.errors.push(s2 + ' pivot is not a unit-scale node with one child'); }
  // rest-pose bbox of LOD0 (whole gun) in scene space
  const box = new THREE.Box3().setFromObject(byName.pr_gun_6pdr_LOD0);
  report.bboxLod0 = { min: box.min.toArray().map((x) => +x.toFixed(3)), max: box.max.toArray().map((x) => +x.toFixed(3)) };
  report.sizeMatches = ['min', 'max'].every((k) => report.bboxLod0[k].every((x, i) => Math.abs(x - kit.bbox[k][i]) < 0.06));
  if (!report.sizeMatches) report.errors.push('rest bbox differs from the kit manifest');
  // render
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.7;
  const sun = new THREE.DirectionalLight(0xfff0dd, 2.6); sun.position.set(-6, 9, 7); scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x4a4030, 0.6));
  scene.background = new THREE.Color(0x8fa0ae);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), new THREE.MeshStandardMaterial({ color: 0x5b6140, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; scene.add(ground);
  // pose: slide = barrel travel in its own -Z (glTF) in m, jump = barrel pitch in rad, back = whole gun rolled back in m (wheels turn back / R)
  const cell = (lod, x, pose) => {
    const holder = new THREE.Group();
    const c = byName['pr_gun_6pdr_LOD' + lod].clone(true);
    holder.add(c); holder.position.x = x; holder.rotation.y = Math.PI / 2; // the muzzle points to +X, the side faces the camera
    if (pose) {
      const barrel = c.getObjectByName('pr_gun_6pdr_LOD' + lod + '_barrel');
      const wn2 = c.getObjectByName('pr_gun_6pdr_LOD' + lod + '_wheel_negx'), wp2 = c.getObjectByName('pr_gun_6pdr_LOD' + lod + '_wheel_posx');
      if (barrel) { barrel.position.z -= pose.slide ?? 0; barrel.rotation.x -= pose.jump ?? 0; }
      for (const w of [wn2, wp2]) if (w) w.rotation.x = -(pose.back ?? 0) / 0.66;
      c.position.z -= pose.back ?? 0;
    }
    scene.add(holder);
  };
  // row 0: rest, barrel recoil (slid back and up), whole gun rolled back 0.8 m with the wheels turned; row 1: LOD0, LOD1, LOD2 at rest
  if (row === 0) { cell(0, -4.4, null); cell(0, 0, { slide: 0.18, jump: 0.04 }); cell(0, 4.4, { slide: 0.18, jump: 0.04, back: 0.8 }); }
  else { cell(0, -4.4, null); cell(1, 0, null); cell(2, 4.4, null); }
  const cam = new THREE.PerspectiveCamera(28, 2400 / 700, 0.1, 100);
  cam.position.set(-1.5, 2.4, -10.5); cam.lookAt(0, 0.55, 0);
  renderer.render(scene, cam);
  report.ok = report.errors.length === 0;
  return report;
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
  return new Promise((resolve, reject) => server.once('error', reject).listen(PORT, '127.0.0.1', () => resolve(server)));
}

async function main() {
  const args = process.argv.slice(2);
  const tier = args.includes('--tier') ? args[args.indexOf('--tier') + 1] : '1k';
  const outDir = path.join(OUT, 'env2', 'three');
  mkdirSync(outDir, { recursive: true });
  const server = await serve();
  let browser = null;
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu'] });
    const pg = await browser.newPage({ viewport: { width: 2400, height: 700 } });
    const errors = [];
    pg.on('pageerror', (e) => errors.push(String(e)));
    await pg.goto(`http://127.0.0.1:${PORT}/?tier=${tier}`);
    await pg.waitForFunction(() => window.__ready, null, { timeout: 60_000 });
    const r = await pg.evaluate(() => window.__run(0).catch((e) => ({ ok: false, errors: [String((e && e.stack) || e)] })));
    await pg.locator('canvas').screenshot({ path: path.join(outDir, 'gun_split_poses.png') });
    const pg2 = await browser.newPage({ viewport: { width: 2400, height: 700 } });
    await pg2.goto(`http://127.0.0.1:${PORT}/?tier=${tier}`);
    await pg2.waitForFunction(() => window.__ready, null, { timeout: 60_000 });
    await pg2.evaluate(() => window.__run(1));
    await pg2.locator('canvas').screenshot({ path: path.join(outDir, 'gun_split_lods.png') });
    log(JSON.stringify({ ...r, pageErrors: errors }, null, 1));
    if (!r.ok || errors.length) throw new Error('gun split check failed');
    log('check_gun_split: OK');
  } finally {
    if (browser) await browser.close();
    server.close();
  }
}
main().catch((e) => { log(`check_gun_split FAILED: ${e.stack || e}`); process.exitCode = 1; });
