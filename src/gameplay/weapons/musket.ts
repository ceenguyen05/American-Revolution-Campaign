/**
 * Flintlock musket state machine (E-07), pure and deterministic: one `step()` per fixed
 * step, random draws only from the `Rng` it is given. No three.js, no Rapier, no DOM; the
 * player adapter (player-musket.ts) turns its events into balls, smoke, sound cues and
 * mission events, and NPC fire (E-11) can drive the same class.
 *
 * The piece. Carried at half cock. Raising it (aim) or pulling the trigger at half cock
 * runs "make ready" (cock to full); a trigger pull at full cock fires. Firing leaves the
 * cock down, the pan empty and the barrel empty.
 *
 * Reload. The loading drill of weapons-and-tactics.md 2.2 (R1 to R9) runs as a plan built
 * from the gun's state, so a reload can be interrupted at any moment (sprint, jump, mantle,
 * raising the piece) and resumes where its durable progress stands: the cock stays at half,
 * a bitten cartridge stays in hand, a shut pan stays primed, powder stays in the barrel and
 * a seated ball stays seated. A pan primed but not yet shut spills; the stage in hand is
 * lost. Crouching never interrupts.
 *
 * Ignition. Each trigger pull rolls the misfire chance (base + fouling + flint wear, times
 * weather, capped) and splits failures into flash in the pan, failure to spark and
 * hangfire (row 19). After a misfire the next reload is a remedy (check the flint or pick
 * the vent, reprime, shut) that keeps the charge; three failures on one charge mean the
 * charge must be drawn and the gun loaded again.
 */
import type { Rng, RngSnapshot } from '../../core/rng';
import type { Weather } from '../../missions/schema';
import { STRAIN } from '../player/strain';
import {
  LOAD_STAGES,
  MUSKET_TUNING,
  type Difficulty,
  type MusketTuning,
  type ReloadStageDef,
  type ReloadStageId,
} from './musket-tuning';

export type CockState = 'down' | 'half' | 'full';
export type MusketPhase = 'idle' | 'make-ready' | 'lock' | 'hangfire' | 'reload';
export type MisfireKind = 'flash-in-pan' | 'fail-to-spark' | 'hangfire';

/** One step of intent. Edges are true only on the step the action was pressed. */
export interface MusketInput {
  /** Trigger pressed this step. */
  fire: boolean;
  /** Piece raised to the shoulder (held). */
  aim: boolean;
  /** Reload pressed this step (also resumes an interrupted reload, runs a misfire remedy). */
  reload: boolean;
  /** Tend the lock pressed this step: pick the vent, and change a worn flint. */
  tend: boolean;
  /** Something that breaks off a reload or make-ready this step (sprint, jump, mantle). */
  interrupt: boolean;
}

/** The shooter and the world, read when a shot leaves the barrel. */
export interface MusketContext {
  crouched: boolean;
  /** Horizontal speed, m/s. */
  speed: number;
  airborne: boolean;
  /** Sprinting: the piece cannot be raised. */
  sprinting: boolean;
  /** Muzzle inside a smoke bank (row 22 x1.5). */
  inSmoke: boolean;
  weather: Weather;
  windy: boolean;
  /** Lock covered against the wet (row 18: halves the weather multiplier). */
  coveredLock: boolean;
  /** E-33: strain 0..1 from a mission meter (thirst, heat); widens the cone. */
  strain: number;
  /** Water over the shooter's feet, m (wading.ts); above the ankle it dampens the powder. */
  wetDepth: number;
}

export type MusketEvent =
  | { type: 'cocked' }
  | { type: 'pan-flash' }
  | { type: 'click' }
  | { type: 'misfire'; kind: MisfireKind; chance: number }
  /** The ball leaves the barrel. `sigmaRad` is the 1-sigma aim cone at that moment. */
  | { type: 'shot'; sigmaRad: number; hangfire: boolean }
  /** Trigger pulled on an unloaded piece. */
  | { type: 'empty' }
  | { type: 'stage'; stage: ReloadStageId; seconds: number }
  | { type: 'stage-done'; stage: ReloadStageId }
  | { type: 'reload-done' }
  | { type: 'interrupted'; stage: ReloadStageId; spilled: boolean }
  /** Reload asked for with an empty cartridge box. */
  | { type: 'no-rounds' }
  /** Cartridge count changed (bitten off for a load, or set by the mission). */
  | { type: 'rounds'; rounds: number };

export interface MusketOptions {
  rounds: number;
  /** Start primed, charged and seated at half cock (default true). */
  loaded?: boolean;
  difficulty?: Difficulty;
  tuning?: Partial<MusketTuning>;
}

/** JSON view for state(), the debug panel and checkpoints. */
export interface MusketSnapshot {
  rounds: number;
  cock: CockState;
  phase: MusketPhase;
  primed: boolean;
  charged: boolean;
  seated: boolean;
  cartridgeInHand: boolean;
  /** Current plan (stage ids) and progress while reloading. */
  plan: ReloadStageId[];
  stageIndex: number;
  stageTime: number;
  shotsSinceClean: number;
  flintShots: number;
  /** Powder dampness 0 to 1. */
  damp: number;
  consecutiveMisfires: number;
  lastMisfire: MisfireKind | null;
  aim: number;
  shots: number;
  misfires: number;
}

export const MUSKET_SAVE_VERSION = 1;

/**
 * Checkpoint form of the piece (`Musket.capture` / `restore`). The in-progress fields are
 * optional so an older save (durable state only) still restores, idle.
 */
export interface MusketSave {
  v?: number;
  rounds: number;
  cock: CockState;
  phase?: MusketPhase;
  primed: boolean;
  charged: boolean;
  seated: boolean;
  cartridgeInHand: boolean;
  /** Fouling: shots since the vent was last picked. */
  shotsSinceClean: number;
  /** Flint wear: trigger pulls on this flint. */
  flintShots: number;
  /** Powder dampness 0 to 1 (absent in older saves: dry). */
  damp?: number;
  consecutiveMisfires: number;
  lastMisfire: MisfireKind | null;
  shots: number;
  misfires: number;
  aim?: number;
  plan?: ReloadStageId[];
  stageIndex?: number;
  /** Seconds into the current stage. */
  stageTime?: number;
  /** The current stage's duration, as computed when it began. */
  stageSeconds?: number;
  /** Seconds left of make-ready, lock time or hangfire. */
  timer?: number;
  fireQueued?: boolean;
  hangfire?: boolean;
  rng?: RngSnapshot;
}

const DEFAULT_CONTEXT: MusketContext = {
  crouched: false,
  speed: 0,
  airborne: false,
  sprinting: false,
  inSmoke: false,
  weather: 'clear',
  windy: false,
  coveredLock: false,
  strain: 0,
  wetDepth: 0,
};

const STAGE_BY_ID = new Map<ReloadStageId, ReloadStageDef>(LOAD_STAGES.map((s) => [s.id, s]));

export class Musket {
  readonly tuning: MusketTuning;
  difficulty: Difficulty;
  context: MusketContext = { ...DEFAULT_CONTEXT };

  rounds: number;
  cock: CockState = 'half';
  phase: MusketPhase = 'idle';
  primed: boolean;
  charged: boolean;
  seated: boolean;
  cartridgeInHand = false;
  shotsSinceClean = 0;
  /** Powder dampness 0 to 1 (standing in water); see `MusketTuning.dampSeconds`. */
  damp = 0;
  flintShots = 0;
  consecutiveMisfires = 0;
  lastMisfire: MisfireKind | null = null;
  /** 0 lowered .. 1 at the shoulder. */
  aim = 0;
  shots = 0;
  misfires = 0;

  /** Stages of the reload (or remedy) in progress; empty when idle. Read-only outside. */
  plan: ReloadStageId[] = [];
  /** Index into `plan` of the stage in progress ("step n of N" = stageIndex + 1). */
  stageIndex = 0;
  private stageTime = 0;
  private stageSeconds = 0;
  private timer = 0;
  private fireQueued = false;
  private hangfire = false;
  private aimHeld = false;
  private readonly out: MusketEvent[] = [];

  constructor(
    private readonly rng: Rng,
    options: MusketOptions,
  ) {
    this.tuning = { ...MUSKET_TUNING, ...options.tuning };
    this.difficulty = options.difficulty ?? 'standard';
    this.rounds = Math.max(0, Math.floor(options.rounds));
    const loaded = options.loaded ?? true;
    this.primed = loaded;
    this.charged = loaded;
    this.seated = loaded;
  }

  /** Primed, charged and the ball seated: a trigger pull at full cock will try to fire. */
  get loaded(): boolean {
    return this.primed && this.charged && this.seated;
  }

  get reloading(): boolean {
    return this.phase === 'reload';
  }

  /** Stage in progress while reloading, else null. */
  get stage(): ReloadStageId | null {
    return this.phase === 'reload' ? (this.plan[this.stageIndex] ?? null) : null;
  }

  /** 0..1 progress through the current stage (view-model animation). */
  get stageFraction(): number {
    return this.phase === 'reload' && this.stageSeconds > 0
      ? Math.min(1, this.stageTime / this.stageSeconds)
      : 0;
  }

  /** 0..1 through make ready (0 outside it); the first-person clip follows it. */
  get makeReadyFraction(): number {
    if (this.phase !== 'make-ready') return 0;
    const d = this.makeReadyDuration();
    return d > 0 ? Math.min(1, Math.max(0, 1 - this.timer / d)) : 1;
  }

  /** Seconds the stage in progress takes (0 when not reloading); the first-person clip scales to it. */
  get currentStageSeconds(): number {
    return this.phase === 'reload' ? this.stageSeconds : 0;
  }

  /** 0..1 progress through the current reload plan (time-weighted). */
  get reloadProgress(): number {
    if (this.phase !== 'reload' || this.plan.length === 0) return 0;
    let total = 0;
    let done = 0;
    for (let i = 0; i < this.plan.length; i++) {
      const s = this.stageDuration(this.plan[i] as ReloadStageId);
      total += s;
      if (i < this.stageIndex) done += s;
      else if (i === this.stageIndex) done += Math.min(this.stageTime, s);
    }
    return total > 0 ? done / total : 0;
  }

  /** Misfire chance for the next trigger pull, with its parts (debug panel). */
  misfireParts(): {
    base: number;
    fouling: number;
    flint: number;
    weather: number;
    chance: number;
  } {
    const t = this.tuning;
    const c = this.context;
    const base = t.misfireBase[this.difficulty];
    const fouling = Math.min(
      t.foulingCap,
      Math.max(0, this.shotsSinceClean - t.foulingFreeShots) * t.foulingPerShot,
    );
    const flint = this.flintShots >= t.flintLifeShots ? t.flintWornPenalty : 0;
    let weather = (t.weatherMultiplier[c.weather] ?? 1) * (c.windy ? t.windMultiplier : 1);
    if (c.coveredLock) weather = Math.max(1, weather / 2);
    // Wet powder: the soaked cartridge adds to the weather's share (a covered lock keeps most dry).
    if (this.damp > 0) weather *= 1 + t.dampMax * this.damp * (c.coveredLock ? t.dampCovered : 1);
    const chance = Math.min(t.misfireCap, (base + fouling + flint) * weather);
    return { base, fouling, flint, weather, chance };
  }

  /** 1-sigma aim cone in radians for the current shooter state (row 22). */
  coneSigma(): number {
    const t = this.tuning;
    const c = this.context;
    let m = t.coneAimedMrad * t.coneScale[this.difficulty];
    // Raised fraction blends from the hip multiplier to aimed.
    m *= t.coneHip + (1 - t.coneHip) * this.aim;
    if (c.crouched) m *= t.coneCrouch;
    if (c.speed > t.movingSpeed) m *= t.coneMoving;
    if (c.airborne) m *= t.coneAirborne;
    if (c.inSmoke) m *= t.coneSmoke;
    if (c.strain > 0) m *= 1 + STRAIN.cone * c.strain;
    return m / 1000;
  }

  /**
   * E-21b: the piece changes make (a role with a rifle): tuning goes back to `MUSKET_TUNING`
   * plus `overrides`, in place (the ball system holds this object). Nothing in progress is
   * touched; a reload under way finishes at the new stage lengths.
   */
  applyTuning(overrides?: Partial<MusketTuning>): void {
    Object.assign(this.tuning, MUSKET_TUNING, overrides);
  }

  /** Sets the cartridge count (mission start, role switch, checkpoint restore). */
  setRounds(n: number): void {
    const v = Math.max(0, Math.floor(n));
    if (v === this.rounds) return;
    this.rounds = v;
    this.out.push({ type: 'rounds', rounds: v });
  }

  /**
   * E-21a: drops a shot queued during make-ready (a fire lock came on mid-cock): the piece
   * still comes to full cock, but nothing goes off.
   */
  cancelQueuedFire(): void {
    this.fireQueued = false;
  }

  /** Puts the piece in a state (tests, debug). Cancels any action in progress. */
  setLoaded(loaded: boolean): void {
    this.primed = this.charged = this.seated = loaded;
    this.cartridgeInHand = false;
    this.cock = loaded ? 'half' : 'down';
    this.phase = 'idle';
    this.plan = [];
    this.fireQueued = false;
    this.consecutiveMisfires = 0;
    this.lastMisfire = null;
  }

  /**
   * One fixed step. Returns the events of this step (the array is reused: copy what you
   * keep).
   */
  step(input: MusketInput, dt: number): readonly MusketEvent[] {
    // Events raised outside step() (setRounds) are delivered with this step's.
    const t = this.tuning;
    const c = this.context;

    // Powder dampness: fills while the feet are in water above the ankle, dries on dry ground.
    if (c.wetDepth > 0.08)
      this.damp = Math.min(1, this.damp + (dt / t.dampSeconds) * (1 + t.dampPerMetre * c.wetDepth));
    else if (this.damp > 0) this.damp = Math.max(0, this.damp - dt / t.drySeconds);

    // Raise / lower the piece. Never while reloading or sprinting.
    const wantAim = input.aim && !c.sprinting && this.phase !== 'reload';
    const aimEdge = input.aim && !this.aimHeld;
    this.aimHeld = input.aim;
    const rate = dt / Math.max(1e-3, t.raiseSeconds);
    this.aim = wantAim ? Math.min(1, this.aim + rate) : Math.max(0, this.aim - rate);

    switch (this.phase) {
      case 'idle':
        this.stepIdle(input);
        break;
      case 'make-ready':
        if (input.interrupt) {
          this.phase = 'idle';
          this.fireQueued = false;
        } else {
          if (input.fire) this.fireQueued = true;
          this.timer -= dt;
          if (this.timer <= 0) {
            this.cock = 'full';
            this.phase = 'idle';
            this.out.push({ type: 'cocked' });
            if (this.fireQueued) {
              this.fireQueued = false;
              this.pullTrigger();
            }
          }
        }
        break;
      case 'lock':
      case 'hangfire':
        this.timer -= dt;
        if (this.timer <= 0) this.discharge();
        break;
      case 'reload':
        if (input.interrupt || aimEdge) this.interruptReload();
        else this.stepReload(dt);
        break;
    }
    const events = this.out.slice();
    this.out.length = 0;
    return events;
  }

  snapshot(): MusketSnapshot {
    return {
      rounds: this.rounds,
      cock: this.cock,
      phase: this.phase,
      primed: this.primed,
      charged: this.charged,
      seated: this.seated,
      cartridgeInHand: this.cartridgeInHand,
      plan: [...this.plan],
      stageIndex: this.stageIndex,
      stageTime: Math.round(this.stageTime * 1000) / 1000,
      shotsSinceClean: this.shotsSinceClean,
      flintShots: this.flintShots,
      damp: Math.round(this.damp * 1000) / 1000,
      consecutiveMisfires: this.consecutiveMisfires,
      lastMisfire: this.lastMisfire,
      aim: Math.round(this.aim * 1000) / 1000,
      shots: this.shots,
      misfires: this.misfires,
    };
  }

  /**
   * Everything needed to put the piece back exactly as it is (checkpoints, saves): the
   * durable state, the action in progress (reload plan and time into the current stage,
   * make-ready, lock time, hangfire) and the lock's random stream, so a restored run draws
   * the same misfires. JSON-safe.
   */
  capture(): MusketSave {
    return {
      v: MUSKET_SAVE_VERSION,
      rounds: this.rounds,
      cock: this.cock,
      phase: this.phase,
      primed: this.primed,
      charged: this.charged,
      seated: this.seated,
      cartridgeInHand: this.cartridgeInHand,
      shotsSinceClean: this.shotsSinceClean,
      flintShots: this.flintShots,
      damp: Math.round(this.damp * 1000) / 1000,
      consecutiveMisfires: this.consecutiveMisfires,
      lastMisfire: this.lastMisfire,
      shots: this.shots,
      misfires: this.misfires,
      aim: this.aim,
      plan: [...this.plan],
      stageIndex: this.stageIndex,
      stageTime: this.stageTime,
      stageSeconds: this.stageSeconds,
      timer: this.timer,
      fireQueued: this.fireQueued,
      hangfire: this.hangfire,
      rng: this.rng.snapshot(),
    };
  }

  /**
   * Puts the piece back as `capture()` found it, mid-reload included: the same stage
   * resumes with the same time left (its duration as computed when it began). Events are
   * not replayed. A held aim button does not count as a fresh raise after a restore, so
   * it cannot break off a restored reload; only a new press does. A save without the
   * in-progress fields (or with an inconsistent plan) restores the durable state and
   * leaves the piece idle.
   */
  restore(s: MusketSave): void {
    this.rounds = Math.max(0, Math.floor(s.rounds));
    this.cock = s.cock;
    this.primed = s.primed;
    this.charged = s.charged;
    this.seated = s.seated;
    this.cartridgeInHand = s.cartridgeInHand;
    this.shotsSinceClean = s.shotsSinceClean;
    this.flintShots = s.flintShots;
    this.damp = Math.min(1, Math.max(0, s.damp ?? 0));
    this.consecutiveMisfires = s.consecutiveMisfires;
    this.lastMisfire = s.lastMisfire;
    this.shots = s.shots;
    this.misfires = s.misfires;
    this.aim = Math.min(1, Math.max(0, s.aim ?? 0));
    this.aimHeld = true;
    this.out.length = 0;
    this.phase = 'idle';
    this.plan = [];
    this.stageIndex = 0;
    this.stageTime = 0;
    this.stageSeconds = 0;
    // Kept as saved even when idle or loading, so a capture after a restore matches.
    this.timer = s.timer ?? 0;
    this.fireQueued = false;
    this.hangfire = false;
    // Same stream only (a save from another seed keeps the current draws).
    if (s.rng && s.rng.key === this.rng.key) this.rng.restore(s.rng);
    const phase = s.phase ?? 'idle';
    if (phase === 'reload') {
      const plan = s.plan ?? [];
      const i = s.stageIndex ?? 0;
      if (i < 0 || i >= plan.length) return;
      this.plan = [...plan];
      this.stageIndex = i;
      this.stageTime = Math.max(0, s.stageTime ?? 0);
      this.stageSeconds = s.stageSeconds ?? this.stageDuration(plan[i] as ReloadStageId);
      this.phase = 'reload';
    } else if (phase === 'make-ready' || phase === 'lock' || phase === 'hangfire') {
      if (s.timer === undefined) return;
      this.phase = phase;
      this.timer = s.timer;
      this.fireQueued = s.fireQueued ?? false;
      this.hangfire = s.hangfire ?? false;
    }
  }

  /** Seconds a stage takes now (difficulty, fouling, cold). */
  stageDuration(id: ReloadStageId): number {
    const t = this.tuning;
    let s: number;
    switch (id) {
      case 'check-flint':
        s = t.checkFlintSeconds;
        break;
      case 'pick-vent':
        s = t.pickVentSeconds;
        break;
      case 'change-flint':
        s = t.changeFlintSeconds;
        break;
      case 'draw-charge':
        s = t.drawChargeSeconds;
        break;
      default:
        s = STAGE_BY_ID.get(id)?.seconds ?? 1;
    }
    if (id === 'ram' && this.shotsSinceClean >= t.foulingFreeShots) {
      // 2.2 R8: the ball sticks once the barrel is fouled (1 to 3 s after about 10 shots).
      s += Math.min(
        t.ramFoulMax,
        t.ramFoulMin + (this.shotsSinceClean - t.foulingFreeShots) * t.ramFoulPerShot,
      );
    }
    // Lock care is not drill and is not scaled by difficulty; the drill is.
    const drill = id !== 'pick-vent' && id !== 'change-flint' && id !== 'draw-charge';
    // E-21b: the loading stages (not make ready or remedies) take the piece's own drill scale.
    const scale = drill
      ? t.reloadScale[this.difficulty] * (STAGE_BY_ID.has(id) ? t.drillScale : 1)
      : 1;
    // 2.5: cold (snow, sleet) slows the hands by about 20 percent.
    const cold = this.context.weather === 'snow' ? 1.2 : 1;
    return s * scale * cold;
  }

  /** Make-ready (R10) duration now. */
  makeReadyDuration(): number {
    return this.tuning.makeReadySeconds * this.tuning.reloadScale[this.difficulty];
  }

  // --- internals -----------------------------------------------------------------

  private stepIdle(input: MusketInput): void {
    if (input.tend) {
      this.startPlan(this.tendPlan());
      return;
    }
    if (input.reload) {
      const plan = this.reloadPlan();
      if (plan === null) this.out.push({ type: 'no-rounds' });
      else if (plan.length > 0) this.startPlan(plan);
      return;
    }
    if (input.fire) {
      if (this.cock === 'full') {
        this.pullTrigger();
      } else if (this.cock === 'half' && this.loaded && !input.interrupt) {
        this.startMakeReady(true);
      } else {
        this.out.push({ type: 'empty' });
      }
      return;
    }
    if (this.aim > 0 && input.aim && this.cock === 'half' && this.loaded && !input.interrupt) {
      this.startMakeReady(false);
    }
  }

  private startMakeReady(fire: boolean): void {
    this.phase = 'make-ready';
    this.timer = this.makeReadyDuration();
    this.fireQueued = fire;
  }

  private pullTrigger(): void {
    // The cock falls whatever happens next.
    this.cock = 'down';
    if (!this.primed) {
      // Flint on steel over an empty pan: sparks, nothing else.
      this.out.push({ type: 'click' });
      this.flintShots++;
      return;
    }
    const chance = this.misfireParts().chance;
    this.flintShots++;
    if (this.rng.next() < chance) {
      const r = this.rng.next();
      const t = this.tuning;
      const kind: MisfireKind =
        r < t.flashInPanShare
          ? 'flash-in-pan'
          : r < t.flashInPanShare + t.failToSparkShare
            ? 'fail-to-spark'
            : 'hangfire';
      this.misfires++;
      this.out.push({ type: 'misfire', kind, chance });
      if (kind === 'hangfire') {
        // Shown until the late shot goes off (discharge clears it).
        this.lastMisfire = 'hangfire';
        this.out.push({ type: 'pan-flash' });
        this.phase = 'hangfire';
        this.hangfire = true;
        this.timer = this.rng.range(t.hangfireMin, t.hangfireMax);
        return;
      }
      if (kind === 'flash-in-pan') this.out.push({ type: 'pan-flash' });
      else this.out.push({ type: 'click' });
      // Pan burnt (flash) or thrown open and spilt (no spark): reprime before the next try.
      this.primed = false;
      this.lastMisfire = kind;
      this.consecutiveMisfires++;
      return;
    }
    this.out.push({ type: 'pan-flash' });
    this.phase = 'lock';
    this.hangfire = false;
    this.timer = this.tuning.lockTime;
  }

  private discharge(): void {
    this.out.push({ type: 'shot', sigmaRad: this.coneSigma(), hangfire: this.hangfire });
    this.hangfire = false;
    this.primed = this.charged = this.seated = false;
    this.shots++;
    this.shotsSinceClean++;
    this.consecutiveMisfires = 0;
    this.lastMisfire = null;
    this.phase = 'idle';
  }

  /** Stages needed from the current state, null when a cartridge is needed and none left. */
  private reloadPlan(): ReloadStageId[] | null {
    const plan: ReloadStageId[] = [];
    if (this.cock !== 'half') plan.push('half-cock');
    let charged = this.charged;
    if (charged && this.consecutiveMisfires >= this.tuning.misfiresBeforeDraw) {
      plan.push('draw-charge');
      charged = false;
    }
    if (!charged) {
      if (!this.cartridgeInHand) {
        if (this.rounds <= 0) return null;
        plan.push('handle-cartridge');
      }
      if (!this.primed || plan.includes('draw-charge')) plan.push('prime', 'shut-pan');
      plan.push('cast-about', 'charge', 'draw-rammer', 'ram', 'return-rammer');
      return plan;
    }
    if (!this.seated) plan.push('draw-rammer', 'ram', 'return-rammer');
    if (!this.primed) {
      if (this.lastMisfire === 'flash-in-pan') plan.push('pick-vent');
      else if (this.lastMisfire === 'fail-to-spark') plan.push('check-flint');
      plan.push('prime', 'shut-pan');
    }
    // Loaded at half cock: empty plan (nothing to do); loaded at full cock: lower the cock.
    return plan;
  }

  private tendPlan(): ReloadStageId[] {
    const plan: ReloadStageId[] = [];
    if (this.cock === 'full') plan.push('half-cock');
    plan.push('pick-vent');
    if (this.flintShots >= this.tuning.flintLifeShots) plan.push('change-flint');
    return plan;
  }

  private startPlan(plan: ReloadStageId[]): void {
    this.plan = plan;
    this.stageIndex = 0;
    this.phase = 'reload';
    this.fireQueued = false;
    this.beginStage();
  }

  private beginStage(): void {
    const id = this.plan[this.stageIndex] as ReloadStageId;
    this.stageTime = 0;
    this.stageSeconds = this.stageDuration(id);
    this.out.push({ type: 'stage', stage: id, seconds: this.stageSeconds });
  }

  private stepReload(dt: number): void {
    this.stageTime += dt;
    while (this.phase === 'reload' && this.stageTime >= this.stageSeconds) {
      const over = this.stageTime - this.stageSeconds;
      const id = this.plan[this.stageIndex] as ReloadStageId;
      this.completeStage(id);
      this.out.push({ type: 'stage-done', stage: id });
      this.stageIndex++;
      if (this.stageIndex >= this.plan.length) {
        this.phase = 'idle';
        this.plan = [];
        this.out.push({ type: 'reload-done' });
        return;
      }
      this.beginStage();
      this.stageTime = over;
    }
  }

  private completeStage(id: ReloadStageId): void {
    switch (id) {
      case 'half-cock':
        this.cock = 'half';
        break;
      case 'handle-cartridge':
        this.rounds = Math.max(0, this.rounds - 1);
        this.cartridgeInHand = true;
        this.out.push({ type: 'rounds', rounds: this.rounds });
        break;
      case 'prime':
        this.primed = true;
        break;
      case 'charge':
        this.charged = true;
        this.cartridgeInHand = false;
        break;
      case 'return-rammer':
        this.seated = true;
        break;
      case 'pick-vent':
        this.shotsSinceClean = 0;
        if (this.lastMisfire === 'flash-in-pan') this.lastMisfire = null;
        break;
      case 'check-flint':
        if (this.lastMisfire === 'fail-to-spark') this.lastMisfire = null;
        break;
      case 'change-flint':
        this.flintShots = 0;
        break;
      case 'draw-charge':
        this.charged = false;
        this.seated = false;
        this.primed = false;
        this.consecutiveMisfires = 0;
        this.lastMisfire = null;
        break;
      default:
        break;
    }
  }

  private interruptReload(): void {
    const stage = (this.plan[this.stageIndex] ?? 'half-cock') as ReloadStageId;
    // A pan primed but not shut spills when the drill breaks off.
    const prev = this.plan[this.stageIndex - 1];
    const spilled = prev === 'prime' && stage === 'shut-pan';
    if (spilled) this.primed = false;
    this.out.push({ type: 'interrupted', stage, spilled });
    this.phase = 'idle';
    this.plan = [];
  }
}
