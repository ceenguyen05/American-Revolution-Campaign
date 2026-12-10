/**
 * Silent speech, the part without three.js: which line each face is speaking, its viseme
 * and expression weights, blinks, small eye saccades and whom it looks at. The system
 * (speech-system.ts) feeds it distances and applies the result to meshes and eye bones.
 *
 * Lines come from two places. In a mission the caption UI is the clock: its snapshot says
 * which line is on screen and how far through it is, so captions and faces can never
 * drift, pause apart or disagree about a skip. `play()` adds lines on this core's own clock
 * (debug panel, test commands, scenes without a caption UI). Both use the caption duration
 * from `captionDurationMs`.
 */
import { captionDurationMs } from '../../missions/captions';
import type { CaptionLine, Tone } from '../../missions/schema';
import { FACE_LAYOUT, type FaceLayout } from './face-contract';
import { compileTrack, sampleVisemes, type VisemeTrack } from './visemes';

/**
 * A caption line as the face sees it: the schema's own fields, so a caption line is one as
 * it stands. `to` names the listener (an actor id or 'player', ADR 0023 decision 2).
 */
export type SpokenLine = Pick<
  CaptionLine,
  'speaker' | 'text' | 'tone' | 'delivery' | 'durationMs' | 'to'
>;

/** A line on screen now. `key` is stable for the life of the line. */
export interface LiveLine {
  key: string;
  line: SpokenLine;
  elapsedMs: number;
  durationMs: number;
}

export type LineFeed = () => readonly LiveLine[];

export const SPEECH_TUNING = {
  /** Expression presets are starter values; faces wear this share of them. */
  expressionGain: 0.65,
  /** Expression weight change per second (ease in and out of a tone). */
  expressionRate: 3,
  /** jawOpen from a preset is scaled by this while visemes play (contract: keep it low). */
  jawWhileSpeaking: 0.4,
  /** A line that leaves the screen with more than this left was skipped (ms). */
  skipSlackMs: 200,
  /** The last other speaker counts as the listener for this long (ms). */
  listenerMemoryMs: 10_000,
  /** Blink interval range (s) and timing (close, hold, open, s). */
  blinkEvery: [2.2, 5.5] as [number, number],
  blinkClose: 0.07,
  blinkHold: 0.03,
  blinkOpen: 0.12,
  /** Chance of a blink when the gaze target changes. */
  gazeShiftBlink: 0.6,
  /** Saccade interval (s) and size (degrees) while talking or listening, and idle. */
  saccadeEvery: [0.5, 1.8] as [number, number],
  idleSaccadeEvery: [1.2, 3.5] as [number, number],
  saccadeYawDeg: 3,
  saccadePitchDeg: 1.5,
};

export type GazeKind = 'listener' | 'speaker' | 'player' | 'ahead';

export interface GazeTarget {
  kind: GazeKind;
  /** Face id of the person looked at, 'player', or null (ahead). */
  id: string | null;
}

/** Per-face inputs the system sets each frame before `step`. */
export interface FaceInputs {
  /** Close enough, on a LOD with morphs, visible: animate this frame. */
  live: boolean;
  /** Distance to the player (m), for the look-at-player rule. */
  playerDistance: number;
}

export class FaceState {
  /** Weights per contract slot, ready to apply. */
  readonly weights: Float32Array;
  /** Expression part (ramped), per slot. */
  readonly expression: Float32Array;
  readonly inputs: FaceInputs = { live: false, playerDistance: Infinity };
  /** Key of the line this face is speaking, or null. */
  speaking: string | null = null;
  tone: Tone = 'neutral';
  visemeSum = 0;
  blink = 0;
  gaze: GazeTarget = { kind: 'ahead', id: null };
  /** Saccade offsets (degrees) the eyes add to the target direction. */
  saccadeYaw = 0;
  saccadePitch = 0;
  skips = 0;
  lines = 0;
  /** True when the last step wrote weights (false: out of range, weights zeroed). */
  active = false;

  private lastKey: string | null = null;
  private lastRemaining = 0;
  private blinkT = -1;
  private blinkTimer: number;
  private saccadeTimer: number;
  private rng: () => number;

  constructor(
    readonly id: string,
    readonly layout: FaceLayout = FACE_LAYOUT,
  ) {
    this.weights = new Float32Array(layout.count);
    this.expression = new Float32Array(layout.count);
    this.rng = seeded(id);
    this.blinkTimer = range(this.rng, SPEECH_TUNING.blinkEvery);
    this.saccadeTimer = range(this.rng, SPEECH_TUNING.idleSaccadeEvery);
  }

  /** Back to neutral: no visemes, no expression (a skip, a clear, leaving range). */
  resetNeutral(): void {
    this.weights.fill(0);
    this.expression.fill(0);
    this.visemeSum = 0;
  }

  /** Line bookkeeping; returns true when the previous line ended early (a skip). */
  track(live: LiveLine | null): boolean {
    const key = live?.key ?? null;
    let skipped = false;
    if (this.lastKey !== null && key !== this.lastKey) {
      if (this.lastRemaining > SPEECH_TUNING.skipSlackMs) skipped = true;
    }
    if (key !== null && key !== this.lastKey) this.lines++;
    this.lastKey = key;
    this.lastRemaining = live ? live.durationMs - live.elapsedMs : 0;
    if (skipped) {
      this.skips++;
      this.expression.fill(0);
    }
    return skipped;
  }

  /** Forget the line in progress without counting a skip (clear, unbind). */
  forgetLine(): void {
    this.lastKey = null;
    this.lastRemaining = 0;
  }

  stepBlink(dt: number, extraBlink: boolean, enabled: boolean): void {
    const T = SPEECH_TUNING;
    if (!enabled) {
      this.blink = 0;
      this.blinkT = -1;
      return;
    }
    if (this.blinkT < 0) {
      this.blinkTimer -= dt;
      if (this.blinkTimer <= 0 || extraBlink) {
        this.blinkT = 0;
        this.blinkTimer = range(this.rng, T.blinkEvery);
      }
    }
    if (this.blinkT >= 0) {
      this.blinkT += dt;
      const t = this.blinkT;
      const a = T.blinkClose;
      const h = a + T.blinkHold;
      const o = h + T.blinkOpen;
      if (t < a) this.blink = t / a;
      else if (t < h) this.blink = 1;
      else if (t < o) this.blink = 1 - (t - h) / T.blinkOpen;
      else {
        this.blink = 0;
        this.blinkT = -1;
      }
    } else this.blink = 0;
  }

  stepSaccade(dt: number, engaged: boolean): void {
    const T = SPEECH_TUNING;
    this.saccadeTimer -= dt;
    if (this.saccadeTimer > 0) return;
    this.saccadeTimer = range(this.rng, engaged ? T.saccadeEvery : T.idleSaccadeEvery);
    this.saccadeYaw = (this.rng() * 2 - 1) * T.saccadeYawDeg;
    this.saccadePitch = (this.rng() * 2 - 1) * T.saccadePitchDeg;
  }

  /** True with probability p, from this face's own stream. */
  chance(p: number): boolean {
    return this.rng() < p;
  }
}

interface LineInfo {
  track: VisemeTrack;
  listener: string | null;
  seen: number;
}

export interface SpeechOptions {
  layout?: FaceLayout;
  /** Look at the player within this distance when nobody else is the subject (m). */
  lookAtPlayerDistance?: number;
}

export class SpeechCore {
  readonly layout: FaceLayout;
  readonly faces = new Map<string, FaceState>();
  feed: LineFeed | null = null;
  /** Caption speed for lines played on this core's own clock (Settings multiplier). */
  captionSpeed = 1;
  gazeEnabled = true;
  blinkEnabled = true;
  lookAtPlayerDistance: number;
  /** Real time this core has run (ms). */
  clockMs = 0;

  private readonly direct: LiveLine[] = [];
  private nextDirect = 1;
  private readonly lines = new Map<string, LineInfo>();
  private lastSpeaker: { id: string; atMs: number } | null = null;
  private stepNo = 0;
  private readonly bySpeaker = new Map<string, LiveLine>();
  private readonly listening = new Map<string, string>();

  /** 1 for viseme slots. */
  private readonly visemeMask: Uint8Array;

  constructor(options: SpeechOptions = {}) {
    this.layout = options.layout ?? FACE_LAYOUT;
    this.visemeMask = new Uint8Array(this.layout.count);
    for (const v of this.layout.visemeSlots) this.visemeMask[v] = 1;
    this.lookAtPlayerDistance = options.lookAtPlayerDistance ?? 5;
  }

  addFace(id: string): FaceState {
    const existing = this.faces.get(id);
    if (existing) return existing;
    const f = new FaceState(id, this.layout);
    this.faces.set(id, f);
    return f;
  }

  removeFace(id: string): void {
    this.faces.delete(id);
  }

  /** Plays a line on this core's clock. Returns its key and duration. */
  play(line: SpokenLine): { key: string; durationMs: number } {
    const durationMs = captionDurationMs(line as CaptionLine, this.captionSpeed);
    const key = `d${this.nextDirect++}`;
    // A new line from the same speaker replaces the old one (the old one counts as skipped).
    for (let i = this.direct.length - 1; i >= 0; i--) {
      if (this.direct[i]!.line.speaker === line.speaker) this.direct.splice(i, 1);
    }
    this.direct.push({ key, line, elapsedMs: 0, durationMs });
    return { key, durationMs };
  }

  /** Ends the direct lines of `speaker` (all when omitted) early: the faces reset. */
  skip(speaker?: string): number {
    let n = 0;
    for (let i = this.direct.length - 1; i >= 0; i--) {
      if (speaker === undefined || this.direct[i]!.line.speaker === speaker) {
        this.direct.splice(i, 1);
        n++;
      }
    }
    return n;
  }

  /** Drops every direct line and resets every face to neutral (no skip counted). */
  clear(): void {
    this.direct.length = 0;
    for (const f of this.faces.values()) {
      f.forgetLine();
      f.resetNeutral();
    }
  }

  /** Lines on screen now (feed first, then direct lines). */
  liveLines(): LiveLine[] {
    const out: LiveLine[] = [];
    const fed = this.feed?.();
    if (fed) out.push(...fed);
    out.push(...this.direct);
    return out;
  }

  /** Advances by `dtMs` of real time. Not called while paused, so faces freeze with captions. */
  step(dtMs: number): void {
    const dt = Math.max(0, dtMs) / 1000;
    this.clockMs += Math.max(0, dtMs);
    this.stepNo++;
    for (const d of this.direct) d.elapsedMs += Math.max(0, dtMs);
    for (let i = this.direct.length - 1; i >= 0; i--) {
      if (this.direct[i]!.elapsedMs >= this.direct[i]!.durationMs) this.direct.splice(i, 1);
    }

    // The newest line per speaker wins; listeners are worked out once per line.
    const live = this.liveLines();
    this.bySpeaker.clear();
    this.listening.clear();
    for (const l of live) {
      if (l.line.speaker === 'narrator') continue;
      this.bySpeaker.set(l.line.speaker, l);
      let info = this.lines.get(l.key);
      if (!info) {
        const listener =
          l.line.to ??
          (this.lastSpeaker &&
          this.lastSpeaker.id !== l.line.speaker &&
          this.clockMs - this.lastSpeaker.atMs < SPEECH_TUNING.listenerMemoryMs
            ? this.lastSpeaker.id
            : null);
        info = {
          track: compileTrack(l.line.text, l.durationMs, l.line.delivery ?? 'normal'),
          listener,
          seen: this.stepNo,
        };
        this.lines.set(l.key, info);
      }
      info.seen = this.stepNo;
      this.lastSpeaker = { id: l.line.speaker, atMs: this.clockMs };
      if (info.listener) this.listening.set(info.listener, l.line.speaker);
    }
    for (const [key, info] of this.lines) if (info.seen !== this.stepNo) this.lines.delete(key);

    for (const f of this.faces.values()) this.stepFace(f, dt);
  }

  private stepFace(f: FaceState, dt: number): void {
    const T = SPEECH_TUNING;
    const L = this.layout;
    const line = this.bySpeaker.get(f.id) ?? null;
    f.track(line);
    if (!f.inputs.live) {
      if (f.active) f.resetNeutral();
      f.active = false;
      f.speaking = line?.key ?? null;
      f.blink = 0;
      return;
    }
    f.active = true;
    const info = line ? this.lines.get(line.key) : undefined;
    f.speaking = line?.key ?? null;
    f.tone = line?.line.tone ?? 'neutral';

    // Visemes (viseme slots only).
    f.visemeSum = info && line ? sampleVisemes(info.track, line.elapsedMs, L, f.weights) : 0;
    if (!info) for (const s of L.visemeSlots) f.weights[s] = 0;

    // Expression: ramp toward the tone's preset while the line plays, back to 0 after.
    const preset = line ? L.presets.get(f.tone) : undefined;
    const step = T.expressionRate * dt;
    const ex = f.expression;
    for (let i = 0; i < L.count; i++) {
      let target = preset ? preset[i]! * T.expressionGain : 0;
      if (i === L.jawOpen && f.visemeSum > 0) target *= T.jawWhileSpeaking;
      const cur = ex[i]!;
      ex[i] = cur < target ? Math.min(target, cur + step) : Math.max(target, cur - step);
    }

    // Gaze target.
    const prev = f.gaze;
    let gaze: GazeTarget;
    const near = f.inputs.playerDistance <= this.lookAtPlayerDistance;
    const heardFrom = this.listening.get(f.id);
    if (!this.gazeEnabled) gaze = { kind: 'ahead', id: null };
    else if (line && info?.listener) {
      gaze = { kind: 'listener', id: info.listener };
    } else if (heardFrom !== undefined) {
      gaze = { kind: 'speaker', id: heardFrom };
    } else if (near) gaze = { kind: 'player', id: 'player' };
    else gaze = { kind: 'ahead', id: null };
    const shifted = gaze.kind !== prev.kind || gaze.id !== prev.id;
    f.gaze = gaze;
    const engaged = line !== null || heardFrom !== undefined;
    if (this.gazeEnabled) f.stepSaccade(dt, engaged);
    else {
      f.saccadeYaw = 0;
      f.saccadePitch = 0;
    }
    f.stepBlink(dt, shifted && dt > 0 && f.chance(T.gazeShiftBlink), this.blinkEnabled);

    // Compose: expression on every non-viseme slot, blink on top (max).
    const vis = this.visemeMask;
    for (let i = 0; i < L.count; i++) if (vis[i] === 0) f.weights[i] = ex[i]!;
    if (L.blinkL >= 0) f.weights[L.blinkL] = Math.min(1, Math.max(ex[L.blinkL]!, f.blink));
    if (L.blinkR >= 0) f.weights[L.blinkR] = Math.min(1, Math.max(ex[L.blinkR]!, f.blink));
  }

  /** The face's weights by contract name, non-zero only (debug, tests). */
  named(id: string): Record<string, number> {
    const f = this.faces.get(id);
    const out: Record<string, number> = {};
    if (!f) return out;
    f.weights.forEach((w, i) => {
      if (w > 0.0005) out[this.layout.names[i]!] = Math.round(w * 1000) / 1000;
    });
    return out;
  }

  /** Lines on this core's own clock (debug). */
  get directCount(): number {
    return this.direct.length;
  }
}

/** Deterministic stream per face id (mulberry32 on an FNV-1a hash). */
function seeded(id: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function range(rng: () => number, [lo, hi]: [number, number]): number {
  return lo + rng() * (hi - lo);
}
