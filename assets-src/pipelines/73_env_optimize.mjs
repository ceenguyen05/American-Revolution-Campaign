// 73_env_optimize.mjs: one environment asset (work/env/<id>.export.glb from 52) -> out/env/<id>/<id>.glb + budget.
//
// Materials env_<texture>[__<paint>] get the shared library textures (out/shared/env/tex/1k/<tex>_{base,normal,orm}.ktx2,
// relative URI ../../shared/env/tex/1k/...; the engine's "/tex/1k/" -> "/tex/<tier>/" URL modifier picks the tier),
// paint colour in baseColorFactor compensated by the texture's mean albedo (neutral materials) so the average
// colour matches the palette hex, `window` also gets the emissive mask (emissiveFactor 0: clone the material and
// set it to a warm colour to light the panes at night). Nodes: <id>_LOD<n> (one mesh, one primitive per
// material), optional parts (<id>_bars). Meshopt with 16-bit texcoords (world-scale UVs run past 1).
// Budget: specs/env/budgets.json -> assets.<class>. Fails when over budget or invalid.
// Usage: node assets-src/pipelines/73_env_optimize.mjs --id bldg_barn
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ASSETS_SRC, SPECS_DIR, describeOutput, inputsHash, log, readJson, rel, entryIsFresh } from './common/state.mjs';
import { lodReduce } from './common/lodreduce.mjs';

// ART-33: the ART-11 buildings get the same far-LOD material reduction as the ART-12 kits (common/lodreduce.mjs)
const LOD_REDUCE = new Set(['building', 'tavern', 'barn', 'logcabin', 'ruin', 'ruinbig', 'belfry', 'landmark', 'hut']);
const LOD_COLOURS = path.join(SPECS_DIR, 'env', 'lod_colours.json');
import { loadGltfSdk } from './common/tools.mjs';
import { packGlb, hexToLinear } from './common/env_glb.mjs';
import { begin, done, fail, getEntry, key } from './common/env_state.mjs';

const TIERS = ['512', '1k', '2k'];
const KNOWN = new Set(['IMAGE_UNRECOGNIZED_FORMAT', 'VALUE_NOT_IN_LIST', 'MESH_PRIMITIVE_GENERATED_TANGENT_SPACE']);

async function main() {
  const argv = process.argv.slice(2);
  const id = argv[argv.indexOf('--id') + 1];
  if (!/^[a-z0-9_]+$/.test(id ?? '')) throw new Error('--id <asset id> required');
  const spec = readJson(path.join(SPECS_DIR, 'env', 'assets.json')).assets[id];
  const budgets = readJson(path.join(SPECS_DIR, 'env', 'budgets.json'));
  const budget = budgets.assets[spec.budget];
  const lib = readJson(path.join(ASSETS_SRC, 'out', 'shared', 'env', 'env-materials.json'));
  const materialsSpec = readJson(path.join(SPECS_DIR, 'env', 'materials.json'));
  const inGlb = path.join(ASSETS_SRC, 'work', 'env', `${id}.export.glb`);
  const build = readJson(path.join(ASSETS_SRC, 'work', 'env', `${id}.build.json`));
  const outDir = path.join(ASSETS_SRC, 'out', 'env', id);
  const outGlb = path.join(outDir, `${id}.glb`);
  const relLib = path.relative(outDir, path.join(ASSETS_SRC, 'out', 'shared', 'env')).split(path.sep).join('/');
  const k = key('optimize', id);
  const hash = await inputsHash([inGlb, path.join(ASSETS_SRC, 'out', 'shared', 'env', 'env-materials.json'), path.join(SPECS_DIR, 'env', 'budgets.json'), path.join(SPECS_DIR, 'env', 'lod_colours.json'), path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), 'common', 'lodreduce.mjs'), new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')], { id });
  if (!argv.includes('--force') && (await entryIsFresh(getEntry(k), hash))) { log(`73_env_optimize: ${id} fresh`); return; }
  begin(k, hash);
  try {
    const sdk = await loadGltfSdk();
    const { NodeIO, Format } = sdk.core;
    const { ALL_EXTENSIONS, KHRTextureBasisu } = sdk.extensions;
    const { dedup, prune, meshopt, weld } = sdk.functions;
    const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': sdk.meshopt.MeshoptEncoder, 'meshopt.decoder': sdk.meshopt.MeshoptDecoder });
    const doc = await io.read(inGlb);
    const root = doc.getRoot();
    await doc.transform(weld({ tolerance: 1e-4 }));
    const texCache = new Map();
    const texture = (name) => {
      if (!texCache.has(name)) texCache.set(name, doc.createTexture(name).setImage(readFileSync(path.join(ASSETS_SRC, 'out', 'shared', 'env', 'tex', '1k', `${name}.ktx2`))).setMimeType('image/ktx2').setURI(`${relLib}/tex/1k/${name}.ktx2`));
      return texCache.get(name);
    };
    const matReport = [];
    const used = new Set();
    for (const mat of root.listMaterials()) {
      const m = /^env_([a-z_0-9]+?)(?:__([a-z_0-9]+))?$/.exec(mat.getName());
      if (!m) throw new Error(`material ${mat.getName()}: not env_<texture>[__<paint>]`);
      const [, tex, paint] = m;
      const L = lib.materials[tex];
      if (!L) throw new Error(`material ${mat.getName()}: texture ${tex} not in env-materials.json`);
      used.add(tex);
      let factor = [1, 1, 1];
      let hex = paint ? lib.paints[paint] : L.defaultTint ? lib.paints[L.defaultTint] : null;
      if (L.mode === 'neutral') {
        if (!hex) throw new Error(`material ${mat.getName()}: neutral texture needs a paint`);
        factor = hexToLinear(hex).map((c) => Math.min(1, c / L.meanAlbedoLinear));
      } else if (paint) throw new Error(`material ${mat.getName()}: ${tex} is a natural texture and takes no paint`);
      mat.setBaseColorFactor([...factor, 1]).setMetallicFactor(1).setRoughnessFactor(1).setDoubleSided(false).setAlphaMode('OPAQUE');
      mat.setBaseColorTexture(texture(`${tex}_base`));
      mat.setNormalTexture(texture(`${tex}_normal`)).setNormalScale(L.normalScale ?? 1);
      mat.setMetallicRoughnessTexture(texture(`${tex}_orm`));
      mat.setOcclusionTexture(texture(`${tex}_orm`)).setOcclusionStrength(0.8);
      if (L.maps.emissive) { mat.setEmissiveTexture(texture(`${tex}_emissive`)); mat.setEmissiveFactor([0, 0, 0]); }
      matReport.push({ material: mat.getName(), texture: tex, paint: paint ?? null, hex, baseColorFactor: factor.map((x) => +x.toFixed(4)) });
    }
    if (LOD_REDUCE.has(spec.budget)) lodReduce(doc, root, { lib, flat: {}, colours: readJson(LOD_COLOURS) });
    for (const t of root.listTextures()) if (!texCache.has(t.getName())) t.dispose();
    doc.createExtension(KHRTextureBasisu).setRequired(true);
    await doc.transform(prune());
    // per-LOD stats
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
    const materials = root.listMaterials().filter((m) => m.getName() !== 'env_lodflat' && !m.getName().endsWith('_lod1')).length; // ART-33
    if (materials > budget.maxMaterials) failures.push(`${materials} materials > ${budget.maxMaterials}`);
    if (glb.length > budget.maxGlbBytes) failures.push(`glb ${glb.length} bytes > ${budget.maxGlbBytes}`);
    if (issues.numErrors > 0) failures.push(`glTF validation: ${issues.numErrors} error(s)`);
    const texBytes = Object.fromEntries(TIERS.map((t) => [t, [...used].reduce((n, tx) => n + Object.values(lib.materials[tx].maps).reduce((m, s) => m + s[t].bytes, 0), 0)]));
    const out = { id, title: spec.title, class: spec.budget, glbBytes: glb.length, glbCap: budget.maxGlbBytes, texturesUsed: [...used], sharedTextureBytesPerTier: texBytes, lods: lods.map((l) => ({ ...l, cap: budget.trisPerLod[l.lod] })), parts, materials: { count: materials, cap: budget.maxMaterials, list: matReport }, validation: { errors: issues.numErrors, warnings: real.length, knownKtx2ValidatorLimits: warnings.length - real.length }, bbox: build.bbox, anchors: build.anchors, colliders: build.colliders, ok: failures.length === 0, failures };
    const reportPath = path.join(outDir, `${id}.budget.json`);
    writeFileSync(reportPath, `${JSON.stringify(out, null, 2)}\n`);
    log(`  ${id}: LOD tris ${lods.map((l) => l.tris).join('/')} (cap ${budget.trisPerLod.join('/')}), draws ${lods.map((l) => l.draws).join('/')}, glb ${(glb.length / 1024).toFixed(1)} KB, materials ${materials}, validation ${issues.numErrors}e/${real.length}w`);
    for (const w of real.slice(0, 4)) log(`    warning ${w.code} ${w.pointer}: ${w.message}`);
    if (failures.length) { for (const f of failures) log(`  OVER BUDGET / INVALID: ${f}`); throw new Error(`${id}: ${failures.length} failure(s)`); }
    done(k, hash, { outputs: { [rel(outGlb)]: await describeOutput(outGlb), [rel(reportPath)]: await describeOutput(reportPath) }, info: { glbBytes: glb.length, tris: lods.map((l) => l.tris) } });
  } catch (err) { fail(k, err); throw err; }
}
main().catch((e) => { console.error(`[pipeline] 73_env_optimize FAILED: ${e.stack || e}`); process.exit(1); });
