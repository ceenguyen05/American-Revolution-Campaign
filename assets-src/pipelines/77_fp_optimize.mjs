// 77_fp_optimize.mjs: first-person arms, long arms and drill clips -> runtime glbs + manifest (ART-09).
//
// Input:  work/fp/guns.export.glb (33_gun_build.py), work/fp/drill.export.glb + drill.report.json (31_drill_anim.py),
//         out/outfits/<id>/hero_m/<id>.glb (72_optimize_outfit.mjs), out/fp/guns/tex (76_fp_textures.mjs),
//         specs/fp/{guns,drill,arms}.json
// Output (out/fp/, the asset keys fp/guns, fp/drill, fp/arms):
//   guns/<variant>.glb          meshes `<variant>_LOD<n>_<part>` (body, cock, frizzen, rammer, bayonet) in the gun frame,
//                               3 materials gun_wood/gun_iron/gun_brass with KTX2 maps (tex/1k canonical, tier swap by URL)
//   drill/fp_drill.glb          clips only (rig nodes + prop_* nodes), one animation per clip, `clip@variant` where the
//                               muzzle matters; same bone names as the character rig and loco_base
//   drill/fp.manifest.json      the engine contract: mount, clip table, reload stage map, item map, gun anchors and pivots
//   arms/<outfit>.glb           arms-only skinned meshes of one outfit (LOD0 skin + sleeves), the 64-bone rig, the prop_*
//                               nodes and the `fp_mount` node that puts the camera at the origin looking down -Z
// Budgets: specs/fp/*.json (tris, bytes). Fails when over budget or when glTF validation reports errors.
//
//   node assets-src/pipelines/77_fp_optimize.mjs [--step guns|clips|arms|manifest|all] [--outfits id,id]
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ASSETS_SRC, SPECS_DIR, log, readJson, rel } from './common/state.mjs';
import { loadGltfSdk } from './common/tools.mjs';

const STEP = '77_fp_optimize';
const OUT = path.join(ASSETS_SRC, 'out', 'fp');
const WORK = path.join(ASSETS_SRC, 'work', 'fp');
const argv = process.argv.slice(2);
const flag = (n, d) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : d);
const STEPS = flag('--step', 'all') === 'all' ? ['guns', 'clips', 'arms', 'manifest'] : flag('--step').split(',');
const KNOWN_KTX2_VALIDATOR_LIMITS = new Set(['IMAGE_UNRECOGNIZED_FORMAT', 'VALUE_NOT_IN_LIST']);
const PART_BONE = { body: 'prop_gun', bayonet: 'prop_gun', cock: 'prop_cock', frizzen: 'prop_frizzen', rammer: 'prop_rammer' };
const FP_MOUNT_EYE_BLENDER = [0, -0.19, 1.636]; // camera position in rig space (Blender, character faces -Y); eyes + 6 cm forward

const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
const pad4 = (b, fill) => (b.length % 4 === 0 ? b : Buffer.concat([b, Buffer.alloc(4 - (b.length % 4), fill)]));

/** GLB from glTF JSON + its single data buffer; image URIs stay external (same as 72_optimize_outfit). */
function packGlb(json, resources) {
  const withData = json.buffers.map((b, i) => ({ b, i })).filter(({ b }) => b.uri);
  if (withData.length !== 1) throw new Error(`expected 1 data buffer, found ${withData.length}`);
  const dataIdx = withData[0].i;
  if (dataIdx !== 0) {
    const order = [dataIdx, ...json.buffers.map((_, i) => i).filter((i) => i !== dataIdx)];
    const remap = new Map(order.map((o, n) => [o, n]));
    json.buffers = order.map((i) => json.buffers[i]);
    for (const bv of json.bufferViews ?? []) {
      bv.buffer = remap.get(bv.buffer);
      const ext = bv.extensions?.EXT_meshopt_compression;
      if (ext) ext.buffer = remap.get(ext.buffer);
    }
  }
  const bin = Buffer.from(resources[json.buffers[0].uri]);
  delete json.buffers[0].uri;
  const jsonBuf = pad4(Buffer.from(JSON.stringify(json), 'utf8'), 0x20);
  const binBuf = pad4(bin, 0);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + jsonBuf.length + 8 + binBuf.length, 8);
  const jh = Buffer.alloc(8);
  jh.writeUInt32LE(jsonBuf.length, 0);
  jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8);
  bh.writeUInt32LE(binBuf.length, 0);
  bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, jh, jsonBuf, bh, binBuf]);
}

async function validate(sdk, glb, uri, baseDir) {
  const report = await sdk.validator.validateBytes(new Uint8Array(glb), {
    uri,
    externalResourceFunction: (u) => new Promise((resolve, reject) => {
      try { resolve(new Uint8Array(readFileSync(path.join(baseDir, decodeURI(u))))); } catch (err) { reject(err); }
    }),
  });
  const issues = report.issues;
  const real = issues.messages.filter((m) => m.severity <= 1 && !(KNOWN_KTX2_VALIDATOR_LIMITS.has(m.code) && (m.code !== 'VALUE_NOT_IN_LIST' || m.message.includes('image/ktx2'))));
  return { errors: issues.numErrors, warnings: real.filter((m) => m.severity === 1).length, messages: real.slice(0, 12), version: report.validatorVersion };
}

function triCount(node) {
  let t = 0;
  const m = node.getMesh();
  if (m) for (const p of m.listPrimitives()) t += (p.getIndices()?.getCount() ?? 0) / 3;
  return t;
}

async function makeIo(sdk) {
  const { NodeIO } = sdk.core;
  return new NodeIO().registerExtensions(sdk.extensions.ALL_EXTENSIONS).registerDependencies({
    'meshopt.encoder': sdk.meshopt.MeshoptEncoder,
    'meshopt.decoder': sdk.meshopt.MeshoptDecoder,
  });
}

// ---------- guns ----------

async function guns(sdk) {
  const { Format } = sdk.core;
  const { prune, meshopt, dedup } = sdk.functions;
  const { KHRTextureBasisu } = sdk.extensions;
  const spec = readJson(path.join(SPECS_DIR, 'fp', 'guns.json'));
  const build = readJson(path.join(WORK, 'guns.build.json'));
  const texReport = readJson(path.join(OUT, 'guns', 'gun-textures.json'));
  const io = await makeIo(sdk);
  const outDir = path.join(OUT, 'guns');
  mkdirSync(outDir, { recursive: true });
  const result = {};
  const failures = [];
  for (const variant of spec.variants) {
    const doc = await io.read(path.join(WORK, 'guns.export.glb'));
    const root = doc.getRoot();
    // keep this variant's nodes only
    for (const n of root.listNodes()) {
      if (!n.getName().startsWith(`${variant}_LOD`)) { n.dispose(); }
    }
    await doc.transform(prune({ keepLeaves: false, keepAttributes: true }));
    // materials: shared names + KTX2 maps (canonical tier 1k; the loader swaps the tier folder)
    const basisu = doc.createExtension(KHRTextureBasisu).setRequired(true);
    void basisu;
    const texCache = new Map();
    const tex = (m, slot) => {
      const nm = `gun_${m}_${slot}`;
      if (!texCache.has(nm)) texCache.set(nm, doc.createTexture(nm).setImage(readFileSync(path.join(outDir, 'tex', '1k', `${nm}.ktx2`))).setMimeType('image/ktx2').setURI(`tex/1k/${nm}.ktx2`));
      return texCache.get(nm);
    };
    const mats = {};
    for (const m of ['wood', 'iron', 'brass']) {
      const mat = doc.createMaterial(`gun_${m}`).setBaseColorFactor([1, 1, 1, 1]).setMetallicFactor(1).setRoughnessFactor(1).setDoubleSided(false).setAlphaMode('OPAQUE');
      mat.setBaseColorTexture(tex(m, 'basecolor')).setNormalTexture(tex(m, 'normal')).setMetallicRoughnessTexture(tex(m, 'orm')).setOcclusionTexture(tex(m, 'orm')).setOcclusionStrength(1);
      mats[m] = mat;
    }
    for (const mesh of root.listMeshes()) {
      for (const prim of mesh.listPrimitives()) {
        const nm = prim.getMaterial()?.getName() ?? '';
        const kind = nm.replace(`${variant}_`, '');
        if (!mats[kind]) throw new Error(`${variant}: unknown material ${nm}`);
        prim.setMaterial(mats[kind]);
      }
    }
    for (const m of root.listMaterials()) if (!m.getName().startsWith('gun_')) m.dispose();
    for (const t of root.listTextures()) if (!texCache.has(t.getName())) t.dispose();
    await doc.transform(dedup({ keepUniqueNames: true }), prune({ keepLeaves: false }));
    const lodStats = [];
    for (let lod = 0; lod < 3; lod++) {
      const nodes = root.listNodes().filter((n) => n.getMesh() && n.getName().startsWith(`${variant}_LOD${lod}_`));
      lodStats.push({ lod, tris: nodes.reduce((a, n) => a + triCount(n), 0), parts: nodes.map((n) => n.getName().split(`_LOD${lod}_`)[1]) });
    }
    lodStats.forEach((l) => { if (l.tris > spec.budget.trisPerLod[l.lod]) failures.push(`${variant} LOD${l.lod} ${l.tris} tris > ${spec.budget.trisPerLod[l.lod]}`); });
    await doc.transform(meshopt({ encoder: sdk.meshopt.MeshoptEncoder, level: 'high', quantizationVolume: 'mesh' }));
    const { json, resources } = await io.writeJSON(doc, { format: Format.GLTF, basename: variant });
    const glb = packGlb(json, resources);
    const file = path.join(outDir, `${variant}.glb`);
    writeFileSync(file, glb);
    const v = await validate(sdk, glb, `${variant}.glb`, outDir);
    if (v.errors) failures.push(`${variant}: glTF validation ${v.errors} error(s): ${JSON.stringify(v.messages)}`);
    if (glb.length > spec.budget.maxGlbBytes) failures.push(`${variant}: glb ${glb.length} > ${spec.budget.maxGlbBytes}`);
    const b = build.variants[variant];
    result[variant] = { glb: `fp/guns/${variant}.glb`, bytes: glb.length, itemId: spec.itemIds[variant], label: b.label, kind: b.kind, barrelM: b.barrelM, bayonet: b.bayonet, lods: lodStats, anchors: b.anchors, rod: b.rod, yMuzzle: b.yMuzzle, validation: { errors: v.errors, warnings: v.warnings } };
    log(`  gun ${variant}: ${kb(glb.length)}, tris ${lodStats.map((l) => l.tris).join('/')}, validation ${v.errors}e/${v.warnings}w`);
  }
  const textures = {};
  for (const [m, slots] of Object.entries(texReport.maps)) for (const [s, tiers] of Object.entries(slots)) textures[`gun_${m}_${s}`] = Object.fromEntries(Object.entries(tiers).map(([t, d]) => [t, d.bytes]));
  writeFileSync(path.join(WORK, 'guns.opt.json'), `${JSON.stringify({ variants: result, lock: build.lock, textureBytesPerTier: texReport.bytesPerTier, textures }, null, 2)}\n`);
  if (failures.length) { failures.forEach((f) => log(`  FAIL ${f}`)); throw new Error(`${failures.length} gun failure(s)`); }
}

// ---------- clips ----------

const ROT_EPS = 1e-4;
const POS_EPS = 1e-4;
function atRest(channel, sampler) {
  const node = channel.getTargetNode();
  const p = channel.getTargetPath();
  const out = sampler.getOutput();
  const n = out.getCount();
  const v = [];
  if (p === 'rotation') {
    const r = node.getRotation();
    for (let i = 0; i < n; i++) {
      out.getElement(i, v);
      const dot = Math.abs(v[0] * r[0] + v[1] * r[1] + v[2] * r[2] + v[3] * r[3]);
      if (1 - dot > ROT_EPS) return false;
    }
    return true;
  }
  const r = p === 'translation' ? node.getTranslation() : p === 'scale' ? node.getScale() : null;
  if (!r) return false;
  for (let i = 0; i < n; i++) {
    out.getElement(i, v);
    if (Math.abs(v[0] - r[0]) > POS_EPS || Math.abs(v[1] - r[1]) > POS_EPS || Math.abs(v[2] - r[2]) > POS_EPS) return false;
  }
  return true;
}

async function clips(sdk) {
  const { resample, prune, meshopt } = sdk.functions;
  const spec = readJson(path.join(SPECS_DIR, 'fp', 'drill.json'));
  const report = readJson(path.join(WORK, 'drill.report.json'));
  const io = await makeIo(sdk);
  const outDir = path.join(OUT, 'drill');
  mkdirSync(outDir, { recursive: true });
  const doc = await io.read(path.join(WORK, 'drill.export.glb'));
  const root = doc.getRoot();
  const rawBytes = statSync(path.join(WORK, 'drill.export.glb')).size;
  const failures = [];
  if (root.listMeshes().length || root.listSkins().length) failures.push('clips glb must not carry meshes or skins');
  const names = root.listAnimations().map((a) => a.getName());
  for (const c of Object.keys(spec.clips)) if (!names.includes(c)) failures.push(`clip ${c} missing from the export`);
  // The prop_* bones are free bones (no Root parent), so the exporter writes their pose in the armature's own
  // (Blender, Z up) axes. Convert the tracks to glTF axes ((x, y, z) -> (x, z, -y), a proper rotation, so a
  // quaternion's vector part converts the same way) and zero the rest pose: the gun frame meshes are in glTF axes.
  let converted = 0;
  for (const n of root.listNodes()) if (n.getName().startsWith('prop_')) n.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]);
  for (const a of root.listAnimations()) {
    for (const ch of a.listChannels()) {
      const node = ch.getTargetNode();
      const path = ch.getTargetPath();
      if (!node || !node.getName().startsWith('prop_') || (path !== 'translation' && path !== 'rotation')) continue;
      const out = ch.getSampler().getOutput();
      const v = [];
      for (let i = 0; i < out.getCount(); i++) {
        out.getElement(i, v);
        out.setElement(i, path === 'translation' ? [v[0], v[2], -v[1]] : [v[0], v[2], -v[1], v[3]]);
      }
      converted++;
    }
  }
  let dropped = 0;
  for (const a of root.listAnimations()) {
    for (const ch of a.listChannels()) {
      const s = ch.getSampler();
      if (ch.getTargetNode() && atRest(ch, s)) {
        ch.dispose();
        if (!s.listParents().some((p) => p.propertyType === 'AnimationChannel')) s.dispose();
        dropped++;
      }
    }
  }
  await doc.transform(resample({ tolerance: 5e-5 }), prune({ keepLeaves: true, keepAttributes: false }));
  const keys = {};
  for (const a of root.listAnimations()) keys[a.getName()] = { channels: a.listChannels().length, keys: a.listSamplers().reduce((n, s) => n + s.getInput().getCount(), 0) };
  await doc.transform(meshopt({ encoder: sdk.meshopt.MeshoptEncoder, level: 'high' }));
  const glb = Buffer.from(await io.writeBinary(doc));
  const file = path.join(outDir, 'fp_drill.glb');
  writeFileSync(file, glb);
  const v = await validate(sdk, glb, 'fp_drill.glb', outDir);
  const budget = { maxGlbBytes: 786432 };
  if (v.errors) failures.push(`validation ${v.errors} error(s): ${JSON.stringify(v.messages)}`);
  if (glb.length > budget.maxGlbBytes) failures.push(`glb ${glb.length} > ${budget.maxGlbBytes}`);
  writeFileSync(path.join(WORK, 'drill.opt.json'), `${JSON.stringify({ bytes: glb.length, rawBytes, dropped, keys, validation: v, budget }, null, 2)}\n`);
  log(`  clips: ${names.length} animations, ${rawBytes} B raw -> ${glb.length} B (${dropped} rest channels dropped, ${converted} prop tracks converted), validation ${v.errors}e/${v.warnings}w`);
  if (failures.length) { failures.forEach((f) => log(`  FAIL ${f}`)); throw new Error(`${failures.length} clip failure(s)`); }
  void report;
}

// ---------- arms ----------


/** Keep only the triangles whose vertices are weighted to the arm chain (clavicle to fingers); drop the rest. */
function cutToArms(prim, armJoint, threshold) {
  const idxAcc = prim.getIndices();
  const J = prim.getAttribute('JOINTS_0');
  const W = prim.getAttribute('WEIGHTS_0');
  if (!idxAcc || !J || !W) return 0;
  const n = prim.getAttribute('POSITION').getCount();
  const score = new Float32Array(n);
  const j = [0, 0, 0, 0], w = [0, 0, 0, 0];
  for (let v = 0; v < n; v++) {
    J.getElement(v, j);
    W.getElement(v, w);
    let s = 0;
    for (let k = 0; k < 4; k++) if (armJoint[j[k]]) s += w[k];
    score[v] = s;
  }
  const idx = idxAcc.getArray();
  const keep = [];
  for (let t = 0; t < idx.length; t += 3) {
    const s = (score[idx[t]] + score[idx[t + 1]] + score[idx[t + 2]]) / 3;
    if (s >= threshold) keep.push(idx[t], idx[t + 1], idx[t + 2]);
  }
  const remap = new Int32Array(n).fill(-1);
  let count = 0;
  for (const i of keep) if (remap[i] < 0) remap[i] = count++;
  for (const sem of prim.listSemantics()) {
    const acc = prim.getAttribute(sem);
    const es = acc.getElementSize();
    const src = acc.getArray();
    const dst = new src.constructor(count * es);
    for (let v = 0; v < n; v++) if (remap[v] >= 0) for (let k = 0; k < es; k++) dst[remap[v] * es + k] = src[v * es + k];
    acc.setArray(dst);
  }
  idxAcc.setArray(count > 65535 ? new Uint32Array(keep.map((i) => remap[i])) : new Uint16Array(keep.map((i) => remap[i])));
  return keep.length / 3;
}

/**
 * ART-16: the arms' skin. The dressed body in the outfit glb is a texture-free placeholder (72), so the first-person view painted one flat
 * tone. The arms now carry the character's own skin maps (base colour, normal, ORM at the 1k canonical tier; the loader swaps the tier
 * folder), referenced by relative URI inside the same pack, on the body's skin-atlas UVs (72 keeps them), so the engine's skin material
 * (detail normal, mask) works on the hands exactly as on the character. A body without UVs is a build failure.
 */
function giveSkinTextures(doc, skinSpec, skinMat, bodyPrims) {
  for (const prim of bodyPrims) if (!prim.getAttribute('TEXCOORD_0')) throw new Error('arms body has no TEXCOORD_0 (rebuild 72_optimize_outfit: prune keepAttributes)');
  const dir = path.join(ASSETS_SRC, skinSpec.dir);
  const make = (slot) => {
    const name = `${skinSpec.character}_skin_${slot}`;
    const file = path.join(dir, `${name}.ktx2`);
    if (!existsSync(file)) throw new Error(`skin map ${rel(file)} missing (run 70_optimize for ${skinSpec.character})`);
    return doc.createTexture(name).setImage(readFileSync(file)).setMimeType('image/ktx2').setURI(`${skinSpec.uriDir}/${name}.ktx2`);
  };
  const filters = (info) => info.setMagFilter(9729).setMinFilter(9987).setWrapS(10497).setWrapT(10497);
  skinMat.setBaseColorFactor([1, 1, 1, 1]).setBaseColorTexture(make('basecolor')).setMetallicFactor(1).setRoughnessFactor(1)
    .setMetallicRoughnessTexture(make('orm')).setNormalTexture(make('normal')).setNormalScale(skinSpec.normalScale ?? 0.6);
  filters(skinMat.getBaseColorTextureInfo());
  filters(skinMat.getMetallicRoughnessTextureInfo());
  filters(skinMat.getNormalTextureInfo());
}

const srgbToLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const hexToLinear = (hex) => [0, 2, 4].map((i) => srgbToLin(parseInt(hex.replace('#', '').slice(i, i + 2), 16) / 255));

/**
 * ART-16 sleeve variants (specs/fp/arms.json `variants`): another outfit's arms re-tinted and with parts dropped, so the militia, naval and
 * Continental views do not wear the red coat or the farmer's shirt sleeves. Nodes and materials are renamed to the variant id; a tint is
 * a sRGB hex for the material suffix (coat, facing, white), divided by the fabric's mean albedo like 72_optimize_outfit does.
 */
function makeVariant(doc, v, fromId, fabricLib) {
  const root = doc.getRoot();
  for (const n of root.listNodes()) {
    if (!n.getMesh()) continue;
    if (v.drop?.some((p) => n.getName().endsWith(`_${p}`))) { n.dispose(); continue; }
    n.setName(n.getName().replace(`${fromId}_`, `${v.id}_`));
  }
  for (const mat of root.listMaterials()) {
    const nm = mat.getName();
    if (!nm.startsWith(`${fromId}_`)) continue;
    const part = nm.slice(fromId.length + 1);
    mat.setName(`${v.id}_${part}`);
    const tint = v.tints?.[part];
    if (!tint) continue;
    const lib = fabricLib.fabrics[v.fabric ?? 'wool_broadcloth'];
    const lin = hexToLinear(tint);
    mat.setBaseColorFactor([...lin.map((c) => Math.min(1, c / lib.meanAlbedoLinear)), 1]);
    const sheen = mat.getExtension('KHR_materials_sheen');
    if (sheen && lib.sheen) sheen.setSheenColorFactor(lin.map((c) => Math.min(1, Math.sqrt(c) * (lib.sheen.colorFromTint ?? 0.5))));
  }
}

async function arms(sdk, outfits) {
  const { Format } = sdk.core;
  const { prune, meshopt, dedup } = sdk.functions;
  const armSpec = readJson(path.join(SPECS_DIR, 'fp', 'arms.json'));
  const drill = readJson(path.join(SPECS_DIR, 'fp', 'drill.json'));
  void drill;
  const io = await makeIo(sdk);
  const outDir = path.join(OUT, 'arms');
  mkdirSync(outDir, { recursive: true });
  const failures = [];
  const report = {};
  const variants = new Map((armSpec.variants ?? []).map((v) => [v.id, v]));
  const fabricLib = readJson(path.join(ASSETS_SRC, 'out', 'shared', 'fabric', 'fabric.json'));
  for (const id of outfits) {
    const variant = variants.get(id) ?? null;
    const fromId = variant?.from ?? id;
    const src = path.join(ASSETS_SRC, 'out', 'outfits', fromId, 'hero_m', `${fromId}.glb`);
    if (!existsSync(src)) { failures.push(`${id}: ${rel(src)} missing (run the outfit pipeline)`); continue; }
    const doc = await io.read(src);
    const root = doc.getRoot();
    const skin = root.listSkins()[0];
    const joints = skin.listJoints();
    const bodyRe = new RegExp(armSpec.bodyJoints), garmentRe = new RegExp(armSpec.garmentJoints);
    const bodyJoint = joints.map((jn) => bodyRe.test(jn.getName()));
    const garmentJoint = joints.map((jn) => garmentRe.test(jn.getName()));
    if (variant) makeVariant(doc, variant, fromId, fabricLib);
    const lodKey = `_LOD${armSpec.lod}_`;
    let tris = 0;
    const parts = [];
    for (const n of root.listNodes()) {
      if (!n.getMesh()) continue;
      if (!n.getName().includes(lodKey) || armSpec.skipParts?.some((sp) => n.getName().endsWith(`_${sp}`))) { n.dispose(); continue; }
      let t = 0;
      for (const prim of n.getMesh().listPrimitives()) t += cutToArms(prim, n.getName().endsWith('_body') ? bodyJoint : garmentJoint, armSpec.keepWeight);
      if (t === 0) { n.dispose(); continue; }
      tris += t;
      parts.push({ node: n.getName(), tris: t });
    }
    // the skin maps and UVs (ART-16)
    const skinMat = root.listMaterials().find((m) => /_skin$/.test(m.getName()));
    const bodyNode = root.listNodes().find((n) => n.getMesh() && n.getName().endsWith('_body'));
    if (skinMat && bodyNode && armSpec.skin) giveSkinTextures(doc, armSpec.skin, skinMat, bodyNode.getMesh().listPrimitives());
    // prop nodes next to the Root bone, then the mount
    const rig = root.listScenes()[0].listChildren().find((n) => n.getName().endsWith('_rig'));
    if (!rig) throw new Error(`${id}: rig node not found`);
    for (const nm of ['prop_gun', 'prop_cock', 'prop_frizzen', 'prop_rammer']) {
      const pn = doc.createNode(nm);
      if (nm === 'prop_gun') rig.addChild(pn);
      else rig.listChildren().find((c) => c.getName() === 'prop_gun')?.addChild(pn);
    }
    const [ex, ey, ez] = FP_MOUNT_EYE_BLENDER;
    const eyeGltf = [ex, ez, -ey];
    const mount = doc.createNode('fp_mount').setRotation([0, 1, 0, 0]).setTranslation([eyeGltf[0], -eyeGltf[1], eyeGltf[2]]);
    const scene = root.listScenes()[0];
    for (const c of scene.listChildren()) { scene.removeChild(c); mount.addChild(c); }
    scene.addChild(mount);
    for (const t of root.listAccessors()) t.setSparse(false);
    await doc.transform(dedup(), prune({ keepLeaves: true }));
    // textures referenced by the glb live in out/shared/fabric (../../shared/fabric from out/fp/arms)
    for (const t of root.listTextures()) {
      const u = t.getURI();
      if (u.startsWith('../../../shared/')) t.setURI(u.replace('../../../shared/', '../../shared/'));
    }
    await doc.transform(meshopt({ encoder: sdk.meshopt.MeshoptEncoder, level: 'high', quantizationVolume: 'scene' }));
    const { json, resources } = await io.writeJSON(doc, { format: Format.GLTF, basename: id });
    const glb = packGlb(json, resources);
    const file = path.join(outDir, `${id}.glb`);
    writeFileSync(file, glb);
    const v = await validate(sdk, glb, `${id}.glb`, outDir);
    if (v.errors) failures.push(`${id}: validation ${v.errors} error(s): ${JSON.stringify(v.messages)}`);
    if (tris > armSpec.budget.maxTris) failures.push(`${id}: ${tris} tris > ${armSpec.budget.maxTris}`);
    if (glb.length > armSpec.budget.maxGlbBytes) failures.push(`${id}: glb ${glb.length} > ${armSpec.budget.maxGlbBytes}`);
    report[id] = { glb: `fp/arms/${id}.glb`, bytes: glb.length, tris, parts, joints: joints.length, validation: { errors: v.errors, warnings: v.warnings } };
    log(`  arms ${id}: ${kb(glb.length)}, ${tris} tris in ${parts.length} meshes, validation ${v.errors}e/${v.warnings}w`);
  }
  writeFileSync(path.join(WORK, 'arms.opt.json'), `${JSON.stringify(report, null, 2)}\n`);
  if (failures.length) { failures.forEach((f) => log(`  FAIL ${f}`)); throw new Error(`${failures.length} arms failure(s)`); }
}

// ---------- manifest ----------

function manifest() {
  const spec = readJson(path.join(SPECS_DIR, 'fp', 'drill.json'));
  const gspec = readJson(path.join(SPECS_DIR, 'fp', 'guns.json'));
  const report = readJson(path.join(WORK, 'drill.report.json'));
  const gopt = readJson(path.join(WORK, 'guns.opt.json'));
  const aopt = readJson(path.join(WORK, 'arms.opt.json'));
  const dopt = readJson(path.join(WORK, 'drill.opt.json'));
  const stageMap = readJson(path.join(SPECS_DIR, 'fp', 'stages.json'));
  const [ex, ey, ez] = FP_MOUNT_EYE_BLENDER;
  const clipsOut = Object.entries(spec.clips).map(([name, c]) => ({
    name,
    durationS: report.clips[name].duration,
    frames: report.clips[name].frames,
    loop: Boolean(c.loop),
    variantClips: report.variantClips?.[name] ?? [],
    keys: dopt.keys[name],
  }));
  const out = {
    $comment: 'ART-09 first-person contract. Written by 77_fp_optimize.mjs; meaning of every field is in assets-src/pipelines/README.md ("First-person arms and drill clips").',
    version: 1,
    fps: report.fps,
    coordinate: 'glTF (Y up, -Z forward after the mount); gun frame: origin at the pan, muzzle +Z in glTF (Blender -Y), up +Y',
    mount: {
      node: 'fp_mount',
      cameraRigBlender: FP_MOUNT_EYE_BLENDER,
      cameraRigGltf: [ex, ez, -ey],
      note: 'Add the arms glTF scene to the camera as is: the fp_mount node (rotation 180 deg about Y, translation -R*camera) puts the camera at the origin looking down -Z. Camera = the animated eyes + 6 cm forward at the standing rig; the arms clips are authored for it. Skinned meshes: frustumCulled = false. Render the view-model with a near plane of 0.05 to 0.1 and its own depth range so it never clips into walls.',
      fovDeg: spec.preview.fovDeg,
    },
    clipsGlb: 'fp/drill/fp_drill.glb',
    clipsGlbBytes: dopt.bytes,
    clips: clipsOut,
    variantSuffix: '@<variant>: the clip for that gun variant where the ramrod/muzzle position matters (load stages charge, draw-rammer, ram, return-rammer); play `clip` for militia-musket and when no `clip@variant` exists',
    stageClips: stageMap.stageClips,
    actionClips: stageMap.actionClips,
    drive: stageMap.drive,
    propBones: { gun: 'prop_gun', cock: 'prop_cock', frizzen: 'prop_frizzen', rammer: 'prop_rammer', partBone: PART_BONE, note: 'All four bones rest at the identity (origin of the rig); each clip animates them to carry the full gun-frame transform. Parent each gun part node to its bone.' },
    guns: gopt.variants,
    items: Object.fromEntries(Object.entries(gspec.itemIds).map(([v, id]) => [id, v])),
    lock: gopt.lock,
    arms: aopt,
    outfitArms: stageMap.outfitArms,
    textures: { tiers: ['512', '1k', '2k'], canonical: '1k', note: 'glb texture URIs name tex/1k/; swap the folder with the loader URL modifier like every other asset', bytesPerTier: gopt.textureBytesPerTier },
  };
  mkdirSync(path.join(OUT, 'drill'), { recursive: true });
  writeFileSync(path.join(OUT, 'drill', 'fp.manifest.json'), `${JSON.stringify(out, null, 2)}\n`);
  log(`  manifest: ${clipsOut.length} clips, ${Object.keys(gopt.variants).length} guns, ${Object.keys(aopt).length} arms sets`);
}

async function main() {
  const sdk = await loadGltfSdk();
  const armSpec = readJson(path.join(SPECS_DIR, 'fp', 'arms.json'));
  const outfits = (flag('--outfits', null)?.split(',')) ?? [...armSpec.outfits, ...(armSpec.variants ?? []).map((v) => v.id)];
  if (STEPS.includes('guns')) await guns(sdk);
  if (STEPS.includes('clips')) await clips(sdk);
  if (STEPS.includes('arms')) await arms(sdk, outfits);
  if (STEPS.includes('manifest')) manifest();
  log(`${STEP}: OK (${STEPS.join(', ')})`);
}

main().catch((err) => {
  console.error(`[pipeline] ${STEP} FAILED: ${err.stack || err}`);
  process.exit(1);
});
void copyFileSync;
