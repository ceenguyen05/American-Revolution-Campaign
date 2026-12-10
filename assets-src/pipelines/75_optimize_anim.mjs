// 75_optimize_anim.mjs: turn a retargeted animation set into the runtime clips-only .glb.
//
// Input:  assets-src/work/anim/<id>.export.glb + <id>.retarget.json (from 30_retarget_anim.py),
//         specs/anim/<id>.json, specs/anim-contract.json, specs/budgets.json (anim section)
// Output: assets-src/out/anim/<id>/<id>.glb            clips only: rig nodes, no mesh, no skin
//         assets-src/out/anim/<id>/<id>.manifest.json  per clip: duration, frames, loop, root speed,
//                                                      foot slide, bytes; what the engine reads
//         assets-src/out/anim/<id>/<id>.budget.json    sizes, track counts, validation
//
// Steps: contract check (every set clip is in the contract and present in the glb) -> drop channels
// that hold the rest pose for the whole clip (three's mixer leaves untracked bones at rest) ->
// drop scale channels at rest -> resample (remove keys a linear interpolation reproduces) ->
// meshopt (EXT_meshopt_compression; rotations as 16-bit quaternion filter, translations 12-bit
// exponential) -> gltf-validator -> budget. Fails when over budget or on validation errors.
//
// Usage: node assets-src/pipelines/75_optimize_anim.mjs --id loco_base

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ASSETS_SRC, SPECS_DIR, describeOutput, log, markDone, readJson, rel } from './common/state.mjs';
import { loadGltfSdk } from './common/tools.mjs';

const STEP = '75_optimize_anim';
const ROT_EPS = 1e-4; // quaternion component tolerance for "at rest"
const POS_EPS = 1e-4; // metres

function parseArgs(argv) {
  const out = { id: 'loco_base', spec: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--id') out.id = argv[++i];
    else if (argv[i] === '--spec') out.spec = argv[++i];
  }
  return out;
}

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

function animStats(doc) {
  const stats = {};
  for (const a of doc.getRoot().listAnimations()) {
    const chans = a.listChannels();
    stats[a.getName()] = {
      channels: chans.length,
      rotation: chans.filter((c) => c.getTargetPath() === 'rotation').length,
      translation: chans.filter((c) => c.getTargetPath() === 'translation').length,
      scale: chans.filter((c) => c.getTargetPath() === 'scale').length,
      keys: a.listSamplers().reduce((n, s) => n + s.getInput().getCount(), 0),
    };
  }
  return stats;
}

async function main() {
  const { id, spec: specArg } = parseArgs(process.argv.slice(2));
  if (!/^[a-z0-9_]+$/.test(id)) throw new Error(`bad id ${id}`);
  const spec = readJson(specArg ? path.resolve(specArg) : path.join(SPECS_DIR, 'anim', `${id}.json`));
  const contract = readJson(path.join(SPECS_DIR, 'anim-contract.json'));
  const budget = readJson(path.join(SPECS_DIR, 'budgets.json')).anim?.[spec.budget ?? 'set'];
  if (!budget) throw new Error('specs/budgets.json has no anim budget');
  const work = path.join(ASSETS_SRC, 'work', 'anim');
  const retarget = readJson(path.join(work, `${id}.retarget.json`));
  const outDir = path.join(ASSETS_SRC, 'out', 'anim', id);
  mkdirSync(outDir, { recursive: true });

  const sdk = await loadGltfSdk();
  const { NodeIO } = sdk.core;
  const { ALL_EXTENSIONS } = sdk.extensions;
  const { dedup, prune, resample, meshopt } = sdk.functions;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'meshopt.encoder': sdk.meshopt.MeshoptEncoder,
    'meshopt.decoder': sdk.meshopt.MeshoptDecoder,
  });
  const srcGlb = path.join(work, `${id}.export.glb`);
  const doc = await io.read(srcGlb);
  const root = doc.getRoot();
  const rawBytes = readFileSync(srcGlb).length;

  // Contract check.
  const contractClips = new Map(contract.clips.map((c) => [c.name, c]));
  const names = root.listAnimations().map((a) => a.getName());
  const failures = [];
  for (const c of spec.clips) {
    if (!contractClips.has(c.name)) failures.push(`${c.name} not in anim-contract.json`);
    if (!names.includes(c.name)) failures.push(`${c.name} missing from ${rel(srcGlb)}`);
  }
  for (const n of names) if (!spec.clips.some((c) => c.name === n)) failures.push(`unexpected animation ${n}`);
  if (root.listMeshes().length || root.listSkins().length) failures.push('clips glb must not carry meshes or skins');
  const before = animStats(doc);

  // Drop channels that sit at the rest pose for the whole clip.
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
  await doc.transform(resample({ tolerance: spec.resampleTolerance ?? 1e-4 }), dedup(), prune({ keepLeaves: true, keepAttributes: false }));
  const after = animStats(doc);
  const boneNodes = root.listNodes().length;

  await doc.transform(meshopt({ encoder: sdk.meshopt.MeshoptEncoder, level: 'high' }));
  const glb = Buffer.from(await io.writeBinary(doc));
  const outGlb = path.join(outDir, `${id}.glb`);
  writeFileSync(outGlb, glb);

  // Per-clip byte cost: write the set with one clip removed at a time is slow; instead report the
  // share of keyframes (sizes scale with keys under meshopt).
  const totalKeys = Object.values(after).reduce((n, s) => n + s.keys, 0);

  const report = await sdk.validator.validateBytes(new Uint8Array(glb), { uri: `${id}.glb` });
  const issues = report.issues;
  if (issues.numErrors > 0) failures.push(`glTF validation: ${issues.numErrors} error(s)`);
  if (glb.length > budget.maxGlbBytes) failures.push(`glb ${glb.length} bytes > ${budget.maxGlbBytes}`);
  if (spec.clips.length > budget.maxClips) failures.push(`${spec.clips.length} clips > ${budget.maxClips}`);

  const forwardGltf = (v) => [v[0], v[2], -v[1]]; // Blender (x, y, z) -> glTF (x, z, -y)
  const manifest = {
    $comment: 'Build output of 75_optimize_anim.mjs. Clip names and meanings: specs/anim-contract.json. Engine: playbackRate = groundSpeed / rootSpeedMps for moving loops; clips are in place.',
    set: id,
    contractVersion: contract.version,
    glb: `${id}.glb`,
    bytes: glb.length,
    sampleFps: retarget.sampleFps,
    source: spec.source.sourceId,
    legScale: retarget.legScale,
    clips: retarget.clips.map((c) => {
      const k = contractClips.get(c.name);
      return {
        name: c.name,
        loop: k?.loop ?? true,
        stance: k?.stance,
        durationS: c.durationS,
        frames: c.frames,
        rootSpeedMps: c.rootSpeedMps,
        rootVelocity: forwardGltf(c.rootVelocityBlender).map((x) => (k?.blend?.speed === 0 ? 0 : x)),
        loopSeamDeg: c.loopSeamDeg,
        footSlideCm: { left: c.footSlide.left.targetCm, right: c.footSlide.right.targetCm },
        sourceFootSlideCm: { left: c.footSlide.left.sourceCm, right: c.footSlide.right.sourceCm },
        footSlideFlag: c.footSlideFlag,
        channels: after[c.name]?.channels,
        keyShare: totalKeys ? +(after[c.name].keys / totalKeys).toFixed(3) : 0,
      };
    }),
  };
  const manifestPath = path.join(outDir, `${id}.manifest.json`);
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  const budgetReport = {
    set: id,
    gltfTransform: sdk.version,
    rawExportBytes: rawBytes,
    glbBytes: glb.length,
    caps: budget,
    nodes: boneNodes,
    droppedRestChannels: dropped,
    channelsBefore: before,
    channelsAfter: after,
    validation: {
      validator: report.validatorVersion,
      errors: issues.numErrors,
      warnings: issues.numWarnings,
      infos: issues.numInfos,
      messages: issues.messages.slice(0, 20),
    },
    failures,
  };
  const budgetPath = path.join(outDir, `${id}.budget.json`);
  writeFileSync(budgetPath, `${JSON.stringify(budgetReport, null, 2)}\n`);

  log(`  ${names.length} clips; channels ${Object.values(before).reduce((n, s) => n + s.channels, 0)} -> ${Object.values(after).reduce((n, s) => n + s.channels, 0)} (${dropped} at rest dropped); keys ${Object.values(before).reduce((n, s) => n + s.keys, 0)} -> ${totalKeys}`);
  log(`  glb ${rawBytes} B raw export -> ${glb.length} B (cap ${budget.maxGlbBytes})`);
  log(`  validation (gltf-validator ${report.validatorVersion}): ${issues.numErrors} errors, ${issues.numWarnings} warnings, ${issues.numInfos} infos`);
  for (const c of manifest.clips) {
    log(`  ${c.name.padEnd(18)} ${c.durationS.toFixed(2)} s  ${String(c.rootSpeedMps.toFixed(2)).padStart(5)} m/s  ${c.channels} ch  slide L/R ${c.footSlideCm.left}/${c.footSlideCm.right} cm${c.footSlideFlag ? '  FOOT SLIDE' : ''}`);
  }
  if (failures.length) {
    for (const f of failures) log(`  FAIL ${f}`);
    throw new Error(`${id}: ${failures.length} contract, budget or validation failure(s)`);
  }

  const stepKey = process.env.PIPELINE_STEP_KEY;
  const stepHash = process.env.PIPELINE_INPUTS_HASH;
  if (stepKey && stepHash) {
    const outputs = {};
    for (const p of [outGlb, manifestPath, budgetPath]) outputs[rel(p)] = await describeOutput(p);
    markDone(stepKey, stepHash, { outputs, info: { glbBytes: glb.length, clips: names } });
  }
  log(`${STEP}: ${id} OK`);
}

main().catch((err) => {
  console.error(`[pipeline] ${STEP} FAILED: ${err.stack || err}`);
  process.exit(1);
});
