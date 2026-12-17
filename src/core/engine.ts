/**
 * Engine spine: one frame = advance time channels -> run fixed steps on scaled time ->
 * frame systems with the interpolation alpha -> flush queued events.
 *
 * Normal play steps from wall time. Test mode (`?test=1`) never steps on its own: the test
 * hook advances exact step counts, so runs are identical on any machine. With
 * `&autostep=1` it advances exactly one step per frame instead.
 */
import { ControlLocks } from './controls';
import { registerCoreDebugPanels } from './debug/core-panels';
import { DebugRegistry } from './debug/registry';
import { storePreviousTransforms } from './ecs/transform';
import { createEngineWorld, entityCount, type EngineWorld } from './ecs/world';
import { EventBus } from './events';
import { parseFlags, type EngineFlags } from './flags';
import type { GameEvents } from './game-events';
import { log } from './log';
import { ScriptedInput } from './input-script';
import { FIXED_DT, FixedStepAccumulator } from './loop';
import { FrameLimiter } from './frame-cap';
import { createRng, type Rng } from './rng';
import { TimeChannels, type FrameTime } from './time';

export interface Scheduler {
  request(callback: (nowMs: number) => void): number;
  cancel(handle: number): void;
}

export const animationFrameScheduler: Scheduler = {
  request: (callback) => requestAnimationFrame(callback),
  cancel: (handle) => cancelAnimationFrame(handle),
};

export type EngineStepSystem = (world: EngineWorld, dt: number, engine: Engine) => void;
export type EngineFrameSystem = (alpha: number, time: FrameTime, engine: Engine) => void;

export interface EngineOptions {
  flags: EngineFlags;
  /** Defaults to requestAnimationFrame. Pass null to drive `frame()` by hand (unit tests). */
  scheduler?: Scheduler | null;
}

export interface EngineStats {
  frames: number;
  fps: number;
  frameMs: number;
  /** Main-thread ms the last frames spent in `frame()` (moving average): sim, systems and render submit. */
  cpuMs: number;
  stepsLastFrame: number;
  alpha: number;
  droppedSeconds: number;
}

/** What the test hook and the debug panel report. Plain JSON. */
export interface EngineState {
  ready: boolean;
  frames: number;
  steps: number;
  /** steps x FIXED_DT: the authoritative sim clock. */
  simSeconds: number;
  realSeconds: number;
  simScale: number;
  /** The sim is stopped by the pause menu or by a hold. */
  paused: boolean;
  choiceFrozen: boolean;
  seed: string;
  test: boolean;
  entities: number;
  eventsDelivered: number;
  fps: number;
  sections: Record<string, unknown>;
}

interface Named<T> {
  name: string;
  run: T;
}

const MAX_REPORTED_FRAME_ERRORS = 5;

export class Engine {
  readonly flags: EngineFlags;
  readonly bus: EventBus<GameEvents>;
  readonly time = new TimeChannels();
  readonly loop = new FixedStepAccumulator();
  readonly rng: Rng;
  readonly world: EngineWorld;
  readonly debug = new DebugRegistry();
  /** Scripted input queue (test hook, replays); the player reads it each fixed step. */
  readonly scriptedInput = new ScriptedInput();
  /** Player control locks (ADR 0012 S-41): mission holds, menus. Empty = free. */
  readonly controls = new ControlLocks();
  readonly stats: EngineStats = {
    frames: 0,
    fps: 0,
    frameMs: 0,
    cpuMs: 0,
    stepsLastFrame: 0,
    alpha: 0,
    droppedSeconds: 0,
  };

  private readonly scheduler: Scheduler | null;
  private readonly stepSystems: Array<Named<EngineStepSystem>> = [];
  private readonly frameSystems: Array<Named<EngineFrameSystem>> = [];
  private readonly sections = new Map<string, () => unknown>();
  private readonly commands = new Map<string, (...args: unknown[]) => unknown>();
  private readonly gates: Array<Promise<unknown>> = [];
  private settledGates = 0;
  private firstFrameDone = false;
  private resolveFirstFrame: () => void = () => {};
  private readonly firstFrame: Promise<void>;
  private handle: number | null = null;
  private lastNow: number | null = null;
  private frameErrors = 0;
  /** The player's or the preset's frame cap (E-21c); a test run is never capped. */
  readonly limiter = new FrameLimiter();

  constructor(options: EngineOptions) {
    this.flags = options.flags;
    this.scheduler = options.scheduler === undefined ? animationFrameScheduler : options.scheduler;
    this.bus = new EventBus<GameEvents>({
      historySize: 200,
      onError: (error, type) => log.error(`event handler failed: ${type}`, error),
    });
    this.rng = createRng(this.flags.seed);
    this.world = createEngineWorld();
    this.firstFrame = new Promise((resolve) => {
      this.resolveFirstFrame = resolve;
    });
    this.addStepSystem('transform-history', (world) => storePreviousTransforms(world));
    registerCoreDebugPanels(this);
  }

  /** Adds a system run every fixed step, after the ones already added. Returns a remover. */
  addStepSystem(name: string, run: EngineStepSystem): () => void {
    return addNamed(this.stepSystems, name, run);
  }

  /** Adds a system run every rendered frame with the interpolation alpha. Returns a remover. */
  addFrameSystem(name: string, run: EngineFrameSystem): () => void {
    return addNamed(this.frameSystems, name, run);
  }

  /** Adds a named section to `state()` (test hook and debug). Returns a remover. */
  addStateSection(name: string, read: () => unknown): () => void {
    this.sections.set(name, read);
    return () => {
      if (this.sections.get(name) === read) this.sections.delete(name);
    };
  }

  /** One named state section now, or undefined (cheaper than `state()` for a poll). */
  readSection(name: string): unknown {
    return this.sections.get(name)?.();
  }

  /**
   * Registers a named command the test hook can call (e.g. the player's `teleport`), so
   * core never imports gameplay. Returns a remover.
   */
  addCommand(name: string, run: (...args: unknown[]) => unknown): () => void {
    this.commands.set(name, run);
    return () => {
      if (this.commands.get(name) === run) this.commands.delete(name);
    };
  }

  /** Runs a registered command. Throws if nothing registered it. */
  command(name: string, ...args: unknown[]): unknown {
    const run = this.commands.get(name);
    if (!run) throw new Error(`no command named ${name}`);
    return run(...args);
  }

  hasCommand(name: string): boolean {
    return this.commands.has(name);
  }

  /** `ready()` also waits for this (renderer init, physics WASM, mission load…). */
  addReadyGate(gate: Promise<unknown>): void {
    this.gates.push(gate);
    const settle = (): void => {
      this.settledGates++;
    };
    gate.then(settle, settle);
  }

  /** Resolves after the first frame and every ready gate added so far. Rejects if a gate fails. */
  async ready(): Promise<void> {
    await Promise.all([this.firstFrame, ...this.gates]);
  }

  get isReady(): boolean {
    return this.firstFrameDone && this.settledGates === this.gates.length;
  }

  start(): void {
    const scheduler = this.scheduler;
    if (!scheduler || this.handle !== null) return;
    const tick = (now: number): void => {
      this.handle = scheduler.request(tick);
      if (!this.flags.test && this.limiter.skips(now)) return;
      const began = performance.now();
      try {
        this.frame(now);
        const spent = performance.now() - began;
        this.stats.cpuMs = this.stats.cpuMs === 0 ? spent : this.stats.cpuMs * 0.9 + spent * 0.1;
      } catch (error) {
        if (this.frameErrors++ < MAX_REPORTED_FRAME_ERRORS) log.error('frame failed', error);
      }
    };
    this.handle = scheduler.request(tick);
  }

  stop(): void {
    if (this.scheduler && this.handle !== null) this.scheduler.cancel(this.handle);
    this.handle = null;
    this.lastNow = null;
  }

  /** One rendered frame. Public so tests can drive it without a scheduler. */
  frame(nowMs: number): void {
    const realDt = this.lastNow === null ? 0 : (nowMs - this.lastNow) / 1000;
    this.lastNow = nowMs;
    const t = this.time.advance(realDt);

    let steps = 0;
    let dropped = 0;
    if (!this.flags.test) {
      const r = this.loop.advance(t.simDt, this.runStep);
      steps = r.steps;
      dropped = r.droppedSeconds;
    } else if (this.flags.autostep && this.time.simScale > 0) {
      steps = this.loop.stepManual(1, this.runStep);
    }
    // Manual stepping always shows the latest step in full.
    const alpha = this.flags.test ? 1 : this.loop.alpha;
    if (dropped > 0) this.bus.emit('loop.dropped', { seconds: dropped });

    for (const s of this.frameSystems) s.run(alpha, t, this);

    const s = this.stats;
    s.frames++;
    s.stepsLastFrame = steps;
    s.alpha = alpha;
    s.droppedSeconds = this.loop.droppedSeconds;
    if (t.realDt > 0) {
      s.frameMs = s.frameMs === 0 ? t.realDt * 1000 : s.frameMs * 0.9 + t.realDt * 100;
      s.fps = 1000 / s.frameMs;
    }

    if (!this.firstFrameDone) {
      this.firstFrameDone = true;
      this.resolveFirstFrame();
      this.bus.emit('engine.ready', { seed: this.flags.seed, test: this.flags.test });
    }
    this.bus.flush();
  }

  /** Runs exactly n fixed steps now (test hook, debug single-step), then flushes events. */
  step(n: number): number {
    const count = this.loop.stepManual(n, this.runStep);
    this.bus.flush();
    return count;
  }

  /** Choice bullet-time. The engine's MissionWorld.setChoiceFreeze lands here (E-06). */
  setChoiceFreeze(active: boolean): void {
    if (active === this.time.choiceFrozen) return;
    this.time.setChoiceFreeze(active);
    this.bus.emit('time.choiceFreeze', { active });
  }

  setPaused(paused: boolean): void {
    if (paused === this.time.isPaused) return;
    this.time.setPaused(paused);
    this.bus.emit('time.paused', { paused });
  }

  state(): EngineState {
    const sections: Record<string, unknown> = {};
    for (const [name, read] of this.sections) sections[name] = read();
    return {
      ready: this.isReady,
      frames: this.stats.frames,
      steps: this.loop.totalSteps,
      simSeconds: this.loop.totalSteps * FIXED_DT,
      realSeconds: this.time.current.realElapsed,
      simScale: this.time.simScale,
      paused: this.time.isPaused,
      choiceFrozen: this.time.choiceFrozen,
      seed: this.flags.seed,
      test: this.flags.test,
      entities: entityCount(this.world),
      eventsDelivered: this.bus.deliveredCount,
      fps: Math.round(this.stats.fps * 10) / 10,
      sections,
    };
  }

  private readonly runStep = (dt: number): void => {
    for (const s of this.stepSystems) s.run(this.world, dt, this);
  };
}

function addNamed<T>(list: Array<Named<T>>, name: string, run: T): () => void {
  const entry = { name, run };
  list.push(entry);
  return () => {
    const i = list.indexOf(entry);
    if (i >= 0) list.splice(i, 1);
  };
}

/** Boots the engine from the page URL and starts the frame loop. */
export function startEngine(search: string): Engine {
  const flags = parseFlags(search);
  const engine = new Engine({ flags });
  engine.start();
  if (flags.test) {
    engine.addReadyGate(import('./test-hook').then((m) => m.installTestHook(engine)));
  }
  if (flags.debug) {
    import('./debug/panel')
      .then((m) => m.mountDebugPanel(engine.debug))
      .catch((error: unknown) => log.error('debug panel failed to load', error));
  }
  return engine;
}
