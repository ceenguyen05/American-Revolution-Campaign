/**
 * First-launch preset pick (ADR 0005 §3 steps 2-3). Pure: capability report in,
 * recommendation out.
 *
 * Calibration: only the `igpu-legacy` row is measured, on the baseline Intel UHD 620
 * (E-03: Low 99-121 fps uncapped on WebGL2, Medium 64-69, High 55-57 in the untextured test
 * scene; the heavy scene at 960x540 is ~12 ms GPU). Every other row and every score
 * threshold is EXTRAPOLATED from that machine by relative shader throughput and
 * bandwidth (ADR 0006 ruling 8: no second machine). Players can override the result.
 */
import { PRESET_IDS, type PresetId } from '../presets';
import { classifyGpu, type GpuClass, type GpuClassification } from './gpu-classes';
import { isSoftware, type CapabilityReport } from './report';

export type BackendId = 'webgpu' | 'webgl2';

/** Bump when the tables change: stored detections with an older version are re-picked. */
export const DETECTOR_VERSION = 2;

export interface ClassPrior {
  /** Preset picked when there is no benchmark score. */
  prior: PresetId;
  /** Highest preset a benchmark score may raise it to. */
  ceiling: PresetId;
  /** Preferred backend. Integrated parts prefer WebGL2: it won 6 of 7 heavy pairings on the UHD 620. */
  backend: BackendId;
  /** false only for rows measured on real hardware. */
  extrapolated: boolean;
}

export const CLASS_PRIORS: Readonly<Record<GpuClass, ClassPrior>> = {
  software: { prior: 'low', ceiling: 'low', backend: 'webgl2', extrapolated: true },
  'igpu-legacy': { prior: 'low', ceiling: 'medium', backend: 'webgl2', extrapolated: false },
  'igpu-modern': { prior: 'medium', ceiling: 'high', backend: 'webgl2', extrapolated: true },
  apple: { prior: 'high', ceiling: 'high', backend: 'webgpu', extrapolated: true },
  'apple-pro': { prior: 'high', ceiling: 'ultra', backend: 'webgpu', extrapolated: true },
  // Measured on a Jetson AGX Xavier: Medium plays at 1080p, High does not.
  tegra: { prior: 'medium', ceiling: 'medium', backend: 'webgl2', extrapolated: false },
  'dgpu-entry': { prior: 'medium', ceiling: 'high', backend: 'webgpu', extrapolated: true },
  'dgpu-mid': { prior: 'high', ceiling: 'ultra', backend: 'webgpu', extrapolated: true },
  'dgpu-high': { prior: 'ultra', ceiling: 'ultra', backend: 'webgpu', extrapolated: true },
  unknown: { prior: 'low', ceiling: 'ultra', backend: 'webgl2', extrapolated: true },
};

/**
 * Score thresholds: median GPU ms of the reference scene at 960x540 (ADR 0005 §3).
 * Provisional and extrapolated: the baseline UHD 620 measures ~12 ms (Low with margin).
 * A score is optional; without one the class prior decides.
 */
export const SCORE_THRESHOLDS_MS = { low: 6.0, medium: 2.5, high: 0.8 } as const;

export interface PickOptions {
  /** Median GPU ms from a reference benchmark, when one ran. */
  scoreMs?: number | null;
}

export interface GraphicsRecommendation {
  preset: PresetId;
  backend: BackendId;
  gpu: GpuClassification;
  /** Starting resolution scale override (software rendering only), else null. */
  forceScale: number | null;
  /** HalfFloat targets; false only without float render targets. */
  hdrTargets: boolean;
  /** -1 lowers ambient crowd density one step (weak CPU). Never mission NPCs. */
  crowdStep: 0 | -1;
  /** Short reasons in pick order (debug panel, Settings tooltip). */
  reasons: string[];
  /** True when this pick rests on thresholds not measured on this class of hardware. */
  extrapolated: boolean;
  scoreMs: number | null;
}

const rank = (p: PresetId): number => PRESET_IDS.indexOf(p);
const minPreset = (a: PresetId, b: PresetId): PresetId => (rank(a) <= rank(b) ? a : b);

export function scoreToPreset(scoreMs: number, webgpu: boolean): PresetId {
  if (!(scoreMs > 0) || scoreMs > SCORE_THRESHOLDS_MS.low) return 'low';
  if (scoreMs > SCORE_THRESHOLDS_MS.medium) return 'medium';
  if (scoreMs > SCORE_THRESHOLDS_MS.high || !webgpu) return 'high';
  return 'ultra';
}

export function pickGraphics(
  report: CapabilityReport,
  options: PickOptions = {},
): GraphicsRecommendation {
  const reasons: string[] = [];
  const gpu = classifyGpu({
    webglRenderer: report.webgl2?.renderer ?? null,
    adapter: report.webgpu,
  });
  const software = gpu.gpuClass === 'software' || isSoftware(report);
  const gpuClass: GpuClass = software ? 'software' : gpu.gpuClass;
  const prior = CLASS_PRIORS[gpuClass];
  const webgpuOk = report.webgpu !== null && !report.webgpu.isFallbackAdapter;
  const scoreMs = options.scoreMs ?? null;

  let preset: PresetId;
  if (scoreMs !== null && Number.isFinite(scoreMs)) {
    const fromScore = scoreToPreset(scoreMs, webgpuOk);
    preset = minPreset(fromScore, prior.ceiling);
    reasons.push(`score ${scoreMs.toFixed(2)} ms -> ${fromScore}`);
    if (preset !== fromScore) reasons.push(`${gpuClass} caps at ${prior.ceiling}`);
  } else {
    preset = prior.prior;
    reasons.push(`${gpuClass} (${gpu.name}) -> ${prior.prior}`);
  }

  const cap = (to: PresetId, why: string): void => {
    if (rank(preset) > rank(to)) {
      preset = to;
      reasons.push(why);
    }
  };

  let forceScale: number | null = null;
  if (software) {
    cap('low', 'software renderer');
    forceScale = 0.5;
  }
  const mem = report.deviceMemoryGB;
  if (mem !== null && mem <= 2) cap('low', `${mem} GB memory`);
  else if (mem !== null && mem <= 4) cap('medium', `${mem} GB memory`);
  const cores = report.cpuCores;
  if (cores !== null && cores <= 2) cap('low', `${cores} CPU threads`);

  const maxTex = Math.max(
    report.webgl2?.maxTextureSize ?? 0,
    report.webgpu?.maxTextureDimension2D ?? 0,
  );
  if (maxTex > 0 && maxTex < 2048) cap('low', `max texture ${maxTex}`);
  else if (maxTex > 0 && maxTex < 4096) cap('medium', `max texture ${maxTex}`);

  if (!webgpuOk) cap('high', 'Ultra needs WebGPU');

  // Backend: the class preference, unless that API is missing. Ultra always runs WebGPU.
  let backend: BackendId = prior.backend;
  if (preset === 'ultra') backend = 'webgpu';
  if (backend === 'webgpu' && !webgpuOk && report.webgl2) {
    backend = 'webgl2';
    reasons.push('no WebGPU adapter, using WebGL2');
  } else if (backend === 'webgl2' && !report.webgl2 && report.webgpu) {
    backend = 'webgpu';
    reasons.push('no WebGL2, using WebGPU');
  }

  let hdrTargets = true;
  if (backend === 'webgl2' && report.webgl2 && !report.webgl2.floatRenderTargets) {
    hdrTargets = false;
    cap('low', 'no float render targets');
  }

  const crowdStep: 0 | -1 = cores !== null && cores <= 4 ? -1 : 0;
  if (crowdStep < 0) reasons.push(`${cores} CPU threads: lighter ambient crowds`);

  return {
    preset,
    backend,
    gpu: { ...gpu, gpuClass },
    forceScale,
    hdrTargets,
    crowdStep,
    reasons,
    extrapolated: prior.extrapolated || scoreMs !== null,
    scoreMs,
  };
}

/** Identifies a machine + browser + detector version; a change triggers a re-pick. */
export function detectionFingerprint(
  report: CapabilityReport,
  rec: GraphicsRecommendation,
): string {
  const b = report.browser;
  return [
    `v${DETECTOR_VERSION}`,
    rec.gpu.name,
    `${b.name}${b.major ?? ''}`,
    report.webgpu ? 'gpu' : 'nogpu',
    report.webgl2 ? 'gl2' : 'nogl2',
  ].join('|');
}
