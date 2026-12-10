/**
 * Paired animation (E-08b): two characters driven by one controller so they stay in phase
 * and keep their spacing. The M11 assisted walk (ADR 0012 S-20) plays the contract's pair
 * clips (`pair` block: same duration and speed, played at one time and rate, LoopRepeat);
 * the M12 body carry (S-33) has no clips yet, so it runs as a placeholder behind the same
 * interface: both bearers walk the locomotion ladder on the pair's phase and hold their
 * arms in a procedural grip. When art ships carry clips under the contract's pair block,
 * `pairSpec` picks them up and the placeholder retires with no caller change.
 *
 * Use: `const pair = new PairController(spec, anchorRole)`, `pair.bind(role, ch)` for both
 * characters (the anchor first; it is the one gameplay moves), then drive the partner with
 * `pair.partnerPlace(out)` from its animation driver. Keep the anchor's move speed under
 * `pair.speedCap`. `pair.release()` hands both back to locomotion.
 *
 * E-08c (ADR 0020 decision 13): a stopped pair settles to an idle. Below `PAIR_STOP_SPEED`
 * the shared phase eases the short way round to the start of the loop, never faster than the
 * walk itself, so both bodies come to rest on the first frame of the cycle with the grip held
 * (the placeholder's locomotion also fades to its idle). Moving again starts from that frame.
 */
import { LoopRepeat, Object3D, type AnimationAction } from 'three/webgpu';
import { RATE_MAX } from './blend';
import type { AnimatedCharacter, AnimOverride, Placement } from './character';
import { ANIM_CONTRACT, buildLadder, pairClips, type AnimSetManifest } from './contract';
import { applyHold, armSegments, type LimbHold, type LimbSet } from './pose';
import { wrapAngle } from './turn';

export type PairKind = 'assist' | 'carry';
export const PAIR_KINDS: readonly PairKind[] = ['assist', 'carry'];

/** Role names per kind: [first, second]. The contract's pair blocks use the same names. */
export const PAIR_ROLES: Readonly<Record<PairKind, readonly [string, string]>> = {
  assist: ['wounded', 'helper'],
  carry: ['shoulders', 'feet'],
};

export interface PairRoleSpec {
  role: string;
  /** Clip this role plays; null = placeholder (locomotion plus `hold`). */
  clip: string | null;
  /** Partner position in this role's glTF axes (x left, y up, z forward), m. */
  partnerOffset: readonly [number, number, number];
  /** Placeholder arm hold (model space, left arm; the right mirrors). */
  hold?: LimbHold;
}

export interface PairSpec {
  kind: PairKind;
  roles: readonly [PairRoleSpec, PairRoleSpec];
  /** Natural ground speed of the cycle, m/s. */
  speed: number;
  /** Cycle length, s. */
  duration: number;
  /** Move speed cap while paired = speed x capRate. */
  capRate: number;
  /** True while no clips exist for this kind (procedural hold on locomotion). */
  placeholder: boolean;
  /** Height of the carried load's socket above the anchor's feet, m (0 = none). */
  loadHeight: number;
}

/** Placeholder holds and spacing for kinds whose clips have not shipped. */
const PLACEHOLDER: Record<
  PairKind,
  { offset: readonly [number, number, number]; holds: [LimbHold, LimbHold]; loadHeight: number }
> = {
  // S-20 fallback: the wounded man walks beside the helper, arms low.
  assist: {
    offset: [0.6, 0, 0],
    holds: [
      { upper: [0.1, -0.95, 0.15], lower: [0.05, -0.8, 0.5] },
      { upper: [0.1, -0.95, 0.15], lower: [0.05, -0.8, 0.5] },
    ],
    loadHeight: 0,
  },
  // S-33: the man at the shoulders walks behind with his hands under the arms; the man at
  // the feet walks ahead holding the legs at his hips. 1.7 m between their feet.
  carry: {
    offset: [0, 0, 1.7],
    holds: [
      { upper: [0.18, -0.75, 0.62], lower: [-0.1, -0.35, 0.93] },
      { upper: [0.12, -0.95, -0.28], lower: [0.05, -0.9, -0.4] },
    ],
    loadHeight: 0.85,
  },
};

const CAP_RATE: Record<PairKind, number> = { assist: 1.1, carry: 1.0 };

/**
 * The spec for a pair kind from an animation set: the contract's pair clips when the set
 * holds both sides, else the placeholder on the set's slowest standing walk. Null when the
 * set has no walk to stand in.
 */
export function pairSpec(
  kind: PairKind,
  manifest: AnimSetManifest,
  contract = ANIM_CONTRACT,
): PairSpec | null {
  const [r0, r1] = PAIR_ROLES[kind];
  const clips = pairClips(manifest, contract);
  const a = clips.find((c) => c.role === r0 && c.partnerRole === r1);
  const b = clips.find((c) => c.role === r1 && c.partnerRole === r0);
  if (a && b) {
    return {
      kind,
      roles: [
        { role: r0, clip: a.name, partnerOffset: a.partnerOffset },
        { role: r1, clip: b.name, partnerOffset: b.partnerOffset },
      ],
      speed: a.speed,
      duration: a.duration,
      capRate: CAP_RATE[kind],
      placeholder: false,
      loadHeight: PLACEHOLDER[kind].loadHeight,
    };
  }
  const walk = buildLadder(manifest, 'stand', [], 'loco', contract).find((r) => r.speed > 0);
  if (!walk) return null;
  const p = PLACEHOLDER[kind];
  const [ox, oy, oz] = p.offset;
  return {
    kind,
    roles: [
      { role: r0, clip: null, partnerOffset: [ox, oy, oz], hold: p.holds[0] },
      { role: r1, clip: null, partnerOffset: [-ox, -oy, -oz], hold: p.holds[1] },
    ],
    speed: walk.speed,
    duration: walk.duration,
    capRate: CAP_RATE[kind],
    placeholder: true,
    loadHeight: p.loadHeight,
  };
}

/**
 * Where the partner stands for an anchor at `anchor` facing `heading` (ADR 0003 sense),
 * given the anchor role's `partnerOffset` (glTF axes: x left, z forward). Pure.
 */
export function partnerPosition(
  anchor: Placement,
  heading: number,
  offset: readonly [number, number, number],
  out: Placement,
): Placement {
  const s = Math.sin(heading);
  const c = Math.cos(heading);
  // forward = (sin h, -cos h), left = (-cos h, -sin h) in map x / z.
  out.x = anchor.x + s * offset[2] - c * offset[0];
  out.y = anchor.y + offset[1];
  out.z = anchor.z - c * offset[2] - s * offset[0];
  return out;
}

const FADE_SECONDS = 0.2;
const frac = (v: number): number => v - Math.floor(v);

/** Anchor ground speed under which a pair counts as stopped, m/s. */
export const PAIR_STOP_SPEED = 0.06;
/** Time constant of the settle to the first frame, s. */
export const PAIR_SETTLE_SECONDS = 0.15;

/**
 * The phase a stopped pair moves to after `step` seconds: toward 0 (mod 1) the short way,
 * eased with `PAIR_SETTLE_SECONDS`, at most one natural cycle rate. Snaps under 0.002. Pure.
 */
export function settlePhase(phase: number, step: number, duration: number): number {
  const p = frac(phase);
  const d = p > 0.5 ? 1 - p : -p; // signed distance to the loop start, short way round
  if (Math.abs(d) < 0.002) return 0;
  const eased = d * (1 - Math.exp(-step / PAIR_SETTLE_SECONDS));
  const max = step / Math.max(1e-3, duration);
  const move = Math.max(-max, Math.min(max, eased));
  const next = frac(p + move);
  return Math.abs(next) < 0.002 || Math.abs(1 - next) < 0.002 ? 0 : next;
}

class PairMember implements AnimOverride {
  readonly kind: string;
  readonly suspendsLocomotion: boolean;
  readonly suspendsFootIk = false;
  ch: AnimatedCharacter | null = null;
  /** Seconds this member has advanced since binding (the shared clock reads it). */
  time = 0;
  /** Phase this member last posed at (debug: spread between members). */
  sampledPhase = 0;
  weight = 0;
  private action: AnimationAction | null = null;
  private arms: LimbSet | null = null;

  constructor(
    private readonly pair: PairController,
    readonly index: number,
    readonly spec: PairRoleSpec,
  ) {
    this.kind = `pair-${pair.spec.kind}`;
    this.suspendsLocomotion = spec.clip !== null;
  }

  attach(ch: AnimatedCharacter): void {
    this.ch = ch;
    this.time = 0;
    this.weight = 0;
    if (this.spec.clip) {
      const a = ch.action(this.spec.clip);
      if (!a) throw new Error(`pair ${this.pair.spec.kind}: no clip ${this.spec.clip}`);
      a.setLoop(LoopRepeat, Infinity);
      a.timeScale = 0; // time comes from the pair
      a.setEffectiveWeight(0);
      a.play();
      this.action = a;
    }
    if (this.spec.hold) this.arms = armSegments(ch.model);
    ch.setOverride(this);
  }

  update(ch: AnimatedCharacter, dt: number): void {
    const pair = this.pair;
    if (this.index === pair.anchorIndex) pair.speed = ch.params.speed;
    pair.advance(this, dt);
    this.weight = Math.min(1, this.weight + dt / FADE_SECONDS);
    // Both bodies face the pair's heading, so the spacing holds through turns.
    if (this.index !== pair.anchorIndex) ch.turn.snap(pair.heading);
    const phase = pair.phase;
    this.sampledPhase = phase;
    if (this.action) {
      this.action.time = phase * pair.spec.duration;
      this.action.setEffectiveWeight(this.weight);
    } else {
      // Placeholder: the locomotion loops run on the pair's phase.
      ch.blender.phase = phase;
      for (const c of ch.blender.clips) {
        if (c.speed <= 0 || c.weight <= 0) continue;
        const a = ch.action(c.name);
        if (a) a.time = frac(phase + c.syncPhase) * c.duration;
      }
    }
  }

  afterPose(ch: AnimatedCharacter): void {
    if (!this.arms || !this.spec.hold) return;
    ch.root.updateWorldMatrix(true, true);
    applyHold(this.arms, this.spec.hold, ch.model, this.weight);
  }

  dispose(): void {
    if (this.action) {
      this.action.setEffectiveWeight(0);
      this.action.stop();
      this.action = null;
    }
    this.ch = null;
  }
}

/** Debug and test view of a pair. */
export interface PairView {
  kind: PairKind;
  placeholder: boolean;
  anchor: string;
  phase: number;
  rate: number;
  speed: number;
  speedCap: number;
  heading: number;
  /** E-08c: stopped and settling to the first frame (`idle` once there). */
  stopped: boolean;
  /** E-08c: at rest on the loop's first frame with the grip held. */
  idle: boolean;
  /** Largest phase difference between the members' last poses (0 = in step). */
  phaseSpread: number;
  /** Partner body distance from where the anchor's offset puts it, cm. */
  offsetErrorCm: number;
  members: Array<{ role: string; clip: string | null; time: number; weight: number }>;
}

export class PairController {
  /** Shared normalised phase. */
  phase = 0;
  /** Anchor's ground speed this frame, m/s. */
  speed = 0;
  /** Playback rate of the pair clips (speed / natural speed). */
  rate = 0;
  /** Anchor body facing (ADR 0003 heading). */
  heading = 0;
  /** E-08c: the pair is stopped (settling to, or resting on, the loop's first frame). */
  stopped = false;
  readonly anchorIndex: 0 | 1;
  /** Socket for a carried load (M12: the body), between the pair; null if the kind has none. */
  readonly load: Object3D | null;
  private readonly members: [PairMember, PairMember];
  private clock = 0;
  private readonly tmp: Placement = { x: 0, y: 0, z: 0 };

  constructor(
    readonly spec: PairSpec,
    anchorRole: string,
  ) {
    const i = spec.roles.findIndex((r) => r.role === anchorRole);
    if (i < 0) throw new Error(`pair ${spec.kind}: no role ${anchorRole}`);
    this.anchorIndex = i as 0 | 1;
    this.members = [new PairMember(this, 0, spec.roles[0]), new PairMember(this, 1, spec.roles[1])];
    this.load = spec.loadHeight > 0 ? new Object3D() : null;
    if (this.load) this.load.name = `pair-${spec.kind}-load`;
  }

  /** Largest move speed while paired, m/s. */
  get speedCap(): number {
    return this.spec.speed * this.spec.capRate;
  }

  get anchorRole(): string {
    return this.spec.roles[this.anchorIndex].role;
  }

  get partnerRole(): string {
    return this.spec.roles[1 - this.anchorIndex]!.role;
  }

  /** Hands `ch` this role's half of the pair (anchor first). */
  bind(role: string, ch: AnimatedCharacter): void {
    const m = this.members.find((x) => x.spec.role === role);
    if (!m) throw new Error(`pair ${this.spec.kind}: no role ${role}`);
    m.attach(ch);
    if (m.index === this.anchorIndex) this.heading = ch.turn.bodyYaw;
  }

  /** Both characters back to their own locomotion. */
  release(): void {
    for (const m of this.members) if (m.ch?.activeOverride === m) m.ch.setOverride(null);
    this.load?.removeFromParent();
  }

  character(role: string): AnimatedCharacter | null {
    return this.members.find((m) => m.spec.role === role)?.ch ?? null;
  }

  /**
   * Shared clock: the phase moves on whenever any member's own time passes the clock, so a
   * member updated less often (distance LOD) still poses at the pair's phase.
   * @internal (members call it)
   */
  advance(m: PairMember, dt: number): void {
    m.time += dt;
    if (m.index === this.anchorIndex) this.heading = m.ch?.turn.bodyYaw ?? this.heading;
    if (m.time <= this.clock) return;
    const step = m.time - this.clock;
    this.clock = m.time;
    this.stopped = this.speed < PAIR_STOP_SPEED;
    if (this.stopped) {
      this.rate = 0;
      this.phase = settlePhase(this.phase, step, this.spec.duration);
      return;
    }
    this.rate = Math.min(RATE_MAX, Math.max(0, this.speed / this.spec.speed));
    this.phase = frac(this.phase + (this.rate / this.spec.duration) * step);
  }

  /**
   * The partner's placement this frame: the anchor body's position and facing (read after
   * the anchor updates, so register the anchor first) plus the anchor role's offset.
   */
  partnerPlace(out: Placement): Placement {
    const a = this.members[this.anchorIndex];
    const ch = a.ch;
    if (!ch) return out;
    const p = ch.root.position;
    this.tmp.x = p.x;
    this.tmp.y = p.y;
    this.tmp.z = p.z;
    partnerPosition(this.tmp, this.heading, a.spec.partnerOffset, out);
    // Partners stand on their own ground (the driver may replace y).
    if (this.load) {
      const ox = a.spec.partnerOffset;
      partnerPosition(this.tmp, this.heading, [ox[0] / 2, 0, ox[2] / 2], this.tmp);
      this.load.position.set(this.tmp.x, p.y + this.spec.loadHeight, this.tmp.z);
      this.load.rotation.set(0, Math.PI - this.heading, 0);
    }
    return out;
  }

  view(): PairView {
    const r3 = (v: number): number => Math.round(v * 1000) / 1000;
    const anchor = this.members[this.anchorIndex].ch;
    const partner = this.members[1 - this.anchorIndex]!.ch;
    let err = 0;
    if (anchor && partner) {
      const want = partnerPosition(
        anchor.root.position,
        this.heading,
        this.members[this.anchorIndex].spec.partnerOffset,
        { x: 0, y: 0, z: 0 },
      );
      err = Math.hypot(partner.root.position.x - want.x, partner.root.position.z - want.z) * 100;
    }
    const d = Math.abs(this.members[0].sampledPhase - this.members[1].sampledPhase);
    return {
      kind: this.spec.kind,
      placeholder: this.spec.placeholder,
      anchor: this.anchorRole,
      phase: r3(this.phase),
      rate: r3(this.rate),
      speed: r3(this.speed),
      speedCap: r3(this.speedCap),
      heading: r3(wrapAngle(this.heading)),
      stopped: this.stopped,
      idle: this.stopped && this.phase === 0,
      phaseSpread: r3(Math.min(d, 1 - d)),
      offsetErrorCm: Math.round(err * 10) / 10,
      members: this.members.map((m) => ({
        role: m.spec.role,
        clip: m.spec.clip,
        time: r3(m.spec.clip && m.ch ? (m.ch.action(m.spec.clip)?.time ?? 0) : m.sampledPhase),
        weight: r3(m.weight),
      })),
    };
  }
}
