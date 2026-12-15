/**
 * Locomotion speed blend (pure, unit-tested). Each moving clip plays at
 * rate = groundSpeed / rootSpeedMps, but only inside RATE_MIN..RATE_MAX: past that the
 * neighbouring clip on the speed ladder takes over by weight, so feet stay planted
 * without cartoon-fast or slow-motion cycles. Moving clips share one normalised phase
 * (offset by each clip's sync marker) so a walk and a jog blended together put their feet
 * down together. Idles keep their own clock. Stance changes cross-fade between ladders.
 */
import type { DirRung, LadderRung, Stance } from './contract';

export const RATE_MIN = 0.8;
export const RATE_MAX = 1.25;
/** Below this ground speed the ladder is pure idle. */
export const IDLE_EPS = 0.02;

export interface RungWeight {
  weight: number;
  /** Rate the clip would play at on its own (clamped). */
  rate: number;
}

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const frac = (v: number): number => v - Math.floor(v);

/**
 * Weights and clamped rates for one ladder at ground speed `v` (m/s). `out` gets one
 * entry per rung; at most two neighbouring rungs carry weight, and weights sum to 1.
 */
export function ladderBlend(ladder: readonly LadderRung[], v: number, out: RungWeight[]): void {
  const n = ladder.length;
  for (let i = 0; i < n; i++) {
    const o = out[i] ?? (out[i] = { weight: 0, rate: 1 });
    o.weight = 0;
    o.rate = 1;
  }
  if (n === 0) return;
  const speed = Math.max(0, v);
  const first = ladder[0]!;
  if (speed <= IDLE_EPS || n === 1) {
    out[0]!.weight = 1;
    out[0]!.rate = first.speed > 0 ? clamp(speed / first.speed, RATE_MIN, RATE_MAX) : 1;
    return;
  }
  // a = fastest rung not faster than v; b = the next one up.
  let a = -1;
  for (let i = 0; i < n; i++) if (ladder[i]!.speed <= speed) a = i;
  if (a === n - 1 || a < 0) {
    const k = a < 0 ? 0 : a;
    const s = ladder[k]!.speed;
    out[k]!.weight = 1;
    out[k]!.rate = s > 0 ? clamp(speed / s, RATE_MIN, RATE_MAX) : 1;
    return;
  }
  const sa = ladder[a]!.speed;
  const sb = ladder[a + 1]!.speed;
  const ra = sa > 0 ? clamp(speed / sa, RATE_MIN, RATE_MAX) : 1;
  const rb = clamp(speed / sb, RATE_MIN, RATE_MAX);
  // Fastest the lower clip can go and slowest the upper one can, kept inside [sa, sb].
  const hiA = Math.min(sa * RATE_MAX, sb);
  const loB = Math.max(sb * RATE_MIN, sa);
  let w: number;
  if (hiA >= loB) {
    // Overlap: both clips can play this speed alone; cross-fade across the overlap, never
    // over less than 10% of the upper clip's speed (a hard switch reads as a pop).
    const mid = (hiA + loB) / 2;
    const half = Math.min(Math.max((hiA - loB) / 2, 0.05 * sb), (sb - sa) / 2);
    w = clamp((speed - (mid - half)) / (2 * half), 0, 1);
  } else {
    // Gap: each clip at its clamp, weights chosen so the blended speed is the ground speed.
    const ea = Math.min(speed, hiA);
    const eb = Math.max(speed, loB);
    w = eb > ea ? clamp((speed - ea) / (eb - ea), 0, 1) : 1;
  }
  out[a]!.weight = 1 - w;
  out[a]!.rate = ra;
  out[a + 1]!.weight = w;
  out[a + 1]!.rate = rb;
}

/** Normalised phase (0..1) of the sample with the largest value, refined by a parabola. */
export function peakPhase(samples: readonly number[]): number {
  const n = samples.length;
  if (n === 0) return 0;
  let best = 0;
  for (let i = 1; i < n; i++) if (samples[i]! > samples[best]!) best = i;
  const y0 = samples[(best - 1 + n) % n]!;
  const y1 = samples[best]!;
  const y2 = samples[(best + 1) % n]!;
  const den = y0 - 2 * y1 + y2;
  const shift = den !== 0 ? clamp((0.5 * (y0 - y2)) / den, -0.5, 0.5) : 0;
  return frac((best + shift) / n);
}

export interface LocoClipState {
  name: string;
  stance: Stance;
  /** Natural speed; 0 = idle (own clock, not phase-synced). */
  speed: number;
  duration: number;
  syncPhase: number;
  weight: number;
  rate: number;
  /** Clip time to sample, seconds. */
  time: number;
  /** Sampled backwards this frame (a forward loop standing in for a missing backpedal). */
  reversed: boolean;
}

export interface LocoInput {
  speed: number;
  stance: Stance;
  /** Play the moving cycle backwards (walking backwards with forward clips). */
  reverse?: boolean;
  /**
   * Direction weights, one per `dirAngles` entry (E-08b, from `DirBlend`). Omitted =
   * forward ladder only.
   */
  dir?: readonly number[];
}

/** Directional loops per stance (`loco_dir`), from `dirRungs`. */
export interface DirLadders {
  stand: readonly DirRung[];
  crouch: readonly DirRung[];
}

interface SlotLadder {
  rungs: readonly LadderRung[];
  idx: number[];
  tmp: RungWeight[];
  /** Forward loops sampled backwards (backpedal with no backpedal clip). */
  reversed: boolean;
}

/**
 * Stateful blender over a stand ladder and a crouch ladder, and (E-08b) one more ladder
 * per direction: the stance's idle plus its directional loop. A direction a stance has no
 * loop for falls back to the forward ladder, sampled backwards for backpedalling. `update`
 * fills `clips` (weights, clip times) and the summary fields; the caller copies them onto
 * actions.
 */
export class LocoBlender {
  readonly clips: LocoClipState[];
  /** 0 = standing ladder, 1 = crouch ladder. */
  crouch = 0;
  /** Shared normalised phase of the moving clips. */
  phase = 0;
  /** Effective playback rate of the heaviest moving clip (debug). */
  rate = 0;
  /** Heaviest clip (debug). */
  leader = '';
  stanceFadeSeconds = 0.25;
  /** Directions with a slot ladder (sorted, 0 included); empty without `loco_dir` clips. */
  readonly dirAngles: readonly number[];
  /** Per-character multiplier on the moving cycle rate (variation; 1 = the clip's pace). */
  rateScale = 1;
  /** Per-character multiplier on idle playback speed (variation). */
  idleRate = 1;

  /** Per direction slot: [stand ladder, crouch ladder]; slot `fwdSlot` is the speed ladder. */
  private readonly slots: Array<[SlotLadder, SlotLadder]> = [];
  private readonly fwdSlot: number;
  private readonly fwdOnly = [1];
  private readonly revW: number[];

  constructor(
    standLadder: readonly LadderRung[],
    crouchLadder: readonly LadderRung[],
    dir?: DirLadders,
  ) {
    this.clips = [];
    const indexOf = new Map<string, number>();
    const add = (rungs: readonly LadderRung[], stance: Stance): number[] =>
      rungs.map((r) => {
        const known = indexOf.get(r.name);
        if (known !== undefined) return known;
        this.clips.push({
          name: r.name,
          stance,
          speed: r.speed,
          duration: r.duration,
          syncPhase: r.syncPhase,
          weight: 0,
          rate: 1,
          time: 0,
          reversed: false,
        });
        indexOf.set(r.name, this.clips.length - 1);
        return this.clips.length - 1;
      });
    const ladder = (
      rungs: readonly LadderRung[],
      stance: Stance,
      reversed = false,
    ): SlotLadder => ({
      rungs,
      idx: add(rungs, stance),
      tmp: [],
      reversed,
    });
    const fwd: [SlotLadder, SlotLadder] = [
      ladder(standLadder, 'stand'),
      ladder(crouchLadder, 'crouch'),
    ];
    const all = [...(dir?.stand ?? []), ...(dir?.crouch ?? [])];
    const angles: number[] = [0];
    for (const r of all)
      if (!angles.some((a) => Math.abs(a - r.angle) < 1e-3)) angles.push(r.angle);
    angles.sort((a, b) => a - b);
    this.dirAngles = all.length > 0 ? angles : [];
    this.fwdSlot = Math.max(0, this.dirAngles.indexOf(0));
    if (this.dirAngles.length === 0) this.slots.push(fwd);
    for (const angle of this.dirAngles) {
      if (angle === 0) {
        this.slots.push(fwd);
        continue;
      }
      const forStance = (
        rungs: readonly DirRung[],
        base: readonly LadderRung[],
        stance: Stance,
      ): SlotLadder => {
        const own = rungs.find((r) => Math.abs(r.angle - angle) < 1e-3);
        if (!own) return ladder(base, stance, Math.abs(Math.abs(angle) - Math.PI) < 1e-3);
        const idle = base.filter((r) => r.speed === 0).slice(0, 1);
        return ladder([...idle, own], stance);
      };
      this.slots.push([
        forStance(dir?.stand ?? [], standLadder, 'stand'),
        forStance(dir?.crouch ?? [], crouchLadder, 'crouch'),
      ]);
    }
    this.revW = this.clips.map(() => 0);
    if (crouchLadder.length === 0) this.stanceFadeSeconds = 0;
  }

  private get hasCrouch(): boolean {
    return this.slots[this.fwdSlot]![1].rungs.length > 0;
  }

  /** Jumps straight to a stance (spawn, teleport) without a cross-fade. */
  snapStance(stance: Stance): void {
    this.crouch = stance === 'crouch' && this.hasCrouch ? 1 : 0;
  }

  update(dt: number, input: LocoInput): void {
    const target = input.stance === 'crouch' && this.hasCrouch ? 1 : 0;
    if (this.stanceFadeSeconds <= 0) this.crouch = target;
    else {
      const step = dt / this.stanceFadeSeconds;
      this.crouch =
        target > this.crouch
          ? Math.min(target, this.crouch + step)
          : Math.max(target, this.crouch - step);
    }
    const c = this.crouch * this.crouch * (3 - 2 * this.crouch);
    for (const cl of this.clips) {
      cl.weight = 0;
      cl.rate = 1;
    }
    const revW = this.revW;
    revW.fill(0);
    const dirW = input.dir && input.dir.length === this.slots.length ? input.dir : null;
    const apply = (l: SlotLadder, k: number): void => {
      if (k <= 0) return;
      ladderBlend(l.rungs, input.speed, l.tmp);
      l.idx.forEach((ci, j) => {
        const cl = this.clips[ci]!;
        const w = l.tmp[j]!.weight * k;
        if (w <= 0) return;
        // A clip in two slots (an idle; a forward loop also standing in backwards) keeps
        // the rate of its heavier use.
        if (w > cl.weight) cl.rate = l.tmp[j]!.rate;
        cl.weight += w;
        if (l.reversed) revW[ci] = revW[ci]! + w;
      });
    };
    for (let s = 0; s < this.slots.length; s++) {
      const w = dirW ? dirW[s]! : s === this.fwdSlot ? this.fwdOnly[0]! : 0;
      if (w <= 0) continue;
      apply(this.slots[s]![0], w * (1 - c));
      apply(this.slots[s]![1], w * c);
    }

    // Shared cycle frequency: weight-averaged (rate / duration) over moving clips.
    let wSum = 0;
    let fSum = 0;
    let lead: LocoClipState | null = null;
    for (const cl of this.clips) {
      if (cl.speed <= 0 || cl.weight <= 0) continue;
      wSum += cl.weight;
      fSum += (cl.weight * cl.rate) / cl.duration;
      if (!lead || cl.weight > lead.weight) lead = cl;
    }
    const freq = wSum > 0 ? (fSum / wSum) * this.rateScale : 0;
    // Legacy reverse (no direction slots): the whole cycle runs backwards.
    const back = !dirW && input.reverse === true;
    this.phase = frac(this.phase + (back ? -1 : 1) * freq * dt);
    this.rate = lead ? freq * lead.duration : 0;
    this.leader = lead?.name ?? '';
    let heaviest: LocoClipState | null = lead;
    for (let i = 0; i < this.clips.length; i++) {
      const cl = this.clips[i]!;
      cl.reversed = revW[i]! * 2 > cl.weight;
      if (cl.speed > 0)
        cl.time = frac((cl.reversed ? -this.phase : this.phase) + cl.syncPhase) * cl.duration;
      else {
        // Idles run on their own clock, only while they show.
        if (cl.weight > 0) cl.time = (cl.time + dt * this.idleRate) % cl.duration;
        if (!heaviest || cl.weight > heaviest.weight) heaviest = cl;
      }
    }
    if (heaviest && (!lead || heaviest.weight > lead.weight)) this.leader = heaviest.name;
  }

  /**
   * Makes this blender differ from its neighbours (a crowd must not move in unison): a seed in
   * 0..1 sets where each idle clip starts and how fast it runs (+-8 %), a small offset of the
   * walking phase (+-`phaseSpread` of a cycle, so a marching file keeps its cadence but is not
   * a mirror image), and a pace within +-`rateSpread` (the foot plant is out by at most that).
   * Seed 0.5 with zero spreads is the neutral character.
   */
  vary(seed: number, phaseSpread = 0.08, rateSpread = 0.025): void {
    const u = (k: number): number => frac(seed * k + 0.137 * k);
    this.phase = frac((u(1) - 0.5) * 2 * phaseSpread);
    this.rateScale = 1 + (u(3.7) - 0.5) * 2 * rateSpread;
    this.idleRate = 1 + (u(7.3) - 0.5) * 0.16;
    this.clips.forEach((cl, i) => {
      if (cl.speed <= 0) cl.time = frac(u(11.1 + i)) * cl.duration;
    });
  }

  /** Sum of weights (1 when a ladder is present; for tests). */
  totalWeight(): number {
    return this.clips.reduce((s, c) => s + c.weight, 0);
  }
}
