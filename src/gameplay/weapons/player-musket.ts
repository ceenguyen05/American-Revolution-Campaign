/**
 * The player's musket (E-07): reads fire / aim / reload / tend from the keyboard and mouse
 * (or a `__game.input` script), drives the `Musket` state machine every fixed step, flies
 * the balls against the physics world, puffs smoke, kicks the camera and reports to the
 * mission: `shotFired` when a ball leaves the barrel, `shotHit` when it strikes a target
 * (ADR 0012 S-40), and `rounds` when the cartridge count changes. The mission host sets
 * the count through the `player.setRounds` command.
 *
 * Controls: hold right mouse to raise the piece (it cocks on the way up), left mouse to
 * fire (at half cock it makes ready first), R to reload or run a misfire remedy, V to pick
 * the vent and change a worn flint, F for the butt stroke (E-19). Sprinting, jumping and
 * mantling break off a reload; crouching does not. Nothing works while a mission hold locks
 * fire (S-41).
 *
 * E-19 butt stroke (butt-stroke.ts). A press starts a swing when the piece is not going off
 * (lock time, hangfire), the player stands on the ground and the last swing's cooldown has
 * run; else the press is refused (`melee.lastBlocked`). A swing breaks off a reload in
 * progress the way sprinting does (durable progress kept, R resumes it) and a make-ready;
 * while it runs the piece cannot be fired, raised, loaded or tended. The blow lands at the
 * end of the wind-up against the nearest body in the melee layers (NPCs: enemies only,
 * npc-combat.ts) within the reach and arc. It never fires and never spends a round, so it
 * works on an empty piece. A hit is the NPC's (`hitAgent` by 'player' when it puts him
 * down, so deaths reach the mission as a ball's do); no `shotFired` / `shotHit` is sent,
 * because a blow is not a shot (`playerFired` stays false).
 */
import type { DebugControls } from '../../core/debug/registry';
import type { Engine } from '../../core/engine';
import { currentDifficulty } from '../../core/difficulty';
import type { PhysicsWorld } from '../../physics/world';
import { CollisionGroups } from '../../physics/groups';
import type { Weather } from '../../missions/schema';
import type { Player } from '../player/player';
import { PlayerStrain } from '../player/strain';
import { coneDirection, hitChance, type Vec3Like } from './ballistics';
import {
  Musket,
  type MisfireKind,
  type MusketEvent,
  type MusketInput,
  type MusketSave,
} from './musket';
import type { RngSnapshot } from '../../core/rng';
import {
  DEFAULT_FIREARM,
  FIREARMS,
  type Difficulty,
  type FirearmItem,
  type ReloadStageId,
} from './musket-tuning';
import { ProjectileSystem, type BallImpact, type RayCaster } from './projectiles';
import { SmokeField } from './smoke';
import { patchSmokeLook, type SmokeLook } from './smoke-look';
import {
  ButtStroke,
  type ButtEvent,
  type ButtPhase,
  type ButtReach,
  type ButtSave,
  type ButtTuning,
} from './butt-stroke';
import {
  BAYONET_THRUST,
  BayonetDrill,
  type BayonetEvent,
  type BayonetPhase,
  type BayonetSave,
  type FootMelee,
  type MeleeWeapon,
} from './bayonet';

declare module '../../core/game-events' {
  interface GameEvents {
    /** A ball left the player's barrel (audio report, HUD, NPC hearing). */
    'weapon.fired': { x: number; y: number; z: number; hangfire: boolean; sigmaMrad: number };
    'weapon.misfire': { kind: MisfireKind; chance: number };
    'weapon.panFlash': Record<string, never>;
    'weapon.click': Record<string, never>;
    'weapon.stage': { stage: ReloadStageId; seconds: number };
    'weapon.reloaded': Record<string, never>;
    'weapon.interrupted': { stage: ReloadStageId; spilled: boolean };
    'weapon.noRounds': Record<string, never>;
    /** E-19: a butt stroke began (`swing`, `cancelledReload` when it broke off a reload) or landed its blow (`strike`). */
    'weapon.melee': {
      phase: 'swing' | 'strike';
      cancelledReload: boolean;
      /** E-24: `'bayonet'` for a thrust with the fixed bayonet; absent for a butt stroke. */
      weapon?: MeleeWeapon;
    };
    /** E-24: the bayonet drill moved (`cancelled` when a sprint or jump broke it off). */
    'weapon.bayonet': { phase: BayonetPhase; cancelled?: boolean };
    /** E-20: the role carries a firearm (true) or has empty hands (false); the HUD hides the ammunition. */
    'weapon.armed': { armed: boolean };
    /** E-24: a bayonet press was refused. */
    'weapon.bayonetBlocked': { reason: BayonetBlock };
    /** E-19: the blow struck a body. */
    'weapon.meleeHit': MeleeHit;
    /** E-19: a butt stroke press was refused. */
    'weapon.meleeBlocked': { reason: MeleeBlock };
    /** E-21a: a trigger pull or a load was refused by a mission weapon lock (hold-fire cue). */
    'weapon.blocked': { reason: LockBlock };
    /** A player ball struck something; `target` is set for registered targets. */
    'weapon.impact': {
      x: number;
      y: number;
      z: number;
      target: string | null;
      range: number;
      damage: number;
      seconds: number;
    };
  }
}

/**
 * E-11b: targets the player's balls can strike besides the physics world (NPC bodies).
 * `cast` returns negative handles only; `struck` is told of a hit on one of them in the
 * same step and returns the target id for `shotHit` (null: not a target).
 */
export interface MusketTargetLayer {
  cast: RayCaster;
  struck(handle: number, impact: BallImpact): string | null;
}

/** E-19: what a butt stroke did to the body it struck. */
export type MeleeOutcome = 'stagger' | 'down' | 'dead' | 'wounded';

/** E-19: why a butt stroke press was refused. */
export type MeleeBlock = 'stowed' | 'airborne' | 'firing' | 'busy';

/** E-24: why a bayonet fix or remove press was refused. */
export type BayonetBlock = 'none' | 'stowed' | 'airborne' | 'firing' | 'busy';

/** E-21a: why a press was refused by a mission weapon lock (the `weaponLock` action). */
export type LockBlock = 'fire-lock' | 'reload-lock';

/** E-21a: the mission's weapon locks on the player's piece. */
export interface WeaponLockView {
  reload: boolean;
  fire: boolean;
}

/** E-19: a blow that struck (the layer's answer, plus where). */
export interface MeleeHit {
  /** Target id as the mission names it (actor id or group id). */
  target: string;
  /** The body struck (an NPC id). */
  npc: string;
  outcome: MeleeOutcome;
  /** Striker-to-target distance, m. */
  distance: number;
  /** E-24: `'bayonet'` for a thrust (the player adds it); absent for a butt stroke. */
  weapon?: MeleeWeapon;
}

/**
 * E-19: bodies a butt stroke can strike (NPCs). `strike` finds the nearest body in the blow
 * from the striker's feet and facing, applies the blow and returns what it did, or null.
 */
export interface MeleeTargetLayer {
  strike(
    x: number,
    y: number,
    z: number,
    heading: number,
    reach: ButtReach,
    weapon?: MeleeWeapon,
  ): MeleeHit | null;
}

/** E-19: `state().sections.musket.melee`. */
export interface MeleeStateView {
  phase: ButtPhase;
  /** 0..1 through wind-up and recovery. */
  progress: number;
  /** Seconds before the next swing may start. */
  cooldown: number;
  ready: boolean;
  swings: number;
  hits: number;
  lastHit: MeleeHit | null;
  lastBlocked: MeleeBlock | null;
  /** E-24: the weapon the next press uses: the bayonet when one is fixed, else the butt. */
  weapon: FootMelee;
  /** The last swing broke off a reload. */
  cancelledReload: boolean;
  windup: number;
  recover: number;
  reach: number;
}

/** E-24: `state().sections.musket.bayonet`. */
export interface BayonetStateView {
  /** The role carries a bayonet and the piece takes one (no rifle). */
  available: boolean;
  phase: BayonetPhase;
  /** 0..1 through a fixing or removing drill. */
  progress: number;
  fixed: boolean;
  fixes: number;
  thrusts: number;
  lastBlocked: BayonetBlock | null;
  fixSeconds: number;
  removeSeconds: number;
}

/** What the visual layer needs each frame (musket-view.ts). */
export interface MusketVisuals {
  fireFlash(): void;
  /** Test hook: keep the muzzle flash lit (`musket.holdFlash`). */
  holdFlash?(on: boolean): void;
  panFlashNow(): void;
  /** E-15: dirt where a ball landed; absent on views without it. */
  strike?(at: { x: number; y: number; z: number }): void;
  /** E-15: strikes shown so far (debug). */
  strikes?(): number;
  frame(m: PlayerMusket, realDt: number, simDt: number): void;
  /** Draws on screen from this system (stats). */
  smokeBlobs(): number;
  /** The live smoke look (render only, E-12a); absent on views without smoke. */
  readonly smokeLook?: SmokeLook;
  /** True while the smoke draws into the reduced-resolution particle layer. */
  readonly smokeLowRes?: boolean;
  /** E-23: how far the first-person view should dip now, degrees (loading stages). */
  readonly viewDipDeg?: number;
  /** E-23: the player's outfit (arms glb) changed. */
  setOutfit?(outfit: string): void;
}

/** `musket.smokeLook` reply: the look plus what it draws now. */
export interface SmokeLookView extends SmokeLook {
  puffs: number;
  blobsDrawn: number;
  inLayer: boolean;
}

export interface PlayerMusketOptions {
  /** Firearm item id (src/missions/data/registries.ts); default `militia-musket`. */
  item?: string;
  /** Starting cartridges; default the item's `defaultRounds`. */
  rounds?: number;
  difficulty?: Difficulty;
  /** Ray caster override (unit tests); default Rapier on `physics`. */
  cast?: RayCaster;
}

export interface LastShot {
  step: number;
  origin: [number, number, number];
  dir: [number, number, number];
  sigmaMrad: number;
  hangfire: boolean;
  /** 'flying' until the ball lands. */
  result: 'flying' | 'hit' | 'struck' | 'spent';
  target: string | null;
  range: number | null;
  seconds: number | null;
  /** Model hit chance on a 0.5 x 1.7 m man at the impact range (rows 23 to 26). */
  manHitChance: number | null;
}

/** JSON view for `state().sections.musket`. */
export interface MusketStateView {
  item: string;
  /** E-20: false for a role with no weapon (hands empty, nothing drawn, no fire or reload). */
  armed: boolean;
  rounds: number;
  phase: string;
  cock: string;
  loaded: boolean;
  primed: boolean;
  charged: boolean;
  seated: boolean;
  stage: ReloadStageId | null;
  /** Reload or remedy plan in progress (empty when idle) and the current step's index. */
  plan: ReloadStageId[];
  stageIndex: number;
  reloadProgress: number;
  aim: number;
  shots: number;
  misfires: number;
  hits: number;
  fouling: number;
  flintShots: number;
  misfireChance: number;
  coneMrad: number;
  weather: Weather;
  coveredLock: boolean;
  /** E-33: strain 0..1 from a mission meter (thirst, heat). */
  strain: number;
  /** Powder dampness 0 to 1 (standing in water). */
  damp: number;
  ballsInFlight: number;
  smokePuffs: number;
  lastShot: LastShot | null;
  lastMisfire: MisfireKind | null;
  locked: boolean;
  /** E-21a: mission weapon locks (`weaponLock`), and the last press they refused. */
  weaponLock: WeaponLockView & { lastBlocked: LockBlock | null; blocks: number };
  /** E-19: the butt stroke (or, with a bayonet fixed, the thrust). */
  melee: MeleeStateView;
  /** E-24: the bayonet. */
  bayonet: BayonetStateView;
}

type ActionName = 'fire' | 'aim' | 'reload' | 'tend' | 'melee' | 'bayonet';
const ACTION_NAMES: readonly ActionName[] = ['fire', 'aim', 'reload', 'tend', 'melee', 'bayonet'];

const r3 = (v: number): number => Math.round(v * 1000) / 1000;

export class PlayerMusket {
  readonly musket: Musket;
  readonly projectiles: ProjectileSystem;
  readonly smoke: SmokeField;
  /** The piece's make (E-21b: `setItem` changes it for a role with another weapon). */
  item: FirearmItem;
  /** Collider handle -> target id (figures, NPC hit zones). */
  readonly targets = new Map<number, string>();
  visuals: MusketVisuals | null = null;
  /** E-23: the role's outfit id (picks the first-person arms); null until a role sets it. */
  outfit: string | null = null;
  hits = 0;
  lastShot: LastShot | null = null;
  lastImpact: BallImpact | null = null;
  /** E-19: the butt stroke's swing clock. */
  readonly butt = new ButtStroke();
  /** E-33: what a mission meter (thirst, heat) does to run speed and aim. */
  readonly strain = new PlayerStrain();
  /** E-24: Fix and Unfix Bayonets. A fixed bayonet turns the `melee` press into a thrust. */
  readonly bayonet = new BayonetDrill();
  /** E-24: the role carries a bayonet (loadout `bayonet`); the mission host sets it. */
  bayonetFitted = false;
  /** E-20: the role carries a firearm; false = a weaponless role (a boatman with a lantern). */
  armed = true;
  lastBayonetBlocked: BayonetBlock | null = null;
  thrusts = 0;
  /** The butt stroke's own numbers and the thrust's, swapped into `butt` between swings. */
  private readonly buttTuning: ButtTuning;
  private readonly thrustTuning: ButtTuning = { ...BAYONET_THRUST };
  private bayonetEdge = false;
  lastMeleeHit: MeleeHit | null = null;
  lastMeleeBlocked: MeleeBlock | null = null;
  /** E-21a: mission weapon locks (`MissionWorld.setWeaponLock`), nothing locked at first. */
  readonly weaponLock: WeaponLockView = { reload: false, fire: false };
  lastLockBlock: LockBlock | null = null;
  lockBlocks = 0;
  private meleeEdge = false;
  private cancelledReload = false;
  private readonly meleeLayers: MeleeTargetLayer[] = [];

  private readonly queued = new Set<ActionName>();
  private readonly forced = new Map<ActionName, boolean>();
  private readonly prevHeld = new Set<ActionName>();
  private readonly input: MusketInput = {
    fire: false,
    aim: false,
    reload: false,
    tend: false,
    interrupt: false,
  };
  private readonly balls = new Map<number, LastShot>();
  private readonly eye: Vec3Like = { x: 0, y: 0, z: 0 };
  private readonly aimDir: Vec3Like = { x: 0, y: 0, z: -1 };
  private readonly shotDir: Vec3Like = { x: 0, y: 0, z: -1 };
  private readonly coneRng;
  private readonly layers: MusketTargetLayer[] = [];
  /** Negative handle -> the layer that returned it (this step's casts). */
  private readonly layerHits = new Map<number, MusketTargetLayer>();

  /** E-23: how far the camera rig dips the view now, radians (the arms counter it). */
  get viewDipRad(): number {
    return this.player.rig.viewDip;
  }

  /** E-14: the piece is laid down (not drawn) while the player sits in a boat. */
  get stowed(): boolean {
    // E-20: a role with no weapon never draws one.
    return this.player.seat !== null || !this.armed;
  }

  /** E-20: a weaponless role (`false`): empty hands, no view-model, fire, reload and melee refused. */
  setArmed(armed: boolean): void {
    if (armed === this.armed) return;
    this.armed = armed;
    if (!armed) {
      this.butt.reset();
      this.bayonet.cancel();
    }
    this.engine.bus.emit('weapon.armed', { armed });
  }

  constructor(
    private readonly engine: Engine,
    private readonly physics: PhysicsWorld,
    private readonly player: Player,
    options: PlayerMusketOptions = {},
  ) {
    this.item =
      FIREARMS[options.item ?? DEFAULT_FIREARM] ?? (FIREARMS[DEFAULT_FIREARM] as FirearmItem);
    const rng = engine.rng.fork('musket');
    this.coneRng = rng.fork('cone');
    const musketOptions: ConstructorParameters<typeof Musket>[1] = {
      rounds: options.rounds ?? this.item.defaultRounds,
    };
    if (this.item.tuning) musketOptions.tuning = this.item.tuning;
    musketOptions.difficulty = options.difficulty ?? currentDifficulty();
    this.buttTuning = this.butt.tuning;
    this.musket = new Musket(rng.fork('lock'), musketOptions);
    this.smoke = new SmokeField(rng.fork('smoke'));
    this.projectiles = new ProjectileSystem(
      this.layered(options.cast ?? this.rapierCaster()),
      this.musket.tuning,
    );
  }

  /** E-19: adds a butt stroke target layer (NPC bodies); returns the remover. */
  addMeleeLayer(layer: MeleeTargetLayer): () => void {
    this.meleeLayers.push(layer);
    return () => {
      const i = this.meleeLayers.indexOf(layer);
      if (i >= 0) this.meleeLayers.splice(i, 1);
    };
  }

  /**
   * E-20: told each stretch a ball of the player's flies (the men it passes may duck);
   * returns the remover.
   */
  addFlightListener(
    fn: (origin: Vec3Like, from: Vec3Like, dir: Vec3Like, length: number) => void,
  ): () => void {
    this.projectiles.onFlight = (_owner, origin, from, dir, length) =>
      fn(origin, from, dir, length);
    return () => (this.projectiles.onFlight = null);
  }

  /** Adds a target layer (NPC bodies); returns the remover. */
  addTargetLayer(layer: MusketTargetLayer): () => void {
    this.layers.push(layer);
    return () => {
      const i = this.layers.indexOf(layer);
      if (i >= 0) this.layers.splice(i, 1);
    };
  }

  get weather(): Weather {
    return this.musket.context.weather;
  }

  /** Mission weather (setEnvironment) or the debug panel. */
  setWeather(w: Weather): void {
    this.musket.context.weather = w;
    this.smoke.weather = w;
  }

  /** Hooks into physics (pre-step, after the player), state, debug and commands. */
  attach(): () => void {
    const e = this.engine;
    const disposers = [
      this.physics.addPrePhysics('musket', (dt) => this.step(dt)),
      e.addFrameSystem('musket-view', (_alpha, t) => {
        const v = this.visuals;
        if (!v) return;
        v.frame(this, t.realDt, t.simDt);
        // E-23: the loading stages dip the view so the hands come into frame.
        if (v.viewDipDeg !== undefined) this.player.rig.setViewDip(v.viewDipDeg);
      }),
      e.addStateSection('musket', () => this.view()),
      // E-15: NPC balls landing near the player throw up dirt too.
      e.bus.on('npc.ballStruck', (at) => this.visuals?.strike?.(at)),
      // E-15: a strike thrown up at a place (debug, shot reviews).
      e.addCommand('musket.strike', (x, y, z) =>
        this.visuals?.strike?.({ x: Number(x), y: Number(y), z: Number(z) }),
      ),
      // E-33: mission meters strain the player (run speed, aim); a mission's end lifts it.
      e.bus.on('mission.meter', (m) => this.strain.set(m.id, m.value)),
      e.bus.on('mission.ended', () => this.strain.reset()),
      e.addCommand('player.strain', (v) => {
        if (typeof v === 'number') this.strain.setLevel(v);
        return this.strain.level;
      }),
      e.addCommand('player.setRounds', (n) => this.musket.setRounds(Number(n))),
      e.addCommand('musket.press', (a) => this.press(String(a) as ActionName)),
      e.addCommand('musket.hold', (a, on) =>
        this.hold(String(a) as ActionName, on as boolean | null),
      ),
      e.addCommand('musket.set', (patch) => this.configure(patch as MusketConfig)),
      e.addCommand('musket.setLock', (lock) => this.setWeaponLock(lock as Partial<WeaponLockView>)),
      e.addCommand('musket.holdFlash', (on) => this.visuals?.holdFlash?.(on !== false)),
      e.addCommand('musket.state', () => this.view()),
      e.addCommand('musket.capture', () => this.capture()),
      e.addCommand('musket.restore', (save) => this.restore(save as PlayerMusketSave)),
      e.addCommand('musket.smokeAt', (x, y, z) =>
        this.smoke.densityAt({ x: Number(x), y: Number(y), z: Number(z) }),
      ),
      e.addCommand('musket.smokeLook', (patch) => this.smokeLook(patch as Partial<SmokeLook>)),
      e.addCommand('musket.smokeBank', (n, dist) =>
        this.smokeBank(Number(n ?? this.smoke.tuning.maxPuffs), Number(dist ?? 15)),
      ),
      // E-19: `musket.melee` presses the butt stroke and returns its view; `musket.melee
      // 'state'` only reads it.
      e.addCommand('musket.melee', (op) => {
        if (op !== 'state') this.press('melee');
        return this.meleeView();
      }),
      // E-24: `musket.bayonet` fixes or removes the bayonet (as the B key does) and returns its
      // view; `'state'` only reads it, `'fit'` / `'unfit'` set whether the role carries one.
      e.addCommand('musket.bayonet', (op) => {
        if (op === 'fit') this.setBayonetFitted(true);
        else if (op === 'unfit') this.setBayonetFitted(false);
        else if (op !== 'state') this.press('bayonet');
        return this.bayonetView();
      }),
      e.debug.register('Musket', (ui) => this.buildPanel(ui)),
    ];
    return () => {
      for (const d of disposers) d();
    };
  }

  /**
   * Reads and optionally patches how the smoke is drawn (render only: the field, NPC sight
   * and the smoke-bank penalty are unchanged). Null when there is no smoke view.
   */
  smokeLook(patch?: Partial<SmokeLook> | null): SmokeLookView | null {
    const v = this.visuals;
    const look = v?.smokeLook;
    if (!v || !look) return null;
    if (patch && typeof patch === 'object') patchSmokeLook(look, patch);
    return {
      ...look,
      puffs: this.smoke.puffs.length,
      blobsDrawn: v.smokeBlobs(),
      inLayer: v.smokeLowRes === true,
    };
  }

  /**
   * Debug and perf check (E-12a): fills the field with `n` muzzle puffs of mixed age in a
   * bank across the view `dist` m ahead, as a firing line leaves it. This is real smoke:
   * NPC sight lines see it. Returns the puff count.
   */
  smokeBank(n: number, dist: number): number {
    this.updateEye();
    const count = Math.max(0, Math.min(this.smoke.tuning.maxPuffs, Math.floor(n)));
    const d = Number.isFinite(dist) ? dist : 15;
    const h = this.player.heading;
    const fx = Math.sin(h);
    const fz = -Math.cos(h);
    for (let i = 0; i < count; i++) {
      // Two ranks across the view, 1.2 m apart, staggered in depth and age.
      const across = (i - (count - 1) / 2) * 1.2;
      const deep = d + (i % 2) * 3 + ((i * 7) % 5) * 0.6;
      const at = {
        x: this.eye.x + fx * deep - fz * across,
        y: this.eye.y - 0.2,
        z: this.eye.z + fz * deep + fx * across,
      };
      const p = this.smoke.spawn('muzzle', at, { x: fx, y: 0, z: fz });
      p.age = 1 + ((i * 37) % 8);
      p.life = Math.max(p.life, p.age + 20);
    }
    return this.smoke.puffs.length;
  }

  /** Queues a one-step press of an action (test hook, debug buttons). */
  press(action: ActionName): void {
    if (!ACTION_NAMES.includes(action)) throw new Error(`unknown musket action ${action}`);
    this.queued.add(action);
  }

  /** Forces an action held (true), released (false) or back to the devices (null). */
  hold(action: ActionName, on: boolean | null): void {
    if (!ACTION_NAMES.includes(action)) throw new Error(`unknown musket action ${action}`);
    if (on === null || on === undefined) this.forced.delete(action);
    else this.forced.set(action, on);
  }

  /**
   * E-21a: sets the mission's weapon locks (only the fields given change). A fire lock that
   * comes on drops a shot already queued in a make-ready. Returns the locks now in force.
   */
  setWeaponLock(lock: Partial<WeaponLockView>): WeaponLockView {
    if (lock.reload !== undefined) this.weaponLock.reload = lock.reload;
    if (lock.fire !== undefined) this.weaponLock.fire = lock.fire;
    if (this.weaponLock.fire) this.musket.cancelQueuedFire();
    return { ...this.weaponLock };
  }

  /**
   * E-21b: the player takes another firearm (a role's loadout: the rifle of M17). Tuning
   * follows the item; cartridges, the loaded state and the lock are untouched. False for an
   * unknown id.
   */
  setItem(id: string): boolean {
    const item = FIREARMS[id];
    if (!item) return false;
    this.item = item;
    this.musket.applyTuning(item.tuning);
    this.syncBayonet();
    return true;
  }

  /** E-24: the role carries a bayonet and the piece takes one (a rifle does not). */
  get bayonetAvailable(): boolean {
    return this.bayonetFitted && this.item.bayonet !== false;
  }

  /** E-24: the role's loadout has (or has not) a bayonet; a bayonet no role carries comes off. */
  setBayonetFitted(fitted: boolean): void {
    this.bayonetFitted = fitted;
    this.syncBayonet();
  }

  /** The bayonet drill follows what is fitted, and the swing clock follows the drill. */
  private syncBayonet(): void {
    if (!this.bayonetAvailable && this.bayonet.phase !== 'off') this.dropBayonet();
    this.retuneStroke();
  }

  private dropBayonet(): void {
    this.bayonet.reset('off');
    this.engine.bus.emit('weapon.bayonet', { phase: 'off' });
  }

  /** Thrust numbers while a bayonet is fixed, butt numbers otherwise (between swings only). */
  private retuneStroke(): void {
    this.butt.retune(this.bayonet.fixed ? this.thrustTuning : this.buttTuning);
  }

  /** E-24: Fix or Unfix Bayonets from a press, a debug button or the `musket.bayonet` command. */
  tryBayonet(): void {
    const m = this.musket;
    const c = this.player.controller;
    const s = c.state;
    let reason: BayonetBlock | null = null;
    if (!this.bayonetAvailable) reason = 'none';
    else if (this.stowed) reason = 'stowed';
    else if (!s.grounded || s.jumpedThisStep || c.stance === 'mantle') reason = 'airborne';
    else if (m.phase === 'lock' || m.phase === 'hangfire') reason = 'firing';
    else if (this.bayonet.busy || this.butt.busy) reason = 'busy';
    if (reason) {
      this.lastBayonetBlocked = reason;
      this.engine.bus.emit('weapon.bayonetBlocked', { reason });
      return;
    }
    this.lastBayonetBlocked = null;
    this.bayonet.toggle();
  }

  private onBayonet(ev: BayonetEvent): void {
    const bus = this.engine.bus;
    switch (ev.type) {
      case 'fixing':
        bus.emit('weapon.bayonet', { phase: 'fixing' });
        break;
      case 'removing':
        bus.emit('weapon.bayonet', { phase: 'removing' });
        break;
      case 'fixed':
        this.retuneStroke();
        bus.emit('weapon.bayonet', { phase: 'fixed' });
        break;
      case 'removed':
        this.retuneStroke();
        bus.emit('weapon.bayonet', { phase: 'off' });
        break;
      case 'cancelled':
        bus.emit('weapon.bayonet', { phase: ev.to, cancelled: true });
        break;
    }
  }

  /** E-23: the role's outfit (picks the first-person arms). */
  setOutfit(outfit: string): void {
    if (outfit === this.outfit) return;
    this.outfit = outfit;
    this.visuals?.setOutfit?.(outfit);
  }

  /** Test and debug setup. */
  configure(patch: MusketConfig): void {
    const m = this.musket;
    if (patch.armed !== undefined) this.setArmed(patch.armed);
    if (patch.item !== undefined) this.setItem(patch.item);
    if (patch.outfit !== undefined) this.setOutfit(patch.outfit);
    if (patch.rounds !== undefined) m.setRounds(patch.rounds);
    if (patch.loaded !== undefined) m.setLoaded(patch.loaded);
    if (patch.weather !== undefined) this.setWeather(patch.weather);
    if (patch.windy !== undefined) m.context.windy = patch.windy;
    if (patch.coveredLock !== undefined) m.context.coveredLock = patch.coveredLock;
    if (patch.difficulty !== undefined) m.difficulty = patch.difficulty;
    if (patch.shotsSinceClean !== undefined) m.shotsSinceClean = patch.shotsSinceClean;
    if (patch.flintShots !== undefined) m.flintShots = patch.flintShots;
    if (patch.misfireBase !== undefined) {
      m.tuning.misfireBase = {
        story: patch.misfireBase,
        standard: patch.misfireBase,
        veteran: patch.misfireBase,
      };
    }
    if (patch.clearSmoke) this.smoke.clear();
    if (patch.meleeReady) this.butt.reset();
    if (patch.bayonet !== undefined) this.setBayonetFitted(patch.bayonet);
    if (patch.bayonetFixed !== undefined && this.bayonetAvailable) {
      this.butt.reset();
      this.bayonet.reset(patch.bayonetFixed ? 'fixed' : 'off');
      this.retuneStroke();
    }
  }

  /**
   * Checkpoint state of the player's piece (the mission host stores it in
   * `WorldSnapshot.systems.musket`). Balls in flight and smoke are not saved: a restore
   * clears them.
   */
  capture(): PlayerMusketSave {
    return {
      item: this.item.id,
      musket: this.musket.capture(),
      hits: this.hits,
      coneRng: this.coneRng.snapshot(),
      butt: this.butt.capture(),
      bayonet: this.bayonet.capture(),
      bayonetFitted: this.bayonetFitted,
      armed: this.armed,
      covered: this.musket.context.coveredLock,
    };
  }

  /** Puts the piece back as `capture()` found it (see `Musket.restore`). */
  restore(save: PlayerMusketSave): void {
    // E-21b: the make is state (a rifle role); older saves name the scene's item.
    if (save.item && save.item !== this.item.id) this.setItem(save.item);
    this.musket.restore(save.musket);
    this.hits = save.hits ?? this.hits;
    if (save.coneRng && save.coneRng.key === this.coneRng.key) this.coneRng.restore(save.coneRng);
    this.butt.restore(save.butt);
    // E-24: older saves have no bayonet: the role's fitting stays, the drill starts off.
    if (save.bayonetFitted !== undefined) this.bayonetFitted = save.bayonetFitted;
    this.setArmed(save.armed ?? true);
    if (save.covered !== undefined) this.musket.context.coveredLock = save.covered;
    this.bayonet.restore(save.bayonet);
    this.syncBayonet();
    this.queued.clear();
    this.balls.clear();
    this.projectiles.clear();
    this.smoke.clear();
    this.lastImpact = null;
  }

  /** One fixed step (runs after the player's controller step). */
  step(dt: number): void {
    const m = this.musket;
    const c = this.player.controller;
    const s = c.state;
    const locked = this.engine.controls.fireLocked;
    this.gatherInput(locked);
    this.applyWeaponLock();
    const sprinting = s.grounded && s.speed > c.tuning.walkSpeed * 1.15;
    this.input.interrupt =
      sprinting || s.jumpedThisStep || s.mantledThisStep || c.stance === 'mantle';
    // E-20: empty hands: nothing the piece does can start.
    if (!this.armed) {
      const inp = this.input;
      inp.fire = inp.aim = inp.reload = inp.tend = false;
      this.meleeEdge = false;
      this.bayonetEdge = false;
    }
    // E-19: a fresh press starts a swing (or is refused); a swing breaks off a reload and
    // holds the piece (no fire, raise, load or tend) until it is back at guard.
    if (this.stowed && this.butt.busy) this.butt.reset();
    if (this.stowed && this.bayonet.busy) this.bayonet.cancel();
    // E-24: a sprint, jump or mantle breaks the bayonet drill off, like a reload.
    if (this.bayonet.busy && this.input.interrupt) this.bayonet.cancel();
    if (this.bayonetEdge) this.tryBayonet();
    if (this.meleeEdge) this.tryMelee();
    if (this.butt.busy || this.bayonet.busy) {
      const inp = this.input;
      inp.fire = inp.aim = inp.reload = inp.tend = false;
      inp.interrupt = true;
    }
    this.updateEye();
    const ctx = m.context;
    ctx.crouched = s.crouched;
    ctx.speed = s.speed;
    ctx.airborne = !s.grounded;
    ctx.sprinting = sprinting;
    ctx.inSmoke = this.smoke.densityAt(this.muzzle()) > 0.35;
    ctx.strain = this.strain.level;
    ctx.wetDepth = c.waterDepth;
    c.runScale = this.strain.runScale;

    for (const ev of m.step(this.input, dt)) this.onEvent(ev);
    for (const ev of this.bayonet.step(dt)) this.onBayonet(ev);
    for (const ev of this.butt.step(dt)) this.onButt(ev);
    this.layerHits.clear();
    for (const hit of this.projectiles.step(dt)) this.onImpact(hit);
    this.smoke.step(dt);
  }

  view(): MusketStateView {
    const m = this.musket;
    const parts = m.misfireParts();
    return {
      item: this.item.id,
      armed: this.armed,
      rounds: m.rounds,
      phase: m.phase,
      cock: m.cock,
      loaded: m.loaded,
      primed: m.primed,
      charged: m.charged,
      seated: m.seated,
      stage: m.stage,
      plan: [...m.plan],
      stageIndex: m.reloading ? m.stageIndex : 0,
      reloadProgress: r3(m.reloadProgress),
      aim: r3(m.aim),
      shots: m.shots,
      misfires: m.misfires,
      hits: this.hits,
      fouling: r3(parts.fouling),
      flintShots: m.flintShots,
      misfireChance: r3(parts.chance),
      coneMrad: r3(m.coneSigma() * 1000),
      weather: m.context.weather,
      coveredLock: m.context.coveredLock,
      strain: r3(this.strain.level),
      damp: r3(m.damp),
      ballsInFlight: this.projectiles.active,
      smokePuffs: this.smoke.puffs.length,
      lastShot: this.lastShot ? { ...this.lastShot } : null,
      lastMisfire: m.lastMisfire,
      locked: this.engine.controls.fireLocked,
      weaponLock: {
        ...this.weaponLock,
        lastBlocked: this.lastLockBlock,
        blocks: this.lockBlocks,
      },
      melee: this.meleeView(),
      bayonet: this.bayonetView(),
    };
  }

  /** E-24: the bayonet as `state()` and `musket.bayonet` show it. */
  bayonetView(): BayonetStateView {
    const b = this.bayonet;
    return {
      available: this.bayonetAvailable,
      phase: b.phase,
      progress: r3(b.progress),
      fixed: b.fixed,
      fixes: b.fixes,
      thrusts: this.thrusts,
      lastBlocked: this.lastBayonetBlocked,
      fixSeconds: b.tuning.fixSeconds,
      removeSeconds: b.tuning.removeSeconds,
    };
  }

  /** E-19: the butt stroke as `state()` and `musket.melee` show it. */
  meleeView(): MeleeStateView {
    const b = this.butt;
    return {
      phase: b.phase,
      progress: r3(b.progress),
      cooldown: r3(b.cooldown),
      ready: b.ready,
      swings: b.swings,
      hits: b.hits,
      lastHit: this.lastMeleeHit ? { ...this.lastMeleeHit } : null,
      lastBlocked: this.lastMeleeBlocked,
      weapon: this.meleeWeapon,
      cancelledReload: this.cancelledReload,
      windup: b.tuning.windup,
      recover: b.tuning.recover,
      reach: b.tuning.reach,
    };
  }

  /** Muzzle position, about 1.2 m along the aim from the eye. */
  muzzle(): Vec3Like {
    const d = this.aimDir;
    return {
      x: this.eye.x + d.x * 1.2,
      y: this.eye.y + d.y * 1.2 - 0.08,
      z: this.eye.z + d.z * 1.2,
    };
  }

  // --- internals -----------------------------------------------------------------

  private gatherInput(locked: boolean): void {
    const inp = this.input;
    this.meleeEdge = false;
    this.bayonetEdge = false;
    const scripted = this.player.scriptedStep;
    const dev = this.player.input;
    const mounted = this.player.seat !== null;
    for (const a of ACTION_NAMES) {
      // E-33: a seated rider's `melee` press is the horse's sabre (it reads the device itself).
      if (mounted && a === 'melee') continue;
      let held: boolean;
      let edge: boolean;
      if (scripted) {
        held = scripted.hold.has(a);
        edge = held && !this.prevHeld.has(a);
      } else if (dev) {
        held = dev.held(a);
        edge = dev.consumePressed(a);
      } else {
        held = false;
        edge = false;
      }
      const f = this.forced.get(a);
      if (f !== undefined) {
        edge = edge || (f && !this.prevHeld.has(a));
        held = f;
      }
      if (this.queued.delete(a)) edge = true;
      if (held) this.prevHeld.add(a);
      else this.prevHeld.delete(a);
      // S-41: presses during a hold are dropped, never replayed when it ends.
      if (locked) {
        held = false;
        edge = false;
      }
      switch (a) {
        case 'fire':
          inp.fire = edge;
          break;
        case 'aim':
          inp.aim = held || edge;
          break;
        case 'reload':
          inp.reload = edge;
          break;
        case 'tend':
          inp.tend = edge;
          break;
        case 'melee':
          this.meleeEdge = edge;
          break;
        case 'bayonet':
          this.bayonetEdge = edge;
          break;
      }
    }
  }

  /**
   * E-21a: the mission's weapon locks. A trigger pull is dropped under a fire lock; a load
   * press is dropped under a reload lock while nothing is charged (re-priming a misfire still
   * works, so a locked piece never strands a man with a failed lock). Each refusal is a
   * `weapon.blocked` event for the hold-fire cue; nothing reaches the musket, so no shot is
   * counted.
   */
  private applyWeaponLock(): void {
    const lock = this.weaponLock;
    if (!lock.fire && !lock.reload) return;
    const inp = this.input;
    const m = this.musket;
    if (lock.fire && inp.fire) {
      inp.fire = false;
      this.blocked('fire-lock');
    }
    if (lock.reload && inp.reload && !(m.charged && m.seated)) {
      inp.reload = false;
      this.blocked('reload-lock');
    }
  }

  private blocked(reason: LockBlock): void {
    this.lastLockBlock = reason;
    this.lockBlocks++;
    this.engine.bus.emit('weapon.blocked', { reason });
  }

  /** E-19: starts a butt stroke, or records why not. */
  private tryMelee(): void {
    const m = this.musket;
    const c = this.player.controller;
    const s = c.state;
    let reason: MeleeBlock | null = null;
    if (this.stowed) reason = 'stowed';
    else if (!s.grounded || s.jumpedThisStep || c.stance === 'mantle') reason = 'airborne';
    else if (m.phase === 'lock' || m.phase === 'hangfire') reason = 'firing';
    else if (!this.butt.ready || this.bayonet.busy) reason = 'busy';
    if (reason) {
      this.lastMeleeBlocked = reason;
      this.engine.bus.emit('weapon.meleeBlocked', { reason });
      return;
    }
    this.lastMeleeBlocked = null;
    this.cancelledReload = m.reloading;
    this.retuneStroke();
    const weapon: FootMelee = this.bayonet.fixed ? 'bayonet' : 'butt';
    this.butt.start();
    // E-24: a thrust drives the piece forward from the guard; a swing draws the butt back.
    if (weapon === 'bayonet') this.player.rig.kick(0.8, 0);
    else this.player.rig.kick(-1.2, -1.5);
    this.engine.bus.emit('weapon.melee', {
      phase: 'swing',
      cancelledReload: this.cancelledReload,
      ...(weapon === 'bayonet' ? { weapon } : {}),
    });
  }

  /**
   * A blow from feet (x, y, z) facing `heading` against the melee layers (NPC bodies); the first
   * layer that is struck answers. The horse's sabre (E-33) calls it too.
   */
  strikeMelee(
    x: number,
    y: number,
    z: number,
    heading: number,
    reach: ButtReach,
    weapon: MeleeWeapon,
  ): MeleeHit | null {
    for (const layer of this.meleeLayers) {
      const h = layer.strike(x, y, z, heading, reach, weapon);
      if (h) return h;
    }
    return null;
  }

  /** E-24: the weapon the next `melee` press uses. */
  get meleeWeapon(): FootMelee {
    return this.bayonet.fixed ? 'bayonet' : 'butt';
  }

  /** E-19: the swing's own events; the blow lands at the end of the wind-up. */
  private onButt(ev: ButtEvent): void {
    if (ev.type !== 'strike') return;
    const bus = this.engine.bus;
    const weapon = this.meleeWeapon;
    if (weapon === 'bayonet') this.thrusts++;
    bus.emit('weapon.melee', {
      phase: 'strike',
      cancelledReload: this.cancelledReload,
      ...(weapon === 'bayonet' ? { weapon } : {}),
    });
    const s = this.player.controller.state;
    const hit = this.strikeMelee(
      s.feet.x,
      s.feet.y,
      s.feet.z,
      this.player.heading,
      this.butt.tuning,
      weapon,
    );
    if (!hit) {
      // A blow into the air: the weight carries the view on.
      this.player.rig.kick(1.5, 1);
      return;
    }
    if (weapon === 'bayonet') hit.weapon = weapon;
    this.butt.hits++;
    this.lastMeleeHit = hit;
    // The jar of the blow landing.
    this.player.rig.kick(3, 2.5);
    bus.emit('weapon.meleeHit', hit);
  }

  private updateEye(): void {
    const s = this.player.controller.state;
    this.eye.x = s.feet.x;
    this.eye.y = s.feet.y + this.player.rig.pose.eyeHeight;
    this.eye.z = s.feet.z;
    const h = this.player.heading;
    const p = this.player.pitch;
    // Heading 0 = north (-z), clockwise; pitch up +.
    this.aimDir.x = Math.sin(h) * Math.cos(p);
    this.aimDir.y = Math.sin(p);
    this.aimDir.z = -Math.cos(h) * Math.cos(p);
  }

  private onEvent(ev: MusketEvent): void {
    const bus = this.engine.bus;
    switch (ev.type) {
      case 'shot':
        this.fireBall(ev.sigmaRad, ev.hangfire);
        break;
      case 'pan-flash':
        bus.emit('weapon.panFlash', {});
        this.visuals?.panFlashNow();
        this.smoke.spawn('pan', this.muzzleOffset(-0.95));
        break;
      case 'click':
        bus.emit('weapon.click', {});
        break;
      case 'misfire':
        bus.emit('weapon.misfire', { kind: ev.kind, chance: r3(ev.chance) });
        break;
      case 'stage':
        bus.emit('weapon.stage', { stage: ev.stage, seconds: r3(ev.seconds) });
        break;
      case 'reload-done':
        bus.emit('weapon.reloaded', {});
        break;
      case 'interrupted':
        bus.emit('weapon.interrupted', { stage: ev.stage, spilled: ev.spilled });
        break;
      case 'no-rounds':
        bus.emit('weapon.noRounds', {});
        break;
      case 'rounds':
        bus.emit('mission.event', { type: 'rounds', rounds: ev.rounds });
        break;
      default:
        break;
    }
  }

  /** A point along the aim from the muzzle (negative = back toward the lock). */
  private muzzleOffset(back: number): Vec3Like {
    const m = this.muzzle();
    const d = this.aimDir;
    return { x: m.x + d.x * back, y: m.y + d.y * back, z: m.z + d.z * back };
  }

  private fireBall(sigmaRad: number, hangfire: boolean): void {
    const dir = coneDirection(this.coneRng, this.aimDir, sigmaRad, this.shotDir);
    const id = this.projectiles.fire(this.eye, dir, this.musket.tuning.muzzleSpeed, 'player');
    const shot: LastShot = {
      step: this.engine.loop.totalSteps,
      origin: [r3(this.eye.x), r3(this.eye.y), r3(this.eye.z)],
      dir: [r3(dir.x), r3(dir.y), r3(dir.z)],
      sigmaMrad: r3(sigmaRad * 1000),
      hangfire,
      result: 'flying',
      target: null,
      range: null,
      seconds: null,
      manHitChance: null,
    };
    this.balls.set(id, shot);
    this.lastShot = shot;
    const t = this.musket.tuning;
    this.smoke.spawn('muzzle', this.muzzle(), this.aimDir);
    this.player.rig.kick(t.kickPitchDeg * (this.musket.context.crouched ? 0.8 : 1), t.kickRollDeg);
    this.player.look(0, t.climbPitchDeg);
    this.visuals?.fireFlash();
    const bus = this.engine.bus;
    bus.emit('weapon.fired', {
      x: this.eye.x,
      y: this.eye.y,
      z: this.eye.z,
      hangfire,
      sigmaMrad: r3(sigmaRad * 1000),
    });
    // S-40: the shot counts now; a hit is reported when the ball lands.
    bus.emit('mission.event', { type: 'shotFired' });
  }

  private onImpact(hit: BallImpact): void {
    this.lastImpact = hit;
    const layer = hit.handle < 0 ? this.layerHits.get(hit.handle) : undefined;
    const target = layer ? layer.struck(hit.handle, hit) : (this.targets.get(hit.handle) ?? null);
    // E-15: anything but a body (bodies are the layers' negative handles) throws up dirt.
    if (hit.handle >= 0) this.visuals?.strike?.(hit.point);
    const shot = this.balls.get(hit.ball);
    this.balls.delete(hit.ball);
    if (shot) {
      shot.result = target ? 'hit' : 'struck';
      shot.target = target;
      shot.range = r3(hit.range);
      shot.seconds = r3(hit.seconds);
      shot.manHitChance = r3(hitChance(shot.sigmaMrad / 1000, hit.range));
    }
    const bus = this.engine.bus;
    bus.emit('weapon.impact', {
      x: hit.point.x,
      y: hit.point.y,
      z: hit.point.z,
      target,
      range: r3(hit.range),
      damage: r3(hit.damage),
      seconds: r3(hit.seconds),
    });
    if (target && hit.owner === 'player') {
      this.hits++;
      bus.emit('mission.event', { type: 'shotHit', target });
    }
    // Balls that expire unseen are marked spent the next time the map is pruned.
    if (this.balls.size > 32) {
      for (const [id, s] of this.balls) {
        if (this.engine.loop.totalSteps - s.step > 600) {
          s.result = 'spent';
          this.balls.delete(id);
        }
      }
    }
  }

  /** The base caster, then each target layer; the nearest hit wins. */
  private layered(base: RayCaster): RayCaster {
    return (o, d, max) => {
      if (this.layers.length === 0) return base(o, d, max);
      let best = base(o, d, max);
      for (const layer of this.layers) {
        const h = layer.cast(o, d, best ? best.distance : max);
        if (h && h.handle < 0 && (!best || h.distance < best.distance)) {
          best = h;
          this.layerHits.set(h.handle, layer);
        }
      }
      return best;
    };
  }

  private rapierCaster(): RayCaster {
    const r = this.physics.rapier;
    const world = this.physics.world;
    const ray = new r.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 });
    return (o, d, max) => {
      ray.origin.x = o.x;
      ray.origin.y = o.y;
      ray.origin.z = o.z;
      ray.dir.x = d.x;
      ray.dir.y = d.y;
      ray.dir.z = d.z;
      const hit = world.castRay(
        ray,
        max,
        true,
        r.QueryFilterFlags.EXCLUDE_SENSORS,
        CollisionGroups.projectileQuery,
        this.player.controller.collider,
      );
      return hit ? { distance: hit.timeOfImpact, handle: hit.collider.handle } : null;
    };
  }

  private buildSmokeLookPanel(f: DebugControls): void {
    const look = (): SmokeLook | undefined => this.visuals?.smokeLook;
    const set = (patch: Partial<SmokeLook>): void => void this.smokeLook(patch);
    f.text('drawn', () => {
      const v = this.visuals;
      if (!v?.smokeLook) return 'no smoke view';
      return `${v.smokeBlobs()} blobs${v.smokeLowRes ? ', particle layer' : ', scene pass'}`;
    });
    f.toggle(
      'visible',
      () => look()?.visible ?? false,
      (v) => set({ visible: v }),
    );
    f.toggle(
      'particle layer',
      () => look()?.lowRes ?? false,
      (v) => set({ lowRes: v }),
    );
    f.number(
      'blobs per puff',
      () => look()?.blobs ?? 0,
      (v) => set({ blobs: v }),
      { min: 1, max: 3, step: 1 },
    );
    f.number(
      'size x',
      () => look()?.size ?? 0,
      (v) => set({ size: v }),
      { min: 0.25, max: 3, step: 0.05 },
    );
    f.number(
      'alpha x',
      () => look()?.alpha ?? 0,
      (v) => set({ alpha: v }),
      { min: 0, max: 3, step: 0.05 },
    );
    f.number(
      'alpha cut',
      () => look()?.alphaCut ?? 0,
      (v) => set({ alphaCut: v }),
      { min: 0, max: 0.5, step: 0.005 },
    );
    f.number(
      'max distance m',
      () => look()?.maxDistance ?? 0,
      (v) => set({ maxDistance: v }),
      { min: 10, max: 1000, step: 10 },
    );
  }

  private buildBayonetPanel(f: DebugControls): void {
    const b = this.bayonet;
    f.toggle(
      'role carries a bayonet',
      () => this.bayonetFitted,
      (v) => this.setBayonetFitted(v),
    );
    f.text('available / phase', () => `${this.bayonetAvailable ? 'yes' : 'no'} / ${b.phase}`);
    f.number('drill progress', () => r3(b.progress));
    f.number(
      'fix s',
      () => b.tuning.fixSeconds,
      (v) => (b.tuning.fixSeconds = Math.max(0.1, v)),
      {
        min: 0.5,
        max: 8,
        step: 0.1,
      },
    );
    f.number(
      'remove s',
      () => b.tuning.removeSeconds,
      (v) => (b.tuning.removeSeconds = Math.max(0.1, v)),
      { min: 0.5, max: 8, step: 0.1 },
    );
    f.number(
      'thrust windup s',
      () => this.thrustTuning.windup,
      (v) => (this.thrustTuning.windup = Math.max(0.05, v)),
      {
        min: 0.1,
        max: 1,
        step: 0.05,
      },
    );
    f.number(
      'thrust reach m',
      () => this.thrustTuning.reach,
      (v) => (this.thrustTuning.reach = Math.max(0.5, v)),
      {
        min: 1,
        max: 3,
        step: 0.1,
      },
    );
    f.number('thrusts', () => this.thrusts);
    f.text('last refused', () => this.lastBayonetBlocked ?? '-');
    f.button('fix / remove (B)', () => this.press('bayonet'));
    f.button('put on at once', () => this.configure({ bayonet: true, bayonetFixed: true }));
    f.button('take off at once', () => this.configure({ bayonetFixed: false }));
  }

  private buildMeleePanel(f: DebugControls): void {
    const b = this.butt;
    const t = b.tuning;
    f.text('swing', () => {
      const v = this.meleeView();
      const st =
        v.phase === 'idle'
          ? v.ready
            ? 'ready'
            : `cooldown ${v.cooldown.toFixed(2)} s`
          : `${v.phase} ${Math.round(v.progress * 100)}%`;
      return `${st}, ${v.swings} swings / ${v.hits} hits`;
    });
    f.text('last hit', () => {
      const h = this.lastMeleeHit;
      return h ? `${h.npc} ${h.outcome} at ${h.distance.toFixed(2)} m` : '-';
    });
    f.text('last refused', () => this.lastMeleeBlocked ?? '-');
    f.text('broke off a reload', () => (this.cancelledReload ? 'yes' : 'no'));
    f.button('butt stroke', () => this.press('melee'));
    f.button('ready now (clear cooldown)', () => b.reset());
    f.number(
      'wind-up s',
      () => t.windup,
      (v) => (t.windup = v),
      { min: 0.05, max: 1, step: 0.05 },
    );
    f.number(
      'recover s',
      () => t.recover,
      (v) => (t.recover = v),
      { min: 0.05, max: 1.5, step: 0.05 },
    );
    f.number(
      'cooldown s',
      () => t.cooldown,
      (v) => (t.cooldown = v),
      { min: 0, max: 3, step: 0.05 },
    );
    f.number(
      'reach m',
      () => t.reach,
      (v) => (t.reach = v),
      { min: 0.5, max: 3, step: 0.05 },
    );
    f.number(
      'arc deg',
      () => t.arcDeg,
      (v) => (t.arcDeg = v),
      { min: 10, max: 90, step: 5 },
    );
  }

  private buildPanel(ui: DebugControls): void {
    const m = this.musket;
    ui.text('item', () => `${this.item.label} (${this.item.id})`);
    ui.text('state', () => {
      const st = m.stage ? `${m.stage} ${Math.round(m.reloadProgress * 100)}%` : m.phase;
      return `${st}, cock ${m.cock}, ${m.loaded ? 'loaded' : 'not loaded'}`;
    });
    ui.number('rounds', () => m.rounds);
    ui.text('fouling', () => {
      const p = m.misfireParts();
      return `${m.shotsSinceClean} shots since clean (+${Math.round(p.fouling * 100)}%)`;
    });
    ui.text('flint', () => {
      const life = m.tuning.flintLifeShots;
      return `${m.flintShots}/${life} strikes${m.flintShots >= life ? ' (worn +10%)' : ''}`;
    });
    ui.text('misfire', () => {
      const p = m.misfireParts();
      return `${(p.chance * 100).toFixed(1)}% = (${(p.base * 100).toFixed(0)} + ${(p.fouling * 100).toFixed(0)} + ${(p.flint * 100).toFixed(0)}) x ${p.weather.toFixed(2)}`;
    });
    ui.text(
      'cone now',
      () => `${(m.coneSigma() * 1000).toFixed(2)} mrad (aim ${m.aim.toFixed(2)})`,
    );
    ui.text('last shot', () => {
      const s = this.lastShot;
      if (!s) return '-';
      const res = s.result === 'flying' ? 'in flight' : s.result;
      const at = s.range !== null ? ` at ${s.range.toFixed(1)} m, ${s.seconds?.toFixed(2)} s` : '';
      const tgt = s.target ? ` ${s.target}` : '';
      const p = s.manHitChance !== null ? `, man ${(s.manHitChance * 100).toFixed(0)}%` : '';
      return `${s.sigmaMrad.toFixed(1)} mrad, ${res}${tgt}${at}${p}`;
    });
    ui.text('shots / hits / misfires', () => `${m.shots} / ${this.hits} / ${m.misfires}`);
    ui.text(
      'smoke',
      () => `${this.smoke.puffs.length} puffs, ${this.visuals?.smokeBlobs() ?? 0} blobs`,
    );
    ui.text('ball strikes (E-15)', () => String(this.visuals?.strikes?.() ?? 0));
    ui.text('powder damp (0 dry, 1 soaked)', () => this.musket.damp.toFixed(2));
    ui.text('locked (S-41)', () => (this.engine.controls.fireLocked ? 'yes' : 'no'));
    // E-21a: mission weapon locks (the `weaponLock` action), for trying the hold-fire cue.
    ui.text(
      'weapon lock (mission)',
      () =>
        `fire ${this.weaponLock.fire ? 'LOCKED' : 'free'}, reload ${this.weaponLock.reload ? 'LOCKED' : 'free'}` +
        ` | refused ${this.lockBlocks}${this.lastLockBlock ? ` (${this.lastLockBlock})` : ''}`,
    );
    ui.toggle(
      'armed (E-20: off = weaponless role)',
      () => this.armed,
      (v) => this.setArmed(v),
    );
    ui.button('toggle fire lock', () => this.setWeaponLock({ fire: !this.weaponLock.fire }));
    ui.button('toggle reload lock', () => this.setWeaponLock({ reload: !this.weaponLock.reload }));
    ui.button('fire', () => this.press('fire'));
    ui.button('reload', () => this.press('reload'));
    ui.button('butt stroke / thrust', () => this.press('melee'));
    ui.button('fix / remove bayonet', () => this.press('bayonet'));
    ui.button('tend lock', () => this.press('tend'));
    ui.button('refill 20 rounds', () => m.setRounds(m.rounds + 20));
    ui.button('clear smoke', () => this.smoke.clear());
    ui.button('smoke bank 15 m (perf)', () => this.smokeBank(this.smoke.tuning.maxPuffs, 15));
    // Checkpoint round trip without a mission (E-07b): capture now, put it back later.
    let saved: PlayerMusketSave | null = null;
    ui.button('capture state', () => (saved = this.capture()));
    ui.button('restore captured', () => {
      if (saved) this.restore(saved);
    });
    ui.text('captured', () =>
      saved
        ? `${saved.musket.rounds} rds, ${saved.musket.phase ?? 'idle'}${saved.musket.plan?.length ? ` stage ${(saved.musket.stageIndex ?? 0) + 1}/${saved.musket.plan.length}` : ''}`
        : '-',
    );

    this.buildMeleePanel(ui.folder('Butt stroke (E-19)'));
    this.buildBayonetPanel(ui.folder('Bayonet (E-24)'));
    this.buildSmokeLookPanel(ui.folder('Smoke look (render only)'));

    const env = ui.folder('Conditions');
    const weathers: Weather[] = ['clear', 'overcast', 'fog', 'rain', 'storm', 'snow'];
    for (const w of weathers) env.button(`weather ${w}`, () => this.setWeather(w));
    env.text('weather', () => m.context.weather);
    env.toggle(
      'windy',
      () => m.context.windy,
      (v) => (m.context.windy = v),
    );
    env.number(
      'strain (meter test)',
      () => this.strain.level,
      (v) => this.strain.setLevel(v),
      { min: 0, max: 1, step: 0.05 },
    );
    env.toggle(
      'covered lock',
      () => m.context.coveredLock,
      (v) => (m.context.coveredLock = v),
    );
    env.number(
      'wind x m/s',
      () => this.smoke.windX,
      (v) => (this.smoke.windX = v),
      { min: -5, max: 5, step: 0.1 },
    );
    env.number(
      'wind z m/s',
      () => this.smoke.windZ,
      (v) => (this.smoke.windZ = v),
      { min: -5, max: 5, step: 0.1 },
    );

    const tune = ui.folder('Tuning');
    const t = m.tuning;
    tune.number(
      'muzzle m/s',
      () => t.muzzleSpeed,
      (v) => (t.muzzleSpeed = v),
      { min: 250, max: 550, step: 5 },
    );
    tune.number(
      'aimed cone mrad',
      () => t.coneAimedMrad,
      (v) => (t.coneAimedMrad = v),
      { min: 1, max: 20, step: 0.5 },
    );
    tune.number(
      'hip x',
      () => t.coneHip,
      (v) => (t.coneHip = v),
      { min: 1, max: 5, step: 0.1 },
    );
    tune.number(
      'make ready s',
      () => t.makeReadySeconds,
      (v) => (t.makeReadySeconds = v),
      { min: 0.2, max: 2, step: 0.05 },
    );
    tune.number(
      'kick deg',
      () => t.kickPitchDeg,
      (v) => (t.kickPitchDeg = v),
      { min: 0, max: 10, step: 0.1 },
    );
    tune.number(
      'climb deg',
      () => t.climbPitchDeg,
      (v) => (t.climbPitchDeg = v),
      { min: 0, max: 5, step: 0.1 },
    );
  }
}

/** `musket.capture` / `musket.restore` payload (JSON-safe). */
export interface PlayerMusketSave {
  /** Firearm item id at capture (informational; the scene's item is kept). */
  item: string;
  musket: MusketSave;
  hits?: number;
  coneRng?: RngSnapshot;
  /** E-19: the butt stroke's swing and cooldown (older saves: none, ready). */
  butt?: ButtSave;
  /** E-24: the bayonet drill and whether the role carries one (older saves: none). */
  bayonet?: BayonetSave;
  bayonetFitted?: boolean;
  /** E-20 (older saves: armed). */
  armed?: boolean;
  /** Lock and powder covered (the `powderDry` action); older saves leave it as it is. */
  covered?: boolean;
}

/** `musket.set` / `__game.musket.set` patch. */
export interface MusketConfig {
  /** E-20: false = a weaponless role (see `PlayerMusket.setArmed`). */
  armed?: boolean;
  /** E-21b: firearm item id (`FIREARMS`); changes the piece's make and tuning. */
  item?: string;
  /** E-23: role outfit id (RoleDef.outfit); picks the first-person arms. */
  outfit?: string;
  rounds?: number;
  loaded?: boolean;
  weather?: Weather;
  windy?: boolean;
  coveredLock?: boolean;
  difficulty?: Difficulty;
  shotsSinceClean?: number;
  flintShots?: number;
  /** Same misfire base for every difficulty (tests: 0 or 1 to force an outcome). */
  misfireBase?: number;
  clearSmoke?: boolean;
  /** E-19: the butt stroke's swing and cooldown cleared. */
  meleeReady?: boolean;
  /** E-24: the role's loadout carries a bayonet (the mission host sets it from `loadout`). */
  bayonet?: boolean;
  /** E-24 (tests, debug): put the bayonet on or off at once, no drill. Needs one fitted. */
  bayonetFixed?: boolean;
}
