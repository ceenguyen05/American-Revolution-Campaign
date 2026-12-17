/**
 * Graphics service: probe -> requirement checks -> preset pick -> settings -> the choice the
 * renderer uses. One per page, made by `startGraphics(engine)`.
 *
 * Precedence: URL (`?preset=`, `?renderer=`) > the player's Settings > detection.
 * Settings screen API (UI): `graphics.choice`, `graphics.recommendation`,
 * `graphics.requirements`, `setPreset(id | null)`, `setBackend(choice)`, `redetect()`.
 * Changes are saved at once and announced as `graphics.changed`; they apply when the next
 * scene builds its renderer (a backend change needs a reload).
 */
import type { Engine } from '../engine';
import type { BackendChoice, EngineFlags } from '../flags';
import { log } from '../log';
import { PRESETS, type PresetId, type QualityPreset } from '../presets';
import {
  MIN_PLAYER_SCALE,
  NO_PLAYER_GRAPHICS,
  LocalGraphicsSettingsStore,
  MemoryGraphicsSettingsStore,
  type DetectedGraphics,
  type GraphicsSettings,
  type GraphicsSettingsStore,
  type PlayerGraphics,
} from '../settings/graphics-settings';
import {
  failedRun,
  needsBenchmark,
  parseBenchMode,
  planBenchmark,
  recordFromRun,
  recordFromSkip,
  runBounded,
  scoreRun,
  type BenchMode,
  type BenchRun,
  type BenchRunner,
  type BenchSkip,
  type BenchmarkRecord,
} from './benchmark';
import {
  detectionFingerprint,
  pickGraphics,
  type BackendId,
  type GraphicsRecommendation,
} from './picker';
import { probeCapabilities } from './probe';
import { checkRequirements, type CapabilityReport, type RequirementIssue } from './report';

/** Margin past the plan's budget before the service stops waiting for a runner, ms. */
const OUTER_GUARD_MS = 150;

export type ChoiceSource = 'url' | 'player' | 'detected' | 'preset' | 'fallback';

export interface GraphicsChoice {
  preset: PresetId;
  presetSource: ChoiceSource;
  /** 'auto' only when detection failed: the renderer then tries WebGPU and falls back. */
  backend: BackendChoice;
  backendSource: ChoiceSource;
  /** Starting resolution scale override (software rendering), else null. */
  forceScale: number | null;
  hdrTargets: boolean;
  crowdStep: 0 | -1;
  /** The player's own picks over the preset (Settings > Graphics); all null by default. */
  player: PlayerGraphics;
}

export type GraphicsStatus = 'detecting' | 'ready' | 'failed';

/** Pure precedence rules (unit-tested). */
export function resolveGraphicsChoice(
  flags: Pick<EngineFlags, 'preset' | 'renderer'>,
  settings: Pick<GraphicsSettings, 'preset' | 'backend'> & Partial<PlayerGraphics>,
  rec: GraphicsRecommendation | null,
): GraphicsChoice {
  let preset: PresetId;
  let presetSource: ChoiceSource;
  if (flags.preset) [preset, presetSource] = [flags.preset, 'url'];
  else if (settings.preset) [preset, presetSource] = [settings.preset, 'player'];
  else if (rec) [preset, presetSource] = [rec.preset, 'detected'];
  else [preset, presetSource] = ['low', 'fallback'];

  let backend: BackendChoice;
  let backendSource: ChoiceSource;
  if (flags.renderer !== 'auto') [backend, backendSource] = [flags.renderer, 'url'];
  else if (settings.backend !== 'auto') [backend, backendSource] = [settings.backend, 'player'];
  else if (PRESETS[preset].requiresWebGPU) [backend, backendSource] = ['webgpu', 'preset'];
  else if (rec) [backend, backendSource] = [rec.backend, 'detected'];
  else [backend, backendSource] = ['auto', 'fallback'];

  return {
    preset,
    presetSource,
    backend,
    backendSource,
    forceScale: presetSource === 'detected' ? (rec?.forceScale ?? null) : null,
    hdrTargets: rec?.hdrTargets ?? true,
    crowdStep: rec?.crowdStep ?? 0,
    player: {
      frameCap: settings.frameCap ?? null,
      resolutionScale: settings.resolutionScale ?? null,
      shadows: settings.shadows ?? null,
      grass: settings.grass ?? null,
      postFx: settings.postFx ?? null,
    },
  };
}

/**
 * The preset table row with this machine's adjustments and the player's picks applied. The
 * player's picks only lower the cost, bar the resolution scale: that one is theirs, and it is
 * also the most the dynamic resolution may go to, so a pick never costs more than it says.
 */
export function effectivePreset(choice: GraphicsChoice): QualityPreset {
  const base = PRESETS[choice.preset];
  const p = choice.player ?? NO_PLAYER_GRAPHICS;
  const scale = p.resolutionScale ?? choice.forceScale ?? base.resolutionScale;
  return {
    ...base,
    hdrTargets: base.hdrTargets && choice.hdrTargets,
    resolutionScale: scale,
    dynamicResolution:
      p.resolutionScale === null
        ? base.dynamicResolution
        : {
            ...base.dynamicResolution,
            min: Math.min(base.dynamicResolution.min, scale),
            max: scale,
          },
    shadows: p.shadows === 'off' ? { ...base.shadows, mapSize: 0 } : base.shadows,
    grass:
      p.grass === null
        ? base.grass
        : { ...base.grass, count: Math.round(base.grass.count * p.grass) },
    post: p.postFx === false ? NO_POST_FX : base.post,
    frameCap: p.frameCap ?? base.frameCap,
  };
}

const NO_POST_FX: QualityPreset['post'] = {
  gtao: false,
  bloom: false,
  dof: false,
  godrays: false,
  ssr: false,
  ssgi: false,
  volumetricFog: false,
};

/** The frame cap in force: the player's, else the preset's number, else null (the display's). */
export function frameCapOf(choice: GraphicsChoice): number | null {
  const cap = choice.player?.frameCap ?? PRESETS[choice.preset].frameCap;
  return typeof cap === 'number' ? cap : null;
}

export interface GraphicsServiceOptions {
  flags: Pick<EngineFlags, 'preset' | 'renderer'>;
  store: GraphicsSettingsStore;
  probe?: () => Promise<CapabilityReport>;
  /** Event sink (the engine bus). */
  emit?: (type: 'graphics.ready' | 'graphics.changed', payload: never) => void;
  now?: () => Date;
  /**
   * The warm-up benchmark (E-02b). Absent: no benchmark, the class prior decides (unit
   * tests, tools). `startGraphics` supplies the real one from src/render/benchmark.ts.
   */
  benchmark?: {
    run: BenchRunner;
    mode?: BenchMode;
    /** `EngineFlags.test`: the benchmark is skipped. */
    test?: boolean;
    /** False in a hidden tab (frame timing is unreliable there). Default: always visible. */
    visible?: () => boolean;
  };
}

/** What the debug panel and `state().graphics.benchmark` show. */
export interface BenchmarkStatus {
  /** 'ok' | failure status | 'skipped' | 'pending' (none yet) | 'off' (no runner). */
  status: BenchmarkRecord['status'] | 'pending' | 'off';
  reason: string;
  /** True when this page ran it (false: the stored result was reused). */
  ranThisPage: boolean;
  record: BenchmarkRecord | null;
}

export class GraphicsService {
  status: GraphicsStatus = 'detecting';
  report: CapabilityReport | null = null;
  requirements: RequirementIssue[] = [];
  recommendation: GraphicsRecommendation | null = null;
  /** True when the stored detection was reused (same machine, browser and detector). */
  reusedDetection = false;
  choice: GraphicsChoice;
  ready: Promise<GraphicsChoice>;
  /** The last benchmark outcome (this page's, or the stored one). */
  benchmark: BenchmarkStatus;

  private settingsValue: GraphicsSettings;

  constructor(private readonly options: GraphicsServiceOptions) {
    this.settingsValue = options.store.load();
    this.choice = resolveGraphicsChoice(options.flags, this.settingsValue, null);
    this.ready = Promise.resolve(this.choice);
    this.benchmark = {
      status: options.benchmark ? 'pending' : 'off',
      reason: '',
      ranThisPage: false,
      record: null,
    };
  }

  /** Probes and picks. Never rejects: on failure the choice falls back to Low. */
  detect(force = false): Promise<GraphicsChoice> {
    this.ready = this.runDetect(force);
    return this.ready;
  }

  /** Settings > Graphics > Re-detect. */
  redetect(): Promise<GraphicsChoice> {
    return this.detect(true);
  }

  get settings(): Readonly<GraphicsSettings> {
    return this.settingsValue;
  }

  /** The player's preset; null returns to Auto (the detected preset). */
  setPreset(preset: PresetId | null): GraphicsChoice {
    return this.update({ preset }, false);
  }

  /** The player's backend; 'auto' returns to the detected one. Needs a reload to apply. */
  setBackend(backend: BackendChoice): GraphicsChoice {
    return this.update({ backend }, backend !== this.settingsValue.backend);
  }

  /** Settings > Graphics > Frame rate: 30, 60 or null (the preset's). Applies at once. */
  setFrameCap(cap: 30 | 60 | null): GraphicsChoice {
    return this.update({ frameCap: cap === 30 || cap === 60 ? cap : null }, false);
  }

  /** Resolution scale 0.5 to 1, or null (the preset's). Applies at once and to the next scene. */
  setResolutionScale(scale: number | null): GraphicsChoice {
    const s =
      scale === null || !Number.isFinite(scale)
        ? null
        : Math.min(1, Math.max(MIN_PLAYER_SCALE, scale));
    return this.update({ resolutionScale: s }, false);
  }

  /** Shadows off (or null: the preset's). Applies from the next mission. */
  setShadows(shadows: 'off' | null): GraphicsChoice {
    return this.update({ shadows }, false);
  }

  /** Grass at half density (or null: the preset's). Applies from the next mission. */
  setGrass(grass: 0.5 | null): GraphicsChoice {
    return this.update({ grass }, false);
  }

  /** Post effects off (or null: the preset's). Applies from the next mission. */
  setPostFx(postFx: false | null): GraphicsChoice {
    return this.update({ postFx }, false);
  }

  state(): Record<string, unknown> {
    const r = this.report;
    const rec = this.recommendation;
    return {
      status: this.status,
      preset: this.choice.preset,
      presetSource: this.choice.presetSource,
      backend: this.choice.backend,
      backendSource: this.choice.backendSource,
      forceScale: this.choice.forceScale,
      player: this.choice.player,
      frameCap: frameCapOf(this.choice),
      recommended: rec
        ? {
            preset: rec.preset,
            backend: rec.backend,
            extrapolated: rec.extrapolated,
            reasons: rec.reasons,
          }
        : null,
      reusedDetection: this.reusedDetection,
      gpu: rec ? { class: rec.gpu.gpuClass, name: rec.gpu.name, rule: rec.gpu.rule } : null,
      caps: r
        ? {
            webgpu: r.webgpu
              ? {
                  vendor: r.webgpu.vendor,
                  architecture: r.webgpu.architecture,
                  fallback: r.webgpu.isFallbackAdapter,
                  maxTexture: r.webgpu.maxTextureDimension2D,
                  features: r.webgpu.features,
                }
              : null,
            webgl2: r.webgl2
              ? {
                  renderer: r.webgl2.renderer,
                  unmasked: r.webgl2.unmasked,
                  maxTexture: r.webgl2.maxTextureSize,
                  floatTargets: r.webgl2.floatRenderTargets,
                }
              : null,
            wasmSimd: r.wasmSimd,
            cpuCores: r.cpuCores,
            deviceMemoryGB: r.deviceMemoryGB,
            screen: r.screen,
            browser: r.browser,
            probeMs: r.probeMs,
          }
        : null,
      requirements: this.requirements.map((i) => `${i.severity}:${i.id}`),
      benchmark: this.benchmark,
    };
  }

  // --- internals ---------------------------------------------------------------------

  private async runDetect(force: boolean): Promise<GraphicsChoice> {
    this.status = 'detecting';
    try {
      const report = await (this.options.probe ?? probeCapabilities)();
      this.report = report;
      this.requirements = checkRequirements(report);
      const base = pickGraphics(report);
      const fingerprint = detectionFingerprint(report, base);
      const stored = this.settingsValue.detected;
      const sameMachine = stored !== null && stored.fingerprint === fingerprint;
      const wantsBenchmark = this.options.benchmark !== undefined;
      if (
        !force &&
        stored &&
        sameMachine &&
        !(wantsBenchmark && needsBenchmark(stored.benchmark))
      ) {
        this.recommendation = {
          ...base,
          preset: stored.preset,
          backend: stored.backend,
          reasons: stored.reasons,
          scoreMs: stored.scoreMs,
          extrapolated: stored.extrapolated,
        };
        this.reusedDetection = true;
        if (wantsBenchmark) {
          this.benchmark = benchmarkStatusOf(stored.benchmark ?? null, false);
        }
      } else {
        const outcome = await this.benchmarkPick(report, base, force, sameMachine ? stored : null);
        this.recommendation = outcome.rec;
        this.reusedDetection = false;
        this.settingsValue = {
          ...this.settingsValue,
          detected: toDetected(
            outcome.rec,
            fingerprint,
            (this.options.now ?? (() => new Date()))(),
            outcome.record,
          ),
        };
        this.options.store.save(this.settingsValue);
      }
      this.status = 'ready';
    } catch (error) {
      log.warn('graphics detection failed; using Low', error);
      this.recommendation = null;
      this.status = 'failed';
    }
    this.choice = resolveGraphicsChoice(
      this.options.flags,
      this.settingsValue,
      this.recommendation,
    );
    this.emit('graphics.ready', {
      preset: this.choice.preset,
      backend: this.choice.backend,
      presetSource: this.choice.presetSource,
    });
    return this.choice;
  }

  /**
   * The pick for a fresh detection, with the warm-up benchmark folded in when it applies.
   * Never throws and never takes longer than the plan's budget (plus a small guard margin).
   */
  private async benchmarkPick(
    report: CapabilityReport,
    base: GraphicsRecommendation,
    force: boolean,
    previous: DetectedGraphics | null,
  ): Promise<{ rec: GraphicsRecommendation; record: BenchmarkRecord | undefined }> {
    const bench = this.options.benchmark;
    if (!bench) return { rec: base, record: undefined };
    const plan = planBenchmark({
      report,
      rec: base,
      test: bench.test === true,
      urlPreset: this.options.flags.preset,
      mode: bench.mode ?? 'auto',
      forced: force,
      visible: bench.visible ? bench.visible() : true,
    });
    if (!plan.run) return this.skipped(base, plan.skip);

    const t0 = performance.now();
    const outer = await runBounded(
      () =>
        bench.run({ backend: plan.backend, hdrTargets: base.hdrTargets, budgetMs: plan.budgetMs }),
      { deadlineMs: plan.budgetMs + OUTER_GUARD_MS },
    );
    const run: BenchRun =
      outer.kind === 'done'
        ? outer.value
        : failedRun(
            outer.kind === 'lost' ? 'device-lost' : outer.kind,
            plan.backend,
            outer.kind === 'timeout'
              ? 'runner exceeded its budget'
              : outer.kind === 'error'
                ? outer.message
                : outer.message,
            performance.now() - t0,
          );
    const score = scoreRun(run, base.gpu.gpuClass);
    const record = recordFromRun(run, score, previous?.benchmark);
    let rec: GraphicsRecommendation;
    if (score.scoreMs !== null) {
      rec = pickGraphics(report, { scoreMs: score.scoreMs });
      const note = score.note ? ` (${score.note})` : '';
      rec.reasons.unshift(
        `benchmark ${score.rawMs?.toFixed(2)} ms on ${run.backend}/${run.method}${note}`,
      );
    } else {
      const why = `benchmark ${run.status} (${score.note}): class prior kept`;
      rec = { ...base, reasons: [...base.reasons, why] };
      log.info(`graphics benchmark gave no score: ${record.status} ${record.reason}`);
    }
    this.benchmark = benchmarkStatusOf(record, true);
    return { rec, record };
  }

  private skipped(
    base: GraphicsRecommendation,
    skip: BenchSkip,
  ): { rec: GraphicsRecommendation; record: BenchmarkRecord | undefined } {
    const record = recordFromSkip(skip);
    this.benchmark = benchmarkStatusOf(record, true);
    // Only a skip that says something lasting about this machine is stored (it ends the
    // benchmark for this GPU and browser). A hidden tab, a URL switch or test mode store
    // nothing, so a later normal launch still runs it.
    const lasting = skip === 'software' || skip === 'capped-low';
    return { rec: base, record: lasting ? record : undefined };
  }

  private update(patch: Partial<GraphicsSettings>, reloadNeeded: boolean): GraphicsChoice {
    this.settingsValue = { ...this.settingsValue, ...patch };
    this.options.store.save(this.settingsValue);
    this.choice = resolveGraphicsChoice(
      this.options.flags,
      this.settingsValue,
      this.recommendation,
    );
    this.emit('graphics.changed', {
      preset: this.choice.preset,
      backend: this.choice.backend,
      reloadNeeded,
      frameCap: frameCapOf(this.choice),
      resolutionScale: this.choice.player.resolutionScale,
    });
    return this.choice;
  }

  private emit(type: 'graphics.ready' | 'graphics.changed', payload: object): void {
    this.options.emit?.(type, payload as never);
  }
}

function benchmarkStatusOf(record: BenchmarkRecord | null, ranThisPage: boolean): BenchmarkStatus {
  if (!record) return { status: 'pending', reason: 'no stored result', ranThisPage, record: null };
  return { status: record.status, reason: record.reason, ranThisPage, record };
}

function toDetected(
  rec: GraphicsRecommendation,
  fingerprint: string,
  now: Date,
  benchmark?: BenchmarkRecord,
): DetectedGraphics {
  return {
    ...(benchmark ? { benchmark } : {}),
    fingerprint,
    preset: rec.preset,
    backend: rec.backend satisfies BackendId,
    gpuClass: rec.gpu.gpuClass,
    gpuName: rec.gpu.name,
    scoreMs: rec.scoreMs,
    extrapolated: rec.extrapolated,
    reasons: rec.reasons,
    dateIso: now.toISOString(),
  };
}

/**
 * Creates the page's graphics service: localStorage settings (memory in `?test=1`, so test
 * runs never depend on an earlier run), detection as a ready gate, a `graphics` state
 * section and a Graphics debug panel.
 */
export function startGraphics(
  engine: Engine,
  store?: GraphicsSettingsStore,
  benchmark: Partial<NonNullable<GraphicsServiceOptions['benchmark']>> | false = {},
): GraphicsService {
  const search = typeof location === 'undefined' ? '' : location.search;
  const service = new GraphicsService({
    flags: engine.flags,
    store:
      store ??
      (engine.flags.test ? new MemoryGraphicsSettingsStore() : new LocalGraphicsSettingsStore()),
    emit: (type, payload) => engine.bus.emit(type, payload),
    ...(benchmark === false
      ? {}
      : {
          benchmark: {
            run: lazyBenchmarkRunner,
            mode: parseBenchMode(search),
            test: engine.flags.test,
            visible: () => typeof document === 'undefined' || document.visibilityState !== 'hidden',
            ...benchmark,
          },
        }),
  });
  engine.addReadyGate(service.detect());
  // E-21c: the frame cap follows the choice (the player's, else the preset's) as soon as it is known.
  const applyCap = (): void => engine.limiter.setCap(frameCapOf(service.choice));
  engine.bus.on('graphics.ready', applyCap);
  engine.bus.on('graphics.changed', applyCap);
  engine.addStateSection('graphics', () => service.state());
  registerGraphicsPanel(engine, service);
  return service;
}

/**
 * The real benchmark runner: the scene lives in src/render/benchmark.ts, a lazy chunk (it
 * pulls in three) that is fetched only when a benchmark runs. This is the one place the core
 * reaches into src/render, and only through a dynamic import: render imports core, so a
 * static import would be a cycle (ADR 0005 §7 amendment, E-02b).
 */
const lazyBenchmarkRunner: BenchRunner = async (options) => {
  // The chunk fetch and parse count against the budget: a slow network or a cold cache
  // must not stretch the splash. A run that starts with too little left is not started.
  const t0 = performance.now();
  const m = await import('../../render/benchmark');
  const left = options.budgetMs - (performance.now() - t0);
  if (left < MIN_RUN_BUDGET_MS) {
    return failedRun('timeout', options.backend, 'module load used the budget', options.budgetMs);
  }
  return m.runBenchmark({ ...options, budgetMs: left });
};

/** Least budget worth starting a benchmark with (renderer start + compile + frames). */
const MIN_RUN_BUDGET_MS = 500;

function registerGraphicsPanel(engine: Engine, g: GraphicsService): void {
  engine.debug.register('Graphics', (ui) => {
    ui.text('status', () => g.status);
    ui.text('preset', () => `${g.choice.preset} (${g.choice.presetSource})`);
    ui.text('backend', () => `${g.choice.backend} (${g.choice.backendSource})`);
    ui.text('frame cap', () => {
      const cap = frameCapOf(g.choice);
      return `${cap ?? 'display rate'}${g.choice.player.frameCap ? ' (player)' : ''}, ${engine.limiter.skipped} callbacks skipped`;
    });
    ui.text('player picks', () => JSON.stringify(g.choice.player));
    ui.text('recommended', () => {
      const r = g.recommendation;
      return r ? `${r.preset} / ${r.backend}${r.extrapolated ? ' (extrapolated)' : ''}` : '-';
    });
    ui.text('why', () => g.recommendation?.reasons.join('; ') ?? '-');
    ui.text('gpu', () => {
      const r = g.recommendation;
      return r ? `${r.gpu.name} [${r.gpu.gpuClass}, ${r.gpu.rule}]` : '-';
    });
    const bench = ui.folder('Benchmark (warm-up, E-02b)');
    bench.text('status', () => {
      const b = g.benchmark;
      return `${b.status}${b.ranThisPage ? ' (ran this page)' : ' (stored)'}${b.reason ? `: ${b.reason}` : ''}`;
    });
    bench.text('score', () => {
      const r = g.benchmark.record;
      return r?.scoreMs != null
        ? `${r.rawMs?.toFixed(2)} ms raw, ${r.scoreMs.toFixed(2)} ms scored, ${r.frames} frames, ${r.backend}/${r.method}`
        : '-';
    });
    bench.text('time', () => {
      const r = g.benchmark.record;
      return r && r.status !== 'skipped'
        ? `init ${r.initMs} + compile ${r.compileMs} = ${r.totalMs} ms (attempts ${r.attempts})`
        : '-';
    });
    const caps = ui.folder('Capabilities');
    caps.text('webgpu', () => {
      const w = g.report?.webgpu;
      return w ? `${w.vendor} ${w.architecture}${w.isFallbackAdapter ? ' (fallback)' : ''}` : 'no';
    });
    caps.text('webgl2', () => g.report?.webgl2?.renderer ?? 'no');
    caps.text('max texture', () => {
      const r = g.report;
      return r
        ? `${r.webgl2?.maxTextureSize ?? '-'} / ${r.webgpu?.maxTextureDimension2D ?? '-'}`
        : '-';
    });
    caps.text('cpu / memory', () => {
      const r = g.report;
      return r ? `${r.cpuCores ?? '?'} threads / ${r.deviceMemoryGB ?? '?'} GB` : '-';
    });
    caps.text('screen', () => {
      const s = g.report?.screen;
      return s ? `${s.width}x${s.height} @${s.dpr}` : '-';
    });
    caps.text('browser', () => {
      const b = g.report?.browser;
      return b ? `${b.name} ${b.major ?? ''}` : '-';
    });
    caps.text('requirements', () =>
      g.requirements.length ? g.requirements.map((i) => i.id).join(', ') : 'ok',
    );
    const override = ui.folder('Override (saved; applies on reload)');
    override.button('auto', () => g.setPreset(null));
    for (const id of ['low', 'medium', 'high', 'ultra'] as const) {
      override.button(id, () => g.setPreset(id));
    }
    override.button('re-detect', () => void g.redetect());
  });
}
