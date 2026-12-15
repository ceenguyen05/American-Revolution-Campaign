/**
 * Warm-up benchmark: the pure half (ADR 0005 §3 step 2, task E-02b). Scoring, thresholds,
 * the "should it run" decision and the bounded runner live here with no GPU code, so they
 * are unit-tested without a renderer. The scene that produces the samples is
 * `src/render/benchmark.ts` (a lazy chunk that only loads when a benchmark actually runs).
 *
 * Contract with the rest of the detector:
 *   score  = median GPU ms per frame of the reference scene at 960x540 (SCORE_THRESHOLDS_MS
 *            in picker.ts maps it to a preset; the class ceiling still caps it);
 *   budget = the whole run (renderer start, shader compile, frames) is cut off at
 *            BENCH_BUDGET_MS, so a slow or broken GPU never holds the splash longer;
 *   bias   = integrated GPUs are scored 25 % slower than measured, so a part that only
 *            just clears a threshold stays on the lower preset (30+ fps target on Low).
 */
import { isSoftware, type CapabilityReport } from './report';
import { PRESET_IDS, type PresetId } from '../presets';
import { pickGraphics, type BackendId, type GraphicsRecommendation } from './picker';
import type { GpuClass } from './gpu-classes';

/** Longest a first-launch benchmark may take, whole run, ms. */
export const BENCH_BUDGET_MS = 1500;
/** Settings > Re-detect: the player asked and is looking at the button. */
export const BENCH_BUDGET_FORCED_MS = 3000;
/** Warm-up frames rendered and thrown away after the shader compile. */
export const BENCH_WARMUP_FRAMES = 2;
/** Fewest samples that make a score; fewer is "not enough data" and the class prior stands. */
export const BENCH_MIN_SAMPLES = 8;
/** Stop sampling after this many frames... */
export const BENCH_MAX_SAMPLES = 24;
/** ...or after this long, whichever comes first (a slow GPU yields fewer samples). */
export const BENCH_SAMPLE_WINDOW_MS = 300;
/** Reference resolution (0.52 MP, the Low preset's internal size). */
export const BENCH_WIDTH = 960;
export const BENCH_HEIGHT = 540;
/** Integrated GPUs: measured ms are multiplied by this before the threshold lookup. */
export const INTEGRATED_SCORE_PENALTY = 1.25;
/** Spread (p90 / median) above which a run counts as noisy and scores at its p75. */
export const NOISY_SPREAD = 1.5;
/** A benchmark that timed out or errored is retried on later launches up to this many times. */
export const BENCH_MAX_ATTEMPTS = 3;

export type BenchStatus = 'ok' | 'timeout' | 'error' | 'device-lost' | 'unsupported';
export type BenchMethod = 'timestamp' | 'readback';
export type BenchSkip =
  | 'test'
  | 'disabled'
  | 'url-preset'
  | 'software'
  | 'capped-low'
  | 'hidden'
  | 'no-gpu-api'
  | 'no-runner';

/** What a benchmark runner returns. Never rejects; failures are a status. */
export interface BenchRun {
  status: BenchStatus;
  backend: BackendId;
  method: BenchMethod | null;
  /** GPU ms per frame, one entry per measured frame (empty unless status is ok). */
  samplesMs: number[];
  /** Renderer start, ms. */
  initMs: number;
  /** Shader compile and warm-up frames, ms (recorded, not part of the score). */
  compileMs: number;
  /** Whole run, ms. */
  totalMs: number;
  /** Failure text or note, for the debug panel only. */
  message: string;
}

/** What the settings store keeps from a run (small; no samples). */
export interface BenchmarkRecord {
  status: BenchStatus | 'skipped';
  /** Skip reason, failure message, or ''. */
  reason: string;
  /** Runs that ended in a failure status; a success or a skip resets it. */
  attempts: number;
  backend: BackendId | null;
  method: BenchMethod | null;
  /** Median of the measured frames, ms. */
  rawMs: number | null;
  /** The score handed to `pickGraphics` (after the integrated bias), ms. */
  scoreMs: number | null;
  frames: number;
  initMs: number;
  compileMs: number;
  totalMs: number;
}

export interface SampleSummary {
  n: number;
  medianMs: number;
  p75Ms: number;
  p90Ms: number;
  /** p90 / median. */
  spread: number;
  noisy: boolean;
}

const finitePositive = (v: number): boolean => Number.isFinite(v) && v > 0;

/** Linear-interpolated percentile of an ascending array (q in 0..1). */
function percentile(sorted: readonly number[], q: number): number {
  if (sorted.length === 0) return NaN;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  const a = sorted[lo] as number;
  const b = sorted[hi] as number;
  return a + (b - a) * (pos - lo);
}

/** Median and spread of the usable samples (non-finite and non-positive ones are dropped). */
export function summarizeSamples(samples: readonly number[]): SampleSummary {
  const sorted = samples.filter(finitePositive).sort((a, b) => a - b);
  const median = percentile(sorted, 0.5);
  const p90 = percentile(sorted, 0.9);
  const spread = sorted.length > 0 ? p90 / median : NaN;
  return {
    n: sorted.length,
    medianMs: median,
    p75Ms: percentile(sorted, 0.75),
    p90Ms: p90,
    spread,
    noisy: spread > NOISY_SPREAD,
  };
}

/** Classes whose measured time is scored with the integrated-GPU bias. */
export function isIntegrated(gpuClass: GpuClass): boolean {
  return (
    gpuClass === 'igpu-legacy' ||
    gpuClass === 'igpu-modern' ||
    gpuClass === 'tegra' ||
    gpuClass === 'unknown'
  );
}

export interface BenchScore {
  /** Score for `pickGraphics`, or null when the run cannot decide anything. */
  scoreMs: number | null;
  /** Median of the measured frames, or null. */
  rawMs: number | null;
  frames: number;
  /** Why there is no score, else a short note on how it was derived. */
  note: string;
}

/**
 * Turns a run into the score `pickGraphics` takes. Not ok, or too few samples, gives null:
 * the class prior then decides (Low on integrated parts).
 */
export function scoreRun(run: BenchRun, gpuClass: GpuClass): BenchScore {
  if (run.status !== 'ok') return { scoreMs: null, rawMs: null, frames: 0, note: run.status };
  const s = summarizeSamples(run.samplesMs);
  if (s.n < BENCH_MIN_SAMPLES || !finitePositive(s.medianMs)) {
    return { scoreMs: null, rawMs: null, frames: s.n, note: `only ${s.n} usable frames` };
  }
  // Noisy runs (a busy machine, thermal ramp) score at p75, so a lucky stretch never raises
  // the preset.
  const base = s.noisy ? s.p75Ms : s.medianMs;
  const scaled = isIntegrated(gpuClass) ? base * INTEGRATED_SCORE_PENALTY : base;
  const notes: string[] = [];
  if (s.noisy) notes.push(`noisy (p90/median ${s.spread.toFixed(2)}), scored at p75`);
  if (isIntegrated(gpuClass)) notes.push(`integrated x${INTEGRATED_SCORE_PENALTY}`);
  return { scoreMs: scaled, rawMs: s.medianMs, frames: s.n, note: notes.join(', ') };
}

// --- should it run ----------------------------------------------------------------------

export type BenchMode = 'auto' | 'off' | 'force';

/** `?bench=off` never runs it; `?bench=force` runs it even under `?test=1` or on software GL. */
export function parseBenchMode(search: string): BenchMode {
  const v = (new URLSearchParams(search).get('bench') ?? '').toLowerCase();
  if (v === 'off' || v === '0' || v === 'false') return 'off';
  if (v === 'force' || v === 'on' || v === '1') return 'force';
  return 'auto';
}

export interface PlanInput {
  report: CapabilityReport;
  /** The pick without a score (class prior and caps). */
  rec: GraphicsRecommendation;
  /** `EngineFlags.test`. */
  test: boolean;
  /** `EngineFlags.preset` (a URL preset makes the detected preset moot). */
  urlPreset: PresetId | null;
  mode: BenchMode;
  /** Settings > Re-detect. */
  forced: boolean;
  visible: boolean;
}

export type BenchPlan =
  { run: true; backend: BackendId; budgetMs: number } | { run: false; skip: BenchSkip };

const rank = (p: PresetId): number => PRESET_IDS.indexOf(p);

/** The best preset any score could reach on this machine (the class ceiling and caps). */
export function bestReachable(report: CapabilityReport): PresetId {
  return pickGraphics(report, { scoreMs: 0.01 }).preset;
}

export function planBenchmark(input: PlanInput): BenchPlan {
  const { report, rec, mode } = input;
  if (mode === 'off') return { run: false, skip: 'disabled' };
  if (mode !== 'force') {
    if (input.test) return { run: false, skip: 'test' };
    if (input.urlPreset) return { run: false, skip: 'url-preset' };
  }
  if (!report.webgl2 && !report.webgpu) return { run: false, skip: 'no-gpu-api' };
  if (mode !== 'force') {
    if (rec.gpu.gpuClass === 'software' || isSoftware(report))
      return { run: false, skip: 'software' };
    if (!input.visible) return { run: false, skip: 'hidden' };
    // Nothing a score could change: weak memory, CPU or texture limits already pin Low.
    if (rank(bestReachable(report)) <= rank('low')) return { run: false, skip: 'capped-low' };
  }
  const budgetMs = input.forced || mode === 'force' ? BENCH_BUDGET_FORCED_MS : BENCH_BUDGET_MS;
  return { run: true, backend: rec.backend, budgetMs };
}

/**
 * Whether a stored detection needs a (new) benchmark. A missing record runs one; a success
 * or a deliberate skip is final; a failed run is retried on later launches a few times.
 */
export function needsBenchmark(stored: BenchmarkRecord | undefined | null): boolean {
  if (!stored) return true;
  if (stored.status === 'ok' || stored.status === 'skipped') return false;
  return stored.attempts < BENCH_MAX_ATTEMPTS;
}

/** The record for a stored run. `previous` carries the failed-attempt count forward. */
export function recordFromRun(
  run: BenchRun,
  score: BenchScore,
  previous: BenchmarkRecord | null | undefined,
): BenchmarkRecord {
  const failed = run.status !== 'ok' || score.scoreMs === null;
  return {
    status: run.status,
    reason: run.status === 'ok' ? score.note : run.message || run.status,
    attempts: failed ? (previous?.attempts ?? 0) + 1 : 0,
    backend: run.backend,
    method: run.method,
    rawMs: score.rawMs,
    scoreMs: score.scoreMs,
    frames: score.frames,
    initMs: round1(run.initMs),
    compileMs: round1(run.compileMs),
    totalMs: round1(run.totalMs),
  };
}

export function recordFromSkip(skip: BenchSkip): BenchmarkRecord {
  return {
    status: 'skipped',
    reason: skip,
    attempts: 0,
    backend: null,
    method: null,
    rawMs: null,
    scoreMs: null,
    frames: 0,
    initMs: 0,
    compileMs: 0,
    totalMs: 0,
  };
}

const round1 = (v: number): number => Math.round(v * 10) / 10;

// --- bounded runner ---------------------------------------------------------------------

/** Handed to the work function: lets it notice the cut-off and report a lost device. */
export interface BenchControl {
  /** True once the deadline passed, the device was lost or the run settled otherwise. */
  readonly aborted: boolean;
  /** The graphics device or context was lost: ends the run now. */
  lost(message: string): void;
  /** Runs `fn` once when the run is aborted (free the renderer there). */
  onAbort(fn: () => void): void;
}

export type BoundedResult<T> =
  | { kind: 'done'; value: T }
  | { kind: 'timeout' }
  | { kind: 'lost'; message: string }
  | { kind: 'error'; message: string };

export interface BoundedOptions {
  deadlineMs: number;
  /** Test seams. */
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

/**
 * Runs `work` and settles within `deadlineMs` whatever it does: a hung renderer start, a
 * compile that never returns, a lost device or a throw all end in a result, never a
 * rejection and never a wait. After a cut-off the work keeps running until its next await;
 * it checks `ctl.aborted` there and cleans up (see `onAbort`).
 */
export function runBounded<T>(
  work: (ctl: BenchControl) => Promise<T>,
  options: BoundedOptions,
): Promise<BoundedResult<T>> {
  const setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = options.clearTimer ?? ((h) => clearTimeout(h as number));
  return new Promise<BoundedResult<T>>((resolve) => {
    let settled = false;
    let aborted = false;
    const abortFns: Array<() => void> = [];
    let timer: unknown = null;
    const settle = (result: BoundedResult<T>): void => {
      if (settled) return;
      settled = true;
      if (timer !== null) clearTimer(timer);
      if (result.kind !== 'done') {
        aborted = true;
        for (const fn of abortFns.splice(0)) safe(fn);
      }
      resolve(result);
    };
    const ctl: BenchControl = {
      get aborted() {
        return aborted;
      },
      lost: (message) => settle({ kind: 'lost', message }),
      onAbort: (fn) => {
        if (aborted) safe(fn);
        else abortFns.push(fn);
      },
    };
    timer = setTimer(() => settle({ kind: 'timeout' }), Math.max(1, options.deadlineMs));
    let promise: Promise<T>;
    try {
      promise = work(ctl);
    } catch (error) {
      settle({ kind: 'error', message: messageOf(error) });
      return;
    }
    promise.then(
      (value) => settle({ kind: 'done', value }),
      (error: unknown) => settle({ kind: 'error', message: messageOf(error) }),
    );
  });
}

function safe(fn: () => void): void {
  try {
    fn();
  } catch {
    // Cleanup after a cut-off is best effort.
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The runner signature `GraphicsService` takes (the real one is in src/render/benchmark.ts). */
export type BenchRunner = (options: {
  backend: BackendId;
  hdrTargets: boolean;
  budgetMs: number;
}) => Promise<BenchRun>;

/** A run record for failures decided here (no renderer ever started). */
export function failedRun(
  status: BenchStatus,
  backend: BackendId,
  message: string,
  totalMs: number,
): BenchRun {
  return {
    status,
    backend,
    method: null,
    samplesMs: [],
    initMs: 0,
    compileMs: 0,
    totalMs,
    message,
  };
}
