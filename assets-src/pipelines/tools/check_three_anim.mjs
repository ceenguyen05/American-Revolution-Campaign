// tools/check_three_anim.mjs: play an animation set on a character in three.js (the game's version,
// from node_modules) inside headless Chrome. Proves the clips-only glb decodes (meshopt), that every
// track binds to a bone of the character by name, and that each clip plays on an AnimationMixer.
// Measures foot slide in three (toe tip + ankle, root speed from the manifest added back) as a
// cross-check of the Blender numbers, and renders a contact sheet: one row per clip, frames at
// 0 / 25 / 50 / 75 % (three-quarter view), a side view at 50 % and a right-hand close-up at 50 %,
// plus the same sheet on the source mannequin (contact_source.png) to judge the retarget.
// The browser is always headless and closed in `finally`.
//
// Usage: node assets-src/pipelines/tools/check_three_anim.mjs --id loco_base [--character hero_m]
// Output: assets-src/out/anim/<id>/three/check.json + contact.png + contact_source.png (+ pair.png when
// the set has paired clips: both partners together at the contract's partner offset)

import { createServer } from 'node:http';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { ASSETS_SRC, REPO_ROOT, SPECS_DIR, describeOutput, log, markDone, readJson, rel } from '../common/state.mjs';

const STEP = '96_check_three_anim';
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.webp': 'image/webp', '.json': 'application/json',
};

function page(character, set, sourceFile) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#3a3a3c}</style>
<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script></head>
<body><script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
const who = new URLSearchParams(location.search).get('who') || 'target';
try {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.toneMapping = THREE.AgXToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x3a3a3c);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55;
  const key = new THREE.DirectionalLight(0xfff4e8, 2.2); key.position.set(1.5, 4, 2.5); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -1.5, right: 1.5, top: 2, bottom: -1, near: 0.5, far: 10 });
  scene.add(key); scene.add(new THREE.HemisphereLight(0xdde6ff, 0x3a3530, 0.5));
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshStandardMaterial({ color: 0x55524c, roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const grid = new THREE.GridHelper(8, 32, 0x777066, 0x66605a); grid.position.y = 0.001; scene.add(grid);

  const manager = new THREE.LoadingManager();
  const ktx2 = new KTX2Loader(manager).setTranscoderPath('/three/examples/jsm/libs/basis/').detectSupport(renderer);
  const loader = new GLTFLoader(manager).setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
  const t0 = performance.now();
  const hero = await loader.loadAsync(who === 'source' ? '/src/${sourceFile}' : '/hero/${character}.glb');
  const t1 = performance.now();
  const lib = await loader.loadAsync('/anim/${set}.glb');
  const animLoadMs = Math.round(performance.now() - t1), heroLoadMs = Math.round(t1 - t0);
  const manifest = await (await fetch('/anim/${set}.manifest.json')).json();
  const root = hero.scene; scene.add(root);
  root.traverse((o) => { if (o.isMesh) { const m = /_LOD(\\d+)_/.exec(o.name); o.visible = (m ? Number(m[1]) : 0) === 0; o.castShadow = true; o.frustumCulled = false; } });
  let skel = null; root.traverse((o) => { if (o.isSkinnedMesh && !skel) skel = o.skeleton; });
  // Source comparison: same layout on the source mannequin with its own clips (root motion pinned).
  const SRC = { Hips: 'pelvis', RightHand: 'hand_r', RightHandMiddle1: 'middle_01_r', LeftToeBase: 'ball_l', RightToeBase: 'ball_r', LeftFoot: 'foot_l', RightFoot: 'foot_r' };
  const bone = (n) => skel.getBoneByName(who === 'source' ? (SRC[n] || n) : n);
  const srcFrom = Object.fromEntries((await (await fetch('/spec.json')).json()).clips.map((c) => [c.name, c.from]));
  if (who === 'source') lib.animations = hero.animations.filter((a) => Object.values(srcFrom).includes(a.name)).map((a) => { const c = a.clone(); c.name = Object.keys(srcFrom).find((k) => srcFrom[k] === a.name); return c; });

  // Binding check: every track's node must exist in the character.
  const binding = {};
  for (const clip of lib.animations) {
    const missing = clip.tracks.map((t) => t.name.split('.')[0]).filter((n) => !root.getObjectByName(n));
    binding[clip.name] = { tracks: clip.tracks.length, missing: [...new Set(missing)], duration: +clip.duration.toFixed(4) };
  }
  const mixer = new THREE.AnimationMixer(root);
  // Stand-in musket (1.6 m stick through both palms) on clips with a grip post op, to judge the hold.
  const specClips = (await (await fetch('/spec.json')).json()).clips;
  const gripped = new Set(specClips.filter((c) => (c.post || []).some((o) => o === '@musketGrip' || o.op === 'grip')).map((c) => c.name));
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.022, 1, 10), new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.7 }));
  stick.castShadow = true; stick.visible = false; scene.add(stick);
  const palm = (side) => bone(side + 'Hand').getWorldPosition(new THREE.Vector3()).lerp(bone(side + 'HandMiddle1').getWorldPosition(new THREE.Vector3()), 0.6);
  const pose = (clip, t) => {
    mixer.stopAllAction(); const a = mixer.clipAction(clip); a.reset(); a.play(); a.time = t; mixer.update(0);
    if (who === 'source') { const r = skel.getBoneByName('root'); if (r) r.position.set(0, r.position.y, 0); }
    root.updateMatrixWorld(true);
    stick.visible = who === 'target' && gripped.has(clip.name);
    if (stick.visible) {
      const r = palm('Right'), l = palm('Left'), ax = l.clone().sub(r).normalize();
      const s0 = r.clone().addScaledVector(ax, -0.34), s1 = l.clone().addScaledVector(ax, 0.86);
      stick.position.copy(s0).lerp(s1, 0.5); stick.scale.set(1, s0.distanceTo(s1), 1);
      stick.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), ax);
    }
  };

  // Foot slide in three: toe tip (ToeBase tail ~ child offset along the bone) and ankle, root motion re-added.
  const toeTip = (side) => { const b = bone(side + 'ToeBase'); const p = new THREE.Vector3(0, 0.07, 0); return b.localToWorld(p); };
  const skipSlide = who === 'source';
  const ankle = (side) => bone(side + 'Foot').getWorldPosition(new THREE.Vector3());
  const slide = {};
  for (const clip of skipSlide ? [] : lib.animations) {
    const m = (who === 'target' && manifest.clips.find((c) => c.name === clip.name)) || { rootVelocity: [0, 0, 0], rootSpeedMps: 0 };
    const v = new THREE.Vector3(...m.rootVelocity);
    const N = Math.max(2, Math.round(clip.duration * 60)), dt = clip.duration / N;
    const res = {};
    for (const side of ['Left', 'Right']) {
      let worst = 0;
      for (const fn of [toeTip, ankle]) {
        const pts = [];
        for (let i = 0; i <= N; i++) { pose(clip, Math.min(i * dt, clip.duration - 1e-4)); pts.push(fn(side).clone().addScaledVector(v, i * dt)); }
        const ymin = Math.min(...pts.map((p) => p.y));
        const gate = Math.max(0.35, 0.12 * v.length());
        const speed = (i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N, i + 1)]; const s = (Math.min(N, i + 1) - Math.max(0, i - 1)) * dt; return Math.hypot(b.x - a.x, b.z - a.z) / s; };
        let start = -1;
        for (let i = 0; i <= N + 1; i++) {
          const pl = i <= N && pts[i].y <= ymin + 0.02 && speed(i) < gate;
          if (pl && start < 0) start = i;
          if (!pl && start >= 0) { for (let j = start; j < i; j++) worst = Math.max(worst, Math.hypot(pts[j].x - pts[start].x, pts[j].z - pts[start].z)); start = -1; }
        }
      }
      res[side.toLowerCase()] = +(worst * 100).toFixed(2);
    }
    slide[clip.name] = res;
  }

  // Contact sheet.
  const phases = [0, 0.25, 0.5, 0.75];
  const CW = 240, CH = 330, LBL = 22, COLS = phases.length + 2;
  const order = manifest.clips.map((c) => c.name).filter((n) => lib.animations.some((a) => a.name === n));
  renderer.setSize(CW, CH);
  const out = document.createElement('canvas'); out.id = 'sheet';
  out.width = CW * COLS; out.height = order.length * (CH + LBL);
  const ctx = out.getContext('2d'); ctx.fillStyle = '#2a2a2c'; ctx.fillRect(0, 0, out.width, out.height);
  ctx.font = '14px sans-serif'; ctx.textAlign = 'center';
  const cam = new THREE.PerspectiveCamera(30, CW / CH, 0.05, 50);
  const handCam = new THREE.PerspectiveCamera(30, CW / CH, 0.02, 10);
  let tris = 0;
  order.forEach((name, ri) => {
    const clip = lib.animations.find((a) => a.name === name);
    const cells = [...phases.map((p) => ({ p, view: 'q' })), { p: 0.5, view: 'side' }, { p: 0.5, view: 'hand' }];
    cells.forEach((cell, ci) => {
      pose(clip, Math.min(cell.p * clip.duration, clip.duration - 1e-4));
      const hips = bone('Hips').getWorldPosition(new THREE.Vector3());
      let c = cam;
      if (cell.view === 'q') { cam.position.set(2.3, 1.15, 3.1); cam.lookAt(0, 0.82, 0); }
      else if (cell.view === 'side') { cam.position.set(3.8, 0.95, 0); cam.lookAt(0, 0.82, 0); }
      else {
        const h = bone('RightHand').getWorldPosition(new THREE.Vector3());
        const mid = bone('RightHandMiddle1').getWorldPosition(new THREE.Vector3());
        const tgt = h.clone().lerp(mid, 0.8);
        handCam.position.copy(tgt).add(new THREE.Vector3(-0.42, 0.1, 0.34)); handCam.lookAt(tgt); c = handCam;
      }
      renderer.render(scene, c); tris = Math.max(tris, renderer.info.render.triangles);
      const x = ci * CW, y = ri * (CH + LBL);
      ctx.drawImage(renderer.domElement, x, y);
      ctx.fillStyle = '#e8e4dc';
      const label = cell.view === 'q' ? name + ' ' + Math.round(cell.p * 100) + '%' : cell.view === 'side' ? 'side 50%' : 'right hand 50%';
      ctx.fillText(label, x + CW / 2, y + CH + 16);
    });
  });
  // Pair sheet: paired clips (contract group "pair") on two characters, the partner at
  // pair.partnerOffsetM, both at the same clip time.
  if (who === 'target') {
    const contract = await (await fetch('/contract.json')).json();
    const pairs = contract.clips.filter((c) => c.group === 'pair' && c.pair && c.pair.role !== 'helper' && order.includes(c.name) && order.includes(c.pair.with));
    if (pairs.length) {
      const hero2 = await loader.loadAsync('/hero/${character}.glb');
      const root2 = hero2.scene; scene.add(root2);
      root2.traverse((o) => { if (o.isMesh) { const m = /_LOD(\d+)_/.exec(o.name); o.visible = (m ? Number(m[1]) : 0) === 0; o.castShadow = true; o.frustumCulled = false; } });
      const mixer2 = new THREE.AnimationMixer(root2);
      const views = [[0, 'front'], [0.25, 'q'], [0.5, 'q'], [0.75, 'q'], [0.5, 'back'], [0.5, 'top']];
      const pc = document.createElement('canvas'); pc.id = 'pair'; pc.width = CW * views.length; pc.height = pairs.length * (CH + LBL);
      const px = pc.getContext('2d'); px.fillStyle = '#2a2a2c'; px.fillRect(0, 0, pc.width, pc.height); px.font = '14px sans-serif'; px.textAlign = 'center';
      pairs.forEach((c, ri) => {
        const a = lib.animations.find((x) => x.name === c.name), b = lib.animations.find((x) => x.name === c.pair.with);
        root2.position.set(...c.pair.partnerOffsetM);
        views.forEach(([p, view], ci) => {
          const t = Math.min(p * a.duration, a.duration - 1e-4);
          pose(a, t); stick.visible = false;
          mixer2.stopAllAction(); const ac = mixer2.clipAction(b); ac.reset(); ac.play(); ac.time = Math.min(p * b.duration, b.duration - 1e-4); mixer2.update(0); root2.updateMatrixWorld(true);
          const cx = c.pair.partnerOffsetM[0] / 2;
          if (view === 'front') cam.position.set(cx, 1.2, 3.6); else if (view === 'back') cam.position.set(cx, 1.3, -3.4); else if (view === 'top') cam.position.set(cx + 0.01, 4.2, 0.6); else cam.position.set(cx + 2.4, 1.2, 3.0);
          cam.lookAt(cx, 0.9, 0);
          renderer.render(scene, cam); px.drawImage(renderer.domElement, ci * CW, ri * (CH + LBL));
          px.fillStyle = '#e8e4dc'; px.fillText((ci === 1 ? c.name.replace(/_wounded$/, '') + ' ' : '') + view + ' ' + Math.round(p * 100) + '%', ci * CW + CW / 2, ri * (CH + LBL) + CH + 16);
        });
      });
      scene.remove(root2); document.body.appendChild(pc);
    }
  }
  renderer.domElement.remove(); document.body.appendChild(out);
  const gl = renderer.getContext();
  window.__result = { ok: true, heroLoadMs, animLoadMs, renderer: gl.getParameter(gl.VERSION), bones: skel.bones.length,
    clips: lib.animations.map((a) => a.name), binding, slide, maxTris: tris };
} catch (e) { window.__result = { ok: false, error: String(e && e.stack || e) }; }
</script></body></html>`;
}

function serve(character, set, spec) {
  const srcDir = path.join(ASSETS_SRC, 'work', 'anim', 'src', spec.source.sourceId);
  const sourceFile = path.basename(spec.source.member);
  const heroDir = path.join(ASSETS_SRC, 'out', 'characters', character);
  const animDir = path.join(ASSETS_SRC, 'out', 'anim', set);
  const threeDir = path.join(REPO_ROOT, 'node_modules', 'three');
  const server = createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (url === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }
    if (url === '/' || url === '/index.html') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(page(character, set, sourceFile));
      return;
    }
    if (url === '/contract.json') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(readFileSync(path.join(SPECS_DIR, 'anim-contract.json')));
      return;
    }
    if (url === '/spec.json') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(spec));
      return;
    }
    let file = null;
    let base = null;
    if (url.startsWith('/three/')) [file, base] = [path.join(threeDir, url.slice(7)), threeDir];
    else if (url.startsWith('/hero/')) [file, base] = [path.join(heroDir, url.slice(6)), heroDir];
    else if (url.startsWith('/anim/')) [file, base] = [path.join(animDir, url.slice(6)), animDir];
    else if (url.startsWith('/src/')) [file, base] = [path.join(srcDir, url.slice(5)), srcDir];
    try {
      if (!file || !file.startsWith(base + path.sep) || !statSync(file).isFile()) throw new Error('not found');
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
  const set = args.includes('--id') ? args[args.indexOf('--id') + 1] : 'loco_base';
  const spec = readJson(path.join(SPECS_DIR, 'anim', `${set}.json`));
  const character = args.includes('--character') ? args[args.indexOf('--character') + 1] : spec.target.character;
  if (!/^[a-z0-9_]+$/.test(set) || !/^[a-z0-9_]+$/.test(character)) throw new Error('bad id');
  const outDir = path.join(ASSETS_SRC, 'out', 'anim', set, 'three');
  mkdirSync(outDir, { recursive: true });
  const manifest = readJson(path.join(ASSETS_SRC, 'out', 'anim', set, `${set}.manifest.json`));
  const server = await serve(character, set, spec);
  const base = `http://127.0.0.1:${server.address().port}/`;
  const sheet = path.join(outDir, 'contact.png');
  const sourceSheet = path.join(outDir, 'contact_source.png');
  let browser = null;
  let r = null;
  const errors = [];
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const pg = await browser.newPage({ viewport: { width: 1500, height: 1200 } });
    pg.on('pageerror', (e) => errors.push(String(e)));
    pg.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text());
    });
    await pg.goto(base);
    await pg.waitForFunction(() => window.__result, null, { timeout: 180_000 });
    r = await pg.evaluate(() => window.__result);
    if (r.ok) await pg.locator('#sheet').screenshot({ path: sheet });
    if (r.ok && (await pg.locator('#pair').count())) await pg.locator('#pair').screenshot({ path: path.join(outDir, 'pair.png') });
    await pg.close();
    // Same sheet on the source mannequin, for judging the retarget against its source.
    const ps = await browser.newPage({ viewport: { width: 1500, height: 1200 } });
    ps.on('pageerror', (e) => errors.push(`source sheet: ${e}`));
    await ps.goto(`${base}?who=source`);
    await ps.waitForFunction(() => window.__result, null, { timeout: 180_000 });
    const rs = await ps.evaluate(() => window.__result);
    if (!rs.ok) errors.push(`source sheet: ${rs.error}`);
    else await ps.locator('#sheet').screenshot({ path: sourceSheet });
    await ps.close();
  } finally {
    if (browser) await browser.close();
    server.close();
  }
  if (!r.ok) throw new Error(`three check failed: ${r.error}`);
  const failures = [];
  if (errors.length) failures.push(`console: ${errors.slice(0, 3).join(' | ')}`);
  for (const c of spec.clips) {
    const b = r.binding[c.name];
    if (!b) failures.push(`${c.name} missing in three`);
    else if (b.missing.length) failures.push(`${c.name} tracks with no bone: ${b.missing.join(',')}`);
  }
  const rows = manifest.clips.map((c) => ({ name: c.name, blender: c.footSlideCm, three: r.slide[c.name], flag: c.footSlideFlag }));
  const report = { set, character, ok: failures.length === 0, ...r, footSlideCm: rows, consoleErrors: errors, failures };
  const reportPath = path.join(outDir, 'check.json');
  writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
  log(`  loaded ${character}.glb in ${r.heroLoadMs} ms, ${set}.glb in ${r.animLoadMs} ms (${r.renderer}); ${r.bones} bones; ${r.clips.length} clips bind`);
  for (const row of rows) log(`  ${row.name.padEnd(18)} slide cm L/R blender ${row.blender.left}/${row.blender.right}  three ${row.three?.left}/${row.three?.right}${row.flag ? '  FOOT SLIDE' : ''}`);
  log(`  contact sheets ${rel(sheet)}, ${rel(sourceSheet)} (source mannequin, same layout)`);
  if (failures.length) throw new Error(`${failures.length} check(s) failed; see ${rel(reportPath)}`);

  const stepKey = process.env.PIPELINE_STEP_KEY;
  const stepHash = process.env.PIPELINE_INPUTS_HASH;
  if (stepKey && stepHash) {
    const outputs = {};
    for (const p of [reportPath, sheet, sourceSheet]) outputs[rel(p)] = await describeOutput(p);
    markDone(stepKey, stepHash, { outputs, info: { clips: r.clips, character } });
  }
  log(`${STEP}: ${set} on ${character} OK`);
}

main().catch((err) => {
  console.error(`[pipeline] ${STEP} FAILED: ${err.stack || err}`);
  process.exit(1);
});
