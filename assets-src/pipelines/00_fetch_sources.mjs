// 00_fetch_sources.mjs: download third-party source files listed in specs/sources.json into
// assets-src/raw/. Idempotent and resumable:
//  - one state entry per source ("00_fetch_sources:<id>"); a verified file is never re-downloaded
//  - downloads go to <file>.part and resume with an HTTP Range request (same URL only)
//  - a pinned sha256 in sources.json must match; without a pin the hash is recorded (trust on
//    first use) and printed so it can be pinned
//  - zip files must have a local-file header and an end-of-central-directory record
//  - sources with an "itch" block ({ page, file }) are free itch.io downloads that need no
//    account: the signed, short-lived file URL is resolved at fetch time (csrf token from the
//    page -> download_url -> download page -> upload id -> POST /file/<id>, as itch's own page does), then downloaded as usual
// Also writes assets-src/credits-pending.json (CREDITS rows to add once an asset ships).
//
// Usage: node assets-src/pipelines/00_fetch_sources.mjs [--only <id>] [--force]

import { createWriteStream, existsSync, openSync, readSync, closeSync, statSync } from 'node:fs';
import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import {
  ASSETS_SRC,
  RAW_DIR,
  SPECS_DIR,
  describeOutput,
  entryIsFresh,
  getEntry,
  log,
  markDone,
  markFailed,
  markRunning,
  readJson,
  rel,
  sha256File,
  sha256Text,
} from './common/state.mjs';

const STEP = '00_fetch_sources';
const USER_AGENT = 'asset-fetch/1.0';
const IDLE_TIMEOUT_MS = 60_000;

function parseArgs(argv) {
  const out = { only: null, force: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--only') out.only = argv[++i];
    else if (argv[i] === '--force') out.force = true;
  }
  return out;
}

// The pinned sha256 is not part of the item hash: fetchSource compares it with the recorded
// hash separately, so pinning a hash that already matches does not force a re-check.
function itemHash(src) {
  const { id, file, urls, itch } = src;
  return `sha256:${sha256Text(JSON.stringify({ id, file, urls, itch }))}`;
}

// ---------- itch.io free downloads (no account; "No thanks, just take me to the downloads") ----------

const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)';

class CookieJar {
  constructor() {
    this.map = new Map();
  }
  take(res) {
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      if (i > 0) this.map.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
    }
  }
  header() {
    return [...this.map].map(([k, v]) => `${k}=${v}`).join('; ');
  }
}

async function itchFetch(jar, url, init = {}) {
  const res = await fetch(url, {
    ...init,
    redirect: 'follow',
    headers: { 'User-Agent': BROWSER_UA, Cookie: jar.header(), ...(init.headers ?? {}) },
  });
  jar.take(res);
  if (!res.ok) throw new Error(`itch: HTTP ${res.status} for ${url}`);
  return res;
}

function csrfOf(html) {
  const m = /name="csrf_token" value="([^"]+)"/.exec(html);
  if (!m) throw new Error('itch: no csrf_token on page');
  return m[1];
}

async function resolveItchUrl(itch) {
  const jar = new CookieJar();
  const page = itch.page.replace(/\/$/, '');
  const pageHtml = await (await itchFetch(jar, page)).text();
  const form = new URLSearchParams({ csrf_token: csrfOf(pageHtml) });
  const dl = await (await itchFetch(jar, `${page}/download_url`, { method: 'POST', body: form })).json();
  if (!dl.url) throw new Error(`itch: download_url gave ${JSON.stringify(dl)}`);
  const dlHtml = await (await itchFetch(jar, dl.url)).text();
  // Each upload row: data-upload_id="<n>" ... title="<file name>"
  const rows = [...dlHtml.matchAll(/data-upload_id="(\d+)"[\s\S]*?title="([^"]+)"/g)].map((m) => ({ id: m[1], name: m[2] }));
  const row = rows.find((r) => r.name === itch.file);
  if (!row) throw new Error(`itch: "${itch.file}" not offered for free (offered: ${rows.map((r) => r.name).join(', ') || 'none'})`);
  const fileForm = new URLSearchParams({ csrf_token: csrfOf(dlHtml) });
  const fileRes = await (
    await itchFetch(jar, `${page}/file/${row.id}?source=game_download`, { method: 'POST', body: fileForm })
  ).json();
  if (!fileRes.url) throw new Error(`itch: file endpoint gave ${JSON.stringify(fileRes)}`);
  return fileRes.url;
}

async function sourceUrls(src) {
  const urls = [...(src.urls ?? [])];
  if (src.itch) {
    try {
      urls.unshift(await resolveItchUrl(src.itch));
    } catch (err) {
      log(`  itch resolve failed: ${err.message}`);
    }
  }
  return urls;
}

function checkZip(file) {
  const size = statSync(file).size;
  if (size < 22) return 'file too small to be a zip';
  const fd = openSync(file, 'r');
  try {
    const head = Buffer.alloc(4);
    readSync(fd, head, 0, 4, 0);
    if (head.readUInt32LE(0) !== 0x04034b50) return 'missing zip local-file header (got HTML?)';
    const tailLen = Math.min(size, 65_557);
    const tail = Buffer.alloc(tailLen);
    readSync(fd, tail, 0, tailLen, size - tailLen);
    for (let i = tailLen - 22; i >= 0; i--) {
      if (tail.readUInt32LE(i) === 0x06054b50) return null;
    }
    return 'missing end-of-central-directory record (truncated download?)';
  } finally {
    closeSync(fd);
  }
}

function fmtMB(bytes) {
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

async function downloadOne(url, dest) {
  const part = `${dest}.part`;
  const sidecar = `${dest}.part.json`;
  mkdirSync(path.dirname(dest), { recursive: true });

  let start = 0;
  if (existsSync(part) && existsSync(sidecar)) {
    try {
      if (JSON.parse(readFileSync(sidecar, 'utf8')).url === url) start = statSync(part).size;
    } catch {
      start = 0;
    }
  }
  if (start === 0 && existsSync(part)) unlinkSync(part);
  writeFileSync(sidecar, JSON.stringify({ url }));

  const controller = new AbortController();
  let idle = setTimeout(() => controller.abort(new Error('download stalled')), IDLE_TIMEOUT_MS);
  const headers = { 'User-Agent': USER_AGENT };
  if (start > 0) headers.Range = `bytes=${start}-`;

  try {
    const res = await fetch(url, { headers, redirect: 'follow', signal: controller.signal });
    if (res.status === 200 && start > 0) start = 0; // server ignored Range: start over
    else if (res.status !== 200 && res.status !== 206) throw new Error(`HTTP ${res.status}`);
    const length = Number(res.headers.get('content-length') || 0);
    const total = length ? length + start : 0;
    if (start > 0) log(`  resuming at ${fmtMB(start)}`);

    let done = start;
    let nextReport = 0.1;
    const progress = new Transform({
      transform(chunk, _enc, cb) {
        clearTimeout(idle);
        idle = setTimeout(() => controller.abort(new Error('download stalled')), IDLE_TIMEOUT_MS);
        done += chunk.length;
        if (total && done / total >= nextReport) {
          log(`  ${Math.floor((done / total) * 100)}% (${fmtMB(done)} / ${fmtMB(total)})`);
          nextReport += 0.1;
        }
        cb(null, chunk);
      },
    });
    await pipeline(
      Readable.fromWeb(res.body),
      progress,
      createWriteStream(part, { flags: start > 0 ? 'a' : 'w' }),
    );
  } finally {
    clearTimeout(idle);
  }
  renameSync(part, dest);
  unlinkSync(sidecar);
}

async function fetchSource(src, force) {
  const key = `${STEP}:${src.id}`;
  const dest = path.join(RAW_DIR, src.file);
  const hash = itemHash(src);
  const entry = getEntry(key);

  if (!force && (await entryIsFresh(entry, hash))) {
    const recorded = Object.values(entry.outputs)[0]?.sha256;
    if (!src.sha256 || src.sha256 === recorded) {
      log(`skip  ${src.id} (verified ${rel(dest)})`);
      return { src, dest, skipped: true };
    }
  }

  // A complete file may already be on disk (for example, state was deleted): verify, don't refetch.
  if (!force && existsSync(dest) && !checkZipIfZip(dest)) {
    const sha = await sha256File(dest);
    if (!src.sha256 || src.sha256 === sha) {
      markDone(key, hash, { outputs: { [rel(dest)]: await describeOutput(dest) } });
      log(`keep  ${src.id} (existing file verified, sha256 ${sha})`);
      return { src, dest, skipped: false };
    }
  }

  markRunning(key, hash);
  let lastErr = null;
  const urls = await sourceUrls(src);
  if (!urls.length) lastErr = new Error('no URL (itch resolve failed and no mirrors)');
  for (const url of urls) {
    try {
      log(`fetch ${src.id} <- ${src.itch ? `${src.itch.page} [${src.itch.file}]` : url} (~${src.approxMB} MB)`);
      await downloadOne(url, dest);
      const zipProblem = checkZipIfZip(dest);
      if (zipProblem) throw new Error(zipProblem);
      const sha = await sha256File(dest);
      if (src.sha256 && src.sha256 !== sha) {
        unlinkSync(dest);
        throw new Error(`sha256 mismatch: expected ${src.sha256}, got ${sha}`);
      }
      if (!src.sha256) log(`  NOTE no pinned sha256; recorded ${sha} (pin it in specs/sources.json)`);
      markDone(key, hash, {
        outputs: { [rel(dest)]: await describeOutput(dest) },
        info: { url: src.itch ? src.itch.page : url, license: src.license },
      });
      log(`done  ${src.id} ${fmtMB(statSync(dest).size)}`);
      return { src, dest, skipped: false };
    } catch (err) {
      lastErr = err;
      log(`  failed from ${url}: ${err.message}`);
    }
  }
  markFailed(key, lastErr);
  throw new Error(`${src.id}: all mirrors failed (${lastErr?.message})`);
}

function checkZipIfZip(file) {
  return file.toLowerCase().endsWith('.zip') ? checkZip(file) : null;
}

function writeCreditsPending(sources, generated = []) {
  const file = path.join(ASSETS_SRC, 'credits-pending.json');
  const rows = sources.map((s) => ({
    id: s.id,
    license: s.license,
    author: s.author,
    licenseUrl: s.licenseUrl,
    row: s.credit,
    note: 'Add to CREDITS.md only when an asset built from this source ships.',
  }));
  // Project-original assets made by pipeline steps: recorded for provenance, no third-party credit.
  for (const g of generated) rows.push({ id: g.id, license: g.license, author: g.author, licenseUrl: g.licenseUrl, row: g.credit, producedBy: g.producedBy, note: g.note });
  const text = `${JSON.stringify({ generatedBy: STEP, rows }, null, 2)}\n`;
  if (!existsSync(file) || readFileSync(file, 'utf8') !== text) writeFileSync(file, text);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const spec = readJson(path.join(SPECS_DIR, 'sources.json'));
  let sources = spec.sources.filter((s) => s.enabled);
  if (args.only) sources = spec.sources.filter((s) => s.id === args.only);
  for (const s of spec.sources.filter((x) => !x.enabled && !args.only)) {
    log(`off   ${s.id} (${s.disabledReason ?? 'disabled'})`);
  }

  const results = [];
  for (const src of sources) results.push(await fetchSource(src, args.force));
  writeCreditsPending(sources, args.only ? [] : spec.generated ?? []);

  // Step-level entry, when run by run.mjs.
  const stepKey = process.env.PIPELINE_STEP_KEY;
  const stepHash = process.env.PIPELINE_INPUTS_HASH;
  if (stepKey && stepHash) {
    const outputs = {};
    for (const r of results) outputs[rel(r.dest)] = await describeOutput(r.dest);
    markDone(stepKey, stepHash, { outputs, info: { sources: results.map((r) => r.src.id) } });
  }
  const bytes = results.reduce((n, r) => n + statSync(r.dest).size, 0);
  log(`${STEP}: ${results.length} source(s), ${fmtMB(bytes)} on disk, ${results.filter((r) => r.skipped).length} skipped`);
}

main().catch((err) => {
  console.error(`[pipeline] ${STEP} FAILED: ${err.stack || err}`);
  process.exit(1);
});
