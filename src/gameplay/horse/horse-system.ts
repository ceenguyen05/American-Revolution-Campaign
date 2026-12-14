/**
 * Horse system (E-10): one horse the player rides in first person. Runs as an engine step
 * system after physics and the player (so it reads the seated input of the same step),
 * moves the saddle seat, handles mounting and dismounting on the interact key, and
 * publishes state, bus events, test commands and the "Horse" debug panel.
 *
 * Data-driven: `place({ profile, x, z, heading })` puts a horse of a mount id from
 * HORSE_PROFILES (the mounts registry) in the world; `mount()` / `dismount()` move the
 * player; the mission host feeds `playerMounted` and each fall (a `friendlyLoss`, ADR 0012
 * S-3) through `onMounted` and `onFall`.
 *
 * Keys while mounted (the seat input path, as in the boat): W / S step the gait up / down
 * (back, halt, walk, trot, canter, gallop), Shift held gallops, A / D turn, C held pulls
 * up, E dismounts at a walk or slower. On foot, E within reach of the saddle mounts.
 *
 * E-10b (ADR 0016 D-33): NPC balls strike the horse's hit zones (horse-hit.ts) while the
 * player rides, through the engine's ball targets (weapons/ball-targets.ts). Wounds add up;
 * when the horse dies it goes down and lies still, the rider is thrown clear after
 * `throwDelay` with a short knock-down (the `horse-thrown` control lock), `onDown`
 * listeners count the loss once (the mission link), and the dead horse stays in the world
 * and in checkpoints and cannot be mounted. Bus events `horse.hit`, `horse.down`,
 * `horse.thrown`. Test hook: `__game.command('horse', op, ...args)` with ops
 *   'state' | 'hit', zone?, damage?, by? | 'kill', by? | 'zones', on? | 'blood', on? |
 *   'cast', origin, dir, max | 'tuning', patch? | 'sabre', 'press' | 'state' (E-33)
 *
 * E-33: the mounted player cuts with the sabre on the `melee` key (sabre.ts), `system.sabre`.
 *
 * E-17: blood follows the engine's gore flag (core/gore.ts, default on). The `blood` op, the
 * panel toggle and the `blood` property are aliases that read and set that shared flag.
 */
import type { DebugControls } from '../../core/debug/registry';
import type { Engine } from '../../core/engine';
import { goreFlags } from '../../core/gore';
import type { Player, PlayerSeat, SeatPose } from '../player/player';
import { addBallTarget, type BallTarget } from '../weapons/ball-targets';
import { castHorse, zoneOfPart } from './horse-hit';
import { Sabre, fireLockedBesides, type SabreContext, type SabreStriker } from './sabre';
import type { ButtSave } from '../weapons/butt-stroke';
import { horseKitStatus } from './horse-kit';
import { HORSE_HIT, HORSE_ZONES, type HorseHitTuning, type HorseZone } from './horse-hit-tuning';
import {
  DEFAULT_HORSE_PROFILE,
  HORSE_GAITS,
  horseProfile,
  isHorseProfile,
  type HorseGait,
  type HorseProfile,
} from './horse-profiles';
import { heightOnlyGround, withBadGround, zoneBadness, type BadGround } from './horse-ground';
import {
  gaitAtSpeed,
  HorseSim,
  NO_HORSE_INTENT,
  newHorseState,
  type FallCause,
  type HorseGround,
  type HorseHitResult,
  type HorseIntent,
  type HorsePose,
  type HorseSimState,
  type RiderMotion,
} from './horse-sim';
import { log } from '../../core/log';

declare module '../../core/game-events' {
  interface GameEvents {
    'horse.placed': { profile: string; x: number; z: number };
    'horse.removed': { profile: string };
    'horse.mounted': { profile: string };
    'horse.dismounted': { x: number; z: number };
    /** The gait the horse is moving at changed (HUD, audio loops, anim). */
    'horse.gait': { gait: HorseGait; speed: number };
    /** A hoof beat (audio). */
    'horse.beat': { gait: HorseGait; x: number; z: number };
    'horse.stumbled': { x: number; z: number; speed: number };
    'horse.fell': { cause: FallCause; falls: number; ridden: boolean; x: number; z: number };
    'horse.rose': { falls: number };
    'horse.blown': Record<string, never>;
    'horse.recovered': Record<string, never>;
    'horse.refused': { grade: number };
    /** E pressed while mounted but too fast to step off. */
    'horse.dismountRefused': { speed: number };
    /** E-10b: a ball struck the horse (HUD, audio: the scream and the thud). */
    'horse.hit': {
      zone: HorseZone;
      by: string;
      wound: number;
      wounds: number;
      fatal: boolean;
      ridden: boolean;
      x: number;
      y: number;
      z: number;
    };
    /** E-10b: the horse was shot down (or killed by a script or the debug panel). */
    'horse.down': {
      profile: string;
      by: string;
      zone: HorseZone | null;
      ridden: boolean;
      x: number;
      z: number;
    };
    /** E-10b: the rider was thrown clear and is on foot, knocked down for `lockSeconds`. */
    'horse.thrown': { x: number; z: number; lockSeconds: number };
  }
}

/** Control-lock source while mounted: the musket is stowed. */
export const HORSE_LOCK = 'horse';
/** `WorldSnapshot.systems` key for checkpoints. */
export const HORSE_SYSTEM = 'horse';
/** E-10b: control-lock source while the thrown rider is knocked down. */
export const HORSE_THROWN_LOCK = 'horse-thrown';

export interface PlaceSpec {
  /** Mount id (default horse-bay). */
  profile?: string;
  overrides?: Partial<HorseProfile>;
  x: number;
  z: number;
  /** Radians, 0 = north, clockwise (default 0). */
  heading?: number;
  /** Seat the player at once (default false). */
  seatPlayer?: boolean;
  /** Standing gait at placement (default halt). */
  gait?: HorseGait;
  /** Stumble generator seed (default from the engine's seeded RNG). */
  seed?: number;
}

export interface HorseSystemOptions {
  player?: Player | null;
  /** Ground query; default flat 0 or `groundAt`. */
  ground?: HorseGround;
  groundAt?: (x: number, z: number) => number;
  /** Bad ground zones laid over the ground (also settable with `horse.ground`). */
  badGround?: BadGround[];
  /** E-33: where the rider's sabre cuts land (the scene's `PlayerMusket.strikeMelee`). */
  striker?: SabreStriker;
}

/** What `horse.capture` returns and `horse.restore` takes. */
export interface HorseSave {
  profile: string;
  overrides: Partial<HorseProfile>;
  seated: boolean;
  state: HorseSimState;
  /** E-10b: seconds until a dead horse's rider is thrown (absent: none pending). */
  throwLeft?: number;
  /** E-10b: seconds of knock-down left (absent: none). */
  thrownLeft?: number;
  /** E-34: the rider's sabre swing and counts (absent: idle, never swung). */
  sabre?: ButtSave;
}

export interface HorseStateView {
  present: boolean;
  profile: string | null;
  mounted: boolean;
  pos: [number, number, number];
  yawDeg: number;
  speed: number;
  gait: HorseGait;
  effective: HorseGait;
  moving: HorseGait;
  stamina: number;
  blown: boolean;
  grade: number;
  badness: number;
  refusing: boolean;
  down: boolean;
  downLeft: number;
  stumbles: number;
  falls: number;
  lastFall: FallCause | null;
  turnRateDeg: number;
  pitchDeg: number;
  rollDeg: number;
  /** Seat heave this step (after comfort scaling), m. */
  heave: number;
  /** Distance from the player's feet to the saddle point on foot, m (mount reach check). */
  reach: number | null;
  /** Mission footing patch ids laid over the ground (ADR 0018). */
  footing: string[];
  stepUs: number;
  /** E-10b: shot down. */
  dead: boolean;
  /** E-10b: wound 0 .. 1, balls taken, zone of the last. */
  wounds: number;
  hits: number;
  lastHit: HorseZone | null;
  /** E-10b: seconds of knock-down left for a thrown rider. */
  thrown: number;
  /** E-10b: hit zones drawn; E-17: blood shown (the engine's gore flag). */
  zones: boolean;
  blood: boolean;
}

const r3 = (v: number): number => Math.round(v * 1000) / 1000;
const DEG = 180 / Math.PI;

class HorseSeat implements PlayerSeat {
  readonly kind = 'horse';
  readonly pose: SeatPose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, eye: 0.85 };
  readonly prevPose: SeatPose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, eye: 0.85 };
}

export class HorseSystem {
  sim: HorseSim | null = null;
  /** Bad ground laid over the ground query (tests, the `horse.ground` command). */
  badGround: BadGround[];
  /** The mission's footing patches (zones with `footing`, ADR 0018), laid over as well. */
  footing: BadGround[] = [];
  /** Horse pose this step and last step (the view interpolates). */
  readonly pose: HorsePose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
  readonly prevPose: HorsePose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
  /** Average step cost, microseconds. */
  stepUs = 0;
  /** Debug: intent applied while no one rides (headless tests, the panel). */
  readonly debugIntent: HorseIntent = { ...NO_HORSE_INTENT };
  /** E-10b: hit numbers for this system's horses (the panel edits this copy). */
  readonly hitTuning: HorseHitTuning = structuredClone(HORSE_HIT);
  /** E-10b: draw the hit zones (debug). */
  showZones = false;
  /**
   * Blood on the dead horse: the engine's gore flag (E-17, default on, fed from the player's
   * Blood & Gore setting). Setting it sets the shared flag, so every system follows.
   */
  get blood(): boolean {
    return goreFlags(this.engine).blood;
  }

  set blood(on: boolean) {
    goreFlags(this.engine).setBlood(on);
  }
  /** E-10b: seconds until the rider of a dead horse is thrown. */
  private throwLeft = 0;
  /** E-10b: seconds of knock-down left. */
  private thrownLeft = 0;
  private readonly downListeners = new Set<(ridden: boolean, by: string) => void>();
  /** NPC balls test the horse through this (registered on the engine in `attach`). */
  readonly ballTarget: BallTarget = {
    id: 'horse',
    cast: (o, d, max) => {
      const sim = this.sim;
      if (!sim) return null;
      if (!sim.dead && !this.seated && !this.hitTuning.riderlessTarget) return null;
      // Down (a fall) or dead: the low lying shape.
      return castHorse(this.pose, sim.down, o, d, max);
    },
    struck: (part, hit) => {
      // A fallen live horse is struck in the body; the carcass takes no more.
      const sim = this.sim;
      if (!sim || sim.dead) return;
      this.applyHit(zoneOfPart(part) ?? 'body', hit.damage, hit.owner, hit.point);
    },
  };
  private readonly player: Player | null;
  /** E-33: the rider's sabre; give it a striker (`PlayerMusket.strikeMelee`) to land blows. */
  readonly sabre: Sabre;
  private readonly sabreCtx: SabreContext = {
    mounted: false,
    locked: false,
    down: false,
    x: 0,
    y: 0,
    z: 0,
    heading: 0,
  };
  private readonly ground: HorseGround;
  private readonly seat = new HorseSeat();
  private readonly motion: RiderMotion = {
    heave: 0,
    pitch: 0,
    roll: 0,
    drop: 0,
    throwPitch: 0,
    throwRoll: 0,
  };
  private profileId = DEFAULT_HORSE_PROFILE;
  private overrides: Partial<HorseProfile> = {};
  private seated = false;
  private wantInteract = false;
  private lastMoving: HorseGait = 'halt';
  private heave = 0;
  private readonly intent: HorseIntent = { ...NO_HORSE_INTENT };
  private readonly listeners = new Set<(sys: HorseSystem) => void>();
  private readonly mountedListeners = new Set<(mounted: boolean) => void>();
  private readonly fallListeners = new Set<(cause: FallCause, ridden: boolean) => void>();
  private reportedMounted = false;

  constructor(
    private readonly engine: Engine,
    options: HorseSystemOptions = {},
  ) {
    this.player = options.player ?? null;
    this.sabre = new Sabre(engine, this.player);
    if (options.striker) this.sabre.striker = options.striker;
    this.badGround = options.badGround ? options.badGround.map((g) => ({ ...g })) : [];
    this.ground = withBadGround(
      withBadGround(
        options.ground ?? heightOnlyGround(options.groundAt ?? (() => 0)),
        () => this.badGround,
      ),
      () => this.footing,
    );
  }

  get present(): boolean {
    return this.sim !== null;
  }

  /** The player is in the saddle. */
  get mounted(): boolean {
    return this.seated && this.sim !== null;
  }

  get profile(): HorseProfile | null {
    return this.sim?.profile ?? null;
  }

  get profileName(): string | null {
    return this.sim ? this.profileId : null;
  }

  /** Called on place / remove / restore (the view swaps its mesh). */
  onChange(fn: (sys: HorseSystem) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Calls `fn` with `mounted` now and on every change (the mission's `playerMounted`). */
  onMounted(fn: (mounted: boolean) => void): () => void {
    this.mountedListeners.add(fn);
    fn(this.mounted);
    return () => this.mountedListeners.delete(fn);
  }

  /** Calls `fn` on every fall; `ridden` is true when the player was in the saddle. */
  onFall(fn: (cause: FallCause, ridden: boolean) => void): () => void {
    this.fallListeners.add(fn);
    return () => this.fallListeners.delete(fn);
  }

  /**
   * E-10b: calls `fn` once when the horse dies (`ridden`: the player was in the saddle;
   * `by`: who fired, or 'debug' / 'script'). A restored dead horse does not call it again.
   */
  onDown(fn: (ridden: boolean, by: string) => void): () => void {
    this.downListeners.add(fn);
    return () => this.downListeners.delete(fn);
  }

  attach(): () => void {
    const e = this.engine;
    // E-17: makes the shared gore flag (and its `gore` command) if no system has yet.
    goreFlags(e);
    const disposers = [
      e.addStepSystem('horse', (_w, dt) => this.step(dt)),
      e.addStateSection('horse', () => this.view()),
      e.addCommand('horse.place', (spec) => {
        this.place(spec as PlaceSpec);
        return this.view();
      }),
      e.addCommand('horse.mount', (force) => {
        this.mount(force === true);
        return this.view();
      }),
      e.addCommand('horse.dismount', (force) => {
        this.dismount(force === true);
        return this.view();
      }),
      e.addCommand('horse.remove', () => {
        this.remove();
        return this.view();
      }),
      e.addCommand('horse.state', () => this.view()),
      e.addCommand('horse.canMount', () => this.canMount()),
      e.addCommand('horse.seated', () => this.seated),
      // The level layer used the interact key on a person or a door from the saddle: no dismount.
      e.addCommand('horse.claimInteract', () => {
        this.wantInteract = false;
      }),
      e.addCommand('horse.set', (patch) => {
        this.set(patch as Record<string, unknown>);
        return this.view();
      }),
      e.addCommand('horse.drive', (intent) => {
        Object.assign(this.debugIntent, NO_HORSE_INTENT, intent as Partial<HorseIntent>);
        return this.view();
      }),
      e.addCommand('horse.ground', (list) => {
        this.badGround = Array.isArray(list) ? (list as BadGround[]).map((g) => ({ ...g })) : [];
        return this.badGround.length;
      }),
      e.addCommand('horse.bench', (n) => this.bench(typeof n === 'number' ? n : undefined)),
      e.addCommand('horse.capture', () => this.capture()),
      e.addCommand('horse.restore', (save) => this.restore(save as HorseSave | null)),
      e.addCommand('horse', (op, ...args) => this.command(String(op), args)),
      e.debug.register('Horse', (ui) => this.buildPanel(ui)),
      addBallTarget(e, this.ballTarget),
      () => this.clearThrown(),
    ];
    if (this.player) disposers.push(this.player.onInteract(() => (this.wantInteract = true)));
    disposers.push(() => this.remove());
    return () => {
      for (const d of disposers.reverse()) d();
    };
  }

  /** Puts a horse at (x, z); replaces any horse already placed. */
  place(spec: PlaceSpec): void {
    const id = spec.profile ?? DEFAULT_HORSE_PROFILE;
    if (!isHorseProfile(id)) log.warn(`horse: unknown mount ${id}, using ${DEFAULT_HORSE_PROFILE}`);
    const overrides = structuredClone(spec.overrides ?? {});
    const profile = horseProfile(id, overrides);
    const heading = spec.heading ?? 0;
    const gy = this.ground.height(spec.x, spec.z, 0);
    const seed = spec.seed ?? Math.floor(this.engine.rng.fork(`horse-${id}`).range(1, 2 ** 31));
    this.remove();
    const sim = new HorseSim(profile, newHorseState(profile, spec.x, spec.z, heading, gy, seed));
    sim.hitTuning = this.hitTuning;
    if (spec.gait) sim.setGait(spec.gait);
    this.sim = sim;
    this.profileId = id;
    this.overrides = overrides;
    this.lastMoving = 'halt';
    sim.pose(this.pose);
    Object.assign(this.prevPose, this.pose);
    this.updateSeat(true);
    this.engine.bus.emit('horse.placed', { profile: id, x: r3(spec.x), z: r3(spec.z) });
    this.changed();
    if (spec.seatPlayer) this.mount(true);
  }

  /** True while E would mount: a live horse within reach and the player on foot (the level's prompt asks). */
  canMount(): boolean {
    const sim = this.sim;
    if (!sim || sim.dead || this.seated) return false;
    const reach = this.reach();
    return reach !== null && reach <= sim.profile.mountReach;
  }

  /** Puts the player in the saddle: within reach on foot, or anywhere with `force`. */
  mount(force = false): boolean {
    const sim = this.sim;
    const p = this.player;
    // A dead horse is never mounted again (E-10b).
    if (!sim || !p || this.seated || sim.dead) return false;
    if (!force) {
      const reach = this.reach();
      if (reach === null || reach > sim.profile.mountReach) return false;
    }
    return this.seatRider();
  }

  /** Puts the player in the saddle (checks done by the caller). */
  private seatRider(): boolean {
    const p = this.player;
    if (!p || !this.sim) return false;
    this.seated = true;
    this.updateSeat(true);
    // Face forward on mounting; mouse look is free from there.
    p.heading = this.seat.pose.yaw;
    p.pitch = 0;
    p.sit(this.seat);
    this.engine.controls.set(HORSE_LOCK, { fire: true });
    this.engine.bus.emit('horse.mounted', { profile: this.profileId });
    this.reportMounted();
    return true;
  }

  /**
   * Steps the player off on the near (left) side; refused above `dismountSpeed` unless
   * forced. E-10b: `side` 1 prefers the off side, `reach` is how far out (m) and `forward`
   * how far ahead (a rider thrown at speed lands ahead of the saddle).
   */
  dismount(force = false, side: -1 | 1 = -1, reach = 1.1, forward = 0): boolean {
    const sim = this.sim;
    if (!sim || !this.seated) return false;
    if (!force && (Math.abs(sim.state.speed) > sim.profile.dismountSpeed || sim.down)) {
      this.engine.bus.emit('horse.dismountRefused', { speed: r3(sim.state.speed) });
      return false;
    }
    const p = this.player;
    const yaw = this.pose.yaw;
    // Right of the heading is (cos yaw, sin yaw); the near side is the left.
    const rx = Math.cos(yaw);
    const rz = Math.sin(yaw);
    const gy = sim.state.groundY;
    const o = this.ground.obstacle?.(
      this.pose.x,
      gy,
      this.pose.z,
      rx * side,
      rz * side,
      reach + 0.2,
    );
    if (o !== null && o !== undefined) side = side === 1 ? -1 : 1;
    const at = {
      x: this.pose.x + rx * side * reach + Math.sin(yaw) * forward,
      z: this.pose.z + rz * side * reach - Math.cos(yaw) * forward,
    };
    this.seated = false;
    this.throwLeft = 0;
    // A riderless horse stands.
    sim.setGait('halt');
    if (p && p.seat === this.seat) p.stand(at);
    this.engine.controls.set(HORSE_LOCK, null);
    this.engine.bus.emit('horse.dismounted', { x: r3(at.x), z: r3(at.z) });
    this.reportMounted();
    return true;
  }

  /** Takes the horse away (the rider steps down where the horse stood). */
  remove(): void {
    const sim = this.sim;
    if (!sim) return;
    if (this.seated) this.dismount(true);
    this.sim = null;
    this.throwLeft = 0;
    this.engine.bus.emit('horse.removed', { profile: this.profileId });
    this.changed();
    this.reportMounted();
  }

  /** Debug and script changes: gait, x, z, heading (radians), speed, stamina, fall. */
  set(patch: Record<string, unknown>): void {
    const sim = this.sim;
    if (!sim) return;
    const num = (v: unknown): number | null =>
      typeof v === 'number' && Number.isFinite(v) ? v : null;
    const st = sim.state;
    if (typeof patch.gait === 'string' && (HORSE_GAITS as readonly string[]).includes(patch.gait))
      sim.setGait(patch.gait as HorseGait);
    const x = num(patch.x);
    const z = num(patch.z);
    if (x !== null || z !== null) {
      st.x = x ?? st.x;
      st.z = z ?? st.z;
      st.groundY = st.y = this.ground.height(st.x, st.z, st.y);
    }
    const h = num(patch.heading);
    if (h !== null) {
      st.yaw = ((h % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      st.yawRate = 0;
    }
    const v = num(patch.speed);
    if (v !== null) st.speed = v;
    const s = num(patch.stamina);
    if (s !== null) st.stamina = Math.max(0, Math.min(1, s));
    if (x !== null || z !== null || h !== null) {
      sim.pose(this.pose);
      Object.assign(this.prevPose, this.pose);
      this.updateSeat(true);
      if (this.seated && this.player) this.player.sit(this.seat);
    }
  }

  step(dt: number): void {
    const sim = this.sim;
    const p = this.player;
    this.stepThrown(dt);
    if (this.wantInteract) {
      this.wantInteract = false;
      if (sim && this.seated) this.dismount();
      else if (sim) this.mount();
    }
    if (!sim) return;
    const t0 = performance.now();
    const e = this.engine;
    const intent = this.intent;
    if (this.seated && p && p.seat === this.seat) {
      const si = p.seatIntent;
      intent.steer = si.steer;
      intent.paceUp = si.paceUp;
      intent.paceDown = si.paceDown;
      intent.spur = si.hard;
      intent.rein = si.low;
    } else {
      if (this.seated) {
        // A teleport took the rider off; the horse stays.
        this.seated = false;
        e.controls.set(HORSE_LOCK, null);
        this.reportMounted();
      }
      Object.assign(intent, this.debugIntent);
      this.debugIntent.paceUp = this.debugIntent.paceDown = false;
    }
    const ev = sim.step(intent, dt, this.ground);
    Object.assign(this.prevPose, this.pose);
    sim.pose(this.pose);
    this.updateSeat(false);
    if (this.seated && p) p.syncSeat();
    // E-10b: the rider of a dead horse goes with it for `throwDelay`, then is thrown clear.
    if (this.throwLeft > 0 && this.seated) {
      this.throwLeft -= dt;
      if (this.throwLeft <= 1e-9) this.throwRider();
    }

    const st = sim.state;
    const moving = gaitAtSpeed(sim.profile, st.speed);
    if (moving !== this.lastMoving) {
      this.lastMoving = moving;
      e.bus.emit('horse.gait', { gait: moving, speed: r3(st.speed) });
    }
    const at = { x: r3(st.x), z: r3(st.z) };
    if (ev.beat) e.bus.emit('horse.beat', { gait: moving, ...at });
    if (ev.stumbled) e.bus.emit('horse.stumbled', { ...at, speed: r3(st.speed) });
    if (ev.refused) e.bus.emit('horse.refused', { grade: r3(st.grade) });
    if (ev.blown) e.bus.emit('horse.blown', {});
    if (ev.recovered) e.bus.emit('horse.recovered', {});
    if (ev.rose) e.bus.emit('horse.rose', { falls: st.falls });
    if (ev.fell) {
      const ridden = this.seated;
      e.bus.emit('horse.fell', { cause: ev.fell, falls: st.falls, ridden, ...at });
      for (const fn of this.fallListeners) fn(ev.fell, ridden);
    }
    this.stepSabre(dt);
    const us = (performance.now() - t0) * 1000;
    this.stepUs = this.stepUs === 0 ? us : this.stepUs * 0.95 + us * 0.05;
  }

  /** E-33: the rider's cut (afoot it only clears a stale press). */
  private stepSabre(dt: number): void {
    const sim = this.sim;
    const c = this.sabreCtx;
    c.mounted = this.mounted;
    c.locked = fireLockedBesides(this.engine.controls, HORSE_LOCK);
    c.down = sim === null || sim.down || sim.dead;
    c.x = this.seat.pose.x;
    c.y = this.pose.y;
    c.z = this.seat.pose.z;
    c.heading = this.player?.heading ?? this.pose.yaw;
    this.sabre.step(dt, c);
  }

  /**
   * Sim cost on this scene's ground: `n` steps of a copy of the horse at a held canter with
   * a weaving rein, timed as one block (the per-step timer is coarse in the browser).
   * Returns microseconds per step; the live horse is untouched.
   */
  bench(n = 1200): { usPerStep: number; steps: number } | null {
    const sim = this.sim;
    if (!sim) return null;
    const copy = new HorseSim(sim.profile, structuredClone(sim.state));
    copy.setGait('canter');
    const i: HorseIntent = { ...NO_HORSE_INTENT };
    const t0 = performance.now();
    for (let k = 0; k < n; k++) {
      i.steer = Math.sin(k / 60) * 0.4;
      copy.step(i, 1 / 60, this.ground);
    }
    const us = ((performance.now() - t0) * 1000) / Math.max(1, n);
    return { usPerStep: Math.round(us * 100) / 100, steps: n };
  }

  capture(): HorseSave | null {
    const sim = this.sim;
    if (!sim) return null;
    const save: HorseSave = {
      profile: this.profileId,
      overrides: structuredClone(this.overrides),
      seated: this.seated,
      state: { ...sim.state },
    };
    if (this.throwLeft > 0) save.throwLeft = this.throwLeft;
    if (this.thrownLeft > 0) save.thrownLeft = this.thrownLeft;
    const stroke = this.sabre.stroke;
    if (stroke.busy || stroke.cooldown > 0 || stroke.swings > 0) save.sabre = stroke.capture();
    return save;
  }

  /** Restores a capture exactly; null removes the horse (a checkpoint taken on foot). */
  restore(save: HorseSave | null): void {
    if (!save) {
      this.remove();
      this.clearThrown();
      return;
    }
    this.place({
      profile: save.profile,
      overrides: save.overrides,
      x: save.state.x,
      z: save.state.z,
      heading: save.state.yaw,
    });
    const sim = this.sim as HorseSim;
    sim.state = { ...save.state };
    sim.pose(this.pose);
    Object.assign(this.prevPose, this.pose);
    this.lastMoving = gaitAtSpeed(sim.profile, sim.state.speed);
    this.updateSeat(true);
    // A rider still going down with a dead horse is put back in the saddle for the rest.
    if (save.seated) {
      if (sim.dead) this.seatRider();
      else this.mount(true);
    }
    this.throwLeft = this.seated ? (save.throwLeft ?? 0) : 0;
    this.thrownLeft = save.thrownLeft ?? 0;
    this.sabre.stroke.restore(this.seated ? save.sabre : undefined);
    if (this.thrownLeft > 0) this.applyThrownLock();
    else this.clearThrown();
    this.reportMounted(true);
  }

  // --- E-10b: hits, death, the thrown rider --------------------------------------------

  /** A ball (or the debug panel) struck `zone`; `damage` is the row 29 multiplier. */
  applyHit(
    zone: HorseZone,
    damage: number,
    by: string,
    point?: { x: number; y: number; z: number },
  ): HorseHitResult | null {
    const sim = this.sim;
    if (!sim) return null;
    const ridden = this.seated;
    const r = sim.hit(zone, damage);
    if (!r) return null;
    const at = point ?? { x: this.pose.x, y: this.pose.y + 1.2, z: this.pose.z };
    this.engine.bus.emit('horse.hit', {
      zone,
      by,
      wound: r3(r.wound),
      wounds: r3(r.wounds),
      fatal: r.fatal,
      ridden,
      x: r3(at.x),
      y: r3(at.y),
      z: r3(at.z),
    });
    if (r.killed) this.died(by, zone);
    return r;
  }

  /** The horse dies now (debug, a script); returns false when there is none or it is dead. */
  kill(by = 'debug'): boolean {
    const sim = this.sim;
    if (!sim || !sim.kill()) return false;
    this.died(by, null);
    return true;
  }

  private died(by: string, zone: HorseZone | null): void {
    const ridden = this.seated;
    this.engine.bus.emit('horse.down', {
      profile: this.profileId,
      by,
      zone,
      ridden,
      x: r3(this.pose.x),
      z: r3(this.pose.z),
    });
    for (const fn of this.downListeners) fn(ridden, by);
    if (!ridden) return;
    if (this.hitTuning.throwDelay > 0) this.throwLeft = this.hitTuning.throwDelay;
    else this.throwRider();
  }

  /** Throws the rider clear on the off side (the horse falls on the near), knocked down. */
  private throwRider(): void {
    const sim = this.sim;
    this.throwLeft = 0;
    if (!sim || !this.seated) return;
    const t = this.hitTuning;
    const forward = t.throwForward * Math.min(1, Math.abs(sim.state.speed) / 6);
    if (!this.dismount(true, 1, t.throwSide, forward)) return;
    this.thrownLeft = t.lockSeconds;
    this.applyThrownLock();
    this.player?.rig.kick(t.kickPitchDeg, t.kickRollDeg);
    const f = this.player?.controller.state.feet;
    this.engine.bus.emit('horse.thrown', {
      x: r3(f?.x ?? this.pose.x),
      z: r3(f?.z ?? this.pose.z),
      lockSeconds: t.lockSeconds,
    });
  }

  private applyThrownLock(): void {
    const t = this.hitTuning;
    const look = this.thrownLeft > t.lockSeconds - t.lookLockSeconds;
    this.engine.controls.set(HORSE_THROWN_LOCK, { move: true, fire: true, interact: true, look });
  }

  private clearThrown(): void {
    this.thrownLeft = 0;
    this.engine.controls.set(HORSE_THROWN_LOCK, null);
  }

  private stepThrown(dt: number): void {
    if (this.thrownLeft <= 0) return;
    const t = this.hitTuning;
    const lookUntil = t.lockSeconds - t.lookLockSeconds;
    const before = this.thrownLeft;
    this.thrownLeft -= dt;
    if (this.thrownLeft <= 1e-9) this.clearThrown();
    else if (before > lookUntil && this.thrownLeft <= lookUntil) this.applyThrownLock();
  }

  /** `__game.command('horse', op, ...args)` (see the file header). */
  command(op: string, args: unknown[]): unknown {
    const zoneArg = (v: unknown): HorseZone =>
      typeof v === 'string' && (HORSE_ZONES as readonly string[]).includes(v)
        ? (v as HorseZone)
        : 'body';
    switch (op) {
      case 'state':
        return this.view();
      case 'hit': {
        const r = this.applyHit(
          zoneArg(args[0]),
          typeof args[1] === 'number' ? args[1] : 1,
          typeof args[2] === 'string' ? args[2] : 'debug',
        );
        return r ? { ...r, view: this.view() } : null;
      }
      case 'kill':
        this.kill(typeof args[0] === 'string' ? args[0] : 'debug');
        return this.view();
      case 'zones':
        this.showZones = args[0] === undefined ? !this.showZones : args[0] !== false;
        return this.showZones;
      case 'blood':
        // Alias of `gore blood`: sets the engine-wide flag.
        return goreFlags(this.engine).command('blood', args);
      case 'cast': {
        const v = (a: unknown): { x: number; y: number; z: number } => {
          const n = Array.isArray(a) ? a.map(Number) : [0, 0, 0];
          return { x: n[0] ?? 0, y: n[1] ?? 0, z: n[2] ?? 0 };
        };
        const d = v(args[1]);
        const len = Math.hypot(d.x, d.y, d.z) || 1;
        const hit = this.ballTarget.cast(
          v(args[0]),
          { x: d.x / len, y: d.y / len, z: d.z / len },
          typeof args[2] === 'number' ? args[2] : 500,
        );
        return hit ? { ...hit, zone: zoneOfPart(hit.part) } : null;
      }
      case 'sabre':
        if (args[0] === 'press') this.sabre.press();
        return this.sabre.view();
      case 'tuning':
        if (args[0] && typeof args[0] === 'object')
          Object.assign(this.hitTuning, args[0] as Partial<HorseHitTuning>);
        return structuredClone(this.hitTuning);
      default:
        throw new Error(`horse: unknown op ${op}`);
    }
  }

  /** Distance from the player's feet to the saddle point (on foot), m. */
  reach(): number | null {
    const sim = this.sim;
    const p = this.player;
    if (!sim || !p || this.seated) return null;
    const f = p.controller.state.feet;
    const q = this.seat.pose;
    return Math.hypot(f.x - q.x, f.z - q.z);
  }

  view(): HorseStateView {
    const sim = this.sim;
    const st = sim?.state;
    const reach = this.reach();
    return {
      present: sim !== null,
      profile: sim ? this.profileId : null,
      mounted: this.mounted,
      pos: [r3(this.pose.x), r3(this.pose.y), r3(this.pose.z)],
      yawDeg: r3(this.pose.yaw * DEG),
      speed: st ? r3(st.speed) : 0,
      gait: st?.gait ?? 'halt',
      effective: st?.effective ?? 'halt',
      moving: sim && st ? gaitAtSpeed(sim.profile, st.speed) : 'halt',
      stamina: st ? r3(st.stamina) : 0,
      blown: st?.blown ?? false,
      grade: st ? r3(st.grade) : 0,
      badness: st ? r3(st.badness) : 0,
      refusing: st?.refusing ?? false,
      down: sim?.down ?? false,
      downLeft: st ? r3(st.downLeft) : 0,
      stumbles: st?.stumbles ?? 0,
      falls: st?.falls ?? 0,
      lastFall: st?.lastFall ?? null,
      turnRateDeg: st ? r3(st.yawRate * DEG) : 0,
      pitchDeg: r3(this.pose.pitch * DEG),
      rollDeg: r3(this.pose.roll * DEG),
      heave: r3(this.heave),
      reach: reach === null ? null : r3(reach),
      footing: this.footing.map((g) => g.id),
      stepUs: r3(this.stepUs),
      dead: sim?.dead ?? false,
      wounds: st ? r3(st.wounds ?? 0) : 0,
      hits: st?.hits ?? 0,
      lastHit: st?.lastHit ?? null,
      thrown: r3(Math.max(0, this.thrownLeft)),
      zones: this.showZones,
      blood: this.blood,
    };
  }

  // --- internals -----------------------------------------------------------------

  /** Saddle seat from the horse pose, the gait's rider motion and any fall or lurch. */
  private updateSeat(snap: boolean): void {
    const sim = this.sim;
    if (!sim) return;
    const prof = sim.profile;
    const s = this.seat;
    if (!snap) Object.assign(s.prevPose, s.pose);
    const b = this.pose;
    const m = sim.rider(this.motion);
    const set = this.player?.settings;
    // Comfort: head bob off keeps a quarter of the gait motion (the horse still moves).
    const k = set ? (set.headBob ? set.bobScale : 0.25) : 1;
    const thrown = set && !set.headBob ? 0.5 : 1;
    const fx = Math.sin(b.yaw);
    const fz = -Math.cos(b.yaw);
    const q = s.pose;
    q.x = b.x + fx * prof.saddleForward;
    q.z = b.z + fz * prof.saddleForward;
    this.heave = m.heave * k;
    q.y =
      b.y +
      prof.saddleHeight +
      prof.saddleForward * Math.sin(b.pitch) +
      this.heave +
      m.drop * thrown;
    q.yaw = b.yaw;
    q.pitch = b.pitch + m.pitch * k + m.throwPitch * thrown;
    q.roll = b.roll + m.roll * k + m.throwRoll * thrown;
    q.eye = prof.eye;
    if (snap) Object.assign(s.prevPose, q);
  }

  private changed(): void {
    for (const fn of this.listeners) fn(this);
  }

  private reportMounted(force = false): void {
    const m = this.mounted;
    if (!force && m === this.reportedMounted) return;
    this.reportedMounted = m;
    for (const fn of this.mountedListeners) fn(m);
  }

  private buildPanel(ui: DebugControls): void {
    ui.text('horse', () =>
      this.sim ? `${this.profileId}${this.seated ? ' (mounted)' : ''}` : 'none',
    );
    ui.text('order / asked / moving', () => {
      const sim = this.sim;
      if (!sim) return '-';
      const st = sim.state;
      return `${st.gait} / ${st.effective} / ${gaitAtSpeed(sim.profile, st.speed)}`;
    });
    ui.text('speed m/s', () => (this.sim ? this.sim.state.speed.toFixed(2) : '-'));
    ui.text('turn deg/s', () => (this.sim ? (this.sim.state.yawRate * DEG).toFixed(1) : '-'));
    ui.text('stamina', () => {
      const st = this.sim?.state;
      return st ? `${Math.round(st.stamina * 100)}%${st.blown ? ' (blown)' : ''}` : '-';
    });
    ui.text('grade / ground', () => {
      const st = this.sim?.state;
      return st
        ? `${st.grade.toFixed(1)} deg${st.refusing ? ' (refusing)' : ''} / bad ${st.badness.toFixed(2)}`
        : '-';
    });
    ui.text('stumbles / falls', () => {
      const st = this.sim?.state;
      return st
        ? `${st.stumbles} / ${st.falls}${st.downLeft > 0 ? ` (down ${st.downLeft.toFixed(1)} s)` : ''}${st.lastFall ? `, last ${st.lastFall}` : ''}`
        : '-';
    });
    ui.text('reach m', () => {
      const r = this.reach();
      return r === null ? '-' : r.toFixed(2);
    });
    ui.text('bad ground here', () =>
      this.sim
        ? Math.max(
            zoneBadness(this.badGround, this.pose.x, this.pose.z),
            zoneBadness(this.footing, this.pose.x, this.pose.z),
          ).toFixed(2)
        : '-',
    );
    ui.text('footing zones', () => this.footing.map((g) => g.id).join(', ') || '-');
    ui.number('step us', () => r3(this.stepUs));
    // E-28: which horse model the view uses.
    ui.text('model', () => {
      const k = horseKitStatus();
      return k.ready ? 'art glb (pivots + kit gaits)' : `placeholder (${k.failure ?? 'loading'})`;
    });

    const orders = ui.folder('Orders');
    for (const g of HORSE_GAITS) orders.button(g, () => this.sim?.setGait(g));
    orders.button('mount (force)', () => this.mount(true));
    orders.button('dismount (force)', () => this.dismount(true));
    orders.button('refill stamina', () => this.set({ stamina: 1 }));
    orders.toggle(
      'spur (no rider)',
      () => this.debugIntent.spur,
      (v) => (this.debugIntent.spur = v),
    );

    // E-10b: hits and the knock-down.
    const hits = ui.folder('Hits');
    hits.text('wound / balls', () => {
      const st = this.sim?.state;
      return st
        ? `${Math.round((st.wounds ?? 0) * 100)}% / ${st.hits ?? 0}${st.lastHit ? `, last ${st.lastHit}` : ''}${st.dead ? ' (dead)' : ''}`
        : '-';
    });
    hits.text('knock-down s', () => Math.max(0, this.thrownLeft).toFixed(2));
    for (const z of HORSE_ZONES) hits.button(`hit ${z}`, () => this.applyHit(z, 1, 'debug'));
    hits.button('kill', () => this.kill('debug'));
    hits.toggle(
      'show zones',
      () => this.showZones,
      (v) => (this.showZones = v),
    );
    hits.toggle(
      'blood (gore flag)',
      () => this.blood,
      (v) => (this.blood = v),
    );
    hits.toggle(
      'riderless target',
      () => this.hitTuning.riderlessTarget,
      (v) => (this.hitTuning.riderlessTarget = v),
    );
    for (const z of HORSE_ZONES) {
      hits.number(
        `${z} fatal`,
        () => this.hitTuning.zones[z].fatal,
        (v) => (this.hitTuning.zones[z].fatal = v),
        { min: 0, max: 1, step: 0.01 },
      );
      hits.number(
        `${z} wound`,
        () => this.hitTuning.zones[z].wound,
        (v) => (this.hitTuning.zones[z].wound = v),
        { min: 0, max: 1.5, step: 0.01 },
      );
    }
    hits.number(
      'lock s',
      () => this.hitTuning.lockSeconds,
      (v) => (this.hitTuning.lockSeconds = v),
      { min: 0, max: 3, step: 0.05 },
    );

    // E-33: the rider's sabre.
    const sabre = ui.folder('Sabre (mounted melee)');
    sabre.text('swing', () => {
      const v = this.sabre.view();
      return `${v.phase} ${Math.round(v.progress * 100)}% (cooldown ${v.cooldown.toFixed(2)} s)`;
    });
    sabre.text('swings / hits', () => {
      const v = this.sabre.view();
      return `${v.swings} / ${v.hits}${v.lastHit ? `, last ${v.lastHit.outcome}` : ''}${v.lastBlocked ? `, refused: ${v.lastBlocked}` : ''}`;
    });
    sabre.button('cut now', () => this.sabre.press());
    const st = this.sabre.stroke.tuning;
    sabre.number(
      'wind-up s',
      () => st.windup,
      (v) => (st.windup = v),
      { min: 0.1, max: 1, step: 0.01 },
    );
    sabre.number(
      'recover s',
      () => st.recover,
      (v) => (st.recover = v),
      { min: 0.1, max: 1.5, step: 0.01 },
    );
    sabre.number(
      'cooldown s',
      () => st.cooldown,
      (v) => (st.cooldown = v),
      { min: 0, max: 2, step: 0.01 },
    );
    sabre.number(
      'reach m',
      () => st.reach,
      (v) => (st.reach = v),
      { min: 1, max: 3.5, step: 0.05 },
    );
    sabre.number(
      'arc deg',
      () => st.arcDeg,
      (v) => (st.arcDeg = v),
      { min: 20, max: 120, step: 1 },
    );

    const tune = ui.folder('Profile (this horse)');
    const sp = (label: string, key: 'walk' | 'trot' | 'canter' | 'gallop', max: number): void =>
      tune.number(
        label,
        () => (this.sim ? this.sim.profile.speed[key] : 0),
        (v) => {
          if (this.sim)
            this.sim.profile = {
              ...this.sim.profile,
              speed: { ...this.sim.profile.speed, [key]: v },
            };
        },
        { min: 0.5, max, step: 0.1 },
      );
    sp('walk m/s', 'walk', 3);
    sp('trot m/s', 'trot', 6);
    sp('canter m/s', 'canter', 9);
    sp('gallop m/s', 'gallop', 16);
    const num = (
      label: string,
      key:
        | 'brake'
        | 'pullUp'
        | 'lateralAccel'
        | 'turnTau'
        | 'gallopSeconds'
        | 'recoverSeconds'
        | 'groundRisk'
        | 'fallShare',
      min: number,
      max: number,
      step: number,
    ): void =>
      tune.number(
        label,
        () => (this.sim ? this.sim.profile[key] : 0),
        (v) => {
          if (this.sim) this.sim.profile = { ...this.sim.profile, [key]: v };
        },
        { min, max, step },
      );
    num('brake m/s2', 'brake', 1, 10, 0.1);
    num('pull up m/s2', 'pullUp', 2, 12, 0.1);
    num('lateral m/s2', 'lateralAccel', 2, 12, 0.1);
    num('turn lag s', 'turnTau', 0.02, 1, 0.01);
    num('gallop s', 'gallopSeconds', 10, 120, 1);
    num('recover s', 'recoverSeconds', 5, 90, 1);
    num('ground risk /s', 'groundRisk', 0, 4, 0.05);
    num('fall share', 'fallShare', 0, 1, 0.01);
  }
}
