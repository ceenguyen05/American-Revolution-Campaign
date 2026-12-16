/**
 * Runs every animated character once per rendered frame (anim follows sim time, ADR 0005
 * §7): drivers write params, then LOD by camera distance, update-rate LOD (half rate past
 * the full-rig range, frozen off screen), foot IK within range, and the "Animation" debug
 * panel and `state().sections.anim`.
 *
 * Updates run in the render system's pre-render hook, so the camera and the player have
 * moved for this frame whatever order systems were registered in.
 *
 * E-08b: pairs (`addPair`) show in the panel's "Direction, pairs, seats" folder and in
 * `state().sections.anim.pairs`; seated characters are counted in `seated`.
 */
import { Frustum, Matrix4, Sphere, Vector3, type PerspectiveCamera } from 'three/webgpu';
import type { DebugControls } from '../../core/debug/registry';
import type { Engine } from '../../core/engine';
import { FIXED_DT } from '../../core/loop';
import type { QualityPreset } from '../../core/presets';
import { RATE_MAX, RATE_MIN } from './blend';
import { NO_SHADOW, type AnimatedCharacter, type Placement } from './character';
import type { PairController } from './pair';

/** Writes `ch.params` and returns where the character's feet are this frame. */
export type CharacterDriver = (ch: AnimatedCharacter, dt: number) => Placement;

export interface AnimLodSettings {
  /**
   * LOD by camera distance, m: LOD1 up to [0], LOD2 up to [1], LOD3 beyond (so [1] is the far swap,
   * the one that shows: E-26 moved it out from 15/20/30 m). [2] is not used by the picker.
   */
  lodDistances: [number, number, number];
  /** Full-rate updates within this distance; half rate beyond. */
  fullRateDistance: number;
  /** Quarter-rate updates beyond this distance. */
  quarterRateDistance: number;
  /** Foot IK within this distance (0 = only characters marked `alwaysIk`). */
  ikDistance: number;
  /** NPC shadows within this distance. */
  shadowDistance: number;
  /** Breathing and head life (life.ts) within this distance; a fall plays at any distance. */
  lifeDistance: number;
}

export function lodSettingsFor(preset: QualityPreset): AnimLodSettings {
  switch (preset.id) {
    case 'low':
      return {
        // E-12 (2026-12-15): 5 and 16 m, was 6 and 22. M11's start has 12 men between 4.8 and 5.4 m: LOD2 there cut its
        // shadow-frame triangles from 894k to 773k; the face reads fine at LOD2 from 5 m (about 135 px tall).
        lodDistances: [5, 16, 40],
        fullRateDistance: 25,
        quarterRateDistance: 40,
        ikDistance: 10,
        shadowDistance: preset.shadows.npcCastDistance || 25,
        lifeDistance: 14,
      };
    case 'medium':
      return {
        lodDistances: [8, 30, 50],
        fullRateDistance: 35,
        quarterRateDistance: 60,
        ikDistance: 15,
        shadowDistance: 50,
        lifeDistance: 30,
      };
    default:
      return {
        lodDistances: [12, 45, 70],
        fullRateDistance: 50,
        quarterRateDistance: 90,
        ikDistance: 15,
        shadowDistance: 80,
        lifeDistance: 45,
      };
  }
}

/**
 * E-26: how far past a boundary a man must walk before he drops to the coarser LOD. Going the
 * other way the raw boundary applies, so a man pacing on a boundary (breathing, camera bob) does
 * not flip every frame, and the one swap that shows is the far one, at a distance where the
 * silhouette is about 30 px tall on Low (960x540).
 */
export const LOD_HYSTERESIS = 0.1;

/** LOD 1..3 for a camera distance, sticking to `current` until the distance clears its boundary by the hysteresis. */
export function pickLod(
  d: number,
  current: number,
  distances: readonly [number, number, number],
): number {
  const raw = d < distances[0] ? 1 : d < distances[1] ? 2 : 3;
  if (current >= 1 && current <= 3 && raw > current) {
    const leave = distances[current - 1]! * (1 + LOD_HYSTERESIS);
    if (d < leave) return current;
  }
  return raw;
}

interface Entry {
  ch: AnimatedCharacter;
  driver: CharacterDriver;
  /** Player body: fixed LOD, always full rate and IK, never culled. */
  focus: boolean;
  pendingDt: number;
  frame: number;
  distance: number;
  culled: boolean;
}

const r3 = (v: number): number => Math.round(v * 1000) / 1000;

export class AnimSystem {
  readonly lod: AnimLodSettings;
  private readonly entries: Entry[] = [];
  private readonly pairs: PairController[] = [];
  private lastSteps: number;
  private frameNo = 0;
  /** Total update cost of the last frame, ms. */
  lastMs = 0;
  updatedLastFrame = 0;
  /**
   * LOD changes since the start, and the longest run of them in one second (E-25): the measure
   * that decides whether a cross-fade between LODs is worth its extra draws.
   */
  lodSwaps = 0;
  private swapWindow = { start: 0, count: 0 };
  swapsPerSecondPeak = 0;
  private avgMs = 0;
  private readonly frustum = new Frustum();
  private readonly projView = new Matrix4();
  private readonly sphere = new Sphere(new Vector3(), 1.2);
  /** Index of the character the panel and `state()` show in detail. */
  focusIndex = 0;
  /** Debug overrides (panel, `__game.command('anim', key, value)`). */
  readonly debug = {
    /** Foot IK for NPCs (the focus character has its own toggle). */
    npcIk: true,
    npcShadows: true,
    /** Lock NPC LOD (-1 = by distance). */
    lockLod: -1,
    /** Procedural life (breathing, head, collapse) for NPCs; off isolates its cost. */
    life: true,
    /** Skip all updates (poses freeze): isolates the mixer cost from the GPU cost. */
    paused: false,
    /** E-11c: hide off-screen NPCs past their shadow range (no draw calls for them). */
    hideCulled: true,
    /** Held men (rate-skipped frames, pause) skip their bone matrix work; off to compare the cost. */
    holdPoses: true,
  };

  constructor(
    private readonly engine: Engine,
    private readonly camera: PerspectiveCamera,
    preset: QualityPreset,
  ) {
    this.lod = lodSettingsFor(preset);
    this.lastSteps = engine.loop.totalSteps;
  }

  add(
    ch: AnimatedCharacter,
    driver: CharacterDriver,
    options: { focus?: boolean } = {},
  ): () => void {
    const e: Entry = {
      ch,
      driver,
      focus: options.focus === true,
      pendingDt: 0,
      frame: this.entries.length,
      distance: 0,
      culled: false,
    };
    // The player's own body keeps its pose to the clips (its head is the camera's).
    if (e.focus && ch.life) ch.life.enabled = false;
    if (e.focus) {
      ch.blender.vary(0.5, 0, 0);
      ch.blender.idleRate = 1;
    }
    this.entries.push(e);
    return () => {
      const i = this.entries.indexOf(e);
      if (i >= 0) this.entries.splice(i, 1);
      // Whoever reuses the character gets it live again.
      ch.setPoseHeld(false);
    };
  }

  /** Shows a pair in the panel and `state()` (register its anchor before its partner). */
  addPair(pair: PairController): () => void {
    this.pairs.push(pair);
    return () => {
      const i = this.pairs.indexOf(pair);
      if (i >= 0) this.pairs.splice(i, 1);
    };
  }

  get count(): number {
    return this.entries.length;
  }

  /**
   * The frustum result of the character's last update (`culled`), or null when it is not
   * in this system. Focus characters are never culled. Read by the speech pass (E-09).
   */
  visibility(ch: AnimatedCharacter): { culled: boolean } | null {
    for (const e of this.entries) if (e.ch === ch) return e;
    return null;
  }

  get focused(): AnimatedCharacter | null {
    return (this.entries.find((e) => e.focus) ?? this.entries[this.focusIndex])?.ch ?? null;
  }

  /**
   * Updates run as a render pre-pass (after every frame system has moved the camera and
   * the player, right before the scene draws), on sim time.
   */
  attach(render: { addPreRender(name: string, fn: () => void): () => void }): () => void {
    const e = this.engine;
    const disposers = [
      render.addPreRender('anim', () => {
        // Manual stepping (tests): advance by the sim steps taken, so poses are exact.
        let dt = e.time.current.simDt;
        if (e.flags.test) {
          const steps = e.loop.totalSteps;
          dt = (steps - this.lastSteps) * FIXED_DT;
          this.lastSteps = steps;
        }
        this.update(dt);
      }),
      e.addStateSection('anim', () => this.view()),
      e.addCommand('anim', (key, value) => {
        // `anim 'lodDistances' [near, far, unused]`: try a band set live (tuning and probes).
        if (key === 'lodDistances') {
          if (!Array.isArray(value) || value.length !== 3 || value.some((v) => !(v > 0)))
            throw new RangeError('anim: lodDistances wants three positive metres');
          this.lod.lodDistances = [value[0], value[1], value[2]] as [number, number, number];
          return { lodDistances: this.lod.lodDistances };
        }
        const d = this.debug as Record<string, unknown>;
        if (typeof key !== 'string' || !(key in d))
          throw new RangeError(`anim: unknown ${String(key)}`);
        d[key] = value;
        if (key === 'holdPoses' && !value) for (const m of this.entries) m.ch.setPoseHeld(false);
        return { ...this.debug };
      }),
      e.debug.register('Animation', (ui) => this.buildPanel(ui)),
    ];
    return () => {
      for (const d of disposers) d();
    };
  }

  update(dt: number): void {
    const t0 = performance.now();
    this.frameNo++;
    const cam = this.camera;
    cam.updateMatrixWorld();
    this.projView.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projView);
    const camPos = cam.getWorldPosition(new Vector3());
    const L = this.lod;
    const dbg = this.debug;
    let updated = 0;
    if (dbg.paused) {
      this.updatedLastFrame = 0;
      return;
    }
    for (const e of this.entries) {
      const ch = e.ch;
      e.pendingDt += dt;
      const place = e.driver(ch, dt);
      if (!e.focus) {
        const d = Math.hypot(place.x - camPos.x, place.y - camPos.y, place.z - camPos.z);
        e.distance = d;
        const lodBefore = ch.lod;
        ch.setLod(
          dbg.lockLod >= 0
            ? dbg.lockLod
            : Math.max(ch.lodFloor, pickLod(d, lodBefore, L.lodDistances)),
        );
        if (ch.lod !== lodBefore && lodBefore >= 0) this.noteSwap();
        const shadow = dbg.npcShadows && ch.shadowAllowed && d < L.shadowDistance;
        // Every part but the face bits (dressed members, E-11c, cast from garments too).
        for (const p of ch.parts) if (!NO_SHADOW.has(p.part)) p.mesh.castShadow = shadow;
        this.sphere.center.set(place.x, place.y + 0.9, place.z);
        e.culled = !this.frustum.intersectsSphere(this.sphere);
        // Skinned meshes are never frustum-culled by the renderer (their bounds are the bind
        // pose), so an off-screen man would still be submitted. Hide him unless his shadow can
        // fall into view.
        ch.root.visible = dbg.hideCulled ? !(e.culled && d > L.shadowDistance) : true;
        ch.lifeNear = d < L.lifeDistance;
        if (ch.life) ch.life.enabled = dbg.life;
        ch.footIkEnabled = dbg.npcIk && ch.footIk !== null && d < L.ikDistance;
        // Off screen: hold the pose. Far: every other frame.
        if (e.culled) {
          ch.setPoseHeld(false);
          // A seated root lives in its socket's space and moves with it.
          if (!ch.seat) ch.root.position.set(place.x, place.y, place.z);
          continue;
        }
        const every = d > L.quarterRateDistance ? 4 : d > L.fullRateDistance ? 2 : 1;
        if ((this.frameNo + e.frame) % every !== 0) {
          // The pose stands until his next turn: no matrix work for his bones meanwhile.
          if (dbg.holdPoses && !ch.seat) ch.setPoseHeld(true);
          continue;
        }
      }
      if (dt === 0 && e.pendingDt === 0 && ch.animTime > 0) {
        if (dbg.holdPoses && !e.focus && !ch.seat) ch.setPoseHeld(true);
        continue;
      }
      ch.setPoseHeld(false);
      ch.update(e.pendingDt, place);
      e.pendingDt = 0;
      updated++;
    }
    this.updatedLastFrame = updated;
    this.lastMs = performance.now() - t0;
    this.avgMs = this.avgMs === 0 ? this.lastMs : this.avgMs * 0.95 + this.lastMs * 0.05;
  }

  private noteSwap(): void {
    this.lodSwaps++;
    const now = performance.now();
    const w = this.swapWindow;
    if (now - w.start > 1000) {
      w.start = now;
      w.count = 0;
    }
    w.count++;
    if (w.count > this.swapsPerSecondPeak) this.swapsPerSecondPeak = w.count;
  }

  view(): Record<string, unknown> {
    const f = this.focused;
    const lods = [0, 0, 0, 0];
    let draws = 0;
    // Men by camera distance, m: how many sit inside each LOD band (the number a tri budget needs).
    const [d1, d2] = this.lod.lodDistances;
    const bands = { near: 0, mid: 0, far: 0 };
    for (const e of this.entries) {
      lods[e.ch.lod] = (lods[e.ch.lod] ?? 0) + 1;
      draws += e.culled ? 0 : e.ch.drawCalls();
      if (!e.focus) bands[e.distance < d1 ? 'near' : e.distance < d2 ? 'mid' : 'far']++;
    }
    return {
      distanceBands: bands,
      characters: this.entries.length,
      updatedLastFrame: this.updatedLastFrame,
      held: this.entries.reduce((n, e) => n + (e.ch.poseHeld ? 1 : 0), 0),
      frameMs: r3(this.lastMs),
      avgMs: r3(this.avgMs),
      perCharacterUs:
        this.updatedLastFrame > 0 ? Math.round((this.avgMs * 1000) / this.updatedLastFrame) : 0,
      lods,
      lodSwaps: this.lodSwaps,
      lodSwapsPerSecondPeak: this.swapsPerSecondPeak,
      mainDraws: draws,
      seated: this.entries.filter((e) => e.ch.seat !== null).length,
      pairs: this.pairs.map((p) => p.view()),
      focus: f ? characterView(f) : null,
    };
  }

  private buildPanel(ui: DebugControls): void {
    const f = (): AnimatedCharacter | null => this.focused;
    ui.number('characters', () => this.entries.length);
    ui.number('updated / frame', () => this.updatedLastFrame);
    ui.number('anim ms (avg)', () => r3(this.avgMs));
    ui.text('lods 0/1/2/3', () => (this.view().lods as number[]).join(' / '));
    ui.text(
      'LOD swaps (total / peak per s)',
      () => `${this.lodSwaps} / ${this.swapsPerSecondPeak}`,
    );
    ui.button('reset swap peak', () => {
      this.lodSwaps = 0;
      this.swapsPerSecondPeak = 0;
    });
    ui.text('focus clip weights', () => {
      const ch = f();
      if (!ch) return '-';
      return Object.entries(ch.weights())
        .map(([k, v]) => `${k.replace(/^loco_/, '')} ${v.toFixed(2)}`)
        .join(', ');
    });
    ui.text('rate (leader)', () => {
      const ch = f();
      return ch
        ? `${ch.blender.rate.toFixed(2)} ${ch.blender.leader} (clamp ${RATE_MIN}-${RATE_MAX})`
        : '-';
    });
    ui.number('phase', () => r3(f()?.blender.phase ?? 0));
    ui.number('crouch blend', () => r3(f()?.blender.crouch ?? 0));
    ui.text('turn', () => {
      const ch = f();
      if (!ch) return '-';
      const gap = (ch.turn.gap(ch.params.heading) * 180) / Math.PI;
      return `${ch.turn.turning ? 'turning' : 'idle'} gap ${gap.toFixed(0)} deg, turns ${ch.turn.turns}`;
    });
    ui.toggle(
      'foot IK',
      () => f()?.footIkEnabled ?? false,
      (v) => {
        const ch = f();
        if (ch) ch.footIkEnabled = v && ch.footIk !== null;
      },
    );
    ui.text('foot error / residual / pelvis cm', () => {
      const s = f()?.footIk?.stats;
      return s ? `${s.errorCm} / ${s.residualCm} / ${s.pelvisCm}` : '-';
    });
    ui.number('focus update ms', () => r3(f()?.updateMs ?? 0));
    const dp = ui.folder('Direction, pairs, seats');
    dp.toggle(
      'direction clips (focus)',
      () => f()?.dirEnabled ?? false,
      (v) => {
        const ch = f();
        if (ch) ch.dirEnabled = v;
      },
    );
    dp.text('direction weights', () => {
      const d = f()?.dir;
      if (!d) return 'no loco_dir clips';
      return Object.entries(d.view())
        .map(([k, v]) => `${k} ${v.toFixed(2)}`)
        .join(', ');
    });
    dp.text('travel / body warp deg', () => {
      const d = f()?.dir;
      if (!d) return '-';
      const rel = Number.isNaN(d.rel) ? '-' : ((d.rel * 180) / Math.PI).toFixed(0);
      return `${rel} / ${((d.warp * 180) / Math.PI).toFixed(0)}`;
    });
    dp.number(
      'boundary band deg',
      () => f()?.dir?.tuning.bandDeg ?? 0,
      (v) => {
        for (const e of this.entries) if (e.ch.dir) e.ch.dir.tuning.bandDeg = v;
      },
      { min: 0, max: 45, step: 1 },
    );
    dp.text('override (focus)', () => f()?.activeOverride?.kind ?? 'none');
    dp.text('pairs', () =>
      this.pairs.length === 0
        ? 'none'
        : this.pairs
            .map((p) => {
              const v = p.view();
              const rest = v.idle ? ' idle' : v.stopped ? ' settling' : '';
              return `${v.kind}${v.placeholder ? ' (placeholder)' : ''}${rest} phase ${v.phase.toFixed(2)} rate ${v.rate.toFixed(2)} cap ${v.speedCap.toFixed(2)} m/s, off ${v.offsetErrorCm} cm, spread ${v.phaseSpread}`;
            })
            .join(' | '),
    );
    dp.number(
      'pair cap rate',
      () => this.pairs[0]?.spec.capRate ?? 0,
      (v) => {
        for (const p of this.pairs) p.spec.capRate = v;
      },
      { min: 0.5, max: 1.25, step: 0.05 },
    );
    dp.number('seated', () => this.entries.filter((e) => e.ch.seat !== null).length);
    const npc = ui.folder('NPCs');
    npc.toggle(
      'foot IK',
      () => this.debug.npcIk,
      (v) => (this.debug.npcIk = v),
    );
    npc.toggle(
      'shadows',
      () => this.debug.npcShadows,
      (v) => (this.debug.npcShadows = v),
    );
    npc.number(
      'lock LOD (-1 auto)',
      () => this.debug.lockLod,
      (v) => (this.debug.lockLod = Math.round(v)),
      { min: -1, max: 3, step: 1 },
    );
    npc.toggle(
      'hide off-screen',
      () => this.debug.hideCulled,
      (v) => (this.debug.hideCulled = v),
    );
    npc.toggle(
      'hold poses between updates',
      () => this.debug.holdPoses,
      (v) => {
        this.debug.holdPoses = v;
        if (!v) for (const e of this.entries) e.ch.setPoseHeld(false);
      },
    );
    npc.toggle(
      'procedural life',
      () => this.debug.life,
      (v) => (this.debug.life = v),
    );
    npc.toggle(
      'pause updates',
      () => this.debug.paused,
      (v) => (this.debug.paused = v),
    );
    ui.number(
      'focus index',
      () => this.focusIndex,
      (v) => (this.focusIndex = Math.max(0, Math.min(this.entries.length - 1, Math.round(v)))),
      { min: 0, max: Math.max(0, this.entries.length - 1), step: 1 },
    );
  }
}

export function characterView(ch: AnimatedCharacter): Record<string, unknown> {
  const hip = ch.model.getObjectByName('LeftUpLeg');
  const q = hip?.quaternion;
  return {
    weights: ch.weights(),
    rate: r3(ch.blender.rate),
    leader: ch.blender.leader,
    phase: r3(ch.blender.phase),
    crouch: r3(ch.blender.crouch),
    stance: ch.params.stance,
    speed: r3(ch.params.speed),
    bodyYawDeg: r3((ch.turn.bodyYaw * 180) / Math.PI),
    turning: ch.turn.turning,
    turns: ch.turn.turns,
    reverse: ch.turn.reverse,
    dir: ch.dir && ch.dirEnabled ? ch.dir.view() : null,
    dirRelDeg: ch.dir && !Number.isNaN(ch.dir.rel) ? r3((ch.dir.rel * 180) / Math.PI) : null,
    warpDeg: ch.dir ? r3((ch.dir.warp * 180) / Math.PI) : 0,
    override: ch.activeOverride?.kind ?? null,
    seated: ch.seat !== null,
    footIk: ch.footIkEnabled,
    foot: ch.footIk ? { ...ch.footIk.stats } : null,
    lod: ch.lod,
    animTime: r3(ch.animTime),
    updateMs: r3(ch.updateMs),
    // A pose fingerprint: the left thigh's local rotation changes as the legs move.
    leftThigh: q ? [r3(q.x), r3(q.y), r3(q.z), r3(q.w)] : null,
  };
}
