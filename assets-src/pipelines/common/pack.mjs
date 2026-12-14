// Pack assembly library for 80_pack.mjs (ART-14). Pure file-system work with injectable roots, so a
// unit test can run it on a scratch folder. No state-file access here (the CLI does that).
//
// A pack is `public/packs/<id>/<hash>/` with `manifest.json` in E-13's format (src/core/assets/pack-format.ts:
// validateManifest, summarizePack, checkPackBudgets, packHashInput are imported from there, never copied).
// Hash: first 12 hex digits of SHA-256 over packHashInput(files), where files are every file of the pack
// (blob-tier files included) with the SHA-256 of its bytes. When the pack has blobTiers a pseudo file
// `#blobTiers` (the tier list) joins the hash input, so moving a tier between git and Blob changes the
// folder name and a service worker never serves a stale manifest.
//
// Blob-bound tier files are written to `<blobRoot>/<id>/<hash>/<path>` (outside public/), listed in the
// manifest and in `blobTiers`; the loader serves them from the storage origin and falls back to the static
// 512 tier when it is off (ADR 0010 section 3).
import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PACK_BUDGETS,
  PACK_FORMAT,
  PACK_MANIFEST,
  TIER_IDS,
  assetKey,
  checkPackBudgets,
  downloadBytes,
  isTierId,
  packHashInput,
  packKind,
  storedBytes,
  summarizePack,
  tierOfPath,
  validateManifest,
} from '../../../src/core/assets/pack-format.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(HERE, '..', '..', '..');
export const DEFAULT_ROOTS = {
  out: path.join(REPO_ROOT, 'assets-src', 'out'),
  publicPacks: path.join(REPO_ROOT, 'public', 'packs'),
  blobPacks: path.join(REPO_ROOT, 'assets-src', 'blob-packs'),
  work: path.join(REPO_ROOT, 'assets-src', 'work'),
};
export const SPEC_FILE = path.join(HERE, '..', 'specs', 'packs.json');

const MB = 1_000_000;
export const mb = (bytes) => `${(bytes / MB).toFixed(2)} MB`;
export const sha256 = (data) => createHash('sha256').update(data).digest('hex');

/** Runtime file types a pack may hold. Raw art (png, exr, blend, fbx, wav) never goes in. */
const ALLOWED_EXT = new Set(['.glb', '.ktx2', '.json']);
/** glTF extensions the runtime loaders handle. */
const ALLOWED_GLTF_EXT = new Set([
  'EXT_meshopt_compression',
  'KHR_mesh_quantization',
  'KHR_texture_basisu',
  'KHR_materials_sheen',
  'KHR_materials_emissive_strength',
  'KHR_texture_transform',
  'KHR_materials_clearcoat',
]);
/** Wording that must never ship in a pack file (AGENTS.md: no AI tells). */
const FORBIDDEN = [
  [/\bclaude\b/i, 'Claude'],
  [/\banthropic\b/i, 'Anthropic'],
  [/open\s?game/i, 'OpenGame'],
  [/\bAI\b/, 'AI'],
  [/\b(?:LLM|chatgpt|openai)\b/i, 'language-model name'],
];

// ---------- spec ----------

export function readSpec(file = SPEC_FILE) {
  const spec = JSON.parse(readFileSync(file, 'utf8'));
  if (spec.version !== 1 || typeof spec.packs !== 'object') throw new Error(`${file}: bad pack spec`);
  const defaults = spec.defaults ?? {};
  const packs = {};
  for (const [id, p] of Object.entries(spec.packs)) {
    if (!/^[A-Za-z0-9._-]+$/.test(id)) throw new Error(`pack id ${id}: bad characters`);
    const blobTiers = p.blobTiers ?? defaults.blobTiers ?? [];
    if (!Array.isArray(blobTiers) || !blobTiers.every(isTierId))
      throw new Error(`${id}: blobTiers must list 512, 1k or 2k`);
    if (blobTiers.includes('512')) throw new Error(`${id}: the 512 tier is the Low fallback and stays in git`);
    packs[id] = {
      id,
      enabled: p.enabled !== false,
      label: p.label ?? '',
      pools: p.pools ?? [],
      assets: p.assets ?? [],
      files: p.files ?? [],
      // ART-26: pack ids whose files this pack's glbs may point into (asset keys held by a required pack are left out of this pack)
      requires: p.requires ?? [],
      blobTiers: TIER_IDS.filter((t) => blobTiers.includes(t)),
    };
  }
  return { packs };
}

// ---------- planning: which source files make the pack ----------

function walk(dir, base = dir) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(full, base));
    else if (e.isFile()) out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out.sort();
}

/** True for pipeline output the game reads (glb, ktx2, json) and not previews, check sheets or reports. */
export function isRuntimeFile(rel) {
  if (!ALLOWED_EXT.has(path.extname(rel))) return false;
  const segs = rel.split('/');
  if (segs.some((s) => s === 'preview' || s === 'three' || s.startsWith('before_'))) return false;
  const name = segs[segs.length - 1];
  if (name.endsWith('.budget.json') || name === 'check.json') return false;
  if (segs.length >= 2 && segs[segs.length - 2] === 'tex' && name === 'manifest.json') return false;
  return true;
}

/** The JSON chunk of a glb as an object plus its raw text. */
export function readGlbJson(bytes) {
  if (bytes.length < 20 || bytes.readUInt32LE(0) !== 0x46546c67) throw new Error('not a glb');
  const len = bytes.readUInt32LE(12);
  if (bytes.readUInt32LE(16) !== 0x4e4f534a) throw new Error('first glb chunk is not JSON');
  const text = bytes.subarray(20, 20 + len).toString('utf8');
  return { json: JSON.parse(text), text };
}

/** Pack-relative paths a glb points at (images and external buffers), resolved against the glb's folder. */
export function glbReferences(glbPath, json) {
  const refs = [];
  const add = (uri, what) => {
    if (typeof uri !== 'string' || uri.startsWith('data:')) return;
    const target = path.posix.normalize(path.posix.join(path.posix.dirname(glbPath), decodeURIComponent(uri)));
    if (target.startsWith('..') || path.posix.isAbsolute(target))
      throw new Error(`${glbPath}: ${what} ${uri} leaves the pack`);
    refs.push(target);
  };
  for (const im of json.images ?? []) add(im.uri, 'image');
  for (const b of json.buffers ?? []) add(b.uri, 'buffer');
  return refs;
}

/** All three tier twins of a path inside a tex/<tier>/ folder (the path itself when it has none). */
function tierTwins(p) {
  const t = tierOfPath(p);
  if (!t) return [p];
  return TIER_IDS.map((x) => p.replace(`/tex/${t}/`, `/tex/${x}/`));
}

function collectGlbStrings(value, into) {
  if (typeof value === 'string') {
    if (value.endsWith('.glb') && !value.includes(' ')) into.add(value);
  } else if (value && typeof value === 'object') {
    for (const v of Object.values(value)) collectGlbStrings(v, into);
  }
}

/**
 * Source files of a pack: Map<pack path, { src, json }> (json: minified on copy). Throws on a missing
 * source. Pools pull their manifest and the glbs it names; every glb pulls the textures it references at
 * all three tiers; `assets` take whole asset-key folders.
 */
export function planPack(spec, roots = DEFAULT_ROOTS, required = new Map()) {
  // `required`: Map<asset key, Set<pack path>> of the packs this one requires (ART-26)
  const plan = new Map();
  const add = (packPath, json = false) => {
    const src = path.join(roots.out, ...packPath.split('/'));
    if (!existsSync(src) || !statSync(src).isFile())
      throw new Error(`${spec.id}: source missing: ${path.relative(REPO_ROOT, src).split(path.sep).join('/')}`);
    const had = plan.get(packPath);
    if (!had) plan.set(packPath, { src, json });
    return !had;
  };
  const queue = [];
  const addGlb = (p) => {
    if (add(p)) queue.push(p);
  };
  for (const pool of spec.pools) {
    const manifestPath = `pools/${pool}/${pool}.pool.json`;
    add(manifestPath, true);
    const glbs = new Set();
    collectGlbStrings(JSON.parse(readFileSync(plan.get(manifestPath).src, 'utf8')), glbs);
    for (const g of [...glbs].sort()) addGlb(g);
  }
  for (const key of spec.assets) {
    const dir = path.join(roots.out, ...key.split('/'));
    if (!existsSync(dir)) throw new Error(`${spec.id}: asset folder missing: ${key}`);
    for (const rel of walk(dir)) {
      const packPath = `${key}/${rel}`;
      if (!isRuntimeFile(packPath)) continue;
      const ext = path.extname(packPath);
      if (ext === '.glb') addGlb(packPath);
      else add(packPath, ext === '.json');
    }
  }
  for (const f of spec.files) {
    if (path.extname(f) === '.glb') addGlb(f);
    else add(f, path.extname(f) === '.json');
  }
  while (queue.length > 0) {
    const g = queue.shift();
    const { json } = readGlbJson(readFileSync(plan.get(g).src));
    for (const ref of glbReferences(g, json)) {
      for (const twin of tierTwins(ref)) add(twin);
    }
  }
  // ART-26: a file whose asset key a required pack holds is that pack's, not ours (it must be in that pack, or the split is incomplete)
  if (required.size > 0) {
    for (const p of [...plan.keys()]) {
      const held = required.get(assetKey(p));
      if (!held) continue;
      if (!held.has(p)) throw new Error(`${spec.id}: ${p} is needed, but the required pack that holds ${assetKey(p)} lacks it (list the whole key in that pack's assets)`);
      plan.delete(p);
    }
  }
  return plan;
}

// ---------- building and checking ----------

/** Reads the plan into entries: { path, bytes, sha256, data }. JSON files are minified. */
export function buildEntries(plan) {
  const entries = [];
  for (const [p, { src, json }] of [...plan].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    let data = readFileSync(src);
    if (json) data = Buffer.from(JSON.stringify(JSON.parse(data.toString('utf8'))), 'utf8');
    entries.push({ path: p, bytes: data.byteLength, sha256: sha256(data), data });
  }
  return entries;
}

/** Problems in a pack's entries (empty when fine). Run before anything is written. */
export function checkEntries(spec, entries, external = new Set()) {
  const problems = [];
  const names = new Map();
  const byPath = new Map(entries.map((e) => [e.path, e]));
  for (const e of entries) {
    const ext = path.extname(e.path);
    if (!ALLOWED_EXT.has(ext)) problems.push(`${e.path}: ${ext} is not a runtime type (glb, ktx2, json only)`);
    if (e.path === PACK_MANIFEST) problems.push(`${e.path}: reserved name`);
    const t = tierOfPath(e.path);
    if (t) {
      const tail = e.path.replace(`/tex/${t}/`, '/tex/*/');
      const set = names.get(tail) ?? new Set();
      set.add(t);
      names.set(tail, set);
    }
    let text = null;
    let gl = null;
    try {
      if (ext === '.json') text = e.data.toString('utf8');
      if (ext === '.glb') {
        gl = readGlbJson(e.data);
        text = gl.text;
      }
    } catch (error) {
      problems.push(`${e.path}: ${error.message}`);
      continue;
    }
    if (text !== null) {
      for (const [re, name] of FORBIDDEN) if (re.test(text)) problems.push(`${e.path}: contains "${name}"`);
    }
    if (gl) {
      for (const x of gl.json.extensionsUsed ?? []) {
        if (!ALLOWED_GLTF_EXT.has(x)) problems.push(`${e.path}: glTF extension ${x} has no loader support`);
      }
      for (const x of gl.json.extensionsRequired ?? []) {
        if (!(gl.json.extensionsUsed ?? []).includes(x)) problems.push(`${e.path}: requires ${x} without using it`);
      }
      try {
        for (const ref of glbReferences(e.path, gl.json)) {
          if (!byPath.has(ref) && !external.has(ref)) problems.push(`${e.path}: points at ${ref}, which is not in the pack`);
        }
      } catch (error) {
        problems.push(error.message);
      }
    }
  }
  // Every texture exists at every tier (the loader swaps the folder, and 512 is the Low fallback).
  for (const [tail, tiers] of names) {
    for (const t of TIER_IDS) if (!tiers.has(t)) problems.push(`${tail}: missing at tier ${t}`);
  }
  for (const t of spec.blobTiers) {
    if (!entries.some((e) => tierOfPath(e.path) === t)) problems.push(`blobTiers lists ${t}, but the pack has no ${t} files`);
  }
  if (entries.length === 0) problems.push('pack has no files');
  return problems;
}

/** Manifest object, its text and the content hash. */
export function makeManifest(spec, entries) {
  const hashFiles = entries.map(({ path: p, sha256: s }) => ({ path: p, sha256: s }));
  if (spec.blobTiers.length > 0) hashFiles.push({ path: '#blobTiers', sha256: sha256(spec.blobTiers.join(',')) });
  if ((spec.requires ?? []).length > 0) hashFiles.push({ path: '#requires', sha256: sha256([...spec.requires].sort().join(',')) });
  const hash = sha256(packHashInput(hashFiles)).slice(0, 12);
  const manifest = {
    format: PACK_FORMAT,
    id: spec.id,
    hash,
    files: entries.map(({ path: p, bytes }) => ({ path: p, bytes })),
  };
  if (spec.blobTiers.length > 0) manifest.blobTiers = [...spec.blobTiers];
  if ((spec.requires ?? []).length > 0) manifest.requires = [...spec.requires].sort();
  const problems = validateManifest(manifest);
  if (problems.length > 0) throw new Error(`${spec.id}: manifest invalid: ${problems.join('; ')}`);
  return { manifest, text: `${JSON.stringify(manifest)}\n`, hash };
}

/** Index summary and largest static file of a built pack. */
export function describeBuilt(spec, built) {
  const summary = summarizePack(built.manifest, Buffer.byteLength(built.text));
  let largest = { path: '', bytes: 0 };
  for (const f of built.manifest.files) {
    const t = tierOfPath(f.path);
    if (t && spec.blobTiers.includes(t)) continue;
    if (f.bytes > largest.bytes) largest = { path: f.path, bytes: f.bytes };
  }
  return { summary, largest };
}

// ---------- the pack folders on disk ----------

function hashDirs(root, id) {
  const dir = path.join(root, id);
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name);
}

/** Packs in public/packs, read the way vite.config.ts reads them (a manifest per pack, files checked by size). */
export function readPublicPacks(publicPacks = DEFAULT_ROOTS.publicPacks) {
  const out = { packs: [], summaries: [], largest: {}, problems: [] };
  if (!existsSync(publicPacks)) return out;
  for (const e of readdirSync(publicPacks, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    const hashes = hashDirs(publicPacks, e.name);
    if (hashes.length !== 1) {
      out.problems.push(`${e.name}: ${hashes.length} hash folders (want exactly one)`);
      continue;
    }
    const dir = path.join(publicPacks, e.name, hashes[0]);
    let text;
    let manifest;
    try {
      text = readFileSync(path.join(dir, PACK_MANIFEST), 'utf8');
      manifest = JSON.parse(text);
    } catch (error) {
      out.problems.push(`${e.name}: unreadable manifest (${error.message})`);
      continue;
    }
    const bad = validateManifest(manifest);
    if (manifest.id !== e.name || manifest.hash !== hashes[0]) bad.push(`manifest says ${manifest.id}/${manifest.hash}`);
    const blob = new Set(manifest.blobTiers ?? []);
    let largest = { path: '', bytes: 0 };
    for (const f of bad.length === 0 ? manifest.files : []) {
      const t = tierOfPath(f.path);
      if (t && blob.has(t)) continue;
      const file = path.join(dir, ...f.path.split('/'));
      const st = existsSync(file) ? statSync(file) : null;
      if (!st?.isFile()) bad.push(`${f.path} missing`);
      else if (st.size !== f.bytes) bad.push(`${f.path} is ${st.size} bytes, manifest says ${f.bytes}`);
      else if (st.size > largest.bytes) largest = { path: f.path, bytes: st.size };
    }
    if (bad.length > 0) {
      out.problems.push(...bad.map((b) => `${e.name}: ${b}`));
      continue;
    }
    out.packs.push({ id: e.name, hash: hashes[0], dir, manifest });
    out.summaries.push(summarizePack(manifest, Buffer.byteLength(text)));
    out.largest[e.name] = largest;
  }
  return out;
}

/**
 * Budget check over the packs on disk, with the pack being built swapped in for its old version, plus the
 * Blob cap and the "no key in two packs" rule. Returns { problems, totals, summaries, largest }.
 */
export function budgetFor({ roots = DEFAULT_ROOTS, replace = [] } = {}) {
  const swaps = Array.isArray(replace) ? replace : [replace];
  const swapIds = new Set(swaps.map((r) => r.summary.id));
  const disk = readPublicPacks(roots.publicPacks);
  const summaries = disk.summaries.filter((s) => !swapIds.has(s.id));
  const largest = { ...disk.largest };
  for (const r of swaps) {
    summaries.push(r.summary);
    largest[r.summary.id] = r.largest;
  }
  summaries.sort((a, b) => (a.id < b.id ? -1 : 1));
  const report = checkPackBudgets(summaries, largest);
  const problems = [...disk.problems.filter((p) => ![...swapIds].some((id) => p.startsWith(`${id}:`))), ...report.problems];
  const owner = new Map();
  for (const s of summaries) {
    for (const key of s.provides) {
      if (owner.has(key) && owner.get(key) !== s.id) problems.push(`asset key ${key} is in packs ${owner.get(key)} and ${s.id}`);
      owner.set(key, s.id);
    }
  }
  const blobStored = summaries.reduce(
    (n, s) => n + s.blobTiers.reduce((m, t) => m + s.tierBytes[t], 0),
    0,
  );
  const BLOB_CAP = 700 * MB;
  if (blobStored > BLOB_CAP) problems.push(`Blob holds ${mb(blobStored)}, over the ${mb(BLOB_CAP)} cap (ADR 0007)`);
  const gitStored = report.totals.stored - blobStored;
  return { problems, totals: { ...report.totals, blob: blobStored, git: gitStored }, summaries, largest };
}

/** Text size report: per pack, per tier, against the ceilings and the campaign totals. */
export function formatReport({ summaries, totals }) {
  const lines = [];
  const pad = (s, n) => String(s).padEnd(n);
  const num = (s, n) => String(s).padStart(n);
  lines.push('Pack size report (decimal MB; caps per ADR 0010, packs checked against their kind)');
  lines.push(
    `${pad('pack', 18)}${pad('kind', 9)}${num('files', 6)}${num('base', 9)}${num('512', 9)}${num('1k', 9)}${num('2k', 9)}${num('Low dl', 9)}${num('cap', 8)}${num('High dl', 9)}${num('cap', 8)}  blob tiers  git MB`,
  );
  for (const s of summaries) {
    const cap = PACK_BUDGETS.ceilings[s.kind];
    const blobBytes = s.blobTiers.reduce((n, t) => n + s.tierBytes[t], 0);
    const git = storedBytes(s) - blobBytes;
    lines.push(
      `${pad(s.id, 18)}${pad(s.kind, 9)}${num(s.fileCount, 6)}${num((s.baseBytes / MB).toFixed(2), 9)}${num((s.tierBytes['512'] / MB).toFixed(2), 9)}${num((s.tierBytes['1k'] / MB).toFixed(2), 9)}${num((s.tierBytes['2k'] / MB).toFixed(2), 9)}${num((downloadBytes(s, '512') / MB).toFixed(2), 9)}${num((cap.low / MB).toFixed(0), 8)}${num((downloadBytes(s, '2k') / MB).toFixed(2), 9)}${num((cap.high / MB).toFixed(0), 8)}  ${pad(s.blobTiers.join(',') || '-', 10)}  ${(git / MB).toFixed(2)}`,
    );
  }
  lines.push('');
  const row = (label, value, cap, note = '') =>
    lines.push(`${pad(label, 40)}${num((value / MB).toFixed(2), 9)} MB of ${num((cap / MB).toFixed(0), 4)} MB (${((value / cap) * 100).toFixed(1)} %)${note}`);
  row('campaign stored, all tiers (git + Blob)', totals.stored, PACK_BUDGETS.totalStored, '  [binding total]');
  row('a Low playthrough downloads', totals.low, PACK_BUDGETS.lowPlaythrough);
  row('a High playthrough downloads', totals.high, PACK_BUDGETS.highPlaythrough);
  row('static in git (Low-tier packs)', totals.git, 250 * MB, '  [DEPLOY.md planning figure]');
  row('on Vercel Blob (marked tiers, staged)', totals.blob, 700 * MB, '  [ADR 0007 Blob cap]');
  lines.push(`(counts only the ${summaries.length} pack(s) built so far; the campaign plan is 1 common + about ${PACK_BUDGETS.counts.location} location sets + about ${PACK_BUDGETS.counts.mission} mission packs)`);
  return lines.join('\n');
}

// ---------- writing ----------

function removeDir(dir) {
  rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}

function moveDir(from, to) {
  mkdirSync(path.dirname(to), { recursive: true });
  try {
    renameSync(from, to);
  } catch {
    cpSync(from, to, { recursive: true });
    removeDir(from);
  }
}

function writeEntry(root, e) {
  const file = path.join(root, ...e.path.split('/'));
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, e.data);
}

/**
 * Writes a pack: static files and the manifest to public/packs/<id>/<hash>/, blob-tier files to
 * <blobPacks>/<id>/<hash>/ (staged for upload, never under public/). Built in a work folder and moved
 * into place, so an interrupted run leaves no half pack; other hash folders of the same id are removed.
 */
export function writePack(spec, built, entries, roots = DEFAULT_ROOTS) {
  const { id } = spec;
  const stage = path.join(roots.work, `pack-${id}`);
  removeDir(stage);
  const staticDir = path.join(stage, 'static');
  const blobDir = path.join(stage, 'blob');
  for (const e of entries) {
    const t = tierOfPath(e.path);
    writeEntry(t && spec.blobTiers.includes(t) ? blobDir : staticDir, e);
  }
  mkdirSync(staticDir, { recursive: true });
  writeFileSync(path.join(staticDir, PACK_MANIFEST), built.text);
  const finalStatic = path.join(roots.publicPacks, id, built.hash);
  const finalBlob = path.join(roots.blobPacks, id, built.hash);
  removeDir(finalStatic);
  removeDir(finalBlob);
  moveDir(staticDir, finalStatic);
  if (existsSync(blobDir)) moveDir(blobDir, finalBlob);
  removeDir(stage);
  for (const root of [roots.publicPacks, roots.blobPacks]) {
    for (const h of hashDirs(root, id)) if (h !== built.hash) removeDir(path.join(root, id, h));
  }
}

/** True when the pack on disk is already exactly this build: manifest equal, every file present at its size. */
export function isCurrent(spec, built, roots = DEFAULT_ROOTS) {
  const dir = path.join(roots.publicPacks, spec.id, built.hash);
  const mf = path.join(dir, PACK_MANIFEST);
  if (!existsSync(mf) || readFileSync(mf, 'utf8') !== built.text) return false;
  if (hashDirs(roots.publicPacks, spec.id).length !== 1) return false;
  const blobDirs = hashDirs(roots.blobPacks, spec.id);
  if (spec.blobTiers.length > 0 ? blobDirs.length !== 1 || blobDirs[0] !== built.hash : blobDirs.length !== 0) return false;
  for (const f of built.manifest.files) {
    const t = tierOfPath(f.path);
    const root = t && spec.blobTiers.includes(t) ? path.join(roots.blobPacks, spec.id, built.hash) : dir;
    const file = path.join(root, ...f.path.split('/'));
    if (!existsSync(file) || statSync(file).size !== f.bytes) return false;
  }
  return true;
}

/**
 * Full integrity check of a pack folder: re-reads every file (static and staged blob tier), recomputes the
 * content hash and compares it with the folder name. Returns problems.
 */
export function verifyPackOnDisk(pack, roots = DEFAULT_ROOTS) {
  const problems = [];
  const m = pack.manifest;
  const blob = new Set(m.blobTiers ?? []);
  const hashFiles = [];
  const blobRoot = path.join(roots.blobPacks, m.id, m.hash);
  const rawNames = [];
  for (const f of m.files) {
    const t = tierOfPath(f.path);
    const root = t && blob.has(t) ? blobRoot : pack.dir;
    const file = path.join(root, ...f.path.split('/'));
    if (!existsSync(file)) {
      problems.push(`${m.id}: ${f.path} missing${t && blob.has(t) ? ' (blob staging)' : ''}`);
      continue;
    }
    const data = readFileSync(file);
    if (data.byteLength !== f.bytes) problems.push(`${m.id}: ${f.path} is ${data.byteLength} bytes, manifest says ${f.bytes}`);
    hashFiles.push({ path: f.path, sha256: sha256(data) });
    if (/\.(png|exr|blend|fbx|wav)$/i.test(f.path)) rawNames.push(f.path);
  }
  for (const r of rawNames) problems.push(`${m.id}: ${r} is raw art`);
  // Nothing may sit in the pack folder that the manifest does not list.
  const listed = new Set(m.files.map((f) => f.path));
  for (const rel of walk(pack.dir)) {
    if (rel !== PACK_MANIFEST && !listed.has(rel)) problems.push(`${m.id}: ${rel} is on disk but not in the manifest`);
  }
  if (problems.length === 0) {
    if (blob.size > 0) hashFiles.push({ path: '#blobTiers', sha256: sha256([...blob].join(',')) });
    if ((m.requires ?? []).length > 0) hashFiles.push({ path: '#requires', sha256: sha256([...m.requires].sort().join(',')) });
    const hash = sha256(packHashInput(hashFiles)).slice(0, 12);
    if (hash !== m.hash) problems.push(`${m.id}: content hash is ${hash}, folder says ${m.hash}`);
  }
  return problems;
}

export { assetKey, packKind };

/**
 * ART-26: plans a pack together with the packs it requires. Returns { plan, external }: `plan` is this pack's files with the required packs' asset keys
 * left out, `external` is every path the required packs hold (a glb here may point at them). Required packs are planned first, recursively.
 */
export function planWithRequires(specs, id, roots = DEFAULT_ROOTS, seen = new Set()) {
  const spec = specs[id];
  if (!spec) throw new Error(`no pack ${id} in specs/packs.json`);
  if (seen.has(id)) throw new Error(`${id}: requires cycle`);
  const required = new Map();
  const external = new Set();
  for (const r of spec.requires ?? []) {
    const sub = planWithRequires(specs, r, roots, new Set([...seen, id]));
    for (const p of [...sub.plan.keys(), ...sub.external]) {
      external.add(p);
      const k = assetKey(p);
      if (!required.has(k)) required.set(k, new Set());
      required.get(k).add(p);
    }
  }
  return { plan: planPack(spec, roots, required), external };
}
