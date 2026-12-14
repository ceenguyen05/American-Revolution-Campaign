/**
 * Engine adapter for the mission runtime (E-06). Hooks a `MissionRuntime` into the fixed
 * step, the time channels (pause skips ticks; choices drive the engine's bullet-time) and
 * the event bus. Real world and UI pieces plug in through `options.world` / `options.ui`;
 * until they exist the stub backend logs every call.
 *
 * Any system can report a world fact without importing the runtime:
 *   engine.bus.emit('mission.event', { type: 'interact', target: 'm-roll' });
 * Bus events are delivered at the end of the frame, so they reach the runtime one tick
 * later than `host.push()`; systems that need step-exact timing call `push()` directly.
 *
 * Input (ADR 0012 S-41, E-07b): two `engine.controls` sources nest. 'mission' holds move,
 * fire and interact while the runtime holds (look too during a cutscene); 'mission-choice'
 * holds move, fire, interact and look while a choice card is open and frees the cursor so
 * the card can be clicked. Ending one never frees what the other still holds. A third,
 * 'mission-ended' (E-16), holds everything and keeps the cursor free from the moment the
 * mission ends (the outcome screen owns it) until a checkpoint restore resumes play or the
 * host is disposed, so a click on the outcome screen never takes pointer lock.
 *
 * Checkpoints: the player's musket (when the scene has one) rides in
 * `WorldSnapshot.systems.musket` and comes back exactly, mid-reload included; the boat
 * (E-14) rides in `systems.boat` (null when ashore) and comes back mid-stroke.
 *
 * Boats (E-14b, ADR 0015): when the mission's data has a `boat` action the host loads the
 * boat chunk at once (MissionBoatLink), runs script orders on it and feeds `boatState`
 * events to the runtime (the `boatLow` condition). The boat steps after physics and the
 * player, so it reads the seated input of the same step; its events reach the runtime on
 * the next tick, like every pushed event. Missions without a boat action never load it.
 *
 * Horses (E-10, E-10a): when the mission rides (a role with `mount`, or any `horse` action,
 * ADR 0018), the host loads the horse chunk at once (MissionHorseLink). A mounted segment role seats the player when its
 * `switchRole` completes (at the segment spawn); a role on foot steps down; a main role
 * with a mount starts on foot with its horse waiting beside the player (E mounts). The
 * link feeds `playerMounted` and counts each fall of the ridden horse as a `friendlyLoss`
 * (`losses`, ADR 0012 S-3). The horse rides in `systems.horse` (null on foot) and
 * `WorldSnapshot.player.mounted` follows it. Script `horse` actions place a riderless horse
 * at a marker or zone, seat the player or step them down; a placed horse rides in the same
 * checkpoint slot. Zones with `footing` in the loaded stage are the horse's bad ground (laid
 * again on every stage load). Missions that never ride never load it.
 *
 * NPCs (E-11a): when the mission has actors or groups, the host loads the NPC chunk at once
 * (MissionNpcLink). Script `setBehavior`, `spawnGroup`, `despawnGroup`, `setAlertness`,
 * `casualty`, the hour and weather of `setEnvironment`, stage loads and role switches reach
 * it; it reports zone facts (the player, actors, groups) and `spotted` facts to the runtime
 * and rides in `systems.npc`.
 */
import type { Engine } from '../../core/engine';
import { log } from '../../core/log';
import { holdSim } from './sim-hold';
import { MissionRuntime, type MissionSummary } from '../../missions/runtime';
import type {
  CheckpointData,
  MissionEvent,
  MissionResult,
  MissionUi,
  MissionWorld,
  WorldSnapshot,
} from '../../missions/runtime-api';
import type {
  BoatOrder,
  CaptionLine,
  HorseOrder,
  MissionDef,
  ObjectiveState,
  RoleDef,
  PairOrder,
} from '../../missions/schema';
import { missionUsesBoat, missionUsesHorse } from '../../missions/validate';
import type { BoatSave } from '../boat/boat-system';
import type { HorseSave } from '../horse/horse-system';
import { defaultRoundsFor, firearmInLoadout, roleIsArmed } from '../weapons/musket-tuning';
import type { PlayerMusketSave } from '../weapons/player-musket';
import { MissionBoatLink } from './boat-link';
import { MissionHorseLink } from './horse-link';
import { MissionNpcLink, missionUsesNpcs } from './npc-link';
import type { NpcSave } from '../npc/npc-world';
import { registerMissionPanel } from './debug-panel';
import { resolvePlayerLook, type PlayerLook, type PlayerSex } from './player-look';
import { StubMissionBackend } from './stub-backend';

declare module '../../core/game-events' {
  interface GameEvents {
    /** Inbound: a world fact for the running mission (zones, deaths, interact, shots...). */
    'mission.event': MissionEvent;
    'mission.objective': { id: string; state: ObjectiveState };
    'mission.checkpoint': { id: string };
    'mission.choice': { node: string; option: string | null };
    /** E-21b: a mission meter moved (heat, thirst); value 0 to 1. The HUD reads it. */
    'mission.meter': { id: string; label: string; value: number };
    'mission.ended': { outcome: string; kind: string; grade: string | null };
    /** E-24: the first frame is revealed and the mission clock (held until now) runs. */
    'mission.revealed': { missionId: string; byTimeout: boolean };
    /** E-27: the player's body and outfit (a `sex: 'choice'` role resolved); level dresses it. */
    'mission.look': PlayerLook & { role: string };
  }
}

/** Control-lock sources this host owns. */
export const HOLD_LOCK = 'mission';
export const CHOICE_LOCK = 'mission-choice';
/** E-16: held while the mission has ended (the outcome screen owns the cursor). */
export const END_LOCK = 'mission-ended';
/** E-24: the name of the sim hold a mission keeps until its first frame is revealed. */
export const REVEAL_HOLD = 'mission-reveal';
/**
 * Longest the reveal hold lasts, real seconds. The hold ends here on its own (with a log
 * line) so a loading screen that never reports cannot freeze the mission for good.
 */
export const REVEAL_HOLD_MAX_SECONDS = 45;
/** `WorldSnapshot.systems` key of the player's musket. */
export const MUSKET_SYSTEM = 'musket';
/** `WorldSnapshot.systems` key of the boat (E-14; matches boat-system.ts BOAT_SYSTEM). */
export const BOAT_SYSTEM_KEY = 'boat';
/** `WorldSnapshot.systems` key of the horse (E-10; matches horse-system.ts HORSE_SYSTEM). */
export const HORSE_SYSTEM_KEY = 'horse';
/** `WorldSnapshot.systems` key of the NPCs (E-11a; matches npc-system.ts NPC_SYSTEM). */
export const NPC_SYSTEM_KEY = 'npc';
/** The level's own durable state: the water surface, the packhorse string. */
export const LEVEL_SYSTEM_KEY = 'level';
/** The NPC boats of the level (src/gameplay/boat/npc-boats.ts). */
export const NPC_BOATS_SYSTEM_KEY = 'npcBoats';

/** Sound hook (AU-01). The host calls it alongside the world, never instead of it. */
export interface MissionAudioHook {
  /** ADR 0012 S-15: a script `playSound`; `at` is a marker or zone id (positional). */
  playSound(sound: string, at?: string, loop?: boolean): void;
  /** Ends a looping bed (`playSound` with `loop`). */
  stopSound?(sound: string): void;
  /** A cutscene began (the intro included: inside `mission.load`, before the first tick). */
  cutsceneStarted(id: string): void;
  /** A cutscene finished or was skipped; also sent on unload for one still playing. */
  cutsceneEnded(id: string): void;
}

/**
 * Level-assembly listeners (L-01): called after the world has had the call, never instead of it,
 * and a throw in one is logged, never fatal. The level layer turns the hour into the sky, shows
 * and hides the pick-up props of shown markers, and moves the camera for cutscenes.
 */
export interface MissionObservers {
  setEnvironment?(change: { weather?: string; hour?: number; transitionSeconds: number }): void;
  /** The water surface moves to `level` over `seconds` (the level's plane). */
  setWater?(level: number, seconds: number, body?: string): void;
  showMarker?(id: string): void;
  hideMarker?(id: string): void;
  /** A cutscene began (true) or ended (false); the intro too, inside `mission.load`. */
  cutscene?(id: string, started: boolean): void;
}

export interface MissionHostOptions {
  /** Real world hooks; defaults to the stub backend. */
  world?: MissionWorld;
  /** Real UI hooks; defaults to the stub backend. */
  ui?: MissionUi;
  /**
   * Caption player (UI-01): when set, `MissionWorld.playDialogue` goes here and the stub
   * (or `world`) keeps everything else. Completes when the last line has gone; that sets
   * `dialogueDone`.
   */
  captions?: (lines: CaptionLine[]) => PromiseLike<void>;
  /** Settings choice timer (s); null = off. Default 15. */
  choiceTimerSeconds?: number | null;
  skipIntro?: boolean;
  /**
   * E-24: keep the whole simulation held, the intro clock included, from `start()` until
   * `reveal()` (the loading screen came down and the first frame is on screen), so the intro
   * cutscene, the NPCs and the mission timers do not run while the scene loads. Ends by
   * itself after `REVEAL_HOLD_MAX_SECONDS` of real time. Default false.
   */
  holdUntilReveal?: boolean;
  /** Stage the world has loaded at start (default the first). */
  loadedStage?: string;
  /** Let the stub's choice timer expire in real time. Default: on, except in `?test=1`. */
  autoHesitate?: boolean;
  onCheckpoint?: (data: CheckpointData) => void;
  onEnd?: (result: MissionResult) => void;
  /** Cartridges for roles without `rounds`; default the main role's musket value. */
  defaultRounds?: number;
  /** Mission sounds and cutscene starts and ends (AU-01). No sound calls when absent. */
  audio?: MissionAudioHook;
  /** Level-assembly listeners (L-01). */
  observers?: MissionObservers;
  /** E-27: the body the player picked for a `sex: 'choice'` role (`SaveData.sexPick`). */
  sexPick?: PlayerSex;
  /**
   * Leaves pointer lock when a choice card opens. Default: `document.exitPointerLock()`
   * when the page holds the lock (no-op without a DOM).
   */
  releasePointer?: () => void;
}

export interface MissionHostState extends MissionSummary {
  /** E-24: the simulation is held until the first frame is revealed. */
  awaitingReveal: boolean;
  flags: Record<string, unknown>;
  objectives: Record<string, ObjectiveState>;
  timers: Record<string, number>;
  stats: MissionResult['stats'] | null;
}

export class MissionHost {
  readonly runtime: MissionRuntime;
  /** Present when either hook set is the stub. */
  readonly stub: StubMissionBackend | null;
  /** Runtime tick cost, exponential average (ms). */
  tickMs = 0;
  private readonly skipIntro: boolean;
  private readonly holdUntilReveal: boolean;
  /** The reveal hold is in force (set in `start()`, cleared by `reveal()`, timeout or dispose). */
  private revealHeld = false;
  private revealWaited = 0;
  private readonly removers: Array<() => void> = [];
  /** Cutscenes started and not yet finished (they also lock mouse look). */
  private cutscenes = 0;
  private lockKey = '';
  /** The end lock is in force (E-16). */
  private endLocked = false;
  /** A choice card is open (between setChoiceFreeze true and false). */
  private choiceOpen = false;
  private disposed = false;
  /** E-27: the player's body and outfit now (the role's, with the pick applied). */
  private sexPick: PlayerSex | null;
  private playerLook: PlayerLook;
  /** Cutscene ids started and not yet ended, for the audio hook (ended on dispose). */
  private readonly playing = new Map<string, number>();
  private readonly audio: MissionAudioHook | undefined;
  private readonly observers: MissionObservers | undefined;
  private readonly releasePointer: () => void;
  /** Present when the mission's data uses a `boat` action (ADR 0015). */
  private readonly boat: MissionBoatLink | null;
  /** Present when a role of the mission rides (E-10). */
  private readonly horse: MissionHorseLink | null;
  /** Present when the mission has actors or groups (E-11a). */
  private readonly npc: MissionNpcLink | null;

  constructor(
    private readonly engine: Engine,
    readonly def: MissionDef,
    options: MissionHostOptions = {},
  ) {
    this.audio = options.audio;
    this.sexPick = options.sexPick ?? null;
    this.currentRole = def.role;
    this.playerLook = resolvePlayerLook(def.role, this.sexPick);
    this.observers = options.observers;
    this.releasePointer = options.releasePointer ?? exitDocumentPointerLock;
    this.boat = missionUsesBoat(def)
      ? new MissionBoatLink(
          engine,
          (event) => this.runtime.push(event),
          () => this.npc,
        )
      : null;
    this.horse = missionUsesHorse(def)
      ? new MissionHorseLink(engine, (event) => this.runtime.push(event), def, options.loadedStage)
      : null;
    this.npc = missionUsesNpcs(def)
      ? new MissionNpcLink(engine, (event) => this.runtime.push(event), def, options.loadedStage)
      : null;
    const needStub = !options.world || !options.ui;
    this.stub = needStub
      ? new StubMissionBackend(def, {
          now: () => engine.loop.totalSteps,
          autoHesitate: options.autoHesitate ?? !engine.flags.test,
        })
      : null;
    const baseWorld = options.world ?? (this.stub as StubMissionBackend).world;
    const captions = options.captions;
    const world = withEngineFreeze(
      captions
        ? { ...delegate(baseWorld), playDialogue: (lines) => captions([...lines]) }
        : baseWorld,
      engine,
      {
        cutscene: (delta, id) => this.onCutscene(delta, id),
        choice: (active) => this.setChoiceLock(active),
        sound: (sound, at) => {
          const a = this.audio;
          if (a) safely(() => (at === undefined ? a.playSound(sound) : a.playSound(sound, at)));
        },
        soundLoop: (sound, at) => {
          const a = this.audio;
          if (a) safely(() => a.playSound(sound, at, true));
        },
        soundStop: (sound) => {
          const a = this.audio;
          if (a) safely(() => a.stopSound?.(sound));
        },
        push: (event) => this.runtime.push(event),
        boat: this.boat,
        horse: this.horse,
        npc: this.npc,
        observers: this.observers,
        look: (role) => this.setLook(role),
      },
    );
    const ui = withBusEvents(options.ui ?? (this.stub as StubMissionBackend).ui, engine);
    const runtimeOptions: ConstructorParameters<typeof MissionRuntime>[1] = {
      world,
      ui,
      // E-07: roles without `rounds` start with the main role's musket default.
      defaultRounds: options.defaultRounds ?? defaultRoundsFor(def.role.loadout),
      onCheckpoint: (data) => {
        engine.bus.emit('mission.checkpoint', { id: data.checkpointId });
        options.onCheckpoint?.(data);
      },
      onEnd: (result) => {
        // E-16: the cursor stays free from here (an end inside a frame-time completion too).
        this.updateControlLock();
        engine.bus.emit('mission.ended', {
          outcome: result.outcome,
          kind: result.kind,
          grade: result.grade ?? null,
        });
        options.onEnd?.(result);
      },
    };
    if (options.choiceTimerSeconds !== undefined) {
      runtimeOptions.choiceTimerSeconds = options.choiceTimerSeconds;
    }
    if (options.loadedStage !== undefined) runtimeOptions.loadedStage = options.loadedStage;
    this.runtime = new MissionRuntime(def, runtimeOptions);
    // E-11c: the NPCs read flags such as `at-wall` for the player's exposure.
    this.npc?.setFlagReader((flag) => this.runtime.flag(flag));
    this.skipIntro = options.skipIntro ?? false;
    this.holdUntilReveal = options.holdUntilReveal ?? false;

    this.removers.push(
      engine.addStepSystem('mission', (_world, dt) => {
        if (engine.time.isPaused || this.revealHeld) return;
        world.settle();
        this.stub?.advance(dt);
        const t0 = performance.now();
        this.runtime.tick(dt);
        this.updateControlLock();
        const ms = performance.now() - t0;
        this.tickMs = this.tickMs === 0 ? ms : this.tickMs * 0.95 + ms * 0.05;
      }),
      engine.addFrameSystem('mission-ui', (_alpha, time) => {
        if (this.revealHeld) {
          this.revealWaited += time.realDt;
          if (this.revealWaited >= REVEAL_HOLD_MAX_SECONDS) {
            log.warn(`mission ${this.def.id}: reveal never came, the clock starts anyway`);
            this.releaseReveal(true);
          }
        }
        this.stub?.frame(time.realDt);
        // Test mode stays step-exact: completions wait for the next fixed step.
        if (!engine.flags.test) this.runtime.pump();
      }),
      engine.bus.on('mission.event', (e) => this.runtime.push(e)),
      engine.addStateSection('mission', () => this.hostState()),
      registerMissionPanel(engine, this),
    );
  }

  start(): void {
    // E-24: hold first, so not one step of the intro runs before the reveal.
    if (this.holdUntilReveal) {
      this.revealHeld = true;
      this.revealWaited = 0;
      holdSim(this.engine, REVEAL_HOLD, true);
    }
    if (this.engine.hasCommand('musket.set')) {
      // E-21b: the role's firearm (the rifle of M17) sets the piece's make and tuning.
      const item = firearmInLoadout(this.def.role.loadout)?.id;
      this.engine.command('musket.set', {
        weather: this.def.environment.weather,
        // E-20: a role with no firearm and no rounds has empty hands.
        armed: roleIsArmed(this.def.role),
        // E-23: the outfit picks the first-person arms (E-27: the cut for the picked body).
        outfit: this.playerLook.outfit,
        // E-24: a loadout with a bayonet lets the player fix it (B) and thrust (F).
        bayonet: this.def.role.loadout.includes('bayonet'),
        ...(item !== undefined ? { item } : {}),
      });
    }
    this.announceLook(this.def.role.title);
    // E-14: rain cuts the boat's audible radii; fog and rain cut its sight radius.
    if (this.engine.hasCommand('boat.set')) {
      this.engine.command('boat.set', { weather: this.def.environment.weather });
    }
    // E-10: a main role with a mount starts on foot beside its horse.
    this.horse?.start(this.def.role);
    this.runtime.start({ skipIntro: this.skipIntro });
    this.updateControlLock();
    log.info(`mission ${this.def.id} started`);
  }

  /**
   * E-24: the first frame is revealed (the loading screen is down); the held clock starts.
   * Returns false when there was nothing to release (no hold, or already released).
   */
  reveal(): boolean {
    return this.releaseReveal(false);
  }

  /** True while the reveal hold keeps the simulation still. */
  get awaitingReveal(): boolean {
    return this.revealHeld;
  }

  private releaseReveal(byTimeout: boolean): boolean {
    if (!this.revealHeld) return false;
    this.revealHeld = false;
    holdSim(this.engine, REVEAL_HOLD, false);
    this.engine.bus.emit('mission.revealed', { missionId: this.def.id, byTimeout });
    return true;
  }

  /**
   * ADR 0012 S-41: while the runtime holds (cutscene, card, stage load, role switch) the
   * player cannot move, fire or interact. Look stays free except during a cutscene.
   */
  updateControlLock(): void {
    const ended = this.runtime.phase === 'ended';
    if (ended !== this.endLocked && !this.disposed) {
      this.endLocked = ended;
      this.engine.controls.set(
        END_LOCK,
        ended ? { move: true, fire: true, interact: true, look: true, pointer: true } : null,
      );
      if (ended) safely(this.releasePointer);
    }
    const holds = this.runtime.holdCount;
    if (holds === 0) this.cutscenes = 0;
    const look = holds > 0 && this.cutscenes > 0;
    const key = holds > 0 ? (look ? 'hold+look' : 'hold') : '';
    if (key === this.lockKey) return;
    this.lockKey = key;
    this.engine.controls.set(
      HOLD_LOCK,
      holds > 0 ? { move: true, fire: true, interact: true, look } : null,
    );
  }

  /** Resolves once the boat chunk is attached; null for a mission without boats. */
  get boatReady(): Promise<void> | null {
    return this.boat?.ready ?? null;
  }

  /** True once the boat chunk is attached (false for a mission without boats). */
  get boatLoaded(): boolean {
    return this.boat?.loaded ?? false;
  }

  /** Resolves once the horse chunk is attached; null for a mission without horses. */
  get horseReady(): Promise<void> | null {
    return this.horse?.ready ?? null;
  }

  /** True once the horse chunk is attached (false for a mission without horses). */
  get horseLoaded(): boolean {
    return this.horse?.loaded ?? false;
  }

  /** Resolves once the NPC chunk is attached; null for a mission without NPCs. */
  get npcReady(): Promise<void> | null {
    return this.npc?.ready ?? null;
  }

  /** True once the NPC chunk is attached (false for a mission without NPCs). */
  get npcLoaded(): boolean {
    return this.npc?.loaded ?? false;
  }

  /** True while the choice-card lock is in force. */
  get choiceLocked(): boolean {
    return this.choiceOpen;
  }

  /** Queues a world event for the next tick (step-exact). */
  push(event: MissionEvent): void {
    this.runtime.push(event);
  }

  /** E-27: the player's body and outfit now. */
  get look(): PlayerLook {
    return this.playerLook;
  }

  /** E-27: the player picked a body (the picker, `mission.sex`); the outfit and arms follow. */
  setSex(sex: PlayerSex): PlayerLook {
    this.sexPick = sex;
    this.setLook(this.currentRole);
    return this.playerLook;
  }

  private currentRole: RoleDef;

  private setLook(role: RoleDef): void {
    this.currentRole = role;
    this.playerLook = resolvePlayerLook(role, this.sexPick);
    if (this.engine.hasCommand('musket.set'))
      this.engine.command('musket.set', { outfit: this.playerLook.outfit });
    this.announceLook(role.title);
  }

  private announceLook(role: string): void {
    this.engine.bus.emit('mission.look', { ...this.playerLook, role });
  }

  hostState(): MissionHostState {
    const s = this.runtime.state();
    return {
      ...this.runtime.summary(),
      awaitingReveal: this.revealHeld,
      flags: s.flags,
      objectives: s.objectives,
      timers: s.timers,
      stats: this.runtime.result?.stats ?? null,
    };
  }

  dispose(): void {
    for (const remove of this.removers.splice(0)) remove();
    this.boat?.dispose();
    this.horse?.dispose();
    this.npc?.dispose();
    // Cutscenes still playing end now for the audio (their cues stop); late completions
    // from the old world are ignored.
    const a = this.audio;
    if (a) for (const id of this.playing.keys()) safely(() => a.cutsceneEnded(id));
    const o = this.observers;
    if (o?.cutscene) for (const id of this.playing.keys()) safely(() => o.cutscene?.(id, false));
    this.playing.clear();
    this.disposed = true;
    if (this.revealHeld) {
      this.revealHeld = false;
      holdSim(this.engine, REVEAL_HOLD, false);
    }
    this.engine.controls.set(HOLD_LOCK, null);
    this.engine.controls.set(CHOICE_LOCK, null);
    this.engine.controls.set(END_LOCK, null);
    this.endLocked = false;
    this.choiceOpen = false;
    this.lockKey = '';
    // Never leave the engine in bullet-time.
    this.engine.setChoiceFreeze(false);
  }

  /**
   * E-07b: while a choice card is open the player cannot move, fire, interact or look, and
   * the cursor is freed so the card can be clicked (keys 1 to 4 are the card's own). Ends
   * when the choice resolves for any reason: a pick, the timer running out, hesitation, a
   * checkpoint restore or the mission ending. Pointer lock returns on the next click.
   */
  private setChoiceLock(active: boolean): void {
    if (this.disposed || active === this.choiceOpen) return;
    this.choiceOpen = active;
    this.engine.controls.set(
      CHOICE_LOCK,
      active ? { move: true, fire: true, interact: true, look: true, pointer: true } : null,
    );
    if (active) safely(this.releasePointer);
  }

  private onCutscene(delta: 1 | -1, id: string): void {
    if (this.disposed) return;
    this.cutscenes = Math.max(0, this.cutscenes + delta);
    const n = this.playing.get(id) ?? 0;
    const a = this.audio;
    const o = this.observers;
    if (o?.cutscene) safely(() => o.cutscene?.(id, delta > 0));
    if (delta > 0) {
      this.playing.set(id, n + 1);
      if (a) safely(() => a.cutsceneStarted(id));
    } else if (n > 0) {
      if (n === 1) this.playing.delete(id);
      else this.playing.set(id, n - 1);
      if (a) safely(() => a.cutsceneEnded(id));
    }
  }
}

interface EngineFreezeHooks {
  /** Cutscene start (+1) and end (-1), for the look lock and the audio hook. */
  cutscene(delta: 1 | -1, id: string): void;
  /** Choice card open (true) and closed (false). */
  choice(active: boolean): void;
  /** Script sound, after the world has had it. */
  sound(sound: string, at?: string): void;
  soundLoop(sound: string, at?: string): void;
  soundStop(sound: string): void;
  /** Queues an event for the runtime (rounds catch-up after a restore). */
  push(event: MissionEvent): void;
  /** The mission's boat (ADR 0015), when its data uses one. */
  boat: MissionBoatLink | null;
  /** The mission's horse (E-10), when a role rides. */
  horse: MissionHorseLink | null;
  /** The mission's NPCs (E-11a), when it has actors or groups. */
  npc: MissionNpcLink | null;
  /** Level-assembly listeners (L-01). */
  observers: MissionObservers | undefined;
  /** E-27: a role took over (a segment switch): re-resolve the look. */
  look(role: RoleDef): void;
}

/**
 * Routes the runtime's choice freeze to the engine's time channels as well, reports
 * cutscene starts and ends, choice cards and script sounds to the host, and adds the
 * player's musket to checkpoints.
 *
 * Musket restore rule: the musket's own count is the truth at capture (the runtime hears
 * of a bitten cartridge one frame later through the bus), so the `setPlayerRounds` the
 * runtime sends straight after `restoreWorld` is answered with the saved count, and the
 * runtime is told that count when it differs.
 */
function withEngineFreeze(
  world: MissionWorld,
  engine: Engine,
  hooks: EngineFreezeHooks,
): MissionWorld & { settle(): void } {
  let restoredRounds: number | null = null;
  return {
    spawnGroup: (id) => {
      world.spawnGroup(id);
      hooks.npc?.spawnGroup(id);
    },
    despawnGroup: (id) => {
      world.despawnGroup(id);
      hooks.npc?.despawnGroup(id);
    },
    setBehavior: (t, b) => {
      world.setBehavior(t, b);
      hooks.npc?.setBehavior(t, b);
    },
    setAlertness: (l) => {
      world.setAlertness(l);
      hooks.npc?.setAlertness(l);
    },
    showMarker: (id) => {
      world.showMarker(id);
      const o = hooks.observers;
      if (o?.showMarker) safely(() => o.showMarker?.(id));
    },
    hideMarker: (id) => {
      world.hideMarker(id);
      const o = hooks.observers;
      if (o?.hideMarker) safely(() => o.hideMarker?.(id));
    },
    playDialogue: (lines) => world.playDialogue(lines),
    playCutscene: (id) => {
      hooks.cutscene(1, id);
      return world.playCutscene(id).then(() => hooks.cutscene(-1, id));
    },
    setChoiceFreeze: (active) => {
      engine.setChoiceFreeze(active);
      world.setChoiceFreeze(active);
      hooks.choice(active);
    },
    setEnvironment: (c) => {
      world.setEnvironment(c);
      hooks.npc?.setEnvironment(c);
      const o = hooks.observers;
      if (o?.setEnvironment) safely(() => o.setEnvironment?.(c));
      // Rain and fog raise the musket's misfire chance at once (row 17).
      if (c.weather && engine.hasCommand('musket.set'))
        engine.command('musket.set', { weather: c.weather });
      if (c.weather && engine.hasCommand('boat.set'))
        engine.command('boat.set', { weather: c.weather });
    },
    loadStage: (s) => {
      // E-35: the level swaps its ground by itself once it sees the new stage. Hold the stage
      // load until it has, or the role switch that follows seats the player (on a horse, in a
      // boat) and the level's own placement at the new map's spawn then knocks them out of it.
      // Only a mission with a staged level waits: wrapping the world's promise in a real one for
      // every mission would hold the hand-off back a microtask for nothing (and a synchronous
      // test world could never finish a stage load).
      const loaded = world.loadStage(s);
      const done =
        engine.readSection('level-stage') === undefined
          ? loaded
          : loaded.then(() => levelStageSettled(engine, s.id));
      // ADR 0018: the new stage's footing zones become the horse's bad ground.
      const horse = hooks.horse;
      if (horse)
        done.then(
          () => horse.enterStage(s.id),
          () => undefined,
        );
      // E-11a: the new stage's cast replaces the old.
      const npc = hooks.npc;
      if (npc)
        done.then(
          () => npc.enterStage(s.id),
          () => undefined,
        );
      return done;
    },
    switchRole: (c) => {
      // E-20: freeze or thaw the NPCs in this same step, before the world moves anyone.
      hooks.npc?.enterRole(c);
      const done = world.switchRole(c);
      // E-10: mount or step down once the world has the new role in place.
      const horse = hooks.horse;
      if (horse)
        done.then(
          () => horse.switchRole(c),
          () => undefined,
        );
      const npc = hooks.npc;
      if (npc)
        done.then(
          () => npc.switchRole(c),
          () => undefined,
        );
      // E-21b: a role with another firearm (M17's Brunswick musket after the rifle) re-tunes the piece.
      const item = firearmInLoadout(c.role.loadout)?.id;
      // E-23: and the role's outfit picks the first-person arms.
      done.then(
        () => hooks.look(c.role),
        () => undefined,
      );
      if (engine.hasCommand('musket.set'))
        done.then(
          () =>
            engine.command('musket.set', {
              ...(item !== undefined ? { item } : {}),
              armed: roleIsArmed(c.role),
              bayonet: c.role.loadout.includes('bayonet'),
            }),
          () => undefined,
        );
      return done;
    },
    setWater: (level, seconds, body) => {
      world.setWater?.(level, seconds, body);
      const o = hooks.observers;
      if (o?.setWater) safely(() => o.setWater?.(level, seconds, body));
    },
    setPowderDry: (dry) => {
      world.setPowderDry?.(dry);
      if (engine.hasCommand('musket.set')) engine.command('musket.set', { coveredLock: dry });
    },
    playSound: (sound, at, loop) => {
      if (loop === true) {
        world.playSound(sound, at, true);
        hooks.soundLoop(sound, at);
        return;
      }
      if (at === undefined) world.playSound(sound);
      else world.playSound(sound, at);
      hooks.sound(sound, at);
    },
    stopSound: (sound) => {
      world.stopSound?.(sound);
      hooks.soundStop(sound);
    },
    casualty: (t, s, n, horse) => {
      world.casualty(t, s, n, horse);
      hooks.npc?.casualty(t, s, n, horse);
    },
    boat: (order: BoatOrder) => {
      world.boat?.(order);
      hooks.boat?.order(order);
    },
    horse: (order: HorseOrder) => {
      world.horse?.(order);
      hooks.horse?.order(order);
    },
    // E-08c: pairs live in the NPC world (ADR 0020 D11).
    pair: (order: PairOrder) => {
      world.pair?.(order);
      hooks.npc?.pair(order);
    },
    unpair: (actor: string) => {
      world.unpair?.(actor);
      hooks.npc?.unpair(actor);
    },
    // E-21b: hidden actors and per-group hold fire live in the NPC world.
    spawnActor: (id) => {
      world.spawnActor?.(id);
      hooks.npc?.spawnActor(id);
    },
    despawnActor: (id) => {
      world.despawnActor?.(id);
      hooks.npc?.despawnActor(id);
    },
    holdFire: (target, on) => {
      world.holdFire?.(target, on);
      hooks.npc?.holdFire(target, on);
    },
    // E-21a: the player's weapon locks and an empty-musket role start.
    setWeaponLock: (lock) => {
      world.setWeaponLock?.(lock);
      if (engine.hasCommand('musket.setLock')) engine.command('musket.setLock', lock);
    },
    setPlayerLoaded: (loaded) => {
      world.setPlayerLoaded?.(loaded);
      if (engine.hasCommand('musket.set')) engine.command('musket.set', { loaded });
    },
    setPlayerRounds: (n) => {
      let rounds = n;
      if (restoredRounds !== null) {
        rounds = restoredRounds;
        restoredRounds = null;
        if (rounds !== n) hooks.push({ type: 'rounds', rounds });
      }
      world.setPlayerRounds(rounds);
      // The player's musket, when the scene has one (E-07).
      if (engine.hasCommand('player.setRounds')) engine.command('player.setRounds', rounds);
    },
    captureWorld: () => {
      const base = world.captureWorld();
      // E-35: the player's real pose rides in the checkpoint (the stub world reports the origin),
      // so a retry or Continue puts them back where the checkpoint was taken.
      const snap: WorldSnapshot = engine.hasCommand('player.pose')
        ? { ...base, player: { ...base.player, ...poseTransform(engine.command('player.pose')) } }
        : base;
      const systems = { ...snap.systems };
      if (engine.hasCommand('musket.capture'))
        systems[MUSKET_SYSTEM] = engine.command('musket.capture');
      // E-14: the boat (null when no one is afloat), exact to the stroke.
      if (hooks.boat) systems[BOAT_SYSTEM_KEY] = hooks.boat.capture();
      else if (engine.hasCommand('boat.capture'))
        systems[BOAT_SYSTEM_KEY] = engine.command('boat.capture');
      // E-11a: every NPC, exact to the step (null if taken before the NPC chunk loaded).
      if (hooks.npc) systems[NPC_SYSTEM_KEY] = hooks.npc.capture();
      // The level's water and packhorses, and its NPC boats (each only when the level has them).
      if (engine.hasCommand('level.capture'))
        systems[LEVEL_SYSTEM_KEY] = engine.command('level.capture');
      if (engine.hasCommand('npcboat.capture'))
        systems[NPC_BOATS_SYSTEM_KEY] = engine.command('npcboat.capture');
      // E-10: the horse (null on foot), exact to the stride; the snapshot's mounted flag follows it.
      if (hooks.horse) {
        systems[HORSE_SYSTEM_KEY] = hooks.horse.capture();
        return { ...snap, player: { ...snap.player, mounted: hooks.horse.mounted }, systems };
      }
      return { ...snap, systems };
    },
    restoreWorld: (s) => {
      world.restoreWorld(s);
      if (BOAT_SYSTEM_KEY in s.systems) {
        const save = (s.systems[BOAT_SYSTEM_KEY] ?? null) as BoatSave | null;
        if (hooks.boat) hooks.boat.restore(save);
        else if (engine.hasCommand('boat.restore')) engine.command('boat.restore', save);
      }
      if (hooks.horse && HORSE_SYSTEM_KEY in s.systems)
        hooks.horse.restore((s.systems[HORSE_SYSTEM_KEY] ?? null) as HorseSave | null);
      if (hooks.npc && NPC_SYSTEM_KEY in s.systems)
        hooks.npc.restore((s.systems[NPC_SYSTEM_KEY] ?? null) as NpcSave | null);
      if (LEVEL_SYSTEM_KEY in s.systems && engine.hasCommand('level.restore'))
        engine.command('level.restore', s.systems[LEVEL_SYSTEM_KEY] ?? null);
      if (NPC_BOATS_SYSTEM_KEY in s.systems && engine.hasCommand('npcboat.restore'))
        engine.command('npcboat.restore', s.systems[NPC_BOATS_SYSTEM_KEY] ?? null);
      // E-35: back to where they stood, unless a boat or a horse has just seated them. A snapshot
      // from before this had no heading and a stub origin: it leaves the player where they are.
      const seated = s.player.mounted || boatSeated(s.systems[BOAT_SYSTEM_KEY]);
      if (!seated && s.player.headingDeg !== undefined && engine.hasCommand('player.place'))
        engine.command('player.place', {
          x: s.player.position.x,
          y: s.player.position.y,
          z: s.player.position.z,
          headingDeg: s.player.headingDeg,
        });
      restoredRounds = null;
      const m = s.systems[MUSKET_SYSTEM] as PlayerMusketSave | undefined;
      if (m && engine.hasCommand('musket.restore')) {
        engine.command('musket.restore', m);
        restoredRounds = Math.max(0, Math.floor(m.musket.rounds));
      }
    },
    // Drops a restore's rounds answer that no `setPlayerRounds` claimed.
    settle: () => {
      restoredRounds = null;
    },
  };
}

/** How long a stage load waits for the level's ground swap before carrying on, ms. */
const LEVEL_SWAP_TIMEOUT_MS = 180_000;

/**
 * E-35: resolves once the level has swapped to `stage` (the 'level-stage' section reports it as
 * current), at once when there is no staged level, and after a long timeout whatever happens.
 */
export function levelStageSettled(engine: Engine, stage: string): Promise<void> {
  const reads = (): string | null => {
    const v = engine.readSection('level-stage') as { stage?: string } | undefined;
    return v?.stage ?? null;
  };
  if (reads() === null) return Promise.resolve();
  return new Promise<void>((resolve) => {
    const t0 = Date.now();
    const poll = (): void => {
      if (reads() === stage || Date.now() - t0 > LEVEL_SWAP_TIMEOUT_MS) resolve();
      else setTimeout(poll, 40);
    };
    poll();
  });
}

/** E-35: the `player.pose` command's answer as the snapshot's player transform. */
function poseTransform(pose: unknown): {
  position: { x: number; y: number; z: number };
  headingDeg: number;
} {
  const p = pose as { x: number; y: number; z: number; headingDeg: number };
  return { position: { x: p.x, y: p.y, z: p.z }, headingDeg: p.headingDeg };
}

/** E-35: a saved boat that has the player in its seat. */
function boatSeated(save: unknown): boolean {
  return (save as BoatSave | null)?.seated === true;
}

/** A plain-object copy of a world whose methods stay bound to it (for overrides). */
function delegate(world: MissionWorld): MissionWorld {
  return {
    spawnGroup: (id) => world.spawnGroup(id),
    despawnGroup: (id) => world.despawnGroup(id),
    setBehavior: (t, b) => world.setBehavior(t, b),
    setAlertness: (l) => world.setAlertness(l),
    showMarker: (id) => world.showMarker(id),
    hideMarker: (id) => world.hideMarker(id),
    playDialogue: (lines) => world.playDialogue(lines),
    playCutscene: (id) => world.playCutscene(id),
    setChoiceFreeze: (active) => world.setChoiceFreeze(active),
    setEnvironment: (c) => world.setEnvironment(c),
    setWater: (level, seconds, body) => world.setWater?.(level, seconds, body),
    setPowderDry: (dry) => world.setPowderDry?.(dry),
    loadStage: (s) => world.loadStage(s),
    switchRole: (c) => world.switchRole(c),
    playSound: (sound, at, loop) =>
      loop === true
        ? world.playSound(sound, at, true)
        : at === undefined
          ? world.playSound(sound)
          : world.playSound(sound, at),
    stopSound: (sound) => world.stopSound?.(sound),
    casualty: (t, st, n, horse) => world.casualty(t, st, n, horse),
    boat: (order) => world.boat?.(order),
    horse: (order) => world.horse?.(order),
    pair: (order) => world.pair?.(order),
    unpair: (actor) => world.unpair?.(actor),
    spawnActor: (id) => world.spawnActor?.(id),
    despawnActor: (id) => world.despawnActor?.(id),
    holdFire: (target, on) => world.holdFire?.(target, on),
    setWeaponLock: (lock) => world.setWeaponLock?.(lock),
    setPlayerLoaded: (loaded) => world.setPlayerLoaded?.(loaded),
    setPlayerRounds: (n) => world.setPlayerRounds(n),
    captureWorld: () => world.captureWorld(),
    restoreWorld: (s) => world.restoreWorld(s),
  };
}

/** Mirrors UI-visible mission changes onto the bus (HUD, audio stingers, saves). */
function withBusEvents(ui: MissionUi, engine: Engine): MissionUi {
  return {
    setObjective: (id, text, state, optional) => {
      engine.bus.emit('mission.objective', { id, state });
      ui.setObjective(id, text, state, optional);
    },
    presentChoice: (node, timer) =>
      ui.presentChoice(node, timer).then((option) => {
        engine.bus.emit('mission.choice', { node: node.id, option });
        return option;
      }),
    closeChoice: () => ui.closeChoice(),
    notifyCheckpoint: (label) => ui.notifyCheckpoint(label),
    showCard: (card, kind, options) => ui.showCard(card, kind, options),
    showOutcome: (result) => ui.showOutcome(result),
    setMeter: (id, label, value) => {
      engine.bus.emit('mission.meter', { id, label, value });
      ui.setMeter?.(id, label, value);
    },
  };
}

/** Default pointer release: leaves pointer lock if the page holds it. */
function exitDocumentPointerLock(): void {
  const doc = (globalThis as { document?: Document }).document;
  if (doc?.pointerLockElement && typeof doc.exitPointerLock === 'function') doc.exitPointerLock();
}

/** Calls a side hook (audio, pointer) so its failure never stops the mission. */
function safely(fn: () => void): void {
  try {
    fn();
  } catch (error) {
    log.warn(`mission hook failed: ${String(error)}`);
  }
}
