// Shared pipeline state for Node steps. Python steps use common/state.py with the same schema.
//
// State file: assets-src/.pipeline-state.json (gitignored, machine-local).
// Schema v1:
// {
//   "version": 1,
//   "updatedAt": ISO,
//   "tools": { name: version },                // last preflight
//   "steps": {
//     "<step>[:<item>]": {
//       "status": "running" | "done" | "failed",
//       "inputsHash": "sha256:...",
//       "outputs": { "<repo-relative path>": { "sha256": "...", "size": n, "mtimeMs": n } },
//       "manifests": [ { "manifest": "<repo-relative>", "root": "<abs dir>", "files": n, "bytes": n } ],
//       "info": { ... free-form ... },
//       "startedAt": ISO, "finishedAt": ISO, "error": "..."
//     }
//   }
// }
// Writes are read-modify-write of one key, then an atomic temp-file + rename, so an
// interrupted run never leaves a half-written state file.

import { createHash } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { mkdirSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const PIPELINES_DIR = path.resolve(HERE, '..');
export const ASSETS_SRC = path.resolve(PIPELINES_DIR, '..');
export const REPO_ROOT = path.resolve(ASSETS_SRC, '..');
export const STATE_PATH = path.join(ASSETS_SRC, '.pipeline-state.json');
export const LOCK_PATH = path.join(ASSETS_SRC, '.pipeline-state.lock');
export const RAW_DIR = path.join(ASSETS_SRC, 'raw');
export const LOGS_DIR = path.join(ASSETS_SRC, 'logs');
export const SPECS_DIR = path.join(PIPELINES_DIR, 'specs');

export const STATE_VERSION = 1;

export function rel(p) {
  return path.relative(REPO_ROOT, path.resolve(p)).split(path.sep).join('/');
}

export function abs(repoRelative) {
  return path.resolve(REPO_ROOT, repoRelative);
}

export function nowIso() {
  return new Date().toISOString();
}

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

export function loadState() {
  if (!existsSync(STATE_PATH)) return { version: STATE_VERSION, updatedAt: null, tools: {}, steps: {} };
  const data = JSON.parse(readFileSync(STATE_PATH, 'utf8'));
  if (data.version !== STATE_VERSION) {
    throw new Error(`State file version ${data.version} != ${STATE_VERSION}: ${STATE_PATH}`);
  }
  data.steps ??= {};
  data.tools ??= {};
  return data;
}

function writeAtomic(file, text) {
  mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, text, 'utf8');
  // Windows can briefly hold the target open (antivirus, indexer); a few short retries.
  for (let attempt = 0; ; attempt++) {
    try {
      renameSync(tmp, file);
      return;
    } catch (err) {
      if (attempt >= 5 || !['EPERM', 'EBUSY', 'EACCES'].includes(err.code)) {
        try {
          unlinkSync(tmp);
        } catch {
          /* ignore */
        }
        throw err;
      }
      sleepSync(100 * (attempt + 1));
    }
  }
}

/** Read the latest state, let `fn` mutate it, write it back atomically. Returns the new state. */
export function updateState(fn) {
  const state = loadState();
  fn(state);
  state.updatedAt = nowIso();
  writeAtomic(STATE_PATH, `${JSON.stringify(state, null, 2)}\n`);
  return state;
}

export function getEntry(key) {
  return loadState().steps[key] ?? null;
}

export function setEntry(key, patch) {
  return updateState((s) => {
    s.steps[key] = { ...(s.steps[key] ?? {}), ...patch };
  });
}

export function markRunning(key, inputsHash) {
  setEntry(key, { status: 'running', inputsHash, startedAt: nowIso(), finishedAt: null, error: null });
}

export function markDone(key, inputsHash, { outputs = {}, manifests = [], info = {} } = {}) {
  setEntry(key, { status: 'done', inputsHash, outputs, manifests, info, finishedAt: nowIso(), error: null });
}

export function markFailed(key, error) {
  setEntry(key, { status: 'failed', error: String(error).slice(0, 2000), finishedAt: nowIso() });
}

// ---------- hashing ----------

export function sha256File(file) {
  return new Promise((resolve, reject) => {
    const h = createHash('sha256');
    createReadStream(file)
      .on('data', (d) => h.update(d))
      .on('error', reject)
      .on('end', () => resolve(h.digest('hex')));
  });
}

export function sha256Text(text) {
  return createHash('sha256').update(text).digest('hex');
}

/**
 * Hash a list of files (by content) plus a flat params object (primitive values only) into one
 * "sha256:..." string. Same algorithm as state.py inputs_hash().
 */
export async function inputsHash(files, params = {}) {
  const parts = [];
  const sorted = [...files].sort((a, b) => (rel(a) < rel(b) ? -1 : rel(a) > rel(b) ? 1 : 0));
  for (const f of sorted) {
    if (!existsSync(f)) {
      parts.push(`${rel(f)}=missing`);
      continue;
    }
    parts.push(`${rel(f)}=${await sha256File(f)}`);
  }
  parts.push(`params=${JSON.stringify(params, Object.keys(params).sort())}`);
  return `sha256:${sha256Text(parts.join('\n'))}`;
}

/** Record an output file: sha256 + size + mtime (mtime/size allow a cheap re-check later). */
export async function describeOutput(file) {
  const st = statSync(file);
  return { sha256: await sha256File(file), size: st.size, mtimeMs: Math.round(st.mtimeMs) };
}

/** True if the output still matches. Cheap path: size+mtime; falls back to a full hash. */
export async function outputMatches(repoRelative, desc) {
  const file = abs(repoRelative);
  if (!existsSync(file)) return false;
  const st = statSync(file);
  if (st.size !== desc.size) return false;
  if (Math.round(st.mtimeMs) === desc.mtimeMs) return true;
  return (await sha256File(file)) === desc.sha256;
}

/** Count and sum the files a manifest lists under its root (detects deleted installs). */
export function manifestFingerprint(manifestRepoRelative, root) {
  const file = abs(manifestRepoRelative);
  if (!existsSync(file)) return null;
  const list = JSON.parse(readFileSync(file, 'utf8')).files ?? [];
  let files = 0;
  let bytes = 0;
  for (const relPath of list) {
    const p = path.join(root, relPath);
    if (!existsSync(p)) continue;
    files += 1;
    bytes += statSync(p).size;
  }
  return { files, bytes };
}

/** A step entry is reusable if it is done, its inputs match, and every output still checks out. */
export async function entryIsFresh(entry, expectedInputsHash) {
  if (!entry || entry.status !== 'done' || entry.inputsHash !== expectedInputsHash) return false;
  for (const [p, desc] of Object.entries(entry.outputs ?? {})) {
    if (!(await outputMatches(p, desc))) return false;
  }
  for (const m of entry.manifests ?? []) {
    const fp = manifestFingerprint(m.manifest, m.root);
    if (!fp || fp.files !== m.files || fp.bytes !== m.bytes) return false;
  }
  return true;
}

// ---------- run lock (one run.mjs at a time) ----------

function pidAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === 'EPERM';
  }
}

export function acquireLock() {
  mkdirSync(path.dirname(LOCK_PATH), { recursive: true });
  if (existsSync(LOCK_PATH)) {
    let stale = true;
    try {
      const lock = JSON.parse(readFileSync(LOCK_PATH, 'utf8'));
      stale = !pidAlive(lock.pid);
    } catch {
      stale = true;
    }
    if (!stale) throw new Error(`Another pipeline run holds ${rel(LOCK_PATH)}. Wait for it to finish.`);
    unlinkSync(LOCK_PATH);
  }
  writeFileSync(LOCK_PATH, JSON.stringify({ pid: process.pid, startedAt: nowIso() }), { flag: 'wx' });
  return () => {
    try {
      unlinkSync(LOCK_PATH);
    } catch {
      /* already gone */
    }
  };
}

export function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

export function log(msg) {
  process.stdout.write(`[pipeline] ${msg}\n`);
}
