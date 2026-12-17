/**
 * NPC fire and wounds (E-11b), pure: no engine, renderer or physics (the ray caster for
 * walls and ground and the smoke field are injected).
 *
 * Every armed NPC carries a real `Musket` (weapons/musket.ts) with its troop's cycle, cone
 * and misfire rate (npc-combat-tuning.ts), stepped only while it is doing something. Its
 * drill: `ready` (loaded; looks for a mark every half second), `present` (the piece raised:
 * make ready, then level for DRILL.presentSeconds), `fire` (trigger pulled: lock time or a
 * hangfire), `reload` (the musket's own loading drill, misfire remedies included), `out`
 * (no cartridges), `thrust` (the bayonet in a charge), `butt` (E-19: a blow with the musket
 * butt) and `stagger` (E-19: reeling from a blow).
 *
 * E-19 butt stroke (ADR 0019, M13). Militia (few had bayonets) club with the butt when an
 * enemy is in contact (`militiaMelee`): weapons free, not broken, the cooldown run, checked
 * every MELEE_LOOK_EVERY steps per man. The blow breaks off a reload or make-ready (as an
 * interrupt does: progress kept), winds up for `npcWindup`, lands `npcHit` of the time if
 * the mark is still in reach, recovers, and the man goes back to his drill. A blow that lands
 * on an NPC (from a man or the player) puts him down `downChance` of the time (a tenth of
 * those die) and otherwise sets him reeling (`stagger`: stands, drill broken off, knocked
 * back); a man struck while reeling goes down. On the player it costs `playerDamage` health.
 * Every other troop is unchanged (regulars keep the bayonet of the charge).
 *
 * Who fires. Live fire needs mission alertness 3 (combat), or a sprung ambush. Fire at
 * will (line, advance, open order, column, retreat, skirmish, sprung ambush and sentries):
 * a loaded man with a mark inside his range presents after a short seeded hesitation. A
 * `volley-by-subdivision` unit fires its sub-divisions in turn, DRILL.volleyInterval
 * apart, each when its men are loaded (so a round takes the troop's cycle); its first round
 * is aimed, later ones scattered. Below combat alertness a volley order is a salute: one
 * rolling round fired high, no balls. A broken unit does not fire.
 *
 * The mark: among enemies (sides in `enemies`) inside range, one picked by a seeded hash
 * (fire spreads over everyone in reach), the first of up to three with a clear sight line (walls, ground and smoke:
 * the same `sightLine` the senses use). Shots fly real balls (projectiles.ts) from the
 * muzzle at the mark's chest through the musket's cone times FIRE_SPREAD, so a miss can
 * strike the man behind. A ball meets walls and ground (the injected caster, else the
 * ground height), NPC bodies (capsules; the dead and the down lie under the line of fire)
 * and the player.
 *
 * Wounds. An NPC hit dies one time in four (row 28) and is otherwise down, wounded; a
 * wounded man hit again dies; an essential actor is only ever wounded (ADR 0012 S-38).
 * The world turns these into `died` / `downed` events (losses and group strength reach the
 * mission through the NPC link). The player loses `playerBall x range scale x spread`
 * health per ball (row 29) and `playerBayonet` per thrust, gets it back after a quiet spell,
 * and dies at 0 (`playerDied`); on Story a fall at 0 is a knock-down instead.
 *
 * Smoke: each shot puffs into the shared smoke field (the player's, so the senses' sight
 * lines and the renderer see it), one puff per few metres of a firing line.
 */
import { Rng, type RngSnapshot } from '../../core/rng';
import type { Side, Weather } from '../../missions/schema';
import { BALL_TARGET_PARTS, type BallTarget } from '../weapons/ball-targets';
import { coneDirection, type Vec3Like } from '../weapons/ballistics';
import { Musket, type MusketEvent, type MusketInput, type MusketSave } from '../weapons/musket';
import { MUSKET_TUNING } from '../weapons/musket-tuning';
import { BAYONET_BLOW, SABRE_BLOW, type MeleeWeapon } from '../weapons/bayonet';
import { BUTT_TUNING, buttReach, type ButtReach } from '../weapons/butt-stroke';
import type { MeleeHit, MeleeOutcome } from '../weapons/player-musket';
import {
  ProjectileSystem,
  type BallSave,
  type RayCaster,
  type RayHit,
} from '../weapons/projectiles';
import {
  BODY,
  CHARGE,
  DRILL,
  FIRE_SPREAD,
  NEAR_MISS,
  DUCK,
  NPC_BALLS,
  RING,
  SABRE,
  TROOP,
  WOUND,
  enemies,
  militiaMelee,
  reloadScaleFor,
} from './npc-combat-tuning';
import { PlayerExposure } from './exposure';
import { FIRE_MODES } from './npc-tuning';
import { hash01, strHash, type NpcUnit } from './npc-tactics';
import { headingTo, type PlayerCues } from './perception';
import type { NpcAgent, NpcEvent } from './npc-world';

export type CombatDifficulty = 'story' | 'standard' | 'veteran';

/** NPC accuracy (ADR 0005 s11: x0.6 / 1.0 / 1.3) as a cone multiplier. */
const AI_CONE: Readonly<Record<CombatDifficulty, number>> = {
  story: 1 / 0.6,
  standard: 1,
  veteran: 1 / 1.3,
};

/** The smoke field as NPC fire needs it (weapons/smoke.ts fits). */
export interface SmokeLike {
  spawn(kind: 'muzzle' | 'pan', at: Vec3Like, dir?: Vec3Like | null): unknown;
  densityAt(q: Vec3Like): number;
}

/** What the combat reads from and does to the NPC world. */
export interface CombatHost {
  readonly agents: readonly NpcAgent[];
  readonly alertness: number;
  readonly weather: Weather;
  readonly playerSide: Side;
  unitOf(a: NpcAgent): NpcUnit | null;
  livingOf(group: string): readonly NpcAgent[];
  agentById(id: string): NpcAgent | undefined;
  groundAt(x: number, z: number): number;
  sightLine(ax: number, ay: number, az: number, bx: number, by: number, bz: number): number;
  noise(x: number, z: number): void;
  /** A ball or bayonet struck `a` (by 'player' or an NPC id); `fatal` forces the outcome. */
  hitAgent(a: NpcAgent, by: string, fatal?: boolean): void;
  /** E-19: nearest enemy of fighting side `side` within `max` (the player included). */
  nearestEnemy(
    side: Side,
    x: number,
    z: number,
    max: number,
  ): { id: string; x: number; z: number; d: number } | null;
  emit(e: NpcEvent): void;
  /**
   * E-21a: the man's hands are full: he is a member of a pair (a bearer, a helper, the
   * wounded man he helps or the body he carries) and never presents or fires.
   */
  handsFull(a: NpcAgent): boolean;
  /**
   * E-33: damage scale for the player at (x, z): RING.playerCover inside a friendly ring that
   * holds its circle, else 1. Optional so a test host can leave it out.
   */
  ringCover?(x: number, z: number): number;
  /** E-33: is the man a member of a ring that holds its circle (reload and morale bonus)? */
  ringHeld?(a: NpcAgent): boolean;
  /** E-33: some unit is a ring (false: the per-man ring check is skipped). */
  readonly hasRings?: boolean;
}

export interface NpcCombatOptions {
  /** Stream key (the mission id): every musket and the wound rolls derive from it. */
  key: string;
  smoke?: SmokeLike | null;
  /** Walls, buildings and terrain for balls; default the ground height only. */
  ballCast?: RayCaster | null;
}

/** Player wounds as a checkpoint stores them. */
export interface PlayerWoundSave {
  health: number;
  since: number;
  dead: boolean;
  downs: number;
}

/** `NpcSave.combat`. */
export interface NpcCombatSave {
  muskets: Record<string, MusketSave>;
  balls: { next: number; balls: BallSave[] };
  player: PlayerWoundSave;
  rng: RngSnapshot;
  shots: number;
  hits: number;
  /** E-19 (older saves: none). */
  buttSwings?: number;
  buttHits?: number;
}

export interface CombatStats {
  shots: number;
  hits: number;
  playerHits: number;
  balls: number;
  armed: number;
  /** E-19: NPC butt strokes begun, and blows landed by anyone (NPCs and the player). */
  buttSwings: number;
  sabreSwings: number;
  sabreHits: number;
  buttHits: number;
  /** E-15: enemy balls that passed close by the player. */
  nearMisses: number;
  /** E-20: times a man went down for a ball going by. */
  ducked: number;
}

/** A loaded man without a mark looks for one every this many steps (DRILL.acquireEvery). */
export const LOOK_EVERY = Math.max(1, Math.round(DRILL.acquireEvery * 60));

/** E-19: a militiaman checks for an enemy in contact every this many steps (0.1 s). */
export const MELEE_LOOK_EVERY = 6;

/** E-19: an NPC's blow at its mark is forgiving: the mark may have stepped a little. */
const NPC_BLOW: ButtReach = {
  reach: BUTT_TUNING.reach * 1.2,
  arcDeg: 70,
  height: BUTT_TUNING.height,
};

/** E-33: a rider's cut at his mark (the mark may have stepped aside a little). */
const NPC_SABRE: ButtReach = { reach: SABRE.reach, arcDeg: SABRE.arcDeg, height: SABRE.height };
/** E-33: a rider begins his cut this far from the mark (the horse closes the rest in the wind-up). */
const SABRE_SWING_AT = SABRE.reach + 2;

/** Agent handles in the ball caster: -1 the player, -(2 + index) an NPC. */
const PLAYER_HANDLE = -1;
/**
 * E-10b: extra targets (the player's horse) take handles from here down: target i, part k
 * is TARGET_HANDLE - i * BALL_TARGET_PARTS - k.
 */
const TARGET_HANDLE = -1_000_000;

const IDLE_INPUT: MusketInput = {
  fire: false,
  aim: false,
  reload: false,
  tend: false,
  interrupt: false,
};

export class NpcCombat {
  readonly muskets = new Map<string, Musket>();
  /** Each musket's cone stream (a fork of its lock stream, so its capture carries it). */
  private readonly cones = new Map<string, Rng>();
  readonly projectiles: ProjectileSystem;
  readonly player: PlayerWoundSave = {
    health: WOUND.playerHealth,
    since: 0,
    dead: false,
    downs: 0,
  };
  difficulty: CombatDifficulty = 'standard';
  /** Debug: the player takes no damage. */
  god = false;
  /** Debug: no NPC fires. */
  holdAll = false;
  /**
   * E-21b: per-group hold fire (the `holdFire` action): actor ids, group ids and `group#n`
   * member ids whose men never present or fire a musket. Saved in `NpcSave.holdFire`.
   */
  readonly held = new Set<string>();
  shots = 0;
  hits = 0;
  playerHits = 0;
  /** E-19: NPC butt strokes begun; blows landed (NPCs' and the player's). */
  buttSwings = 0;
  /** E-33: cuts begun and landed by mounted men. */
  sabreSwings = 0;
  sabreHits = 0;
  buttHits = 0;
  smoke: SmokeLike | null;
  /** E-10b: extra targets NPC balls can strike (the system passes its engine's live list). */
  targets: readonly BallTarget[] = [];
  private readonly rng: Rng;
  /** E-15: seconds since the last near miss the player was told of, and how many. */
  private sinceNearMiss = Number.POSITIVE_INFINITY;
  private nearMisses = 0;
  /** E-20: debug switch (and the balance comparison); men duck unless off. */
  duckOn = true;
  private ducked = 0;
  private readonly ballCast: RayCaster | null;
  private readonly input: MusketInput = { ...IDLE_INPUT };
  private readonly origin: Vec3Like = { x: 0, y: 0, z: 0 };
  private readonly aim: Vec3Like = { x: 0, y: 0, z: -1 };
  private readonly dir: Vec3Like = { x: 0, y: 0, z: -1 };
  /** E-11c: mission-flag modifiers on the player's exposure (polled by the NPC system). */
  readonly exposure = new PlayerExposure();
  /** E-11c: men whose last search found no mark (they retry on their look, not every step). */
  private readonly blind = new Set<string>();
  /** Recent puffs (x, z, age) so a line makes one puff per few metres. */
  private readonly puffs: Array<{ x: number; z: number; age: number }> = [];
  private cues: PlayerCues | null = null;
  private dt = 1 / 60;
  private readonly near: Array<{
    id: string;
    d: number;
    x: number;
    y: number;
    z: number;
    crouch: boolean;
  }> = [];

  constructor(
    private readonly host: CombatHost,
    private readonly options: NpcCombatOptions,
  ) {
    this.rng = new Rng(`npc-combat/${options.key}`);
    this.smoke = options.smoke ?? null;
    this.ballCast = options.ballCast ?? null;
    this.projectiles = new ProjectileSystem(
      (o, d, max) => this.cast(o, d, max),
      {
        ...MUSKET_TUNING,
        maxRange: NPC_BALLS.maxRange,
        maxFlightSeconds: NPC_BALLS.maxFlightSeconds,
      },
      NPC_BALLS.maxBalls,
    );
    this.projectiles.onFlight = (owner, origin, from, dir, length, hit) =>
      this.passing(owner, origin, from, dir, length, hit);
  }

  /**
   * E-20: a stretch of a ball's flight, fired by the side `by` (an NPC's or the player's):
   * the men it passes close by may duck.
   */
  ballBy(by: Side, origin: Vec3Like, from: Vec3Like, dir: Vec3Like, length: number): void {
    if (!this.duckOn) return;
    for (const a of this.host.agents) {
      const st = a.st;
      if (st.dead || st.down || st.yielded || a.mounted || (st.duckRest ?? 0) > 0) continue;
      const along = (st.x - from.x) * dir.x + (st.z - from.z) * dir.z;
      if (along < -DUCK.radius || along > length + DUCK.radius) continue;
      // His own side's balls go by all day; the other side's (and, for a bystander, any) count.
      if (!enemies(by, a.fights) && a.fights !== 'civilian' && a.fights !== 'neutral') continue;
      const headY = st.y + (st.crouch ? 0.9 : 1.55);
      const t = Math.max(
        0,
        Math.min(
          length,
          (st.x - from.x) * dir.x + (headY - from.y) * dir.y + (st.z - from.z) * dir.z,
        ),
      );
      const x = from.x + dir.x * t;
      const y = from.y + dir.y * t;
      const z = from.z + dir.z * t;
      if (Math.hypot(x - st.x, y - headY, z - st.z) > DUCK.radius) continue;
      if (Math.hypot(x - origin.x, y - origin.y, z - origin.z) < DUCK.minFlight) continue;
      if (!this.mayDuck(a)) continue;
      const nth = (st.ducks ?? 0) + 1;
      st.ducks = nth;
      st.duckRest = DUCK.rest;
      // Picked by the man and the count, so the fight's random streams are left alone.
      const seed = strHash(a.id);
      if (hash01(seed, nth * 31) >= DUCK.chance[a.troop]) continue;
      st.duck = DUCK.seconds + DUCK.jitter * hash01(seed, nth * 31 + 1);
      this.ducked++;
    }
  }

  /** E-20: not a man at grips, charging, running or with his hands full. */
  private mayDuck(a: NpcAgent): boolean {
    const d = a.st.drill;
    if (d === 'thrust' || d === 'butt' || d === 'sabre' || d === 'stagger') return false;
    if (a.mode === 'charge' || a.mode === 'flee' || a.mode === 'panic') return false;
    if (this.host.handsFull(a)) return false;
    return this.host.unitOf(a)?.st.morale !== 'broken';
  }

  /** E-15: an enemy ball's stretch of flight close by the player's head. */
  private passing(
    owner: string,
    origin: Vec3Like,
    from: Vec3Like,
    dir: Vec3Like,
    length: number,
    hit: RayHit | null,
  ): void {
    const by = this.host.agentById(owner);
    if (by) this.ballBy(by.fights, origin, from, dir, length);
    const p = this.cues;
    if (!p || !p.active || this.sinceNearMiss < NEAR_MISS.cooldown) return;
    if (hit?.handle === PLAYER_HANDLE) return;
    const headY = p.y + (p.seat ? 0.5 : p.crouched ? 0.9 : 1.55);
    const along = (p.x - from.x) * dir.x + (headY - from.y) * dir.y + (p.z - from.z) * dir.z;
    // Only at the closest approach: not while it is still coming, nor once it is by.
    if (along < 0 || (along > length && !hit)) return;
    const t = Math.max(0, Math.min(length, along));
    const x = from.x + dir.x * t;
    const y = from.y + dir.y * t;
    const z = from.z + dir.z * t;
    const distance = Math.hypot(x - p.x, y - headY, z - p.z);
    if (distance > NEAR_MISS.radius) return;
    if (Math.hypot(x - origin.x, y - origin.y, z - origin.z) < NEAR_MISS.minFlight) return;
    const shooter = this.host.agentById(owner);
    if (!shooter || !enemies(shooter.fights, this.host.playerSide)) return;
    this.sinceNearMiss = 0;
    this.nearMisses++;
    this.host.emit({ type: 'nearMiss', x, y, z, distance: Math.round(distance * 100) / 100 });
  }

  // -------------------------------------------------------------------------
  // Arming
  // -------------------------------------------------------------------------

  /** Gives an armed NPC its musket (once; a rebuilt world keeps none of the old ones). */
  arm(a: NpcAgent): void {
    if (!a.armed || !a.firearm || a.st.yielded || this.muskets.has(a.id)) return;
    const t = TROOP[a.troop];
    const scale = reloadScaleFor(t);
    const rng = new Rng(`npc/${this.options.key}/${a.id}`);
    const m = new Musket(rng, {
      rounds: a.firearm.defaultRounds,
      loaded: true,
      tuning: {
        coneAimedMrad: t.coneMrad,
        misfireBase: { story: t.misfire, standard: t.misfire, veteran: t.misfire },
        reloadScale: { story: scale, standard: scale, veteran: scale },
      },
    });
    m.context.weather = this.host.weather;
    this.muskets.set(a.id, m);
    this.cones.set(a.id, rng.fork('cone'));
  }

  /** Every musket goes (the world is rebuilt). */
  clear(): void {
    this.muskets.clear();
    this.cones.clear();
    this.projectiles.clear();
    this.puffs.length = 0;
    this.blind.clear();
  }

  // -------------------------------------------------------------------------
  // Step
  // -------------------------------------------------------------------------

  /**
   * One fixed step after movement. `p.active` false: nobody starts a new shot. `steps`
   * staggers the target checks (each man looks every LOOK_EVERY steps).
   */
  step(dt: number, p: PlayerCues, steps: number): void {
    this.cues = p;
    this.dt = dt;
    const h = this.host;
    const free = h.alertness >= 3;
    this.sinceNearMiss += dt;
    for (const a of h.agents) {
      const st = a.st;
      if (st.dead || st.down || st.yielded) continue;
      if ((st.duckRest ?? 0) > 0) st.duckRest = Math.max(0, st.duckRest! - dt);
      // E-21a: hands full (a bearer or a helper in a pair): the piece is slung, never presented.
      if (this.host.handsFull(a)) {
        this.sling(a);
        continue;
      }
      // E-19: the blow's cooldown, a man reeling, a blow in progress.
      if (st.melee > 0) st.melee = Math.max(0, st.melee - dt);
      if (st.drill === 'stagger') {
        st.drillT -= dt;
        if (st.drillT <= 0) st.drill = 'none';
        continue;
      }
      if (st.drill === 'butt') {
        this.stepButt(a, dt, p);
        continue;
      }
      if (st.drill === 'sabre') {
        this.stepSabre(a, dt, p);
        continue;
      }
      // E-20: down for a ball going by: the piece waits (a reload or a present resumes).
      if ((st.duck ?? 0) > 0) {
        st.duck = Math.max(0, st.duck! - dt);
        continue;
      }
      if (a.mounted && this.considerSabre(a, free, steps)) continue;
      if (a.mode === 'charge') this.stepBayonet(a, dt, p);
      const m = this.muskets.get(a.id);
      if (
        m &&
        a.troop === 'militia' &&
        (steps + a.index) % MELEE_LOOK_EVERY === 0 &&
        this.considerButt(a, m, free)
      )
        continue;
      if (m) {
        if (this.host.hasRings && a.group !== null) this.ringReload(a, m);
        this.stepDrill(a, m, dt, p, free, (steps + a.index) % LOOK_EVERY === 0);
      }
    }
    this.stepVolleys(dt, p, free);
    for (const hit of this.projectiles.step(dt))
      this.impact(hit.handle, hit.damage, hit.owner, hit.point);
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const q = this.puffs[i]!;
      q.age += dt;
      if (q.age > 1.2) this.puffs.splice(i, 1);
    }
    this.stepPlayer(dt);
  }

  stats(): CombatStats {
    return {
      shots: this.shots,
      hits: this.hits,
      playerHits: this.playerHits,
      balls: this.projectiles.active,
      armed: this.muskets.size,
      buttSwings: this.buttSwings,
      buttHits: this.buttHits,
      sabreSwings: this.sabreSwings,
      sabreHits: this.sabreHits,
      nearMisses: this.nearMisses,
      ducked: this.ducked,
    };
  }

  // -------------------------------------------------------------------------
  // Checkpoints
  // -------------------------------------------------------------------------

  capture(): NpcCombatSave {
    const muskets: Record<string, MusketSave> = {};
    for (const [id, m] of this.muskets) {
      // Untouched pieces restore as issued; only the ones used are stored.
      if (m.shots > 0 || m.misfires > 0 || m.phase !== 'idle' || !m.loaded || m.aim > 0)
        muskets[id] = m.capture();
    }
    return {
      muskets,
      balls: this.projectiles.capture(),
      player: { ...this.player },
      rng: this.rng.snapshot(),
      shots: this.shots,
      hits: this.hits,
      buttSwings: this.buttSwings,
      buttHits: this.buttHits,
    };
  }

  /** After the world has rebuilt and re-armed its agents. */
  restore(save: NpcCombatSave | undefined): void {
    this.projectiles.clear();
    this.puffs.length = 0;
    if (!save) {
      Object.assign(this.player, { health: WOUND.playerHealth, since: 0, dead: false, downs: 0 });
      return;
    }
    for (const [id, s] of Object.entries(save.muskets)) this.muskets.get(id)?.restore(s);
    this.projectiles.restore(save.balls);
    this.blind.clear();
    Object.assign(this.player, save.player);
    if (save.rng.key === this.rng.key) this.rng.restore(save.rng);
    this.shots = save.shots;
    this.hits = save.hits;
    this.buttSwings = save.buttSwings ?? 0;
    this.buttHits = save.buttHits ?? 0;
  }

  // -------------------------------------------------------------------------
  // The player's balls (a target layer on the player's musket)
  // -------------------------------------------------------------------------

  /** Ray test against NPC bodies only (negative handles), for the player's musket. */
  castBodies(o: Vec3Like, d: Vec3Like, max: number): RayHit | null {
    return this.bodies(o, d, max, false);
  }

  /** A player ball struck the body of handle `h`: wound it; returns the target id. */
  struckByPlayer(h: number): string | null {
    const a = this.host.agents[-h - 2];
    if (!a || a.st.dead || a.st.down || a.st.yielded) return null;
    this.host.hitAgent(a, 'player');
    return a.actor ?? a.group;
  }

  /**
   * E-19: the player's butt stroke from feet (x, y, z) facing `heading`: the nearest
   * standing enemy inside the blow takes it. Friends, neutrals and the fallen are never
   * struck (S-34: no blow at the helpless). Null when the blow meets nobody.
   */
  strikeByPlayer(
    x: number,
    y: number,
    z: number,
    heading: number,
    reach: ButtReach = BUTT_TUNING,
    weapon: MeleeWeapon = 'butt',
  ): MeleeHit | null {
    const h = this.host;
    let best: NpcAgent | null = null;
    let bd = Infinity;
    for (const a of h.agents) {
      const st = a.st;
      if (
        st.dead ||
        st.down ||
        st.yielded ||
        (a.mounted && weapon !== 'sabre') ||
        !enemies(h.playerSide, a.fights)
      )
        continue;
      if (Math.abs(st.x - x) > 4 || Math.abs(st.z - z) > 4) continue;
      const d = buttReach(x, y, z, heading, st.x, st.y, st.z, reach);
      if (d >= 0 && d < bd) {
        bd = d;
        best = a;
      }
    }
    if (!best) return null;
    const outcome = this.buttBlow(best, 'player', x, z, weapon);
    return {
      target: best.actor ?? best.group ?? best.id,
      npc: best.id,
      outcome,
      distance: Math.round(bd * 1000) / 1000,
    };
  }

  /**
   * E-19: a butt blow lands on `b` (by 'player' or an NPC id, struck from (fx, fz)). Down
   * `downChance` of the time (a tenth of those killed, through `hitAgent`, so the death
   * counts as a ball's), or always when he is already reeling; else he reels.
   */
  buttBlow(
    b: NpcAgent,
    by: string,
    fx: number,
    fz: number,
    weapon: MeleeWeapon = 'butt',
  ): MeleeOutcome {
    this.buttHits++;
    const st = b.st;
    // E-24: a thrust with the player's bayonet puts a man down more often than a club does.
    const blow =
      weapon === 'bayonet' ? BAYONET_BLOW : weapon === 'sabre' ? SABRE_BLOW : BUTT_TUNING;
    if (st.drill === 'stagger' || this.rng.next() < blow.downChance) {
      const fatal = this.rng.next() < blow.fatalShare;
      this.host.hitAgent(b, by, fatal);
      return st.dead ? 'dead' : st.down ? 'down' : 'wounded';
    }
    this.breakOff(b);
    st.drill = 'stagger';
    st.drillT = BUTT_TUNING.stagger;
    st.target = null;
    st.volley = 0;
    // Knocked back, away from the blow.
    const dx = st.x - fx;
    const dz = st.z - fz;
    const d = Math.hypot(dx, dz);
    if (d > 1e-3) {
      st.x += (dx / d) * BUTT_TUNING.knockback;
      st.z += (dz / d) * BUTT_TUNING.knockback;
      st.y = this.host.groundAt(st.x, st.z);
    }
    return 'stagger';
  }

  /**
   * E-19 debug: `a` swings the butt now at his nearest enemy inside the contact distance (or
   * at the air), whatever his troop, cooldown or the alertness. False when he cannot (down,
   * mid-blow, reeling, or his piece is going off).
   */
  forceButt(a: NpcAgent): boolean {
    const st = a.st;
    const m = this.muskets.get(a.id);
    if (st.dead || st.down || st.drill === 'butt' || st.drill === 'stagger') return false;
    if (m && (m.phase === 'lock' || m.phase === 'hangfire')) return false;
    const foe = this.host.nearestEnemy(a.fights, st.x, st.z, BUTT_TUNING.contact);
    this.startButt(a, foe ? foe.id : null);
    return true;
  }

  // -------------------------------------------------------------------------
  // Internals
  // -------------------------------------------------------------------------

  /** E-19: breaks off a man's reload or make-ready (durable progress kept). */
  private breakOff(a: NpcAgent): void {
    const m = this.muskets.get(a.id);
    if (!m || (m.phase !== 'reload' && m.phase !== 'make-ready')) return;
    this.input.fire = this.input.aim = this.input.reload = this.input.tend = false;
    this.input.interrupt = true;
    m.step(this.input, 0);
    this.input.interrupt = false;
  }

  /** E-19: a militiaman with an enemy in contact starts a blow; true when he did. */
  private considerButt(a: NpcAgent, m: Musket, free: boolean): boolean {
    const st = a.st;
    if (st.melee > 0 || m.phase === 'lock' || m.phase === 'hangfire') return false;
    const unit = this.host.unitOf(a);
    if (unit?.st.morale === 'broken' || !this.weaponsFree(unit, free)) return false;
    // A unit with no enemy anywhere near needs no search (its threat is refreshed on look).
    if (unit && unit.st.threatD > BUTT_TUNING.contact + 30) return false;
    const foe = this.host.nearestEnemy(a.fights, st.x, st.z, BUTT_TUNING.contact);
    if (!foe || militiaMelee(a.troop, st.drill, foe.d) !== 'strike') return false;
    this.startButt(a, foe.id);
    return true;
  }

  /** E-19: the blow begins (a reload or make-ready broken off), aimed at `target`. */
  private startButt(a: NpcAgent, target: string | null): void {
    const st = a.st;
    this.breakOff(a);
    st.drill = 'butt';
    st.drillT = BUTT_TUNING.npcWindup + BUTT_TUNING.recover;
    st.target = target;
    st.volley = 0;
    this.buttSwings++;
  }

  /** E-19: a blow in progress: it lands at the end of the wind-up, then the man recovers. */
  private stepButt(a: NpcAgent, dt: number, p: PlayerCues): void {
    const st = a.st;
    st.drillT -= dt;
    if (st.drillT <= BUTT_TUNING.recover && st.volley !== 9) {
      st.volley = 9;
      this.buttLands(a, p);
    }
    if (st.drillT <= 0) {
      st.volley = 0;
      st.melee = BUTT_TUNING.cooldown;
      st.target = null;
      // Back to his piece: ready, loading or out, as it stands.
      st.drill = 'none';
    }
  }

  private buttLands(a: NpcAgent, p: PlayerCues): void {
    const st = a.st;
    const id = st.target;
    if (id === null) return;
    if (id === 'player') {
      if (!p.active) return;
      if (buttReach(st.x, st.y, st.z, st.heading, p.x, p.y, p.z, NPC_BLOW) < 0) return;
      if (this.rng.next() >= BUTT_TUNING.npcHit) return;
      this.woundPlayer(BUTT_TUNING.playerDamage, a.id, st.x, st.z);
      return;
    }
    const b = this.host.agentById(id);
    if (!b || b.st.dead || b.st.down || b.st.yielded) return;
    if (buttReach(st.x, st.y, st.z, st.heading, b.st.x, b.st.y, b.st.z, NPC_BLOW) < 0) return;
    if (this.rng.next() >= BUTT_TUNING.npcHit) return;
    this.buttBlow(b, a.id, st.x, st.z);
  }

  /**
   * E-33: a mounted man on a ride or charge order with a foe near begins a cut. Never in a
   * broken unit, never below combat alertness, never with hands full. True when he began one.
   */
  private considerSabre(a: NpcAgent, free: boolean, steps: number): boolean {
    const st = a.st;
    if (!free || st.melee > 0 || (a.mode !== 'ride' && a.mode !== 'charge')) return false;
    if ((steps + a.index) % MELEE_LOOK_EVERY !== 0) return false;
    if (this.host.unitOf(a)?.st.morale === 'broken') return false;
    const foe = this.host.nearestEnemy(a.fights, st.x, st.z, SABRE_SWING_AT);
    if (!foe) return false;
    this.breakOff(a);
    st.drill = 'sabre';
    st.drillT = SABRE.windup + SABRE.recover;
    st.target = foe.id;
    st.volley = 0;
    this.sabreSwings++;
    return true;
  }

  /** E-33: a cut in progress: it lands at the end of the wind-up, the horse carries on. */
  private stepSabre(a: NpcAgent, dt: number, p: PlayerCues): void {
    const st = a.st;
    st.drillT -= dt;
    if (st.drillT <= SABRE.recover && st.volley !== 9) {
      st.volley = 9;
      this.sabreLands(a, p);
    }
    if (st.drillT <= 0) {
      st.volley = 0;
      st.melee = SABRE.cooldown;
      st.target = null;
      st.drill = 'none';
    }
  }

  private sabreLands(a: NpcAgent, p: PlayerCues): void {
    const st = a.st;
    const id = st.target;
    if (id === null) return;
    if (id === 'player') {
      if (!p.active) return;
      if (buttReach(st.x, st.y, st.z, st.heading, p.x, p.y, p.z, NPC_SABRE) < 0) return;
      if (this.rng.next() >= SABRE.hit) return;
      this.sabreHits++;
      this.woundPlayer(SABRE.playerDamage, a.id, st.x, st.z);
      return;
    }
    const b = this.host.agentById(id);
    if (!b || b.st.dead || b.st.down || b.st.yielded) return;
    if (buttReach(st.x, st.y, st.z, st.heading, b.st.x, b.st.y, b.st.z, NPC_SABRE) < 0) return;
    if (this.rng.next() >= SABRE.hit) return;
    this.sabreHits++;
    this.buttBlow(b, a.id, st.x, st.z, 'sabre');
  }

  /** E-33: a man of a ring that holds its circle loads a little quicker (a partner covers). */
  private ringReload(a: NpcAgent, m: Musket): void {
    const unit = this.host.unitOf(a);
    if (!unit || unit.def.formation !== 'ring') return;
    const base = reloadScaleFor(TROOP[a.troop]);
    const s = this.host.ringHeld?.(a) ? base * RING.reload : base;
    const rs = m.tuning.reloadScale;
    if (rs.standard !== s) rs.story = rs.standard = rs.veteran = s;
  }

  /**
   * E-21a: a man whose hands are full (a bearer or helper in a pair) lowers a piece he was
   * presenting and drops his mark; a reload under way waits (his piece is not stepped).
   */
  private sling(a: NpcAgent): void {
    const st = a.st;
    if (st.drill === 'present' || st.drill === 'fire' || st.drill === 'thrust') {
      st.drill = 'ready';
      st.volley = 0;
    }
    st.target = null;
  }

  /** E-21b: is `a` (or his group, or his actor id) held from firing? */
  isHeld(a: NpcAgent): boolean {
    const h = this.held;
    if (h.size === 0) return false;
    return (
      h.has(a.id) || (a.group !== null && h.has(a.group)) || (a.actor !== null && h.has(a.actor))
    );
  }

  private weaponsFree(
    unit: NpcUnit | null,
    free: boolean,
    shooter: NpcAgent | null = null,
  ): boolean {
    if (this.holdAll) return false;
    if (shooter !== null && this.isHeld(shooter)) return false;
    if (unit?.st.phase === 'sprung') return true;
    return free;
  }

  private stepDrill(
    a: NpcAgent,
    m: Musket,
    dt: number,
    p: PlayerCues,
    free: boolean,
    look: boolean,
  ): void {
    const st = a.st;
    const inp = this.input;
    Object.assign(inp, IDLE_INPUT);
    const unit = this.host.unitOf(a);
    m.context.weather = this.host.weather;
    m.context.crouched = st.crouch;
    m.context.speed = Math.hypot(st.x - a.px, st.z - a.pz) / Math.max(1e-6, dt);
    switch (st.drill) {
      case 'none':
      case 'ready': {
        // A fresh man waits his own moment too, so a line never fires as one at will.
        if (st.drill === 'none') st.hes = DRILL.hesitateMax * hash01(strHash(a.id), 7);
        st.drill = m.loaded ? 'ready' : 'reload';
        if (st.drill === 'reload') break;
        if (!p.active || unit?.st.morale === 'broken') {
          st.target = null;
          break;
        }
        // Volley units fire by sub-division (stepVolleys) unless wavering.
        const volley = a.mode === 'volley' && unit !== null && unit.st.morale === 'steady';
        const atWill =
          (FIRE_MODES.has(a.mode) || (a.mode === 'volley' && !volley)) &&
          this.weaponsFree(unit, free, a) &&
          !(a.mode === 'ambush' && unit?.st.phase !== 'sprung');
        if (volley || !atWill) break;
        st.hes = Math.max(0, st.hes - dt);
        // E-11c: a man who found no mark (every line blocked, a smoke bank in the way) waits for
        // his next look instead of scanning the field every step.
        if (look || (st.target === null && !this.blind.has(a.id))) {
          if (!this.validTarget(a, st.target, p)) {
            st.target = this.acquire(a, p);
            if (st.target === null) this.blind.add(a.id);
            else this.blind.delete(a.id);
          }
        }
        if (st.target !== null && st.hes <= 0) this.present(a, 0);
        break;
      }
      case 'present': {
        // E-21b: a hold fire given while he levels the piece lowers it (salute included).
        if (this.held.size > 0 && this.isHeld(a)) {
          st.drill = 'ready';
          st.volley = 0;
          st.target = null;
          break;
        }
        inp.aim = true;
        st.drillT -= dt;
        if (st.volley !== 3 && st.target !== null && !this.validTarget(a, st.target, p, false)) {
          // The mark fell or went out of sight: look for another, else lower.
          st.target = this.acquire(a, p);
          if (st.target === null) {
            st.drill = 'ready';
            st.volley = 0;
            break;
          }
        }
        const late = st.drillT < -DRILL.volleyWaitMax;
        if (st.drillT <= 0 && (m.cock === 'full' || late)) {
          if (m.cock === 'full') {
            inp.fire = true;
            st.drill = 'fire';
            m.context.inSmoke = this.smoke !== null && this.smoke.densityAt(this.muzzle(a)) > 0.35;
          } else st.drill = 'ready';
        }
        break;
      }
      case 'fire':
        if (m.phase === 'idle') st.drill = m.loaded ? 'ready' : 'reload';
        break;
      case 'reload':
        if (m.phase === 'idle') {
          if (m.loaded) {
            st.drill = 'ready';
            st.hes = DRILL.hesitateMax * hash01(strHash(a.id), st.shots + 17);
          } else if (m.rounds <= 0 && !m.charged) st.drill = 'out';
          else inp.reload = true;
        }
        break;
      default:
        break;
    }
    if (m.phase === 'idle' && !inp.aim && !inp.fire && !inp.reload && m.aim === 0) return;
    for (const ev of m.step(inp, dt)) this.onMusket(a, m, ev);
  }

  private present(a: NpcAgent, volley: 0 | 1 | 2 | 3): void {
    a.st.drill = 'present';
    a.st.drillT = DRILL.presentSeconds;
    a.st.volley = volley;
  }

  private onMusket(a: NpcAgent, m: Musket, ev: MusketEvent): void {
    if (ev.type === 'shot') this.shoot(a, m, ev.sigmaRad);
    else if (ev.type === 'misfire' && ev.kind !== 'hangfire') a.st.drill = 'reload';
    const what =
      ev.type === 'stage' ? ev.stage : ev.type === 'cocked' || ev.type === 'misfire' ? ev.type : '';
    if (what)
      this.host.emit({
        type: 'handling',
        npc: a.id,
        what: ev.type === 'misfire' ? `misfire:${ev.kind}` : what,
        x: a.st.x,
        y: a.st.y + 1.3,
        z: a.st.z,
      });
  }

  private muzzle(a: NpcAgent): Vec3Like {
    const st = a.st;
    const o = this.origin;
    o.x = st.x + Math.sin(st.heading) * BODY.muzzleForward;
    o.z = st.z - Math.cos(st.heading) * BODY.muzzleForward;
    o.y = st.y + (st.crouch ? BODY.muzzleUpCrouched : BODY.muzzleUp) + (a.mounted ? 1.1 : 0);
    return o;
  }

  private shoot(a: NpcAgent, m: Musket, sigmaRad: number): void {
    const st = a.st;
    const o = this.muzzle(a);
    const salute = st.volley === 3;
    const t = salute ? null : this.markPoint(st.target);
    const aim = this.aim;
    if (t) {
      const dx = t.x - o.x;
      const dy = t.y - o.y;
      const dz = t.z - o.z;
      const l = Math.hypot(dx, dy, dz) || 1;
      aim.x = dx / l;
      aim.y = dy / l;
      aim.z = dz / l;
    } else {
      const up = ((salute ? DRILL.saluteDeg : 0) * Math.PI) / 180;
      aim.x = Math.sin(st.heading) * Math.cos(up);
      aim.y = Math.sin(up);
      aim.z = -Math.cos(st.heading) * Math.cos(up);
    }
    st.shots++;
    this.shots++;
    if (!salute) {
      const unit = this.host.unitOf(a);
      let spread =
        st.volley === 1
          ? FIRE_SPREAD.aimed
          : st.volley === 2
            ? FIRE_SPREAD.volley
            : FIRE_SPREAD.atWill;
      if (unit && unit.st.morale === 'wavering') spread *= FIRE_SPREAD.wavering;
      if (a.mode === 'ambush' && st.crouch) spread *= FIRE_SPREAD.rest;
      const moving = this.markSpeed(st.target) > 0.5;
      if (moving) spread *= FIRE_SPREAD.movingMark;
      if (st.target === 'player') {
        // E-11c: the player's choices (a wall, the open meadow, a run) as mission flags.
        spread *= this.exposure.spread;
        if (this.exposure.running && !moving) spread *= FIRE_SPREAD.movingMark;
      }
      const sigma = sigmaRad * spread * AI_CONE[this.difficulty];
      coneDirection(this.cones.get(a.id)!, aim, sigma, this.dir);
      this.projectiles.fire(o, this.dir, m.tuning.muzzleSpeed, a.id);
    }
    // One puff per few metres of a firing line (the smoke budget is shared with the player).
    if (this.smoke && !this.puffs.some((q) => Math.hypot(q.x - o.x, q.z - o.z) < 3)) {
      this.smoke.spawn('muzzle', o, aim);
      this.puffs.push({ x: o.x, z: o.z, age: 0 });
    }
    this.host.noise(st.x, st.z);
    this.host.emit({
      type: 'fired',
      npc: a.id,
      by: a.by,
      x: o.x,
      y: o.y,
      z: o.z,
      volley: st.volley === 1 || st.volley === 2,
      salute,
    });
    st.volley = 0;
    if (a.mode === 'skirmish' && hash01(strHash(a.id), st.shots) < 0.35) {
      st.spot = false;
      st.visits++;
    }
  }

  /** Chest of a mark ('player' or an NPC id), null when gone. */
  private markPoint(id: string | null): Vec3Like | null {
    if (id === null) return null;
    if (id === 'player') {
      const p = this.cues;
      if (!p) return null;
      if (p.seat) return { x: p.x, y: p.y + 0.4, z: p.z };
      return { x: p.x, y: p.y + (p.crouched ? BODY.chestCrouched : BODY.chest), z: p.z };
    }
    const b = this.host.agentById(id);
    if (!b || b.st.dead || b.st.down || b.st.yielded) return null;
    return {
      x: b.st.x,
      y: b.st.y + (b.st.crouch ? BODY.chestCrouched : BODY.chest) + (b.mounted ? 1.1 : 0),
      z: b.st.z,
    };
  }

  /** Ground speed of a mark, m/s (this step's motion). */
  private markSpeed(id: string | null): number {
    if (id === null) return 0;
    if (id === 'player') return this.cues?.speed ?? 0;
    const b = this.host.agentById(id);
    return b ? Math.hypot(b.st.x - b.px, b.st.z - b.pz) / this.dt : 0;
  }

  private rangeOf(a: NpcAgent): number {
    return Math.min(a.fireRange, TROOP[a.troop].maxRange);
  }

  /** Is the mark still a fair one (alive, an enemy, inside range; sight when `sight`)? */
  private validTarget(a: NpcAgent, id: string | null, p: PlayerCues, sight = true): boolean {
    if (id === null) return false;
    const t = this.markPoint(id);
    if (!t) return false;
    if (id === 'player' && (!p.active || !enemies(a.fights, this.host.playerSide))) return false;
    const d = Math.hypot(t.x - a.st.x, t.z - a.st.z);
    if (d > this.rangeOf(a)) return false;
    if (!sight) return true;
    const eye = a.st.y + (a.st.crouch ? BODY.muzzleUpCrouched : BODY.muzzleUp);
    return this.host.sightLine(a.st.x, eye, a.st.z, t.x, t.y, t.z) >= 0.5;
  }

  /** Picks a mark: one of the nearest enemies in range with a clear line, or null. */
  private acquire(a: NpcAgent, p: PlayerCues): string | null {
    const h = this.host;
    const st = a.st;
    const range = this.rangeOf(a);
    const near = this.near;
    near.length = 0;
    if (p.active && enemies(a.fights, h.playerSide)) {
      const d = Math.hypot(p.x - st.x, p.z - st.z);
      if (d <= range) near.push({ id: 'player', d, x: p.x, y: p.y, z: p.z, crouch: p.crouched });
    }
    for (const b of h.agents) {
      if (b.st.dead || b.st.down || b.st.yielded || !enemies(a.fights, b.fights)) continue;
      const dx = b.st.x - st.x;
      const dz = b.st.z - st.z;
      if (Math.abs(dx) > range || Math.abs(dz) > range) continue;
      const d = Math.hypot(dx, dz);
      if (d <= range)
        near.push({ id: b.id, d, x: b.st.x, y: b.st.y, z: b.st.z, crouch: b.st.crouch });
    }
    if (near.length === 0) return null;
    const n = near.length;
    const start = Math.floor(hash01(strHash(a.id), st.shots * 3 + h.agents.length) * n);
    const eye = st.y + (st.crouch ? BODY.muzzleUpCrouched : BODY.muzzleUp);
    for (let k = 0; k < Math.min(n, DRILL.sightTries); k++) {
      const c = near[(start + k) % n]!;
      const cy = c.y + (c.crouch ? BODY.chestCrouched : BODY.chest);
      if (h.sightLine(st.x, eye, st.z, c.x, cy, c.z) >= 0.5) return c.id;
    }
    return null;
  }

  /** Rolling fire for each steady `volley-by-subdivision` unit (and salutes). */
  private stepVolleys(dt: number, p: PlayerCues, free: boolean): void {
    const seen = new Set<string>();
    for (const a of this.host.agents) {
      if (a.mode !== 'volley' || a.group === null || seen.has(a.group)) continue;
      seen.add(a.group);
      const unit = this.host.unitOf(a);
      if (!unit || unit.st.morale !== 'steady' || !p.active || this.holdAll) continue;
      const u = unit.st;
      const live = free;
      // A salute is fired once; combat alertness afterwards turns the volleys live.
      if (live && u.salute !== 0) u.salute = 0;
      if (u.salute === 2) continue;
      if (!live && u.salute === 0) u.salute = 1;
      u.subWait -= dt;
      if (u.subWait > 0) continue;
      const men = this.host
        .livingOf(unit.id)
        .filter((m) => this.muskets.has(m.id) && !this.host.handsFull(m) && !this.isHeld(m));
      if (men.length === 0) continue;
      const size = Math.min(DRILL.subMax, Math.max(DRILL.subMin, Math.round(men.length / 3)));
      const subs = Math.max(1, Math.ceil(men.length / size));
      if (u.sub >= subs) u.sub = 0;
      const sub = men.slice(u.sub * size, u.sub * size + size);
      const loaded = sub.filter((m) => {
        const mk = this.muskets.get(m.id)!;
        return (
          mk.loaded && mk.phase === 'idle' && (m.st.drill === 'ready' || m.st.drill === 'none')
        );
      });
      const busy = sub.some(
        (m) => m.st.drill === 'reload' || m.st.drill === 'present' || m.st.drill === 'fire',
      );
      if (loaded.length === 0) {
        // Wait for the sub-division to load; one with no rounds left is passed over.
        if (busy) continue;
        u.sub = (u.sub + 1) % subs;
        continue;
      }
      let any = false;
      for (const m of loaded) {
        if (live) {
          m.st.target = this.acquire(m, p);
          if (m.st.target === null) continue;
          this.present(m, u.round === 0 ? 1 : 2);
        } else {
          m.st.target = null;
          this.present(m, 3);
        }
        any = true;
      }
      if (!any) continue;
      u.subWait = DRILL.volleyInterval;
      u.sub++;
      if (u.sub >= subs) {
        u.sub = 0;
        u.round++;
        if (u.salute === 1) u.salute = 2;
      }
    }
  }

  /** A charging man inside reach of an enemy thrusts; a thrust lands or misses. */
  private stepBayonet(a: NpcAgent, dt: number, p: PlayerCues): void {
    const st = a.st;
    const unit = this.host.unitOf(a);
    if (unit && unit.st.phase !== 'charge') return;
    if (st.drill === 'thrust') {
      st.drillT -= dt;
      if (st.drillT <= CHARGE.recover && st.volley !== 9) {
        // The thrust lands at the end of its 0.8 s.
        st.volley = 9;
        this.thrustLands(a, p);
      }
      if (st.drillT <= 0) {
        st.drill = 'ready';
        st.volley = 0;
      }
      return;
    }
    if (st.drill === 'present' || st.drill === 'fire') return;
    const t = this.markPoint(st.target);
    if (!t || st.target === null) return;
    if (Math.hypot(t.x - st.x, t.z - st.z) <= CHARGE.reach) {
      st.drill = 'thrust';
      st.drillT = CHARGE.thrust + CHARGE.recover;
      st.volley = 0;
    }
  }

  private thrustLands(a: NpcAgent, p: PlayerCues): void {
    const id = a.st.target;
    const t = this.markPoint(id);
    if (!t || id === null || Math.hypot(t.x - a.st.x, t.z - a.st.z) > CHARGE.reach * 1.2) return;
    if (this.rng.next() >= CHARGE.thrustHit) return;
    if (id === 'player') {
      if (p.active) this.woundPlayer(WOUND.playerBayonet, a.id, a.st.x, a.st.z);
      return;
    }
    const b = this.host.agentById(id);
    if (b) this.host.hitAgent(b, a.id);
  }

  /** A ball struck something: the player, an NPC, or the world. */
  private impact(handle: number, damage: number, owner: string, point: Vec3Like): void {
    if (handle <= TARGET_HANDLE) {
      const k = TARGET_HANDLE - handle;
      const t = this.targets[Math.floor(k / BALL_TARGET_PARTS)];
      t?.struck(k % BALL_TARGET_PARTS, { owner, point, damage });
      return;
    }
    if (handle === PLAYER_HANDLE) {
      const p = this.cues;
      if (!p || !p.active) return;
      const f =
        WOUND.playerSpreadMin + (WOUND.playerSpreadMax - WOUND.playerSpreadMin) * this.rng.next();
      this.woundPlayer(WOUND.playerBall * damage * f, owner, point.x, point.z);
      return;
    }
    if (handle <= -2) {
      const a = this.host.agents[-handle - 2];
      if (!a || a.st.dead || a.st.down || a.st.yielded) return;
      this.hits++;
      this.host.hitAgent(a, owner);
      return;
    }
    // E-15: ground, wall or timber: the view throws up dirt where it struck.
    if (handle >= 0) this.host.emit({ type: 'strike', x: point.x, y: point.y, z: point.z });
  }

  /** Roll for an NPC hit: true = the wound kills (row 28). */
  rollFatal(): boolean {
    return this.rng.next() < WOUND.fatalShare;
  }

  private woundPlayer(damage: number, by: string, x: number, z: number): void {
    const pl = this.player;
    if (pl.dead) return;
    this.playerHits++;
    const at = this.cues;
    const cover = at ? (this.host.ringCover?.(at.x, at.z) ?? 1) : 1;
    const dmg = this.god ? 0 : Math.round(damage * cover * 10) / 10;
    pl.health = Math.max(0, pl.health - dmg);
    pl.since = 0;
    this.host.emit({ type: 'playerHit', damage: dmg, health: pl.health, by, x, z });
    if (pl.health > 0) return;
    if (this.difficulty === 'story') {
      // Story: a knock-down and recovery instead of a death (M12 section 7.5).
      pl.downs++;
      pl.health = 30;
      this.host.emit({ type: 'playerDown' });
      return;
    }
    pl.dead = true;
    this.host.emit({ type: 'playerDied' });
  }

  private stepPlayer(dt: number): void {
    const pl = this.player;
    if (pl.dead) return;
    pl.since += dt;
    if (pl.since >= WOUND.regenDelay && pl.health < WOUND.playerHealth)
      pl.health = Math.min(WOUND.playerHealth, pl.health + WOUND.regenRate * dt);
  }

  /** NPC balls: walls and ground, then bodies, the player and extra targets; the nearest wins. */
  private cast(o: Vec3Like, d: Vec3Like, max: number): RayHit | null {
    let best: RayHit | null = null;
    if (this.ballCast) best = this.ballCast(o, d, max);
    else {
      const ex = o.x + d.x * max;
      const ey = o.y + d.y * max;
      const ez = o.z + d.z * max;
      const g = this.host.groundAt(ex, ez);
      if (ey <= g) {
        // Into the ground this chord: where the line crosses the ground height.
        const g0 = this.host.groundAt(o.x, o.z);
        const h0 = o.y - g0;
        const h1 = ey - g;
        const f = h0 > 0 ? h0 / Math.max(1e-6, h0 - h1) : 0;
        best = { distance: Math.max(0, Math.min(max, max * f)), handle: 0 };
      }
    }
    const lim = best ? best.distance : max;
    const b = this.bodies(o, d, lim, true);
    if (b && (!best || b.distance < best.distance)) best = b;
    const targets = this.targets;
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i]!.cast(o, d, best ? best.distance : max);
      if (t && (!best || t.distance < best.distance))
        best = { distance: t.distance, handle: TARGET_HANDLE - i * BALL_TARGET_PARTS - t.part };
    }
    return best;
  }

  /** Nearest body (NPC capsules, and the player when `player`) along the chord. */
  private bodies(o: Vec3Like, d: Vec3Like, max: number, player: boolean): RayHit | null {
    let best: RayHit | null = null;
    let lim = max;
    const ex = o.x + d.x * max;
    const ez = o.z + d.z * max;
    const minX = Math.min(o.x, ex) - BODY.radius;
    const maxX = Math.max(o.x, ex) + BODY.radius;
    const minZ = Math.min(o.z, ez) - BODY.radius;
    const maxZ = Math.max(o.z, ez) + BODY.radius;
    const agents = this.host.agents;
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i]!;
      const st = a.st;
      if (
        st.dead ||
        st.down ||
        st.yielded ||
        st.x < minX ||
        st.x > maxX ||
        st.z < minZ ||
        st.z > maxZ
      )
        continue;
      const base = st.y + (a.mounted ? 1.1 : 0);
      const t = capsuleHit(
        o,
        d,
        lim,
        st.x,
        st.z,
        base,
        base + (st.crouch ? BODY.crouched : BODY.height),
      );
      if (t !== null) {
        lim = t;
        best = { distance: t, handle: -2 - i };
      }
    }
    const p = this.cues;
    if (player && p && p.active) {
      const base = p.seat ? p.y - 0.3 : p.y;
      const top = p.seat ? p.y + 0.9 : p.y + (p.crouched ? BODY.crouched : BODY.height);
      const t = capsuleHit(o, d, lim, p.x, p.z, base, top);
      if (t !== null) best = { distance: t, handle: PLAYER_HANDLE };
    }
    return best;
  }
}

/**
 * Where a ray from `o` along unit `d` enters a vertical cylinder of BODY.radius at (cx, cz)
 * between heights y0 and y1, within `max`; null if it misses.
 */
export function capsuleHit(
  o: Vec3Like,
  d: Vec3Like,
  max: number,
  cx: number,
  cz: number,
  y0: number,
  y1: number,
): number | null {
  const ox = o.x - cx;
  const oz = o.z - cz;
  const a = d.x * d.x + d.z * d.z;
  if (a < 1e-9) return null;
  const b = ox * d.x + oz * d.z;
  const c = ox * ox + oz * oz - BODY.radius * BODY.radius;
  const disc = b * b - a * c;
  if (disc < 0) return null;
  const s = Math.sqrt(disc);
  let t = (-b - s) / a;
  if (t < 0) t = (-b + s) / a;
  if (t < 0 || t > max) return null;
  const y = o.y + d.y * t;
  return y >= y0 && y <= y1 ? t : null;
}

/** Heading an NPC should turn to while presenting at its mark (NaN: none). */
export function aimHeading(a: NpcAgent, host: CombatHost, p: PlayerCues): number {
  const st = a.st;
  if (
    st.drill !== 'present' &&
    st.drill !== 'fire' &&
    st.drill !== 'thrust' &&
    st.drill !== 'butt' &&
    st.drill !== 'sabre'
  )
    return NaN;
  const id = st.target;
  if (id === null) return NaN;
  if (id === 'player') return headingTo(st.x, st.z, p.x, p.z);
  const b = host.agentById(id);
  return b ? headingTo(st.x, st.z, b.st.x, b.st.z) : NaN;
}
