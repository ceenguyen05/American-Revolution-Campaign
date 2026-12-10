/**
 * Boat system (E-14): one boat on a corridor spline that the player rides in first person.
 * Runs as an engine step system after physics (so it reads the player's seated input from
 * the same step), moves the seat, checks watchers, and publishes state, bus events, test
 * commands and the "Boat" debug panel.
 *
 * Data-driven: `board({ route, profile })` takes a mission path id (resolved through the
 * mission host's `mission.path` command) or raw points, and a profile id from
 * BOAT_PROFILES with optional overrides. M9, M10 and M14 differ only in data.
 *
 * Keys while seated: W / S step the rowing order up / down (back, rest, slow, steady,
 * hard), Shift held pulls hard, A / D steer inside the corridor, C held holds low.
 */
import type { DebugControls } from '../../core/debug/registry';
import type { Engine } from '../../core/engine';
import { log } from '../../core/log';
import type { MissionEvent } from '../../missions/runtime-api';
import type { PathDef, Weather } from '../../missions/schema';
import type { Player, PlayerSeat, SeatPose } from '../player/player';
import {
  boatProfile,
  DEFAULT_BOAT_PROFILE,
  GEARS,
  LANTERN_SIGHT,
  speedOfSound,
  type BoatGear,
  type BoatNoise,
  type BoatProfile,
} from './boat-profiles';
import {
  crewSeats,
  crewSway,
  passengerSeats,
  seatWorld,
  sinkAt,
  stepSwamp,
  type RiderKind,
  type Seat,
  type SeatWorld,
  type SwampState,
} from './aboard';
import { BoatDetection, type BoatWatcher } from './boat-detection';
import { BoatSim, NO_INTENT, type BoatIntent, type BoatPose, type BoatSimState } from './boat-sim';
import { fitRouteToShore, shoreStep } from './boat-shore';
import { CorridorSpline, type XZ } from './spline';

declare module '../../core/game-events' {
  interface GameEvents {
    'boat.boarded': { profile: string; length: number };
    'boat.left': { x: number; z: number };
    /** The rowed gear or hold-low changed (HUD, audio). */
    'boat.gear': { gear: BoatGear; holdLow: boolean; noise: BoatNoise };
    /** An oar catch: splash and rowlock audio, at the boat. */
    'boat.stroke': { gear: BoatGear; x: number; z: number };
    'boat.exhausted': { recoverSeconds: number };
    'boat.arrived': { x: number; z: number };
    /** A watcher heard or saw the boat (rising edge). */
    'boat.noticed': { by: string; how: 'heard' | 'seen'; distance: number };
    /** E-20: the hull shipped enough water to swamp (men aboard). */
    'boat.swamped': { load: number };
    /** E-20: the boat's lantern was lit or put out. */
    'boat.lantern': { lit: boolean };
  }
}

/** Control-lock source while aboard: no musket in the boat. */
export const BOAT_LOCK = 'boat';
/** `WorldSnapshot.systems` key for checkpoints. */
export const BOAT_SYSTEM = 'boat';

export interface BoardSpec {
  /** Mission path id, or points (x, z) in map metres. */
  route: string | readonly XZ[];
  /** Profile id (default the M10 skiff). */
  profile?: string;
  /** Per-boarding changes to the profile (e.g. a shorter corridor's paces). */
  overrides?: Partial<BoatProfile>;
  /** Start arc length (m, default 0) and lateral offset (m, default 0). */
  s?: number;
  offset?: number;
  /** Waterline height (default the system's). */
  waterY?: number;
  /** Standing order at boarding (default rest). */
  gear?: BoatGear;
  /** E-20: men aboard besides crew and player (default: the passengers seated). */
  load?: number;
  /** E-20: actor ids that row, and actor or group ids that ride as passengers. */
  crew?: readonly string[];
  passengers?: readonly string[];
  /** E-20: the fastest gear allowed (ice). */
  limit?: BoatGear;
  /** Put the player in the seat (default true when the system has a player). */
  seatPlayer?: boolean;
  /**
   * E-34: ground height. With it, a mission route is slid at both ends until the hull rests on
   * the beach (profiles with `beachEnds`; needs `waterY`).
   */
  shore?: (x: number, z: number) => number;
}

export interface BoatSystemOptions {
  player?: Player | null;
  /** Default waterline height, m. */
  waterY?: number;
  weather?: Weather;
  /** Air temperature for the speed of sound (M10 about 8 C, naval-war.md §1 row 18). */
  celsius?: number;
  /** Watchers, read every step; default the list set by `boat.watchers`. */
  watchers?: () => Iterable<BoatWatcher>;
  /**
   * Push a mission `detected` event for each notice. Off by default: M10 scripts its hails
   * and counts them itself.
   */
  missionDetections?: boolean;
}

/** What a mission sees of the boat (the `boatState` event, ADR 0015). */
export interface BoatMissionState {
  aboard: boolean;
  /** Holding low (false ashore). */
  low: boolean;
  /** Standing rowing order (rest ashore). */
  gear: BoatGear;
  /** E-20: men aboard (whole number). */
  load: number;
  /** E-20: the hull has swamped. */
  swamped: boolean;
  /** E-20: the lantern is lit (aboard or in hand). */
  lantern: boolean;
}

/** E-20: who rides the boat, by mission id (actors for crew; actors or groups for passengers). */
export interface BoatRiders {
  crew: string[];
  passengers: string[];
}

/** E-20: what the NPC world asks of a boat to seat its riders. */
export interface BoatPlatform {
  /** Writes seat `index` of `kind` in the world now; false when the boat has no such seat. */
  seat(kind: RiderKind, index: number, out: SeatWorld): boolean;
}

/** What `boat.capture` returns and `boat.restore` takes. */
export interface BoatSave {
  points: XZ[];
  profile: string;
  overrides: Partial<BoatProfile>;
  waterY: number;
  weather: Weather;
  seated: boolean;
  state: BoatSimState;
  /** E-20 (absent in older saves). */
  load?: number | null;
  swamp?: SwampState;
  lantern?: boolean;
  limit?: BoatGear | null;
  riders?: BoatRiders | null;
  sink?: number;
}

export interface BoatStateView {
  aboard: boolean;
  profile: string | null;
  length: number;
  s: number;
  progress: number;
  offset: number;
  speed: number;
  lateral: number;
  gear: BoatGear;
  effective: BoatGear;
  holdLow: boolean;
  noise: BoatNoise;
  audible: number;
  sight: number;
  hardLeft: number;
  recoverLeft: number;
  strokes: number;
  pos: [number, number, number];
  yawDeg: number;
  pitchDeg: number;
  rollDeg: number;
  arrived: boolean;
  weather: Weather;
  seated: boolean;
  /** E-20 */
  load: number;
  capacity: number;
  freeboard: number;
  swamp: number;
  swamped: boolean;
  lantern: boolean;
  limit: BoatGear | null;
  crew: number;
  passengers: number;
  watchers: Array<{ id: string; distance: number; heard: boolean; seen: boolean }>;
  heardCount: number;
  seenCount: number;
  stepUs: number;
}

const r3 = (v: number): number => Math.round(v * 1000) / 1000;
/** How fast the hull settles to its load, m/s. */
const SINK_RATE = 0.05;
const DEG = 180 / Math.PI;

class BoatSeat implements PlayerSeat {
  readonly kind = 'boat';
  readonly pose: SeatPose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, eye: 0.8 };
  readonly prevPose: SeatPose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, eye: 0.8 };
}

export class BoatSystem {
  sim: BoatSim | null = null;
  waterY: number;
  weather: Weather;
  celsius: number;
  missionDetections: boolean;
  readonly detection = new BoatDetection();
  /** Boat pose this step and last step (the view interpolates). */
  readonly pose: BoatPose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
  readonly prevPose: BoatPose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
  /** Static watchers set by `boat.watchers` (tests, debug). */
  staticWatchers: BoatWatcher[] = [];
  /** Average step cost, microseconds. */
  stepUs = 0;
  /** Debug: intent applied when there is no seated player (e.g. a camera-only scene). */
  readonly debugIntent: BoatIntent = { ...NO_INTENT };
  private readonly player: Player | null;
  private readonly seat = new BoatSeat();
  private readonly watcherSource: () => Iterable<BoatWatcher>;
  private profileId = DEFAULT_BOAT_PROFILE;
  private overrides: Partial<BoatProfile> = {};
  private seated = false;
  private lastNoise: BoatNoise = 'rest';
  private readonly intent: BoatIntent = { ...NO_INTENT };
  private readonly listeners = new Set<(sys: BoatSystem) => void>();
  private readonly stateListeners = new Set<(s: BoatMissionState) => void>();
  private readonly reported: BoatMissionState = {
    aboard: false,
    low: false,
    gear: 'rest',
    load: 0,
    swamped: false,
    lantern: false,
  };
  /** E-20: men aboard now (a scripted number, else the seated passengers). */
  load = 0;
  private loadFixed: number | null = null;
  /** E-20: the NPC side's count of seated passengers (the link sets it). */
  loadSource: (() => number) | null = null;
  readonly swamp: SwampState = { meter: 0, swamped: false };
  /** E-20: the lantern is lit. */
  lantern = false;
  /** E-20: the fastest gear allowed (ice); null = none. */
  limit: BoatGear | null = null;
  /** E-20: who rides (null: nobody; the NPC link seats them). */
  riders: BoatRiders | null = null;
  /** E-20: where riders step off at the last leave. */
  shore: { x: number; z: number; heading: number } | null = null;
  /** E-20: how far the load has pressed the hull down, m (eased). */
  sink = 0;
  private seats: { id: string; crew: Seat[]; passenger: Seat[] } | null = null;
  /** The NPC world's handle on this boat. */
  readonly platform: BoatPlatform = {
    seat: (kind, index, out) => this.seatNow(kind, index, out),
  };

  constructor(
    private readonly engine: Engine,
    options: BoatSystemOptions = {},
  ) {
    this.player = options.player ?? null;
    this.waterY = options.waterY ?? 0;
    this.weather = options.weather ?? 'clear';
    this.celsius = options.celsius ?? 10;
    this.missionDetections = options.missionDetections ?? false;
    this.watcherSource = options.watchers ?? (() => this.staticWatchers);
  }

  get aboard(): boolean {
    return this.sim !== null;
  }

  get profile(): BoatProfile | null {
    return this.sim?.profile ?? null;
  }

  /** Called on board / leave / restore (the view swaps its hull). */
  onChange(fn: (sys: BoatSystem) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Aboard, holding low and the standing order, now. */
  missionState(): BoatMissionState {
    const st = this.sim?.state;
    const extra = {
      load: Math.round(this.load),
      swamped: this.swamp.swamped,
      lantern: this.lantern,
    };
    return st
      ? { aboard: true, low: st.holdLow, gear: st.gear, ...extra }
      : { aboard: false, low: false, gear: 'rest', ...extra };
  }

  /**
   * Calls `fn` with `missionState()` now and on every change of it: boarding, leaving, a
   * restore, the rowing order (keys, script, debug) and hold-low. The mission host feeds
   * these to the runtime as `boatState` events.
   */
  onMissionState(fn: (s: BoatMissionState) => void): () => void {
    this.stateListeners.add(fn);
    fn(this.missionState());
    return () => this.stateListeners.delete(fn);
  }

  attach(): () => void {
    const e = this.engine;
    const disposers = [
      e.addStepSystem('boat', (_w, dt) => this.step(dt)),
      e.addStateSection('boat', () => this.view()),
      e.addCommand('boat.board', (spec) => {
        this.board(spec as BoardSpec);
        return this.view();
      }),
      e.addCommand('boat.leave', (at) => {
        this.leave(at as { x: number; z: number; y?: number } | undefined);
        return this.view();
      }),
      e.addCommand('boat.state', () => this.view()),
      e.addCommand('boat.set', (patch) => {
        this.set(patch as Record<string, unknown>);
        return this.view();
      }),
      e.addCommand('boat.watchers', (list) => {
        this.staticWatchers = Array.isArray(list)
          ? (list as BoatWatcher[]).map((w) => ({ ...w }))
          : [];
      }),
      e.addCommand('boat.capture', () => this.capture()),
      e.addCommand('boat.restore', (save) => this.restore(save as BoatSave | null)),
      e.debug.register('Boat', (ui) => this.buildPanel(ui)),
      () => this.leave(),
    ];
    return () => {
      for (const d of disposers.reverse()) d();
    };
  }

  /** Puts a boat on `spec.route` and (by default) the player in its seat. */
  board(spec: BoardSpec): void {
    let points = this.resolveRoute(spec.route);
    const profileId = spec.profile ?? DEFAULT_BOAT_PROFILE;
    const overrides = { ...(spec.overrides ?? {}) };
    const profile = boatProfile(profileId, overrides);
    if (
      spec.shore &&
      spec.waterY !== undefined &&
      profile.beachEnds &&
      typeof spec.route === 'string'
    )
      points = fitRouteToShore(points, profile, spec.shore, spec.waterY).points;
    const spline = new CorridorSpline(points);
    const sim = new BoatSim(spline, profile);
    sim.weather = this.weather;
    sim.state.s = Math.min(Math.max(spec.s ?? 0, 0), spline.length);
    sim.state.offset = Math.max(-profile.maxOffset, Math.min(profile.maxOffset, spec.offset ?? 0));
    sim.state.yaw = spline.sample(sim.state.s).heading;
    if (spec.gear) sim.setGear(spec.gear);
    if (spec.waterY !== undefined) this.waterY = spec.waterY;
    this.leave();
    this.sim = sim;
    this.profileId = profileId;
    this.overrides = overrides;
    this.detection.reset();
    this.lastNoise = sim.noise;
    // E-20: a fresh boat is dry, loaded as ordered, carrying its riders; the lantern stays as it is.
    this.swamp.meter = 0;
    this.swamp.swamped = false;
    this.loadFixed = spec.load !== undefined ? Math.max(0, spec.load) : null;
    this.limit = spec.limit ?? null;
    this.riders =
      (spec.crew?.length ?? 0) + (spec.passengers?.length ?? 0) > 0
        ? { crew: [...(spec.crew ?? [])], passengers: [...(spec.passengers ?? [])] }
        : null;
    this.load = this.currentLoad();
    this.sink = sinkAt(profile, this.load);
    sim.cap = this.limit;
    this.poseNow();
    Object.assign(this.prevPose, this.pose);
    this.updateSeat(true);
    if ((spec.seatPlayer ?? true) && this.player) this.seatPlayer();
    if (this.seated) this.engine.controls.set(BOAT_LOCK, { fire: true });
    this.engine.bus.emit('boat.boarded', { profile: profileId, length: r3(spline.length) });
    this.changed();
    this.reportState();
  }

  /** Takes the player out (to `at`, or just past the corridor's end) and removes the boat. */
  leave(at?: { x: number; z: number; y?: number }): void {
    const sim = this.sim;
    if (!sim) return;
    if (this.seated && this.player) {
      let target = at;
      if (!target) {
        // Step ashore past the bow along the corridor's end tangent.
        const end = sim.spline.sample(sim.spline.length);
        const fx = Math.sin(this.pose.yaw);
        const fz = -Math.cos(this.pose.yaw);
        const nearEnd = sim.state.s >= sim.spline.length - 3;
        const step = shoreStep(sim.profile);
        target = nearEnd
          ? { x: end.x + end.tx * step, z: end.z + end.tz * step }
          : { x: this.pose.x + fx * 1.5, z: this.pose.z + fz * 1.5 };
      }
      if (this.player.seat === this.seat) this.player.stand(target);
    }
    this.seated = false;
    // E-20: riders step off where the player did (the NPC link reads `shore` on the change).
    const shoreAt = at ?? { x: this.pose.x, z: this.pose.z };
    this.shore = { x: shoreAt.x, z: shoreAt.z, heading: this.pose.yaw };
    this.sim = null;
    this.riders = null;
    this.load = 0;
    this.loadFixed = null;
    this.sink = 0;
    this.limit = null;
    this.engine.controls.set(BOAT_LOCK, null);
    this.engine.bus.emit('boat.left', { x: r3(this.pose.x), z: r3(this.pose.z) });
    this.changed();
    this.reportState();
  }

  /** Puts the player ashore past the corridor's end (mission `leave`, ADR 0015; E-34: past a beached bow). */
  leaveAtEnd(): void {
    const sim = this.sim;
    if (!sim) return;
    const end = sim.spline.sample(sim.spline.length);
    const step = shoreStep(sim.profile);
    this.leave({ x: end.x + end.tx * step, z: end.z + end.tz * step });
  }

  /** Debug and script changes: gear, weather, celsius, waterY, s, offset, hardLeft. */
  set(patch: Record<string, unknown>): void {
    const num = (v: unknown): number | null =>
      typeof v === 'number' && Number.isFinite(v) ? v : null;
    if (typeof patch.weather === 'string') {
      this.weather = patch.weather as Weather;
      if (this.sim) this.sim.weather = this.weather;
    }
    const c = num(patch.celsius);
    if (c !== null) this.celsius = c;
    const w = num(patch.waterY);
    if (w !== null) this.waterY = w;
    if (typeof patch.missionDetections === 'boolean')
      this.missionDetections = patch.missionDetections;
    // E-20: the lantern is the player's, lit aboard or ashore.
    if (typeof patch.lantern === 'boolean') this.setLantern(patch.lantern);
    const sim = this.sim;
    if (!sim) return;
    const ld = num(patch.load);
    if (ld !== null) {
      this.loadFixed = Math.max(0, ld);
      this.load = this.loadFixed;
      this.reportState();
    }
    if (patch.load === null) {
      this.loadFixed = null;
      this.load = this.currentLoad();
      this.reportState();
    }
    if (
      patch.limit === null ||
      (typeof patch.limit === 'string' && (GEARS as readonly string[]).includes(patch.limit))
    ) {
      this.limit = patch.limit as BoatGear | null;
      sim.cap = this.swamp.swamped ? 'rest' : this.limit;
    }
    if (typeof patch.gear === 'string' && (GEARS as readonly string[]).includes(patch.gear)) {
      sim.setGear(patch.gear as BoatGear);
      this.reportState();
    }
    const s = num(patch.s);
    if (s !== null) sim.state.s = Math.min(Math.max(s, 0), sim.spline.length);
    const o = num(patch.offset);
    if (o !== null)
      sim.state.offset = Math.max(-sim.profile.maxOffset, Math.min(sim.profile.maxOffset, o));
    const h = num(patch.hardLeft);
    if (h !== null) sim.state.hardLeft = Math.max(0, Math.min(sim.profile.hardSeconds, h));
  }

  step(dt: number): void {
    const sim = this.sim;
    if (!sim) return;
    const t0 = performance.now();
    const e = this.engine;
    const intent = this.intent;
    const p = this.player;
    if (this.seated && p && p.seat === this.seat) {
      const si = p.seatIntent;
      intent.steer = si.steer;
      intent.paceUp = si.paceUp;
      intent.paceDown = si.paceDown;
      intent.hard = si.hard;
      intent.low = si.low;
    } else {
      if (this.seated) {
        // A teleport took the player out; the boat stays where it is.
        this.seated = false;
        e.controls.set(BOAT_LOCK, null);
      }
      Object.assign(intent, this.debugIntent);
      this.debugIntent.paceUp = this.debugIntent.paceDown = false;
    }
    sim.weather = this.weather;
    // E-20: load, the hull's depth and the swamping clock (a swamped boat only wallows).
    this.load = this.currentLoad();
    const sinkTarget = sinkAt(sim.profile, this.load);
    this.sink += Math.max(-SINK_RATE * dt, Math.min(SINK_RATE * dt, sinkTarget - this.sink));
    if (stepSwamp(this.swamp, sim.profile, this.load, this.weather, dt)) {
      e.bus.emit('boat.swamped', { load: Math.round(this.load) });
      log.info(`boat swamped with ${Math.round(this.load)} aboard`);
    }
    sim.cap = this.swamp.swamped ? 'rest' : this.limit;
    const ev = sim.step(intent, dt);
    Object.assign(this.prevPose, this.pose);
    this.poseNow();
    this.updateSeat(false);
    if (this.seated && p) p.syncSeat();

    this.reportState();
    const noise = sim.noise;
    if (noise !== this.lastNoise) {
      this.lastNoise = noise;
      e.bus.emit('boat.gear', { gear: sim.state.effective, holdLow: sim.state.holdLow, noise });
    }
    if (ev.stroke)
      e.bus.emit('boat.stroke', {
        gear: sim.state.effective,
        x: r3(this.pose.x),
        z: r3(this.pose.z),
      });
    if (ev.exhausted) e.bus.emit('boat.exhausted', { recoverSeconds: sim.profile.recoverSeconds });
    if (ev.arrived) e.bus.emit('boat.arrived', { x: r3(this.pose.x), z: r3(this.pose.z) });

    // E-20: a lit lantern shows the boat from far off, held low or not.
    const sight = this.lantern
      ? Math.max(sim.sightRadius(), LANTERN_SIGHT[this.weather])
      : sim.sightRadius();
    const notices = this.detection.update(
      this.pose.x,
      this.pose.z,
      sim.audibleRadius(),
      sight,
      speedOfSound(this.celsius),
      this.watcherSource(),
      dt,
    );
    for (const n of notices) {
      e.bus.emit('boat.noticed', { by: n.by, how: n.how, distance: r3(n.distance) });
      if (this.missionDetections) e.bus.emit('mission.event', { type: 'detected' } as MissionEvent);
    }
    const us = (performance.now() - t0) * 1000;
    this.stepUs = this.stepUs === 0 ? us : this.stepUs * 0.95 + us * 0.05;
  }

  capture(): BoatSave | null {
    const sim = this.sim;
    if (!sim) return null;
    return {
      points: sim.spline.points.map((p) => ({ x: p.x, z: p.z })),
      profile: this.profileId,
      overrides: structuredClone(this.overrides),
      waterY: this.waterY,
      weather: this.weather,
      seated: this.seated,
      state: { ...sim.state },
      load: this.loadFixed,
      swamp: { ...this.swamp },
      lantern: this.lantern,
      limit: this.limit,
      riders: this.riders
        ? { crew: [...this.riders.crew], passengers: [...this.riders.passengers] }
        : null,
      sink: this.sink,
    };
  }

  /** Restores a capture exactly; null removes the boat (a checkpoint taken ashore). */
  restore(save: BoatSave | null): void {
    if (!save) {
      this.leave();
      return;
    }
    this.weather = save.weather;
    this.board({
      route: save.points,
      profile: save.profile,
      overrides: save.overrides,
      waterY: save.waterY,
      seatPlayer: save.seated,
      ...(save.load !== undefined && save.load !== null ? { load: save.load } : {}),
      ...(save.limit ? { limit: save.limit } : {}),
      ...(save.riders ? { crew: save.riders.crew, passengers: save.riders.passengers } : {}),
    });
    const sim = this.sim as BoatSim;
    sim.state = { ...save.state };
    // E-20 (older saves have none of these: dry, unlit, no riders).
    this.swamp.meter = save.swamp?.meter ?? 0;
    this.swamp.swamped = save.swamp?.swamped ?? false;
    if (save.lantern !== undefined) this.setLantern(save.lantern);
    this.sink = save.sink ?? sinkAt(sim.profile, this.load);
    sim.cap = this.swamp.swamped ? 'rest' : this.limit;
    this.poseNow();
    Object.assign(this.prevPose, this.pose);
    this.lastNoise = sim.noise;
    this.updateSeat(true);
    if (this.seated && this.player) this.player.sit(this.seat);
    this.reportState();
  }

  view(): BoatStateView {
    const sim = this.sim;
    const st = sim?.state;
    const watchers = [...this.detection.status.values()].map((w) => ({
      id: w.id,
      distance: r3(w.distance),
      heard: w.heard,
      seen: w.seen,
    }));
    return {
      aboard: sim !== null,
      profile: sim ? this.profileId : null,
      length: sim ? r3(sim.spline.length) : 0,
      s: st ? r3(st.s) : 0,
      progress: sim && st ? r3(st.s / sim.spline.length) : 0,
      offset: st ? r3(st.offset) : 0,
      speed: st ? r3(st.speed) : 0,
      lateral: st ? r3(st.lateral) : 0,
      gear: st?.gear ?? 'rest',
      effective: st?.effective ?? 'rest',
      holdLow: st?.holdLow ?? false,
      noise: sim?.noise ?? 'rest',
      audible: sim ? r3(sim.audibleRadius()) : 0,
      sight: sim ? r3(sim.sightRadius()) : 0,
      hardLeft: st ? r3(st.hardLeft) : 0,
      recoverLeft: st ? r3(st.recoverLeft) : 0,
      strokes: st ? Math.floor(st.stroke) : 0,
      pos: [r3(this.pose.x), r3(this.pose.y), r3(this.pose.z)],
      yawDeg: r3(this.pose.yaw * DEG),
      pitchDeg: r3(this.pose.pitch * DEG),
      rollDeg: r3(this.pose.roll * DEG),
      arrived: st?.arrived ?? false,
      weather: this.weather,
      seated: this.seated,
      load: r3(this.load),
      capacity: sim ? sim.profile.capacity : 0,
      freeboard: sim ? r3(sim.profile.freeboard.empty - this.sink) : 0,
      swamp: r3(this.swamp.meter),
      swamped: this.swamp.swamped,
      lantern: this.lantern,
      limit: this.limit,
      crew: this.riders?.crew.length ?? 0,
      passengers: this.riders?.passengers.length ?? 0,
      watchers,
      heardCount: this.detection.heardCount,
      seenCount: this.detection.seenCount,
      stepUs: r3(this.stepUs),
    };
  }

  // --- internals -----------------------------------------------------------------

  /** Men aboard: the scripted number, else the NPC side's seated passengers. */
  private currentLoad(): number {
    return this.loadFixed ?? this.loadSource?.() ?? 0;
  }

  /** Waterline pose of the boat, lowered by the load (the hull sits deeper, the seat with it). */
  private poseNow(): void {
    this.sim?.pose(this.waterY - this.sink, this.pose);
  }

  /** Lights or puts out the lantern; a change is reported to the mission and the bus. */
  setLantern(lit: boolean): void {
    if (lit === this.lantern) return;
    this.lantern = lit;
    this.engine.bus.emit('boat.lantern', { lit });
    this.reportState();
  }

  private seatList(): { crew: Seat[]; passenger: Seat[] } | null {
    const sim = this.sim;
    if (!sim) return null;
    if (!this.seats || this.seats.id !== sim.profile.id) {
      this.seats = {
        id: sim.profile.id,
        crew: crewSeats(sim.profile),
        passenger: passengerSeats(sim.profile),
      };
    }
    return this.seats;
  }

  /** Where rider `index` of `kind` sits now (the NPC world calls this every step). */
  private seatNow(kind: RiderKind, index: number, out: SeatWorld): boolean {
    const list = this.seatList();
    if (!list) return false;
    const seats = kind === 'crew' ? list.crew : list.passenger;
    // More riders than seats stack on the last seat rather than stand on the shore.
    const seat = seats[Math.min(index, seats.length - 1)];
    if (!seat) return false;
    // E-34: a rower leans with the stroke while the oars work.
    const st = this.sim?.state;
    const lean =
      seat.rowing && st && !st.holdLow && st.effective !== 'rest' ? crewSway(st.stroke, true) : 0;
    seatWorld(this.pose, seat, out, lean);
    return true;
  }

  /** Seats the profile offers (debug, tests). */
  seatCounts(): { crew: number; passengers: number } {
    const list = this.seatList();
    return { crew: list?.crew.length ?? 0, passengers: list?.passenger.length ?? 0 };
  }

  private seatPlayer(): void {
    const p = this.player;
    if (!p) return;
    this.seated = true;
    // Face the bow on boarding; mouse look is free from there.
    p.heading = this.seat.pose.yaw;
    p.pitch = 0;
    p.sit(this.seat);
  }

  private resolveRoute(route: BoardSpec['route']): XZ[] {
    if (typeof route !== 'string') return route.map((p) => ({ x: p.x, z: p.z }));
    if (!this.engine.hasCommand('mission.path'))
      throw new Error(`boat route ${route}: no mission loaded to resolve it`);
    const path = this.engine.command('mission.path', route) as PathDef | null;
    if (!path) throw new Error(`boat route ${route}: no such path in the mission`);
    if (path.loop) log.warn(`boat route ${route} is a loop; the boat runs it once`);
    return path.points.map((p) => ({ x: p.x, z: p.z }));
  }

  /** Seat pose from the boat pose: the seat offset turned by yaw, lifted by pitch and roll. */
  private updateSeat(snap: boolean): void {
    const sim = this.sim;
    if (!sim) return;
    const prof = sim.profile;
    const s = this.seat;
    if (!snap) Object.assign(s.prevPose, s.pose);
    const b = this.pose;
    const fx = Math.sin(b.yaw);
    const fz = -Math.cos(b.yaw);
    const sx = prof.seat.x;
    const sz = prof.seat.z;
    const q = s.pose;
    // Forward (fx, fz), starboard (-fz, fx).
    q.x = b.x + fx * sz - fz * sx;
    q.z = b.z + fz * sz + fx * sx;
    q.y = b.y + prof.seat.y + sz * Math.sin(b.pitch) - sx * Math.sin(b.roll);
    q.yaw = b.yaw;
    q.pitch = b.pitch;
    q.roll = b.roll;
    q.eye = sim.state.holdLow ? prof.eyeLow : prof.eye;
    if (snap) Object.assign(s.prevPose, q);
  }

  private changed(): void {
    for (const fn of this.listeners) fn(this);
  }

  /** Tells the mission-state listeners when aboard, low or the order changed. */
  private reportState(): void {
    const r = this.reported;
    const st = this.sim?.state;
    const aboard = st !== undefined;
    const low = st?.holdLow ?? false;
    const gear = st?.gear ?? 'rest';
    const load = Math.round(this.load);
    const swamped = this.swamp.swamped;
    const lantern = this.lantern;
    if (
      r.aboard === aboard &&
      r.low === low &&
      r.gear === gear &&
      r.load === load &&
      r.swamped === swamped &&
      r.lantern === lantern
    )
      return;
    r.aboard = aboard;
    r.low = low;
    r.gear = gear;
    r.load = load;
    r.swamped = swamped;
    r.lantern = lantern;
    for (const fn of this.stateListeners) fn({ aboard, low, gear, load, swamped, lantern });
  }

  private buildPanel(ui: DebugControls): void {
    ui.text('aboard', () =>
      this.sim ? `${this.profileId}${this.seated ? ' (seated)' : ''}` : 'no',
    );
    ui.text('order / rowed', () => {
      const st = this.sim?.state;
      return st ? `${st.gear} / ${st.holdLow ? 'low' : st.effective}` : '-';
    });
    ui.text('speed m/s', () => (this.sim ? this.sim.state.speed.toFixed(2) : '-'));
    ui.text('progress', () => {
      const sim = this.sim;
      return sim
        ? `${sim.state.s.toFixed(1)} / ${sim.spline.length.toFixed(1)} m${sim.state.arrived ? ' (arrived)' : ''}`
        : '-';
    });
    ui.text('offset m', () => (this.sim ? this.sim.state.offset.toFixed(2) : '-'));
    ui.text('hard left / recover s', () => {
      const st = this.sim?.state;
      return st ? `${st.hardLeft.toFixed(1)} / ${st.recoverLeft.toFixed(1)}` : '-';
    });
    ui.text('audible / sight m', () =>
      this.sim
        ? `${this.sim.audibleRadius().toFixed(0)} / ${this.sim.sightRadius().toFixed(0)}`
        : '-',
    );
    ui.text('bob', () =>
      this.sim
        ? `heave ${this.sim.state.heave.toFixed(3)} m, pitch ${(this.pose.pitch * DEG).toFixed(2)}, roll ${(this.pose.roll * DEG).toFixed(2)} deg`
        : '-',
    );
    ui.text(
      'watchers',
      () =>
        [...this.detection.status.values()]
          .map(
            (w) =>
              `${w.id} ${w.distance.toFixed(0)} m${w.heard ? ' heard' : ''}${w.seen ? ' seen' : ''}`,
          )
          .join('; ') || '-',
    );
    ui.number('step us', () => r3(this.stepUs));
    // E-20: crew, load, swamping, lantern, ice cap.
    ui.text('riders crew / passengers', () => {
      const c = this.seatCounts();
      return `${this.riders?.crew.length ?? 0} / ${this.riders?.passengers.length ?? 0} targets (seats ${c.crew} / ${c.passengers})`;
    });
    ui.text('load / capacity', () =>
      this.sim
        ? `${this.load.toFixed(0)} / ${this.sim.profile.capacity} (max ${this.sim.profile.maxLoad})`
        : '-',
    );
    ui.text('gunwale m / swamp', () =>
      this.sim
        ? `${(this.sim.profile.freeboard.empty - this.sink).toFixed(3)} / ${(this.swamp.meter * 100).toFixed(0)} percent${this.swamp.swamped ? ' SWAMPED' : ''}`
        : '-',
    );
    ui.toggle(
      'lantern lit',
      () => this.lantern,
      (v) => this.setLantern(v),
    );
    const load = ui.folder('Load and ice (E-20)');
    for (const n of [0, 12, 20, 30, 35, 40, 45])
      load.button(`load ${n}`, () => this.set({ load: n }));
    load.button('load from riders', () => this.set({ load: null }));
    for (const g of ['slow', 'steady', 'hard'] as const)
      load.button(`limit ${g}`, () => this.set({ limit: g }));
    load.button('limit off', () => this.set({ limit: null }));
    load.button('bail out', () => {
      this.swamp.meter = 0;
      this.swamp.swamped = false;
      if (this.sim) this.sim.cap = this.limit;
      this.reportState();
    });

    const orders = ui.folder('Orders');
    for (const g of GEARS) orders.button(g, () => this.sim?.setGear(g));
    orders.toggle(
      'hold low (no player)',
      () => this.debugIntent.low,
      (v) => (this.debugIntent.low = v),
    );
    orders.button('leave boat', () => this.leave());

    const world = ui.folder('World');
    const weathers: Weather[] = ['clear', 'overcast', 'rain', 'storm', 'fog', 'snow'];
    for (const w of weathers) world.button(`weather ${w}`, () => this.set({ weather: w }));
    world.number(
      'air C',
      () => this.celsius,
      (v) => (this.celsius = v),
      { min: -10, max: 35, step: 1 },
    );

    const tune = ui.folder('Profile (this boarding)');
    const num = (
      label: string,
      key:
        | 'slow'
        | 'steady'
        | 'hard'
        | 'accelSeconds'
        | 'stopSeconds'
        | 'hardSeconds'
        | 'recoverSeconds'
        | 'maxOffset'
        | 'holdLowDrift',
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
    num('slow m/s', 'slow', 0.2, 3, 0.05);
    num('steady m/s', 'steady', 0.5, 4, 0.05);
    num('hard m/s', 'hard', 0.5, 5, 0.05);
    num('accel s', 'accelSeconds', 0.5, 10, 0.25);
    num('stop s', 'stopSeconds', 0.5, 10, 0.25);
    num('hard s', 'hardSeconds', 5, 120, 5);
    num('recover s', 'recoverSeconds', 5, 60, 1);
    num('max offset m', 'maxOffset', 2, 40, 1);
    num('low drift m/s', 'holdLowDrift', 0, 1, 0.05);
  }
}
