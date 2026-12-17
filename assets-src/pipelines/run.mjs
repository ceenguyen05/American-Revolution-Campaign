// run.mjs: runs the art pipeline steps in order, skipping any step whose inputs and outputs are
// unchanged since its last successful run (state in assets-src/.pipeline-state.json).
//
// Usage (from the repo root):
//   node assets-src/pipelines/run.mjs                    run every step (skips fresh ones)
//   node assets-src/pipelines/run.mjs --id hero_m        global steps + this character only
//   node assets-src/pipelines/run.mjs --steps 00,70      only steps whose key starts with these
//   node assets-src/pipelines/run.mjs --from 60          this step and the ones after it
//   node assets-src/pipelines/run.mjs --force 70         re-run matching steps (and their items)
//   node assets-src/pipelines/run.mjs --check-tools      tool preflight only; exit 1 if one is missing
//   node assets-src/pipelines/run.mjs --list             list steps and their state
//
// Steps: 00 fetch sources, 01 install MPFB packs, 02 verify MPFB, then per character spec
// (specs/characters/<id>.json): 10 build, 60 export glTF, 70 optimize + budget, 90 preview renders,
// 95 three.js load check (headless Chrome); then the shared skin shader (specs/skin-shader.json): 40 mask
// from the base mesh (Blender), 45 procedural detail normal + KTX2 tiers + runtime params, 97 before/after
// renders and Low perf (headless Chrome); then per animation set (specs/anim/<set>.json): 30 retarget +
// bake (Blender), 75 optimize clips glb + budget, 96 three.js playback check + contact sheets; then the
// fabric library (specs/fabrics.json): 71 KTX2 tiers; per garment (specs/garments/<id>.json, lower layers
// first): 20 pattern -> drape -> MHCLO (Blender); per outfit (specs/outfits/<id>.json): 21 fit + cull +
// weights + LODs (Blender), 72 optimize + budget, 98 three.js sheets + Low perf (headless Chrome); then the
// character pools (specs/pools/*.json, id "pools"): 78 pool manifests + head-library budget, 99 three.js
// group sheets + Low perf. Characters run base first (a pool head extends and borrows from hero_m).
// Env overrides: BLENDER_EXE, KTX_EXE, GLTF_TRANSFORM_MODULES.
// Each step's full output goes to assets-src/logs/<step>.log; [pipeline] lines are echoed here.

import { spawn } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ASSETS_SRC,
  LOGS_DIR,
  PIPELINES_DIR,
  RAW_DIR,
  REPO_ROOT,
  SPECS_DIR,
  acquireLock,
  entryIsFresh,
  getEntry,
  inputsHash,
  loadState,
  log,
  manifestFingerprint,
  markFailed,
  markRunning,
  readJson,
  updateState,
} from './common/state.mjs';
import { characterSpecChain, readCharacterSpec } from './common/spec.mjs';
import { TOOL_USERS, findKtx, probe } from './common/tools.mjs';

const DEFAULT_BLENDER = 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe';

// ---------- tools ----------

function mpfbVersion(blenderVersion) {
  const mm = /(\d+\.\d+)/.exec(blenderVersion || '')?.[1];
  if (!mm) return null;
  const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData/Roaming');
  const manifest = path.join(appData, 'Blender Foundation/Blender', mm, 'extensions/blender_org/mpfb/blender_manifest.toml');
  if (!existsSync(manifest)) return null;
  return /^version\s*=\s*"([^"]+)"/m.exec(readFileSync(manifest, 'utf8'))?.[1] ?? null;
}

function preflight() {
  const blenderExe = process.env.BLENDER_EXE || DEFAULT_BLENDER;
  const blender = existsSync(blenderExe) ? (probe(blenderExe, ['--version']) ?? probe(blenderExe, ['--version'], { timeout: 240_000 })) : null; // a loaded machine can miss the first probe
  const ktx = findKtx();
  const tools = {
    node: process.version,
    blender: blender ? blender.replace(/^Blender\s+/, '').trim() : null,
    blenderExe,
    mpfb: mpfbVersion(blender),
    gltfTransform: probe('gltf-transform', ['--version'], { shell: true }),
    ktx: ktx?.version ?? null,
    ktxExe: ktx?.path ?? null,
    checkedAt: new Date().toISOString(),
  };
  updateState((s) => {
    s.tools = tools;
  });
  return tools;
}

function printTools(tools) {
  const rows = [
    ['node', tools.node],
    ['blender', tools.blender ? `${tools.blender} (${tools.blenderExe})` : null],
    ['mpfb', tools.mpfb],
    ['gltf-transform', tools.gltfTransform],
    ['ktx', tools.ktx ? `${tools.ktx} (${tools.ktxExe})` : null],
  ];
  for (const [name, v] of rows) log(`tool  ${name.padEnd(15)} ${v ?? `MISSING${TOOL_USERS[name] ? ` (needed by ${TOOL_USERS[name]})` : ''}`}`);
}

// ---------- steps ----------

const P = (...p) => path.join(PIPELINES_DIR, ...p);
const WORK = (...p) => path.join(ASSETS_SRC, 'work', 'characters', ...p);
const OUT = (...p) => path.join(ASSETS_SRC, 'out', 'characters', ...p);

function enabledSources() {
  return readJson(path.join(SPECS_DIR, 'sources.json')).sources.filter((s) => s.enabled);
}

function installedFingerprint() {
  const e = getEntry('01_mpfb_install_packs');
  return (e?.manifests ?? [])
    .map((m) => {
      const fp = manifestFingerprint(m.manifest, m.root);
      return `${m.manifest}:${fp ? `${fp.files}/${fp.bytes}` : 'missing'}`;
    })
    .join(',');
}

function animSetIds() {
  const dir = path.join(SPECS_DIR, 'anim');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.slice(0, -5))
    .sort();
}

/** Character ids, every base before the characters that extend it or borrow from it (ART-06 pool heads). */
function characterIds() {
  const dir = path.join(SPECS_DIR, 'characters');
  if (!existsSync(dir)) return [];
  const ids = readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.slice(0, -5))
    .sort();
  const deps = (id) => {
    const spec = readCharacterSpec(id);
    const chain = characterSpecChain(id).map((f) => path.basename(f, '.json')).filter((x) => x !== id);
    return [...new Set([...chain, spec.bodyFrom?.character, spec.skinMapsFrom, spec.pool?.base, ...Object.values(spec.pool?.shareTextures ?? {})].filter(Boolean))];
  };
  const out = [];
  const visit = (id, stack = []) => {
    if (out.includes(id)) return;
    if (stack.includes(id)) throw new Error(`character dependency loop: ${[...stack, id].join(' -> ')}`);
    for (const d of deps(id)) visit(d, [...stack, id]);
    out.push(id);
  };
  for (const id of ids) visit(id);
  return out;
}

/** Garment ids in build order: lower layers first (a garment drapes over the layers it names). */
function garmentIds() {
  const dir = path.join(SPECS_DIR, 'garments');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.slice(0, -5))
    .sort((a, b) => readJson(path.join(dir, `${a}.json`)).layer - readJson(path.join(dir, `${b}.json`)).layer || a.localeCompare(b));
}

function outfitIds() {
  const dir = path.join(SPECS_DIR, 'outfits');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.slice(0, -5))
    .sort();
}

/** Garment, fabric and outfit steps (ART-05): 71 fabric library, 20 per garment, 21/72/98 per outfit. */
function garmentSteps() {
  const steps = [];
  const FABRICS = path.join(SPECS_DIR, 'fabrics.json');
  const BUDGETS = path.join(SPECS_DIR, 'budgets.json');
  const GWORK = (...p) => path.join(ASSETS_SRC, 'work', 'garments', ...p);
  const FABRIC_OUT = path.join(ASSETS_SRC, 'out', 'shared', 'fabric', 'fabric.json');
  if (existsSync(FABRICS)) {
    steps.push({
      key: '71_fabric_textures',
      kind: 'node',
      script: '71_fabric_textures.mjs',
      inputs: () => [P('71_fabric_textures.mjs'), P('common/state.mjs'), P('common/tools.mjs'), FABRICS, BUDGETS],
      // Source scans enter through the sha256 recorded by step 00 (no re-hash).
      params: (tools) => ({
        ktx: tools.ktx ?? 'none',
        sources: enabledSources()
          .filter((s) => s.id.startsWith('polyhaven-'))
          .map((s) => `${s.id}=${Object.values(getEntry(`00_fetch_sources:${s.id}`)?.outputs ?? {})[0]?.sha256 ?? 'missing'}`)
          .join(','),
      }),
    });
  }
  for (const gid of garmentIds()) {
    const specFile = path.join(SPECS_DIR, 'garments', `${gid}.json`);
    const spec = readJson(specFile);
    const lower = [...(spec.drape?.collideWith ?? []), ...(spec.drape?.over ?? [])];
    // ART-07: garments with "builder": "coat" run through 25_coat_build.py, a fork of 20 (skirts, tapered sleeves,
    // face regions, facings extracted from the coat, overlays), so changes there never re-run the farmer's drapes.
    // An 'extract' garment also depends on the .blend of the garment it is cut from.
    // ART-08: "builder": "female" runs 26_female_build.py (25 plus the skirt, body-region and cap kinds of common/femalegen.py).
    const female = spec.builder === 'female';
    const breech = spec.builder === 'breech'; // ART-25: 27_breech_build.py = 26 plus the flap kind of common/breechgen.py
    const coat = spec.builder === 'coat';
    const headwear = spec.builder === 'headwear'; // ART-07 (2026-12-15): 28_headwear_build.py = 25 plus the grenadier cap and dragoon helmet kinds of common/headwear.py
    const script = headwear ? '28_headwear_build.py' : breech ? '27_breech_build.py' : female ? '26_female_build.py' : coat ? '25_coat_build.py' : '20_garment_build.py';
    const extra = spec.extract ? [GWORK(spec.extract.from, `${spec.extract.from}.blend`), path.join(SPECS_DIR, 'garments', `${spec.extract.from}.json`)] : [];
    steps.push({
      key: `${headwear ? '28_headwear_build' : breech ? '27_breech_build' : female ? '26_female_build' : coat ? '25_coat_build' : '20_garment_build'}:${gid}`,
      id: gid,
      kind: 'blender',
      script,
      inputs: () => [P(script), ...(female || breech || headwear ? [P('25_coat_build.py')] : []), ...(female || breech ? [P('common/femalegen.py')] : []), ...(headwear ? [P('common/headwear.py')] : []), ...(breech ? [P('common/breechgen.py')] : []), P('common/state.py'), P('common/garment.py'), specFile, FABRICS,
        path.join(SPECS_DIR, 'characters', `${spec.drape.character}.json`), ...lower.map((o) => GWORK(o, `${o}.obj`)), ...extra],
      params: (tools) => ({ blender: tools.blender, mpfb: tools.mpfb, installed: installedFingerprint() }),
    });
  }
  for (const oid of outfitIds()) {
    const specFile = path.join(SPECS_DIR, 'outfits', `${oid}.json`);
    const spec = readJson(specFile);
    const cid = spec.character;
    const gspecs = spec.garments.map((g) => path.join(SPECS_DIR, 'garments', `${g.id}.json`));
    const sets = [...new Set((spec.fitPoses ?? []).filter((p) => p.set).map((p) => p.set))];
    const OWORK = (...p) => path.join(ASSETS_SRC, 'work', 'outfits', oid, ...p);
    const OOUT = (...p) => path.join(ASSETS_SRC, 'out', 'outfits', oid, cid, ...p);
    steps.push(
      {
        key: `21_fit_outfit:${oid}`,
        id: oid,
        kind: 'blender',
        script: '21_fit_outfit.py',
        inputs: () => [P('21_fit_outfit.py'), P('common/state.py'), P('common/garment.py'), P('common/shoes.py'), specFile, ...gspecs,
          ...spec.garments.flatMap((g) => [GWORK(g.id, `${g.id}.mhclo`), GWORK(g.id, `${g.id}.obj`), GWORK(g.id, `${g.id}.trims.json`)]),
          WORK(`${cid}.blend`), WORK(`${cid}.build.json`), ...sets.map((s) => path.join(ASSETS_SRC, 'work', 'anim', `${s}.blend`))],
        params: (tools) => ({ blender: tools.blender, mpfb: tools.mpfb }),
      },
      {
        key: `72_optimize_outfit:${oid}`,
        id: oid,
        kind: 'node',
        script: '72_optimize_outfit.mjs',
        inputs: () => [P('72_optimize_outfit.mjs'), P('common/state.mjs'), P('common/tools.mjs'), specFile, ...gspecs, BUDGETS,
          OWORK(`${cid}.export.glb`), FABRIC_OUT, OUT(cid, `${cid}.glb`), OUT(cid, `${cid}.budget.json`)],
        params: (tools) => ({ gltfTransform: tools.gltfTransform }),
      },
      {
        key: `98_check_outfit:${oid}`,
        id: oid,
        kind: 'node',
        script: 'tools/check_outfit.mjs',
        inputs: () => [P('tools/check_outfit.mjs'), P('common/state.mjs'), specFile, OOUT(`${oid}.glb`), OOUT(`${oid}.budget.json`),
          FABRIC_OUT, OUT(cid, `${cid}.glb`), OUT(cid, 'tex', 'manifest.json'),
          ...sets.map((s) => path.join(ASSETS_SRC, 'out', 'anim', s, `${s}.glb`)), path.join(REPO_ROOT, 'node_modules/three/package.json')],
        params: () => ({}),
      },
    );
  }
  return steps;
}

function buildSteps() {
  const steps = [
    {
      key: '00_fetch_sources',
      kind: 'node',
      script: '00_fetch_sources.mjs',
      inputs: () => [P('00_fetch_sources.mjs'), P('common/state.mjs'), path.join(SPECS_DIR, 'sources.json')],
      params: () => ({}),
    },
    {
      key: '01_mpfb_install_packs',
      kind: 'blender',
      script: '01_mpfb_install_packs.py',
      inputs: () => [P('01_mpfb_install_packs.py'), P('common/state.py'), path.join(SPECS_DIR, 'sources.json')],
      // Zip contents enter through the sha256 recorded by step 00 (no re-hash of ~450 MB).
      params: (tools) => ({
        blender: tools.blender,
        mpfb: tools.mpfb,
        zips: enabledSources()
          .filter((s) => s.kind === 'mpfb-pack')
          .map((s) => {
            const e = getEntry(`00_fetch_sources:${s.id}`);
            const sha = e && Object.values(e.outputs ?? {})[0]?.sha256;
            return `${s.id}=${sha ?? `missing:${path.join(RAW_DIR, s.file)}`}`;
          })
          .join(','),
      }),
    },
    {
      key: '02_verify_mpfb',
      kind: 'blender',
      script: '02_verify_mpfb.py',
      inputs: () => [P('02_verify_mpfb.py'), P('common/state.py')],
      params: (tools) => ({ blender: tools.blender, mpfb: tools.mpfb, installed: installedFingerprint() }),
    },
  ];
  const CONTRACT = path.join(SPECS_DIR, 'morph-contract.json');
  for (const id of characterIds()) {
    const cspec = readCharacterSpec(id);
    // The spec plus every spec it extends (and the inheritance module when there is one).
    const chain = characterSpecChain(id);
    const spec = chain.length > 1 ? [...chain, P('common/spec.py'), P('common/spec.mjs')] : chain;
    const bodyFrom = cspec.bodyFrom?.character;
    const mapsFrom = cspec.skinMapsFrom;
    const shared = [...new Set(Object.values(cspec.pool?.shareTextures ?? {}))];
    // Pool heads (ART-06) read their base's build, texture repairs, budget report and tier files.
    const extra10 = bodyFrom ? [WORK(`${bodyFrom}.blend`)] : [];
    const extra60 = mapsFrom ? [WORK(`${mapsFrom}_tex`, `${mapsFrom}_skin_normal_fixed.png`), WORK(`${mapsFrom}_tex`, `${mapsFrom}_skin_spec_fixed.png`)] : [];
    const extra70 = [
      ...(cspec.pool?.base ? [OUT(cspec.pool.base, `${cspec.pool.base}.budget.json`)] : []),
      ...shared.map((b) => OUT(b, 'tex', 'manifest.json')),
    ];
    steps.push(
      {
        key: `10_build_character:${id}`,
        id,
        kind: 'blender',
        script: '10_build_character.py',
        inputs: () => [P('10_build_character.py'), P('common/state.py'), ...spec, CONTRACT, ...extra10],
        params: (tools) => ({ blender: tools.blender, mpfb: tools.mpfb, installed: installedFingerprint() }),
      },
      {
        key: `60_export_gltf:${id}`,
        id,
        kind: 'blender',
        script: '60_export_gltf.py',
        inputs: () => [P('60_export_gltf.py'), P('common/state.py'), ...spec, WORK(`${id}.blend`), WORK(`${id}.build.json`), ...extra60],
        params: (tools) => ({ blender: tools.blender }),
      },
      {
        key: `70_optimize:${id}`,
        id,
        kind: 'node',
        script: '70_optimize.mjs',
        inputs: () => [P('70_optimize.mjs'), P('common/eyefix.mjs'), P('common/state.mjs'), P('common/tools.mjs'), ...spec, CONTRACT, path.join(SPECS_DIR, 'budgets.json'), WORK(`${id}.export.glb`), ...extra70],
        // Installing ktx flips the texture stage from WebP to KTX2 and re-runs this step.
        params: (tools) => ({ textures: tools.ktx ? 'ktx2' : 'webp', ktx: tools.ktx ?? 'none', gltfTransform: tools.gltfTransform }),
      },
      {
        key: `90_preview_render:${id}`,
        id,
        kind: 'blender',
        script: '90_preview_render.py',
        inputs: () => [P('90_preview_render.py'), P('common/state.py'), P('common/spec.py'), ...chain, WORK(`${id}.export.blend`)],
        params: (tools) => ({ blender: tools.blender }),
      },
      {
        key: `95_check_three:${id}`,
        id,
        kind: 'node',
        script: 'tools/check_three_load.mjs',
        inputs: () => [P('tools/check_three_load.mjs'), P('common/state.mjs'), P('common/spec.mjs'), CONTRACT, OUT(id, `${id}.glb`), OUT(id, 'tex', 'manifest.json'), path.join(REPO_ROOT, 'node_modules/three/package.json')],
        params: () => ({}),
      },
    );
  }
  // Shared skin shader (after the characters: the mask comes from the maskSource character's build).
  const SKIN_SPEC = path.join(SPECS_DIR, 'skin-shader.json');
  const skinSource = existsSync(SKIN_SPEC) ? readJson(SKIN_SPEC).maskSource.character : null;
  const SKIN_WORK = (...p) => path.join(ASSETS_SRC, 'work', 'shared', 'skin', ...p);
  const SKIN_OUT = (...p) => path.join(ASSETS_SRC, 'out', 'shared', 'skin', ...p);
  if (skinSource) {
    steps.push(
      {
        key: '40_skin_mask',
        id: skinSource,
        kind: 'blender',
        script: '40_skin_mask.py',
        inputs: () => [P('40_skin_mask.py'), P('common/state.py'), SKIN_SPEC, WORK(`${skinSource}.blend`), WORK(`${skinSource}_tex`, `${skinSource}_skin_diffuse_fixed.png`)],
        params: (tools) => ({ blender: tools.blender }),
      },
      {
        key: '45_skin_shader',
        id: skinSource,
        kind: 'node',
        script: '45_skin_shader.mjs',
        inputs: () => [P('45_skin_shader.mjs'), P('common/state.mjs'), P('common/tools.mjs'), SKIN_SPEC, path.join(SPECS_DIR, 'budgets.json'), SKIN_WORK('skin_mask.png'), SKIN_WORK('skin_mask.json')],
        params: (tools) => ({ ktx: tools.ktx ?? 'none', gltfTransform: tools.gltfTransform }),
      },
      {
        key: '97_check_skin',
        id: skinSource,
        kind: 'node',
        script: 'tools/check_skin_shader.mjs',
        inputs: () => [P('tools/check_skin_shader.mjs'), P('common/state.mjs'), P('runtime/skin-material.ts'), SKIN_OUT('skin-shader.json'), ...['512', '1k', '2k'].flatMap((t) => [SKIN_OUT('tex', t, 'skin_detail_normal.ktx2'), SKIN_OUT('tex', t, 'skin_mask.ktx2')]), OUT(skinSource, `${skinSource}.glb`), OUT(skinSource, 'tex', 'manifest.json'), path.join(REPO_ROOT, 'node_modules/three/package.json')],
        params: () => ({}),
      },
    );
  }
  const ANIM_CONTRACT = path.join(SPECS_DIR, 'anim-contract.json');
  const AWORK = (...p) => path.join(ASSETS_SRC, 'work', 'anim', ...p);
  const AOUT = (...p) => path.join(ASSETS_SRC, 'out', 'anim', ...p);
  for (const set of animSetIds()) {
    const specFile = path.join(SPECS_DIR, 'anim', `${set}.json`);
    const spec = readJson(specFile);
    const rigFile = path.join(SPECS_DIR, spec.source.rig);
    // Extra sources (spec.sources): their rig maps are inputs; CMU clips name one .amc per clip
    // plus the subject's .asf, fetched by step 00 as cmu-mocap-<subject>-asf / -<trial>-amc.
    const extraRigs = [...new Set(Object.values(spec.sources ?? {}).map((s) => path.join(SPECS_DIR, s.rig)))];
    const extraSourceIds = [...new Set(spec.clips.filter((c) => spec.sources?.[c.source]?.kind === 'cmu-amc').flatMap((c) => {
      const pre = spec.sources[c.source].sourceIdPrefix;
      return [`${pre}${c.from.split('_')[0]}-asf`, `${pre}${c.from}-amc`];
    }))].sort();
    const target = spec.target.character;
    const targetBlend = path.join(REPO_ROOT, spec.target.blend);
    steps.push(
      {
        key: `30_retarget_anim:${set}`,
        id: set,
        kind: 'blender',
        script: '30_retarget_anim.py',
        inputs: () => [P('30_retarget_anim.py'), P('common/state.py'), P('common/cmu_amc.py'), specFile, rigFile, ...extraRigs, ANIM_CONTRACT, targetBlend],
        // Source files enter through the sha256 recorded by step 00 (no re-hash).
        params: (tools) => {
          const sha = (id, miss) => Object.values(getEntry(`00_fetch_sources:${id}`)?.outputs ?? {})[0]?.sha256 ?? `missing:${miss}`;
          const extra = Object.fromEntries(extraSourceIds.map((id) => [id, sha(id, id)]));
          return { blender: tools.blender, source: sha(spec.source.sourceId, spec.source.zip), ...(extraSourceIds.length ? { extra } : {}) };
        },
      },
      {
        key: `75_optimize_anim:${set}`,
        id: set,
        kind: 'node',
        script: '75_optimize_anim.mjs',
        inputs: () => [P('75_optimize_anim.mjs'), P('common/state.mjs'), P('common/tools.mjs'), specFile, ANIM_CONTRACT, path.join(SPECS_DIR, 'budgets.json'), AWORK(`${set}.export.glb`), AWORK(`${set}.retarget.json`)],
        params: (tools) => ({ gltfTransform: tools.gltfTransform }),
      },
      {
        key: `96_check_three_anim:${set}`,
        id: set,
        kind: 'node',
        script: 'tools/check_three_anim.mjs',
        inputs: () => [P('tools/check_three_anim.mjs'), P('common/state.mjs'), specFile, ANIM_CONTRACT, AOUT(set, `${set}.glb`), AOUT(set, `${set}.manifest.json`), OUT(target, `${target}.glb`), OUT(target, 'tex', 'manifest.json'), AWORK('src', spec.source.sourceId, path.basename(spec.source.member)), path.join(REPO_ROOT, 'node_modules/three/package.json')],
        params: () => ({ character: target }),
      },
    );
  }
  steps.push(...garmentSteps(), ...poolSteps());
  return steps;
}

/** Character pools (ART-06): one step over every specs/pools/*.json (id "pools", after heads and outfits). */
function poolSteps() {
  const dir = path.join(SPECS_DIR, 'pools');
  if (!existsSync(dir)) return [];
  const ids = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();
  if (!ids.length) return [];
  const inputs = () => {
    const files = [P('78_pool_manifest.mjs'), P('common/state.mjs'), P('common/spec.mjs'), P('runtime/pool-pick.ts'),
      path.join(SPECS_DIR, 'budgets.json'), path.join(ASSETS_SRC, 'out', 'shared', 'fabric', 'fabric.json')];
    for (const id of ids) {
      const spec = readJson(path.join(dir, `${id}.json`));
      files.push(path.join(dir, `${id}.json`));
      // ART-25: a colourway may name its own outfit (`colorways.<id>.outfit`)
      for (const oid of new Set([spec.outfit, ...Object.values(spec.colorways ?? {}).map((c) => c.outfit).filter(Boolean)])) {
        const outfit = readJson(path.join(SPECS_DIR, 'outfits', `${oid}.json`));
        files.push(path.join(SPECS_DIR, 'outfits', `${oid}.json`), OUT(spec.base, `${spec.base}.budget.json`),
          path.join(ASSETS_SRC, 'out', 'outfits', oid, outfit.character, `${oid}.budget.json`),
          ...outfit.garments.map((g) => path.join(SPECS_DIR, 'garments', `${g.id}.json`)));
      }
      for (const h of Object.keys(spec.heads)) files.push(...characterSpecChain(h), OUT(h, `${h}.budget.json`));
    }
    return [...new Set(files)];
  };
  const POUT = (...p) => path.join(ASSETS_SRC, 'out', 'pools', ...p);
  const checkInputs = () => {
    const files = [P('tools/check_pool.mjs'), P('common/state.mjs'), P('runtime/pool-pick.ts'), path.join(ASSETS_SRC, 'out', 'anim', 'loco_base', 'loco_base.glb'),
      path.join(REPO_ROOT, 'node_modules/three/package.json')];
    for (const id of ids) {
      const spec = readJson(path.join(dir, `${id}.json`));
      files.push(POUT(id, `${id}.pool.json`), OUT(spec.base, `${spec.base}.glb`),
        ...[...new Set([spec.outfit, ...Object.values(spec.colorways ?? {}).map((c) => c.outfit).filter(Boolean)])].map((oid) => path.join(ASSETS_SRC, 'out', 'outfits', oid, readJson(path.join(SPECS_DIR, 'outfits', `${oid}.json`)).character, `${oid}.glb`)),
        ...Object.keys(spec.heads).map((h) => OUT(h, `${h}.glb`)));
    }
    return [...new Set(files)];
  };
  return [
    { key: '78_pool_manifest', id: 'pools', kind: 'node', script: '78_pool_manifest.mjs', inputs, params: () => ({}) },
    { key: '99_check_pool', id: 'pools', kind: 'node', script: 'tools/check_pool.mjs', inputs: checkInputs, params: () => ({}) },
  ];
}

function selectSteps(all, args) {
  let steps = all;
  if (args.id) steps = steps.filter((s) => !s.id || s.id === args.id);
  if (args.steps) {
    const wanted = args.steps.split(',').map((s) => s.trim());
    steps = steps.filter((s) => wanted.some((w) => s.key.startsWith(w)));
  }
  if (args.from) {
    const i = all.findIndex((s) => s.key.startsWith(args.from));
    if (i < 0) throw new Error(`unknown step: ${args.from}`);
    steps = steps.filter((s) => all.indexOf(s) >= i);
  }
  return steps;
}

function runChild(step, tools, inputsHashValue, force) {
  mkdirSync(LOGS_DIR, { recursive: true });
  const logFile = path.join(LOGS_DIR, `${step.key.replace(/[:]/g, '_')}.log`);
  const out = createWriteStream(logFile, { flags: 'w' });
  const scriptPath = P(step.script);
  const extra = [...(step.id ? ['--id', step.id] : []), ...(force ? ['--force'] : [])];
  const [cmd, args] =
    step.kind === 'node'
      ? [process.execPath, [scriptPath, ...extra]]
      : [tools.blenderExe, ['-b', '--factory-startup', '-noaudio', '--python-exit-code', '1', '--python', scriptPath, '--', ...extra]];
  const env = { ...process.env, PIPELINE_STEP_KEY: step.key, PIPELINE_INPUTS_HASH: inputsHashValue, PYTHONDONTWRITEBYTECODE: '1' };
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd: REPO_ROOT, env, windowsHide: true });
    const tail = [];
    const onData = (buf) => {
      out.write(buf);
      for (const line of buf.toString().split(/\r?\n/)) {
        if (!line) continue;
        tail.push(line);
        if (tail.length > 40) tail.shift();
        if (line.startsWith('[pipeline]') || /Traceback|Error:/.test(line)) process.stdout.write(`${line}\n`);
      }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('close', (code) => {
      out.end();
      resolve({ code, tail, logFile });
    });
    child.on('error', (err) => {
      out.end();
      resolve({ code: -1, tail: [String(err)], logFile });
    });
  });
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--check-tools' || a === '--list') out[a.slice(2)] = true;
    else if (a.startsWith('--')) out[a.slice(2)] = argv[++i];
  }
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const release = acquireLock();
  const onSignal = () => {
    release();
    process.exit(130);
  };
  process.on('SIGINT', onSignal);
  try {
    const tools = preflight();
    printTools(tools);
    if (args['check-tools']) {
      const names = { blender: 'blender', mpfb: 'mpfb', gltfTransform: 'gltf-transform', ktx: 'ktx' };
      const missing = Object.keys(names).filter((k) => !tools[k]);
      for (const k of missing) log(`missing: ${names[k]}${TOOL_USERS[names[k]] ? `, needed by ${TOOL_USERS[names[k]]}` : ''}`);
      if (missing.length) process.exitCode = 1;
      else log('all tools present');
      return;
    }
    if (!tools.blender) throw new Error(`Blender not found at ${tools.blenderExe} (set BLENDER_EXE)`);
    if (!tools.ktx) log(`NOTE ktx missing: ${TOOL_USERS.ktx}`);

    const all = buildSteps();
    if (args.list) {
      const st = loadState().steps;
      for (const s of all) log(`step  ${s.key.padEnd(32)} ${st[s.key]?.status ?? 'never run'}`);
      return;
    }

    const summary = [];
    for (const step of selectSteps(all, args)) {
      const t0 = Date.now();
      const force = Boolean(args.force && step.key.startsWith(args.force));
      const hash = await inputsHash(step.inputs(), step.params(tools));
      if (!force && (await entryIsFresh(getEntry(step.key), hash))) {
        log(`step  ${step.key}: skipped (inputs and outputs unchanged)`);
        summary.push([step.key, 'skipped', 0]);
        continue;
      }
      log(`step  ${step.key}: running`);
      markRunning(step.key, hash);
      const { code, tail, logFile } = await runChild(step, tools, hash, force);
      const entry = getEntry(step.key);
      const secs = (Date.now() - t0) / 1000;
      if (code !== 0 || entry?.status !== 'done' || entry.inputsHash !== hash) {
        markFailed(step.key, `exit ${code}; see ${path.relative(REPO_ROOT, logFile)}`);
        summary.push([step.key, 'FAILED', secs]);
        log(`step  ${step.key}: FAILED (exit ${code}). Last lines of ${path.relative(REPO_ROOT, logFile)}:`);
        for (const line of tail.slice(-25)) process.stdout.write(`    ${line}\n`);
        process.exitCode = 1;
        break;
      }
      summary.push([step.key, 'ran', secs]);
      log(`step  ${step.key}: done in ${secs.toFixed(1)} s`);
    }

    log('summary:');
    for (const [key, result, secs] of summary) log(`  ${key.padEnd(32)} ${result.padEnd(8)} ${secs ? `${secs.toFixed(1)} s` : ''}`);
  } finally {
    process.off('SIGINT', onSignal);
    release();
  }
}

main().catch((err) => {
  console.error(`[pipeline] run FAILED: ${err.stack || err}`);
  process.exitCode = 1;
});
