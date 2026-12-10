/**
 * Web Audio backend: one AudioContext (created and resumed on the first user gesture), four
 * buses (master, music, sfx, ambient) with gain and mute, and a small voice pool that steals
 * the oldest voice when it is full. Written against the narrow `AudioContextLike` interface
 * below, so unit tests drive it with a fake context in node.
 */
import { getRecipe, type BusName } from './sounds';

// --- the slice of Web Audio this backend uses -------------------------------------------------

export interface ParamLike {
  value: number;
  setValueAtTime?(value: number, when: number): unknown;
  linearRampToValueAtTime?(value: number, when: number): unknown;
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
export interface BufferSourceLike extends NodeLike {
  buffer: unknown;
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
}

export interface BackendOptions {
  /** Creates the context. Returns null when Web Audio is unavailable. */
  createContext: () => AudioContextLike | null;
  /** Low preset: no HRTF (cheaper `equalpower` panning). */
  lowQuality?: boolean;
  /** Voice cap; the oldest voice is stolen past it. Default 24. */
  maxVoices?: number;
  /** Warnings for ids the library does not have; called once per id. */
  onMissing?: (id: string) => void;
}

export const DEFAULT_MAX_VOICES = 24;
const RECENT_KEEP = 10;
const REQUEST_KEEP = 200;
const STEAL_FADE = 0.015;

interface Voice {
  readonly serial: number;
  readonly sound: string;
  readonly bus: BusName;
  readonly source: BufferSourceLike;
  readonly nodes: NodeLike[];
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
    master.connect(ctx.destination);
    this.buses.set('master', master);
    for (const id of ['music', 'sfx', 'ambient'] as const) {
      const g = ctx.createGain();
      g.connect(master);
      this.buses.set(id, g);
    }
    for (const id of BUS_IDS) this.applyBus(id);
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

  /** Renders (once) and caches the buffer for an id. Returns null for unknown ids. */
  private bufferFor(ctx: AudioContextLike, id: string): AudioBufferLike | null {
    const have = this.buffers.get(id);
    if (have) return have;
    const recipe = getRecipe(id);
    if (!recipe) return null;
    const samples = recipe.render(ctx.sampleRate);
    const b = ctx.createBuffer(1, samples.length, ctx.sampleRate);
    b.copyToChannel(samples, 0);
    this.buffers.set(id, b);
    return b;
  }

  /** Synthesises sounds ahead of their first use (call after unlock, e.g. for a mission's ids). */
  preload(ids: Iterable<string>): void {
    const ctx = this.ctx;
    if (!ctx) return;
    for (const id of ids) this.bufferFor(ctx, id);
  }

  /** True once the context exists, so `preload` has an effect. */
  get ready(): boolean {
    return this.ctx !== null;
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
    const recipe = getRecipe(sound);
    if (!recipe) {
      rec.result = 'missing';
      this.counts.missing++;
      if (!this.missing.has(sound)) {
        this.missing.add(sound);
        this.options.onMissing?.(sound);
      }
      this.note(rec);
      return false;
    }
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') {
      rec.result = 'blocked';
      this.counts.blocked++;
      this.note(rec);
      return false;
    }
    if (this.muted.get('master') || this.muted.get(recipe.bus)) {
      rec.result = 'muted';
      this.counts.muted++;
      this.note(rec);
      return false;
    }
    const buffer = this.bufferFor(ctx, sound);
    const bus = this.buses.get(recipe.bus);
    if (!buffer || !bus) {
      rec.result = 'blocked';
      this.counts.blocked++;
      this.note(rec);
      return false;
    }
    while (this.voices.length >= this.maxVoices) this.steal();

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const level = ctx.createGain();
    level.gain.value = recipe.gain * (options.gain ?? 1);
    const nodes: NodeLike[] = [level];
    if (options.position) {
      const p = ctx.createPanner();
      p.panningModel = this.lowQuality ? 'equalpower' : 'HRTF';
      p.distanceModel = 'inverse';
      p.refDistance = recipe.refDistance;
      p.rolloffFactor = 1;
      p.maxDistance = 10000;
      if (p.positionX && p.positionY && p.positionZ) {
        p.positionX.value = options.position.x;
        p.positionY.value = options.position.y;
        p.positionZ.value = options.position.z;
      } else p.setPosition?.(options.position.x, options.position.y, options.position.z);
      src.connect(level);
      level.connect(p);
      p.connect(bus);
      nodes.push(p);
    } else {
      src.connect(level);
      level.connect(bus);
    }
    const voice: Voice = {
      serial: ++this.serial,
      sound,
      bus: recipe.bus,
      source: src,
      nodes,
      stolen: false,
    };
    src.onended = () => this.release(voice);
    this.voices.push(voice);
    src.start();
    this.counts.played++;
    this.note(rec);
    return true;
  }

  /** Ends the oldest voice with a very short fade. */
  private steal(): void {
    const v = this.voices.shift();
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
    const ctx = this.ctx;
    this.ctx = null;
    this.buses.clear();
    this.buffers.clear();
    if (ctx) void ctx.close();
  }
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
