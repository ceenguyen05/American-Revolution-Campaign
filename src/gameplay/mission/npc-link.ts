/**
 * The mission host's side of the NPCs (E-11a). Made only for missions with actors or
 * groups (`missionUsesNpcs`); it loads the NPC chunk lazily, runs the script's NPC calls
 * on it (`setBehavior`, `spawnGroup`, `despawnGroup`, `setAlertness`, `casualty`, the hour
 * of `setEnvironment`, stage loads, the player's side on a role switch), feeds the runtime
 * the zone facts (`enterZone` / `exitZone` for the player, each actor and each group) and
 * the `spotted` facts, and carries the NPCs in checkpoints (`systems.npc`).
 *
 * E-11b: deaths in play reach the runtime as `actorDied` / `memberDied` (so `countsAsLoss`
 * adds to `losses`), every change of a group's standing share as `groupStrength` (scripted
 * casualties included; `groupDefeated` reads it), and the player's death by NPC fire as
 * `playerDied`.
 *
 * The system comes from the scene's `npc.mission` command when the scene registers one (the
 * player test scene does: real player, ground, line of sight and placeholder bodies),
 * otherwise from a headless system made here. Calls that arrive before the chunk has loaded
 * are queued and replayed in order.
 */
import type { Engine } from '../../core/engine';
import { log } from '../../core/log';
import type { MissionEvent, RoleChange } from '../../missions/runtime-api';
import { START_STAGE, type MissionDef, type PairOrder } from '../../missions/schema';
import type { NpcSystem } from '../npc/npc-system';
import type { NpcEvent, NpcSave, RidePlatform, RideSpec } from '../npc/npc-world';

/** Scene command that returns `Promise<NpcSystem>` for `(def, stage)`. */
export const NPC_MISSION_COMMAND = 'npc.mission';

/** True when the mission has NPCs (any actor or group). */
export function missionUsesNpcs(def: MissionDef): boolean {
  return def.actors.length > 0 || def.groups.length > 0;
}

function systemFor(engine: Engine, def: MissionDef, stage: string): Promise<NpcSystem> {
  if (engine.hasCommand(NPC_MISSION_COMMAND))
    return Promise.resolve(engine.command(NPC_MISSION_COMMAND, def, stage) as Promise<NpcSystem>);
  return import('../npc/mission-npc').then((m) => m.attachMissionNpcs(engine, def, { stage }));
}

export class MissionNpcLink {
  /** Resolves when the NPCs are in the world (calls run at once from then on). */
  readonly ready: Promise<void>;
  private system: NpcSystem | null = null;
  private pending: Array<(s: NpcSystem) => void> = [];
  private off: (() => void) | null = null;
  private disposed = false;
  private flagReader: ((flag: string) => unknown) | null = null;

  constructor(
    engine: Engine,
    private readonly push: (event: MissionEvent) => void,
    private readonly def: MissionDef,
    stage: string = START_STAGE,
  ) {
    this.ready = systemFor(engine, def, stage).then(
      (system) => {
        if (this.disposed) {
          system.detach();
          return;
        }
        this.system = system;
        system.flagReader = this.flagReader;
        this.off = system.onEvent((e) => this.forward(e));
        for (const run of this.pending.splice(0)) run(system);
      },
      (error: unknown) => log.warn('NPCs unavailable for the mission', error),
    );
  }

  get loaded(): boolean {
    return this.system !== null;
  }

  /** E-11c: where the NPCs read mission flags (exposure modifiers); set by the host. */
  setFlagReader(reader: (flag: string) => unknown): void {
    this.flagReader = reader;
    if (this.system) this.system.flagReader = reader;
  }

  /** The system once loaded (debug panel, tests). */
  get npcs(): NpcSystem | null {
    return this.system;
  }

  setBehavior(target: string, behavior: string): void {
    this.when((s) => s.world.setBehavior(target, behavior));
  }

  spawnGroup(id: string): void {
    this.when((s) => s.world.spawnGroup(id));
  }

  despawnGroup(id: string): void {
    this.when((s) => {
      s.world.despawnGroup(id);
      s.flush();
    });
  }

  setAlertness(level: number): void {
    this.when((s) => s.world.setAlertness(level));
  }

  casualty(
    target: string,
    state: 'wounded' | 'dead',
    count: number,
    horse?: 'runs' | 'stays' | 'killed',
  ): void {
    this.when((s) => s.world.casualty(target, state, count, horse));
  }

  /** E-08c: a script `pair` (ADR 0020 D11). */
  pair(order: PairOrder): void {
    this.when((s) => s.world.pair(order));
  }

  /** E-08c: a script `unpair`. */
  unpair(actor: string): void {
    this.when((s) => s.world.unpair(actor));
  }

  /** E-21b: a hidden actor joins the world; `despawnActor` takes one out. */
  spawnActor(id: string): void {
    this.when((s) => s.world.spawnActor(id));
  }

  despawnActor(id: string): void {
    this.when((s) => {
      s.world.despawnActor(id);
      s.flush();
    });
  }

  /** E-21b: per-group (or per-actor, per-member) hold fire. */
  holdFire(target: string, on: boolean): void {
    this.when((s) => s.world.holdFire(target, on));
  }

  /** `setEnvironment`: the hour (light) and the weather (sight) the senses use. */
  setEnvironment(change: { weather?: string; hour?: number; transitionSeconds: number }): void {
    this.when((s) => {
      if (change.hour !== undefined) s.world.setHour(change.hour, change.transitionSeconds);
      if (change.weather !== undefined) s.world.weather = change.weather as typeof s.world.weather;
    });
  }

  /** A stage is loaded: its NPCs replace the old (zone exits are reported first). */
  enterStage(stage: string): void {
    this.when((s) => {
      s.world.enterStage(stage);
      s.flush();
    });
  }

  /** E-20: crew and passengers ride a moving platform (the boat) from now on. */
  board(spec: RideSpec, platform: RidePlatform): void {
    this.when((s) => s.world.board(spec, platform));
  }

  /** E-20: everyone aboard steps off at `at` (null: where they sit). */
  alight(at: { x: number; z: number; heading?: number } | null): void {
    this.when((s) => s.world.alight(at));
  }

  /** E-20: men seated on a platform now (the boat's load follows the passengers). */
  riders(): { crew: number; passengers: number } {
    return this.system?.world.ridersAboard() ?? { crew: 0, passengers: 0 };
  }

  /**
   * E-20: called as a `switchRole` is issued, in the same step as the script's spawns before it.
   * `freeze: true` sets the standing world aside (a no-op when something is already frozen);
   * any other switch brings the frozen men back where they were.
   */
  enterRole(change: RoleChange): void {
    this.when((s) => {
      if (change.freeze === true) {
        if (s.world.frozenCount === 0) s.world.freeze();
      } else s.world.thaw();
      s.flush();
    });
  }

  /** A role switch: the senses judge hostility against the new role's side (and camp). */
  switchRole(change: RoleChange): void {
    this.when((s) => s.world.setRole(change.role));
  }

  /** NPCs for `WorldSnapshot.systems.npc`; null before the chunk loaded (restores as fresh). */
  capture(): NpcSave | null {
    return this.system?.capture() ?? null;
  }

  /**
   * Puts the NPCs back as captured. A null save (taken before the chunk loaded) restores the
   * mission's opening cast for the stage the world holds.
   */
  restore(save: NpcSave | null): void {
    this.pending.length = 0;
    this.when((s) => {
      if (save) s.restore(save);
      else s.restore(freshSave(s, this.def));
      // The runtime has just put back the checkpoint's facts; tell it what the world holds
      // (idempotent adds: the two agree unless the save predates the chunk).
      for (const [zone, who] of s.world.zoneMembers())
        for (const w of who) this.push({ type: 'enterZone', zone, who: w });
      for (const by of s.world.spotting()) this.push({ type: 'spotted', by, on: true });
      for (const [group, u] of s.world.units) {
        const fraction = Math.max(0, 1 - u.st.lost / Math.max(1, u.st.initial));
        if (u.st.lost > 0) this.push({ type: 'groupStrength', group, fractionRemaining: fraction });
      }
    });
  }

  dispose(): void {
    this.disposed = true;
    this.pending.length = 0;
    this.off?.();
    this.off = null;
    this.system?.detach();
    this.system = null;
  }

  private forward(e: NpcEvent): void {
    if (e.type === 'zone')
      this.push({ type: e.inside ? 'enterZone' : 'exitZone', zone: e.zone, who: e.who });
    else if (e.type === 'spotted') this.push({ type: 'spotted', by: e.by, on: e.on });
    else if (e.type === 'died') {
      if (e.actor !== null) this.push({ type: 'actorDied', actor: e.actor });
      else if (e.group !== null) this.push({ type: 'memberDied', group: e.group });
    } else if (e.type === 'strength')
      this.push({ type: 'groupStrength', group: e.group, fractionRemaining: e.fraction });
    else if (e.type === 'playerDied') this.push({ type: 'playerDied' });
  }

  private when(run: (s: NpcSystem) => void): void {
    if (this.disposed) return;
    if (this.system) run(this.system);
    else this.pending.push(run);
  }
}

/** The opening state of the stage the world holds, as a save (for a pre-load checkpoint). */
function freshSave(s: NpcSystem, def: MissionDef): NpcSave {
  const now = s.world.capture();
  // Opening state: fresh units, muskets as issued, the player unhurt.
  delete now.units;
  delete now.combat;
  const stage = def.stages?.find((st) => st.id === now.stage);
  return {
    ...now,
    steps: 0,
    hour: stage?.environment?.startHour ?? def.environment.startHour,
    hourTo: stage?.environment?.startHour ?? def.environment.startHour,
    hourLeft: 0,
    alertness: 0,
    spawned: def.groups.filter((g) => g.initial !== false).map((g) => g.id),
    behaviors: {},
    agents: {},
    zones: {},
    spotted: [],
  };
}
