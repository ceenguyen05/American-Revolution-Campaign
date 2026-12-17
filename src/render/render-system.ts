/**
 * Owns the canvas, renderer, post pipeline, sky and dynamic resolution, and hooks them
 * into the engine's frame loop. Survives device loss by building a fresh canvas and
 * renderer (up to three attempts), keeping the scene graph as it was.
 */
import { LoadHold } from './load-hold';
import {
  AgXToneMapping,
  BasicShadowMap,
  DepthTexture,
  PerspectiveCamera,
  Scene,
  type BufferGeometry,
  type Mesh,
  type Object3D,
  type Texture,
  type TextureNode,
  type WebGPURenderer,
} from 'three/webgpu';
import { texture } from 'three/tsl';
import type { Engine } from '../core/engine';
import type { BackendChoice } from '../core/flags';
import { log } from '../core/log';
import { PRESETS, type PresetId, type QualityPreset } from '../core/presets';
import { CHOICE_FREEZE_SCALE, type FrameTime } from '../core/time';
import { CameraDirector, type CameraClaim } from './camera-director';
import { guardCompile } from './compile-guard';
import { DynamicResolution } from './dynamic-res';
import type { GradeParams } from './grade-params';
import { PerfOverlay } from './perf-overlay';
import {
  buildPipeline,
  type ConditionState,
  type ParticleLayer,
  type PostPipeline,
  bloomTune,
} from './pipeline';
import { warmPost } from './post-warm';
import { createRenderer, type ActiveBackend } from './renderer';
import { installAsyncPipelines, type AsyncPipelines } from './async-pipelines';
import { tierForSize } from '../core/assets/pack-format';
import { freezeStatic, thawStatic } from './freeze-static';
import { setPackRenderer } from './pack-gltf';
import { batchStatic, type StaticBatch } from './static-batch';
import { setTextureAnisotropy } from './texture-filter';
import { SkyRig } from './sky';
import { DEFAULT_LATITUDE, sunPosition } from './sun';

declare module '../core/game-events' {
  interface GameEvents {
    'render.ready': { backend: ActiveBackend; preset: string };
    'render.deviceLost': { api: string; message: string };
    'render.recovered': { backend: ActiveBackend; attempt: number };
    'render.failed': { message: string };
  }
}

export type RenderStatus = 'starting' | 'running' | 'lost' | 'recovering' | 'failed';

export interface RenderSystemOptions {
  host: HTMLElement;
  preset: QualityPreset;
  backend: BackendChoice;
  showPerf: boolean;
  /** Fixed resolution scale (tests); dynamic resolution stays off. */
  fixedScale?: boolean;
  /**
   * GPU timestamp queries (`?gputime=1`, measurement only): `state().render.gpuMs` and the
   * Renderer panel show the GPU time of the last resolved frame.
   */
  trackTimestamp?: boolean;
  /**
   * Render-path shader compiles never block a frame (async-pipelines.ts); default on.
   * `?asynccompile=0` turns it off for comparisons.
   */
  asyncCompile?: boolean;
}

/** Experiment switches (`?xp=a,b`), for measuring only. */
const XP =
  typeof location === 'undefined' ? '' : (new URLSearchParams(location.search).get('xp') ?? '');

export interface SunSetting {
  date: string;
  latitude: number;
  hour: number;
}

/**
 * Resolution of the particle layer (smoke) as a fraction of the scene pass, per preset
 * (E-12a). Below 1 the renderer draws particles into their own smaller target and
 * composites them (pipeline.ts); 1 means no layer, particles stay in the scene pass. Kept
 * here rather than in presets.ts so the main chunk does not grow.
 */
export const PARTICLE_SCALE: Readonly<Record<PresetId, number>> = {
  low: 0.5,
  medium: 1,
  high: 1,
  ultra: 1,
};

const MAX_RECOVERY_ATTEMPTS = 3;
const RECOVERY_DELAY_MS = 300;
/** The loading hold lifts itself after this long, ms. */
const LOAD_THROTTLE_MAX_MS = 90_000;

/** Longest `compile()` waits for the shadow pass to settle, ms. */
const WARM_TIMEOUT_MS = 4000;
/**
 * Longest a `compile()` caller waits in all (E-24), ms: the queue behind an earlier compile,
 * the main and particle passes and the shadow settle. It gives up with a log line and the
 * caller carries on; shaders still build as objects are drawn (async-pipelines.ts).
 */
export const COMPILE_TIMEOUT_MS = 12_000;

/**
 * What the renderer's own tracking (textures, vertex and index buffers) may hold, MB, per preset.
 * Measured at a mission start (M11, WebGL2): Low 82, Medium 139, High 169. A mission that passes it
 * logs one warning (a leak across a stage swap, or a pack at the wrong tier shows here first).
 */
export const GPU_BUDGET_MB: Readonly<Record<string, number>> = {
  low: 160,
  medium: 260,
  high: 420,
  ultra: 640,
};

const mb = (bytes: number | undefined): number => Math.round(((bytes ?? 0) / 1048576) * 10) / 10;

export class RenderSystem {
  readonly scene = new Scene();
  readonly camera: PerspectiveCamera;
  readonly sky: SkyRig;
  readonly dynres: DynamicResolution;
  /**
   * Camera override (E-25): `cameras.claim(provider, options)` takes the camera for a cutscene or a
   * debug shot and gives it back on release; see camera-director.ts.
   */
  readonly cameras = new CameraDirector();
  /**
   * The reduced-resolution particle layer (presets with `particleScale` below 1), or null:
   * then particles go into `scene`. Particle materials that draw here sample
   * `particleDepth` (the scene pass depth) for occlusion.
   */
  readonly particles: Scene | null;
  readonly particleDepth: TextureNode;
  /** GPU ms of the last resolved frame (`trackTimestamp` only), else null. */
  gpuMs: number | null = null;
  status: RenderStatus = 'starting';
  backend: ActiveBackend | null = null;
  framesRendered = 0;
  deviceLosses = 0;

  private renderer: WebGPURenderer | null = null;
  private post: PostPipeline | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private overlay: PerfOverlay | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private readonly conditionSources = new Map<string, Partial<ConditionState>>();
  private sunSetting: SunSetting = { date: '1775-04-19', latitude: DEFAULT_LATITUDE, hour: 7.5 };
  private recoveryAttempt = 0;
  private lastDraws = 0;
  private lastTriangles = 0;
  private fxaaOn = true;
  /** The sharpen pass after temporal AA (Medium and up); `xp=nosharpen` or the Post panel switches it off. */
  private sharpenOn = !XP.includes('nosharpen');
  private gradeValue: GradeParams | null = null;
  private exposureEV = 0;
  private readonly disposers: Array<() => void> = [];
  private overBudget = false;
  private readonly preRender = new Map<string, (camera: PerspectiveCamera) => void>();
  private readonly statSources = new Map<string, () => Record<string, unknown>>();
  private panelDisposer: (() => void) | null = null;
  private asyncPipelines: AsyncPipelines | null = null;
  private asyncCompileOn: boolean;
  /**
   * Frames still to render with blocking compiles: the first frame after a (re)build, so
   * the post quads, which compile() does not cover, are there at once rather than popping
   * in a few frames later (a blank first picture).
   */
  private syncFrames = 1;
  /** E-19: set while the post chain links in the background; the frame loop holds until then. */
  private postWarm: Promise<void> | null = null;

  constructor(
    private readonly engine: Engine,
    private readonly options: RenderSystemOptions,
  ) {
    const p = options.preset;
    this.camera = new PerspectiveCamera(70, 16 / 9, 0.1, p.viewDistance);
    this.sky = new SkyRig(this.scene, p);
    this.dynres = new DynamicResolution({
      targetMs: p.dynamicResolution.targetMs,
      min: p.dynamicResolution.min,
      max: p.dynamicResolution.max,
      initial: p.resolutionScale,
    });
    this.dynres.enabled = options.fixedScale !== true;
    const xs = /scale=([\d.]+)/.exec(XP);
    if (xs) {
      this.dynres.configure({ min: 0.3 });
      this.dynres.reset(Number(xs[1]));
    }
    this.asyncCompileOn = options.asyncCompile !== false;
    this.setSun(this.sunSetting);
    // Placeholder until the pipeline points it at its scene pass depth.
    this.particleDepth = texture(new DepthTexture(1, 1));
    if (PARTICLE_SCALE[p.id] < 1) {
      this.particles = new Scene();
      this.particles.name = 'particles';
      this.particles.fogNode = this.scene.fogNode;
    } else {
      this.particles = null;
    }
  }

  /** Builds canvas, renderer and pipeline, compiles shaders, then joins the frame loop. */
  async start(): Promise<void> {
    await this.buildRenderer();
    this.disposers.push(this.engine.addFrameSystem('render', (_alpha, t) => this.frame(t)));
    this.disposers.push(this.engine.addStateSection('render', () => this.state()));
    // E-21c: the player's resolution scale applies at once (Settings > Graphics).
    this.disposers.push(
      this.engine.bus.on('graphics.changed', (e) => {
        if (e.resolutionScale !== undefined) this.setPlayerScale(e.resolutionScale);
      }),
    );
    this.disposers.push(this.engine.addCommand('camera', (op, ...a) => this.cameraCommand(op, a)));
    this.disposers.push(
      this.engine.addCommand('render', (op, ms, v) => {
        if (op === 'throttle') this.setLoadThrottle(Number(ms ?? 0));
        else if (op === 'scale')
          this.setPlayerScale(ms === null || ms === undefined ? null : Number(ms));
        else if (op === 'diag') return this.diag(ms, v);
        else throw new Error(`render: unknown op ${String(op)}`);
        return undefined;
      }),
    );
    this.panelDisposer = this.registerDebugPanel();
    this.disposers.push(() => this.panelDisposer?.());
    if (this.options.showPerf) this.overlay = new PerfOverlay(this.options.host);
    const ro = new ResizeObserver(() => this.resize());
    ro.observe(this.options.host);
    this.resizeObserver = ro;
    this.status = 'running';
    this.engine.bus.emit('render.ready', {
      backend: this.backend ?? 'webgl2',
      preset: this.options.preset.id,
    });
  }

  /** The live renderer (null before start() and while recovering from device loss). */
  get gpu(): WebGPURenderer | null {
    return this.renderer;
  }

  /**
   * Compiles shaders for objects added after start() (characters loaded later). Objects
   * are drawn once their shaders are ready either way (async-pipelines.ts); this only
   * makes that happen before they are first in view. It compiles for the targets the frame
   * draws into (the scene pass with its MRT, and the particle layer): a shader built for the
   * canvas has other outputs, so the frame would build every one of them again.
   *
   * Once the frame loop runs it also waits for the shadow pass (E-12c): three's
   * `compileAsync` builds the main pass only, so the shadow-depth pipelines of new objects
   * start with the first frames that draw them. The promise resolves when no pipeline is
   * pending and the frame loop has drawn two frames since the last one started (bounded at
   * `WARM_TIMEOUT_MS`). Callers that hide a loading screen on it get nothing popping in.
   */
  compile(timeoutMs: number = COMPILE_TIMEOUT_MS): Promise<void> {
    const run = this.queueCompile();
    // E-24: bounded and never rejecting, so a loading step that awaits it cannot hang. A compile
    // that outlives the wait keeps running; the next caller queues behind it and is bounded too.
    return guardCompile(run, { timeoutMs }).then((result) => {
      // A level asks once per building and they share one run: say it once, not a hundred times.
      if (result.outcome === 'done' || this.reported.has(run)) return;
      this.reported.add(run);
      if (result.outcome === 'timed-out') {
        this.warm.compileTimeouts++;
        log.warn(`shader compile gave up after ${timeoutMs} ms; shaders build as they are drawn`);
      } else {
        this.warm.compileFailures++;
        log.warn('shader compile failed; shaders build as they are drawn', result.error);
      }
    });
  }

  private readonly reported = new WeakSet<Promise<void>>();
  private compileChain: Promise<void> = Promise.resolve();
  /** The compile that is waiting its turn (not yet started), shared by everyone who asks. */
  private queuedCompile: Promise<void> | null = null;

  /**
   * One compileAsync() at a time: three keeps a single pre-compile state, and two in flight
   * throw ("_precompilationState is null"). A compile walks the whole scene, so requests made
   * while one is waiting join it instead of queueing their own: a level places dozens of
   * buildings and men, each asking, and one walk after the current one covers them all.
   */
  private queueCompile(): Promise<void> {
    if (this.queuedCompile) return this.queuedCompile;
    const run = this.compileChain.then(() => {
      this.queuedCompile = null;
      return this.compileNow();
    });
    this.compileChain = run.catch(() => undefined);
    this.queuedCompile = run;
    return run;
  }

  /**
   * Resolves once no compile is in flight, at most `timeoutMs`. Anything that disposes meshes (a stage
   * swap) waits for it first: three polls a pending `compileAsync` program every frame, and a
   * program deleted under it is read forever (a GL error per frame, a promise that never ends).
   */
  compileSettled(timeoutMs: number = COMPILE_TIMEOUT_MS): Promise<void> {
    return guardCompile(this.compileChain, { timeoutMs }).then(() => undefined);
  }

  private async compileNow(): Promise<void> {
    const r = this.renderer;
    const post = this.post;
    if (!r || !post) return;
    // PassNode.compileAsync() points the renderer at the pass's target for as long as it runs;
    // frame() points it back at the canvas before it draws.
    await post.scenePass.compileAsync(r);
    // Not if the chain was rebuilt meanwhile: compiling its disposed pass would allocate it again.
    if (post.particlePass && this.renderer === r && this.post === post)
      await post.particlePass.compileAsync(r);
    // The picture is complete only with the post chain linked, and no frame is drawn before.
    if (this.postWarm) await this.postWarm;
    if (this.status === 'running' && this.renderer === r) await this.settleShadowPass(r);
  }

  /**
   * E-19: links the post chain's shaders without blocking, while the mission's assets load.
   * Low's chain (one quad and FXAA) is left to the first frame as before.
   */
  private warmPostChain(renderer: WebGPURenderer): void {
    const hook = this.asyncPipelines;
    const post = this.post;
    if (!hook || !post || !this.asyncCompileOn || this.options.preset.id === 'low') return;
    const t0 = performance.now();
    const run: Promise<void> = warmPost({
      pipelines: hook,
      render: () => {
        renderer.setRenderTarget(null);
        renderer.setMRT(null);
        this.sky.follow(this.camera);
        // The temporal resolve copies its history here, and three reads GL state back for a
        // copy: that waits for every program queued before it (0.6 s of the 0.8 s this
        // render took on the baseline). This picture is never seen, so its history is left.
        const copy = renderer.copyTextureToTexture;
        renderer.copyTextureToTexture = () => undefined;
        try {
          post.render();
        } finally {
          renderer.copyTextureToTexture = copy;
        }
      },
      cancelled: () => this.renderer !== renderer || this.post !== post,
      timeoutMs: COMPILE_TIMEOUT_MS,
    }).then((outcome) => {
      if (this.postWarm !== run) return;
      this.postWarm = null;
      this.warm.postMs = Math.round(performance.now() - t0);
      performance.measure('arc:post-warm', { start: t0 });
      if (outcome === 'failed' || outcome === 'timed-out')
        log.warn(`post shaders: background link ${outcome}; they build as they are drawn`);
      // What was added while frames were held pops in; a blocking first frame would link it all.
      if (outcome !== 'failed' && outcome !== 'cancelled') this.syncFrames = 0;
    });
    this.postWarm = run;
  }

  private debugClaim: CameraClaim | null = null;

  /**
   * Test and debug command (E-25): `camera 'orbit' [seconds]`, `camera 'shot' x y z lx ly lz [fov]
   * [blendSeconds]` (holds until `camera 'release'`), `camera 'release'`, `camera 'state'`.
   */
  private cameraCommand(op: unknown, a: unknown[]): unknown {
    switch (op) {
      case undefined:
      case 'state':
        break;
      case 'orbit':
        this.debugClaim?.release();
        this.debugClaim = this.cameras.orbit(Number(a[0] ?? 6), Number(a[1] ?? 8));
        break;
      case 'shot': {
        const n = a.map(Number);
        if (n.length < 6 || n.slice(0, 6).some((v) => !Number.isFinite(v)))
          throw new Error('camera shot: x y z lx ly lz [fov] [blendSeconds]');
        this.debugClaim?.release();
        const [x, y, z, lx, ly, lz, fov] = n as [
          number,
          number,
          number,
          number,
          number,
          number,
          number?,
        ];
        const blend = n[7] ?? 0;
        this.debugClaim = this.cameras.claim(() => ({ x, y, z, lx, ly, lz, fov }), {
          name: 'debug-shot',
          blendIn: blend,
          blendOut: blend,
        });
        break;
      }
      case 'release':
        this.debugClaim?.release();
        this.debugClaim = null;
        break;
      case 'clear':
        this.cameras.clear();
        this.debugClaim = null;
        break;
      default:
        throw new Error(`camera: unknown op ${String(op)}`);
    }
    return this.cameras.state();
  }

  /** Warm-up results for the debug panel and `state().render.warm`. */
  private warm = {
    runs: 0,
    lastMs: 0,
    timedOut: 0,
    compileTimeouts: 0,
    compileFailures: 0,
    postMs: 0,
  };

  /**
   * Waits for the frame loop to start (and finish building) the shadow-pass pipelines of
   * what `compileAsync` just covered. Frame-counted, so it also works when a test steps
   * frames by hand; a missing or stuck hook ends in the timeout.
   */
  private async settleShadowPass(renderer: WebGPURenderer): Promise<void> {
    const hook = this.asyncPipelines;
    if (!hook || !this.sky.sun.castShadow || !renderer.shadowMap.enabled) return;
    const t0 = performance.now();
    let seenStarted = hook.started;
    let quietFrames = 0;
    let lastFrames = this.framesRendered;
    for (;;) {
      await new Promise((res) => setTimeout(res, 16));
      if (this.renderer !== renderer) return;
      if (hook.started !== seenStarted) {
        seenStarted = hook.started;
        quietFrames = 0;
      }
      quietFrames += this.framesRendered - lastFrames;
      lastFrames = this.framesRendered;
      if (hook.pending === 0 && quietFrames >= 2) break;
      if (performance.now() - t0 > WARM_TIMEOUT_MS) {
        this.warm.timedOut++;
        break;
      }
    }
    this.warm.runs++;
    this.warm.lastMs = Math.round(performance.now() - t0);
  }

  setSun(setting: Partial<SunSetting>): void {
    this.sunSetting = { ...this.sunSetting, ...setting };
    const s = this.sunSetting;
    this.sky.setSun(sunPosition(s.date, s.latitude, s.hour));
  }

  /** The mood colour grade (E-22); null for none. Survives a pipeline rebuild and device loss. */
  setGrade(grade: GradeParams | null): void {
    this.gradeValue = grade;
    this.post?.setGrade(grade);
  }

  get grade(): GradeParams | null {
    return this.gradeValue;
  }

  /** Exposure in stops (E-22 moods): `toneMappingExposure = 2^ev`. Survives a renderer rebuild. */
  setExposure(ev: number): void {
    this.exposureEV = ev;
    if (this.renderer) this.renderer.toneMappingExposure = Math.pow(2, ev);
  }

  get exposure(): number {
    return this.exposureEV;
  }

  /**
   * Runs `fn` every frame just before the scene renders, after the camera has moved
   * (terrain LOD selection, impostor updates). Returns the remover.
   */
  addPreRender(name: string, fn: (camera: PerspectiveCamera) => void): () => void {
    this.preRender.set(name, fn);
    return () => {
      if (this.preRender.get(name) === fn) this.preRender.delete(name);
    };
  }

  /**
   * Adds a stats block (e.g. terrain nodes, draws, tris) to `state().render[name]` and to
   * the Renderer debug panel. Returns the remover.
   */
  addStats(name: string, read: () => Record<string, unknown>): () => void {
    this.statSources.set(name, read);
    this.refreshPanel();
    return () => {
      if (this.statSources.get(name) === read) {
        this.statSources.delete(name);
        this.refreshPanel();
      }
    };
  }

  /** Named sources (choice freeze, health, debug) combine by taking the strongest value. */
  setConditionSource(name: string, value: Partial<ConditionState> | null): void {
    if (value === null) this.conditionSources.delete(name);
    else this.conditionSources.set(name, value);
  }

  /** Testing aid: runs the device-lost path without losing the device. */
  simulateDeviceLoss(): void {
    this.handleDeviceLost({ api: 'debug', message: 'simulated' });
  }

  state(): Record<string, unknown> {
    const c = this.canvas;
    const extra: Record<string, unknown> = {};
    for (const [name, read] of this.statSources) extra[name] = read();
    return {
      ...extra,
      status: this.status,
      backend: this.backend,
      preset: this.options.preset.id,
      features: this.post?.features ?? [],
      scale: this.dynres.scale,
      internal: c ? `${c.width}x${c.height}` : null,
      // TAAU: the canvas is the output size; the scene pass renders at `scale` of it.
      upscaling: this.post?.upscaling ?? false,
      sceneInternal: c
        ? `${Math.floor(c.width * (this.post?.upscaling ? this.dynres.scale : 1))}x${Math.floor(c.height * (this.post?.upscaling ? this.dynres.scale : 1))}`
        : null,
      drawCalls: this.lastDraws,
      triangles: this.lastTriangles,
      // GPU resources the renderer holds now (a stage swap that leaks shows as growth here).
      memory: this.renderer
        ? {
            geometries: this.renderer.info.memory.geometries,
            textures: this.renderer.info.memory.textures,
            // Bytes the renderer tracks (textures, vertex and index buffers), in MB.
            texturesMB: mb(this.renderer.info.memory.texturesSize),
            buffersMB: mb(
              (this.renderer.info.memory.attributesSize ?? 0) +
                (this.renderer.info.memory.indexAttributesSize ?? 0),
            ),
            totalMB: mb(this.renderer.info.memory.total),
          }
        : null,
      framesRendered: this.framesRendered,
      rendererErrors: log.errorCount('renderer'),
      deviceLosses: this.deviceLosses,
      gpuMs: this.gpuMs,
      /** Smoothed CPU time of one engine frame (sim, render submit), ms. */
      cpuMs: Math.round(this.engine.stats.cpuMs * 100) / 100,
      cameraOverride: this.cameras.state(),
      asyncCompile: this.asyncPipelines
        ? {
            on: this.asyncPipelines.enabled,
            started: this.asyncPipelines.started,
            pending: this.asyncPipelines.pending,
            blocking: this.asyncPipelines.blocking,
            shadowStarted: this.asyncPipelines.shadowStarted,
            buildMs: Math.round(this.asyncPipelines.buildMs * 10) / 10,
            maxBuildMs: Math.round(this.asyncPipelines.maxBuildMs * 10) / 10,
            slowBuilds: this.asyncPipelines.slowBuilds,
            warm: { ...this.warm },
          }
        : null,
    };
  }

  dispose(): void {
    for (const d of this.disposers.splice(0)) d();
    this.resizeObserver?.disconnect();
    this.overlay?.dispose();
    this.teardownRenderer();
  }

  // --- internals -------------------------------------------------------------------

  private async buildRenderer(): Promise<void> {
    const canvas = document.createElement('canvas');
    canvas.dataset.testid = 'game-canvas';
    Object.assign(canvas.style, {
      position: 'fixed',
      inset: '0',
      width: '100%',
      height: '100%',
      display: 'block',
      zIndex: '0',
    } satisfies Partial<CSSStyleDeclaration>);
    this.options.host.prepend(canvas);
    this.canvas = canvas;

    const { renderer, backend } = await createRenderer({
      canvas,
      backend: this.options.backend,
      hdrTargets: this.options.preset.hdrTargets,
      trackTimestamp: this.options.trackTimestamp === true,
    });
    renderer.toneMapping = AgXToneMapping;
    renderer.toneMappingExposure = Math.pow(2, this.exposureEV);
    // Transparent black: the particle layer starts empty (pipeline.ts). The sky covers the
    // scene pass, so this changes nothing there.
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = this.options.preset.shadows.mapSize > 0;
    if (XP.includes('basicshadow')) renderer.shadowMap.type = BasicShadowMap;
    renderer.onDeviceLost = (info) =>
      this.handleDeviceLost({ api: info.api, message: info.message });
    this.renderer = renderer;
    this.backend = backend;
    // Pack textures: Low keeps the default (1); Medium and up take the preset's level, within the device limit.
    setTextureAnisotropy(
      this.options.preset.id === 'low' || XP.includes('noaniso')
        ? 1
        : Math.min(this.options.preset.anisotropy, renderer.getMaxAnisotropy()),
    );
    // Background pack loads that have no renderer of their own (the horse kit) read KTX2 through this one.
    setPackRenderer(renderer, tierForSize(Math.min(this.options.preset.textureTier, 1024)));
    this.asyncPipelines = installAsyncPipelines(renderer);
    this.syncFrames = 1;
    if (!this.asyncPipelines) log.info('async pipeline compile unavailable in this three build');
    if (this.options.preset.requiresWebGPU && backend !== 'webgpu') {
      // Detection (E-02) will never pick this; it only happens through a manual override.
      log.warn(`${this.options.preset.label} needs WebGPU; running it on WebGL2 anyway`);
    }
    this.post = this.makePipeline(renderer);
    this.post.setGrade(this.gradeValue);
    this.resize();
    // Compile during loading so the first real frame doesn't hitch (KHR_parallel_shader_compile).
    await this.compile();
    // Not awaited: the level loads meanwhile.
    this.warmPostChain(renderer);
  }

  private teardownRenderer(): void {
    setPackRenderer(null);
    this.postWarm = null;
    try {
      this.post?.dispose();
    } catch (error) {
      log.capture('renderer', 'warn', `pipeline dispose failed: ${String(error)}`);
    }
    try {
      void this.renderer?.dispose();
    } catch (error) {
      log.capture('renderer', 'warn', `renderer dispose failed: ${String(error)}`);
    }
    this.canvas?.remove();
    this.asyncPipelines?.uninstall();
    this.asyncPipelines = null;
    this.post = null;
    this.renderer = null;
    this.canvas = null;
  }

  private resize(): void {
    const r = this.renderer;
    if (!r) return;
    const host = this.options.host;
    const w = Math.max(1, host.clientWidth || window.innerWidth);
    const h = Math.max(1, host.clientHeight || window.innerHeight);
    r.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.applyScale();
  }

  /**
   * Low renders for a 720p output whatever the window size; the scale multiplies that.
   * On a 1080p window: 720/1080 x 0.75 = 0.5 pixel ratio, i.e. 960x540.
   */
  private applyScale(): void {
    const r = this.renderer;
    if (!r) return;
    const h = Math.max(1, this.options.host.clientHeight || window.innerHeight);
    const base = Math.min(window.devicePixelRatio || 1, this.options.preset.outputHeight / h);
    // TAAU (High, Ultra): the canvas stays at the output size and only the scene pass shrinks.
    if (this.post?.upscaling) {
      r.setPixelRatio(base);
      this.post.setRenderScale(this.dynres.scale);
    } else r.setPixelRatio(base * this.dynres.scale);
  }

  /**
   * Draws at most one frame per `ms` behind the loading screen (0 puts it back). The scene is
   * hidden then, yet every frame still draws it whole (shadows, water, post), and on the Jetson that
   * took most of the main thread from shader building and dressing. The hold lifts itself after
   * `LOAD_THROTTLE_MAX_MS`, so a missed release cannot leave the game at a few frames a second.
   */
  setLoadThrottle(ms: number): void {
    this.loadHold.set(ms, performance.now());
  }
  private readonly loadHold = new LoadHold(LOAD_THROTTLE_MAX_MS);

  /**
   * The player's resolution scale (0.5 to 1; null goes back to the preset's range). The scale is
   * also the most the dynamic resolution may use, so the pick never costs more than it says.
   */
  setPlayerScale(scale: number | null): void {
    const base = PRESETS[this.options.preset.id];
    if (scale === null) {
      this.dynres.configure({ min: base.dynamicResolution.min, max: base.dynamicResolution.max });
      this.dynres.reset(base.resolutionScale);
    } else {
      const s = Math.min(1, Math.max(0.5, scale));
      this.dynres.configure({ min: Math.min(base.dynamicResolution.min, s), max: s });
      this.dynres.reset(s);
    }
    this.applyScale();
  }

  private frame(t: FrameTime): void {
    if (this.status !== 'running' || !this.renderer || !this.post || this.postWarm) return;
    if (this.loadHold.skip(performance.now())) return;
    // A frame cap below the display rate makes every frame longer on purpose: the target follows it.
    const cap = this.engine.limiter.cap;
    const target = Math.max(this.options.preset.dynamicResolution.targetMs, cap ? 1000 / cap : 0);
    if (target !== this.dynres.targetMs) this.dynres.configure({ targetMs: target });
    if (this.dynres.update(t.realDt * 1000, t.realDt, this.engine.stats.cpuMs)) this.applyScale();

    // The choice freeze greys the picture as sim time slows.
    const freeze = (1 - this.engine.time.freeze.value) / (1 - CHOICE_FREEZE_SCALE);
    this.setConditionSource(
      'freeze',
      freeze > 0.001 ? { desaturation: 0.7 * freeze, vignette: 0.45 * freeze } : null,
    );
    this.post.setCondition(this.combinedCondition());

    // E-25: a claimed camera is in place before the sky follows it and the hooks read it.
    this.cameras.apply(this.camera, t.realDt);
    this.sky.follow(this.camera);
    for (const fn of this.preRender.values()) fn(this.camera);
    if (this.asyncPipelines) {
      this.asyncPipelines.enabled = this.asyncCompileOn && this.syncFrames <= 0;
    }
    // A compile in flight leaves the renderer on a pass's target between its steps (compileNow).
    if (this.renderer.getRenderTarget() !== null) this.renderer.setRenderTarget(null);
    if (this.renderer.getMRT() !== null) this.renderer.setMRT(null);
    const firstAt = this.framesRendered === 0 ? performance.now() : null;
    try {
      this.post.render();
      // Load profiling: what the first picture cost the main thread.
      if (firstAt !== null) performance.measure('arc:first-frame', { start: firstAt });
    } finally {
      this.cameras.restore(this.camera);
    }
    if (this.syncFrames > 0) this.syncFrames--;
    this.framesRendered++;
    if (this.framesRendered % 240 === 0) this.checkGpuBudget();
    const info = this.renderer.info.render;
    this.lastDraws = info.drawCalls;
    this.lastTriangles = info.triangles;
    if (this.options.trackTimestamp === true) this.pollTimestamps(this.renderer);

    this.overlay?.update(
      {
        fps: this.engine.stats.fps,
        frameMs: this.engine.stats.frameMs,
        backend: this.backend ?? '?',
        preset: this.options.preset.label,
        scale: this.dynres.scale,
        drawCalls: this.lastDraws,
      },
      t.realDt,
    );
  }

  /**
   * Profiling aid (`render diag`): `'list'` names the scene's top-level children, `'shadow', 0|1`
   * switches the shadow pass, `'hide', 'name:0|1'` shows or hides every child with that name or type.
   */
  /**
   * Dispose audit: what the scene still references against what the renderer holds. A renderer
   * count far above the scene's means geometries or textures were dropped without dispose().
   */
  private auditResources(): Record<string, number> {
    const geometries = new Set<unknown>();
    const materials = new Set<unknown>();
    const textures = new Set<unknown>();
    this.scene.traverse((o) => {
      const m = o as { geometry?: unknown; material?: unknown };
      if (m.geometry) geometries.add(m.geometry);
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
        if (!mat) continue;
        materials.add(mat);
        for (const v of Object.values(mat as Record<string, unknown>))
          if (v && (v as { isTexture?: boolean }).isTexture) textures.add(v);
      }
    });
    const info = this.renderer?.info.memory;
    return {
      sceneGeometries: geometries.size,
      sceneMaterials: materials.size,
      sceneTextures: textures.size,
      gpuGeometries: info?.geometries ?? 0,
      gpuTextures: info?.textures ?? 0,
    };
  }

  private watched: Map<BufferGeometry, { disposed: boolean }> | null = null;
  private watchedTextures: Map<Texture, { disposed: boolean; from?: string[] }> | null = null;

  /**
   * Debug: `render diag watch` starts recording every geometry the renderer uploads from then on;
   * `render diag watch report` (or `reap`, which also disposes them) lists the ones that were never disposed and are no longer in the
   * scene (leaks), grouped by shape. It wraps a private renderer method, so it is a probe tool only.
   */
  private watchGeometries(report: boolean, reap = false): unknown {
    const geoms = (
      this.renderer as unknown as {
        _geometries?: { initGeometry: (g: BufferGeometry) => void };
      } | null
    )?._geometries;
    if (!geoms) return null;
    if (!report) {
      if (!this.watched) {
        const seen = new Map<BufferGeometry, { disposed: boolean }>();
        this.watched = seen;
        const seenTex = new Map<Texture, { disposed: boolean; from?: string[] }>();
        this.watchedTextures = seenTex;
        const info = this.renderer?.info as unknown as { createTexture: (t: Texture) => void };
        const createTexture = info.createTexture.bind(info);
        info.createTexture = (tex: Texture): void => {
          const entry = { disposed: false, from: new Error().stack?.split('\n').slice(2, 14) };
          seenTex.set(tex, entry);
          tex.addEventListener('dispose', () => (entry.disposed = true));
          createTexture(tex);
        };
        const init = geoms.initGeometry.bind(geoms);
        geoms.initGeometry = (g: BufferGeometry): void => {
          const entry = { disposed: false };
          seen.set(g, entry);
          g.addEventListener('dispose', () => (entry.disposed = true));
          init(g);
        };
      }
      return this.watched.size;
    }
    const inScene = new Set<unknown>();
    this.scene.traverse((o) => {
      const g = (o as { geometry?: unknown }).geometry;
      if (g) inScene.add(g);
    });
    const sceneTextures = new Set<unknown>();
    this.scene.traverse((o) => {
      const m = (o as { material?: unknown }).material;
      for (const mat of Array.isArray(m) ? m : [m])
        if (mat)
          for (const v of Object.values(mat as Record<string, unknown>))
            if (v && (v as { isTexture?: boolean }).isTexture) sceneTextures.add(v);
    });
    const texGroups = new Map<string, number>();
    const texFrom = new Map<string, string[]>();
    let texOrphans = 0;
    for (const [tx, e] of this.watchedTextures ?? []) {
      if (e.disposed || sceneTextures.has(tx)) continue;
      texOrphans++;
      const img = tx.image as { width?: number; height?: number } | null;
      const key = `${tx.constructor.name} ${tx.name || '-'} ${img?.width ?? 0}x${img?.height ?? 0} ${tx.isRenderTargetTexture ? 'rt' : ''}`;
      texGroups.set(key, (texGroups.get(key) ?? 0) + 1);
      // One creation stack per group (readable in a `--minify false` build).
      if (e.from && !texFrom.has(key))
        texFrom.set(
          key,
          e.from.map((l) => l.trim()),
        );
    }
    const groups = new Map<string, number>();
    let orphans = 0;
    for (const [g, e] of this.watched ?? []) {
      if (e.disposed || inScene.has(g)) continue;
      orphans++;
      if (reap) g.dispose();
      const key = `${g.type} ${g.name || '-'} ${g.getAttribute('position')?.count ?? 0}v ${g.index?.count ?? 0}i ${Object.keys(g.attributes).join('+')}`;
      groups.set(key, (groups.get(key) ?? 0) + 1);
    }
    return {
      watched: this.watched?.size ?? 0,
      orphans,
      textureOrphans: texOrphans,
      textureTop: [...texGroups.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12),
      textureFrom: Object.fromEntries(texFrom),
      top: [...groups.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15),
    };
  }

  /** One warning when the renderer holds more than the preset's budget (see GPU_BUDGET_MB). */
  private checkGpuBudget(): void {
    const total = mb(this.renderer?.info.memory.total);
    const budget = GPU_BUDGET_MB[this.options.preset.id];
    if (!this.overBudget && budget !== undefined && total > budget) {
      this.overBudget = true;
      log.warn(
        `renderer memory ${total} MB is over the ${this.options.preset.label} budget of ${budget} MB`,
      );
    }
  }

  private diagBatch: StaticBatch | null = null;
  private diagBatchHidden: Object3D[] = [];

  private diag(what: unknown, value: unknown): unknown {
    if (what === 'list')
      return this.scene.children.map((c) => `${c.name || c.type}:${c.children.length}`);
    if (what === 'audit') return this.auditResources();
    if (what === 'watch')
      return this.watchGeometries(value === 'report' || value === 'reap', value === 'reap');
    if (what === 'shadow' && this.renderer) {
      this.renderer.shadowMap.enabled = value !== 0;
      return this.renderer.shadowMap.enabled;
    }
    if (what === 'cast') {
      const [name, flag] = String(value).split(':');
      let n = 0;
      for (const c of this.scene.children) {
        const id = c.name || c.type;
        if (name?.endsWith('*') ? !id.startsWith(name.slice(0, -1)) : id !== name) continue;
        c.traverse((o) => {
          if ((o as { isMesh?: boolean }).isMesh) {
            o.castShadow = flag !== '0';
            n++;
          }
        });
      }
      return n;
    }
    if (what === 'tree') {
      // `render diag tree <group>`: the children of a top-level group (name, type, meshes under it).
      const group = this.scene.children.find((c) => (c.name || c.type) === String(value));
      return (group?.children ?? []).map((c, i) => {
        let meshes = 0;
        c.traverse((o) => {
          if ((o as { isMesh?: boolean }).isMesh) meshes++;
        });
        return `${i} ${c.name || c.type} ${meshes}`;
      });
    }
    if (what === 'matrixcost') {
      // `render diag matrixcost`: ms for one `scene.updateMatrixWorld()` as the frame does it, and the node count.
      let nodes = 0;
      this.scene.traverse(() => nodes++);
      const t0 = performance.now();
      for (let i = 0; i < 100; i++) this.scene.updateMatrixWorld();
      return { ms: Math.round(((performance.now() - t0) / 100) * 1000) / 1000, nodes };
    }
    if (what === 'batch') {
      // `render diag batch <group>:<name prefix>` merges the visible children whose name starts with the
      // prefix into per-material meshes (static-batch.ts) and hides them; `batch off` undoes it.
      this.diagBatch?.dispose();
      for (const o of this.diagBatchHidden) o.visible = true;
      this.diagBatchHidden = [];
      this.diagBatch = null;
      if (value === 'off') return 'off';
      const [name, prefix, cellM] = String(value).split(':');
      const parent = this.scene.children.find((c) => (c.name || c.type) === name);
      const roots = (parent?.children ?? []).filter(
        (c) => c.visible && c.name.startsWith(prefix ?? ''),
      );
      const batch = batchStatic(roots, Number(cellM) || undefined);
      for (const r of roots) r.visible = false;
      this.diagBatchHidden = roots;
      this.diagBatch = batch;
      this.scene.add(batch.group);
      return {
        roots: roots.length,
        sources: batch.sources,
        merged: batch.merged,
        skipped: batch.skipped,
      };
    }
    if (what === 'meshes') {
      // `render diag meshes <name prefix>`: the visible meshes (name, triangles) of each matching top-level group.
      const out: string[] = [];
      for (const c of this.scene.children) {
        if (!(c.name || c.type).startsWith(String(value))) continue;
        const parts: string[] = [];
        c.traverseVisible((o) => {
          const m = o as Mesh;
          if (m.isMesh !== true) return;
          const g = m.geometry;
          const map = (m.material as { map?: Texture | null }).map?.name;
          const tris = Math.round((g.index?.count ?? g.getAttribute('position').count) / 3);
          parts.push(`${m.name}:${tris}${map ? `:${map}` : ''}`);
        });
        out.push(
          `${c.name} @${c.position.x.toFixed(0)},${c.position.z.toFixed(0)} ${parts.join(' ')}`,
        );
      }
      return out;
    }
    if (what === 'bloom') {
      // `render diag bloom <knee>:<cap>:<strength>`: tries the bloom window live (Medium and up).
      const [knee, cap, strength] = String(value).split(':').map(Number);
      if (knee! >= 0) bloomTune.knee.value = knee!;
      if (cap! >= 0) bloomTune.cap.value = cap!;
      if (strength! >= 0 && bloomTune.strength) bloomTune.strength.value = strength!;
      return {
        knee: bloomTune.knee.value,
        cap: bloomTune.cap.value,
        strength: bloomTune.strength?.value,
      };
    }
    if (what === 'edgehaze') {
      // `render diag edgehaze <width>:<near>:<full>:<strength>`: tries the map-edge haze live.
      const [width, near, full, strength] = String(value).split(':').map(Number);
      const u = this.sky.edgeHaze;
      if (width! > 0) u.width.value = width!;
      if (near! >= 0) u.near.value = near!;
      if (full! > 0) u.full.value = full!;
      if (strength! >= 0) u.strength.value = strength!;
      return {
        width: u.width.value,
        near: u.near.value,
        full: u.full.value,
        strength: u.strength.value,
      };
    }
    if (what === 'freeze') {
      // `render diag freeze <group>:<0|1>`: freezes (1) or thaws (0) every transform under a top-level group.
      const [name, flag] = String(value).split(':');
      const group = this.scene.children.find((c) => (c.name || c.type) === name);
      if (!group) return 0;
      return flag === '0' ? thawStatic(group) : freezeStatic(group);
    }
    if (what === 'hidechild') {
      // `render diag hidechild <group>:<index>:<0|1>`: shows or hides one child of a top-level group.
      const [name, index, flag] = String(value).split(':');
      const group = this.scene.children.find((c) => (c.name || c.type) === name);
      const child = group?.children[Number(index)];
      if (child) child.visible = flag !== '0';
      return child !== undefined;
    }
    if (what === 'hide') {
      const [name, flag] = String(value).split(':');
      let n = 0;
      for (const c of this.scene.children) {
        const id = c.name || c.type;
        if (name?.endsWith('*') ? id.startsWith(name.slice(0, -1)) : id === name) {
          c.visible = flag !== '0';
          n++;
        }
      }
      return n;
    }
    return null;
  }

  private combinedCondition(): ConditionState {
    const out: ConditionState = { desaturation: 0, vignette: 0, blur: 0 };
    for (const v of this.conditionSources.values()) {
      out.desaturation = Math.max(out.desaturation, v.desaturation ?? 0);
      out.vignette = Math.max(out.vignette, v.vignette ?? 0);
      out.blur = Math.max(out.blur, v.blur ?? 0);
    }
    return out;
  }

  private handleDeviceLost(info: { api: string; message: string }): void {
    if (this.status === 'lost' || this.status === 'recovering' || this.status === 'failed') return;
    this.status = 'lost';
    this.deviceLosses++;
    log.warn(`graphics device lost (${info.api}): ${info.message}`);
    this.engine.bus.emit('render.deviceLost', { api: info.api, message: info.message });
    setTimeout(() => void this.recover(), RECOVERY_DELAY_MS);
  }

  private async recover(): Promise<void> {
    this.status = 'recovering';
    this.teardownRenderer();
    for (let attempt = 1; attempt <= MAX_RECOVERY_ATTEMPTS; attempt++) {
      this.recoveryAttempt = attempt;
      try {
        await this.buildRenderer();
        this.status = 'running';
        this.engine.bus.emit('render.recovered', { backend: this.backend ?? 'webgl2', attempt });
        return;
      } catch (error) {
        log.warn(`renderer rebuild ${attempt} failed`, error);
        this.teardownRenderer();
        await new Promise((r) => setTimeout(r, RECOVERY_DELAY_MS * attempt));
      }
    }
    this.status = 'failed';
    this.engine.bus.emit('render.failed', {
      message: 'the graphics device could not be restarted',
    });
  }

  private rebuildPipeline(): void {
    if (!this.renderer) return;
    this.post?.dispose();
    this.post = this.makePipeline(this.renderer);
    this.post.setGrade(this.gradeValue);
    this.applyScale();
    this.syncFrames = 1;
    // A warm-up of the replaced chain no longer holds the frames.
    this.postWarm = null;
  }

  private makePipeline(renderer: WebGPURenderer): PostPipeline {
    const layer: ParticleLayer | null = this.particles
      ? {
          scene: this.particles,
          scale: PARTICLE_SCALE[this.options.preset.id],
          depth: this.particleDepth,
        }
      : null;
    let preset = this.options.preset;
    if (XP.includes('nogtao') || XP.includes('nobloom') || XP.includes('fxaaonly')) {
      preset = {
        ...preset,
        post: {
          ...preset.post,
          gtao: preset.post.gtao && !XP.includes('nogtao'),
          bloom: preset.post.bloom && !XP.includes('nobloom'),
        },
        antiAliasing: XP.includes('fxaaonly') ? 'fxaa' : preset.antiAliasing,
      };
    }
    return buildPipeline(
      renderer,
      this.scene,
      this.camera,
      preset,
      {
        fxaa: this.fxaaOn,
        sharpen: this.sharpenOn,
        taau: !XP.includes('notaau'),
        renderScale: this.dynres.scale,
      },
      layer,
    );
  }

  private timestampPending = false;

  /** Reads the GPU time of finished frames without waiting on them (`trackTimestamp`). */
  private pollTimestamps(renderer: WebGPURenderer): void {
    if (this.timestampPending) return;
    this.timestampPending = true;
    renderer
      .resolveTimestampsAsync('render')
      .then((ms) => {
        if (typeof ms === 'number' && Number.isFinite(ms) && ms > 0) this.gpuMs = ms;
      })
      .catch(() => undefined)
      .finally(() => (this.timestampPending = false));
  }

  /** Rebuilds the Renderer panel (only once started; before that start() builds it). */
  private refreshPanel(): void {
    if (!this.panelDisposer) return;
    this.panelDisposer();
    this.panelDisposer = this.registerDebugPanel();
  }

  private registerDebugPanel(): () => void {
    const debugCondition: ConditionState = { desaturation: 0, vignette: 0, blur: 0 };
    return this.engine.debug.register('Renderer', (ui) => {
      ui.text('backend', () => `${this.backend ?? '?'} (${this.status})`);
      ui.text('preset', () => this.options.preset.label);
      ui.text('post', () => (this.post?.features ?? []).join(' '));
      ui.text('internal', () => (this.canvas ? `${this.canvas.width}x${this.canvas.height}` : '-'));
      ui.number('draw calls', () => this.lastDraws);
      ui.number('triangles', () => this.lastTriangles);
      if (this.options.trackTimestamp === true) {
        ui.number('gpu ms', () => Math.round((this.gpuMs ?? 0) * 100) / 100);
      }
      ui.number('renderer errors', () => log.errorCount('renderer'));
      const shaders = ui.folder('Shader compile');
      shaders.toggle(
        'async (render path)',
        () => this.asyncCompileOn,
        (v) => (this.asyncCompileOn = v),
      );
      shaders.number('async started', () => this.asyncPipelines?.started ?? 0);
      shaders.number('async pending', () => this.asyncPipelines?.pending ?? 0);
      shaders.number('blocking builds', () => this.asyncPipelines?.blocking ?? 0);
      shaders.number('shadow-pass starts', () => this.asyncPipelines?.shadowStarted ?? 0);
      shaders.number('build CPU ms', () => Math.round(this.asyncPipelines?.buildMs ?? 0));
      shaders.number(
        'longest build ms',
        () => Math.round((this.asyncPipelines?.maxBuildMs ?? 0) * 10) / 10,
      );
      shaders.number('builds over 8 ms', () => this.asyncPipelines?.slowBuilds ?? 0);
      shaders.text(
        'shadow warm runs / last ms / timeouts',
        () => `${this.warm.runs} / ${this.warm.lastMs} / ${this.warm.timedOut}`,
      );
      shaders.number('post chain background link, ms (E-19)', () => this.warm.postMs);
      shaders.text(
        'compile timeouts / failures (E-24)',
        () => `${this.warm.compileTimeouts} / ${this.warm.compileFailures}`,
      );
      shaders.button('reset build timers', () => this.asyncPipelines?.resetTimers());
      shaders.button('compile scene now', () => void this.compile());
      const res = ui.folder('Resolution');
      res.toggle(
        'dynamic',
        () => this.dynres.enabled,
        (v) => (this.dynres.enabled = v),
      );
      res.number(
        'scale',
        () => this.dynres.scale,
        (v) => {
          this.dynres.enabled = false;
          this.dynres.reset(v);
          this.applyScale();
        },
        { min: 0.5, max: 1, step: 0.05 },
      );
      res.number('avg frame ms', () => Math.round((this.dynres.averageMs ?? 0) * 10) / 10);
      const cam = ui.folder('Camera override');
      cam.text('claims', () => {
        const s = this.cameras.state();
        if (s.claims.length === 0) return 'none';
        return s.claims
          .map((c) => `${c.name} ${c.weight.toFixed(2)}${c.released ? ' out' : ''}`)
          .join(', ');
      });
      cam.number('frames applied', () => this.cameras.state().framesApplied);
      cam.number('objects out of shot', () => this.cameras.state().hidden);
      cam.button('test orbit (6 s)', () => this.cameraCommand('orbit', []));
      cam.button('release all (cut)', () => this.cameras.clear());
      const sky = ui.folder('Sky & fog');
      sky.number(
        'solar hour',
        () => this.sunSetting.hour,
        (v) => this.setSun({ hour: v }),
        { min: 0, max: 24, step: 0.25 },
      );
      sky.number('sun elevation', () => Math.round(this.sky.elevation * 10) / 10);
      sky.number(
        'fog density',
        () => this.sky.fogDensity.value,
        (v) => this.sky.setFog({ density: v }),
        { min: 0, max: 0.002, step: 0.00005 },
      );
      sky.number(
        'fog height',
        () => this.sky.fogHeight.value,
        (v) => this.sky.setFog({ height: v }),
        { min: 0, max: 120, step: 1 },
      );
      const post = ui.folder('Post');
      post.toggle(
        'fxaa',
        () => this.fxaaOn,
        (v) => {
          this.fxaaOn = v;
          this.rebuildPipeline();
        },
      );
      post.toggle(
        'sharpen (traa)',
        () => this.sharpenOn,
        (v) => {
          this.sharpenOn = v;
          this.rebuildPipeline();
        },
      );
      for (const key of ['desaturation', 'vignette', 'blur'] as const) {
        post.number(
          key,
          () => debugCondition[key],
          (v) => {
            debugCondition[key] = v;
            this.setConditionSource('debug', { ...debugCondition });
          },
          { min: 0, max: 1, step: 0.05 },
        );
      }
      for (const [name, read] of this.statSources) {
        const f = ui.folder(name[0]!.toUpperCase() + name.slice(1));
        for (const [key, value] of Object.entries(read())) {
          if (typeof value === 'number') f.number(key, () => Number(read()[key] ?? 0));
          else f.text(key, () => JSON.stringify(read()[key]));
        }
      }
      ui.button('simulate device loss', () => this.simulateDeviceLoss());
      ui.text('recovery attempts', () => String(this.recoveryAttempt));
    });
  }
}
