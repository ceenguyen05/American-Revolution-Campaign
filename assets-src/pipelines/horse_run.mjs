// horse_run.mjs: ART-10 orchestrator (state keys `art10:*`). Saddle horse: Blender build (34_horse_build.py) -> meshopt glb + budget gate -> horse.kit.json.
// Idempotent: a step is skipped when its input hash and outputs still match. node assets-src/pipelines/horse_run.mjs [--force]
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ASSETS_SRC, PIPELINES_DIR, SPECS_DIR, describeOutput, entryIsFresh, inputsHash, log, readJson, rel } from './common/state.mjs';
import { loadGltfSdk } from './common/tools.mjs';
import { packGlb } from './common/env_glb.mjs';
import { begin, done, fail, getEntry, key } from './common/art10_state.mjs';
import { existsSync, readFileSync as readBin } from 'node:fs';

const COATS = ['bay', 'chestnut', 'black', 'grey', 'dun']; // horse_textures.mjs

const BLENDER = process.env.BLENDER_EXE || 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe';
const force = process.argv.includes('--force');
const P = (f) => path.join(PIPELINES_DIR, f);
const WORK = path.join(ASSETS_SRC, 'work', 'horse');
const OUT = path.join(ASSETS_SRC, 'out', 'horse');
const spec = readJson(path.join(SPECS_DIR, 'horse.json'));

async function build() {
  const k = key('horse', 'build');
  const files = ['34_horse_build.py', 'common/horsegen.py', 'specs/horse.json'].map(P);
  const hash = await inputsHash(files, {});
  const outs = [path.join(WORK, 'horse.export.glb'), path.join(WORK, 'horse.build.json')];
  if (!force && (await entryIsFresh(getEntry(k), hash))) { log('  horse build: fresh'); return; }
  begin(k, hash);
  mkdirSync(WORK, { recursive: true });
  const r = spawnSync(BLENDER, ['-b', '--factory-startup', '-noaudio', '-P', P('34_horse_build.py'), '--', '--out', WORK], { encoding: 'utf8', windowsHide: true, timeout: 900_000 });
  if (r.status !== 0 || !/HORSEBUILD OK/.test(r.stdout || '')) { const m = `blender horse build failed: ${(r.stdout || '').split('\n').filter((l) => /Error|Traceback|File "/.test(l)).slice(-8).join(' | ')}`; fail(k, m); throw new Error(m); }
  const desc = {};
  for (const f of outs) desc[rel(f)] = await describeOutput(f);
  done(k, hash, { outputs: desc, info: { stdout: (r.stdout.match(/HORSEBUILD OK.*/) || [''])[0] } });
  log(`  horse build: ${(r.stdout.match(/HORSEBUILD OK.*/) || [''])[0]}`);
}

const toGltf = (p) => [p[0], p[2], -p[1]].map((v) => Math.round(v * 10000) / 10000);

async function optimize() {
  const k = key('horse', 'optimize');
  const inGlb = path.join(WORK, 'horse.export.glb');
  const buildJson = path.join(WORK, 'horse.build.json');
  const coatFile = (tier, n) => path.join(OUT, 'tex', tier, `coat_${n}.ktx2`);
  const hash = await inputsHash([inGlb, buildJson, P('specs/horse.json'), P('horse_run.mjs'), ...COATS.map((n) => coatFile('1k', n)).filter(existsSync)], {});
  const outGlb = path.join(OUT, 'horse.glb');
  const kitF = path.join(OUT, 'horse.kit.json');
  if (!force && (await entryIsFresh(getEntry(k), hash))) { log('  horse optimize: fresh'); return; }
  begin(k, hash);
  try {
    const sdk = await loadGltfSdk();
    const { NodeIO, Format } = sdk.core;
    const { prune, meshopt } = sdk.functions;
    const io = new NodeIO().registerExtensions(sdk.extensions.ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': sdk.meshopt.MeshoptEncoder, 'meshopt.decoder': sdk.meshopt.MeshoptDecoder });
    const doc = await io.read(inGlb);
    // the base coat (bay) is the glb's own map; the engine swaps in a variant from horse.kit.json coatMaps (rig keeps the tack on this one)
    const { KHRTextureBasisu } = sdk.extensions;
    const coatMat = doc.getRoot().listMaterials()[0];
    if (!coatMat) throw new Error('horse glb has no material');
    if (!existsSync(coatFile('1k', 'bay'))) throw new Error('coat maps missing: run horse_textures.mjs first');
    const baseTex = doc.createTexture('coat_bay').setImage(readBin(coatFile('1k', 'bay'))).setMimeType('image/ktx2').setURI('tex/1k/coat_bay.ktx2');
    coatMat.setBaseColorFactor([1, 1, 1, 1]).setBaseColorTexture(baseTex).setMetallicFactor(0).setRoughnessFactor(0.8);
    doc.createExtension(KHRTextureBasisu).setRequired(true);
    await doc.transform(prune());
    const root = doc.getRoot();
    const tris = {};
    const draws = {};
    for (const node of root.listNodes()) {
      const mesh = node.getMesh();
      const mm = mesh && /_LOD(\d+)$/.exec(node.getName());
      if (!mm) continue;
      let t = 0;
      for (const p of mesh.listPrimitives()) t += (p.getIndices()?.getCount() ?? 0) / 3;
      tris[mm[1]] = (tris[mm[1]] ?? 0) + t;
      draws[mm[1]] = (draws[mm[1]] ?? 0) + mesh.listPrimitives().length;
    }
    const lods = [0, 1, 2].map((i) => ({ lod: i, tris: tris[i] ?? 0, draws: draws[i] ?? 0 }));
    const hasUv = root.listMeshes().every((m) => m.listPrimitives().every((p) => !!p.getAttribute('TEXCOORD_0')));
    const hasColor = root.listMeshes().every((m) => m.listPrimitives().every((p) => !!p.getAttribute('COLOR_0')));
    await doc.transform(meshopt({ encoder: sdk.meshopt.MeshoptEncoder, level: 'high', quantizePosition: 14, quantizeTexcoord: 14, quantizeNormal: 10, quantizationVolume: 'mesh' }));
    const { json, resources } = await io.writeJSON(doc, { format: Format.GLTF, basename: 'horse' });
    const glb = packGlb(json, resources);
    mkdirSync(OUT, { recursive: true });
    writeFileSync(outGlb, glb);
    const report = await sdk.validator.validateBytes(new Uint8Array(glb), { uri: 'horse.glb', externalResourceFunction: (uri) => new Promise((res, rej) => { try { res(new Uint8Array(readFileSync(path.join(OUT, decodeURI(uri))))); } catch (e) { rej(e); } }) });
    for (const m of report.issues.messages.filter((x) => x.severity === 0)) log(`  validator error: ${m.code} ${m.message} ${m.pointer ?? ''}`);
    const failures = [];
    spec.budget.trisPerLod.forEach((cap, i) => { if (lods[i].tris > cap) failures.push(`LOD${i} ${lods[i].tris} tris > ${cap}`); });
    if (root.listMaterials().length > spec.budget.maxMaterials) failures.push('too many materials');
    if (glb.length > spec.budget.maxGlbBytes) failures.push(`glb ${glb.length} > ${spec.budget.maxGlbBytes}`);
    if (report.issues.numErrors > 0) failures.push(`glTF validation: ${report.issues.numErrors} error(s)`);
    if (!hasUv) failures.push('TEXCOORD_0 missing on a primitive (coat map UVs)');
    if (!hasColor) failures.push('COLOR_0 missing on a primitive (coat colour would be lost)');
    const build = readJson(buildJson);
    const anchors = Object.fromEntries(Object.entries(spec.anchors).map(([n, p]) => [n, toGltf(p)]));
    const pivots = Object.fromEntries(Object.entries(build.pivots).map(([n, p]) => [n, { ...p, top: toGltf(p.top), joint: toGltf(p.joint) }]));
    const kit = { id: 'horse', glb: 'horse/horse.glb', title: spec.title, glbBytes: glb.length, lods, lodDistances: spec.lodDistances, space: 'three: +Y up, nose toward -Z, right side +X, origin on the ground at mid barrel', anchors, pivots, tailPivot: toGltf(build.tailPivot), nodes: build.nodes ? Object.keys(build.nodes) : [], gaits: spec.gaits, tailSwing: spec.tailSwing, pitchConvention: 'rotation.x positive swings the foot toward the nose (-Z); knee and hock flex with the same sign applied to the lower pivot, negative bends the foot back and up', coat: 'KTX2 coat map (bay) on one material, side-projection UVs (specs/horse.json coatUv) shared by every LOD; COLOR_0 is neutral grey shading (umbra, muscle sheen, eyes, hair variation); mane and tail sample the hair patch and the tack the white patch of the atlas. Variants in coatMaps (path = tier-folder path inside the pack, engine moves the tier).',
      coatMaps: Object.fromEntries(COATS.map((n) => [n, `horse/tex/512/coat_${n}.ktx2`])),
      coatUv: spec.coatUv, license: 'own work, no third-party mesh or texture' };
    writeFileSync(kitF, `${JSON.stringify(kit, null, 2)}\n`);
    log(`  horse: LOD tris ${lods.map((l) => l.tris).join('/')}, draws ${lods.map((l) => l.draws).join('/')}, glb ${(glb.length / 1024).toFixed(1)} KB, validation errors ${report.issues.numErrors}`);
    if (failures.length) { for (const f of failures) log(`  OVER BUDGET / INVALID: ${f}`); throw new Error(`horse: ${failures.join('; ')}`); }
    done(k, hash, { outputs: { [rel(outGlb)]: await describeOutput(outGlb), [rel(kitF)]: await describeOutput(kitF) }, info: { glbBytes: glb.length, tris: lods.map((l) => l.tris) } });
  } catch (err) { fail(k, err); throw err; }
}

function textures() {
  const r = spawnSync(process.execPath, [P('horse_textures.mjs'), ...(force ? ['--force'] : [])], { encoding: 'utf8', windowsHide: true });
  process.stdout.write(r.stdout || '');
  if (r.status !== 0) throw new Error(`horse_textures failed: ${r.stderr}`);
}

try { await build(); textures(); await optimize(); log('horse_run: OK'); } catch (e) { console.error(`[pipeline] horse_run FAILED: ${e.stack || e}`); process.exit(1); }
