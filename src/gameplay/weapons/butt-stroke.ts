/**
 * The butt stroke (E-19, ADR 0019, M13): a close blow with the musket butt, for men with no
 * bayonet (weapons-and-tactics.md row 37 lists it as the bayonet's alternate). Pure and
 * deterministic: no three.js, no physics. The player adapter (player-musket.ts) and NPC
 * combat (npc-combat.ts) share the numbers and the reach test; the player drives the
 * `ButtStroke` swing clock, NPCs run the same timings through their drill.
 *
 * Swing: a short wind-up (the butt drawn back), the blow at the end of it (the hit check),
 * a recovery back to guard, then a cooldown before the next swing. A cooldown rather than
 * stamina: there is no stamina on foot to spend, a fixed cycle reads plainly without a new
 * HUD meter, it is exact for tests and checkpoints, and it keeps the player's blow a little
 * quicker than the regulars' bayonet thrust (0.8 s + 1.2 s recovery, row 37) without
 * letting it be spammed. It never touches the charge: it works on an empty piece and never
 * fires or spends a round.
 */

/** Butt stroke numbers (G: design values, tuned in the Musket and NPC panels). */
export interface ButtTuning {
  /** Wind-up before the blow lands, s (player). */
  windup: number;
  /** Follow-through and back to guard after the blow, s. */
  recover: number;
  /** After the recovery, before the next swing may start, s. */
  cooldown: number;
  /** Reach from the striker's body axis to the target's body surface, m (about 1.5). */
  reach: number;
  /** Half angle either side of the facing a blow can land in, degrees. */
  arcDeg: number;
  /** Most height difference between striker and target feet, m. */
  height: number;
  /** A landed blow puts the man down (wounded, out of the fight) this often; else he reels. */
  downChance: number;
  /** Of the men put down, the share killed (a club kills less often than a ball, row 28). */
  fatalShare: number;
  /** A man who reels stands still this long, his drill broken off, s. */
  stagger: number;
  /** ... and is knocked back this far from the striker, m. */
  knockback: number;
  /** NPC wind-up, s (a little slower than the player's). */
  npcWindup: number;
  /** Chance an NPC's blow lands on a standing man (G, as CHARGE.thrustHit 0.45). */
  npcHit: number;
  /** Player health one landed NPC blow costs (WOUND.playerBayonet is 60). */
  playerDamage: number;
  /** Militia within this distance of an enemy are in contact and use the butt, m. */
  contact: number;
  /** Militia out of rounds step in on an enemy inside this distance, m. */
  closeAt: number;
}

export const BUTT_TUNING: ButtTuning = {
  windup: 0.3,
  recover: 0.5,
  cooldown: 0.6,
  reach: 1.5,
  arcDeg: 50,
  height: 1.0,
  downChance: 0.5,
  fatalShare: 0.1,
  stagger: 1.0,
  knockback: 0.4,
  npcWindup: 0.4,
  npcHit: 0.5,
  playerDamage: 35,
  contact: 2.0,
  closeAt: 4,
};

/** The part of the tuning the reach test reads. */
export type ButtReach = Pick<ButtTuning, 'reach' | 'arcDeg' | 'height'>;

/** Body radius of the reach test (BODY.radius in npc-combat-tuning.ts). */
export const BUTT_BODY_RADIUS = 0.28;

/**
 * Is a body at (bx, by, bz) inside the blow of a striker at (ax, ay, az) facing `heading`
 * (radians, 0 = north = -z, clockwise)? Inside `reach` of the body's surface, inside the
 * arc (or close enough to touch), and within the height band. Returns the distance from
 * the striker's axis to the target's, or -1 when out of the blow.
 */
export function buttReach(
  ax: number,
  ay: number,
  az: number,
  heading: number,
  bx: number,
  by: number,
  bz: number,
  t: ButtReach = BUTT_TUNING,
): number {
  if (Math.abs(by - ay) > t.height) return -1;
  const dx = bx - ax;
  const dz = bz - az;
  const d = Math.hypot(dx, dz);
  if (d - BUTT_BODY_RADIUS > t.reach) return -1;
  // Bodies touching: the blow lands whatever the angle.
  if (d <= BUTT_BODY_RADIUS * 2) return d;
  const fx = Math.sin(heading);
  const fz = -Math.cos(heading);
  const cos = (dx * fx + dz * fz) / d;
  return cos >= Math.cos((t.arcDeg * Math.PI) / 180) ? d : -1;
}

export type ButtPhase = 'idle' | 'windup' | 'recover';

export type ButtEvent =
  /** The swing began (wind-up). */
  | { type: 'swing' }
  /** The blow lands now: the caller runs the hit check. */
  | { type: 'strike' }
  /** Back at guard; the cooldown runs. */
  | { type: 'recovered' };

/** Checkpoint form of a swing (JSON-safe). */
export interface ButtSave {
  phase: ButtPhase;
  t: number;
  cooldown: number;
  swings: number;
  hits: number;
}

/** One striker's swing clock (the player's; NPCs keep theirs in the drill state). */
export class ButtStroke {
  /** The swing's numbers; `retune` swaps them (the bayonet thrust, E-24). */
  tuning: ButtTuning;
  phase: ButtPhase = 'idle';
  /** Seconds into the current phase. */
  t = 0;
  /** Seconds left before a new swing may start. */
  cooldown = 0;
  swings = 0;
  hits = 0;
  private readonly out: ButtEvent[] = [];

  constructor(tuning: Partial<ButtTuning> = {}) {
    this.tuning = { ...BUTT_TUNING, ...tuning };
  }

  /** Swinging (wind-up or recovery): the piece cannot be fired, raised or loaded. */
  get busy(): boolean {
    return this.phase !== 'idle';
  }

  /** A new swing may start now. */
  get ready(): boolean {
    return this.phase === 'idle' && this.cooldown <= 0;
  }

  /** 0..1 through the whole swing (wind-up then recovery), 0 when idle (view model). */
  get progress(): number {
    const w = this.tuning.windup;
    const r = this.tuning.recover;
    const total = Math.max(1e-6, w + r);
    if (this.phase === 'windup') return Math.min(this.t, w) / total;
    if (this.phase === 'recover') return (w + Math.min(this.t, r)) / total;
    return 0;
  }

  /** Seconds from a press to the blow landing. */
  get timeToStrike(): number {
    return this.tuning.windup;
  }

  /** Seconds from one swing's start to the earliest next one. */
  get cycle(): number {
    return this.tuning.windup + this.tuning.recover + this.tuning.cooldown;
  }

  /**
   * Swaps the numbers (a bayonet fixed or removed). Only between swings: a swing in progress
   * keeps the numbers it started with, so the call is ignored while busy. Returns whether it applied.
   */
  retune(tuning: ButtTuning): boolean {
    if (this.busy) return false;
    this.tuning = tuning;
    return true;
  }

  /** Starts a swing if ready; returns whether it started. */
  start(): boolean {
    if (!this.ready) return false;
    this.phase = 'windup';
    this.t = 0;
    this.swings++;
    this.out.push({ type: 'swing' });
    return true;
  }

  /** One fixed step. Returns this step's events (a fresh array). */
  step(dt: number): ButtEvent[] {
    const tu = this.tuning;
    if (this.phase === 'idle') {
      this.cooldown = Math.max(0, this.cooldown - dt);
    } else {
      this.t += dt;
      if (this.phase === 'windup' && this.t >= tu.windup - 1e-9) {
        const over = this.t - tu.windup;
        this.out.push({ type: 'strike' });
        this.phase = 'recover';
        this.t = over;
      }
      if (this.phase === 'recover' && this.t >= tu.recover - 1e-9) {
        this.phase = 'idle';
        this.cooldown = Math.max(0, tu.cooldown - (this.t - tu.recover));
        this.t = 0;
        this.out.push({ type: 'recovered' });
      }
    }
    const events = this.out.slice();
    this.out.length = 0;
    return events;
  }

  /** Puts the swing down at once (stowed, restore, debug). */
  reset(): void {
    this.phase = 'idle';
    this.t = 0;
    this.cooldown = 0;
    this.out.length = 0;
  }

  capture(): ButtSave {
    return {
      phase: this.phase,
      t: this.t,
      cooldown: this.cooldown,
      swings: this.swings,
      hits: this.hits,
    };
  }

  restore(s: ButtSave | undefined): void {
    this.out.length = 0;
    if (!s) {
      this.reset();
      return;
    }
    this.phase = s.phase === 'windup' || s.phase === 'recover' ? s.phase : 'idle';
    this.t = Math.max(0, s.t ?? 0);
    this.cooldown = Math.max(0, s.cooldown ?? 0);
    this.swings = s.swings ?? 0;
    this.hits = s.hits ?? 0;
  }
}
