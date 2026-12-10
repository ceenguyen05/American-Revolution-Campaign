/**
 * Silent speech in the scene (E-09). Characters speak through captions plus face motion:
 * the speaking face mouths its caption line, wears the line's tone, and looks at whom it
 * speaks to; faces nearby blink, make small eye movements and look at the speaker or the
 * player. Runs as a render pre-pass right after the animation pass, so mouths and eyes sit
 * on top of this frame's pose.
 *
 * Only faces within `speechDistance`, on a LOD with morphs (contract `lodsWithMorphs`) and
 * on screen do any work; the rest cost one distance check. Pausing freezes faces with the
 * captions; a skipped line drops the face to neutral at once.
 *
 * Debug: "Speech" panel; `__game.command('speech', op, ...)`; `state().sections.speech`.
 */
import { Vector3, type PerspectiveCamera } from 'three/webgpu';
import type { DebugControls } from '../../core/debug/registry';
import type { Engine } from '../../core/engine';
import { FIXED_DT } from '../../core/loop';
import type { QualityPreset } from '../../core/presets';
import type { Delivery, Tone } from '../../missions/schema';
import type { AnimatedCharacter, AnimSystem } from '../../render/anim';
import { FACE_LAYOUT, MORPH_CONTRACT } from './face-contract';
import { EYE_LIMITS, FaceRig } from './face-rig';
import { captionLineFeed } from './feed';
import { SpeechCore, type FaceState } from './speech-core';

/** Faces animate within this camera distance (m) per preset; LOD limits apply on top. */
export function speechDistanceFor(preset: QualityPreset): number {
  switch (preset.id) {
    case 'low':
      return 8;
    case 'medium':
      return 12;
    default:
      return 16;
  }
}

const TONES: readonly Tone[] = [
  'neutral',
  'warm',
  'happy',
  'sad',
  'angry',
  'afraid',
  'surprised',
  'determined',
  'contempt',
  'pain',
  'exhausted',
];
const TEST_LINE = 'Two lanterns, for the water. I will see to it, and quickly.';

interface Bound {
  id: string;
  rig: FaceRig;
  face: FaceState;
}

const r3 = (v: number): number => Math.round(v * 1000) / 1000;
const systems = new WeakMap<object, SpeechSystem>();

/** The engine's speech system, if a scene attached one. */
export function speechFor(engine: object): SpeechSystem | null {
  return systems.get(engine) ?? null;
}

export class SpeechSystem {
  readonly core: SpeechCore;
  speechDistance: number;
  /** Last frame's cost (ms) and a running average. */
  lastMs = 0;
  avgMs = 0;
  liveLastFrame = 0;
  private readonly bound = new Map<string, Bound>();
  private lastSteps: number;
  private readonly cam = new Vector3();
  private readonly root = new Vector3();
  private readonly target = new Vector3();
  /** Index into the bound faces the panel and `state()` show in detail. */
  focusIndex = 0;
  private testTone = 7;

  constructor(
    private readonly engine: Engine,
    private readonly anim: AnimSystem,
    private readonly camera: PerspectiveCamera,
    preset: QualityPreset,
  ) {
    this.core = new SpeechCore({ layout: FACE_LAYOUT });
    this.core.feed = captionLineFeed(engine);
    this.speechDistance = speechDistanceFor(preset);
    this.lastSteps = engine.loop.totalSteps;
  }

  /**
   * Gives a character a speaking face under an actor id (the caption `speaker`). Characters
   * without morphs (placeholder bodies, rigs without a face) are refused. Returns the unbind.
   */
  bind(id: string, ch: AnimatedCharacter): () => void {
    const rig = new FaceRig(ch, FACE_LAYOUT);
    if (!rig.hasFace) return () => {};
    this.unbind(id);
    const b: Bound = { id, rig, face: this.core.addFace(id) };
    this.bound.set(id, b);
    return () => {
      if (this.bound.get(id) === b) this.unbind(id);
    };
  }

  unbind(id: string): void {
    const b = this.bound.get(id);
    if (!b) return;
    b.rig.rest();
    this.bound.delete(id);
    this.core.removeFace(id);
  }

  get faceCount(): number {
    return this.bound.size;
  }

  attach(render: { addPreRender(name: string, fn: () => void): () => void }): () => void {
    const e = this.engine;
    systems.set(e, this);
    const disposers = [
      render.addPreRender('speech', () => {
        let dt = e.time.current.realDt;
        if (e.flags.test) {
          const steps = e.loop.totalSteps;
          dt = (steps - this.lastSteps) * FIXED_DT;
          this.lastSteps = steps;
        }
        // Paused: faces hold with the captions (no blinks, no eye drift either).
        if (e.time.isPaused) return;
        this.update(dt * 1000);
      }),
      e.addStateSection('speech', () => this.view()),
      e.addCommand('speech', (op, ...args) => this.command(op, args)),
      e.debug.register('Speech', (ui) => this.buildPanel(ui)),
    ];
    return () => {
      for (const d of disposers) d();
      for (const id of [...this.bound.keys()]) this.unbind(id);
      if (systems.get(e) === this) systems.delete(e);
    };
  }

  update(dtMs: number): void {
    const t0 = performance.now();
    this.camera.getWorldPosition(this.cam);
    const range2 = this.speechDistance * this.speechDistance;
    for (const b of this.bound.values()) {
      const ch = b.rig.ch;
      ch.root.getWorldPosition(this.root);
      const d2 = this.root.distanceToSquared(this.cam);
      const live =
        d2 <= range2 &&
        ch.root.parent !== null &&
        b.rig.canShow() &&
        !(this.anim.visibility(ch)?.culled ?? false);
      b.face.inputs.live = live;
      b.face.inputs.playerDistance = Math.sqrt(d2);
    }
    this.core.step(dtMs);
    let live = 0;
    // Eye positions first, so faces can look at each other this frame.
    for (const b of this.bound.values()) if (b.face.active) b.rig.measure();
    for (const b of this.bound.values()) {
      const f = b.face;
      if (!f.active) {
        b.rig.rest();
        continue;
      }
      live++;
      b.rig.apply(f.weights);
      const t = this.gazePoint(f);
      b.rig.aim(t, f.saccadeYaw, f.saccadePitch, dtMs / 1000);
    }
    this.liveLastFrame = live;
    this.lastMs = performance.now() - t0;
    this.avgMs = this.avgMs === 0 ? this.lastMs : this.avgMs * 0.95 + this.lastMs * 0.05;
  }

  private gazePoint(f: FaceState): Vector3 | null {
    const id = f.gaze.id;
    if (id === null) return null;
    if (id === 'player') return this.target.copy(this.cam);
    const other = this.bound.get(id);
    if (!other) {
      // A listener with no face here (off-screen actor): the player if near, else ahead.
      return f.inputs.playerDistance <= this.core.lookAtPlayerDistance
        ? this.target.copy(this.cam)
        : null;
    }
    if (!other.face.active) other.rig.measure();
    return this.target.copy(other.rig.eyePos);
  }

  private focus(): Bound | null {
    const list = [...this.bound.values()];
    if (list.length === 0) return null;
    return list[Math.max(0, Math.min(list.length - 1, this.focusIndex))] ?? null;
  }

  /** The nearest face that can animate (panel test line). */
  private nearest(): Bound | null {
    let best: Bound | null = null;
    let bestD = Infinity;
    for (const b of this.bound.values()) {
      if (!b.rig.hasFace) continue;
      const d = b.face.inputs.playerDistance;
      if (b.face.active && d < bestD) {
        best = b;
        bestD = d;
      }
    }
    return best ?? this.focus();
  }

  play(
    speaker: string,
    text: string,
    tone: Tone = 'neutral',
    delivery: Delivery = 'normal',
    to?: string,
  ): { key: string; durationMs: number } {
    const line = { speaker, text, tone, delivery, ...(to ? { to } : {}) };
    return this.core.play(line);
  }

  private command(op: unknown, args: unknown[]): unknown {
    const str = (v: unknown, name: string): string => {
      if (typeof v !== 'string' || v.length === 0) throw new TypeError(`speech: ${name} needed`);
      return v;
    };
    const faceOf = (v: unknown): Bound => {
      const b = this.bound.get(str(v, 'face id'));
      if (!b) throw new RangeError(`speech: no face ${String(v)}`);
      return b;
    };
    switch (op) {
      case undefined:
      case 'state':
        return this.view();
      case 'faces':
        return [...this.bound.values()].map((b) => this.faceView(b));
      case 'play': {
        const [speaker, text, tone, delivery, to] = args;
        const t = (typeof tone === 'string' ? tone : 'neutral') as Tone;
        if (!TONES.includes(t)) throw new RangeError(`speech: unknown tone ${t}`);
        return this.play(
          str(speaker, 'speaker'),
          str(text, 'text'),
          t,
          (typeof delivery === 'string' ? delivery : 'normal') as Delivery,
          typeof to === 'string' ? to : undefined,
        );
      }
      case 'skip':
        return this.core.skip(typeof args[0] === 'string' ? args[0] : undefined);
      case 'clear':
        this.core.clear();
        for (const b of this.bound.values()) b.rig.rest();
        return this.view();
      case 'gaze':
        this.core.gazeEnabled = args[0] !== false;
        return this.core.gazeEnabled;
      case 'blink':
        this.core.blinkEnabled = args[0] !== false;
        return this.core.blinkEnabled;
      case 'speed':
        this.core.captionSpeed = Number(args[0]) > 0 ? Number(args[0]) : 1;
        return this.core.captionSpeed;
      case 'pause':
        // Test hook: the game's pause (the pause menu calls the same engine switch).
        this.engine.setPaused(args[0] !== false);
        return this.engine.time.isPaused;
      case 'distance':
        this.speechDistance = Math.max(0, Number(args[0]) || 0);
        return this.speechDistance;
      case 'weights':
        // What the head mesh on show carries now (read back from the mesh).
        return faceOf(args[0]).rig.readBack();
      case 'face':
        return this.faceView(faceOf(args[0]));
      default:
        throw new RangeError(`speech: unknown op ${String(op)}`);
    }
  }

  private faceView(b: Bound): Record<string, unknown> {
    const f = b.face;
    let vis = 0;
    for (const s of FACE_LAYOUT.visemeSlots) vis += f.weights[s]!;
    return {
      id: b.id,
      active: f.active,
      lod: b.rig.ch.lod,
      distance: r3(f.inputs.playerDistance),
      speaking: f.speaking,
      tone: f.tone,
      visemeSum: r3(vis),
      blink: r3(f.blink),
      gaze: f.gaze.kind,
      gazeAt: f.gaze.id,
      eyeYawDeg: r3(b.rig.yawDeg),
      eyePitchDeg: r3(b.rig.pitchDeg),
      aimErrorDeg: r3(b.rig.aimErrorDeg),
      targetYawDeg: r3(b.rig.targetYawDeg),
      targetPitchDeg: r3(b.rig.targetPitchDeg),
      eyes: b.rig.eyes.length,
      lines: f.lines,
      skips: f.skips,
      weights: this.core.named(b.id),
    };
  }

  view(): Record<string, unknown> {
    const f = this.focus();
    return {
      faces: this.bound.size,
      live: this.liveLastFrame,
      lines: this.core.liveLines().length,
      direct: this.core.directCount,
      gaze: this.core.gazeEnabled,
      blink: this.core.blinkEnabled,
      speechDistance: this.speechDistance,
      eyeLimits: { ...EYE_LIMITS },
      frameMs: r3(this.lastMs),
      avgMs: r3(this.avgMs),
      perLiveFaceUs:
        this.liveLastFrame > 0 ? Math.round((this.avgMs * 1000) / this.liveLastFrame) : 0,
      contractVersion: MORPH_CONTRACT.version,
      focus: f ? this.faceView(f) : null,
    };
  }

  private buildPanel(ui: DebugControls): void {
    const f = (): Bound | null => this.focus();
    ui.number('faces', () => this.bound.size);
    ui.number('live faces', () => this.liveLastFrame);
    ui.number('speech ms (avg)', () => r3(this.avgMs));
    ui.number(
      'focus face',
      () => this.focusIndex,
      (v) => (this.focusIndex = Math.max(0, Math.min(this.bound.size - 1, Math.round(v)))),
      { min: 0, max: Math.max(0, this.bound.size - 1), step: 1 },
    );
    ui.text('focus id / state', () => {
      const b = f();
      return b ? `${b.id} ${b.face.active ? 'live' : 'idle'} LOD ${b.rig.ch.lod}` : '-';
    });
    ui.number(
      'test tone',
      () => this.testTone,
      (v) => (this.testTone = Math.max(0, Math.min(TONES.length - 1, Math.round(v)))),
      { min: 0, max: TONES.length - 1, step: 1 },
    );
    ui.text('test tone name', () => TONES[this.testTone] ?? 'neutral');
    ui.button('play test line (nearest face)', () => {
      const b = this.nearest();
      if (b) this.play(b.id, TEST_LINE, TONES[this.testTone] ?? 'neutral');
    });
    ui.button('skip lines', () => void this.core.skip());
    ui.text('visemes', () => {
      const b = f();
      if (!b) return '-';
      const parts: string[] = [];
      for (const s of FACE_LAYOUT.visemeSlots) {
        const w = b.face.weights[s]!;
        if (w > 0.01) parts.push(`${FACE_LAYOUT.names[s]} ${w.toFixed(2)}`);
      }
      return parts.length > 0 ? parts.join(', ') : 'rest';
    });
    ui.number('viseme sum', () => r3(f()?.face.visemeSum ?? 0));
    ui.text('expression', () => {
      const b = f();
      if (!b) return '-';
      const vis = new Set(FACE_LAYOUT.visemeSlots);
      const parts: string[] = [];
      b.face.weights.forEach((w, i) => {
        if (!vis.has(i) && w > 0.01) parts.push(`${FACE_LAYOUT.names[i]} ${w.toFixed(2)}`);
      });
      return parts.length > 0 ? parts.join(', ') : 'neutral';
    });
    ui.toggle(
      'gaze',
      () => this.core.gazeEnabled,
      (v) => (this.core.gazeEnabled = v),
    );
    ui.toggle(
      'blinks',
      () => this.core.blinkEnabled,
      (v) => (this.core.blinkEnabled = v),
    );
    ui.text('gaze target', () => {
      const b = f();
      return b ? `${b.face.gaze.kind}${b.face.gaze.id ? ` ${b.face.gaze.id}` : ''}` : '-';
    });
    ui.text('eyes yaw / pitch / err', () => {
      const b = f();
      return b
        ? `${b.rig.yawDeg.toFixed(1)} / ${b.rig.pitchDeg.toFixed(1)} / ${b.rig.aimErrorDeg.toFixed(1)} deg`
        : '-';
    });
    ui.number(
      'speech distance m',
      () => this.speechDistance,
      (v) => (this.speechDistance = Math.max(0, v)),
      { min: 0, max: 40, step: 1 },
    );
  }
}

/** Creates the engine's speech system on an animation system and attaches it. */
export function attachSpeech(
  engine: Engine,
  anim: AnimSystem,
  render: {
    camera: PerspectiveCamera;
    addPreRender(name: string, fn: () => void): () => void;
  },
  preset: QualityPreset,
): SpeechSystem {
  const s = new SpeechSystem(engine, anim, render.camera, preset);
  s.attach(render);
  return s;
}
