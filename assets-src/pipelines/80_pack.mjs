// 80_pack.mjs: assembles runtime packs (ART-14) from the pipeline output in assets-src/out.
//
//   node assets-src/pipelines/80_pack.mjs                       build every enabled pack in specs/packs.json
//   node assets-src/pipelines/80_pack.mjs --pack common         build one pack
//   node assets-src/pipelines/80_pack.mjs --dry-run             plan, check and size everything, write nothing
//   node assets-src/pipelines/80_pack.mjs --dry-run --include-disabled   also size packs that are switched off
//   node assets-src/pipelines/80_pack.mjs --report              size report of public/packs as it is
//   node assets-src/pipelines/80_pack.mjs --verify              re-hash every pack on disk against its folder name
//   node assets-src/pipelines/80_pack.mjs --force               rewrite even when the pack on disk is current
//
// Output: public/packs/<id>/<hash>/manifest.json plus the pack's files (E-13 format, hash = first 12 hex of
// SHA-256 over packHashInput). Tiers named in blobTiers are written to assets-src/blob-packs/<id>/<hash>/
// instead (for the user's Vercel Blob upload, DEPLOY.md section 2), listed in the manifest and kept out of
// public/. The build fails (exit 1, nothing written for the pack) when a pack is over its ADR 0010 ceiling,
// the campaign is over a total, a texture is missing at a tier, a glb points outside the pack, an asset key
// would sit in two packs, or a file carries forbidden wording.
//
// State: assets-src/.pipeline-state.json keys `80_pack:<id>` (per pack: hash, sizes, status) and `80_pack`
// (the whole run). Idempotent: an unchanged pack is recognised by its content hash and left alone; an
// interrupted run is redone from the pack's start (a pack is built in assets-src/work and moved into place).
//
// Environment packs (ART-11/ART-12): specs/packs.json has a disabled `set-05-lexington` entry that takes
// assets-src/out/env and assets-src/out/shared/env. Flip `enabled` when the kit is final; nothing else changes.
import path from 'node:path';
import {
  budgetFor,
  buildEntries,
  checkEntries,
  describeBuilt,
  formatReport,
  isCurrent,
  makeManifest,
  mb,
  planWithRequires,
  readPublicPacks,
  readSpec,
  sha256,
  verifyPackOnDisk,
  writePack,
  DEFAULT_ROOTS,
  REPO_ROOT,
} from './common/pack.mjs';
import { describeOutput, getEntry, markDone, markFailed, markRunning, nowIso, setEntry } from './common/state.mjs';

const STEP = '80_pack';
const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : null;
};
const say = (msg) => process.stdout.write(`[80_pack] ${msg}\n`);
const relRepo = (p) => path.relative(REPO_ROOT, p).split(path.sep).join('/');

function fail(msg) {
  process.stderr.write(`[80_pack] FAILED: ${msg}\n`);
  process.exitCode = 1;
}

async function main() {
  if (flag('report')) {
    const disk = readPublicPacks();
    const b = budgetFor();
    say(`public/packs: ${disk.packs.length} pack(s)`);
    process.stdout.write(`${formatReport(b)}\n`);
    for (const p of b.problems) say(`PROBLEM: ${p}`);
    if (b.problems.length > 0) process.exitCode = 1;
    return;
  }
  if (flag('verify')) {
    const disk = readPublicPacks();
    const problems = [...disk.problems];
    for (const pack of disk.packs) {
      const bad = verifyPackOnDisk(pack);
      say(`${pack.id}/${pack.hash}: ${bad.length === 0 ? 'ok (every file re-hashed, folder name matches)' : `${bad.length} problem(s)`}`);
      problems.push(...bad);
    }
    const b = budgetFor();
    problems.push(...b.problems);
    for (const p of problems) say(`PROBLEM: ${p}`);
    if (problems.length > 0) process.exitCode = 1;
    return;
  }

  const spec = readSpec(option('spec') ?? undefined);
  const wanted = option('pack');
  const dry = flag('dry-run');
  const ids = Object.keys(spec.packs).filter(
    (id) => (wanted ? id === wanted : spec.packs[id].enabled || flag('include-disabled')),
  );
  if (wanted && !spec.packs[wanted]) return fail(`no pack ${wanted} in specs/packs.json`);
  if (wanted && !spec.packs[wanted].enabled && !flag('include-disabled') && !dry)
    return fail(`pack ${wanted} is disabled in specs/packs.json (set "enabled": true, or use --dry-run --include-disabled to size it)`);
  if (ids.length === 0) return fail('no enabled packs');
  if (!dry) markRunning(STEP, `sha256:${sha256(ids.join(','))}`);

  const done = [];
  let failed = false;
  for (const id of ids) {
    const s = spec.packs[id];
    const key = `${STEP}:${id}`;
    try {
      const { plan, external } = planWithRequires(spec.packs, id);
      const entries = buildEntries(plan);
      const problems = checkEntries(s, entries, external);
      const built = makeManifest(s, entries);
      const { summary, largest } = describeBuilt(s, built);
      const budget = budgetFor({ replace: [...(dry ? done : []), { summary, largest }] });
      problems.push(...budget.problems);
      if (problems.length > 0) throw new Error(`${problems.length} problem(s):\n    ${problems.join('\n    ')}`);
      const current = !flag('force') && isCurrent(s, built);
      say(`${id}: ${entries.length} files, hash ${built.hash}, ${mb(summary.baseBytes)} shared + 512 ${mb(summary.tierBytes['512'])}, 1k ${mb(summary.tierBytes['1k'])}, 2k ${mb(summary.tierBytes['2k'])}${dry ? ' (dry run)' : current ? ' (unchanged)' : ''}`);
      if (!dry && !current) writePack(s, built, entries);
      if (!dry) {
        const manifestFile = path.join(DEFAULT_ROOTS.publicPacks, id, built.hash, 'manifest.json');
        const inputs = `sha256:${sha256(built.hash + built.text)}`;
        const prev = getEntry(key);
        markDone(key, inputs, {
          outputs: { [relRepo(manifestFile)]: await describeOutput(manifestFile) },
          info: {
            hash: built.hash,
            files: entries.length,
            baseBytes: summary.baseBytes,
            tierBytes: summary.tierBytes,
            blobTiers: summary.blobTiers,
            lowDownload: summary.baseBytes + summary.tierBytes['512'],
            highDownload: summary.baseBytes + summary.tierBytes['2k'],
            wrote: !current,
            previousHash: prev?.info?.hash ?? null,
          },
        });
      }
      done.push({ id, hash: built.hash, summary, largest, wrote: !current });
    } catch (error) {
      failed = true;
      say(`${id}: FAILED ${error.message}`);
      if (!dry) markFailed(key, error.message);
    }
  }

  const b = budgetFor({ replace: dry ? done : [] });
  process.stdout.write(`\n${formatReport(b)}\n`);
  if (b.problems.length > 0) {
    failed = true;
    for (const p of b.problems) say(`PROBLEM: ${p}`);
  }
  if (!dry) {
    if (failed) markFailed(STEP, 'one or more packs failed');
    else
      setEntry(STEP, {
        status: 'done',
        inputsHash: `sha256:${sha256(done.map((d) => d.hash).join(','))}`,
        finishedAt: nowIso(),
        error: null,
        info: { packs: Object.fromEntries(done.map((d) => [d.id, d.hash])), totals: b.totals },
      });
  }
  if (failed) process.exitCode = 1;
}

await main();
