// 78_pool_manifest.mjs: character pool manifests (ART-06) from specs/pools/<id>.json.
//
//   node assets-src/pipelines/78_pool_manifest.mjs
//
// For every pool spec: the heads (pool characters built by 10/60/70 with spec.pool.headOnly), the
// outfit (72 output on the base character) and the colourways become one manifest,
// out/pools/<id>/<id>.pool.json, in the schema of runtime/pool-pick.ts (validated with its
// validatePoolManifest before writing). Entries are head x colourway; an entry's weight is the head's
// weight times the colourway's share, so a head's entries add up to its weight. Colourway colours are
// written as the linear baseColorFactor 72 would bake (tint / fabric mean albedo) plus the sheen colour,
// so the engine sets material.color and material.sheenColor directly.
//
// Paths inside the manifest are pack paths (characters/<id>/<id>.glb, outfits/<outfit>/<base>/<outfit>.glb),
// the asset keys the pack loader resolves. Budget: out/pools/pools.budget.json, the head library every pool
// shares (glbs + own textures per tier) against budgets.json -> pools; fails when over.
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ASSETS_SRC, SPECS_DIR, describeOutput, log, markDone, readJson, rel } from './common/state.mjs';
import { readCharacterSpec } from './common/spec.mjs';
import { POOL_FORMAT, POOL_VERSION, pickGroup, validatePoolManifest } from './runtime/pool-pick.ts';

const STEP = '78_pool_manifest';
const TIERS = ['512', '1k', '2k'];
const OUT = path.join(ASSETS_SRC, 'out');

const srgbToLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const hexToLinear = (hex) => {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => srgbToLin(parseInt(h.slice(i, i + 2), 16) / 255));
};
const r4 = (x) => Math.round(x * 1e4) / 1e4;

function poolIds() {
  const dir = path.join(SPECS_DIR, 'pools');
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();
}

function readPoolSpec(id) {
  const spec = readJson(path.join(SPECS_DIR, 'pools', `${id}.json`));
  if (spec.colorwaysFrom) {
    const from = readJson(path.join(SPECS_DIR, 'pools', `${spec.colorwaysFrom}.json`));
    if (!from.colorways) throw new Error(`${id}: colorwaysFrom ${spec.colorwaysFrom} has no colorways`);
    spec.colorways = from.colorways;
  }
  return spec;
}

/** The character an outfit is fitted to: the pool's base, or a head that carries its own body (child pools, pool.ownBody). */
function bodyOf(pid, spec, oid, ospec) {
  const own = Object.keys(spec.heads).some((h) => h === ospec.character && readCharacterSpec(h).pool?.ownBody);
  if (ospec.character !== spec.base && !own) throw new Error(`${pid}: outfit ${oid} is fitted to ${ospec.character}, not ${spec.base}`);
  return ospec.character;
}

function childScale(hid) {
  const k = readJson(path.join(ASSETS_SRC, 'work', 'characters', `${hid}.build.json`)).normalizeHips?.k;
  if (!k) throw new Error(`${hid}: build.json has no normalizeHips factor`);
  return Math.round((1 / k) * 1e4) / 1e4;
}

/** Head metadata, node names per LOD and bytes per tier from 70's budget report. */
function headInfo(hid, base, hair = null) {
  const cspec = readCharacterSpec(hid);
  if (!cspec.pool?.headOnly || cspec.pool.base !== base) throw new Error(`${hid}: not a head-only pool character on ${base}`);
  const budget = readJson(path.join(OUT, 'characters', hid, `${hid}.budget.json`));
  if (!budget.ok) throw new Error(`${hid}: budget report not ok (${budget.failures.join('; ')})`);
  const texBytes = Object.fromEntries(TIERS.map((t) => [t, budget.downloadBytesPerTier[t] - budget.glbBytes]));
  const bytes = Object.fromEntries(TIERS.map((t) => [t, budget.downloadBytesPerTier[t]]));
  const lods = Object.fromEntries(budget.lods.map((l) => [String(l.lod), [...l.nodes].sort()]));
  let glb = `characters/${hid}/${hid}.glb`;
  let glbBytesOut = budget.glbBytes;
  let headBytes = budget.glbBytes;
  let hairInfo = null;
  if (hair) {
    // ART-26: the head glb (`<id>.head.glb`, no hair) is shipped once and the hair variant is its own glb (hair meshes only, bound to the head's skeleton by bone name)
    const hb2 = readJson(path.join(OUT, 'characters', hid, `${hid}.hair-${hair}.budget.json`));
    if (!hb2.ok) throw new Error(`${hid} hair ${hair}: budget report not ok`);
    glb = `characters/${hid}/${hid}.head.glb`;
    headBytes = hb2.headGlbBytes;
    glbBytesOut = hb2.glbBytes;
    hairInfo = { glb: `characters/${hid}/${hid}.hair-${hair}.glb`, nodes: hb2.nodes, bytes: hb2.glbBytes };
    for (const tt of TIERS) bytes[tt] = texBytes[tt] + headBytes + hb2.glbBytes;
  }
  return {
    glb,
    skinMaterial: `${hid}_skin`,
    lods,
    ancestry: cspec.pool.ancestry,
    skinTone: cspec.pool.skinTone,
    ageYears: cspec.pool.ageYears,
    // A child (spec normalizeHips): built with its own body, scaled so its hips match the base; the loader scales the whole member by 1/k
    ...(cspec.normalizeHips ? { scale: childScale(hid) } : cspec.pool.scale ? { scale: cspec.pool.scale } : {}),
    label: cspec.name,
    bytes,
    tris: Object.fromEntries(budget.lods.map((l) => [String(l.lod), l.tris])),
    glbBytes: glbBytesOut,
    headBytes,
    texBytes,
    ...(hairInfo ? { hair: hairInfo } : {}),
    hairVariant: hair,
    morphGpuBytes: budget.morphs?.gpuTextureBytes ?? 0,
  };
}

function main() {
  const budgets = readJson(path.join(SPECS_DIR, 'budgets.json'));
  const fabricLib = readJson(path.join(OUT, 'shared', 'fabric', 'fabric.json'));
  const tartanLib = path.join(OUT, 'shared', 'fabric_tartan', 'fabric.json'); // procedural fabrics with their own asset key (71b_tartan_texture.mjs)
  if (existsSync(tartanLib)) Object.assign(fabricLib.fabrics, readJson(tartanLib).fabrics);
  const outputs = {};
  const library = new Map(); // head id -> info (shared by every pool)
  const summaries = [];
  for (const pid of poolIds()) {
    const spec = readPoolSpec(pid);
    const base = spec.base;
    const baseBudget = readJson(path.join(OUT, 'characters', base, `${base}.budget.json`));
    const outfitSpec = readJson(path.join(SPECS_DIR, 'outfits', `${spec.outfit}.json`));
    const body = bodyOf(pid, spec, spec.outfit, outfitSpec);
    const outfitBudget = readJson(path.join(OUT, 'outfits', spec.outfit, body, `${spec.outfit}.budget.json`));
    const outfitGlb = `outfits/${spec.outfit}/${body}/${spec.outfit}.glb`;
    const baseGlb = `characters/${base}/${base}.glb`;

    // Outfit parts: material names and fabrics (for the colour compensation).
    // ART-25: a colourway may name its own `outfit` (one pool, two looks: the highland-soldier's kilted 42nd and the line dress of the 60th and 77th);
    // every outfit a pool uses goes into manifest.outfits and each entry points at its colourway's outfit.
    const outfitCache = new Map();
    const outfitInfo = (oid) => {
      if (outfitCache.has(oid)) return outfitCache.get(oid);
      const ospec = readJson(path.join(SPECS_DIR, 'outfits', `${oid}.json`));
      const obody = bodyOf(pid, spec, oid, ospec);
      const obudget = readJson(path.join(OUT, 'outfits', oid, obody, `${oid}.budget.json`));
      const fab = {};
      for (const g of ospec.garments) fab[g.material ?? g.part] = g.fabric ?? readJson(path.join(SPECS_DIR, 'garments', `${g.id}.json`)).fabric;
      const info = {
        fabricOf: fab,
        glb: `outfits/${oid}/${obody}/${oid}.glb`,
        outfit: {
          glb: `outfits/${oid}/${obody}/${oid}.glb`,
          materials: Object.fromEntries(Object.keys(fab).sort().map((p) => [p, `${oid}_${p}`])),
          lods: Object.fromEntries(obudget.lods.map((l) => [String(l.lod), [...l.nodes].sort()])),
        },
      };
      outfitCache.set(oid, info);
      return info;
    };
    const outfitOfCw = (cid) => spec.colorways[cid].outfit ?? spec.outfit;
    const outfit = outfitInfo(spec.outfit).outfit;

    // Colourways.
    const colorways = {};
    const cwIds = Object.keys(spec.colorways).sort();
    for (const cid of cwIds) {
      const cw = spec.colorways[cid];
      const parts = {};
      const cwOutfit = outfitInfo(outfitOfCw(cid));
      for (const [part, tint] of Object.entries(cw.parts)) {
        const fab = fabricLib.fabrics[cwOutfit.fabricOf[part]];
        if (!fab) throw new Error(`${pid}/${cid}: part ${part} has no fabric in ${outfitOfCw(cid)}`);
        const lin = hexToLinear(tint);
        const entry = { tint, baseColorFactor: lin.map((c) => r4(Math.min(1, c / fab.meanAlbedoLinear))) };
        if (fab.sheen) {
          const k = fab.sheen.colorFromTint ?? 0.5;
          entry.sheenColorFactor = lin.map((c) => r4(Math.min(1, Math.sqrt(c) * k)));
        }
        parts[part] = entry;
      }
      // ART-24: `hide` lists outfit parts this colourway does not wear (a plain hat on one man in four); the entries' node lists leave them out.
      colorways[cid] = { label: cw.label, parts, ...(cw.hide?.length ? { hide: [...cw.hide] } : {}), ...(cw.skinTint ? { skinTint: cw.skinTint } : {}) };
    }
    const cwTotal = cwIds.reduce((s, c) => s + (spec.colorways[c].weight ?? 1), 0);

    // Heads.
    const heads = {};
    for (const hid of Object.keys(spec.heads).sort()) {
      const lk = `${hid}#${process.env.ARC_HAIR_OFF ? 'bald' : (spec.hair ?? 'bald')}`;
      if (!library.has(lk)) library.set(lk, headInfo(hid, base, process.env.ARC_HAIR_OFF ? null : (spec.hair ?? null)));
      const { tris: _t, glbBytes: _g, headBytes: _hb, texBytes: _tb, morphGpuBytes: _m, hairVariant: _h, ...pub } = library.get(lk);
      heads[hid] = pub;
    }
    // LOD2/3 face parts come from the base character (the outfit body there still carries the base head).
    const baseFace = Object.fromEntries(
      baseBudget.lods.filter((l) => l.lod >= 2).map((l) => [String(l.lod), l.nodes.filter((n) => !n.endsWith('_body')).sort()]),
    );

    // Entries: head x colourway.
    const entries = [];
    for (const hid of Object.keys(heads)) {
      const hw = spec.heads[hid];
      if (!(hw > 0)) continue;
      for (const cid of cwIds) {
        const eo = outfitInfo(outfitOfCw(cid));
        const lods = [0, 1, 2, 3].map((n) => {
          const k = String(n);
          const own = heads[hid].lods[k];
          const faceFromBase = n >= 2; // LOD2/3 faces come from the base character; the head glb adds only its hair
          const face = faceFromBase ? [...(own ?? []), ...(baseFace[k] ?? [])] : own;
          if (!face || !face.length) throw new Error(`${pid}: no face nodes for ${hid} LOD${n}`);
          const hairGlb = heads[hid].hair?.glb;
          const files = [heads[hid].glb, ...(hairGlb ? [hairGlb] : []), eo.glb, ...(faceFromBase ? [baseGlb] : [])];
          const hide = spec.colorways[cid].hide ?? [];
          const worn = eo.outfit.lods[k].filter((nm) => !hide.some((part) => nm.endsWith(`_${part}`)));
          const hairNode = heads[hid].hair?.nodes?.[k];
          return { files: [...new Set(files)], nodes: [...face, ...(hairNode ? [hairNode] : []), ...worn] };
        });
        entries.push({
          id: `${pid}/${hid}/${cid}`,
          head: hid,
          skinTone: heads[hid].skinTone,
          outfit: outfitOfCw(cid),
          colorway: cid,
          accessories: [],
          weight: Math.round(((hw * (spec.colorways[cid].weight ?? 1)) / cwTotal) * 1e6) / 1e6,
          lods,
        });
      }
    }

    const manifest = {
      format: POOL_FORMAT,
      version: POOL_VERSION,
      id: pid,
      label: spec.label,
      base: { character: base, glb: baseGlb },
      heads,
      outfits: Object.fromEntries([...new Set([spec.outfit, ...cwIds.map(outfitOfCw)])].sort().map((o) => [o, outfitInfo(o).outfit])),
      colorways,
      accessories: {},
      entries,
      guarantees: spec.guarantees ?? [],
      pins: spec.pins ?? [],
    };
    const problems = validatePoolManifest(manifest);
    if (problems.length) throw new Error(`${pid}: invalid manifest:\n  ${problems.join('\n  ')}`);

    // Rule check: every guarantee holds for its scopes under the pick.
    for (const g of manifest.guarantees) {
      for (const s of g.scopes) {
        // seats: enough for every rule that shares this scope (ART-17: the Rhode Island company needs 3 + 2 at once)
        const seats = manifest.guarantees.filter((o) => o.scopes.some((x) => x.mission === s.mission && x.group === s.group)).reduce((t, o) => t + o.min, 0);
        const pick = pickGroup(manifest, s.mission, s.group, Math.max(seats, 4));
        const n = pick.members.filter((e) => g.match.ancestry?.includes(heads[e.head].ancestry) ?? true).length;
        if (n < g.min) throw new Error(`${pid}: guarantee ${g.id} gives ${n} < ${g.min} in ${s.mission}/${s.group}`);
      }
    }

    const dir = path.join(OUT, 'pools', pid);
    mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${pid}.pool.json`);
    // ART-21: compact JSON (no indent): 38 manifests at 2-space indent were 4.7 MB, and the common pack Low ceiling counts raw bytes.
    writeFileSync(file, `${JSON.stringify(manifest)}\n`);
    outputs[rel(file)] = file;
    const tones = entries.map((e) => e.skinTone);
    const share = (pred) => {
      const tw = entries.reduce((s, e) => s + e.weight, 0);
      return r4(entries.filter(pred).reduce((s, e) => s + e.weight, 0) / tw);
    };
    const summary = {
      id: pid,
      entries: entries.length,
      heads: Object.keys(heads).length,
      colorways: cwIds.length,
      skinTones: [Math.min(...tones), Math.max(...tones)],
      ancestry: Object.fromEntries([...new Set(Object.values(heads).map((h) => h.ancestry))].map((a) => [a, Object.keys(heads).filter((h) => heads[h].ancestry === a).length])),
      africanShareOfDraws: share((e) => heads[e.head].ancestry === 'african'),
      guarantees: manifest.guarantees.map((g) => g.id),
      pins: manifest.pins.map((p) => `${p.actor}->${p.head}`),
      manifestBytes: statSync(file).size,
    };
    summaries.push(summary);
    log(`  ${pid}: ${summary.entries} entries (${summary.heads} heads x ${summary.colorways} colourways), skin tones ${summary.skinTones.join('-')}, ancestry ${JSON.stringify(summary.ancestry)}, african share of draws ${(summary.africanShareOfDraws * 100).toFixed(1)} %, guarantees [${summary.guarantees.join(', ')}], pins [${summary.pins.join(', ')}], ${summary.manifestBytes} bytes`);
  }

  // Head library budget (every pool's heads, counted once).
  const cap = budgets.pools ?? {};
  // ART-15: a head ships once per hair variant (its glb) but its textures only once; the shared hair maps count once.
  const headIds = new Set([...library.keys()].map((k) => k.split('#')[0]));
  const texOnce = (t) => [...headIds].reduce((s, id) => { const e = [...library.entries()].find(([k]) => k.startsWith(`${id}#`))[1]; return s + e.texBytes[t] + e.headBytes; }, 0); // ART-26: own textures and the hair-free head glb once per head
  const hairLibFile = path.join(OUT, 'shared', 'hair', 'hair.json');
  const hairShared = existsSync(hairLibFile) ? readJson(hairLibFile).bytesPerTier : Object.fromEntries(TIERS.map((t) => [t, 0]));
  const totals = Object.fromEntries(TIERS.map((t) => [t, [...library.values()].reduce((s, h) => s + h.glbBytes, 0) + texOnce(t) + hairShared[t]]));
  const gpuMorph = [...new Map([...library.entries()].map(([k, h]) => [k.split('#')[0], h])).values()].reduce((s, h) => s + h.morphGpuBytes, 0); // per distinct head: variants share the morph data
  const failures = [];
  for (const t of TIERS) {
    const c = cap.maxHeadLibraryBytes?.[t];
    if (c !== undefined && totals[t] > c) failures.push(`head library ${t} ${totals[t]} bytes > ${c}`);
  }
  if (cap.maxHeads !== undefined && headIds.size > cap.maxHeads) failures.push(`${headIds.size} heads > ${cap.maxHeads}`);
  const report = {
    pools: summaries,
    headLibrary: {
      heads: [...library.entries()].map(([id, h]) => ({ id, hair: h.hairVariant, ancestry: h.ancestry, skinTone: h.skinTone, ageYears: h.ageYears, glbBytes: h.glbBytes, bytes: h.bytes, tris: h.tris, morphGpuBytes: h.morphGpuBytes })),
      bytesPerTier: totals,
      caps: cap.maxHeadLibraryBytes ?? null,
      morphGpuBytesAllLoaded: gpuMorph,
    },
    ok: failures.length === 0,
    failures,
  };
  const reportFile = path.join(OUT, 'pools', 'pools.budget.json');
  writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`);
  outputs[rel(reportFile)] = reportFile;
  log(`  head library: ${headIds.size} heads in ${library.size} glbs (hair variants), ${TIERS.map((t) => `${t} ${(totals[t] / 1e6).toFixed(2)} MB`).join(', ')} (caps ${TIERS.map((t) => cap.maxHeadLibraryBytes?.[t] ? (cap.maxHeadLibraryBytes[t] / 1e6).toFixed(1) : '-').join(' / ')} MB); GPU morph textures if all loaded ${(gpuMorph / 1048576).toFixed(1)} MB`);
  if (failures.length) {
    for (const f of failures) log(`  OVER BUDGET: ${f}`);
    throw new Error(`${failures.length} pool budget failure(s)`);
  }
  return outputs;
}

try {
  const outputs = main();
  const stepKey = process.env.PIPELINE_STEP_KEY;
  const stepHash = process.env.PIPELINE_INPUTS_HASH;
  if (stepKey && stepHash) {
    const described = {};
    for (const [k, f] of Object.entries(outputs)) described[k] = await describeOutput(f);
    markDone(stepKey, stepHash, { outputs: described });
  }
  log(`${STEP}: OK`);
} catch (err) {
  console.error(`[pipeline] ${STEP} FAILED: ${err.stack || err}`);
  process.exit(1);
}
