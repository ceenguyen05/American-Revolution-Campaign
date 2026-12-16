/**
 * Low guard: runs every mission through the engine probe on the Low preset and fails (exit 1) when
 * one breaks the budget in `budget.mjs` (400 draws, 800k median triangles, 45 fps). Slow (about 40 s
 * a mission). Opt-in only: run by hand before a release, never part of `npm test` or CI. Use an idle machine: another
 * process at 99 % CPU reads as a 36 ms p95 and a few missed vsyncs.
 *
 *   npm run perf:guard -- <dist-dir> [--only a5-trenton,a2-monongahela] [--seconds 8]
 *
 * Build the dist with `ARC_DEV_PACK=0 vite build -c tools/perf/vite.all-missions.config.mjs --outDir <dist> --bypass-lock`.
 * `PW_GPU=1` in the environment gives real fps (an off-screen window); without it only draws and
 * triangles are meaningful, so the fps floor is skipped.
 */
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALL_MISSIONS, BUDGET, checkBudget } from './budget.mjs';

const argv = process.argv.slice(2);
const dist = argv[0];
const opt = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? (argv[i + 1] ?? fallback) : fallback;
};
if (!dist) {
  console.error('usage: low-guard.mjs <dist-dir> [--only id,id] [--seconds 8]');
  process.exit(2);
}
const only = opt('only', null);
const ids = only ? only.split(',') : ALL_MISSIONS;
const seconds = opt('seconds', '8');
const gpu = process.env.PW_GPU === '1';
const probe = join(dirname(fileURLToPath(import.meta.url)), 'engine-probe.mjs');

let failed = 0;
for (const id of ids) {
  const run = spawnSync(
    process.execPath,
    [probe, dist, id, '--preset', 'low', '--seconds', seconds, '--settle', '6000'],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: process.env },
  );
  let view;
  try {
    view = JSON.parse(run.stdout).view;
  } catch {
    console.log(`FAIL ${id}: the probe did not report (${(run.stderr || '').split('\n')[0]})`);
    failed++;
    continue;
  }
  const problems = checkBudget(gpu ? view : { ...view, fps: BUDGET.fpsMin });
  console.log(
    `${problems.length ? 'FAIL' : 'ok  '} ${id}  ${view.fps} fps  ${view.drawsMax} draws  ${Math.round(view.trisMed / 1000)}k median  ${Math.round(view.trisMax / 1000)}k peak${problems.length ? '  ' + problems.join('; ') : ''}`,
  );
  if (problems.length) failed++;
}
console.log(
  failed ? `${failed} of ${ids.length} missions over budget` : `all ${ids.length} within budget`,
);
process.exit(failed ? 1 : 0);
