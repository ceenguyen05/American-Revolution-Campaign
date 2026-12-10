/**
 * The animation clip contract (assets-src/pipelines/specs/anim-contract.json) and the
 * per-set build manifest (out/anim/<set>/<set>.manifest.json). Clip names, stances, loop
 * flags and the turning rule are read from these files; the runtime never spells a clip
 * name itself. Pure data helpers, no three.js, so they are unit-tested in Node.
 */
import contractJson from '../../../assets-src/pipelines/specs/anim-contract.json';

export type Stance = 'stand' | 'crouch';

/** A paired clip's partner (contract `pair` block). */
export interface PairBlock {
  /** The partner's clip, played at the same time and rate. */
  with: string;
  /** This clip's role in the pair (`wounded`, `helper`). */
  role: string;
  /** Where the partner stands, glTF axes of this character (x left, y up, z forward), m. */
  partnerOffsetM: [number, number, number];
}

export interface ContractClip {
  name: string;
  group: string;
  loop: boolean;
  stance: Stance;
  /** `speed: 0` idles, `speed: 'manifest'` moving loops (speed comes from the manifest). */
  blend: { speed: number | 'manifest' };
  pair?: PairBlock;
  does: string;
}

export interface AnimContract {
  version: number;
  naming: string;
  conventions: {
    skeleton: string;
    forward: string;
    rootMotion: string;
    turning: string;
    loop: string;
    sampleFps: number;
  };
  clips: ContractClip[];
}

export interface ManifestClip {
  name: string;
  loop: boolean;
  stance: Stance;
  durationS: number;
  frames: number;
  rootSpeedMps: number;
  /** Mean root travel per second, glTF axes (x left, z forward), m/s. */
  rootVelocity?: [number, number, number];
  footSlideCm?: { left: number; right: number };
  footSlideFlag?: boolean;
  /** Optional sync marker (0..1, left heel strike). Measured at load when absent. */
  syncPhase?: number;
  /** Mean eye height over the cycle, m. Measured at load when absent. */
  eyeHeight?: number;
}

export interface AnimSetManifest {
  set: string;
  contractVersion: number;
  glb: string;
  bytes: number;
  sampleFps: number;
  clips: ManifestClip[];
}

export const ANIM_CONTRACT: AnimContract = contractJson as AnimContract;

/** Problems that make a manifest unusable with this contract (empty = fine). */
export function checkManifest(manifest: AnimSetManifest, contract = ANIM_CONTRACT): string[] {
  const out: string[] = [];
  if (manifest.contractVersion !== contract.version)
    out.push(
      `set ${manifest.set} built for contract v${manifest.contractVersion}, runtime has v${contract.version}`,
    );
  const known = new Map(contract.clips.map((c) => [c.name, c]));
  for (const clip of manifest.clips) {
    const c = known.get(clip.name);
    if (!c) out.push(`clip ${clip.name} is not in the contract`);
    else if (c.stance !== clip.stance)
      out.push(`clip ${clip.name} stance ${clip.stance} != contract ${c.stance}`);
    if (!(clip.durationS > 0)) out.push(`clip ${clip.name} has no duration`);
    if (c && c.blend.speed === 'manifest' && !(clip.rootSpeedMps > 0))
      out.push(`moving clip ${clip.name} has no root speed`);
  }
  return out;
}

/** The turning rule from the contract, parsed: threshold and which clip steps the feet. */
export interface TurnRule {
  procedural: boolean;
  thresholdDeg: number;
  /** Clip named in the rule as the stepping clip, if any. */
  stepClip: string | null;
}

export function turnRule(contract = ANIM_CONTRACT): TurnRule {
  const text = contract.conventions.turning;
  const deg = /(\d+(?:\.\d+)?)\s*degrees/i.exec(text);
  // Longest names first so `loco_walk_fwd` wins over a shorter prefix.
  const names = contract.clips.map((c) => c.name).sort((a, b) => b.length - a.length);
  return {
    procedural: /^\s*procedural/i.test(text),
    thresholdDeg: deg ? Number(deg[1]) : 45,
    stepClip: names.find((n) => text.includes(n)) ?? null,
  };
}

/** One rung of a speed ladder: a clip with its natural ground speed and cycle length. */
export interface LadderRung {
  name: string;
  speed: number;
  duration: number;
  syncPhase: number;
}

/**
 * The speed ladder for one stance: the idle (speed 0) then the moving loops by speed.
 * Clips at (nearly) the same speed are variants of one rung (walk / walk_formal); the
 * first in contract order is the default, `variants` swaps in another by name.
 */
export function buildLadder(
  manifest: AnimSetManifest,
  stance: Stance,
  variants: readonly string[] = [],
  group = 'loco',
  contract = ANIM_CONTRACT,
): LadderRung[] {
  const byName = new Map(manifest.clips.map((c) => [c.name, c]));
  const rungs: Array<LadderRung & { variant: boolean }> = [];
  for (const c of contract.clips) {
    if (c.group !== group || c.stance !== stance || !c.loop) continue;
    const m = byName.get(c.name);
    if (!m) continue;
    const speed = c.blend.speed === 'manifest' ? m.rootSpeedMps : 0;
    const rung = {
      name: c.name,
      speed,
      duration: m.durationS,
      syncPhase: m.syncPhase ?? 0,
      variant: variants.includes(c.name),
    };
    const same = rungs.findIndex((r) => Math.abs(r.speed - speed) <= Math.max(0.02, speed * 0.02));
    if (same < 0) rungs.push(rung);
    else if (rung.variant && !rungs[same]!.variant) rungs[same] = rung;
  }
  rungs.sort((a, b) => a.speed - b.speed);
  return rungs.map(({ variant: _v, ...r }) => r);
}

/** Group of the directional loops (backpedal, strafes) in the contract. */
export const DIR_GROUP = 'loco_dir';

/** A directional loop (`loco_dir`): its travel direction relative to the facing. */
export interface DirRung extends LadderRung {
  stance: Stance;
  /**
   * Travel direction relative to the character's facing, radians, ADR 0003 sense
   * (clockwise: +pi/2 = to the right, -pi/2 = to the left, pi = backwards).
   */
  angle: number;
}

/**
 * Travel direction of a clip relative to its facing (heading sense): from the manifest's
 * `rootVelocity` (glTF: +x is the character's left, +z forward), else from the name's
 * direction suffix. NaN when neither says.
 */
export function clipTravelAngle(clip: Pick<ManifestClip, 'name' | 'rootVelocity'>): number {
  const v = clip.rootVelocity;
  if (v && Math.hypot(v[0], v[2]) > 1e-4) {
    // (-pi, pi]: straight back is +pi, never -pi (atan2 of -0).
    const a = Math.atan2(-v[0], v[2]);
    return a <= -Math.PI ? Math.PI : a;
  }
  if (/_bwd$/.test(clip.name)) return Math.PI;
  if (/_left$/.test(clip.name)) return -Math.PI / 2;
  if (/_right$/.test(clip.name)) return Math.PI / 2;
  if (/_fwd$/.test(clip.name)) return 0;
  return Number.NaN;
}

/** The directional loops of one stance, as rungs with their travel angle. */
export function dirRungs(
  manifest: AnimSetManifest,
  stance: Stance,
  contract = ANIM_CONTRACT,
): DirRung[] {
  const byName = new Map(manifest.clips.map((c) => [c.name, c]));
  const out: DirRung[] = [];
  for (const c of contract.clips) {
    if (c.group !== DIR_GROUP || c.stance !== stance || !c.loop) continue;
    const m = byName.get(c.name);
    if (!m || !(m.rootSpeedMps > 0)) continue;
    const angle = clipTravelAngle(m);
    if (Number.isNaN(angle)) continue;
    out.push({
      name: c.name,
      stance,
      angle,
      speed: m.rootSpeedMps,
      duration: m.durationS,
      syncPhase: m.syncPhase ?? 0,
    });
  }
  return out;
}

/** One side of a clip pair from the contract, with the manifest's timing. */
export interface PairClip {
  name: string;
  role: string;
  partner: string;
  partnerRole: string;
  /** Partner position in this character's glTF axes (x left, y up, z forward), m. */
  partnerOffset: [number, number, number];
  speed: number;
  duration: number;
}

/**
 * Every pair clip the manifest holds whose partner it also holds, keyed by role. Both
 * sides must share duration and speed (within 1 %), as the contract requires.
 */
export function pairClips(manifest: AnimSetManifest, contract = ANIM_CONTRACT): PairClip[] {
  const byName = new Map(manifest.clips.map((c) => [c.name, c]));
  const roles = new Map(contract.clips.filter((c) => c.pair).map((c) => [c.name, c.pair!.role]));
  const out: PairClip[] = [];
  for (const c of contract.clips) {
    const p = c.pair;
    if (!p) continue;
    const m = byName.get(c.name);
    const o = byName.get(p.with);
    if (!m || !o) continue;
    const near = (a: number, b: number): boolean => Math.abs(a - b) <= 0.01 * Math.max(a, b);
    if (!near(m.durationS, o.durationS) || !near(m.rootSpeedMps, o.rootSpeedMps)) continue;
    out.push({
      name: c.name,
      role: p.role,
      partner: p.with,
      partnerRole: roles.get(p.with) ?? '',
      partnerOffset: [...p.partnerOffsetM],
      speed: m.rootSpeedMps,
      duration: m.durationS,
    });
  }
  return out;
}
