// 59_ship_optimize.mjs: one ship (work/ship/<id>.export.glb from 59_ship_build.py) -> out/ships/somerset/<id>.glb + budget report (ART-13).
// Same recipe as 74_env2_optimize.mjs (weld, shared KTX2 library textures, meshopt, validator, budget gate). Hull planking, deck and spars point
// at the ART-11 boards and timber textures in the Boston library (out/shared/env-boston/tex/<tier>/, same pack); canvas and the ratline card
// point at the ship's own tex/ folder (55_ship_textures.mjs). Flat colour materials (rope, gilding, iron, lit glass) come from the spec.
// Usage: node assets-src/pipelines/59_ship_optimize.mjs [--spec hms_somerset] [--force]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ASSETS_SRC, SPECS_DIR, describeOutput, entryIsFresh, inputsHash, log, readJson, rel } from './common/state.mjs';
import { loadGltfSdk } from './common/tools.mjs';
import { packGlb, hexToLinear } from './common/env_glb.mjs';
import { begin, done, fail, getEntry, key } from './common/art13_state.mjs';

const TIERS = ['512', '1k', '2k'];
const KNOWN = new Set(['IMAGE_UNRECOGNIZED_FORMAT', 'VALUE_NOT_IN_LIST', 'MESH_PRIMITIVE_GENERATED_TANGENT_SPACE']);
const SPEC_NAME = process.argv.includes('--spec') ? process.argv[process.argv.indexOf('--spec') + 1] : 'hms_somerset';
const SPEC0 = JSON.parse(readFileSync(path.join(SPECS_DIR, 'ships', `${SPEC_NAME}.json`), 'utf8'));
const OUT_DIR = path.join(ASSETS_SRC, 'out', 'ships', SPEC0.outDir ?? 'somerset'); // ART-32: spec.outDir / spec.library
const LIB_DIR = path.join(ASSETS_SRC, 'out', 'shared', SPEC0.library ?? 'env-boston');

async function main() {
  const argv = process.argv.slice(2);
  const name = argv.includes('--spec') ? argv[argv.indexOf('--spec') + 1] : 'hms_somerset';
  const spec = readJson(path.join(SPECS_DIR, 'ships', `${name}.json`));
  const id = spec.id;
  const budgets = readJson(path.join(SPECS_DIR, 'ships', 'budgets.json'));
  const budget = budgets.assets[spec.budget];
  const envLib = readJson(path.join(LIB_DIR, 'env-materials.json'));
  const shipLibFile = path.join(ASSETS_SRC, 'work', 'ship', 'ship-materials.json');
  const shipLib = readJson(shipLibFile);
  const inGlb = path.join(ASSETS_SRC, 'work', 'ship', `${id}.export.glb`);
  const build = readJson(path.join(ASSETS_SRC, 'work', 'ship', `${id}.build.json`));
  const outGlb = path.join(OUT_DIR, `${id}.glb`);
  const relLib = path.relative(OUT_DIR, LIB_DIR).split(path.sep).join('/');
  const k = key('ship', 'optimize', id);
  const self = new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
  const hash = await inputsHash([inGlb, path.join(ASSETS_SRC, 'work', 'ship', `${id}.build.json`), shipLibFile, path.join(LIB_DIR, 'env-materials.json'), path.join(SPECS_DIR, 'ships', 'budgets.json'), path.join(SPECS_DIR, 'ships', `${name}.json`), self], { id });
  if (!argv.includes('--force') && (await entryIsFresh(getEntry(k), hash))) { log(`59_ship_optimize: ${id} fresh`); return; }
  begin(k, hash);
  try {
    const sdk = await loadGltfSdk();
    const { NodeIO, Format } = sdk.core;
    const { ALL_EXTENSIONS, KHRTextureBasisu } = sdk.extensions;
    const { prune, meshopt, weld } = sdk.functions;
    const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': sdk.meshopt.MeshoptEncoder, 'meshopt.decoder': sdk.meshopt.MeshoptDecoder });
    const doc = await io.read(inGlb);
    const root = doc.getRoot();
    await doc.transform(weld({ tolerance: 1e-4 }));
    const texCache = new Map();
    const texture = (file, uri) => {
      if (!texCache.has(uri)) texCache.set(uri, doc.createTexture(path.basename(file)).setImage(readFileSync(file)).setMimeType('image/ktx2').setURI(uri));
      return texCache.get(uri);
    };
    const envTex = (n) => texture(path.join(LIB_DIR, 'tex', '1k', `${n}.ktx2`), `${relLib}/tex/1k/${n}.ktx2`);
    const shipTex = (n) => texture(path.join(OUT_DIR, 'tex', '1k', `${n}.ktx2`), `tex/1k/${n}.ktx2`);
    const matReport = [];
    const envUsed = new Set(), shipFiles = new Set(), envFiles = new Set();
    for (const mat of root.listMaterials()) {
      const m = /^env_([a-z_0-9]+?)(?:__([a-z_0-9]+))?$/.exec(mat.getName());
      if (!m) throw new Error(`material ${mat.getName()}: not env_<texture>[__<paint>]`);
      const [, tex, paint] = m;
      const flat = spec.flatMaterials?.[tex];
      if (flat) {
        mat.setBaseColorFactor([...flat.base, 1]).setMetallicFactor(flat.metallic).setRoughnessFactor(flat.roughness).setDoubleSided(false).setAlphaMode('OPAQUE');
        if (flat.emissive) mat.setEmissiveFactor(flat.emissive);
        matReport.push({ material: mat.getName(), flat: true });
        continue;
      }
      if (tex === 'canvas') {
        mat.setBaseColorFactor([1, 1, 1, 1]).setMetallicFactor(0).setRoughnessFactor(0.95).setDoubleSided(false).setAlphaMode('OPAQUE');
        mat.setBaseColorTexture(shipTex('canvas_base')).setNormalTexture(shipTex('canvas_normal')).setNormalScale(0.8);
        shipFiles.add('canvas_base'); shipFiles.add('canvas_normal');
        matReport.push({ material: mat.getName(), texture: 'canvas', ship: true });
        continue;
      }
      if (tex === 'ratlines') {
        mat.setBaseColorFactor([1, 1, 1, 1]).setMetallicFactor(0).setRoughnessFactor(0.9).setDoubleSided(true).setAlphaMode('MASK').setAlphaCutoff(spec.shipTextures.ratlines.alphaCutoff);
        mat.setBaseColorTexture(shipTex('ratlines_base'));
        shipFiles.add('ratlines_base');
        matReport.push({ material: mat.getName(), texture: 'ratlines', ship: true, alpha: 'MASK' });
        continue;
      }
      const L = envLib.materials[tex];
      if (!L) throw new Error(`material ${mat.getName()}: texture ${tex} not in the Boston library (env-materials.json)`);
      envUsed.add(tex);
      let factor = [1, 1, 1];
      const hex = paint ? envLib.paints[paint] : L.defaultTint ? envLib.paints[L.defaultTint] : null;
      if (L.mode === 'neutral') {
        if (!hex) throw new Error(`material ${mat.getName()}: neutral texture needs a paint`);
        factor = hexToLinear(hex).map((c) => Math.min(1, c / L.meanAlbedoLinear));
      } else if (paint) throw new Error(`material ${mat.getName()}: ${tex} is a natural texture and takes no paint`);
      mat.setBaseColorFactor([...factor, 1]).setMetallicFactor(1).setRoughnessFactor(1).setDoubleSided(false).setAlphaMode('OPAQUE');
      mat.setBaseColorTexture(envTex(`${tex}_base`));
      mat.setNormalTexture(envTex(`${tex}_normal`)).setNormalScale(L.normalScale ?? 1);
      mat.setMetallicRoughnessTexture(envTex(`${tex}_orm`));
      mat.setOcclusionTexture(envTex(`${tex}_orm`)).setOcclusionStrength(0.8);
      for (const s of ['base', 'normal', 'orm']) envFiles.add(`${tex}_${s}`);
      matReport.push({ material: mat.getName(), texture: tex, paint: paint ?? null, hex, baseColorFactor: factor.map((x) => +x.toFixed(4)) });
    }
    for (const t of root.listTextures()) if (!texCache.has(t.getName()) && ![...texCache.values()].includes(t)) t.dispose();
    if (root.listTextures().length > 0) doc.createExtension(KHRTextureBasisu).setRequired(true);
    await doc.transform(prune());
    const lods = [];
    for (const node of root.listNodes()) {
      const mesh = node.getMesh();
      if (!mesh) continue;
      let tris = 0;
      for (const p of mesh.listPrimitives()) tris += (p.getIndices()?.getCount() ?? 0) / 3;
      const mm = /_LOD(\d+)$/.exec(node.getName());
      if (mm) lods.push({ lod: Number(mm[1]), node: node.getName(), tris, draws: mesh.listPrimitives().length });
    }
    lods.sort((a, b) => a.lod - b.lod);
    await doc.transform(meshopt({ encoder: sdk.meshopt.MeshoptEncoder, level: 'high', quantizePosition: 14, quantizeTexcoord: 16, quantizeNormal: 10, quantizationVolume: 'scene' }));
    const { json, resources } = await io.writeJSON(doc, { format: Format.GLTF, basename: id });
    const glb = packGlb(json, resources);
    mkdirSync(OUT_DIR, { recursive: true });
    writeFileSync(outGlb, glb);
    const report = await sdk.validator.validateBytes(new Uint8Array(glb), { uri: `${id}.glb`, externalResourceFunction: (uri) => new Promise((res, rej) => { try { res(new Uint8Array(readFileSync(path.join(OUT_DIR, decodeURI(uri))))); } catch (e) { rej(e); } }) });
    const issues = report.issues;
    const warnings = issues.messages.filter((x) => x.severity === 1);
    const real = warnings.filter((x) => !(KNOWN.has(x.code) && (x.code !== 'VALUE_NOT_IN_LIST' || x.message.includes('image/ktx2'))));
    const failures = [];
    budget.trisPerLod.forEach((cap, i) => { const l = lods.find((x) => x.lod === i); if (cap > 0 && l && l.tris > cap) failures.push(`LOD${i} ${l.tris} tris > ${cap}`); });
    const materials = root.listMaterials().length;
    if (materials > budget.maxMaterials) failures.push(`${materials} materials > ${budget.maxMaterials}`);
    if (glb.length > budget.maxGlbBytes) failures.push(`glb ${glb.length} bytes > ${budget.maxGlbBytes}`);
    if (issues.numErrors > 0) failures.push(`glTF validation: ${issues.numErrors} error(s)`);
    const envBytes = (tier) => [...envUsed].reduce((n, tx) => n + Object.values(envLib.materials[tx].maps).reduce((a, s) => a + (s[tier]?.bytes ?? 0), 0), 0);
    const shipBytes = (tier) => Object.values(shipLib.materials).reduce((n, mt) => n + Object.values(mt.maps).reduce((a, s) => a + (s[tier]?.bytes ?? 0), 0), 0);
    const texBytes = Object.fromEntries(TIERS.map((t) => [t, { shared: envBytes(t), own: shipBytes(t) }]));
    const out = { id, title: spec.title, set: spec.set, class: spec.budget, glbBytes: glb.length, glbCap: budget.maxGlbBytes, texturesUsed: [...envUsed, 'canvas', 'ratlines'], textureFiles: [...envFiles, ...shipFiles], sharedTextureBytesPerTier: texBytes, lods: lods.map((l) => ({ ...l, cap: budget.trisPerLod[l.lod] })), parts: [], materials: { count: materials, cap: budget.maxMaterials, list: matReport }, validation: { errors: issues.numErrors, warnings: real.length, knownKtx2ValidatorLimits: warnings.length - real.length }, bbox: build.bbox, anchors: build.anchors, colliders: build.colliders, extra: build.extra ?? null, ok: failures.length === 0, failures };
    const reportPath = path.join(OUT_DIR, `${id}.budget.json`);
    writeFileSync(reportPath, `${JSON.stringify(out, null, 2)}\n`);
    log(`  ${id}: LOD tris ${lods.map((l) => l.tris).join('/')} (cap ${budget.trisPerLod.join('/')}), draws ${lods.map((l) => l.draws).join('/')}, glb ${(glb.length / 1024).toFixed(1)} KB, materials ${materials}, validation ${issues.numErrors}e/${real.length}w`);
    for (const w of real.slice(0, 4)) log(`    warning ${w.code} ${w.pointer}: ${w.message}`);
    if (failures.length) { for (const f of failures) log(`  OVER BUDGET / INVALID: ${f}`); throw new Error(`${id}: ${failures.length} failure(s)`); }
    done(k, hash, { outputs: { [rel(outGlb)]: await describeOutput(outGlb), [rel(reportPath)]: await describeOutput(reportPath) }, info: { glbBytes: glb.length, tris: lods.map((l) => l.tris) } });
  } catch (err) { fail(k, err); throw err; }
}
main().catch((e) => { console.error(`[pipeline] 59_ship_optimize FAILED: ${e.stack || e}`); process.exit(1); });
