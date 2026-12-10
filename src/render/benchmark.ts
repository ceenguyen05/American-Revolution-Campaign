/**
 * Warm-up benchmark scene (ADR 0005 §3 step 2, E-02b). A detached 960x540 canvas renders a
 * fixed reference scene built from engine code: a splat-shaded terrain patch (noise in the
 * fragment stage), 300 separate prop draws, 20 k alpha-tested grass cards, one shadowed 1024
 * sun, and the Low preset's post chain (AgX, condition grade, FXAA). The score is the median
 * GPU time per frame (timestamp queries), or wall time per frame behind a pixel readback
 * where the browser hides the timer (Firefox, Safari).
 *
 * Bounded and safe: the whole run (renderer start, compile, frames) is cut off at
 * `budgetMs` by `runBounded`; a lost device or context, a throw or a hung start ends in a
 * status, never a rejection or a wait. Whatever ran is disposed, also after a cut-off.
 * Scoring, thresholds and the decision to run at all are in core/capabilities/benchmark.ts.
 *
 * This file is a lazy chunk: nothing imports it statically (graphics.ts imports it on demand).
 */
import {
  AgXToneMapping,
  BoxGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshLambertNodeMaterial,
  MeshStandardNodeMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Scene,
  Vector3,
  type BufferGeometry,
  type Material,
  type WebGPURenderer,
} from 'three/webgpu';
import {
  abs,
  color,
  float,
  mix,
  mx_fractal_noise_float,
  positionWorld,
  smoothstep,
  step,
  uv,
} from 'three/tsl';
import {
  BENCH_HEIGHT,
  BENCH_MAX_SAMPLES,
  BENCH_MIN_SAMPLES,
  BENCH_SAMPLE_WINDOW_MS,
  BENCH_WARMUP_FRAMES,
  BENCH_WIDTH,
  runBounded,
  type BenchControl,
  type BenchMethod,
  type BenchRun,
  type BenchRunner,
} from '../core/capabilities/benchmark';
import type { BackendId } from '../core/capabilities/picker';
import { PRESETS } from '../core/presets';
import { buildPipeline, type PostPipeline } from './pipeline';
import { createRenderer } from './renderer';

/** Draw counts of the reference scene (ADR 0005 §3). */
export const BENCH_SCENE = { props: 300, grassCards: 20_000 } as const;
/** Frames timed in one readback batch (wall-clock method). */
const READBACK_BATCH = 3;
/** Consecutive empty timestamp reads before falling back to the readback method. */
const MAX_TIMESTAMP_MISSES = 3;
/** Margin before the hard deadline at which sampling stops on its own, ms. */
const SOFT_MARGIN_MS = 100;
/** Longest a cut-off run waits for its shader compile to settle before tearing down, ms. */
const TEARDOWN_WAIT_MS = 3000;

interface Timing {
  initMs: number;
  compileMs: number;
  method: BenchMethod | null;
  backend: BackendId;
}

interface Measured {
  samplesMs: number[];
  note: string;
}

export const runBenchmark: BenchRunner = async (options) => {
  const t0 = performance.now();
  const timing: Timing = {
    initMs: 0,
    compileMs: 0,
    method: null,
    backend: options.backend,
  };
  const result = await runBounded((ctl) => measure(ctl, options, t0, timing), {
    deadlineMs: options.budgetMs,
  });
  const totalMs = performance.now() - t0;
  const base = {
    backend: timing.backend,
    method: timing.method,
    initMs: timing.initMs,
    compileMs: timing.compileMs,
    totalMs,
  };
  switch (result.kind) {
    case 'done':
      return {
        ...base,
        status: result.value.samplesMs.length >= BENCH_MIN_SAMPLES ? 'ok' : 'timeout',
        samplesMs: result.value.samplesMs,
        message: result.value.note,
      } satisfies BenchRun;
    case 'timeout':
      return { ...base, status: 'timeout', samplesMs: [], message: 'deadline' } satisfies BenchRun;
    case 'lost':
      return {
        ...base,
        status: 'device-lost',
        samplesMs: [],
        message: result.message,
      } satisfies BenchRun;
    case 'error':
      return {
        ...base,
        status: 'error',
        samplesMs: [],
        message: result.message,
      } satisfies BenchRun;
  }
};

async function measure(
  ctl: BenchControl,
  options: Parameters<BenchRunner>[0],
  t0: number,
  timing: Timing,
): Promise<Measured> {
  if (typeof document === 'undefined') throw new Error('no document');
  const canvas = document.createElement('canvas');
  canvas.width = BENCH_WIDTH;
  canvas.height = BENCH_HEIGHT;

  const cleanups: Array<() => void> = [];
  let disposed = false;
  /** The shader compile in flight, if any (E-24): tearing the scene down under it breaks three. */
  let compiling: Promise<unknown> | null = null;
  const teardown = (): void => {
    for (const fn of cleanups.splice(0).reverse()) {
      try {
        fn();
      } catch {
        // Best effort: the run is over either way.
      }
    }
  };
  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    const pending = compiling;
    if (!pending) {
      teardown();
      return;
    }
    // A cut-off while `compileAsync` still polls its programs: three reads a program that
    // disposal has deleted (an uncaught error in its next animation frame). Wait for the compile
    // to settle, at most `TEARDOWN_WAIT_MS`, then tear down.
    const timer = setTimeout(teardown, TEARDOWN_WAIT_MS);
    const done = (): void => {
      clearTimeout(timer);
      teardown();
    };
    pending.then(done, done);
  };
  ctl.onAbort(dispose);

  try {
    const initStart = performance.now();
    const created = await createRenderer({
      canvas,
      backend: options.backend,
      hdrTargets: options.hdrTargets,
      trackTimestamp: true,
    });
    const renderer = created.renderer;
    timing.backend = created.backend;
    timing.initMs = performance.now() - initStart;
    // From here on anything built is torn down by `dispose`, also after a cut-off.
    cleanups.push(() => releaseRenderer(renderer, canvas));
    if (ctl.aborted) throw new Error('aborted');

    const onContextLost = (): void => ctl.lost('graphics context lost');
    canvas.addEventListener('webglcontextlost', onContextLost);
    cleanups.push(() => canvas.removeEventListener('webglcontextlost', onContextLost));
    renderer.onDeviceLost = (info) => ctl.lost(info.message || 'graphics device lost');

    renderer.toneMapping = AgXToneMapping;
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = true;
    renderer.setPixelRatio(1);
    renderer.setSize(BENCH_WIDTH, BENCH_HEIGHT, false);

    const sceneBuilt = buildScene();
    cleanups.push(sceneBuilt.dispose);
    const post = buildPipeline(renderer, sceneBuilt.scene, sceneBuilt.camera, PRESETS.low);
    cleanups.push(() => post.dispose());

    // Compile and warm-up: recorded, never part of the score.
    const compileStart = performance.now();
    compiling = renderer.compileAsync(sceneBuilt.scene, sceneBuilt.camera);
    try {
      await compiling;
    } finally {
      compiling = null;
    }
    if (ctl.aborted) throw new Error('aborted');
    for (let i = 0; i < BENCH_WARMUP_FRAMES; i++) post.render();
    await forceCompletion(renderer, post);
    await flushTimestamps(renderer);
    timing.compileMs = performance.now() - compileStart;

    const stopAt = t0 + options.budgetMs - SOFT_MARGIN_MS;
    return await sample(ctl, renderer, post, timing, stopAt);
  } finally {
    dispose();
  }
}

async function sample(
  ctl: BenchControl,
  renderer: WebGPURenderer,
  post: PostPipeline,
  timing: Timing,
  stopAt: number,
): Promise<Measured> {
  const samples: number[] = [];
  const windowEnd = performance.now() + BENCH_SAMPLE_WINDOW_MS;
  let timestamps = (renderer.backend as { trackTimestamp?: boolean }).trackTimestamp === true;
  let misses = 0;
  const notes: string[] = [];
  timing.method = timestamps ? 'timestamp' : 'readback';

  while (samples.length < BENCH_MAX_SAMPLES && !ctl.aborted) {
    const now = performance.now();
    if (now >= stopAt) {
      notes.push('soft deadline');
      break;
    }
    if (now >= windowEnd && samples.length >= BENCH_MIN_SAMPLES) break;
    if (timestamps) {
      post.render();
      const ms = await renderer.resolveTimestampsAsync('render');
      if (typeof ms === 'number' && Number.isFinite(ms) && ms > 0) {
        samples.push(ms);
        misses = 0;
      } else if (++misses >= MAX_TIMESTAMP_MISSES) {
        // The timer is masked or unsupported here: time frames behind a readback instead.
        timestamps = false;
        timing.method = 'readback';
        notes.push('no timestamps');
        await flushTimestamps(renderer);
      }
    } else {
      const start = performance.now();
      for (let i = 0; i < READBACK_BATCH; i++) post.render();
      await forceCompletion(renderer, post);
      samples.push((performance.now() - start) / READBACK_BATCH);
    }
  }
  return { samplesMs: samples, note: notes.join(', ') };
}

/** Waits until the GPU has finished what was submitted (a 1x1 readback of the scene target). */
async function forceCompletion(renderer: WebGPURenderer, post: PostPipeline): Promise<void> {
  try {
    await renderer.readRenderTargetPixelsAsync(post.scenePass.renderTarget, 0, 0, 1, 1);
  } catch {
    // Some targets cannot be read back; the caller's timing then covers submission only.
  }
}

/** Drops timestamp queries recorded so far (warm-up frames) without using the numbers. */
async function flushTimestamps(renderer: WebGPURenderer): Promise<void> {
  if ((renderer.backend as { trackTimestamp?: boolean }).trackTimestamp !== true) return;
  try {
    await renderer.resolveTimestampsAsync('render');
  } catch {
    // Not available: the sampling loop falls back to the readback method.
  }
}

function releaseRenderer(renderer: WebGPURenderer, canvas: HTMLCanvasElement): void {
  // Silence our own loss handlers first: tearing the context down is not a lost device.
  renderer.onDeviceLost = () => undefined;
  const gl = (renderer.backend as { gl?: WebGL2RenderingContext }).gl;
  try {
    renderer.dispose();
  } finally {
    // Browsers keep a limited number of live WebGL contexts: give this one back at once.
    gl?.getExtension?.('WEBGL_lose_context')?.loseContext();
    canvas.width = 0;
    canvas.height = 0;
  }
}

// --- the reference scene ------------------------------------------------------------------

interface BuiltScene {
  scene: Scene;
  camera: PerspectiveCamera;
  dispose: () => void;
}

/** Small seeded generator: the scene is identical on every run and machine. */
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildScene(): BuiltScene {
  const rnd = lcg(0x5eed);
  const scene = new Scene();
  scene.background = new Color(0x8fb0d8);
  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];

  // Terrain patch: 18 k triangles, three-octave noise splat in the fragment stage.
  const groundGeometry = new PlaneGeometry(240, 240, 96, 96).rotateX(-Math.PI / 2);
  const noise = mx_fractal_noise_float(positionWorld.mul(0.18), 3, 2, 0.5);
  const fine = mx_fractal_noise_float(positionWorld.mul(1.7), 2, 2, 0.5);
  const ground = new MeshStandardNodeMaterial();
  ground.colorNode = mix(
    mix(color(0x4a5a2c), color(0x7a6a46), smoothstep(-0.2, 0.3, noise)),
    color(0x2f3a1d),
    smoothstep(0.1, 0.6, fine.abs()),
  );
  ground.roughness = 0.95;
  ground.metalness = 0;
  const groundMesh = new Mesh(groundGeometry, ground);
  groundMesh.receiveShadow = true;
  scene.add(groundMesh);
  geometries.push(groundGeometry);
  materials.push(ground);

  // 300 props as separate draws (two shared materials), shadow casters and receivers.
  const boxGeometry = new BoxGeometry(1, 1, 1);
  const woodA = new MeshStandardNodeMaterial({ color: 0x6b5236, roughness: 0.9 });
  const woodB = new MeshStandardNodeMaterial({ color: 0x8a8a82, roughness: 0.85 });
  geometries.push(boxGeometry);
  materials.push(woodA, woodB);
  for (let i = 0; i < BENCH_SCENE.props; i++) {
    const m = new Mesh(boxGeometry, i % 3 === 0 ? woodB : woodA);
    const h = 0.4 + rnd() * 2.2;
    m.scale.set(0.5 + rnd() * 1.6, h, 0.5 + rnd() * 1.6);
    m.position.set((rnd() - 0.5) * 70, h / 2, -4 - rnd() * 66);
    m.rotation.y = rnd() * Math.PI;
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
  }

  // 20 k alpha-tested grass cards, dense in front of the camera (overdraw is the point).
  const cardGeometry = new PlaneGeometry(0.35, 0.6).translate(0, 0.3, 0);
  const grassMaterial = new MeshLambertNodeMaterial();
  grassMaterial.side = DoubleSide;
  const halfWidth = float(0.5).mul(float(1).sub(uv().y.mul(0.85)));
  grassMaterial.colorNode = mix(color(0x3d4d27), color(0x9aac55), uv().y);
  grassMaterial.opacityNode = step(abs(uv().x.sub(0.5)), halfWidth);
  grassMaterial.alphaTest = 0.5;
  const grass = new InstancedMesh(cardGeometry, grassMaterial, BENCH_SCENE.grassCards);
  const matrix = new Matrix4();
  const quat = new Quaternion();
  const axis = new Vector3(0, 1, 0);
  const pos = new Vector3();
  const scale = new Vector3();
  for (let i = 0; i < BENCH_SCENE.grassCards; i++) {
    pos.set((rnd() - 0.5) * 44, 0, -2 - rnd() * 38);
    quat.setFromAxisAngle(axis, rnd() * Math.PI * 2);
    const s = 0.8 + rnd() * 0.7;
    scale.set(s, s, s);
    grass.setMatrixAt(i, matrix.compose(pos, quat, scale));
  }
  grass.instanceMatrix.needsUpdate = true;
  grass.frustumCulled = false;
  scene.add(grass);
  geometries.push(cardGeometry);
  materials.push(grassMaterial);

  // One shadowed sun (1024^2 over about 90 m) and a hemisphere fill.
  const sun = new DirectionalLight(0xfff1d6, 3);
  sun.position.set(30, 50, 20);
  sun.target.position.set(0, 0, -25);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const cam = sun.shadow.camera;
  cam.left = -45;
  cam.right = 45;
  cam.top = 45;
  cam.bottom = -45;
  cam.near = 1;
  cam.far = 140;
  sun.shadow.bias = -0.0005;
  scene.add(sun, sun.target, new HemisphereLight(0x9db4d0, 0x4a4a30, 0.6));

  const camera = new PerspectiveCamera(70, BENCH_WIDTH / BENCH_HEIGHT, 0.1, 300);
  camera.position.set(0, 1.7, 0);
  camera.lookAt(0, 1.2, -30);
  camera.updateMatrixWorld();

  return {
    scene,
    camera,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      grass.dispose();
      sun.shadow.dispose();
    },
  };
}
