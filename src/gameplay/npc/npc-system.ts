/**
 * NPC system (E-11a): runs an NpcWorld as an engine step system after physics and the
 * player (it reads the player's position of the same step), draws the placeholder bodies,
 * and publishes state, bus events, the `npc` test command and the "NPC" debug panel.
 *
 * Bus events: `npc.spotted` (an actor or group started / stopped spotting the player),
 * `npc.challenge` (an NPC challenges: a caption and a delay in the data, ADR 0012 S-4) and
 * `npc.suspicious` (an NPC stops and looks). Audio and the HUD can listen; the mission host
 * gets zone and spot changes through `onEvent`.
 *
 * E-11b bus events: `npc.fired` (a shot or a salute, for the report and the flash),
 * `npc.playerHit` (the player was struck: damage and health left, for the screen effects),
 * `npc.morale` (a unit wavers, breaks or rallies) and `npc.died` (an NPC killed in play).
 *
 * Test hooks (`__game.command('npc', op, ...args)`):
 *   'state' | 'agents' | 'agent', id | 'set', id, patch | 'behavior', target, behavior |
 *   'spawnGroup', id | 'despawnGroup', id | 'casualty', target, state, count | 'senses', on |
 *   'debug', on | 'light', list | 'hour', hour, seconds | 'noise', x, z, radius |
 *   'alertness', level | 'zones' | 'capture' | 'restore', save | 'bench', n, seconds |
 *   'crowd', n |
 *   E-11b: 'combat' | 'units' | 'unit', id | 'god', on | 'hold', on | 'health', value |
 *   'difficulty', d | 'hit', id, 'fatal'|'wound'? | 'stress', unit, value | 'battle', n, distance |
 *   E-11c: 'flag', name, bool (exposure flag override; no value clears; none = read) |
 *   'benchBattle', n, seconds, 'smoke'? (E-11c: real smoke in the sight lines) |
 *   E-08b: 'pair', id, 'assist'|'carry'|'off'|'auto' (the S-20 rule) |
 *   E-08c: 'pairs' | 'pairData', kind, actor, ...with (as the script's `pair`) | 'unpair', id |
 *   E-19: 'butt', id (that NPC swings at his nearest enemy in reach now, cooldown ignored) |
 *   'buttBlow', id (a blow lands on him from the player's side: stagger or down) | 'melee'
 *   (butt stroke counts)
 *   E-21a: 'behavior', target, 'surrender' or 'surrender:<place>' gives a man or a group up
 *   (the agent view shows `yielded` / `handsUp`); a member of a pair shows `handsFull`.
 *   E-21b: 'spawnActor', id | 'despawnActor', id | 'holdFire', target, on? (actor, group or
 *   `group#n` / `group#a-b`) | 'held' (ids held from firing); the agent view shows `held`
 *   and `armsPresented` (`present-arms`); 'behavior' also takes `group#n` / `group#a-b`.
 *   E-27: 'casualty', target, state, count, 'runs'|'stays'|'killed' (the horse of a mounted man) |
 *   'unhorse', id, 'runs'|'stays'|'killed' (throw a rider, no wound); the agent view shows
 *   `horse` (`run`, `stand`, `dead` or null) and the horse's `horsePos`.
 *
 * E-17: wounds follow the engine's gore flag (core/gore.ts, default on). E-11b wounds draw no
 * blood yet (the fallen lie still); the flag reaches the view every frame so the first wound
 * visual draws only while it is on, and it shows in `state().sections.npc.blood` and the panel.
 */
import type { DebugControls } from '../../core/debug/registry';
import type { Engine } from '../../core/engine';
import { currentDifficulty } from '../../core/difficulty';
import { GORE_DEFAULT, goreFlags, type GoreFlags } from '../../core/gore';
import type { GroupDef, MissionDef, Side } from '../../missions/schema';
import type { Player } from '../player/player';
import { Rng } from '../../core/rng';
import { ballTargets } from '../weapons/ball-targets';
import type { MeleeTargetLayer, MusketTargetLayer, PlayerMusket } from '../weapons/player-musket';
import { SmokeField } from '../weapons/smoke';
import type { CombatDifficulty } from './npc-combat';
import type { Morale } from './morale';
import {
  METER,
  NPC_PAIR_KINDS,
  PAIR_WITH_PLAYER,
  SENTRY_MODES,
  hostile,
  type NpcPairKind,
} from './npc-tuning';
import { gaitOf, noiseRadius, type PlayerCues } from './perception';
import {
  NpcWorld,
  type AlertState,
  type NpcAgent,
  type NpcEvent,
  type NpcLight,
  type NpcSave,
  type NpcWorldOptions,
  type PlayerPairView,
  pairAnchor,
} from './npc-world';

declare module '../../core/game-events' {
  interface GameEvents {
    /** An actor or group (`by`) started or stopped spotting the player. */
    'npc.spotted': { by: string; on: boolean };
    /** An NPC challenges the player (stops them and asks); the data plays the line. */
    'npc.challenge': { npc: string; by: string; x: number; z: number };
    /** An NPC noticed something and stops to look. */
    'npc.suspicious': { npc: string; by: string };
    /** E-11b: an NPC fired (a volley man, a skirmisher, or a salute fired high). */
    'npc.fired': { npc: string; by: string; x: number; y: number; z: number; salute: boolean };
    /** An NPC's musket work (a reload stage, the cock, a misfire), for the sound of it. */
    'npc.handling': { npc: string; what: string; x: number; y: number; z: number };
    /** E-11b: an NPC ball or bayonet struck the player. */
    'npc.playerHit': { damage: number; health: number; x: number; z: number };
    /** E-15: an enemy ball passed within a couple of metres of the player's head. */
    'npc.nearMiss': { x: number; y: number; z: number; distance: number };
    /** E-15: an NPC's ball struck the ground, a wall or timber. */
    'npc.ballStruck': { x: number; y: number; z: number };
    /** E-11b: a unit wavers, breaks or rallies. */
    'npc.morale': { group: string; morale: Morale };
    /** E-11b: an NPC was killed in play (`by`: 'player' or an NPC id). */
    'npc.died': { npc: string; by: string; x?: number; z?: number };
  }
}

/** `WorldSnapshot.systems` key for checkpoints. */
export const NPC_SYSTEM = 'npc';
const DEG = 180 / Math.PI;
/** Mission flags are polled for exposure modifiers this often, steps (6 Hz). */
const FLAG_POLL_EVERY = 10;
const r2 = (v: number): number => Math.round(v * 100) / 100;

/** What the system needs from the player (the Player class fits). */
export type NpcPlayer = Pick<Player, 'controller' | 'seat'> &
  Partial<Pick<Player, 'heading' | 'bodies'>>;

/** The drawing side (npc-view.ts), so headless runs and tests need no renderer. */
export interface NpcViewLike {
  /** `blood`: the engine's gore flag (E-17); wound visuals draw only while it is true. */
  update(
    world: NpcWorld,
    alpha: number,
    /** The player's cues; `heading` ranks which men a loading queue dresses first (E-11d). */
    focus: { x: number; z: number; heading?: number },
    debug: boolean,
    blood?: boolean,
  ): void;
  dispose(): void;
}

export interface NpcSystemOptions extends NpcWorldOptions {
  player?: NpcPlayer | null;
  view?: NpcViewLike | null;
  /** E-11b: the player's musket, so its balls strike NPC bodies. */
  musket?: {
    addTargetLayer(layer: MusketTargetLayer): () => void;
    /** E-19: the butt stroke's targets (optional for older callers). */
    addMeleeLayer?(layer: MeleeTargetLayer): () => void;
    /** E-20: where the player's balls fly, for the men they pass. */
    addFlightListener?: PlayerMusket['addFlightListener'];
  } | null;
}

export interface NpcAgentView {
  id: string;
  behavior: string;
  mode: string;
  side: Side;
  /** E-18: side in a fight (a Native's camp as a side, ADR 0020 decision 10). */
  fights: Side;
  pos: [number, number, number];
  headingDeg: number;
  meter: number;
  alert: AlertState;
  cool: number;
  range: number;
  seen: boolean;
  heard: boolean;
  dead: boolean;
  mounted: boolean;
  /** E-27: the horse a rider lost: `run`, `stand` or `dead`; null while he rides or never did. */
  horse: 'run' | 'stand' | 'dead' | null;
  horsePos: [number, number, number] | null;
  // E-11b
  down: boolean;
  wounded: boolean;
  crouch: boolean;
  /**
   * E-08b: pair kind (assisted walk, carry) and whether it is in its slot. E-08c: a member
   * of a pair from data shows that pair's kind (`pairData` true).
   */
  pair: string | null;
  pairLocked: boolean;
  pairData: boolean;
  troop: string;
  drill: string;
  /** E-19: seconds left of a blow (`drill` butt) or of reeling (`drill` stagger), else 0. */
  drillT: number;
  /** E-19: seconds before he may swing the butt again. */
  melee: number;
  target: string | null;
  rounds: number | null;
  shots: number;
  /** E-21a: gave up (`surrender`): piece down, nobody's target. */
  yielded: boolean;
  /** E-21a: hands raised (yielded and standing still). */
  handsUp: boolean;
  /** E-21a: a member of a pair: hands full, never presents or fires. */
  handsFull: boolean;
  /** E-21b: held from firing (`holdFire`). */
  held: boolean;
  /** E-21b: standing with the arms presented (`present-arms`). */
  armsPresented: boolean;
}

export interface NpcUnitView {
  id: string;
  behavior: string;
  morale: Morale;
  stress: number;
  strength: number;
  lost: number;
  initial: number;
  phase: string;
  round: number;
  salute: number;
  anchor: [number, number];
}

export interface NpcCombatView {
  alertness: number;
  health: number;
  playerDead: boolean;
  playerHits: number;
  shots: number;
  hits: number;
  balls: number;
  armed: number;
  /** E-15: enemy balls that passed close by the player. */
  nearMisses: number;
  /** E-20: times a man ducked for a ball. */
  ducked: number;
  /** E-19: NPC butt strokes begun; blows landed by anyone (NPCs and the player). */
  buttSwings: number;
  buttHits: number;
  /** E-19: men swinging the butt and men reeling now. */
  swinging: number;
  staggered: number;
  god: boolean;
  hold: boolean;
  difficulty: CombatDifficulty;
  /** E-11c: mission-flag modifiers on the player's exposure. */
  exposure: { mult: number; spread: number; ranLeft: number; flags: string[] };
}

export interface NpcStateView {
  stage: string;
  agents: number;
  sentries: number;
  /** E-21a: men who gave up (`surrender`) and men with their hands full in a pair. */
  yielded: number;
  handsFull: number;
  /** E-27: riders in the saddle and riderless horses (running, standing, down). */
  riding: number;
  riderless: { run: number; stand: number; dead: number };
  /** E-20: men on a boat (crew, passengers) and men set aside by a role segment. */
  riders: { crew: number; passengers: number };
  frozen: number;
  spotted: string[];
  hour: number;
  light: number;
  gait: string;
  noise: number;
  stepUs: number;
  usPerNpc: number;
  unsupported: string[];
  debug: boolean;
  /** E-17: the engine's gore flag (wound visuals drawn). */
  blood: boolean;
  /** E-18: the player's side in a fight (a Native role's camp as a side). */
  playerSide: Side;
  /** E-18: each Native actor or group id -> its side in a fight (`native`: no camp). */
  camps: Record<string, Side>;
  /**
   * E-08b: the follower locked in a pair with the player and its kind, or null. E-08c: a
   * pair from data that names the player (`data`, `formed` once its partners stand in place).
   */
  playerPair: PlayerPairView | null;
  /** E-08c: pairs from mission data. */
  pairs: NpcPairView[];
  combat: NpcCombatView;
}

/** E-08c: a pair from mission data as the panel and `state()` show it. */
export interface NpcPairView {
  kind: string;
  actor: string;
  with: string[];
  anchor: string;
  formed: boolean;
}

/** What `NpcSystem.whenReady()` resolves to (E-11d). */
export interface NpcReady {
  /** Men drawn as dressed pool members now. */
  dressed: number;
  /** Dressable men still capsules (their files failed, or the wait timed out). */
  waiting: number;
  /** True when the wait gave up at its timeout. */
  timedOut: boolean;
}

/** E-27: the horse's fate from a debug argument (default `runs`). */
function horseFate(v: unknown): 'runs' | 'stays' | 'killed' {
  return v === 'stays' || v === 'killed' ? v : 'runs';
}

export class NpcSystem {
  readonly world: NpcWorld;
  /** Step cost, exponential average, microseconds. */
  stepUs = 0;
  /** Debug overlay on (cones, meters, routes). */
  debugDraw = false;
  private readonly player: NpcPlayer | null;
  private view: NpcViewLike | null;
  private readonly listeners = new Set<(e: NpcEvent) => void>();
  private readonly removers: Array<() => void> = [];
  private cues: PlayerCues = {
    x: 0,
    y: 0,
    z: 0,
    speed: 0,
    crouched: false,
    seat: null,
    active: true,
  };
  /** Test override of the player (`npc set player`), else read from the Player. */
  private cuesOverride: Partial<PlayerCues> | null = null;
  private attachedTo: Engine | null = null;
  /** E-17: the engine's gore flag while attached. */
  private gore: GoreFlags | null = null;

  constructor(
    readonly def: MissionDef,
    options: NpcSystemOptions = {},
  ) {
    this.world = new NpcWorld(def, options);
    this.player = options.player ?? null;
    this.view = options.view ?? null;
    this.musket = options.musket ?? null;
  }

  private readonly musket: NpcSystemOptions['musket'];

  /** Mission events (zones, spots) as they happen; returns the remover. */
  onEvent(fn: (e: NpcEvent) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  attach(engine: Engine): () => void {
    this.attachedTo = engine;
    // E-21c: the player's difficulty (Settings) from the first frame; `npc difficulty` still overrides.
    this.world.combat.difficulty = currentDifficulty();
    const e = engine;
    // E-17: makes the shared gore flag (and its `gore` command) if no system has yet.
    this.gore = goreFlags(e);
    this.removers.push(
      e.addStepSystem('npc', (_w, dt) => this.step(dt, !e.controls.moveLocked && !e.time.isPaused)),
      e.addFrameSystem('npc-view', (alpha) => this.frame(alpha)),
      e.addStateSection('npc', () => this.view_()),
      e.addCommand('npc', (op, ...args) => this.command(String(op), args)),
      // The level's interact check, every frame, per target: where is he, and is he alive. A
      // position only, with no agent view built (that has fifty fields and arrays).
      e.addCommand('npc.where', (id) => this.where(String(id))),
      e.bus.on('weapon.fired', (s) => this.world.noise(s.x, s.z)),
      e.debug.register('NPC', (ui) => this.buildPanel(ui)),
    );
    // The player is pushed out of the personal space of standing men (player/personal-space.ts).
    const player = this.player;
    if (player) {
      player.bodies = { near: (px, pz, reach, visit) => this.bodiesNear(px, pz, reach, visit) };
      this.removers.push(() => (player.bodies = null));
    }
    const combat = this.world.combat;
    // E-10b: NPC balls also strike the engine's extra targets (the player's horse).
    combat.targets = ballTargets(engine);
    this.removers.push(() => (combat.targets = []));
    if (this.musket)
      this.removers.push(
        this.musket.addTargetLayer({
          cast: (o, d, max) => combat.castBodies(o, d, max),
          struck: (h) => combat.struckByPlayer(h),
        }),
      );
    if (this.musket?.addFlightListener)
      this.removers.push(
        this.musket.addFlightListener((origin, from, dir, length) =>
          combat.ballBy(this.world.playerSide, origin, from, dir, length),
        ),
      );
    if (this.musket?.addMeleeLayer)
      this.removers.push(
        this.musket.addMeleeLayer({
          strike: (x, y, z, heading, reach, weapon) =>
            combat.strikeByPlayer(x, y, z, heading, reach, weapon),
        }),
      );
    return () => this.detach();
  }

  /**
   * Hands over what `whenReady()` waits on (mission-npc.ts: the scene's shader warm-up and the
   * dressed crowd). Without one the NPCs are ready at once.
   */
  setReadiness(wait: (options: { timeoutMs?: number }) => Promise<NpcReady>): void {
    this.readiness = wait;
  }

  private readiness: ((options: { timeoutMs?: number }) => Promise<NpcReady>) | null = null;

  /**
   * Resolves when the NPCs can be shown without a hitch: the dressed crowd's shaders compiled,
   * every man who can be dressed dressed, their first frames drawn (E-11d). A mission's loading screen awaits
   * it before the reveal; while it waits the dress queue runs at its generous budget. Gives up
   * after `timeoutMs` (default 20 s; `timedOut` says so). Needs the frame loop running.
   */
  whenReady(options: { timeoutMs?: number } = {}): Promise<NpcReady> {
    return this.readiness
      ? this.readiness(options)
      : Promise.resolve({ dressed: 0, waiting: 0, timedOut: false });
  }

  /** E-19: ties a remover (a late-loaded add-on such as the gun drill) to this system's life. */
  adopt(remove: () => void): void {
    if (this.attachedTo) this.removers.push(remove);
    else remove();
  }

  /**
   * Standing men within `reach` of (px, pz) for the player's personal space. Not the fallen,
   * riders, a follower or a pair partner (they walk at a slot beside the player on purpose).
   */
  private bodiesNear(
    px: number,
    pz: number,
    reach: number,
    visit: (x: number, z: number) => void,
  ): void {
    const w = this.world;
    for (const a of w.agents) {
      const st = a.st;
      const dx = st.x - px;
      const dz = st.z - pz;
      if (dx * dx + dz * dz >= reach * reach) continue;
      if (st.dead || st.down || a.mounted) continue;
      if (a.follow === 'player' || w.dataPairOf(a.id) || w.isRiding(a.id)) continue;
      visit(st.x, st.z);
    }
  }

  detach(): void {
    this.capPlayer(null);
    for (const r of this.removers.splice(0)) r();
    this.view?.dispose();
    this.view = null;
    this.attachedTo = null;
    this.gore = null;
  }

  /** E-17: blood and wound visuals are drawn (the engine's gore flag; default on headless). */
  get blood(): boolean {
    return this.gore ? this.gore.blood : GORE_DEFAULT;
  }

  /**
   * E-11c: where mission flags are read (the mission host sets it). The exposure modifiers
   * (`at-wall`, `flank-route`, `rear-half`, `ran`: exposure.ts) poll it every few steps.
   */
  flagReader: ((flag: string) => unknown) | null = null;
  /** Debug and tests: flags set by `npc flag` win over the reader. */
  private readonly debugFlags = new Map<string, unknown>();

  /** One fixed step; `active` false rests the senses (the player is held or paused). */
  step(dt: number, active = true): readonly NpcEvent[] {
    const t0 = performance.now();
    const exposure = this.world.combat.exposure;
    if ((this.flagReader || this.debugFlags.size > 0) && this.world.steps % FLAG_POLL_EVERY === 0)
      exposure.poll((f) =>
        this.debugFlags.has(f) ? this.debugFlags.get(f) : this.flagReader?.(f),
      );
    exposure.step(dt);
    this.readPlayer(dt, active);
    const events = this.world.step(dt, this.cues);
    this.capPlayer(this.world.playerPair()?.kind ?? null);
    this.dispatch(events);
    const us = (performance.now() - t0) * 1000;
    this.stepUs = this.stepUs === 0 ? us : this.stepUs * 0.95 + us * 0.05;
    return events;
  }

  /** Sends events made between steps (stage change, despawn) now. */
  flush(): void {
    this.dispatch(this.world.drainEvents());
  }

  capture(): NpcSave {
    return this.world.capture();
  }

  restore(save: NpcSave): void {
    this.world.restore(save);
    this.world.combat.exposure.reset();
  }

  // -------------------------------------------------------------------------

  private dispatch(events: readonly NpcEvent[]): void {
    const bus = this.attachedTo?.bus;
    for (const ev of events) {
      for (const fn of this.listeners) fn(ev);
      if (!bus) continue;
      if (ev.type === 'spotted') bus.emit('npc.spotted', { by: ev.by, on: ev.on });
      else if (ev.type === 'challenge')
        bus.emit('npc.challenge', { npc: ev.npc, by: ev.by, x: ev.x, z: ev.z });
      else if (ev.type === 'suspicious') bus.emit('npc.suspicious', { npc: ev.npc, by: ev.by });
      else if (ev.type === 'fired')
        bus.emit('npc.fired', {
          npc: ev.npc,
          by: ev.by,
          x: ev.x,
          y: ev.y,
          z: ev.z,
          salute: ev.salute,
        });
      else if (ev.type === 'handling')
        bus.emit('npc.handling', {
          npc: ev.npc,
          what: ev.what,
          x: ev.x,
          y: ev.y,
          z: ev.z,
        });
      else if (ev.type === 'playerHit')
        bus.emit('npc.playerHit', { damage: ev.damage, health: ev.health, x: ev.x, z: ev.z });
      else if (ev.type === 'morale') bus.emit('npc.morale', { group: ev.group, morale: ev.morale });
      else if (ev.type === 'nearMiss')
        bus.emit('npc.nearMiss', { x: ev.x, y: ev.y, z: ev.z, distance: ev.distance });
      else if (ev.type === 'strike') bus.emit('npc.ballStruck', { x: ev.x, y: ev.y, z: ev.z });
      else if (ev.type === 'died')
        bus.emit('npc.died', { npc: ev.npc, by: ev.by, x: ev.x, z: ev.z });
    }
  }

  /** True while this system holds the player's pace down for a pair (E-08b). */
  private capping = false;

  /** A partner locked beside (or ahead of) the player caps the player's pace. */
  private capPlayer(kind: NpcPairKind | null): void {
    const c = this.player?.controller;
    if (!c) return;
    if (kind) {
      c.speedLimit = PAIR_WITH_PLAYER[kind].cap;
      this.capping = true;
    } else if (this.capping) {
      c.speedLimit = Number.POSITIVE_INFINITY;
      this.capping = false;
    }
  }

  private readPlayer(dt: number, active: boolean): void {
    const c = this.cues;
    const p = this.player;
    if (p) {
      const seat = p.seat;
      if (seat) {
        c.x = seat.pose.x;
        c.y = seat.pose.y;
        c.z = seat.pose.z;
        c.speed = Math.hypot(seat.pose.x - seat.prevPose.x, seat.pose.z - seat.prevPose.z) / dt;
        c.crouched = false;
        c.seat = seat.kind;
        c.heading = seat.pose.yaw;
      } else {
        const s = p.controller.state;
        c.x = s.feet.x;
        c.y = s.feet.y;
        c.z = s.feet.z;
        c.speed = s.speed;
        c.crouched = s.crouched;
        c.seat = null;
        c.heading = p.heading ?? 0;
      }
    }
    c.active = active;
    if (this.cuesOverride) Object.assign(c, this.cuesOverride);
  }

  private frame(alpha: number): void {
    this.view?.update(this.world, alpha, this.cues, this.debugDraw, this.blood);
  }

  agentView(a: NpcAgent): NpcAgentView {
    const st = a.st;
    return {
      id: a.id,
      behavior: a.behavior,
      mode: a.mode,
      side: a.side,
      fights: a.fights,
      pos: [r2(st.x), r2(st.y), r2(st.z)],
      headingDeg: r2(st.heading * DEG),
      meter: r2(st.meter),
      alert: st.alert,
      cool: r2(st.cool),
      range: r2(a.range),
      seen: a.seen,
      heard: a.heard,
      dead: st.dead,
      mounted: a.mounted,
      horse: st.horse ?? null,
      horsePos:
        st.horse === undefined ? null : [r2(st.hx ?? st.x), r2(st.hy ?? st.y), r2(st.hz ?? st.z)],
      down: st.down,
      wounded: st.wounded,
      crouch: st.crouch,
      pair: this.world.dataPairOf(a.id)?.kind ?? this.world.pairOf(a),
      pairLocked: this.world.pairLockedNow(a.id),
      pairData: this.world.dataPairOf(a.id) !== undefined,
      troop: a.troop,
      drill: st.drill,
      drillT: st.drill === 'butt' || st.drill === 'stagger' ? r2(st.drillT) : 0,
      melee: r2(st.melee ?? 0),
      target: st.target,
      rounds: this.world.combat.muskets.get(a.id)?.rounds ?? null,
      shots: st.shots,
      yielded: st.yielded,
      handsUp: this.world.handsUp(a),
      handsFull: this.world.handsFull(a),
      held: this.world.combat.isHeld(a),
      armsPresented: a.mode === 'present' && !st.dead && !st.down,
    };
  }

  unitView(id: string): NpcUnitView | null {
    const u = this.world.units.get(id);
    if (!u) return null;
    const s = u.st;
    const first = this.world.membersOf(id)[0];
    return {
      id,
      behavior: first?.behavior ?? '',
      morale: s.morale,
      stress: r2(s.stress),
      strength: r2(1 - s.lost / Math.max(1, s.initial)),
      lost: s.lost,
      initial: s.initial,
      phase: s.phase,
      round: s.round,
      salute: s.salute,
      anchor: [r2(s.ax), r2(s.az)],
    };
  }

  combatView(): NpcCombatView {
    const c = this.world.combat;
    const st = c.stats();
    return {
      alertness: this.world.alertness,
      health: r2(c.player.health),
      playerDead: c.player.dead,
      playerHits: st.playerHits,
      shots: st.shots,
      hits: st.hits,
      balls: st.balls,
      armed: st.armed,
      nearMisses: st.nearMisses,
      ducked: st.ducked,
      buttSwings: st.buttSwings,
      buttHits: st.buttHits,
      swinging: this.world.agents.filter((a) => !a.st.dead && a.st.drill === 'butt').length,
      staggered: this.world.agents.filter((a) => !a.st.dead && a.st.drill === 'stagger').length,
      god: c.god,
      hold: c.holdAll,
      difficulty: c.difficulty,
      exposure: c.exposure.view(),
    };
  }

  // Named with a trailing underscore: `view` is the renderer side.
  private view_(): NpcStateView {
    const w = this.world;
    const n = w.agents.length;
    return {
      stage: w.stage,
      agents: n,
      sentries: w.agents.filter((a) => this.sentry(a)).length,
      yielded: w.agents.filter((a) => a.st.yielded).length,
      handsFull: w.agents.filter((a) => w.handsFull(a)).length,
      riding: w.agents.filter((a) => a.mounted).length,
      riderless: {
        run: w.agents.filter((a) => a.st.horse === 'run').length,
        stand: w.agents.filter((a) => a.st.horse === 'stand').length,
        dead: w.agents.filter((a) => a.st.horse === 'dead').length,
      },
      riders: w.ridersAboard(),
      frozen: w.frozenCount,
      spotted: [...w.spotting()],
      hour: r2(w.hour),
      light: r2(w.playerLight),
      gait: w.playerGait,
      noise: noiseRadius(gaitOf(this.cues), this.cues.speed),
      stepUs: r2(this.stepUs),
      usPerNpc: n > 0 ? r2(this.stepUs / n) : 0,
      unsupported: [...w.unsupported],
      debug: this.debugDraw,
      blood: this.blood,
      playerSide: w.playerSide,
      camps: this.camps(),
      playerPair: w.playerPair(),
      pairs: this.pairViews(),
      combat: this.combatView(),
    };
  }

  /** E-08c: pairs from mission data. */
  pairViews(): NpcPairView[] {
    const w = this.world;
    return w.pairs.map((p) => ({
      kind: p.kind,
      actor: p.actor,
      with: [...p.with],
      anchor: pairAnchor(p),
      formed: w.pairFormed(p),
    }));
  }

  /** Native actors and groups (by id) and the side each fights on. */
  private camps(): Record<string, Side> {
    const out: Record<string, Side> = {};
    for (const a of this.world.agents) if (a.side === 'native') out[a.by] = a.fights;
    return out;
  }

  private sentry(a: NpcAgent): boolean {
    return SENTRY_MODES.has(a.mode) && hostile(a.fights, this.world.playerSide);
  }

  private readonly whereOut: { x: number; z: number } = { x: 0, z: 0 };

  /**
   * An actor's map position, or null when he is absent or dead. The returned object is reused:
   * read it before the next call.
   */
  where(id: string): { x: number; z: number } | null {
    const a = this.world.agent(id);
    if (!a || a.st.dead) return null;
    this.whereOut.x = a.st.x;
    this.whereOut.z = a.st.z;
    return this.whereOut;
  }

  private command(op: string, args: unknown[]): unknown {
    const w = this.world;
    switch (op) {
      case 'state':
        return this.view_();
      case 'ready':
        // npc, 'ready' [, timeoutMs]: a promise (E-11d)
        return this.whenReady(typeof args[0] === 'number' ? { timeoutMs: args[0] } : {});
      case 'freeze':
        // npc, 'freeze': set the world aside as a segment switch does (debug, tests)
        return w.freeze();
      case 'thaw':
        return w.thaw();
      case 'agents':
        return w.agents.map((a) => this.agentView(a));
      case 'agent': {
        const a = w.agent(String(args[0]));
        return a ? this.agentView(a) : null;
      }
      case 'set': {
        const id = String(args[0]);
        const patch = (args[1] ?? {}) as Partial<{
          x: number;
          z: number;
          headingDeg: number;
          meter: number;
        }>;
        if (id === 'player') {
          this.cuesOverride = args[1] === null ? null : (args[1] as Partial<PlayerCues>);
          return null;
        }
        const a = w.agent(id);
        if (!a) throw new Error(`no NPC ${id}`);
        if (patch.x !== undefined) a.st.x = a.px = patch.x;
        if (patch.z !== undefined) a.st.z = a.pz = patch.z;
        if (patch.headingDeg !== undefined) a.st.heading = a.pheading = patch.headingDeg / DEG;
        if (patch.meter !== undefined) a.st.meter = patch.meter;
        return this.agentView(a);
      }
      case 'behavior':
        w.setBehavior(String(args[0]), String(args[1]));
        return null;
      case 'spawnGroup':
        w.spawnGroup(String(args[0]));
        return null;
      case 'despawnGroup':
        w.despawnGroup(String(args[0]));
        return null;
      case 'casualty':
        w.casualty(
          String(args[0]),
          args[1] === 'wounded' ? 'wounded' : 'dead',
          Number(args[2] ?? 1),
          horseFate(args[3]),
        );
        return null;
      case 'unhorse': {
        // `npc unhorse <id> [runs|stays|killed]`: throw a rider with no wound.
        const a = w.agent(String(args[0]));
        if (!a) throw new Error(`no NPC ${String(args[0])}`);
        if (!w.unhorse(a, horseFate(args[1]))) throw new Error(`NPC ${a.id} is not mounted`);
        return this.agentView(a);
      }
      case 'pair': {
        // `npc pair <id> assist|carry|off|auto`: auto = the derived rule (S-20).
        const id = String(args[0]);
        const kind = String(args[1] ?? 'auto');
        if (!w.agent(id)) throw new Error(`no NPC ${id}`);
        if (kind === 'auto') w.pairOverrides.delete(id);
        else if (kind === 'off') w.pairOverrides.set(id, null);
        else if ((NPC_PAIR_KINDS as string[]).includes(kind))
          w.pairOverrides.set(id, kind as NpcPairKind);
        else throw new RangeError(`npc pair: unknown kind ${kind}`);
        return this.agentView(w.agent(id)!);
      }
      case 'pairs':
        return this.pairViews();
      case 'pairData': {
        // `npc pairData assist|carry <actor> <with...>`: as the script's `pair` action.
        w.pair({ kind: String(args[0]), actor: String(args[1]), with: args.slice(2).map(String) });
        return this.pairViews();
      }
      case 'unpair':
        w.unpair(String(args[0] ?? 'player'));
        return this.pairViews();
      case 'senses':
        w.sensesOn = args[0] !== false;
        return w.sensesOn;
      case 'debug':
        this.debugDraw = args[0] !== false;
        return this.debugDraw;
      case 'light':
        w.lights.length = 0;
        w.lights.push(...((args[0] ?? []) as NpcLight[]));
        return w.lights.length;
      case 'hour':
        w.setHour(Number(args[0]), Number(args[1] ?? 0));
        return w.hour;
      case 'noise':
        w.noise(
          Number(args[0]),
          Number(args[1]),
          args[2] === undefined ? undefined : Number(args[2]),
        );
        return null;
      case 'alertness':
        w.setAlertness(Number(args[0]));
        return w.alertness;
      case 'zones': {
        const out: Record<string, string[]> = {};
        for (const [z, who] of w.zoneMembers()) if (who.size > 0) out[z] = [...who].sort();
        return out;
      }
      case 'capture':
        return this.capture();
      case 'restore':
        this.restore(args[0] as NpcSave);
        return null;
      case 'bench':
        return benchNpcs(Number(args[0] ?? 40), Number(args[1] ?? 5));
      case 'crowd':
        return this.addCrowd(Number(args[0] ?? 20));
      case 'combat':
        return this.combatView();
      case 'units':
        return [...w.units.keys()].map((id) => this.unitView(id));
      case 'unit':
        return this.unitView(String(args[0]));
      case 'god':
        w.combat.god = args[0] !== false;
        return w.combat.god;
      case 'hold':
        w.combat.holdAll = args[0] !== false;
        return w.combat.holdAll;
      case 'spawnActor':
        w.spawnActor(String(args[0]));
        return w.agent(String(args[0])) ? 'present' : 'not in this stage';
      case 'despawnActor':
        w.despawnActor(String(args[0]));
        return null;
      case 'holdFire':
        w.holdFire(String(args[0]), args[1] !== false);
        return [...w.combat.held].sort();
      case 'held':
        return [...w.combat.held].sort();
      case 'health':
        w.combat.player.health = Number(args[0] ?? 100);
        w.combat.player.dead = false;
        return w.combat.player.health;
      case 'difficulty':
        w.combat.difficulty = String(args[0]) as CombatDifficulty;
        return w.combat.difficulty;
      case 'drill': {
        // Debug: shows a man's drill pose (`npc drill id ready|present|fire|reload`; fire counts a shot).
        const a = w.agent(String(args[0]));
        if (!a) throw new Error(`no NPC ${String(args[0])}`);
        a.pose = args[1] === undefined || args[1] === null ? null : String(args[1]);
        if (a.pose === 'fire') a.st.shots++;
        return this.agentView(a);
      }
      case 'hit': {
        const a = w.agent(String(args[0]));
        if (!a) throw new Error(`no NPC ${String(args[0])}`);
        w.hitAgent(a, 'test', args[1] === undefined ? undefined : args[1] === 'fatal');
        return this.agentView(a);
      }
      case 'stress': {
        const u = w.units.get(String(args[0]));
        if (!u) throw new Error(`no unit ${String(args[0])}`);
        u.st.stress = Number(args[1] ?? 0);
        u.st.quiet = 0;
        return this.unitView(u.id);
      }
      case 'butt': {
        // E-19: that NPC swings at his nearest enemy inside the contact distance now.
        const a = w.agent(String(args[0]));
        if (!a) throw new Error(`no NPC ${String(args[0])}`);
        w.combat.forceButt(a);
        return this.agentView(a);
      }
      case 'buttBlow': {
        // E-19: a blow lands on that NPC as the player's would (stagger, or down).
        const a = w.agent(String(args[0]));
        if (!a) throw new Error(`no NPC ${String(args[0])}`);
        const outcome = w.combat.buttBlow(a, 'test', this.cues.x, this.cues.z);
        return { outcome, agent: this.agentView(a) };
      }
      case 'melee': {
        const v = this.combatView();
        return {
          buttSwings: v.buttSwings,
          buttHits: v.buttHits,
          swinging: v.swinging,
          staggered: v.staggered,
        };
      }
      case 'battle':
        return this.addBattle(Number(args[0] ?? 80), Number(args[1] ?? 60));
      case 'flag':
        // E-11c: `npc flag, name, bool` overrides a mission flag for the exposure modifiers.
        if (args[0] === undefined) return this.combatView().exposure;
        if (args[1] === undefined) this.debugFlags.delete(String(args[0]));
        else this.debugFlags.set(String(args[0]), args[1]);
        return this.combatView().exposure;
      case 'benchBattle':
        return benchBattle(Number(args[0] ?? 80), Number(args[1] ?? 10), {
          smoke: args[2] === 'smoke',
        });
      default:
        throw new Error(`npc: unknown op ${op}`);
    }
  }

  /**
   * Perf check: `n` British sentries patrolling small loops around the player, watching
   * (their senses and line-of-sight rays run). Not saved in checkpoints.
   */
  private addCrowd(n: number): number {
    const count = Math.max(0, Math.min(400, Math.floor(n)));
    const def = benchMission(count, this.cues.x, this.cues.z);
    const bench = new NpcWorld(def);
    // Graft the bench world's agents into the live world (same stage, same step).
    for (const a of bench.agents) {
      (a as { index: number }).index = this.world.agents.length;
      this.world.agents.push(a);
    }
    return this.world.agents.length;
  }

  /**
   * Perf and look check: two lines of `n` men in all, `distance` m apart east and west of
   * the player, British rolling volleys against patriot fire at will, at combat alertness.
   * The player stays out of their fire (north of both) and is made invulnerable.
   */
  private addBattle(n: number, distance: number): number {
    const groups = battleGroups(
      n,
      this.cues.x,
      this.cues.z + 25,
      distance,
      `b${this.world.units.size}`,
    );
    this.world.adoptGroups(groups);
    this.world.setAlertness(3);
    this.world.combat.god = true;
    return this.world.agents.length;
  }

  private buildPanel(ui: DebugControls): void {
    const w = this.world;
    ui.text(
      'stage / NPCs',
      () => `${w.stage} | ${w.agents.length} (${this.view_().sentries} watching)`,
    );
    ui.text('paired with player', () => {
      const p = w.playerPair();
      if (!p) return 'none';
      const how = p.data ? (p.formed ? 'data, formed' : 'data, forming') : 'S-20 rule';
      return `${p.id} (${p.kind}, ${how}), pace cap ${PAIR_WITH_PLAYER[p.kind].cap} m/s`;
    });
    ui.text('pairs (mission data)', () => {
      const list = this.pairViews();
      if (list.length === 0) return 'none';
      return list
        .map(
          (p) =>
            `${p.kind} ${p.actor}: ${p.with.join(' + ')}${p.formed ? '' : ' (forming)'}, lead ${p.anchor}`,
        )
        .join(' | ');
    });
    ui.text('riders crew / passengers (E-20)', () => {
      const r = w.ridersAboard();
      return `${r.crew} / ${r.passengers}`;
    });
    ui.text('frozen by a role segment (E-20)', () => String(w.frozenCount));
    ui.button('freeze the world now', () => w.freeze());
    ui.button('thaw the frozen', () => w.thaw());
    ui.text(
      'yielded / hands full (E-21a)',
      () =>
        `${w.agents.filter((a) => a.st.yielded).length} / ${w.agents.filter((a) => w.handsFull(a)).length}`,
    );
    ui.text(
      'riding / riderless run, stand, down (E-27)',
      () =>
        `${w.agents.filter((a) => a.mounted).length} / ${['run', 'stand', 'dead'].map((k) => w.agents.filter((a) => a.st.horse === k).length).join(', ')}`,
    );
    ui.button('nearest rider thrown, horse runs', () => {
      const p = this.cues;
      let best: NpcAgent | null = null;
      let bd = Infinity;
      for (const a of w.agents) {
        if (!a.mounted) continue;
        const d = Math.hypot(a.st.x - p.x, a.st.z - p.z);
        if (d < bd) {
          bd = d;
          best = a;
        }
      }
      if (best) w.unhorse(best, 'runs');
    });
    ui.button('nearest man (his unit) surrenders', () => {
      const p = this.cues;
      let best: NpcAgent | null = null;
      let bd = Infinity;
      for (const a of w.agents) {
        if (a.st.dead || a.st.down || a.st.yielded) continue;
        const d = Math.hypot(a.st.x - p.x, a.st.z - p.z);
        if (d < bd) {
          bd = d;
          best = a;
        }
      }
      if (best) w.setBehavior(best.actor ?? best.group ?? best.id, 'surrender');
    });
    ui.text(
      'held / present arms (E-21b)',
      () =>
        `${w.agents.filter((a) => w.combat.isHeld(a)).length} / ${w.agents.filter((a) => a.mode === 'present').length}`,
    );
    ui.button('hold fire: every group', () => {
      for (const id of w.units.keys()) w.holdFire(id, true);
    });
    ui.button('release hold fire', () => w.combat.held.clear());
    ui.button('end all data pairs', () => {
      for (const p of [...w.pairs]) w.unpair(p.actor);
    });
    ui.text('step us / per NPC', () => {
      const v = this.view_();
      return `${v.stepUs} / ${v.usPerNpc}`;
    });
    ui.text(
      'hour / light / gait',
      () => `${w.hour.toFixed(2)} / ${w.playerLight.toFixed(2)} / ${w.playerGait}`,
    );
    ui.text('spotted by', () => [...w.spotting()].join(', ') || '-');
    ui.text('blood (gore flag)', () => (this.blood ? 'on' : 'off'));
    ui.text('not built (idle)', () => [...w.unsupported].join(', ') || '-');
    ui.toggle(
      'draw cones, meters, routes',
      () => this.debugDraw,
      (v) => (this.debugDraw = v),
    );
    ui.toggle(
      'senses on',
      () => w.sensesOn,
      (v) => (w.sensesOn = v),
    );
    ui.number(
      'alertness',
      () => w.alertness,
      (v) => w.setAlertness(v),
      { min: 0, max: 3, step: 1 },
    );
    ui.number(
      'hour',
      () => w.hour,
      (v) => w.setHour(v, 0),
      { min: 0, max: 23.9, step: 0.25 },
    );
    ui.button('calm everyone', () => {
      for (const a of w.agents) {
        a.st.meter = 0;
        a.st.alert = 'calm';
        a.st.cool = 0;
      }
    });
    ui.button('add 20 test sentries', () => this.addCrowd(20));
    const near = ui.folder('Nearest 6');
    for (let i = 0; i < 6; i++) {
      near.text(`#${i + 1}`, () => {
        const a = this.nearest(i);
        if (!a) return '-';
        const bar = '#'.repeat(Math.round(a.st.meter * 10)).padEnd(10, '.');
        const d = Math.hypot(a.st.x - this.cues.x, a.st.z - this.cues.z);
        return `${a.id} ${a.behavior} ${a.st.alert} [${bar}] ${d.toFixed(0)} m${a.seen ? ' seen' : ''}${a.heard ? ' heard' : ''}`;
      });
    }
    const t = ui.folder('Meter (all NPCs)');
    t.text('suspicious / spot', () => `${METER.suspicious} / 1`);
    t.text('sight / hear rate', () => `${METER.sightRate} / ${METER.hearRate} per s`);
    // E-11b
    const c = ui.folder('Combat');
    c.text('alertness (3 = live fire)', () => String(w.alertness));
    c.text('player fights as', () => w.playerSide);
    c.text('Native camps', () => {
      const list = Object.entries(this.camps()).map(([id, s]) =>
        s === 'native' ? `${id} none` : `${id} ${s}`,
      );
      return list.join(', ') || '-';
    });
    c.text('player health', () => {
      const v = this.combatView();
      return `${v.health.toFixed(0)}${v.playerDead ? ' (dead)' : ''}, ${v.playerHits} hits taken`;
    });
    c.text('shots / hits / balls', () => {
      const v = this.combatView();
      return `${v.shots} / ${v.hits} / ${v.balls} (${v.armed} armed)`;
    });
    c.text('near misses (E-15)', () => String(this.combatView().nearMisses));
    c.text('ducked (E-20)', () => String(this.combatView().ducked));
    c.toggle(
      'men duck (E-20)',
      () => w.combat.duckOn,
      (v) => (w.combat.duckOn = v),
    );
    c.text('exposure flags (E-11c)', () => {
      const e = this.combatView().exposure;
      return `x${e.mult} (aim spread x${e.spread})${e.ranLeft > 0 ? `, running ${e.ranLeft}s` : ''}: ${e.flags.join(', ') || 'none'}`;
    });
    c.text('butt strokes (E-19)', () => {
      const v = this.combatView();
      return `${v.buttSwings} swung / ${v.buttHits} landed, ${v.swinging} swinging, ${v.staggered} reeling`;
    });
    c.button('nearest militia: butt stroke', () => {
      const a = this.nearestWhere((x) => x.troop === 'militia');
      if (a) w.combat.forceButt(a);
    });
    c.button('nearest NPC: take a butt blow', () => {
      const a = this.nearestWhere(() => true);
      if (a) w.combat.buttBlow(a, 'test', this.cues.x, this.cues.z);
    });
    c.toggle(
      'player invulnerable',
      () => w.combat.god,
      (v) => (w.combat.god = v),
    );
    c.toggle(
      'hold all fire',
      () => w.combat.holdAll,
      (v) => (w.combat.holdAll = v),
    );
    c.button('weapons free (alertness 3)', () => w.setAlertness(3));
    c.button('heal player', () => {
      w.combat.player.health = 100;
      w.combat.player.dead = false;
    });
    c.button('battle: 80 men', () => this.addBattle(80, 60));
    const units = c.folder('Units (first 8)');
    for (let i = 0; i < 8; i++) {
      units.text(`#${i + 1}`, () => {
        const id = [...w.units.keys()][i];
        const v = id ? this.unitView(id) : null;
        if (!v) return '-';
        return `${v.id} ${v.behavior} ${v.morale} stress ${v.stress.toFixed(2)} ${Math.round(v.strength * 100)}% ${v.phase}`;
      });
    }
  }

  /** E-19: the nearest standing NPC that passes `ok` (debug buttons). */
  private nearestWhere(ok: (a: NpcAgent) => boolean): NpcAgent | undefined {
    const c = this.cues;
    let best: NpcAgent | undefined;
    let bd = Infinity;
    for (const a of this.world.agents) {
      if (a.st.dead || a.st.down || !ok(a)) continue;
      const d = Math.hypot(a.st.x - c.x, a.st.z - c.z);
      if (d < bd) {
        bd = d;
        best = a;
      }
    }
    return best;
  }

  private nearest(i: number): NpcAgent | undefined {
    const c = this.cues;
    return [...this.world.agents]
      .sort(
        (a, b) => Math.hypot(a.st.x - c.x, a.st.z - c.z) - Math.hypot(b.st.x - c.x, b.st.z - c.z),
      )
      .at(i);
  }
}

/** A mission holding `n` sentries on small loops around (cx, cz), for perf checks. */
export function benchMission(n: number, cx = 0, cz = 0): MissionDef {
  const paths = [];
  const actors: MissionDef['actors'] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / Math.max(1, n)) * Math.PI * 2;
    const r = 8 + (i % 5) * 6;
    const x = cx + Math.cos(a) * r;
    const z = cz + Math.sin(a) * r;
    paths.push({
      id: `p-bench-${i}`,
      points: [
        { x, y: 0, z },
        { x: x + 6, y: 0, z },
        { x: x + 6, y: 0, z: z + 6 },
        { x, y: 0, z: z + 6 },
      ],
      loop: true,
    });
    actors.push({
      id: `bench-${i}`,
      name: 'A sentry',
      character: 'redcoat-line-infantry',
      side: 'british',
      spawn: { position: { x, y: 0, z } },
      behavior: `patrol:p-bench-${i}`,
    });
  }
  return {
    schemaVersion: 3,
    id: 'bench',
    act: 4,
    order: 0,
    title: 'Bench',
    date: { start: '1775-04-18', label: '' },
    place: { name: '', region: '' },
    role: { title: '', sex: 'male', side: 'patriot', outfit: '', loadout: [] },
    targetMinutes: [8, 15],
    map: {
      pack: '',
      terrain: '',
      sizeMeters: [1000, 1000],
      spawn: { position: { x: cx, y: 0, z: cz } },
      zones: [{ id: 'z-bench', shape: 'circle', center: { x: cx, y: 0, z: cz }, radius: 20 }],
      markers: [],
      paths,
    },
    environment: { startHour: 22, weather: 'clear', season: 'spring' },
    intro: { cutscene: '', seconds: 0 },
    actors,
    groups: [],
    dialogue: {},
    cutscenes: [],
    objectives: [],
    choices: [],
    triggers: [],
    failConditions: [],
    checkpoints: [],
    outcomes: [],
    grading: { metrics: [], thresholds: { S: 90, A: 80, B: 65, C: 50 } },
    historyNotes: { whatHappened: '', dramatized: [], sources: [] },
  };
}

/**
 * Times the NPC world alone: `n` sentries for `seconds` of 60 Hz steps, with a player
 * walking among them (so senses fill and challenge). Returns microseconds per step and per NPC.
 */
export function benchNpcs(
  n: number,
  seconds = 5,
): { npcs: number; steps: number; usPerStep: number; usPerNpc: number } {
  const count = Math.max(1, Math.min(400, Math.floor(n)));
  const world = new NpcWorld(benchMission(count));
  const steps = Math.max(1, Math.round(seconds * 60));
  const cues: PlayerCues = {
    x: 0,
    y: 0,
    z: 0,
    speed: 1.8,
    crouched: false,
    seat: null,
    active: true,
  };
  const t0 = performance.now();
  for (let i = 0; i < steps; i++) {
    const t = i / 60;
    cues.x = Math.cos(t * 0.3) * 15;
    cues.z = Math.sin(t * 0.3) * 15;
    world.step(1 / 60, cues);
  }
  const us = ((performance.now() - t0) * 1000) / steps;
  return { npcs: count, steps, usPerStep: r2(us), usPerNpc: r2(us / count) };
}

/**
 * Two opposing lines for the combat bench: British regulars (rolling volleys) facing west
 * at (cx + d/2, cz), patriot militia (fire at will) facing east at (cx - d/2, cz), `n` men
 * in all.
 */
export function battleGroups(
  n: number,
  cx: number,
  cz: number,
  d: number,
  prefix = 'b',
): GroupDef[] {
  const half = Math.max(2, Math.floor(Math.max(4, Math.min(400, n)) / 2));
  return [
    {
      id: `${prefix}-regulars`,
      side: 'british',
      unit: 'Bench regulars',
      character: 'redcoat-line-infantry',
      loadout: ['brown-bess-long', 'cartridge-box-36'],
      count: half,
      formation: 'line',
      spawn: { position: { x: cx + d / 2, y: 0, z: cz }, headingDeg: 270 },
      behavior: 'volley-by-subdivision',
    },
    {
      id: `${prefix}-militia`,
      side: 'patriot',
      unit: 'Bench militia',
      character: 'militia-man',
      loadout: ['militia-musket', 'cartridge-box'],
      count: half,
      formation: 'line',
      spawn: { position: { x: cx - d / 2, y: 0, z: cz }, headingDeg: 90 },
      behavior: 'line-hold',
    },
  ];
}

/**
 * Times the NPC world with two lines of `n` men firing at each other for `seconds` of 60 Hz
 * steps (no player in their way). Returns microseconds per step and per NPC, shots and
 * casualties.
 */
export function benchBattle(
  n: number,
  seconds = 10,
  options: {
    /** E-11c: the firing makes real smoke (up to 48 puffs) and sight lines go through it. */
    smoke?: boolean;
    /** The smoke field to use (default: a fresh one). */
    field?: SmokeField;
    /** Replaces the smoke's `lineVisibility` as the sight line (comparison runs). */
    sight?: NpcWorldOptions['sightLine'];
  } = {},
): {
  npcs: number;
  steps: number;
  usPerStep: number;
  usPerNpc: number;
  shots: number;
  down: number;
  puffs: number;
} {
  const def = benchMission(0);
  def.groups = battleGroups(n, 0, 0, 50);
  const field = options.smoke ? (options.field ?? new SmokeField(new Rng('bench-smoke'))) : null;
  const sightLine: NpcWorldOptions['sightLine'] | undefined = field
    ? (options.sight ??
      ((ax, ay, az, bx, by, bz) =>
        field.lineVisibility({ x: ax, y: ay, z: az }, { x: bx, y: by, z: bz })))
    : undefined;
  const world = new NpcWorld(def, {
    ...(field ? { smoke: field } : {}),
    ...(sightLine ? { sightLine } : {}),
  });
  world.setAlertness(3);
  const steps = Math.max(1, Math.round(seconds * 60));
  const cues: PlayerCues = {
    x: 0,
    y: 0,
    z: -400,
    speed: 0,
    crouched: false,
    seat: null,
    active: true,
  };
  const t0 = performance.now();
  for (let i = 0; i < steps; i++) {
    world.step(1 / 60, cues);
    field?.step(1 / 60);
  }
  const us = ((performance.now() - t0) * 1000) / steps;
  const count = world.agents.length;
  return {
    npcs: count,
    steps,
    usPerStep: r2(us),
    usPerNpc: r2(us / Math.max(1, count)),
    shots: world.combat.shots,
    down: world.agents.filter((a) => a.st.dead || a.st.down).length,
    puffs: field?.puffs.length ?? 0,
  };
}
