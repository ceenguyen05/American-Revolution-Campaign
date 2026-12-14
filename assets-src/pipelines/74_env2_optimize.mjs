// 74_env2_optimize.mjs: one ART-12 asset (landmark, set building or tree; work/env2/<id>.export.glb from 53 or 56)
// -> out/<keyDir>/<id>/<id>.glb + budget report. Same recipe as ART-11's 73 (weld, shared KTX2 library textures,
// meshopt, validator, budget gate), plus: flat colour materials (env_flat_<name> from landmarks.json), card
// materials with alpha (tree cards, alpha mask) and per-species colour multipliers (`factorPaints`), and the Boston
// library (assets of the `boston` set point at out/shared/env-boston/tex/<tier>/, a self-contained copy of the
// textures that set uses, because a pack never points outside itself).
// Usage: node assets-src/pipelines/74_env2_optimize.mjs --id lm_old_north_church [--force]
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ASSETS_SRC, SPECS_DIR, describeOutput, inputsHash, log, readJson, rel, entryIsFresh } from './common/state.mjs';
import { loadGltfSdk } from './common/tools.mjs';
import { packGlb, hexToLinear } from './common/env_glb.mjs';
import { begin, done, fail, getEntry, key } from './common/art12_state.mjs';
import { SHARED, TIERS, loadLibrary, loadSpecs, texFile } from './common/art12_lib.mjs';
import { lodReduce } from './common/lodreduce.mjs';

// ART-33: classes whose LOD1 and LOD2 get fewer materials (common/lodreduce.mjs)
const LOD_REDUCE = new Set(['building', 'tavern', 'barn', 'logcabin', 'ruin', 'ruinbig', 'belfry', 'landmark', 'hut']);
const LOD_COLOURS = path.join(SPECS_DIR, 'env', 'lod_colours.json');

const KNOWN = new Set(['IMAGE_UNRECOGNIZED_FORMAT', 'VALUE_NOT_IN_LIST', 'MESH_PRIMITIVE_GENERATED_TANGENT_SPACE']);
async function main() {
  const argv = process.argv.slice(2);
  const id = argv[argv.indexOf('--id') + 1];
  if (!/^[a-z0-9_]+$/.test(id ?? '')) throw new Error('--id <asset id> required');
  const { assets, flat } = loadSpecs();
  const spec = assets[id];
  if (!spec) throw new Error(`no asset ${id} in landmarks.json or trees.json`);
  const budgets = readJson(path.join(SPECS_DIR, 'env', 'budgets2.json'));
  const budget = budgets.assets[spec.budget];
  const setInfo = budgets.sets[spec.set ?? 'lexington'];
  const lib = loadLibrary();
  const inGlb = path.join(ASSETS_SRC, 'work', 'env2', `${id}.export.glb`);
  const build = readJson(path.join(ASSETS_SRC, 'work', 'env2', `${id}.build.json`));
  const outDir = path.join(ASSETS_SRC, 'out', ...setInfo.keyDir.split('/'), id);
  const outGlb = path.join(outDir, `${id}.glb`);
  const libOut = path.join(ASSETS_SRC, 'out', ...setInfo.libDir.split('/'));
  const relLib = path.relative(outDir, libOut).split(path.sep).join('/');
  const k = key('optimize', id);
  const self = new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
  const hash = await inputsHash([inGlb, ...lib.files, path.join(SPECS_DIR, 'env', 'budgets2.json'), LOD_COLOURS, path.join(path.dirname(self), 'common', 'lodreduce.mjs'), self], { id, flat: JSON.stringify(flat), set: spec.set ?? 'lexington' });
  const fresh = !argv.includes('--force') && (await entryIsFresh(getEntry(k), hash));
  if (fresh) { log(`74_env2_optimize: ${id} fresh`); return; }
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
    const texture = (name) => {
      if (!texCache.has(name)) {
        const t = doc.createTexture(name).setImage(readFileSync(texFile('1k', name))).setMimeType('image/ktx2').setURI(`${relLib}/tex/1k/${name}.ktx2`);
        texCache.set(name, t);
      }
      return texCache.get(name);
    };
    const matReport = [];
    const used = new Set();
    const files = new Set();
    for (const mat of root.listMaterials()) {
      const m = /^env_([a-z_0-9]+?)(?:__([a-z_0-9]+))?$/.exec(mat.getName());
      if (!m) throw new Error(`material ${mat.getName()}: not env_<texture>[__<paint>]`);
      const [, tex, paint] = m;
      if (flat[tex]) {
        const f = flat[tex];
        mat.setBaseColorFactor([...f.base, 1]).setMetallicFactor(f.metallic).setRoughnessFactor(f.roughness).setDoubleSided(false).setAlphaMode('OPAQUE');
        if (f.emissive) mat.setEmissiveFactor(f.emissive);
        matReport.push({ material: mat.getName(), flat: true });
        continue;
      }
      const L = lib.materials[tex];
      if (!L) throw new Error(`material ${mat.getName()}: texture ${tex} not in env-materials.json or tree-materials.json`);
      used.add(tex);
      let factor = [1, 1, 1];
      let hex = null;
      if (L.mode === 'cards') {
        if (paint) {
          factor = L.factorPaints?.[paint];
          if (!factor) throw new Error(`material ${mat.getName()}: ${paint} is not a factorPaint of ${tex}`);
        }
        mat.setBaseColorFactor([...factor, 1]).setMetallicFactor(0).setRoughnessFactor(0.9).setDoubleSided(true).setAlphaMode('MASK').setAlphaCutoff(L.alphaCutoff ?? 0.4);
        mat.setBaseColorTexture(texture(`${tex}_base`));
        files.add(`${tex}_base`);
        matReport.push({ material: mat.getName(), texture: tex, paint: paint ?? null, baseColorFactor: factor.map((x) => +x.toFixed(4)), alpha: 'MASK' });
        continue;
      }
      hex = paint ? lib.paints[paint] : L.defaultTint ? lib.paints[L.defaultTint] : null;
      if (L.mode === 'neutral') {
        if (!hex) throw new Error(`material ${mat.getName()}: neutral texture needs a paint`);
        factor = hexToLinear(hex).map((c) => Math.min(1, c / L.meanAlbedoLinear));
      } else if (paint) throw new Error(`material ${mat.getName()}: ${tex} is a natural texture and takes no paint`);
      mat.setBaseColorFactor([...factor, 1]).setMetallicFactor(1).setRoughnessFactor(1).setDoubleSided(false).setAlphaMode('OPAQUE');
      mat.setBaseColorTexture(texture(`${tex}_base`));
      mat.setNormalTexture(texture(`${tex}_normal`)).setNormalScale(L.normalScale ?? 1);
      mat.setMetallicRoughnessTexture(texture(`${tex}_orm`));
      mat.setOcclusionTexture(texture(`${tex}_orm`)).setOcclusionStrength(0.8);
      for (const s of ['base', 'normal', 'orm']) files.add(`${tex}_${s}`);
      if (L.maps.emissive) { mat.setEmissiveTexture(texture(`${tex}_emissive`)); mat.setEmissiveFactor([0, 0, 0]); files.add(`${tex}_emissive`); }
      matReport.push({ material: mat.getName(), texture: tex, paint: paint ?? null, hex, baseColorFactor: factor.map((x) => +x.toFixed(4)) });
    }
    let lodDraws = null;
    if (LOD_REDUCE.has(spec.budget)) lodDraws = lodReduce(doc, root, { lib, flat, colours: readJson(LOD_COLOURS) }).draws;
    for (const t of root.listTextures()) if (!texCache.has(t.getName())) t.dispose();
    if (root.listTextures().length > 0) doc.createExtension(KHRTextureBasisu).setRequired(true);
    await doc.transform(prune());
    const lods = [];
    const parts = [];
    for (const node of root.listNodes()) {
      const mesh = node.getMesh();
      if (!mesh) continue;
      let tris = 0;
      for (const p of mesh.listPrimitives()) tris += (p.getIndices()?.getCount() ?? 0) / 3;
      const mm = /_LOD(\d+)$/.exec(node.getName());
      if (mm) lods.push({ lod: Number(mm[1]), node: node.getName(), tris, draws: mesh.listPrimitives().length });
      else parts.push({ node: node.getName(), tris, draws: mesh.listPrimitives().length });
    }
    lods.sort((a, b) => a.lod - b.lod);
    await doc.transform(meshopt({ encoder: sdk.meshopt.MeshoptEncoder, level: 'high', quantizePosition: 14, quantizeTexcoord: 16, quantizeNormal: 10, quantizationVolume: 'scene' }));
    // the library this asset points at must exist inside its own set (self-contained sets copy the textures they use)
    if (setInfo.selfContained) {
      for (const t of TIERS) {
        mkdirSync(path.join(libOut, 'tex', t), { recursive: true });
        for (const f of files) copyFileSync(texFile(t, f), path.join(libOut, 'tex', t, `${f}.ktx2`));
      }
    }
    const { json, resources } = await io.writeJSON(doc, { format: Format.GLTF, basename: id });
    const glb = packGlb(json, resources);
    mkdirSync(outDir, { recursive: true });
    writeFileSync(outGlb, glb);
    const report = await sdk.validator.validateBytes(new Uint8Array(glb), { uri: `${id}.glb`, externalResourceFunction: (uri) => new Promise((res, rej) => { try { res(new Uint8Array(readFileSync(path.join(outDir, decodeURI(uri))))); } catch (e) { rej(e); } }) });
    const issues = report.issues;
    const warnings = issues.messages.filter((x) => x.severity === 1);
    const real = warnings.filter((x) => !(KNOWN.has(x.code) && (x.code !== 'VALUE_NOT_IN_LIST' || x.message.includes('image/ktx2'))));
    const failures = [];
    budget.trisPerLod.forEach((cap, i) => { const l = lods.find((x) => x.lod === i); if (cap > 0 && l && l.tris > cap) failures.push(`LOD${i} ${l.tris} tris > ${cap}`); });
    const materials = root.listMaterials().filter((m) => m.getName() !== 'env_lodflat' && !m.getName().endsWith('_lod1')).length; // ART-33: the far-LOD flat material is not counted against the asset's cap
    if (materials > budget.maxMaterials) failures.push(`${materials} materials > ${budget.maxMaterials}`);
    if (glb.length > budget.maxGlbBytes) failures.push(`glb ${glb.length} bytes > ${budget.maxGlbBytes}`);
    if (issues.numErrors > 0) failures.push(`glTF validation: ${issues.numErrors} error(s)`);
    const sizes = (tier) => [...used].reduce((n, tx) => n + Object.values(lib.materials[tx].maps).reduce((m, s) => m + (s[tier]?.bytes ?? 0), 0), 0);
    const texBytes = Object.fromEntries(TIERS.map((t) => [t, sizes(t)]));
    const out = { id, title: spec.title, set: spec.set ?? 'lexington', class: spec.budget, glbBytes: glb.length, glbCap: budget.maxGlbBytes, texturesUsed: [...used], textureFiles: [...files], sharedTextureBytesPerTier: texBytes, lods: lods.map((l) => ({ ...l, cap: budget.trisPerLod[l.lod] })), parts, materials: { count: materials, cap: budget.maxMaterials, list: matReport }, validation: { errors: issues.numErrors, warnings: real.length, knownKtx2ValidatorLimits: warnings.length - real.length }, bbox: build.bbox, anchors: build.anchors, colliders: build.colliders, extra: build.extra ?? null, ok: failures.length === 0, failures };
    if (lodDraws) out.lodDraws = lodDraws; // ART-33: draws per LOD before and after the far-LOD material reduction
    const reportPath = path.join(outDir, `${id}.budget.json`);
    writeFileSync(reportPath, `${JSON.stringify(out, null, 2)}\n`);
    log(`  ${id}: LOD tris ${lods.map((l) => l.tris).join('/')} (cap ${budget.trisPerLod.join('/')}), draws ${lods.map((l) => l.draws).join('/')}, glb ${(glb.length / 1024).toFixed(1)} KB, materials ${materials}, validation ${issues.numErrors}e/${real.length}w`);
    for (const w of real.slice(0, 4)) log(`    warning ${w.code} ${w.pointer}: ${w.message}`);
    if (failures.length) { for (const f of failures) log(`  OVER BUDGET / INVALID: ${f}`); throw new Error(`${id}: ${failures.length} failure(s)`); }
    done(k, hash, { outputs: { [rel(outGlb)]: await describeOutput(outGlb), [rel(reportPath)]: await describeOutput(reportPath) }, info: { glbBytes: glb.length, tris: lods.map((l) => l.tris) } });
  } catch (err) { fail(k, err); throw err; }
}
main().catch((e) => { console.error(`[pipeline] 74_env2_optimize FAILED: ${e.stack || e}`); process.exit(1); });
