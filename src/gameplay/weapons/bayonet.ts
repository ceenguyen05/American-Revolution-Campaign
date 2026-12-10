/**
 * The player's bayonet (E-24): fixing and removing it, and the thrust. Pure and deterministic
 * (no three.js, no physics), the way `butt-stroke.ts` is; `PlayerMusket` drives it.
 *
 * Numbers come from docs/research/weapons-and-tactics.md: the 1764 drill makes Fix Bayonets
 * 3 motions and Unfix 3 motions (1.5), the bayonet reaches about 2 m with the lunge (row 37),
 * and the NPC thrust takes 0.8 s (`CHARGE.thrust`), so the player's thrust is the same 0.8 s
 * end to end, matching the `fp_bayonet_thrust` clip (0.8 s). A thrust is the `melee` press with
 * a bayonet fixed; without one the same press is the butt stroke. Rifles and militia pieces
 * carry none. Fixing it does not stop loading or firing (period practice, 1.5), but the piece
 * is busy while the drill runs.
 *
 * The thrust reuses `ButtStroke`'s swing clock with its own tuning, so the cooldown, reach test,
 * checkpoint form and view model progress are shared with the butt stroke.
 */
import { BUTT_TUNING, type ButtTuning } from './butt-stroke';

/** Bayonet numbers (G: design values, tuned in the Musket panel). */
export interface BayonetTuning {
  /** Fix Bayonets, s (3 motions of the drill). */
  fixSeconds: number;
  /** Unfix, s (3 motions, a little quicker). */
  removeSeconds: number;
}

export const BAYONET_TUNING: BayonetTuning = {
  fixSeconds: 3,
  removeSeconds: 2.4,
};

/**
 * The thrust, as a swing: the lunge lands 0.3 s in (the point goes out at the front of the
 * clip), then 0.5 s of recovery to the guard, 0.7 s before the next. Reach 2 m from the body
 * axis (row 37), a narrower arc than a swung butt.
 */
export const BAYONET_THRUST: ButtTuning = {
  ...BUTT_TUNING,
  windup: 0.3,
  recover: 0.5,
  cooldown: 0.7,
  reach: 2,
  arcDeg: 35,
};

/**
 * What a landed thrust does to a standing man. Steel kills more often than a club but, per the
 * research ("do not give the bayonet a high kill share"), the numbers stay near a ball's:
 * about 3 in 10 thrusts that land kill, 4 in 10 wound and put the man down, the rest stagger.
 */
export const BAYONET_BLOW = {
  downChance: 0.75,
  fatalShare: 0.4,
} as const;

/**
 * What a landed sabre cut does to a standing man (E-33). A cut from the saddle puts a foot
 * soldier down more often than steel on foot does and kills about a third of the time (G: the
 * sources say cavalry that caught infantry in the open did terrible work and a formed line
 * that held beat them, with no per-cut rate).
 */
export const SABRE_BLOW = {
  downChance: 0.8,
  fatalShare: 0.35,
} as const;

/** Which weapon a melee press used; the NPC layer picks the blow's numbers by it. */
export type FootMelee = 'butt' | 'bayonet';
export type MeleeWeapon = FootMelee | 'sabre';

export type BayonetPhase = 'off' | 'fixing' | 'fixed' | 'removing';

export type BayonetEvent =
  | { type: 'fixing' }
  | { type: 'fixed' }
  | { type: 'removing' }
  | { type: 'removed' }
  /** The drill was broken off (sprinting, jumping) and went back to where it started. */
  | { type: 'cancelled'; to: BayonetPhase };

/** Checkpoint form (JSON-safe). */
export interface BayonetSave {
  phase: BayonetPhase;
  t: number;
  fixes: number;
}

export class BayonetDrill {
  readonly tuning: BayonetTuning;
  phase: BayonetPhase = 'off';
  /** Seconds into a fixing or removing drill. */
  t = 0;
  /** Times the bayonet was fixed (stats and tests). */
  fixes = 0;
  private readonly out: BayonetEvent[] = [];

  constructor(tuning: Partial<BayonetTuning> = {}) {
    this.tuning = { ...BAYONET_TUNING, ...tuning };
  }

  /** Fixed and ready: a `melee` press thrusts. */
  get fixed(): boolean {
    return this.phase === 'fixed';
  }

  /** The steel is on the muzzle (fixed, or being unfixed): the view model shows it. */
  get mounted(): boolean {
    return this.phase === 'fixed' || this.phase === 'removing';
  }

  /** Fixing or removing: the hands are busy. */
  get busy(): boolean {
    return this.phase === 'fixing' || this.phase === 'removing';
  }

  /** 0..1 through a fixing or removing drill, 0 otherwise. */
  get progress(): number {
    if (this.phase === 'fixing') return Math.min(1, this.t / this.tuning.fixSeconds);
    if (this.phase === 'removing') return Math.min(1, this.t / this.tuning.removeSeconds);
    return 0;
  }

  /** Starts Fix Bayonets (from off) or Unfix (from fixed); false when busy. */
  toggle(): boolean {
    if (this.phase === 'off') return this.fix();
    if (this.phase === 'fixed') return this.remove();
    return false;
  }

  fix(): boolean {
    if (this.phase !== 'off') return false;
    this.phase = 'fixing';
    this.t = 0;
    this.out.push({ type: 'fixing' });
    return true;
  }

  remove(): boolean {
    if (this.phase !== 'fixed') return false;
    this.phase = 'removing';
    this.t = 0;
    this.out.push({ type: 'removing' });
    return true;
  }

  /** Breaks a drill off: back to what it was (off for fixing, fixed for removing). */
  cancel(): void {
    if (!this.busy) return;
    this.phase = this.phase === 'fixing' ? 'off' : 'fixed';
    this.t = 0;
    this.out.push({ type: 'cancelled', to: this.phase });
  }

  /** One fixed step. Returns this step's events (a fresh array). */
  step(dt: number): BayonetEvent[] {
    if (this.busy) {
      this.t += dt;
      if (this.phase === 'fixing' && this.t >= this.tuning.fixSeconds - 1e-9) {
        this.phase = 'fixed';
        this.t = 0;
        this.fixes++;
        this.out.push({ type: 'fixed' });
      } else if (this.phase === 'removing' && this.t >= this.tuning.removeSeconds - 1e-9) {
        this.phase = 'off';
        this.t = 0;
        this.out.push({ type: 'removed' });
      }
    }
    const events = this.out.slice();
    this.out.length = 0;
    return events;
  }

  /** Puts it away at once (a role with no bayonet, restore, debug). */
  reset(to: 'off' | 'fixed' = 'off'): void {
    this.phase = to;
    this.t = 0;
    this.out.length = 0;
  }

  capture(): BayonetSave {
    return { phase: this.phase, t: this.t, fixes: this.fixes };
  }

  restore(s: BayonetSave | undefined): void {
    this.out.length = 0;
    if (!s) {
      this.reset('off');
      return;
    }
    const p = s.phase;
    this.phase = p === 'fixing' || p === 'fixed' || p === 'removing' ? p : 'off';
    this.t = this.busy ? Math.max(0, s.t ?? 0) : 0;
    this.fixes = s.fixes ?? 0;
  }
}
