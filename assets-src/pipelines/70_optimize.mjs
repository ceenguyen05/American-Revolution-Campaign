// 70_optimize.mjs: turn a Blender export into the runtime format and check its budget.
//
// Runtime format (ADR 0006 ruling 9, ADR 0007): one meshopt-compressed .glb whose textures are
// EXTERNAL files in tier folders tex/512/, tex/1k/, tex/2k/ (never upscaled; per-material caps).
// The .glb references tex/1k/<name>.<ext>; the engine swaps "tex/1k/" for the active tier with
// LoadingManager.setURLModifier.
//
// Texture stage (switchable, chosen by --textures or automatically):
//   ktx2  KTX-Software `ktx create` (KHR_texture_basisu). UASTC + zstd for normal maps and hero
//         skin base color; ETC1S (BasisLZ) for everything else. Default when ktx is found.
//   webp  sharp WebP (EXT_texture_webp). Used when ktx is missing; logged as a skipped stage.
// The mode is part of run.mjs's input hash, so installing ktx re-runs this step automatically.
//
// Face morphs (specs/morph-contract.json): each LOD body that carries morphs is split into
// <id>_LOD<n>_head (every triangle touching a vertex any morph moves, with all morphs) and the rest of
// the body (no morphs). Vertices are copied with all attributes, so there is no seam, and the GPU
// morph texture covers only the head. Morph names (mesh.extras.targetNames) are checked against the
// contract: right order, nothing unknown, the full list on every head, none on LODs without morphs.
//
// Budget: specs/budgets.json (tier from the character spec). Writes <id>.budget.json and exits 1
// if any cap is exceeded or validation reports errors. Morph cost is reported as glb bytes (the same
// document written once without morph targets) and as GPU morph-texture bytes.
//
// Usage: node assets-src/pipelines/70_optimize.mjs --id hero_m [--textures auto|ktx2|webp]

import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ASSETS_SRC,
  SPECS_DIR,
  describeOutput,
  log,
  markDone,
  readJson,
  rel,
} from './common/state.mjs';
import { readCharacterSpec } from './common/spec.mjs';
import { findKtx, loadGltfSdk } from './common/tools.mjs';
import { recolourBrownIris } from './common/eyefix.mjs';
import { packGlb } from './common/env_glb.mjs';

const STEP = '70_optimize';
const TIERS = [
  { name: '512', px: 512 },
  { name: '1k', px: 1024 },
  { name: '2k', px: 2048 },
];
const CANONICAL_TIER = '1k';

function parseArgs(argv) {
  const out = { id: 'hero_m', textures: 'auto' };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--id') out.id = argv[++i];
    else if (argv[i] === '--textures') out.textures = argv[++i];
  }
  if (!/^[a-z0-9_]+$/.test(out.id)) throw new Error(`bad asset id: ${out.id}`);
  return out;
}

function resolveTextureMode(requested) {
  const ktx = findKtx();
  if (requested === 'ktx2' && !ktx) throw new Error('--textures ktx2 requested but ktx (KTX-Software) was not found');
  if (requested === 'webp') return { mode: 'webp', ktx: null };
  return ktx ? { mode: 'ktx2', ktx } : { mode: 'webp', ktx: null };
}

// ---------- GLB packing with external images ----------


// ---------- textures ----------

function textureRoles(root, id) {
  const roles = new Map(); // Texture -> { role, slot }
  const slots = [
    ['getBaseColorTexture', 'basecolor'],
    ['getNormalTexture', 'normal'],
    ['getMetallicRoughnessTexture', 'orm'],
    ['getOcclusionTexture', 'orm'],
    ['getEmissiveTexture', 'emissive'],
  ];
  for (const mat of root.listMaterials()) {
    const role = mat.getName().startsWith(`${id}_`) ? mat.getName().slice(id.length + 1) : mat.getName();
    for (const [getter, slot] of slots) {
      const tex = mat[getter]();
      if (tex && !roles.has(tex)) roles.set(tex, { role, slot });
    }
  }
  return roles;
}

function codecFor({ role, slot }, budgetTier) {
  if (slot === 'normal') return 'uastc';
  if (slot === 'basecolor' && role === 'skin' && (budgetTier === 'hero' || budgetTier === 'pool')) return 'uastc';
  return 'etc1s';
}

function ktxArgs(codec, linear, hasAlpha, rdo = null) {
  const ch = hasAlpha ? 'R8G8B8A8' : 'R8G8B8';
  const args = ['create', '--format', `${ch}_${linear ? 'UNORM' : 'SRGB'}`, '--assign-tf', linear ? 'linear' : 'srgb', '--generate-mipmap'];
  if (codec === 'uastc') args.push('--encode', 'uastc', '--uastc-quality', '2', '--uastc-rdo', '--uastc-rdo-l', rdo ?? (linear ? '1.0' : '0.5'), '--zstd', '18');
  // 'etc1s-hq': 2K skin maps (materials.skin.codec2k). About 45 dB against the source at the size of the old 1K UASTC map.
  else if (codec === 'etc1s-hq') args.push('--encode', 'basis-lz', '--clevel', '4', '--qlevel', '255');
  else args.push('--encode', 'basis-lz', '--clevel', '2', '--qlevel', linear ? '224' : '192');
  return args;
}

async function encodeTier(sdk, srcBytes, px, info, mode, ktx, tmpDir, budgetTier, codecOverride = null) {
  const { sharp } = sdk;
  const linear = info.slot === 'normal' || info.slot === 'orm';
  const meta = await sharp(srcBytes).metadata();
  const hasAlpha = info.slot === 'basecolor' && meta.hasAlpha && info.keepAlpha;
  let img = sharp(srcBytes).resize({ width: px, height: px, fit: 'fill', kernel: 'lanczos3' });
  img = hasAlpha ? img.ensureAlpha() : img.removeAlpha();
  if (mode === 'webp') {
    const q = info.slot === 'normal' ? 95 : info.slot === 'orm' ? 90 : 88;
    return { bytes: await img.webp({ quality: q, alphaQuality: 95, effort: 5 }).toBuffer(), codec: 'webp', hasAlpha };
  }
  const codec = codecOverride ?? codecFor(info, budgetTier);
  const base = `${info.name}_${px}`;
  const png = path.join(tmpDir, `${base}.png`);
  const out = path.join(tmpDir, `${base}.ktx2`);
  writeFileSync(png, await img.png({ compressionLevel: 1 }).toBuffer());
  // ART-26: the 512 (Low) tier of a pool head's skin colour map takes a stronger rate-distortion lambda (smaller files; Low faces are small on screen)
  const rdo = budgetTier === 'pool' && info.role === 'skin' && info.slot === 'basecolor' && px <= 512 ? '2.0' : null;
  const r = spawnSync(ktx.path, [...ktxArgs(codec, linear, hasAlpha, rdo), png, out], { encoding: 'utf8', windowsHide: true });
  if (r.status !== 0) throw new Error(`ktx create failed for ${base}: ${r.stderr || r.stdout}`);
  return { bytes: readFileSync(out), codec: codec === 'etc1s-hq' ? 'etc1s' : codec, hasAlpha };
}

// ---------- scene cleanup ----------

/** Blender writes one skin per mesh object. Merge identical skins so three.js builds one skeleton. */
function mergeSkins(root) {
  const skins = root.listSkins();
  if (skins.length < 2) return 0;
  const keep = skins[0];
  const kj = keep.listJoints();
  const kibm = keep.getInverseBindMatrices()?.getArray();
  let merged = 0;
  for (const s of skins.slice(1)) {
    const j = s.listJoints();
    if (j.length !== kj.length || j.some((n, i) => n !== kj[i])) continue;
    const ibm = s.getInverseBindMatrices()?.getArray();
    if (!ibm || !kibm || ibm.length !== kibm.length) continue;
    let same = true;
    for (let i = 0; i < ibm.length && same; i++) same = Math.abs(ibm[i] - kibm[i]) <= 1e-4;
    if (!same) continue;
    for (const node of root.listNodes()) if (node.getSkin() === s) node.setSkin(keep);
    s.dispose();
    merged++;
  }
  return merged;
}

function isIdentity(node) {
  const t = node.getTranslation();
  const r = node.getRotation();
  const s = node.getScale();
  return t.every((v) => Math.abs(v) < 1e-6) && Math.abs(r[3] - 1) < 1e-6 && r.slice(0, 3).every((v) => Math.abs(v) < 1e-6) && s.every((v) => Math.abs(v - 1) < 1e-6);
}

/** Skinned meshes ignore parent transforms; move them to the scene root when the parent is identity. */
function reparentSkinnedMeshes(root) {
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  let moved = 0;
  for (const node of root.listNodes()) {
    if (!node.getSkin() || !node.getMesh()) continue;
    const parent = node.getParentNode();
    if (!parent || !isIdentity(parent)) continue;
    parent.removeChild(node);
    scene.addChild(node);
    moved++;
  }
  return moved;
}

/** Keep TANGENT only where a normal map uses it. */
function stripUnusedTangents(root) {
  let n = 0;
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const tan = prim.getAttribute('TANGENT');
      if (tan && !prim.getMaterial()?.getNormalTexture()) {
        prim.setAttribute('TANGENT', null);
        n++;
      }
    }
  }
  return n;
}

// Validator codes that only reflect gltf-validator 2.0.0-dev.3.10 not parsing KTX2 images
// (the JSON follows KHR_texture_basisu: texture source only under the extension).
const KNOWN_KTX2_VALIDATOR_LIMITS = new Set(['IMAGE_UNRECOGNIZED_FORMAT', 'VALUE_NOT_IN_LIST']);

// ---------- face morphs ----------

/** Copy `count` elements of `acc` picked by `pick` (old vertex index per new index) into a new accessor. */
function pickAccessor(doc, acc, pick) {
  const src = acc.getArray();
  const size = acc.getElementSize();
  const out = new src.constructor(pick.length * size);
  for (let i = 0; i < pick.length; i++) for (let k = 0; k < size; k++) out[i * size + k] = src[pick[i] * size + k];
  return doc
    .createAccessor(acc.getName())
    .setType(acc.getType())
    .setArray(out)
    .setNormalized(acc.getNormalized())
    .setBuffer(acc.getBuffer());
}

/** New primitive holding the given triangles of `prim` (vertices compacted), with or without targets. */
function subPrimitive(doc, prim, triList, withTargets) {
  const idx = prim.getIndices().getArray();
  const remap = new Map();
  const pick = [];
  const newIdx = [];
  for (const t of triList) {
    for (let k = 0; k < 3; k++) {
      const v = idx[t * 3 + k];
      let n = remap.get(v);
      if (n === undefined) {
        n = pick.length;
        remap.set(v, n);
        pick.push(v);
      }
      newIdx.push(n);
    }
  }
  const out = doc.createPrimitive().setMode(prim.getMode()).setMaterial(prim.getMaterial());
  for (const sem of prim.listSemantics()) out.setAttribute(sem, pickAccessor(doc, prim.getAttribute(sem), pick));
  const IndexArray = pick.length > 65535 ? Uint32Array : Uint16Array;
  out.setIndices(doc.createAccessor().setType('SCALAR').setArray(IndexArray.from(newIdx)).setBuffer(prim.getIndices().getBuffer()));
  if (withTargets) {
    for (const t of prim.listTargets()) {
      const nt = doc.createPrimitiveTarget(t.getName());
      for (const sem of t.listSemantics()) nt.setAttribute(sem, pickAccessor(doc, t.getAttribute(sem), pick));
      out.addTarget(nt);
    }
  }
  return { prim: out, verts: pick.length };
}

/** Split each morph-carrying LOD body into a head mesh (with morphs) and the rest (without). */
function splitMorphHeads(doc, root, id) {
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  const report = [];
  for (const node of root.listNodes()) {
    const m = new RegExp(`^${id}_LOD(\\d+)_body$`).exec(node.getName());
    const mesh = node.getMesh();
    if (!m || !mesh) continue;
    const prims = mesh.listPrimitives();
    if (!prims.some((p) => p.listTargets().length)) continue;
    if (prims.length !== 1) throw new Error(`${node.getName()}: expected 1 primitive with morphs, found ${prims.length}`);
    const prim = prims[0];
    const count = prim.getAttribute('POSITION').getCount();
    const moved = new Uint8Array(count);
    for (const t of prim.listTargets()) {
      for (const [sem, eps] of [['POSITION', 1e-5], ['NORMAL', 1e-3]]) {
        const a = t.getAttribute(sem)?.getArray();
        if (!a) continue;
        for (let i = 0; i < count; i++) {
          if (Math.abs(a[i * 3]) > eps || Math.abs(a[i * 3 + 1]) > eps || Math.abs(a[i * 3 + 2]) > eps) moved[i] = 1;
        }
      }
    }
    const idx = prim.getIndices().getArray();
    const headTris = [];
    const bodyTris = [];
    for (let t = 0; t < idx.length / 3; t++) {
      (moved[idx[t * 3]] || moved[idx[t * 3 + 1]] || moved[idx[t * 3 + 2]] ? headTris : bodyTris).push(t);
    }
    const names = mesh.getExtras()?.targetNames ?? [];
    const head = subPrimitive(doc, prim, headTris, true);
    const body = subPrimitive(doc, prim, bodyTris, false);
    const headName = `${id}_LOD${m[1]}_head`;
    const headMesh = doc
      .createMesh(headName)
      .addPrimitive(head.prim)
      .setWeights(new Array(names.length).fill(0))
      .setExtras({ targetNames: names });
    const headNode = doc
      .createNode(headName)
      .setMesh(headMesh)
      .setSkin(node.getSkin())
      .setTranslation(node.getTranslation())
      .setRotation(node.getRotation())
      .setScale(node.getScale());
    (node.getParentNode() ?? scene).addChild(headNode);
    mesh.removePrimitive(prim);
    mesh.addPrimitive(body.prim).setWeights([]);
    const extras = { ...(mesh.getExtras() ?? {}) };
    delete extras.targetNames;
    mesh.setExtras(extras);
    prim.dispose();
    report.push({ lod: Number(m[1]), head: headName, headVerts: head.verts, headTris: headTris.length, bodyVerts: body.verts, bodyTris: bodyTris.length, morphs: names.length });
  }
  return report;
}

/** Check every mesh's morph names against the contract. Returns failure strings. */
function checkMorphContract(root, id, spec, contract) {
  const names = contract.morphs.map((m) => m.name);
  const order = new Map(names.map((n, i) => [n, i]));
  const morphLods = new Set(spec.lods.filter((l) => l.morphs).map((l) => l.lod));
  const failures = [];
  const heads = new Set();
  for (const node of root.listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const lod = Number(/_LOD(\d+)_/.exec(node.getName())?.[1] ?? 0);
    const targets = Math.max(0, ...mesh.listPrimitives().map((p) => p.listTargets().length));
    const tn = mesh.getExtras()?.targetNames ?? [];
    if (!targets) continue;
    if (!morphLods.has(lod)) failures.push(`${node.getName()}: LOD${lod} must not carry morphs`);
    if (tn.length !== targets) failures.push(`${node.getName()}: ${targets} targets but ${tn.length} targetNames`);
    const unknown = tn.filter((n) => !order.has(n));
    if (unknown.length) failures.push(`${node.getName()}: names not in the contract: ${unknown.join(', ')}`);
    for (let i = 1; i < tn.length; i++) {
      if (order.get(tn[i]) <= order.get(tn[i - 1])) failures.push(`${node.getName()}: ${tn[i]} out of contract order`);
    }
    // a child is built scaled up (normalizeHips, the loader shrinks it by 1/k), so its allowance scales with it
    const maxDelta = (contract.maxDeltaM ?? 0.05) * (spec.normalizeHips ? readJson(path.join(ASSETS_SRC, 'work', 'characters', `${id}.build.json`)).normalizeHips?.k ?? 1 : 1);
    for (const prim of mesh.listPrimitives()) {
      prim.listTargets().forEach((t, i) => {
        const a = t.getAttribute('POSITION')?.getArray() ?? [];
        let peak = 0;
        for (let k = 0; k < a.length; k++) peak = Math.max(peak, Math.abs(a[k]));
        if (peak > maxDelta) failures.push(`${node.getName()}: ${tn[i]} moves a vertex ${peak.toFixed(3)} m > ${maxDelta} m`);
      });
    }
    if (node.getName() === `${id}_LOD${lod}_head`) {
      heads.add(lod);
      if (tn.join() !== names.join()) failures.push(`${node.getName()}: head morphs differ from the contract list`);
    }
  }
  for (const lod of morphLods) if (!heads.has(lod)) failures.push(`LOD${lod}: no ${id}_LOD${lod}_head mesh with morphs`);
  if (names.length > contract.maxMorphs) failures.push(`contract lists ${names.length} morphs > ${contract.maxMorphs}`);
  return failures;
}

/** Bytes of the WebGL2 morph texture three.js builds per geometry (RGBA32F, POSITION + NORMAL). */
function morphTextureBytes(root) {
  let total = 0;
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const t = prim.listTargets();
      if (!t.length) continue;
      const per = t[0].getAttribute('NORMAL') ? 2 : 1;
      total += prim.getAttribute('POSITION').getCount() * per * t.length * 16;
    }
  }
  return total;
}

// ---------- stats ----------

function lodStats(root) {
  const lods = new Map();
  for (const node of root.listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = /_LOD(\d+)_/.exec(node.getName());
    const lod = m ? Number(m[1]) : 0;
    let tris = 0;
    let morphs = 0;
    for (const prim of mesh.listPrimitives()) {
      const idx = prim.getIndices();
      tris += (idx ? idx.getCount() : prim.getAttribute('POSITION').getCount()) / 3;
      morphs = Math.max(morphs, prim.listTargets().length);
    }
    const entry = lods.get(lod) ?? { lod, tris: 0, morphs: 0, nodes: [] };
    entry.tris += tris;
    entry.morphs = Math.max(entry.morphs, morphs);
    entry.nodes.push(node.getName());
    lods.set(lod, entry);
  }
  return [...lods.values()].sort((a, b) => a.lod - b.lod);
}

// ---------- main ----------

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const id = args.id;
  const spec = readCharacterSpec(id);
  const budgets = readJson(path.join(SPECS_DIR, 'budgets.json'));
  let budget = budgets.characters[spec.budgetTier];
  // Art pass 2026-12-15: a spec can lift its own 2k tier (materials.<role>.maxSize2k, e.g. the skin map of the cast and cast-m10 heads;
  // common keeps 1k so its High ceiling stays at 30 MB). Low and Medium tiers are untouched.
  const lift2k = Math.max(0, ...Object.values(spec.materials ?? {}).map((m) => m?.maxSize2k ?? 0));
  if (budget && lift2k > (budget.maxTextureSize?.['2k'] ?? 0)) budget = { ...budget, maxTextureSize: { ...budget.maxTextureSize, '2k': lift2k } };
  const contract = spec.face?.contract ? readJson(path.join(SPECS_DIR, spec.face.contract)) : null;
  if (!budget) throw new Error(`no budget tier "${spec.budgetTier}" in budgets.json`);
  const inGlb = path.join(ASSETS_SRC, 'work', 'characters', `${id}.export.glb`);
  const outDir = path.join(ASSETS_SRC, 'out', 'characters', id);
  const outGlb = path.join(outDir, `${id}.glb`);

  const { mode, ktx } = resolveTextureMode(args.textures);
  if (mode === 'webp') {
    log(args.textures === 'webp'
      ? '  texture stage: WebP (requested)'
      : '  texture stage: KTX2 SKIPPED (ktx / KTX-Software not found); writing WebP tiers. Install KTX-Software and re-run to switch.');
  } else log(`  texture stage: KTX2 via ${ktx.version}`);

  const sdk = await loadGltfSdk();
  const { NodeIO, Format } = sdk.core;
  const { ALL_EXTENSIONS, EXTTextureWebP, KHRTextureBasisu } = sdk.extensions;
  const { dedup, prune, meshopt } = sdk.functions;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'meshopt.encoder': sdk.meshopt.MeshoptEncoder,
    'meshopt.decoder': sdk.meshopt.MeshoptDecoder,
  });
  const doc = await io.read(inGlb);
  const root = doc.getRoot();
  await doc.transform(dedup());
  const mergedSkins = mergeSkins(root);
  const reparented = reparentSkinnedMeshes(root);
  const strippedTangents = stripUnusedTangents(root);
  const heads = splitMorphHeads(doc, root, id);
  // ART-06 pool heads: keep only the head and the face parts. The dressed body comes from the base
  // character's outfit glb, so the rest-of-body meshes would be dead weight.
  const pool = spec.pool ?? null;
  const droppedBodies = [];
  if (pool?.headOnly) {
    for (const node of root.listNodes()) {
      if (new RegExp(`^${id}_LOD\\d+_body$`).test(node.getName())) {
        droppedBodies.push(node.getName());
        node.dispose();
      }
    }
  }
  for (const t of root.listAccessors()) t.setSparse(false); // dense deltas: meshopt packs the zeros better
  await doc.transform(prune());
  for (const h of heads) log(`  LOD${h.lod}: ${h.head} ${h.headVerts} verts / ${h.headTris} tris with ${h.morphs} morphs; rest of body ${h.bodyVerts} verts, no morphs`);
  if (droppedBodies.length) log(`  head-only: dropped ${droppedBodies.join(', ')} (the outfit glb of ${pool.base} carries the body)`);
  // Seam check: a pool head must split exactly like its base, or its neck will not meet the base's body.
  const seamFailures = [];
  // A child pool head (pool.ownBody) carries its own body and outfit, so its split is its own.
  if (pool?.base && !pool.ownBody) {
    const baseHeads = readJson(path.join(ASSETS_SRC, 'out', 'characters', pool.base, `${pool.base}.budget.json`)).morphs?.heads ?? [];
    for (const h of heads) {
      const b = baseHeads.find((x) => x.lod === h.lod);
      // ART-25: `pool.seamTolerance[<lod>]` allows that many vertices (and twice as many triangles) of difference at a LOD: a child head decimates to a mesh one vertex off
      const tol = Number(pool.seamTolerance?.[String(h.lod)] ?? 0);
      if (!b || Math.abs(b.headVerts - h.headVerts) > tol || Math.abs(b.headTris - h.headTris) > 2 * tol || Math.abs(b.bodyTris - h.bodyTris) > 2 * tol)
        seamFailures.push(`LOD${h.lod} head split ${h.headVerts} verts / ${h.headTris} tris / body ${h.bodyTris} tris != ${pool.base} ${b ? `${b.headVerts} / ${b.headTris} / ${b.bodyTris}` : 'missing'}`);
    }
    log(`  seam check against ${pool.base}: ${seamFailures.length ? 'FAILED' : 'head split matches at every morph LOD'}`);
  }
  const morphFailures = contract ? checkMorphContract(root, id, spec, contract) : [];
  const morphTexBytes = morphTextureBytes(root);
  log(`  merged ${mergedSkins} duplicate skin(s), moved ${reparented} skinned mesh node(s) to the scene root, removed tangents from ${strippedTangents} primitive(s) without normal maps`);

  // Material settings from the spec (alpha mode, cutoff, double-sided).
  for (const mat of root.listMaterials()) {
    const role = mat.getName().slice(id.length + 1);
    const cfg = spec.materials[role] ?? {};
    mat.setAlphaMode(cfg.alphaMode ?? 'OPAQUE');
    if (cfg.alphaMode === 'MASK') mat.setAlphaCutoff(cfg.alphaCutoff ?? 0.5);
    mat.setDoubleSided(Boolean(cfg.doubleSided));
    if (cfg.normalScale !== undefined && mat.getNormalTexture()) mat.setNormalScale(cfg.normalScale);
  }

  // Textures: tier files + external URIs.
  rmSync(path.join(outDir, 'tex'), { recursive: true, force: true });
  const tmpDir = path.join(os.tmpdir(), `artpipe-${id}-${process.pid}`);
  mkdirSync(tmpDir, { recursive: true });
  const ext = mode === 'ktx2' ? 'ktx2' : 'webp';
  const roles = textureRoles(root, id);
  const texReport = [];
  try {
    for (const [tex, info] of roles) {
      let src = tex.getImage();
      const meta = await sdk.sharp(src).metadata();
      const cfg = spec.materials[info.role] ?? {};
      if (cfg.tintRgb && info.slot === 'basecolor') {
        // Strand cards (brows, lashes): flat hair color, strand shape kept in the alpha channel.
        const alpha = await sdk.sharp(src).ensureAlpha().extractChannel(3).toBuffer();
        const [r, g, b] = cfg.tintRgb;
        src = await sdk
          .sharp({ create: { width: meta.width, height: meta.height, channels: 3, background: { r, g, b } } })
          .joinChannel(alpha)
          .png()
          .toBuffer();
      }
      if (info.role === 'eyes' && info.slot === 'basecolor' && spec.eyeColor === 'brown' && spec.irisRecolour !== false) src = await recolourBrownIris(sdk.sharp, src); // art pass: the MPFB brown iris reads red
      const shareFrom = pool?.shareTextures?.[`${info.role}_${info.slot}`] ?? null;
      if (shareFrom) {
        // Shared map ("<role>_<slot>": character): point at the other character's tier files (same UV
        // layout, same source image); nothing is written here.
        const name = `${shareFrom}_${info.role}_${info.slot}`;
        const other = (dir) => path.join(ASSETS_SRC, 'out', 'characters', shareFrom, 'tex', dir, `${name}.${ext}`);
        const entry = { name, role: info.role, slot: info.slot, sharedFrom: shareFrom, tiers: {} };
        for (const tier of TIERS) entry.tiers[tier.name] = { bytes: statSync(other(tier.name)).size, shared: true };
        tex.setImage(readFileSync(other(CANONICAL_TIER)));
        tex.setURI(`../${shareFrom}/tex/${CANONICAL_TIER}/${name}.${ext}`);
        tex.setMimeType(mode === 'ktx2' ? 'image/ktx2' : 'image/webp');
        tex.setName(name);
        texReport.push(entry);
        log(`  texture ${name}: shared from ${shareFrom} (not counted here)`);
        continue;
      }
      const name = `${id}_${info.role}_${info.slot}`;
      const job = { ...info, name, keepAlpha: cfg.alphaMode === 'MASK' || cfg.alphaMode === 'BLEND' };
      const entry = { name, role: info.role, slot: info.slot, source: `${meta.width}x${meta.height}`, tiers: {} };
      let canonical = null;
      for (const tier of TIERS) {
        const capPx = tier.name === '2k' && cfg.maxSize2k ? cfg.maxSize2k : (cfg.maxSize ?? Infinity);
        const px = Math.min(tier.px, capPx, meta.width);
        const codec2k = tier.name === '2k' && info.slot === 'basecolor' ? (cfg.codec2k ?? null) : null;
        const enc = await encodeTier(sdk, src, px, job, mode, ktx, tmpDir, spec.budgetTier, codec2k);
        const file = path.join(outDir, 'tex', tier.name, `${name}.${ext}`);
        mkdirSync(path.dirname(file), { recursive: true });
        writeFileSync(file, enc.bytes);
        entry.tiers[tier.name] = { px, bytes: enc.bytes.length, codec: enc.codec, alpha: enc.hasAlpha };
        if (tier.name === CANONICAL_TIER) canonical = enc.bytes;
      }
      tex.setImage(canonical);
      tex.setURI(`tex/${CANONICAL_TIER}/${name}.${ext}`);
      tex.setMimeType(mode === 'ktx2' ? 'image/ktx2' : 'image/webp');
      tex.setName(name);
      texReport.push(entry);
      log(`  texture ${name} ${entry.source} -> ${TIERS.map((t) => `${t.name}:${entry.tiers[t.name].px}px ${(entry.tiers[t.name].bytes / 1024).toFixed(0)}KB ${entry.tiers[t.name].codec}`).join(', ')}`);
    }
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
  if (mode === 'ktx2') doc.createExtension(KHRTextureBasisu).setRequired(true);
  else doc.createExtension(EXTTextureWebP).setRequired(true);

  // Stats before quantization (counts don't change).
  const lods = lodStats(root);
  const bones = Math.max(0, ...root.listSkins().map((s) => s.listJoints().length));
  const materials = root.listMaterials().length;

  // quantizationVolume 'scene' keeps one shared skin (per-mesh volumes would clone the skin per mesh).
  const meshoptOpts = { encoder: sdk.meshopt.MeshoptEncoder, level: 'high', quantizationVolume: 'scene' };
  // Morph cost: the same document written once more without morph targets.
  let glbNoMorphBytes = null;
  if (heads.length) {
    const bare = sdk.functions.cloneDocument(doc);
    for (const mesh of bare.getRoot().listMeshes()) {
      for (const prim of mesh.listPrimitives()) for (const t of prim.listTargets()) { prim.removeTarget(t); t.dispose(); }
      mesh.setWeights([]);
      mesh.setExtras({});
    }
    await bare.transform(prune(), meshopt(meshoptOpts));
    const b = await io.writeJSON(bare, { format: Format.GLTF, basename: id });
    glbNoMorphBytes = packGlb(b.json, b.resources).length;
  }
  await doc.transform(meshopt(meshoptOpts));
  const { json, resources } = await io.writeJSON(doc, { format: Format.GLTF, basename: id });
  const glb = packGlb(json, resources);
  const morphGlbBytes = glbNoMorphBytes === null ? 0 : glb.length - glbNoMorphBytes;
  mkdirSync(outDir, { recursive: true });
  writeFileSync(outGlb, glb);

  // Validation (gltf-validator, external textures resolved from disk).
  const report = await sdk.validator.validateBytes(new Uint8Array(glb), {
    uri: `${id}.glb`,
    externalResourceFunction: (uri) =>
      new Promise((resolve, reject) => {
        try {
          resolve(new Uint8Array(readFileSync(path.join(outDir, decodeURI(uri)))));
        } catch (err) {
          reject(err);
        }
      }),
  });
  const issues = report.issues;
  const isKnownKtx2Limit = (m) =>
    mode === 'ktx2' && KNOWN_KTX2_VALIDATOR_LIMITS.has(m.code) && (m.code !== 'VALUE_NOT_IN_LIST' || m.message.includes('image/ktx2'));
  const warningsAll = issues.messages.filter((m) => m.severity === 1);
  const knownLimits = warningsAll.filter(isKnownKtx2Limit);
  const realWarnings = warningsAll.filter((m) => !isKnownKtx2Limit(m));

  // Budget check.
  const failures = [];
  lods.forEach((l) => {
    const cap = budget.trisPerLod[l.lod];
    if (cap === undefined) failures.push(`LOD${l.lod} has no budget`);
    else if (l.tris > cap) failures.push(`LOD${l.lod} ${l.tris} tris > ${cap}`);
    if (l.morphs > budget.maxMorphs) failures.push(`LOD${l.lod} ${l.morphs} morphs > ${budget.maxMorphs}`);
  });
  if (bones > budget.maxBones) failures.push(`${bones} bones > ${budget.maxBones}`);
  if (materials > budget.maxMaterials) failures.push(`${materials} materials > ${budget.maxMaterials}`);
  for (const t of texReport.filter((x) => !x.sharedFrom)) {
    for (const tier of TIERS) {
      const cap = budget.maxTextureSize[tier.name];
      if (t.tiers[tier.name].px > cap) failures.push(`${t.name} ${tier.name} ${t.tiers[tier.name].px}px > ${cap}`);
    }
  }
  if (issues.numErrors > 0) failures.push(`glTF validation: ${issues.numErrors} error(s)`);
  failures.push(...morphFailures, ...seamFailures);
  if (budget.maxGlbBytes && glb.length > budget.maxGlbBytes) failures.push(`glb ${glb.length} bytes > ${budget.maxGlbBytes}`);
  if (budget.maxMorphGlbBytes !== undefined && morphGlbBytes > budget.maxMorphGlbBytes) failures.push(`morph data ${morphGlbBytes} bytes > ${budget.maxMorphGlbBytes}`);
  if (budget.maxMorphTextureBytes !== undefined && morphTexBytes > budget.maxMorphTextureBytes) failures.push(`morph texture ${morphTexBytes} bytes > ${budget.maxMorphTextureBytes}`);

  const tierBytes = Object.fromEntries(
    TIERS.map((t) => [t.name, glb.length + texReport.reduce((n, x) => n + (x.sharedFrom ? 0 : x.tiers[t.name].bytes), 0)]),
  );
  const budgetReport = {
    id,
    budgetTier: spec.budgetTier,
    textureMode: mode,
    ktx: ktx?.version ?? null,
    gltfTransform: sdk.version,
    glbBytes: glb.length,
    glbCap: budget.maxGlbBytes ?? null,
    morphs: contract
      ? {
          contractVersion: contract.version,
          count: contract.morphs.length,
          cap: Math.min(budget.maxMorphs, contract.maxMorphs),
          heads,
          glbBytes: morphGlbBytes,
          glbBytesCap: budget.maxMorphGlbBytes ?? null,
          gpuTextureBytes: morphTexBytes,
          gpuTextureBytesCap: budget.maxMorphTextureBytes ?? null,
          contractFailures: morphFailures,
        }
      : null,
    downloadBytesPerTier: tierBytes,
    pool: pool ? { base: pool.base ?? null, headOnly: Boolean(pool.headOnly), droppedBodies, sharedTextures: texReport.filter((x) => x.sharedFrom).map((x) => x.name), seamFailures } : null,
    lods: lods.map((l) => ({ ...l, cap: budget.trisPerLod[l.lod] })),
    bones: { count: bones, cap: budget.maxBones },
    materials: { count: materials, cap: budget.maxMaterials },
    textures: texReport,
    validation: {
      validator: report.validatorVersion,
      errors: issues.numErrors,
      warnings: realWarnings.length,
      knownKtx2ValidatorLimits: knownLimits.length,
      infos: issues.numInfos,
      hints: issues.numHints,
      messages: issues.messages.filter((m) => m.severity === 0).concat(realWarnings).slice(0, 50),
    },
    ok: failures.length === 0,
    failures,
  };
  const reportPath = path.join(outDir, `${id}.budget.json`);
  writeFileSync(reportPath, `${JSON.stringify(budgetReport, null, 2)}\n`);
  writeFileSync(path.join(outDir, 'tex', 'manifest.json'), `${JSON.stringify({ id, canonicalTier: CANONICAL_TIER, ext, textures: texReport }, null, 2)}\n`);

  for (const l of lods) log(`  LOD${l.lod}: ${l.tris} tris (cap ${budget.trisPerLod[l.lod]}), morphs ${l.morphs}`);
  log(`  bones ${bones}/${budget.maxBones}, materials ${materials}/${budget.maxMaterials}, glb ${(glb.length / 1024).toFixed(0)} KB`);
  if (contract) log(`  morphs: ${contract.morphs.length} (contract v${contract.version}), glb +${(morphGlbBytes / 1024).toFixed(0)} KB, GPU morph textures ${(morphTexBytes / 1048576).toFixed(2)} MB, contract check ${morphFailures.length ? 'FAILED' : 'ok'}`);
  log(`  download per tier: ${TIERS.map((t) => `${t.name} ${(tierBytes[t.name] / 1048576).toFixed(2)} MB`).join(', ')}`);
  log(`  validation (gltf-validator ${report.validatorVersion}): ${issues.numErrors} errors, ${realWarnings.length} warnings, ${knownLimits.length} known KTX2 validator limits, ${issues.numInfos} infos`);
  for (const w of realWarnings.slice(0, 10)) log(`    warning ${w.code} ${w.pointer}: ${w.message}`);
  if (failures.length) {
    for (const f of failures) log(`  OVER BUDGET / INVALID: ${f}`);
    throw new Error(`${id}: ${failures.length} budget or validation failure(s)`);
  }

  const stepKey = process.env.PIPELINE_STEP_KEY;
  const stepHash = process.env.PIPELINE_INPUTS_HASH;
  if (stepKey && stepHash) {
    const outputs = { [rel(outGlb)]: await describeOutput(outGlb), [rel(reportPath)]: await describeOutput(reportPath) };
    for (const t of texReport.filter((x) => !x.sharedFrom)) {
      for (const tier of TIERS) {
        const f = path.join(outDir, 'tex', tier.name, `${t.name}.${ext}`);
        outputs[rel(f)] = await describeOutput(f);
      }
    }
    markDone(stepKey, stepHash, { outputs, info: { textureMode: mode, tierBytes, lodTris: lods.map((l) => l.tris) } });
  }
  log(`${STEP}: ${id} OK (${rel(outGlb)}, ${statSync(outGlb).size} bytes)`);
}

main().catch((err) => {
  console.error(`[pipeline] ${STEP} FAILED: ${err.stack || err}`);
  process.exit(1);
});
