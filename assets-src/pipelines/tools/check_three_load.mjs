// tools/check_three_load.mjs: load an optimized character in three.js (the game's version, from
// node_modules) inside headless Chrome, report what three sees, and take screenshots.
// Proves: meshopt decode, KTX2/WebP transcode, external tier textures via setURLModifier, one
// skeleton, LOD naming, materials, and (with a face contract) that every morph-carrying LOD head's
// morphTargetDictionary holds every contract name. The browser is always headless and closed in `finally`.
//
// Usage: node assets-src/pipelines/tools/check_three_load.mjs --id hero_m
// Output: assets-src/out/characters/<id>/three/check.json + body_1k.png, head_2k.png, head_512.png,
//         faces_lod0.png / faces_lod1.png (contact sheets: neutral + each contract morph at weight 1),
//         presets_lod0.png (the contract's starter emotion presets)

import { createServer } from 'node:http';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { ASSETS_SRC, REPO_ROOT, SPECS_DIR, describeOutput, log, markDone, readJson, rel } from '../common/state.mjs';
import { readCharacterSpec } from '../common/spec.mjs';

const STEP = '95_check_three';
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json',
};

function page(id) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#3a3a3c}</style>
<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script></head>
<body><script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
const q = new URLSearchParams(location.search);
const tier = q.get('tier') || '1k', view = q.get('view') || 'body';
const faceLod = Number(q.get('lod') || 0), sheet = q.get('sheet') || 'morphs';
try {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(800, 1000);
  renderer.toneMapping = THREE.AgXToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x3a3a3c);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.6;
  const key = new THREE.DirectionalLight(0xfff4e8, 2.2); key.position.set(2, 3, 3); scene.add(key);
  scene.add(new THREE.HemisphereLight(0xdde6ff, 0x3a3530, 0.6));
  const manager = new THREE.LoadingManager();
  const requested = [];
  manager.setURLModifier((u) => { const r = u.replace('/tex/1k/', '/tex/' + tier + '/'); requested.push(r); return r; });
  const ktx2 = new KTX2Loader(manager).setTranscoderPath('/three/examples/jsm/libs/basis/').detectSupport(renderer);
  const loader = new GLTFLoader(manager).setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
  const t0 = performance.now();
  const gltf = await loader.loadAsync('/asset/${id}/${id}.glb');
  const loadMs = Math.round(performance.now() - t0);
  const root = gltf.scene; scene.add(root);
  const lods = {}; const skeletons = new Set(); const materials = new Map(); const textures = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const m = /_LOD(\\d+)_/.exec(o.name); const lod = m ? Number(m[1]) : 0;
    const idx = o.geometry.index; const tris = (idx ? idx.count : o.geometry.attributes.position.count) / 3;
    (lods[lod] ??= { tris: 0, meshes: [] }); lods[lod].tris += tris; lods[lod].meshes.push(o.name);
    if (o.isSkinnedMesh) skeletons.add(o.skeleton);
    o.visible = lod === 0;
    const mat = o.material;
    materials.set(mat.name, { alphaTest: mat.alphaTest, transparent: mat.transparent, side: mat.side });
    for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) {
      const t = mat[k]; if (!t) continue;
      const img = t.image || (t.mipmaps && t.mipmaps[0]);
      textures.set(mat.name + '.' + k, { w: img?.width ?? t.mipmaps?.[0]?.width, h: img?.height ?? t.mipmaps?.[0]?.height, compressed: !!t.isCompressedTexture, format: t.format });
    }
  });
  const skel = [...skeletons][0];
  const box = new THREE.Box3().setFromObject(root);
  // Morph contract: every LOD head with morphs must expose every contract name.
  const contract = await (await fetch('/contract.json')).json();
  const names = contract ? contract.morphs.map((m) => m.name) : [];
  const morphCheck = {};
  root.traverse((o) => {
    if (!o.isMesh || !o.morphTargetDictionary) return;
    const dict = o.morphTargetDictionary;
    morphCheck[o.name] = { count: Object.keys(dict).length, missing: /_head$/.test(o.name) ? names.filter((n) => !(n in dict)) : [],
      unknown: Object.keys(dict).filter((n) => !names.includes(n)) };
  });
  const headLods = (contract?.conventions?.lodsWithMorphs ?? []);
  const missingHeads = headLods.filter((l) => !morphCheck['${id}_LOD' + l + '_head']);
  if (view === 'faces') {
    root.traverse((o) => { if (o.isMesh) { const m = /_LOD(\\d+)_/.exec(o.name); o.visible = (m ? Number(m[1]) : 0) === faceLod; } });
    root.updateMatrixWorld(true);
    const head = skel.getBoneByName('Head');
    const c = new THREE.Vector3(); head.getWorldPosition(c); c.y += 0.035; c.z += 0.04;
    const cam = new THREE.PerspectiveCamera(20, 0.82, 0.05, 20);
    cam.position.set(c.x + 0.04, c.y + 0.01, c.z + 0.64); cam.lookAt(c);
    const faceMeshes = []; root.traverse((o) => { if (o.isMesh && o.visible && o.morphTargetDictionary) faceMeshes.push(o); });
    const cells = sheet === 'presets'
      ? Object.entries(contract.presets).filter(([k]) => !k.startsWith('$')).map(([k, w]) => ({ label: k, w }))
      : [{ label: 'neutral', w: {} }, ...names.map((n) => ({ label: n, w: { [n]: 1 } }))];
    const CW = 246, CH = 300, COLS = sheet === 'presets' ? 6 : 7, LBL = 22;
    renderer.setSize(CW, CH);
    const out = document.createElement('canvas'); out.id = 'sheet';
    out.width = CW * COLS; out.height = Math.ceil(cells.length / COLS) * (CH + LBL);
    const ctx = out.getContext('2d'); ctx.fillStyle = '#2a2a2c'; ctx.fillRect(0, 0, out.width, out.height);
    ctx.font = '15px sans-serif'; ctx.textAlign = 'center';
    cells.forEach((cell, i) => {
      for (const m of faceMeshes) { m.morphTargetInfluences.fill(0); for (const [n, w] of Object.entries(cell.w)) { const k = m.morphTargetDictionary[n]; if (k !== undefined) m.morphTargetInfluences[k] = w; } }
      renderer.render(scene, cam); if (!renderer.info.render.triangles) throw new Error('face sheet cell rendered no triangles: ' + cell.label);
      const x = (i % COLS) * CW, y = Math.floor(i / COLS) * (CH + LBL);
      ctx.drawImage(renderer.domElement, x, y);
      ctx.fillStyle = '#e8e4dc'; ctx.fillText(cell.label, x + CW / 2, y + CH + 16);
    });
    renderer.domElement.remove(); document.body.appendChild(out);
  }
  if (view === 'eyes') {
    // Eye close-ups: rows = LODs with morphs, columns = blink 0 / 0.5 / 1 (both eyes) and emo_eyeWide.
    const hide = (q.get('hide') || '').split(',').filter(Boolean);
    root.updateMatrixWorld(true);
    const c = new THREE.Vector3(), r = new THREE.Vector3();
    skel.getBoneByName('LeftEye').getWorldPosition(c); skel.getBoneByName('RightEye').getWorldPosition(r);
    c.add(r).multiplyScalar(0.5);
    const cam = new THREE.PerspectiveCamera(20, 2, 0.02, 20);
    const dist = Number(q.get('dist') || 0.22), side = Number(q.get('side') || 0);
    c.x += side * 0.032;
    cam.position.set(c.x, c.y + 0.012 * dist / 0.22, c.z + dist); cam.lookAt(c.x, c.y + 0.004, c.z);
    const blinks = (q.get('blinks') || '0,0.5,1').split(',').map(Number);
    const cols = [...blinks.map((b) => ({ label: 'blink ' + b, w: { blink_L: b, blink_R: b } })),
      { label: 'emo_eyeWide 1', w: { emo_eyeWide: 1 } }];
    const rows = headLods;
    const CW = 480, CH = 240, LBL = 22;
    renderer.setSize(CW, CH);
    const out = document.createElement('canvas'); out.id = 'sheet';
    out.width = CW * cols.length; out.height = rows.length * (CH + LBL);
    const ctx = out.getContext('2d'); ctx.fillStyle = '#2a2a2c'; ctx.fillRect(0, 0, out.width, out.height);
    ctx.font = '15px sans-serif'; ctx.textAlign = 'center';
    rows.forEach((lod, ri) => {
      root.traverse((o) => { if (o.isMesh) { const m = /_LOD(\\d+)_(\\w+)$/.exec(o.name); o.visible = !!m && Number(m[1]) === lod && !hide.includes(m[2]); } });
      const faceMeshes = []; root.traverse((o) => { if (o.isMesh && o.visible && o.morphTargetDictionary) faceMeshes.push(o); });
      cols.forEach((col, ci) => {
        for (const m of faceMeshes) { m.morphTargetInfluences.fill(0); for (const [n, w] of Object.entries(col.w)) { const k = m.morphTargetDictionary[n]; if (k !== undefined) m.morphTargetInfluences[k] = w; } }
        renderer.render(scene, cam);
        const x = ci * CW, y = ri * (CH + LBL);
        ctx.drawImage(renderer.domElement, x, y);
        ctx.fillStyle = '#e8e4dc'; ctx.fillText('LOD' + lod + '  ' + col.label, x + CW / 2, y + CH + 16);
      });
    });
    renderer.domElement.remove(); document.body.appendChild(out);
  }
  const camera = new THREE.PerspectiveCamera(view === 'head' ? 18 : 30, 0.8, 0.05, 50);
  if (view === 'head') { camera.position.set(0.35, 1.62, 1.25); camera.lookAt(0, 1.6, 0); }
  else { camera.position.set(0, 1.0, 4.2); camera.lookAt(0, 0.88, 0); }
  if (view !== 'faces' && view !== 'eyes') renderer.render(scene, camera);
  const gl = renderer.getContext();
  window.__result = { ok: true, tier, view, loadMs, renderer: gl.getParameter(gl.VERSION),
    lods, skeletons: skeletons.size, bones: skel ? skel.bones.length : 0, morphCheck, missingHeads,
    materials: Object.fromEntries(materials), textures: Object.fromEntries(textures),
    heightM: +(box.max.y - box.min.y).toFixed(3), requested: requested.filter((u) => u.includes('/tex/')),
    renderInfo: { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles } };
} catch (e) { window.__result = { ok: false, error: String(e && e.stack || e) }; }
</script></body></html>`;
}

function serve(id, contract) {
  // All characters: a pool head's textures may live with its base (../hero_m/tex/..., ART-06).
  const assetDir = path.join(ASSETS_SRC, 'out', 'characters');
  const threeDir = path.join(REPO_ROOT, 'node_modules', 'three');
  const server = createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = null;
    if (url === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }
    if (url === '/' || url === '/index.html') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(page(id));
      return;
    }
    if (url === '/contract.json') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(contract));
      return;
    }
    if (url.startsWith('/three/')) file = path.join(threeDir, url.slice(7));
    else if (url.startsWith('/asset/')) file = path.join(assetDir, url.slice(7));
    const allowed = file && (file.startsWith(threeDir + path.sep) || file.startsWith(assetDir + path.sep));
    try {
      if (!allowed || !statSync(file).isFile()) throw new Error('not found');
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream' });
      res.end(readFileSync(file));
    } catch {
      res.writeHead(404);
      res.end();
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

async function main() {
  const args = process.argv.slice(2);
  const id = args.includes('--id') ? args[args.indexOf('--id') + 1] : 'hero_m';
  if (!/^[a-z0-9_]+$/.test(id)) throw new Error(`bad id ${id}`);
  const outDir = path.join(ASSETS_SRC, 'out', 'characters', id, 'three');
  mkdirSync(outDir, { recursive: true });
  const spec = readCharacterSpec(id);
  const contract = spec.face?.contract ? readJson(path.join(SPECS_DIR, spec.face.contract)) : null;
  const server = await serve(id, contract);
  const base = `http://127.0.0.1:${server.address().port}/`;
  // Diagnostics: `--eyes-only <out.png> [--hide eyelashes,eyebrows]` renders just the eye sheet
  // (to any path, no state update), with the named parts hidden.
  const eyesOnly = args.includes('--eyes-only') ? path.resolve(args[args.indexOf('--eyes-only') + 1]) : null;
  const hide = args.includes('--hide') ? args[args.indexOf('--hide') + 1] : '';
  const extra = args.includes('--view-args') ? `&${args[args.indexOf('--view-args') + 1]}` : '';
  const shots = eyesOnly ? [{ tier: '2k', view: 'eyes', hide, file: eyesOnly }] : [
    { tier: '1k', view: 'body', file: 'body_1k.png' },
    { tier: '2k', view: 'head', file: 'head_2k.png' },
    { tier: '512', view: 'head', file: 'head_512.png' },
    ...(contract
      ? [
          { tier: '2k', view: 'faces', lod: 0, sheet: 'morphs', file: 'faces_lod0.png' },
          { tier: '2k', view: 'faces', lod: 0, sheet: 'presets', file: 'presets_lod0.png' },
          { tier: '1k', view: 'faces', lod: 1, sheet: 'morphs', file: 'faces_lod1.png' },
          { tier: '2k', view: 'eyes', file: 'eyes_blink.png' },
        ]
      : []),
  ];
  const results = [];
  let browser = null;
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    for (const s of shots) {
      const sheetView = s.view === 'faces' || s.view === 'eyes';
      const pg = await browser.newPage({ viewport: sheetView ? { width: 1922, height: 1600 } : { width: 800, height: 1000 } });
      const errors = [];
      pg.on('pageerror', (e) => errors.push(String(e)));
      pg.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
      });
      await pg.goto(`${base}?tier=${s.tier}&view=${s.view}&lod=${s.lod ?? 0}&sheet=${s.sheet ?? ''}&hide=${s.hide ?? ''}${eyesOnly ? extra : ''}`);
      await pg.waitForFunction(() => window.__result, null, { timeout: 120_000 });
      const r = await pg.evaluate(() => window.__result);
      if (sheetView && r.ok) await pg.locator('#sheet').screenshot({ path: path.resolve(outDir, s.file) });
      else await pg.screenshot({ path: path.resolve(outDir, s.file) });
      await pg.close();
      results.push({ ...s, ...r, consoleErrors: errors });
      log(`  ${s.file}: ${r.ok ? `ok, load ${r.loadMs} ms, skeletons ${r.skeletons}, bones ${r.bones}, LOD0 ${r.lods?.[0]?.tris} tris, ${Object.keys(r.textures ?? {}).length} textures, ${r.renderer}` : `FAILED ${r.error}`}`);
      if (errors.length) log(`    console errors: ${errors.slice(0, 3).join(' | ')}`);
    }
  } finally {
    if (browser) await browser.close();
    server.close();
  }
  if (eyesOnly) {
    if (!results[0]?.ok || results[0].consoleErrors.length) throw new Error(`eye sheet failed: ${results[0]?.error ?? results[0]?.consoleErrors}`);
    return;
  }
  const morphBad = (r) => (r.missingHeads?.length ?? 0) > 0 || Object.values(r.morphCheck ?? {}).some((m) => m.missing.length || m.unknown.length);
  const failures = results.filter((r) => !r.ok || r.consoleErrors.length || r.skeletons !== 1 || morphBad(r));
  if (contract && results[0]?.morphCheck) {
    const mc = results[0].morphCheck;
    log(`  morphTargetDictionary: ${Object.entries(mc).map(([n, m]) => `${n.replace(`${id}_`, '')} ${m.count}${m.missing.length ? ` MISSING ${m.missing.join(',')}` : ''}${m.unknown.length ? ` UNKNOWN ${m.unknown.join(',')}` : ''}`).join(', ')}`);
    if (results[0].missingHeads?.length) log(`  MISSING head meshes for LODs ${results[0].missingHeads.join(', ')}`);
  }
  const tierSizes = Object.fromEntries(results.map((r) => [r.tier, r.textures?.['hero_m_skin.map'] ?? r.textures?.[`${id}_skin.map`]]));
  const report = { id, ok: failures.length === 0, tierSkinMap: tierSizes, results };
  const reportPath = path.join(outDir, 'check.json');
  writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
  log(`  skin base color as loaded per tier: ${Object.entries(tierSizes).map(([t, v]) => `${t}=${v?.w}x${v?.h}`).join(', ')}`);
  if (failures.length) throw new Error(`${failures.length} check(s) failed; see ${rel(reportPath)}`);

  const stepKey = process.env.PIPELINE_STEP_KEY;
  const stepHash = process.env.PIPELINE_INPUTS_HASH;
  if (stepKey && stepHash) {
    const outputs = { [rel(reportPath)]: await describeOutput(reportPath) };
    for (const s of shots) outputs[rel(path.join(outDir, s.file))] = await describeOutput(path.join(outDir, s.file));
    markDone(stepKey, stepHash, { outputs, info: { bones: results[0].bones, lodTris: results[0].lods } });
  }
  log(`${STEP}: ${id} OK`);
}

main().catch((err) => {
  console.error(`[pipeline] ${STEP} FAILED: ${err.stack || err}`);
  process.exit(1);
});
