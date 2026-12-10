/**
 * Music director: plays one cue at a time on the `music` bus, crossfading when a new cue
 * replaces the old one, and lets every cue end by itself (the last seconds are faded to
 * silence inside the rendered audio). Chunks of about two seconds are rendered a little ahead
 * of the audio clock and started with `source.start(when)`, so nothing runs per frame; one
 * timer tick every 100 ms does the scheduling and clean-up.
 *
 * Music has its own voice cap (default 8: about six steady, a few more while two cues
 * overlap in a crossfade), separate from the backend's 24-voice pool for sound effects.
 */
import type {
  AudioBufferLike,
  AudioContextLike,
  AudioBackend,
  BufferSourceLike,
  GainNodeLike,
} from '../backend';
import { planCue, getCue, type Chunk, type CueDef, type CuePlan } from './score';
import { renderChunk, renderRate, type LayerName } from './synth';
import {
  isCueId,
  type CueId,
  type MusicPlayOptions,
  type MusicPort,
  type MusicProbe,
  type MusicRequest,
  type MusicResult,
} from './types';

export const MUSIC_MAX_VOICES = 8;
const LOOKAHEAD = 0.6;
const TICK_MS = 100;
const START_LEAD = 0.06;
const DEFAULT_FADE_MS = 1200;
/** After the last bar the longest tail is gone by this many seconds. */
const END_TAIL = 1.6;
const REQUEST_KEEP = 20;
const LAYER_PRIORITY: Record<LayerName, number> = { lead: 0, drums: 1, pad: 2 };

export type Timer = (fn: () => void, ms: number) => () => void;

export interface MusicOptions {
  maxVoices?: number;
  lookahead?: number;
  /** Starts the scheduling tick. Default `setInterval`; `null` leaves ticking to the caller (tests). */
  timer?: Timer | null;
  /** Wall clock in ms, for how long a pending request stays valid. Default `Date.now`. */
  clock?: () => number;
}

interface Voice {
  readonly source: BufferSourceLike;
  readonly layer: LayerName;
  readonly end: number;
  done: boolean;
}

interface Fade {
  from: number;
  to: number;
  t0: number;
  t1: number;
}

interface ActiveCue {
  readonly def: CueDef;
  readonly plan: CuePlan;
  readonly source: string;
  readonly gain: GainNodeLike;
  readonly level: number;
  nextChunk: number;
  voices: Voice[];
  fade: Fade | null;
  /** Fading out or told to stop: no more chunks. */
  stopping: boolean;
  killAt: number | null;
}

interface Pending {
  cue: CueDef;
  options: MusicPlayOptions;
  source: string;
  expires: number;
}

const defaultTimer: Timer = (fn, ms) => {
  const id = setInterval(fn, ms);
  return () => clearInterval(id);
};

export class Music implements MusicPort {
  private active: ActiveCue | null = null;
  private fading: ActiveCue[] = [];
  private pending: Pending | null = null;
  private stopTimer: (() => void) | null = null;
  private readonly requestList: MusicRequest[] = [];
  readonly counts = { started: 0, muted: 0, pending: 0, dropped: 0, skipped: 0 };
  readonly maxVoices: number;
  private readonly lookahead: number;
  private readonly timer: Timer | null;
  private readonly clock: () => number;

  constructor(
    private readonly backend: AudioBackend,
    options: MusicOptions = {},
  ) {
    this.maxVoices = Math.max(2, options.maxVoices ?? MUSIC_MAX_VOICES);
    this.lookahead = options.lookahead ?? LOOKAHEAD;
    this.timer = options.timer === undefined ? defaultTimer : options.timer;
    this.clock = options.clock ?? Date.now;
    backend.addDisposer(() => this.dispose());
  }

  // --- public API ---------------------------------------------------------------------------

  /**
   * Starts a cue. A cue already playing is crossfaded out; the same cue again does nothing.
   * Before the first gesture the request waits (see `pendingMs`).
   */
  play(cue: string, options: MusicPlayOptions = {}): MusicResult {
    const source = options.source ?? 'action';
    const def = isCueId(cue) ? getCue(cue) : undefined;
    if (!def) return this.note(cue, 'unknown', source);
    if (this.silenced()) {
      this.pending = null;
      this.counts.muted++;
      return this.note(cue, 'muted', source);
    }
    const state = this.backend.state;
    if (state === 'unavailable') return this.note(cue, 'blocked', source);
    if (state !== 'running') {
      const wait = options.pendingMs ?? 3000;
      this.pending = { cue: def, options, source, expires: this.clock() + wait };
      this.counts.pending++;
      this.ensureTimer();
      return this.note(cue, 'pending', source);
    }
    this.pending = null;
    if (this.active && this.active.def.id === def.id && !this.active.stopping) {
      return this.note(cue, 'same', source);
    }
    return this.start(def, options, source);
  }

  /** Fades the current cue out (and drops a waiting request). */
  stop(fadeMs = 800): void {
    this.pending = null;
    const ctx = this.backend.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (this.active) {
      this.beginFade(this.active, 0, fadeMs, now);
      this.fading.push(this.active);
      this.active = null;
      this.trimFading();
    }
  }

  /** The cue that is playing (or about to start), null when silent. */
  current(): CueId | null {
    return this.active && !this.active.stopping ? this.active.def.id : null;
  }

  /** The cue waiting for the first gesture, with where it came from; null when none. */
  pendingRequest(): { cue: CueId; source: string } | null {
    return this.pending ? { cue: this.pending.cue.id, source: this.pending.source } : null;
  }

  /** Where the current cue came from ('moment:choiceShown', 'cutscene:c-x', ...). */
  currentSource(): string | null {
    return this.active && !this.active.stopping ? this.active.source : null;
  }

  /** One scheduling pass. The timer calls this; tests call it by hand after moving the clock. */
  tick(): void {
    const ctx = this.backend.getContext();
    if (!ctx) {
      this.checkPending(null);
      return;
    }
    const now = ctx.currentTime;
    this.checkPending(ctx);
    if (this.silenced() && (this.active || this.fading.length > 0)) {
      // Nobody can hear it: stop spending time on it.
      this.stop(60);
    }
    const all = this.active ? [this.active, ...this.fading] : [...this.fading];
    for (const cue of all) {
      cue.voices = cue.voices.filter((v) => !v.done && v.end > now - 0.2);
      if (!cue.stopping) this.fill(ctx, cue, now);
      const finished =
        !cue.stopping && cue.nextChunk >= cue.plan.chunks.length && now >= cue.plan.end + END_TAIL;
      if (finished || (cue.killAt !== null && now >= cue.killAt)) this.dispose1(cue);
    }
    if (!this.active && this.fading.length === 0 && !this.pending) this.releaseTimer();
  }

  probe(): MusicProbe {
    return {
      current: this.current(),
      source: this.currentSource(),
      pending: this.pending?.cue.id ?? null,
      fading: this.fading.map((c) => c.def.id),
      voices: this.voiceCount(),
      voiceCap: this.maxVoices,
      busGain: this.backend.getBusGain('music'),
      muted: this.backend.isMuted('music') || this.backend.isMuted('master'),
      requests: [...this.requestList],
      counts: { ...this.counts },
      loaded: true,
    };
  }

  /** Stops everything now. */
  dispose(): void {
    this.pending = null;
    for (const cue of [this.active, ...this.fading]) if (cue) this.teardown(cue);
    this.active = null;
    this.fading = [];
    this.releaseTimer();
  }

  // --- internals ----------------------------------------------------------------------------

  private silenced(): boolean {
    const b = this.backend;
    return (
      b.isMuted('master') ||
      b.isMuted('music') ||
      b.getBusGain('music') <= 0 ||
      b.getBusGain('master') <= 0
    );
  }

  private note(cue: string, result: MusicResult, source: string): MusicResult {
    this.requestList.push({
      cue,
      result,
      source,
      time: this.backend.getContext()?.currentTime ?? 0,
    });
    if (this.requestList.length > REQUEST_KEEP) this.requestList.shift();
    return result;
  }

  private ensureTimer(): void {
    if (this.stopTimer || !this.timer) return;
    this.stopTimer = this.timer(() => this.tick(), TICK_MS);
  }

  private releaseTimer(): void {
    this.stopTimer?.();
    this.stopTimer = null;
  }

  /** A request made before the context ran starts once it does, unless it has expired. */
  private checkPending(ctx: AudioContextLike | null): void {
    const p = this.pending;
    if (!p) return;
    if (this.clock() > p.expires) {
      this.pending = null;
      return;
    }
    if (!ctx || this.backend.state !== 'running') return;
    this.pending = null;
    if (this.silenced()) return;
    if (this.active && this.active.def.id === p.cue.id && !this.active.stopping) return;
    this.start(p.cue, p.options, p.source);
  }

  private levelAt(cue: ActiveCue, t: number): number {
    const f = cue.fade;
    if (!f) return cue.level;
    if (t >= f.t1) return f.to;
    if (t <= f.t0) return f.from;
    return f.from + ((f.to - f.from) * (t - f.t0)) / (f.t1 - f.t0);
  }

  /** Ramps a cue's gain; a fade to zero also schedules its removal. */
  private beginFade(cue: ActiveCue, to: number, ms: number, now: number): void {
    const secs = Math.max(0.02, ms / 1000);
    const from = this.levelAt(cue, now);
    const g = cue.gain.gain;
    if (g.setValueAtTime && g.linearRampToValueAtTime) {
      g.setValueAtTime(from, now);
      g.linearRampToValueAtTime(to, now + secs);
    } else g.value = to;
    cue.fade = { from, to, t0: now, t1: now + secs };
    if (to === 0) {
      cue.stopping = true;
      cue.killAt = now + secs + 0.05;
    }
  }

  private start(def: CueDef, options: MusicPlayOptions, source: string): MusicResult {
    const ctx = this.backend.getContext();
    const bus = this.backend.getBus('music');
    if (!ctx || !bus) return this.note(def.id, 'blocked', source);
    const now = ctx.currentTime;
    const fadeMs = options.fadeMs ?? DEFAULT_FADE_MS;
    if (this.active) {
      this.beginFade(this.active, 0, fadeMs, now);
      this.fading.push(this.active);
      this.active = null;
    }
    this.trimFading();
    const startAt = now + START_LEAD + (options.delayMs ?? 0) / 1000;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(bus);
    const fadeSecs = Math.max(0.02, fadeMs / 1000);
    if (gain.gain.setValueAtTime && gain.gain.linearRampToValueAtTime) {
      gain.gain.setValueAtTime(0, startAt);
      gain.gain.linearRampToValueAtTime(def.gain, startAt + fadeSecs);
    } else gain.gain.value = def.gain;
    const cue: ActiveCue = {
      def,
      plan: planCue(def, startAt),
      source,
      gain,
      level: def.gain,
      nextChunk: 0,
      voices: [],
      fade: { from: 0, to: def.gain, t0: startAt, t1: startAt + fadeSecs },
      stopping: false,
      killAt: null,
    };
    this.active = cue;
    this.counts.started++;
    this.fill(ctx, cue, now);
    this.ensureTimer();
    return this.note(def.id, 'started', source);
  }

  /** Only one cue may be fading at a time: any older one is cut now. */
  private trimFading(): void {
    while (this.fading.length > 1) {
      const old = this.fading.shift()!;
      old.gain.gain.value = 0;
      this.teardown(old);
    }
  }

  private voiceCount(): number {
    let n = 0;
    for (const c of [this.active, ...this.fading]) if (c) n += c.voices.length;
    return n;
  }

  private fill(ctx: AudioContextLike, cue: ActiveCue, now: number): void {
    const { chunks } = cue.plan;
    while (cue.nextChunk < chunks.length) {
      const ch = chunks[cue.nextChunk]!;
      if (ch.start > now + this.lookahead) break;
      cue.nextChunk++;
      if (ch.end < now) {
        this.counts.skipped++;
        continue;
      }
      this.schedule(ctx, cue, ch, now);
    }
  }

  private schedule(ctx: AudioContextLike, cue: ActiveCue, chunk: Chunk, now: number): void {
    const sr = renderRate(ctx.sampleRate);
    const layers = renderChunk(cue.def, chunk, sr).sort(
      (a, b) => LAYER_PRIORITY[a.layer] - LAYER_PRIORITY[b.layer],
    );
    const when = Math.max(chunk.start, now);
    for (const layer of layers) {
      if (this.voiceCount() >= this.maxVoices) {
        this.counts.dropped++;
        continue;
      }
      const buf: AudioBufferLike = ctx.createBuffer(1, layer.samples.length, layer.rate);
      buf.copyToChannel(layer.samples, 0);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(cue.gain);
      const voice: Voice = {
        source: src,
        layer: layer.layer,
        end: when + layer.samples.length / layer.rate,
        done: false,
      };
      src.onended = () => {
        voice.done = true;
        src.disconnect();
      };
      cue.voices.push(voice);
      src.start(when);
    }
  }

  private dispose1(cue: ActiveCue): void {
    this.teardown(cue);
    if (this.active === cue) this.active = null;
    this.fading = this.fading.filter((c) => c !== cue);
  }

  private teardown(cue: ActiveCue): void {
    for (const v of cue.voices) {
      v.source.onended = null;
      try {
        v.source.stop();
      } catch {
        // Already stopped.
      }
      v.source.disconnect();
    }
    cue.voices = [];
    cue.gain.disconnect();
  }
}
