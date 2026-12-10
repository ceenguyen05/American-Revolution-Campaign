// 72_optimize_outfit.mjs: an outfit fitted to a character (21_fit_outfit) -> runtime glb + budget.
//
// Runtime format (same contract as the characters, ADR 0006 ruling 9): one meshopt .glb, one skin on the
// character's 64-bone rig, textures external. Garment materials <outfit>_<part> reference the SHARED fabric
// library (out/shared/fabric/tex/1k/<fabric>_<slot>.ktx2, relative URI ../../../shared/fabric/tex/1k/...),
// so the engine's "/tex/1k/" -> "/tex/<tier>/" URL modifier picks the tier, and every outfit shares one
// fabric download. Colour is the R-08 tint in baseColorFactor, compensated for the fabric's mean albedo so
// the average garment colour matches the palette hex. Wool fabrics get KHR_materials_sheen.
//
// Body meshes keep the character's node names (<character>_LOD<n>_body) and replace the character glb's
// bodies at runtime. Their head triangles (any vertex a face morph moves, the same rule as 70_optimize)
// are dropped, because the head mesh stays in the character glb; then the morph targets are stripped. The
// body material is a texture-free placeholder named like the character's skin material; the engine
// assigns the character's skin material to it.
//
// Budget: budgets.json -> outfits.<tier> (garment tris per LOD, materials, bones, glb bytes) and the
// dressed total (character glb tris minus its bodies plus this glb) against characters.<tier>.trisPerLod.
// Writes <outfit>.budget.json; exits 1 when over budget or invalid.
//
// Usage: node assets-src/pipelines/72_optimize_outfit.mjs --id male-civilian-farmer

import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ASSETS_SRC, SPECS_DIR, describeOutput, log, markDone, readJson, rel } from './common/state.mjs';
import { loadGltfSdk } from './common/tools.mjs';

const STEP = '72_optimize_outfit';
const TIERS = ['512', '1k', '2k'];
const KNOWN_KTX2_VALIDATOR_LIMITS = new Set(['IMAGE_UNRECOGNIZED_FORMAT', 'VALUE_NOT_IN_LIST']);

function parseArgs(argv) {
  const out = { id: 'male-civilian-farmer' };
  for (let i = 0; i < argv.length; i++) if (argv[i] === '--id') out.id = argv[++i];
  if (!/^[a-z0-9-]+$/.test(out.id)) throw new Error(`bad outfit id: ${out.id}`);
  return out;
}

const srgbToLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
function hexToLinear(hex) {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => srgbToLin(parseInt(h.slice(i, i + 2), 16) / 255));
}

function pad4(buf, byte) {
  const rem = buf.length % 4;
  return rem ? Buffer.concat([buf, Buffer.alloc(4 - rem, byte)]) : buf;
}

/** GLB from glTF JSON + its single data buffer; image URIs stay external (same as 70_optimize). */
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

function mergeSkins(root) {
  const skins = root.listSkins();
  if (skins.length < 2) return 0;
  const keep = skins[0];
  const kj = keep.listJoints();
  const kibm = keep.getInverseBindMatrices()?.getArray();
  let merged = 0;
  for (const s of skins.slice(1)) {
    const j = s.listJoints();
    const ibm = s.getInverseBindMatrices()?.getArray();
    if (j.length !== kj.length || j.some((n, i) => n !== kj[i]) || !ibm || ibm.length !== kibm.length) continue;
    let same = true;
    for (let i = 0; i < ibm.length && same; i++) same = Math.abs(ibm[i] - kibm[i]) <= 1e-4;
    if (!same) continue;
    for (const node of root.listNodes()) if (node.getSkin() === s) node.setSkin(keep);
    s.dispose();
    merged++;
  }
  return merged;
}

function reparentSkinnedMeshes(root) {
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  let moved = 0;
  for (const node of root.listNodes()) {
    if (!node.getSkin() || !node.getMesh()) continue;
    const parent = node.getParentNode();
    if (!parent) continue;
    const t = parent.getTranslation(), r = parent.getRotation(), s = parent.getScale();
    const identity = t.every((v) => Math.abs(v) < 1e-6) && Math.abs(r[3] - 1) < 1e-6 && s.every((v) => Math.abs(v - 1) < 1e-6);
    if (!identity) continue;
    parent.removeChild(node);
    scene.addChild(node);
    moved++;
  }
  return moved;
}

function pickAccessor(doc, acc, pick) {
  const src = acc.getArray();
  const size = acc.getElementSize();
  const out = new src.constructor(pick.length * size);
  for (let i = 0; i < pick.length; i++) for (let k = 0; k < size; k++) out[i * size + k] = src[pick[i] * size + k];
  return doc.createAccessor(acc.getName()).setType(acc.getType()).setArray(out).setNormalized(acc.getNormalized()).setBuffer(acc.getBuffer());
}

/** Drop the head triangles (touching any vertex a morph moves, as 70_optimize) and strip the targets. */
function dropHeadTriangles(doc, prim) {
  const count = prim.getAttribute('POSITION').getCount();
  const moved = new Uint8Array(count);
  for (const t of prim.listTargets()) {
    for (const [sem, eps] of [['POSITION', 1e-5], ['NORMAL', 1e-3]]) {
      const a = t.getAttribute(sem)?.getArray();
      if (!a) continue;
      for (let i = 0; i < count; i++) if (Math.abs(a[i * 3]) > eps || Math.abs(a[i * 3 + 1]) > eps || Math.abs(a[i * 3 + 2]) > eps) moved[i] = 1;
    }
  }
  const idx = prim.getIndices().getArray();
  const keep = [];
  for (let t = 0; t < idx.length / 3; t++) if (!moved[idx[t * 3]] && !moved[idx[t * 3 + 1]] && !moved[idx[t * 3 + 2]]) keep.push(t);
  const remap = new Map();
  const pick = [];
  const newIdx = [];
  for (const t of keep) for (let k = 0; k < 3; k++) {
    const v = idx[t * 3 + k];
    let n = remap.get(v);
    if (n === undefined) { n = pick.length; remap.set(v, n); pick.push(v); }
    newIdx.push(n);
  }
  for (const sem of prim.listSemantics()) prim.setAttribute(sem, pickAccessor(doc, prim.getAttribute(sem), pick));
  const IndexArray = pick.length > 65535 ? Uint32Array : Uint16Array;
  prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(IndexArray.from(newIdx)).setBuffer(prim.getIndices().getBuffer()));
  for (const t of prim.listTargets()) { prim.removeTarget(t); t.dispose(); }
  return { removedTris: idx.length / 3 - keep.length, keptTris: keep.length };
}

function lodStats(root) {
  const lods = new Map();
  for (const node of root.listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const lod = Number(/_LOD(\d+)_/.exec(node.getName())?.[1] ?? 0);
    const kind = node.getName().endsWith('_body') ? 'body' : 'garment';
    let tris = 0;
    for (const prim of mesh.listPrimitives()) tris += (prim.getIndices()?.getCount() ?? prim.getAttribute('POSITION').getCount()) / 3;
    const e = lods.get(lod) ?? { lod, garmentTris: 0, bodyTris: 0, nodes: [] };
    if (kind === 'body') e.bodyTris += tris;
    else e.garmentTris += tris;
    e.nodes.push(node.getName());
    lods.set(lod, e);
  }
  return [...lods.values()].sort((a, b) => a.lod - b.lod);
}

async function main() {
  const { id } = parseArgs(process.argv.slice(2));
  const outfit = readJson(path.join(SPECS_DIR, 'outfits', `${id}.json`));
  const cid = outfit.character;
  const budgets = readJson(path.join(SPECS_DIR, 'budgets.json'));
  // ART-16: an outfit may raise a cap for itself (`budgetOverride`, e.g. the artillery's lace needs a seventh material)
  const { $comment: _budgetNote, ...budgetOverride } = outfit.budgetOverride ?? {};
  const budget = { ...budgets.outfits[outfit.budgetTier], ...budgetOverride };
  const charBudget = budgets.characters[outfit.budgetTier];
  const fabricLib = readJson(path.join(ASSETS_SRC, 'out', 'shared', 'fabric', 'fabric.json'));
  const charReport = readJson(path.join(ASSETS_SRC, 'out', 'characters', cid, `${cid}.budget.json`));
  const inGlb = path.join(ASSETS_SRC, 'work', 'outfits', id, `${cid}.export.glb`);
  const outDir = path.join(ASSETS_SRC, 'out', 'outfits', id, cid);
  const outGlb = path.join(outDir, `${id}.glb`);
  const fabricDir = path.join(ASSETS_SRC, 'out', 'shared', 'fabric');
  const relFabric = path.relative(outDir, fabricDir).split(path.sep).join('/');

  const sdk = await loadGltfSdk();
  const { NodeIO, Format } = sdk.core;
  const { ALL_EXTENSIONS, KHRTextureBasisu, KHRMaterialsSheen } = sdk.extensions;
  const { dedup, prune, meshopt } = sdk.functions;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'meshopt.encoder': sdk.meshopt.MeshoptEncoder,
    'meshopt.decoder': sdk.meshopt.MeshoptDecoder,
  });
  const doc = await io.read(inGlb);
  const root = doc.getRoot();
  // ART-07: no material dedup: identical default tints (white breeches and waistcoat, black stock, gaiters and hat,
  // one facing colour on facing and collar) merged into one material and a colourway could not tint the parts apart.
  // Only the bodies' placeholder materials (not <outfit>_<part>) are merged by hand.
  await doc.transform(dedup({ propertyTypes: ['Accessor', 'Mesh', 'Texture'] }));
  {
    let keep = null;
    for (const mesh of root.listMeshes()) {
      for (const prim of mesh.listPrimitives()) {
        const m = prim.getMaterial();
        if (!m || m.getName().startsWith(`${id}_`)) continue;
        if (keep === null) keep = m;
        prim.setMaterial(keep);
      }
    }
  }
  const mergedSkins = mergeSkins(root);
  const reparented = reparentSkinnedMeshes(root);

  // Bodies: drop head triangles, strip morphs, placeholder skin material.
  const heads = [];
  for (const node of root.listNodes()) {
    if (!node.getName().endsWith('_body') || !node.getMesh()) continue;
    const mesh = node.getMesh();
    for (const prim of mesh.listPrimitives()) {
      if (prim.listTargets().length) heads.push({ node: node.getName(), ...dropHeadTriangles(doc, prim) });
      if (prim.getAttribute('TANGENT')) prim.setAttribute('TANGENT', null);
    }
    mesh.setWeights([]);
    mesh.setExtras({});
  }
  for (const mat of root.listMaterials()) {
    if (mat.getName().startsWith(`${id}_`)) continue;
    mat.setBaseColorTexture(null).setNormalTexture(null).setMetallicRoughnessTexture(null).setOcclusionTexture(null).setEmissiveTexture(null);
    mat.setBaseColorFactor([1, 1, 1, 1]);
  }

  // Garment materials: shared fabric textures, tint, sheen.
  const fabricOf = {};
  let buttonCfg = null;
  for (const g of outfit.garments) {
    const gspec = readJson(path.join(SPECS_DIR, 'garments', `${g.id}.json`));
    fabricOf[g.material ?? g.part] = { fabric: g.fabric ?? gspec.fabric, tint: g.tint };  // `material`: shared group (ART-07)
    if (gspec.buttons) buttonCfg = gspec.buttons;
  }
  const texCache = new Map();
  const texture = (fabric, slot) => {
    const key = `${fabric}_${slot}`;
    if (!texCache.has(key)) {
      const file = path.join(fabricDir, 'tex', '1k', `${key}.ktx2`);
      texCache.set(key, doc.createTexture(key).setImage(readFileSync(file)).setMimeType('image/ktx2').setURI(`${relFabric}/tex/1k/${key}.ktx2`));
    }
    return texCache.get(key);
  };
  const sheenExt = doc.createExtension(KHRMaterialsSheen);
  const matReport = [];
  for (const mat of root.listMaterials()) {
    const part = mat.getName().startsWith(`${id}_`) ? mat.getName().slice(id.length + 1) : null;
    if (!part) continue;
    if (part === 'buttons') {
      // Trim material (21_fit_outfit builds <outfit>_LOD<n>_buttons from the garment spec's `buttons`): flat
      // metal or horn, no textures, colour from the spec (R-08: pewter or horn buttons).
      if (!buttonCfg) throw new Error(`material ${mat.getName()}: no garment in the outfit has a buttons block`);
      const m = buttonCfg.material ?? {};
      mat.setBaseColorTexture(null).setNormalTexture(null).setMetallicRoughnessTexture(null).setOcclusionTexture(null);
      mat.setBaseColorFactor([...hexToLinear(m.baseColor ?? '#8E8C85'), 1]).setMetallicFactor(m.metallic ?? 1).setRoughnessFactor(m.roughness ?? 0.45)
        .setDoubleSided(false).setAlphaMode('OPAQUE');
      matReport.push({ material: mat.getName(), trim: m.name ?? 'buttons', baseColor: m.baseColor, metallic: m.metallic, roughness: m.roughness });
      continue;
    }
    const f = fabricOf[part];
    if (!f) throw new Error(`material ${mat.getName()}: part ${part} not in the outfit spec`);
    const lib = fabricLib.fabrics[f.fabric];
    if (!lib) throw new Error(`fabric ${f.fabric} missing from out/shared/fabric/fabric.json (run 71)`);
    const tint = hexToLinear(f.tint);
    const factor = tint.map((c) => Math.min(1, c / lib.meanAlbedoLinear));
    mat.setBaseColorFactor([...factor, 1]).setMetallicFactor(0).setRoughnessFactor(1).setDoubleSided(true).setAlphaMode('OPAQUE');
    mat.setBaseColorTexture(texture(f.fabric, 'basecolor'));
    mat.setNormalTexture(texture(f.fabric, 'normal')).setNormalScale(lib.normalScale ?? 1);
    mat.setMetallicRoughnessTexture(texture(f.fabric, 'orm'));
    mat.setOcclusionTexture(texture(f.fabric, 'orm')).setOcclusionStrength(0.6);
    if (lib.sheen) {
      const k = lib.sheen.colorFromTint ?? 0.5;
      mat.setExtension('KHR_materials_sheen', sheenExt.createSheen().setSheenColorFactor(tint.map((c) => Math.min(1, Math.sqrt(c) * k))).setSheenRoughnessFactor(lib.sheen.roughness ?? 0.7));
    }
    matReport.push({ material: mat.getName(), fabric: f.fabric, tint: f.tint, baseColorFactor: factor.map((x) => +x.toFixed(4)), sheen: Boolean(lib.sheen) });
  }
  for (const t of root.listTextures()) if (!texCache.has(t.getName())) t.dispose();
  doc.createExtension(KHRTextureBasisu).setRequired(true);
  for (const t of root.listAccessors()) t.setSparse(false);
  // ART-16: keepAttributes: the body keeps TEXCOORD_0 although its placeholder material has no texture (prune would drop it). The engine
  // puts the character's skin material on this body, which samples the skin atlas (and its mask) by these UVs, and the first-person arms
  // (77_fp_optimize) are cut from it. three.js computes the tangents the skin normal map needs.
  await doc.transform(prune({ keepAttributes: true }));

  const lods = lodStats(root);
  const bones = Math.max(0, ...root.listSkins().map((s) => s.listJoints().length));
  const materials = root.listMaterials().length;
  await doc.transform(meshopt({ encoder: sdk.meshopt.MeshoptEncoder, level: 'high', quantizationVolume: 'scene' }));
  const { json, resources } = await io.writeJSON(doc, { format: Format.GLTF, basename: id });
  const glb = packGlb(json, resources);
  mkdirSync(outDir, { recursive: true });
  writeFileSync(outGlb, glb);

  const report = await sdk.validator.validateBytes(new Uint8Array(glb), {
    uri: `${id}.glb`,
    externalResourceFunction: (uri) => new Promise((resolve, reject) => {
      try { resolve(new Uint8Array(readFileSync(path.join(outDir, decodeURI(uri))))); } catch (err) { reject(err); }
    }),
  });
  const issues = report.issues;
  const isKnown = (m) => KNOWN_KTX2_VALIDATOR_LIMITS.has(m.code) && (m.code !== 'VALUE_NOT_IN_LIST' || m.message.includes('image/ktx2'));
  const warnings = issues.messages.filter((m) => m.severity === 1);
  const realWarnings = warnings.filter((m) => !isKnown(m));

  // Budget: garments alone, then the dressed character.
  const failures = [];
  const charLods = new Map(charReport.lods.map((l) => [l.lod, l]));
  const dressed = lods.map((l) => {
    const c = charLods.get(l.lod);
    const charBodyTris = c ? c.nodes.filter((n) => n.endsWith('_body')).length : 0;
    return { lod: l.lod, charTris: c?.tris ?? 0, charBodyNodes: charBodyTris };
  });
  // Character body tris per LOD come from its budget report only as a total, so recount from the hero glb.
  const charGlb = await io.read(path.join(ASSETS_SRC, 'out', 'characters', cid, `${cid}.glb`)).catch(() => null);
  const charBody = new Map();
  if (charGlb) {
    for (const node of charGlb.getRoot().listNodes()) {
      const m = new RegExp(`^${cid}_LOD(\\d+)_body$`).exec(node.getName());
      if (!m || !node.getMesh()) continue;
      let tris = 0;
      for (const prim of node.getMesh().listPrimitives()) tris += (prim.getIndices()?.getCount() ?? 0) / 3;
      charBody.set(Number(m[1]), tris);
    }
  }
  const dressedReport = lods.map((l, i) => {
    const total = dressed[i].charTris - (charBody.get(l.lod) ?? 0) + l.bodyTris + l.garmentTris;
    return { lod: l.lod, characterTris: dressed[i].charTris, characterBodyTris: charBody.get(l.lod) ?? null, outfitBodyTris: l.bodyTris, garmentTris: l.garmentTris, dressedTris: total, cap: charBudget.trisPerLod[l.lod] };
  });
  lods.forEach((l) => {
    const cap = budget.garmentTrisPerLod[l.lod];
    if (cap === undefined) failures.push(`LOD${l.lod} has no garment budget`);
    else if (l.garmentTris > cap) failures.push(`LOD${l.lod} garments ${l.garmentTris} tris > ${cap}`);
  });
  for (const d of dressedReport) if (d.dressedTris > d.cap) failures.push(`LOD${d.lod} dressed ${d.dressedTris} tris > ${d.cap}`);
  if (bones > budget.maxBones) failures.push(`${bones} bones > ${budget.maxBones}`);
  if (materials > budget.maxMaterials) failures.push(`${materials} materials > ${budget.maxMaterials}`);
  if (glb.length > budget.maxGlbBytes) failures.push(`glb ${glb.length} bytes > ${budget.maxGlbBytes}`);
  if (issues.numErrors > 0) failures.push(`glTF validation: ${issues.numErrors} error(s)`);

  const fabricsUsed = [...new Set(Object.values(fabricOf).map((f) => f.fabric))];
  const fabricBytes = Object.fromEntries(TIERS.map((t) => [t, fabricsUsed.reduce((n, f) => n + Object.values(fabricLib.fabrics[f].maps).reduce((m, s) => m + s[t].bytes, 0), 0)]));
  const budgetReport = {
    id,
    character: cid,
    budgetTier: outfit.budgetTier,
    gltfTransform: sdk.version,
    glbBytes: glb.length,
    glbCap: budget.maxGlbBytes,
    fabricsUsed,
    sharedFabricBytesPerTier: fabricBytes,
    downloadBytesPerTier: Object.fromEntries(TIERS.map((t) => [t, glb.length + fabricBytes[t]])),
    lods: lods.map((l) => ({ ...l, garmentCap: budget.garmentTrisPerLod[l.lod] })),
    dressed: dressedReport,
    headTrianglesDropped: heads,
    bones: { count: bones, cap: budget.maxBones },
    materials: { count: materials, cap: budget.maxMaterials, list: matReport },
    mergedSkins,
    reparented,
    validation: { validator: report.validatorVersion, errors: issues.numErrors, warnings: realWarnings.length, knownKtx2ValidatorLimits: warnings.length - realWarnings.length, infos: issues.numInfos, messages: issues.messages.filter((m) => m.severity === 0).concat(realWarnings).slice(0, 50) },
    ok: failures.length === 0,
    failures,
  };
  const reportPath = path.join(outDir, `${id}.budget.json`);
  writeFileSync(reportPath, `${JSON.stringify(budgetReport, null, 2)}\n`);
  for (const h of heads) log(`  ${h.node}: dropped ${h.removedTris} head triangles (they stay in ${cid}.glb), kept ${h.keptTris}`);
  for (const d of dressedReport) log(`  LOD${d.lod}: garments ${d.garmentTris} tris (cap ${budget.garmentTrisPerLod[d.lod]}), body ${d.outfitBodyTris} (was ${d.characterBodyTris}), dressed ${d.dressedTris} (cap ${d.cap})`);
  log(`  bones ${bones}/${budget.maxBones}, materials ${materials}/${budget.maxMaterials}, glb ${(glb.length / 1024).toFixed(0)} KB (cap ${(budget.maxGlbBytes / 1024).toFixed(0)})`);
  log(`  download per tier (glb + shared fabrics ${fabricsUsed.join(', ')}): ${TIERS.map((t) => `${t} ${((glb.length + fabricBytes[t]) / 1048576).toFixed(2)} MB`).join(', ')}`);
  log(`  validation (gltf-validator ${report.validatorVersion}): ${issues.numErrors} errors, ${realWarnings.length} warnings, ${warnings.length - realWarnings.length} known KTX2 validator limits`);
  for (const w of realWarnings.slice(0, 10)) log(`    warning ${w.code} ${w.pointer}: ${w.message}`);
  for (const m of issues.messages.filter((x) => x.severity === 0).slice(0, 10)) log(`    error ${m.code} ${m.pointer}: ${m.message}`);
  if (failures.length) {
    for (const f of failures) log(`  OVER BUDGET / INVALID: ${f}`);
    throw new Error(`${id}: ${failures.length} budget or validation failure(s)`);
  }
  const stepKey = process.env.PIPELINE_STEP_KEY;
  const stepHash = process.env.PIPELINE_INPUTS_HASH;
  if (stepKey && stepHash) {
    markDone(stepKey, stepHash, {
      outputs: { [rel(outGlb)]: await describeOutput(outGlb), [rel(reportPath)]: await describeOutput(reportPath) },
      info: { glbBytes: glb.length, garmentTris: lods.map((l) => l.garmentTris), dressedTris: dressedReport.map((d) => d.dressedTris) },
    });
  }
  log(`${STEP}: ${id} on ${cid} OK (${rel(outGlb)}, ${statSync(outGlb).size} bytes)`);
}

main().catch((err) => {
  console.error(`[pipeline] ${STEP} FAILED: ${err.stack || err}`);
  process.exit(1);
});
