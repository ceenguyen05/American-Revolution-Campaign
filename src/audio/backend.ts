/**
 * Web Audio backend: one AudioContext (created and resumed on the first user gesture), four
 * buses (master, music, sfx, ambient) with gain and mute, a limiter on the master, and a small
 * voice pool that steals the oldest voice when it is full (beds last). Repeats vary (several
 * takes, a little pitch and level), a positional sound is duller and, for gunfire, later the
 * farther it is, and a shared reverb answers for the place. Written against the narrow
 * `AudioContextLike` interface below, so unit tests drive it with a fake context in node; the
 * nodes beyond gain, panner and source are optional.
 */
import { makeRng } from './dsp';
import { getRecipe, type BusName, type SoundRecipe } from './sounds';
import { impulse, SPACES, type Space } from './space';

// --- the slice of Web Audio this backend uses -------------------------------------------------

export interface ParamLike {
  value: number;
  setValueAtTime?(value: number, when: number): unknown;
  linearRampToValueAtTime?(value: number, when: number): unknown;
  cancelScheduledValues?(when: number): unknown;
}
export interface NodeLike {
  connect(destination: unknown): unknown;
  disconnect(): void;
}
export interface GainNodeLike extends NodeLike {
  gain: ParamLike;
}
export interface PannerNodeLike extends NodeLike {
  panningModel: string;
  distanceModel: string;
  refDistance: number;
  maxDistance: number;
  rolloffFactor: number;
  positionX?: ParamLike;
  positionY?: ParamLike;
  positionZ?: ParamLike;
  setPosition?(x: number, y: number, z: number): void;
}
export interface BiquadLike extends NodeLike {
  type: string;
  frequency: ParamLike;
  Q: ParamLike;
}
export interface CompressorLike extends NodeLike {
  threshold: ParamLike;
  knee: ParamLike;
  ratio: ParamLike;
  attack: ParamLike;
  release: ParamLike;
}
export interface ConvolverLike extends NodeLike {
  buffer: unknown;
}
export interface BufferSourceLike extends NodeLike {
  buffer: unknown;
  playbackRate?: ParamLike;
  onended: (() => void) | null;
  start(when?: number): void;
  stop(when?: number): void;
}
export interface AudioBufferLike {
  readonly duration: number;
  copyToChannel(source: Float32Array, channel: number): void;
}
export interface ListenerLike {
  positionX?: ParamLike;
  positionY?: ParamLike;
  positionZ?: ParamLike;
  forwardX?: ParamLike;
  forwardY?: ParamLike;
  forwardZ?: ParamLike;
  upX?: ParamLike;
  upY?: ParamLike;
  upZ?: ParamLike;
  setPosition?(x: number, y: number, z: number): void;
  setOrientation?(fx: number, fy: number, fz: number, ux: number, uy: number, uz: number): void;
}
export interface AudioContextLike {
  readonly state: string;
  readonly sampleRate: number;
  readonly currentTime: number;
  readonly destination: unknown;
  readonly listener: ListenerLike;
  resume(): PromiseLike<void>;
  close(): PromiseLike<void>;
  createGain(): GainNodeLike;
  createPanner(): PannerNodeLike;
  createBufferSource(): BufferSourceLike;
  createBuffer(channels: number, length: number, sampleRate: number): AudioBufferLike;
  createBiquadFilter?(): BiquadLike;
  createDynamicsCompressor?(): CompressorLike;
  createConvolver?(): ConvolverLike;
}

// --- public types -----------------------------------------------------------------------------

export type BusId = 'master' | BusName;
export const BUS_IDS: readonly BusId[] = ['master', 'music', 'sfx', 'ambient'];

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

/** Where the player's ears are: eye position and look direction (ADR 0003 heading, radians). */
export interface ListenerPose extends Vec3Like {
  /** Radians, 0 = north (-z), clockwise. */
  heading: number;
  pitch: number;
}

export type PlayResult = 'played' | 'blocked' | 'muted' | 'missing';

export interface PlayRecord {
  sound: string;
  /** Marker or zone id the mission named, if any. */
  at: string | null;
  positional: boolean;
  result: PlayResult;
  /** Where the request came from ('action', 'cue', 'weapon', 'debug'). */
  source: string;
  /** Backend clock (seconds) when requested. */
  time: number;
}

export interface PlayOptions {
  /** World position: makes the sound positional. */
  position?: Vec3Like;
  /** Marker or zone id the position came from (for the log only). */
  at?: string;
  gain?: number;
  source?: string;
  /** Seconds to wait before it sounds (on top of any travel time). */
  delay?: number;
  /** Playback-rate multiplier (on top of the recipe's jitter). */
  rate?: number;
  /** Something solid stands between: quieter and much duller. */
  occluded?: boolean;
  /** Voices sharing a group are held to `groupCap`, the oldest of them giving way. */
  group?: string;
  groupCap?: number;
  /** Footsteps and the like: counted in `tallies()`, left out of the request log. */
  quiet?: boolean;
}

export interface BackendOptions {
  /** Creates the context. Returns null when Web Audio is unavailable. */
  createContext: () => AudioContextLike | null;
  /** Low preset: no HRTF (cheaper `equalpower` panning). */
  lowQuality?: boolean;
  /** Voice cap; the oldest voice is stolen past it. Default 24. */
  maxVoices?: number;
  /** Synthesise ahead of use in a worker (the real browser only; tests render on the spot). */
  synthWorker?: boolean;
  /** Warnings for ids the library does not have; called once per id. */
  onMissing?: (id: string) => void;
}

export const DEFAULT_MAX_VOICES = 24;
const RECENT_KEEP = 10;
const REQUEST_KEEP = 200;
const STEAL_FADE = 0.015;
const SOUND_SPEED = 343;
const MAX_TRAVEL = 2.5;
/** Air takes the top off beyond this many metres. */
const AIR_FROM = 25;
/** The limiter: holds the sum of a volley under full scale. */
export const LIMITER = { threshold: -6, knee: 4, ratio: 12, attack: 0.002, release: 0.22 };
/**
 * Web Audio's compressor adds its own make-up gain; this takes it back off, so a quiet mix
 * passes at its own level (measured in an OfflineAudioContext).
 */
export const LIMITER_TRIM = 0.74;

interface Voice {
  readonly serial: number;
  readonly sound: string;
  readonly bus: BusName;
  readonly source: BufferSourceLike;
  readonly nodes: NodeLike[];
  readonly group: string | null;
  /** Set when the voice was ended by stealing rather than by reaching its end. */
  stolen: boolean;
}

export class AudioBackend {
  private ctx: AudioContextLike | null = null;
  private unavailable = false;
  private readonly buses = new Map<BusId, GainNodeLike>();
  private readonly levels = new Map<BusId, number>(BUS_IDS.map((b) => [b, 1]));
  private readonly muted = new Map<BusId, boolean>(BUS_IDS.map((b) => [b, false]));
  private readonly buffers = new Map<string, AudioBufferLike>();
  private readonly voices: Voice[] = [];
  private serial = 0;
  private readonly recentList: PlayRecord[] = [];
  private readonly requestList: PlayRecord[] = [];
  private readonly missing = new Set<string>();
  private lastListener = '';
  private lowQuality: boolean;
  private ear: Vec3Like | null = null;
  private facing = 0;
  private readonly vary = makeRng(1776);
  private readonly lastTake = new Map<string, number>();
  private readonly quietCounts = new Map<string, number>();
  private space: Space = 'open';
  private reverb: { input: GainNodeLike; convolver: ConvolverLike; out: GainNodeLike } | null =
    null;
  private limiterNodes: NodeLike[] = [];
  /** Totals for tests and the debug panel. */
  readonly counts = { played: 0, stolen: 0, blocked: 0, muted: 0, missing: 0 };
  readonly maxVoices: number;
  private readonly cleanups: Array<() => void> = [];
  private readonly disposers: Array<() => void> = [];

  constructor(private readonly options: BackendOptions) {
    this.maxVoices = Math.max(1, options.maxVoices ?? DEFAULT_MAX_VOICES);
    this.lowQuality = options.lowQuality ?? false;
  }

  // --- context lifecycle ----------------------------------------------------------------

  /** 'idle' before the first gesture, then 'running' or 'suspended'; 'unavailable' without Web Audio. */
  get state(): 'idle' | 'suspended' | 'running' | 'unavailable' {
    if (this.unavailable) return 'unavailable';
    if (!this.ctx) return 'idle';
    return this.ctx.state === 'running' ? 'running' : 'suspended';
  }

  /** Creates the context if needed and asks it to run. Call from a user gesture. */
  unlock(): boolean {
    if (this.unavailable) return false;
    if (!this.ctx) {
      const ctx = this.options.createContext();
      if (!ctx) {
        this.unavailable = true;
        return false;
      }
      this.ctx = ctx;
      this.buildBuses(ctx);
      this.prepareReverb();
    }
    if (this.ctx.state !== 'running') void this.ctx.resume();
    return true;
  }

  /**
   * Unlocks on the first pointer, key or touch event on `target`. Returns a remover.
   * Browsers allow a context to run only after such a gesture.
   */
  unlockOnGesture(target: EventTarget): () => void {
    const events = ['pointerdown', 'keydown', 'touchstart', 'mousedown'];
    const handler = (): void => {
      if (!this.unlock()) remove();
      else if (this.ctx?.state === 'running') remove();
      // Resume is async: if it has not taken yet, the next gesture tries again.
    };
    const remove = (): void => {
      for (const e of events) target.removeEventListener(e, handler, true);
    };
    for (const e of events) target.addEventListener(e, handler, true);
    this.cleanups.push(remove);
    return remove;
  }

  private buildBuses(ctx: AudioContextLike): void {
    const master = ctx.createGain();
    this.buses.set('master', master);
    for (const id of ['music', 'sfx', 'ambient'] as const) {
      const g = ctx.createGain();
      g.connect(master);
      this.buses.set(id, g);
    }
    for (const id of BUS_IDS) this.applyBus(id);
    this.buildOutput(ctx, master);
  }

  /** Master to the speakers, through the limiter where the context has one. */
  private buildOutput(ctx: AudioContextLike, master: GainNodeLike): void {
    const limiter = ctx.createDynamicsCompressor?.();
    if (!limiter) {
      master.connect(ctx.destination);
      return;
    }
    limiter.threshold.value = LIMITER.threshold;
    limiter.knee.value = LIMITER.knee;
    limiter.ratio.value = LIMITER.ratio;
    limiter.attack.value = LIMITER.attack;
    limiter.release.value = LIMITER.release;
    const trim = ctx.createGain();
    trim.gain.value = LIMITER_TRIM;
    master.connect(limiter);
    limiter.connect(trim);
    trim.connect(ctx.destination);
    this.limiterNodes = [limiter, trim];
  }

  /** The place the reverb answers for (a mission sets it once). */
  setSpace(space: Space): void {
    if (space === this.space) return;
    this.space = space;
    this.dropReverb();
    this.prepareReverb();
  }
  getSpace(): Space {
    return this.space;
  }

  /** The shared reverb, built on first use; none on the Low preset. */
  private reverbInput(ctx: AudioContextLike): GainNodeLike | null {
    if (this.lowQuality) return null;
    if (this.reverb) return this.reverb.input;
    const bus = this.buses.get('sfx');
    const convolver = bus ? ctx.createConvolver?.() : undefined;
    if (!bus || !convolver) return null;
    const [left, right] = this.irs.get(`ir:${this.space}`) ?? impulse(this.space, ctx.sampleRate);
    const ir = ctx.createBuffer(2, left.length, ctx.sampleRate);
    ir.copyToChannel(left, 0);
    ir.copyToChannel(right, 1);
    convolver.buffer = ir;
    const input = ctx.createGain();
    const out = ctx.createGain();
    out.gain.value = SPACES[this.space].level;
    input.connect(convolver);
    convolver.connect(out);
    out.connect(bus);
    this.reverb = { input, convolver, out };
    return input;
  }

  private dropReverb(): void {
    if (!this.reverb) return;
    this.reverb.input.disconnect();
    this.reverb.convolver.disconnect();
    this.reverb.out.disconnect();
    this.reverb = null;
  }

  private applyBus(id: BusId): void {
    const node = this.buses.get(id);
    if (node) node.gain.value = this.muted.get(id) ? 0 : (this.levels.get(id) ?? 1);
  }

  // --- buses ----------------------------------------------------------------------------

  /** Sets a bus level, 0..1. Settings (UI-02) call this. */
  setBusGain(bus: BusId, value: number): void {
    this.levels.set(bus, Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0)));
    this.applyBus(bus);
  }
  getBusGain(bus: BusId): number {
    return this.levels.get(bus) ?? 1;
  }
  setMuted(bus: BusId, muted: boolean): void {
    this.muted.set(bus, muted);
    this.applyBus(bus);
  }
  isMuted(bus: BusId): boolean {
    return this.muted.get(bus) ?? false;
  }
  /**
   * Pulls the music and the ambient beds down to `depth` (0..1 of their level) and lets them
   * back: a close gun, a shell burst, the dulled ear. One duck at a time; a second asked for
   * while one runs is ignored. Returns false when nothing was scheduled.
   */
  duck(depth: number, attack: number, hold: number, release: number): boolean {
    const ctx = this.ctx;
    if (!ctx || ctx.currentTime < this.duckUntil) return false;
    const now = ctx.currentTime;
    let done = false;
    for (const id of ['music', 'ambient'] as const) {
      const g = this.buses.get(id)?.gain;
      if (!g?.setValueAtTime || !g.linearRampToValueAtTime) continue;
      const base = this.muted.get(id) ? 0 : (this.levels.get(id) ?? 1);
      g.cancelScheduledValues?.(now);
      g.setValueAtTime(base, now);
      g.linearRampToValueAtTime(base * depth, now + attack);
      g.setValueAtTime(base * depth, now + attack + hold);
      g.linearRampToValueAtTime(base, now + attack + hold + release);
      done = true;
    }
    if (done) this.duckUntil = now + attack + hold + release;
    return done;
  }
  private duckUntil = 0;
  setLowQuality(low: boolean): void {
    this.lowQuality = low;
  }

  /** The context once `unlock` created it (the music director schedules on it). */
  getContext(): AudioContextLike | null {
    return this.ctx;
  }
  /** A bus node, or null before the context exists. */
  getBus(bus: BusId): GainNodeLike | null {
    return this.buses.get(bus) ?? null;
  }
  /** Runs `fn` when the backend is disposed (the music director stops its cues). */
  addDisposer(fn: () => void): void {
    this.disposers.push(fn);
  }

  // --- listener -------------------------------------------------------------------------

  /** Moves the listener. Cheap to call every frame: unchanged poses do nothing. */
  setListener(pose: ListenerPose): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const key = `${pose.x.toFixed(2)},${pose.y.toFixed(2)},${pose.z.toFixed(2)},${pose.heading.toFixed(3)},${pose.pitch.toFixed(3)}`;
    if (key === this.lastListener) return;
    this.lastListener = key;
    this.ear = { x: pose.x, y: pose.y, z: pose.z };
    this.facing = pose.heading;
    const fwd = forwardOf(pose.heading, pose.pitch);
    const l = ctx.listener;
    if (l.positionX && l.positionY && l.positionZ) {
      l.positionX.value = pose.x;
      l.positionY.value = pose.y;
      l.positionZ.value = pose.z;
    } else l.setPosition?.(pose.x, pose.y, pose.z);
    if (l.forwardX && l.forwardY && l.forwardZ && l.upX && l.upY && l.upZ) {
      l.forwardX.value = fwd.x;
      l.forwardY.value = fwd.y;
      l.forwardZ.value = fwd.z;
      l.upX.value = 0;
      l.upY.value = 1;
      l.upZ.value = 0;
    } else l.setOrientation?.(fwd.x, fwd.y, fwd.z, 0, 1, 0);
  }

  /** A point level with the listener, `metres` in front (for trying sounds by ear). */
  ahead(metres: number): Vec3Like | null {
    if (!this.ear) return null;
    const f = forwardOf(this.facing, 0);
    return { x: this.ear.x + f.x * metres, y: this.ear.y, z: this.ear.z + f.z * metres };
  }

  // --- playing --------------------------------------------------------------------------

  /** Voices currently sounding. */
  get activeVoices(): number {
    return this.voices.length;
  }
  /** Ids of the sounding voices, oldest first. */
  activeSounds(): string[] {
    return this.voices.map((v) => v.sound);
  }
  /** The last 10 requests, newest last. */
  recent(): readonly PlayRecord[] {
    return this.recentList;
  }
  /** Up to the last 200 requests (a probe for playtests; includes blocked and missing). */
  requests(): readonly PlayRecord[] {
    return this.requestList;
  }

  private note(rec: PlayRecord): void {
    this.recentList.push(rec);
    if (this.recentList.length > RECENT_KEEP) this.recentList.shift();
    this.requestList.push(rec);
    if (this.requestList.length > REQUEST_KEEP) this.requestList.shift();
  }

  private time(): number {
    return this.ctx?.currentTime ?? 0;
  }

  /** How many takes of a sound this preset keeps (0 for an unknown id). */
  takes(id: string): number {
    const n = getRecipe(id)?.variants;
    if (n === undefined) return getRecipe(id) ? 1 : 0;
    return this.lowQuality ? Math.min(2, n) : n;
  }

  /** Renders (once) and caches one take of an id. Returns null for unknown ids. */
  private bufferFor(ctx: AudioContextLike, id: string, take = 0): AudioBufferLike | null {
    const key = take === 0 ? id : `${id}#${take}`;
    const have = this.buffers.get(key);
    if (have) return have;
    const recipe = getRecipe(id);
    if (!recipe) return null;
    const samples = recipe.render(ctx.sampleRate, take);
    const b = ctx.createBuffer(1, samples.length, ctx.sampleRate);
    b.copyToChannel(samples, 0);
    this.buffers.set(key, b);
    return b;
  }

  /** Synthesises sounds ahead of their first use (call after unlock, e.g. for a mission's ids). */
  preload(ids: Iterable<string>): void {
    const ctx = this.ctx;
    if (!ctx) return;
    for (const id of ids) this.bufferFor(ctx, id);
  }

  /**
   * Synthesises one take of a sound ahead of its first play. The work runs in a worker where there
   * is one (a take is 15 to 190 ms of script, which showed as frame hitches); a play that comes
   * before the take is back renders it on the spot as before.
   */
  prepare(id: string, take = 0): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const key = take === 0 ? id : `${id}#${take}`;
    if (this.buffers.has(key) || this.pending.has(key)) return;
    const worker = this.synth();
    if (!worker || !getRecipe(id)) {
      this.bufferFor(ctx, id, take);
      return;
    }
    this.pending.add(key);
    worker.postMessage({ key, id, take, sampleRate: ctx.sampleRate });
  }

  private pending = new Set<string>();
  /** Reverb impulse responses made in the worker, by `ir:<space>`. */
  private readonly irs = new Map<string, [Float32Array, Float32Array]>();

  /** Builds the reverb impulse for the current space ahead of the first play (not on Low). */
  private prepareReverb(): void {
    const ctx = this.ctx;
    if (!ctx || this.lowQuality) return;
    const key = `ir:${this.space}`;
    if (this.irs.has(key) || this.pending.has(key)) return;
    const worker = this.synth();
    if (!worker) return;
    this.pending.add(key);
    worker.postMessage({ key, id: '', take: 0, sampleRate: ctx.sampleRate, space: this.space });
  }
  private worker: Worker | null | undefined;

  private synth(): Worker | null {
    if (this.worker !== undefined) return this.worker;
    this.worker = null;
    if (typeof Worker === 'undefined' || !this.options.synthWorker) return null;
    // `?synthworker=0` renders on the main thread again (to measure what the worker saves).
    if (typeof location !== 'undefined' && /[?&]synthworker=0/.test(location.search)) return null;
    try {
      const w = new Worker(new URL('./synth-worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (
        e: MessageEvent<{
          key: string;
          samples?: Float32Array | null;
          ir?: [Float32Array, Float32Array];
        }>,
      ): void => {
        const { key, samples, ir } = e.data;
        this.pending.delete(key);
        if (ir) {
          this.irs.set(key, ir);
          return;
        }
        const ctx = this.ctx;
        if (!ctx || !samples || this.buffers.has(key)) return;
        const b = ctx.createBuffer(1, samples.length, ctx.sampleRate);
        b.copyToChannel(samples, 0);
        this.buffers.set(key, b);
      };
      w.onerror = (): void => {
        // The worker could not start: the plays render on the spot, as they always could.
        this.worker = null;
        this.pending.clear();
        w.terminate();
      };
      this.worker = w;
    } catch {
      this.worker = null;
    }
    return this.worker;
  }

  /** True once the context exists, so `preload` has an effect. */
  get ready(): boolean {
    return this.ctx !== null;
  }

  /** Plays of the quiet sounds (footsteps, hooves, menus, birds) by id, for probes. */
  tallies(): Record<string, number> {
    return Object.fromEntries(this.quietCounts);
  }

  /** A take other than the one played last. */
  private nextTake(recipe: SoundRecipe): number {
    const n = this.takes(recipe.id);
    if (n <= 1) return 0;
    const last = this.lastTake.get(recipe.id);
    let take = Math.floor(this.vary() * (last === undefined ? n : n - 1));
    if (last !== undefined && take >= last) take++;
    this.lastTake.set(recipe.id, take);
    return take;
  }

  private spread(amount: number): number {
    return amount === 0 ? 1 : 1 + (this.vary() * 2 - 1) * amount;
  }

  /**
   * Plays a sound once. Unknown ids warn once and play nothing; before the first gesture (or
   * with the bus muted) nothing sounds, but the request is still recorded.
   */
  play(sound: string, options: PlayOptions = {}): boolean {
    const source = options.source ?? 'action';
    const rec: PlayRecord = {
      sound,
      at: options.at ?? null,
      positional: options.position !== undefined,
      result: 'played',
      source,
      time: this.time(),
    };
    const note = (): void => {
      if (!options.quiet) this.note(rec);
    };
    const recipe = getRecipe(sound);
    if (!recipe) {
      rec.result = 'missing';
      this.counts.missing++;
      if (!this.missing.has(sound)) {
        this.missing.add(sound);
        this.options.onMissing?.(sound);
      }
      note();
      return false;
    }
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') {
      rec.result = 'blocked';
      this.counts.blocked++;
      note();
      return false;
    }
    if (this.muted.get('master') || this.muted.get(recipe.bus)) {
      rec.result = 'muted';
      this.counts.muted++;
      note();
      return false;
    }
    const buffer = this.bufferFor(ctx, sound, this.nextTake(recipe));
    const bus = this.buses.get(recipe.bus);
    if (!buffer || !bus) {
      rec.result = 'blocked';
      this.counts.blocked++;
      note();
      return false;
    }
    if (options.group !== undefined && options.groupCap !== undefined) {
      const same = this.voices.filter((v) => v.group === options.group);
      if (same.length >= options.groupCap) this.steal(same[0]);
    }
    while (this.voices.length >= this.maxVoices) this.steal();

    const at = options.position;
    const distance =
      at && this.ear ? Math.hypot(at.x - this.ear.x, at.y - this.ear.y, at.z - this.ear.z) : 0;
    const jitter = recipe.jitter ?? 0;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const rate = this.spread(jitter) * (options.rate ?? 1);
    if (src.playbackRate) src.playbackRate.value = rate;
    const level = ctx.createGain();
    level.gain.value =
      recipe.gain * (options.gain ?? 1) * this.spread(jitter * 2) * (options.occluded ? 0.55 : 1);
    const nodes: NodeLike[] = [level];
    src.connect(level);
    let tail: NodeLike = level;
    const cutoff = airCutoff(distance, options.occluded === true);
    const filter = cutoff === null ? undefined : ctx.createBiquadFilter?.();
    if (filter && cutoff !== null) {
      filter.type = 'lowpass';
      filter.frequency.value = cutoff;
      filter.Q.value = 0;
      tail.connect(filter);
      tail = filter;
      nodes.push(filter);
    }
    const reverb = recipe.send && recipe.bus !== 'music' ? this.reverbInput(ctx) : null;
    if (reverb) {
      // Farther sounds are heard more through the place than directly.
      const send = ctx.createGain();
      send.gain.value =
        recipe.send! *
        (at ? Math.sqrt(recipe.refDistance / Math.max(recipe.refDistance, distance)) : 1);
      tail.connect(send);
      send.connect(reverb);
      nodes.push(send);
    }
    if (at) {
      const p = ctx.createPanner();
      p.panningModel = this.lowQuality || options.quiet ? 'equalpower' : 'HRTF';
      p.distanceModel = 'inverse';
      p.refDistance = recipe.refDistance;
      p.rolloffFactor = 1;
      p.maxDistance = 10000;
      if (p.positionX && p.positionY && p.positionZ) {
        p.positionX.value = at.x;
        p.positionY.value = at.y;
        p.positionZ.value = at.z;
      } else p.setPosition?.(at.x, at.y, at.z);
      tail.connect(p);
      p.connect(bus);
      nodes.push(p);
    } else {
      tail.connect(bus);
    }
    const voice: Voice = {
      serial: ++this.serial,
      sound,
      bus: recipe.bus,
      source: src,
      nodes,
      group: options.group ?? null,
      stolen: false,
    };
    src.onended = () => this.release(voice);
    this.voices.push(voice);
    const travel = recipe.travel ? Math.min(MAX_TRAVEL, distance / SOUND_SPEED) : 0;
    const wait = (options.delay ?? 0) + travel;
    if (wait > 0) src.start(this.time() + wait);
    else src.start();
    this.counts.played++;
    if (options.quiet) this.quietCounts.set(sound, (this.quietCounts.get(sound) ?? 0) + 1);
    note();
    return true;
  }

  /**
   * Ends a voice with a very short fade: the one given, else the oldest that is not a bed (a
   * bed cut off leaves a hole until it is laid again), else the oldest.
   */
  private steal(chosen?: Voice): void {
    let i = chosen
      ? this.voices.indexOf(chosen)
      : this.voices.findIndex((x) => x.bus !== 'ambient');
    if (i < 0) i = 0;
    const [v] = this.voices.splice(i, 1);
    if (!v) return;
    v.stolen = true;
    this.counts.stolen++;
    const g = v.nodes[0] as GainNodeLike | undefined;
    const now = this.time();
    if (g?.gain.linearRampToValueAtTime && g.gain.setValueAtTime) {
      g.gain.setValueAtTime(g.gain.value, now);
      g.gain.linearRampToValueAtTime(0, now + STEAL_FADE);
      v.source.onended = null;
      try {
        v.source.stop(now + STEAL_FADE + 0.005);
      } catch {
        // Already stopped.
      }
      setTimeout(() => this.disconnectVoice(v), (STEAL_FADE + 0.05) * 1000);
      return;
    }
    this.disposeVoice(v);
  }

  private release(v: Voice): void {
    const i = this.voices.indexOf(v);
    if (i >= 0) this.voices.splice(i, 1);
    this.disposeVoice(v);
  }

  private disposeVoice(v: Voice): void {
    v.source.onended = null;
    try {
      v.source.stop();
    } catch {
      // Already stopped.
    }
    this.disconnectVoice(v);
  }

  private disconnectVoice(v: Voice): void {
    for (const n of v.nodes) n.disconnect();
    v.source.disconnect();
  }

  /** Stops every voice now. */
  stopAll(): void {
    for (const v of this.voices.splice(0)) this.disposeVoice(v);
  }

  dispose(): void {
    for (const d of this.disposers.splice(0)) d();
    for (const c of this.cleanups.splice(0)) c();
    this.stopAll();
    this.dropReverb();
    for (const n of this.limiterNodes.splice(0)) n.disconnect();
    const ctx = this.ctx;
    this.ctx = null;
    this.buses.clear();
    this.buffers.clear();
    this.pending.clear();
    this.irs.clear();
    this.worker?.terminate();
    this.worker = undefined;
    if (ctx) void ctx.close();
  }
}

/** Low-pass corner for a sound `distance` metres off, or null when the air does nothing to it. */
export function airCutoff(distance: number, occluded = false): number | null {
  const air = distance > AIR_FROM ? 18000 / (1 + (distance - AIR_FROM) / 90) : null;
  const clear = air === null ? null : Math.max(900, air);
  if (!occluded) return clear;
  return Math.min(750, clear ?? 750);
}

/** Unit forward vector for a camera heading (0 = -z, clockwise) and pitch (up positive). */
export function forwardOf(heading: number, pitch: number): Vec3Like {
  const cp = Math.cos(pitch);
  return { x: Math.sin(heading) * cp, y: Math.sin(pitch), z: -Math.cos(heading) * cp };
}

/** The browser's context, or null when Web Audio is missing. */
export function createBrowserContext(): AudioContextLike | null {
  const Ctor =
    typeof AudioContext !== 'undefined'
      ? AudioContext
      : (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    return new Ctor({ latencyHint: 'interactive' }) as unknown as AudioContextLike;
  } catch {
    return null;
  }
}
