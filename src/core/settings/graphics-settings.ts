/**
 * Graphics settings: the player's preset/backend choice and the stored first-launch
 * detection. Kept apart from the save store (SaveStore says settings apply before any save
 * loads) and read synchronously at boot, so it lives in localStorage behind this interface.
 * A later cloud-sync store can implement the same interface.
 */
import type { BenchmarkRecord } from '../capabilities/benchmark';
import type { BackendChoice } from '../flags';
import { isPresetId, type PresetId } from '../presets';

export const GRAPHICS_SETTINGS_KEY = 'american-revolution-campaign:graphics';

/** The stored result of the last detection (ADR 0005 §3 "Stored result"). */
export interface DetectedGraphics {
  /** Machine + browser + detector version; a mismatch triggers a fresh pick. */
  fingerprint: string;
  preset: PresetId;
  backend: 'webgpu' | 'webgl2';
  gpuClass: string;
  gpuName: string;
  scoreMs: number | null;
  extrapolated: boolean;
  reasons: string[];
  dateIso: string;
  /** The warm-up benchmark's outcome (E-02b); absent for a detection stored before it ran. */
  benchmark?: BenchmarkRecord;
}

/**
 * The player's own picks on top of the preset (E-21c). Every field is null for "the preset's".
 * They only ever lower cost, except the resolution scale, which is the player's call.
 */
export interface PlayerGraphics {
  /** Frames per second ceiling; null follows the preset (Low 60, the rest the display). */
  frameCap: 30 | 60 | null;
  /** Internal resolution as a fraction of the output, 0.5 to 1; null follows the preset. */
  resolutionScale: number | null;
  /** 'off' draws no shadows; null follows the preset. */
  shadows: 'off' | null;
  /** 0.5 halves the grass blades; null follows the preset. */
  grass: 0.5 | null;
  /** false turns the post effects off (bloom, occlusion, depth of field); null follows the preset. */
  postFx: false | null;
}

export const NO_PLAYER_GRAPHICS: Readonly<PlayerGraphics> = {
  frameCap: null,
  resolutionScale: null,
  shadows: null,
  grass: null,
  postFx: null,
};

export const MIN_PLAYER_SCALE = 0.5;

export interface GraphicsSettings extends PlayerGraphics {
  version: 1;
  /** The player's preset; null means Auto (use the detected one). */
  preset: PresetId | null;
  /** The player's backend; 'auto' means use the detected one. A change needs a reload. */
  backend: BackendChoice;
  detected: DetectedGraphics | null;
}

export interface GraphicsSettingsStore {
  load(): GraphicsSettings;
  save(settings: GraphicsSettings): void;
  clear(): void;
}

export function defaultGraphicsSettings(): GraphicsSettings {
  return { version: 1, preset: null, backend: 'auto', detected: null, ...NO_PLAYER_GRAPHICS };
}

function isBackendChoice(v: unknown): v is BackendChoice {
  return v === 'auto' || v === 'webgpu' || v === 'webgl2';
}

const BENCH_STATUSES = ['ok', 'timeout', 'error', 'device-lost', 'unsupported', 'skipped'];

const num = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;
const numOrNull = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null;

function sanitizeBenchmark(raw: unknown): BenchmarkRecord | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const b = raw as Record<string, unknown>;
  if (typeof b.status !== 'string' || !BENCH_STATUSES.includes(b.status)) return null;
  return {
    status: b.status as BenchmarkRecord['status'],
    reason: typeof b.reason === 'string' ? b.reason.slice(0, 200) : '',
    attempts: Math.max(0, Math.floor(num(b.attempts, 0))),
    backend: b.backend === 'webgpu' || b.backend === 'webgl2' ? b.backend : null,
    method: b.method === 'timestamp' || b.method === 'readback' ? b.method : null,
    rawMs: numOrNull(b.rawMs),
    scoreMs: numOrNull(b.scoreMs),
    frames: Math.max(0, Math.floor(num(b.frames, 0))),
    initMs: num(b.initMs, 0),
    compileMs: num(b.compileMs, 0),
    totalMs: num(b.totalMs, 0),
  };
}

function sanitizeDetected(raw: unknown): DetectedGraphics | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const d = raw as Record<string, unknown>;
  if (typeof d.fingerprint !== 'string' || typeof d.preset !== 'string' || !isPresetId(d.preset))
    return null;
  if (d.backend !== 'webgpu' && d.backend !== 'webgl2') return null;
  const benchmark = sanitizeBenchmark(d.benchmark);
  return {
    fingerprint: d.fingerprint,
    preset: d.preset,
    backend: d.backend,
    gpuClass: typeof d.gpuClass === 'string' ? d.gpuClass : 'unknown',
    gpuName: typeof d.gpuName === 'string' ? d.gpuName : '',
    scoreMs: typeof d.scoreMs === 'number' && Number.isFinite(d.scoreMs) ? d.scoreMs : null,
    extrapolated: d.extrapolated === true,
    reasons: Array.isArray(d.reasons) ? d.reasons.filter((r) => typeof r === 'string') : [],
    dateIso: typeof d.dateIso === 'string' ? d.dateIso : '',
    ...(benchmark ? { benchmark } : {}),
  };
}

/** Accepts anything (old or hand-edited storage) and returns valid settings. */
export function sanitizeGraphicsSettings(raw: unknown): GraphicsSettings {
  const out = defaultGraphicsSettings();
  if (typeof raw !== 'object' || raw === null) return out;
  const r = raw as Record<string, unknown>;
  if (typeof r.preset === 'string' && isPresetId(r.preset)) out.preset = r.preset;
  if (isBackendChoice(r.backend)) out.backend = r.backend;
  out.detected = sanitizeDetected(r.detected);
  if (r.frameCap === 30 || r.frameCap === 60) out.frameCap = r.frameCap;
  if (typeof r.resolutionScale === 'number' && Number.isFinite(r.resolutionScale))
    out.resolutionScale = Math.min(1, Math.max(MIN_PLAYER_SCALE, r.resolutionScale));
  if (r.shadows === 'off') out.shadows = 'off';
  if (r.grass === 0.5) out.grass = 0.5;
  if (r.postFx === false) out.postFx = false;
  return out;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** localStorage-backed store. Storage errors (private mode, quota) never throw to callers. */
export class LocalGraphicsSettingsStore implements GraphicsSettingsStore {
  constructor(
    private readonly storage: StorageLike | null = defaultStorage(),
    private readonly key = GRAPHICS_SETTINGS_KEY,
  ) {}

  load(): GraphicsSettings {
    try {
      const text = this.storage?.getItem(this.key);
      return text ? sanitizeGraphicsSettings(JSON.parse(text)) : defaultGraphicsSettings();
    } catch {
      return defaultGraphicsSettings();
    }
  }

  save(settings: GraphicsSettings): void {
    try {
      this.storage?.setItem(this.key, JSON.stringify(sanitizeGraphicsSettings(settings)));
    } catch {
      // Not persisted this session; the in-memory copy still applies.
    }
  }

  clear(): void {
    try {
      this.storage?.removeItem(this.key);
    } catch {
      // ignore
    }
  }
}

/** In-memory store (test mode, so runs never depend on an earlier run). */
export class MemoryGraphicsSettingsStore implements GraphicsSettingsStore {
  private value: GraphicsSettings;

  constructor(initial?: GraphicsSettings) {
    this.value = sanitizeGraphicsSettings(initial ?? null);
  }

  load(): GraphicsSettings {
    return sanitizeGraphicsSettings(JSON.parse(JSON.stringify(this.value)));
  }

  save(settings: GraphicsSettings): void {
    this.value = sanitizeGraphicsSettings(JSON.parse(JSON.stringify(settings)));
  }

  clear(): void {
    this.value = defaultGraphicsSettings();
  }
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}
