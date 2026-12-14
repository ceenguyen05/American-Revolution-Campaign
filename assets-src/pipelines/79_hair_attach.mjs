// 79_hair_attach.mjs: puts the 1775 hair (58_hair_build.py output) into a copy of a pool head glb (ART-15).
//
//   node assets-src/pipelines/79_hair_attach.mjs --id pool_m01 [--variants natural,club,plait] [--force]
//
// Input : out/characters/<id>/<id>.glb (70's bald head, left untouched), work/hair/<id>/<style>.json (58),
//         specs/hair/heads.json, out/shared/hair/hair.json (76), the head's texture folder.
// Output: out/characters/<id>/<id>.hair-<variant>.glb  plus <id>.hair-<variant>.budget.json
//         natural = the head's own style (civilian and militia pools), club / plait = the British variants.
//
// Per LOD 0..3 one skinned mesh `<id>_LOD<n>_hair` (one primitive: shell, queue, ribbon, side rolls) on the head's
// own skin (Head / Neck / Spine2 weights), one material `<id>_hair`: baseColor = the shared grey strand map times the
// factor hexLinear / meanAlbedo, vertex colour (ambient shading, ribbon black, rim alpha) multiplies, alpha mask 0.5.
// The map and its normal map are shared files in out/shared/hair (the glb points at `../../shared/hair/tex/1k/...`,
// the loader swaps the tier), so a hair variant costs geometry only (about 70 KB). Same container as 70: meshopt,
// KTX2 external, validated with gltf-validator.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ASSETS_SRC, SPECS_DIR, describeOutput, entryIsFresh, inputsHash, log, readJson, rel } from './common/state.mjs';
import { begin, done, fail, getEntry } from './common/hair_state.mjs';
import { loadGltfSdk } from './common/tools.mjs';
import { packGlb } from './common/env_glb.mjs';

const STEP = '79_hair_attach';
const OUT = path.join(ASSETS_SRC, 'out');
const WORK = path.join(ASSETS_SRC, 'work', 'hair');
const MAX_HAIR_TRIS = [3200, 1200, 450, 130];
const MAX_VARIANT_BYTES = 1000000;

const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const hexLin = (hex) => [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255));


export function variantList(heads, id) {
  const h = heads.heads[id];
  const out = [{ variant: 'natural', style: h.natural, colour: h.colour, powder: false }];
  for (const [v, cfg] of Object.entries(h.british ?? {})) out.push({ variant: v, style: v, colour: cfg.colour, powder: Boolean(cfg.powder) });
  return out;
}

/**
 * ART-26: the head glb WITHOUT hair, one per head (`<id>.head.glb`), with the face morphs the head keeps (specs/hair/heads.json dropMorphLods,
 * the head's pool.dropMorphs). The hair variants no longer repeat the head: each `<id>.hair-<variant>.glb` holds the hair meshes only, bound to the
 * same skeleton by bone name like an outfit's garments. The loader composes head glb + hair glb + outfit glb.
 */
function dropMorphs(root, lods) {
  for (const node of root.listNodes()) {
    const mesh = node.getMesh();
    const lod = Number(/_LOD(\d+)_/.exec(node.getName())?.[1] ?? -1);
    if (!mesh || !(lods === 'all' || lods.has(lod))) continue;
    for (const prim of mesh.listPrimitives()) for (const tg of prim.listTargets()) { const accs = tg.listAttributes(); prim.removeTarget(tg); tg.dispose(); for (const a of accs) a.dispose(); }
    mesh.setWeights([]);
    const ex = { ...(mesh.getExtras() ?? {}) };
    delete ex.targetNames;
    mesh.setExtras(ex);
  }
}

async function writeHeadGlb(sdk, id, heads) {
  const { NodeIO, Format } = sdk.core;
  const { ALL_EXTENSIONS } = sdk.extensions;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': sdk.meshopt.MeshoptEncoder, 'meshopt.decoder': sdk.meshopt.MeshoptDecoder });
  const doc = await io.read(path.join(OUT, 'characters', id, `${id}.glb`));
  const root = doc.getRoot();
  const all = readJson(path.join(SPECS_DIR, 'characters', `${id}.json`)).pool?.dropMorphs;
  const lods = all ? 'all' : new Set(heads.dropMorphLods ?? []);
  if (all || lods.size) dropMorphs(root, lods);
  doc.createExtension(sdk.extensions.EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: sdk.extensions.EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const { json, resources } = await io.writeJSON(doc, { format: Format.GLTF, basename: id });
  const glb = packGlb(json, resources);
  const file = path.join(OUT, 'characters', id, `${id}.head.glb`);
  writeFileSync(file, glb);
  writeFileSync(file.replace(/\.glb$/, '.budget.json'), `${JSON.stringify({ id, glbBytes: glb.length, morphLodsDropped: all ? 'all' : [...lods] }, null, 2)}\n`);
  log(`  ${id}.head.glb: ${(glb.length / 1024).toFixed(0)} KB`);
  return glb.length;
}

async function attach(sdk, id, v, heads, hairLib, force) {
  const { NodeIO, Format } = sdk.core;
  const { ALL_EXTENSIONS } = sdk.extensions;
  const src = path.join(OUT, 'characters', id, `${id}.glb`);
  const hairJson = path.join(WORK, id, `${v.style}.json`);
  if (!existsSync(hairJson)) throw new Error(`${hairJson} missing: run 58_hair_build.py for ${id} first`);
  const outGlb = path.join(OUT, 'characters', id, `${id}.hair-${v.variant}.glb`);
  const stateKey = `art15:attach:${id}:${v.variant}`;
  const hash = await inputsHash([src, hairJson, path.join(OUT, 'characters', id, `${id}.head.glb`), path.join(SPECS_DIR, 'hair', 'heads.json'), path.join(SPECS_DIR, 'characters', `${id}.json`), path.join(OUT, 'shared', 'hair', 'hair.json'), fileURLToPath(import.meta.url)], { v: v.variant, style: v.style, colour: v.colour, powder: v.powder });
  if (!force && existsSync(outGlb) && (await entryIsFresh(getEntry(stateKey), hash))) {
    log(`  ${id}/${v.variant}: fresh`);
    return JSON.parse(readFileSync(outGlb.replace(/\.glb$/, '.budget.json'), 'utf8'));
  }
  begin(stateKey, hash);
  const hair = JSON.parse(readFileSync(hairJson, 'utf8'));
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'meshopt.encoder': sdk.meshopt.MeshoptEncoder,
    'meshopt.decoder': sdk.meshopt.MeshoptDecoder,
  });
  const doc = await io.read(src);
  const root = doc.getRoot();
  const scene = root.listScenes()[0];
  const skin = root.listSkins()[0];
  const joints = skin.listJoints();
  const jIndex = Object.fromEntries(hair.joints.map((n) => [n, joints.findIndex((j) => j.getName() === n)]));
  for (const [n, i] of Object.entries(jIndex)) if (i < 0) throw new Error(`${id}: skin has no joint ${n}`);
  const buffer = root.listBuffers()[0];

  // 70 quantized the head to normalized int16 and folded the scale and offset into the skin's inverse bind matrices:
  // stored IBM = true IBM x Q, with Q taking the normalized value to metres (Y-up). A second quantize pass would move the
  // head, so the hair is written as floats in that same space (v = Q^-1 p) and the document is only recompressed.
  const ibmAcc = skin.getInverseBindMatrices();
  const jHead = jIndex.Head;
  const ibm = ibmAcc.getElement(jHead, []);
  const mulM = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
  const Q = mulM(joints[jHead].getWorldMatrix(), ibm);
  const diag = [Q[0], Q[5], Q[10]];
  const off = [Q[1], Q[2], Q[4], Q[6], Q[8], Q[9]];
  if (off.some((x) => Math.abs(x) > 1e-5) || diag.some((x) => !(x > 1e-6))) throw new Error(`${id}: skin quantization is not a scale and offset: ${Q.map((x) => +x.toFixed(5)).join(',')}`);
  const qOff = [Q[12], Q[13], Q[14]];
  const toQ = (x, y, z) => [(x - qOff[0]) / diag[0], (y - qOff[1]) / diag[1], (z - qOff[2]) / diag[2]];
  if (Math.abs(diag[0] - diag[1]) > 1e-6 || Math.abs(diag[1] - diag[2]) > 1e-6) throw new Error(`${id}: non-uniform quantization, normals would skew`);

  // Textures (shared with every head; tier swap is the loader's job) and the material.
  const kind = v.style === 'crop' ? 'coily' : 'strands';
  const mean = hairLib.maps[kind].meanAlbedoLinear;
  const colourHex = v.powder ? heads.powder.colour : v.colour;
  const factor = hexLin(colourHex).map((c) => Math.round(Math.min(1, c / mean) * 1e4) / 1e4);
  const mkTex = (slot) => {
    const name = `hair_${kind}_${slot}`;
    const t = doc.createTexture(name).setMimeType('image/ktx2').setURI(`../../shared/hair/tex/1k/${name}.ktx2`);
    t.setImage(readFileSync(path.join(OUT, 'shared', 'hair', 'tex', '1k', `${name}.ktx2`)));
    return t;
  };
  const mat = doc.createMaterial(`${id}_hair`)
    .setBaseColorFactor([...factor, 1])
    .setBaseColorTexture(mkTex('basecolor'))
    .setNormalTexture(mkTex('normal'))
    .setNormalScale(kind === 'coily' ? 0.9 : 0.8)
    .setRoughnessFactor(v.powder ? 0.92 : kind === 'coily' ? 0.97 : 0.82)
    .setMetallicFactor(0)
    .setAlphaMode('MASK')
    .setAlphaCutoff(0.5)
    .setDoubleSided(true);

  const report = { id, variant: v.variant, style: v.style, colour: colourHex, powder: v.powder, lods: [], nodes: {} };
  hair.lods.forEach((L, lod) => {
    const n = L.positions.length;
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), UV = new Float32Array(n * 2), C = new Float32Array(n * 4);
    const J = new Uint16Array(n * 4), W = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const [x, y, z] = L.positions[i];
      P.set(toQ(x, z, -y), i * 3); // Blender Z-up to glTF Y-up, then into the skin's quantized space
      const [nx, ny, nz] = L.normals[i];
      N.set([nx, nz, -ny], i * 3);
      UV.set([L.uvs[i][0], 1 - L.uvs[i][1]], i * 2);
      C.set(L.colors[i], i * 4);
      L.joints[i].forEach((j, k) => { J[i * 4 + k] = jIndex[hair.joints[j]]; });
      W.set(L.weights[i], i * 4);
    }
    const idx = new Uint32Array(L.indices.length * 3);
    L.indices.forEach((t, i) => idx.set([t[0], t[1], t[2]], i * 3)); // (x, z, -y) is a rotation: the winding stays
    const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buffer);
    const prim = doc.createPrimitive()
      .setAttribute('POSITION', acc('VEC3', P))
      .setAttribute('NORMAL', acc('VEC3', N))
      .setAttribute('TEXCOORD_0', acc('VEC2', UV))
      .setAttribute('COLOR_0', acc('VEC4', C))
      .setAttribute('JOINTS_0', acc('VEC4', J))
      .setAttribute('WEIGHTS_0', acc('VEC4', W))
      .setIndices(acc('SCALAR', idx))
      .setMaterial(mat);
    const name = `${id}_LOD${lod}_hair`;
    const mesh = doc.createMesh(name).addPrimitive(prim);
    const node = doc.createNode(name).setMesh(mesh).setSkin(skin);
    scene.addChild(node);
    const tris = L.indices.length;
    report.lods.push({ lod, verts: n, tris });
    report.nodes[String(lod)] = name;
  });
  // ART-24: a head whose spec says pool.dropMorphs ships without its face morphs (about 500 KB): the people it dresses never speak
  // (native-dress-oriskany.md section 7). Node and mesh names stay, so manifests and loaders see the same head; the face rig skips a mesh
  // that has no morph targets.
  if (readJson(path.join(SPECS_DIR, 'characters', `${id}.json`)).pool?.dropMorphs) {
    for (const mesh of root.listMeshes()) {
      for (const prim of mesh.listPrimitives()) for (const tg of prim.listTargets()) { const accs = tg.listAttributes(); prim.removeTarget(tg); tg.dispose(); for (const a of accs) a.dispose(); }
      mesh.setWeights([]);
      const ex = { ...(mesh.getExtras() ?? {}) };
      delete ex.targetNames;
      mesh.setExtras(ex);
    }
    report.morphsDropped = true;
  }
  // ART-26: this glb holds the hair meshes only (the head is `<id>.head.glb`, written once per head with the morphs the head keeps).
  for (const node of root.listNodes()) if (node.getMesh() && !/_hair$/.test(node.getName())) node.dispose();
  await doc.transform(sdk.functions.prune({ keepLeaves: true }));
  report.hairOnly = true;
  report.headGlb = `characters/${id}/${id}.head.glb`;
  doc.createExtension(sdk.extensions.EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: sdk.extensions.EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const { json, resources } = await io.writeJSON(doc, { format: Format.GLTF, basename: id });
  const glb = packGlb(json, resources);
  const outDir = path.dirname(outGlb);
  mkdirSync(outDir, { recursive: true });
  writeFileSync(outGlb, glb);
  const vr = await sdk.validator.validateBytes(new Uint8Array(glb), {
    uri: path.basename(outGlb),
    externalResourceFunction: (uri) => new Promise((resolve, reject) => {
      try { resolve(new Uint8Array(readFileSync(path.join(outDir, decodeURI(uri))))); } catch (e) { reject(e); }
    }),
  });
  const known = new Set(['UNSUPPORTED_EXTENSION', 'VALUE_NOT_IN_LIST', 'IMAGE_UNRECOGNIZED_FORMAT', 'IMAGE_NPOT_DIMENSIONS', 'TEXTURE_INVALID_IMAGE_MIMETYPE', 'UNUSED_OBJECT']);
  const bad = vr.issues.messages.filter((m) => m.severity === 0 && !(m.code === 'VALUE_NOT_IN_LIST' && m.message.includes('image/ktx2')));
  const failures = [];
  report.lods.forEach((l) => { if (l.tris > MAX_HAIR_TRIS[l.lod]) failures.push(`LOD${l.lod} hair ${l.tris} tris > ${MAX_HAIR_TRIS[l.lod]}`); });
  if (glb.length > MAX_VARIANT_BYTES) failures.push(`glb ${glb.length} > ${MAX_VARIANT_BYTES}`);
  if (bad.length) failures.push(`glTF validation: ${bad.length} error(s): ${bad.slice(0, 3).map((m) => `${m.code} ${m.pointer}`).join('; ')}`);
  report.glbBytes = glb.length;
  report.headGlbBytes = Number(JSON.parse(readFileSync(path.join(OUT, 'characters', id, `${id}.head.budget.json`), 'utf8')).glbBytes);
  report.factor = factor;
  report.textureKind = kind;
  report.ok = failures.length === 0;
  report.failures = failures;
  void known;
  const budgetFile = outGlb.replace(/\.glb$/, '.budget.json');
  writeFileSync(budgetFile, `${JSON.stringify(report, null, 2)}\n`);
  if (failures.length) { fail(stateKey, failures.join('; ')); throw new Error(`${id}/${v.variant}: ${failures.join('; ')}`); }
  done(stateKey, hash, { outputs: { [rel(outGlb)]: await describeOutput(outGlb), [rel(budgetFile)]: await describeOutput(budgetFile) } });
  log(`  ${id}/${v.variant}: ${(glb.length / 1024).toFixed(0)} KB, hair tris ${report.lods.map((l) => l.tris).join('/')}, colour ${colourHex} factor ${factor.join(',')}`);
  return report;
}

async function main() {
  const argv = process.argv.slice(2);
  const arg = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
  const id = arg('--id');
  if (!id) throw new Error('usage: 79_hair_attach.mjs --id <head> [--variants natural,club,plait] [--force]');
  const force = argv.includes('--force');
  const heads = readJson(path.join(SPECS_DIR, 'hair', 'heads.json'));
  if (!heads.heads[id]) throw new Error(`no hair entry for ${id}`);
  const hairLib = readJson(path.join(OUT, 'shared', 'hair', 'hair.json'));
  const want = arg('--variants')?.split(',');
  const sdk = await loadGltfSdk();
  const headBytes = await writeHeadGlb(sdk, id, heads);
  for (const v of variantList(heads, id)) {
    if (want && !want.includes(v.variant)) continue;
    await attach(sdk, id, v, heads, hairLib, force);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then(() => log(`${STEP}: OK`)).catch((err) => { console.error(`[pipeline] ${STEP} FAILED: ${err.stack || err}`); process.exit(1); });
}
