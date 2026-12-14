/**
 * The mission host's side of the horse (E-10, E-10a). Made only for missions that ride
 * (`missionUsesHorse`: a role with `mount`, or any `horse` action, ADR 0018); it loads the
 * horse chunk lazily, seats the player when a mounted segment role starts (`switchRole`, at
 * the segment spawn), steps the rider down for a role on foot, leaves a mounted main role's
 * horse riderless beside the player at mission start (E mounts), runs script `horse`
 * actions (place at a marker or zone, ride, dismount), lays the current stage's `footing`
 * zones as bad ground, feeds `playerMounted` events to the runtime, counts each fall of the
 * ridden horse as a `friendlyLoss` (the `losses` stat, ADR 0012 S-3 and S-17) and carries
 * the horse in checkpoints (`systems.horse`, a riderless placed horse included).
 *
 * E-10b (ADR 0016 D-33): the player's horse shot down is one more `friendlyLoss`. A death
 * is never also a fall (the sim leaves `falls` alone and sends no `fell`), so a shot-down
 * horse adds exactly 1 to `losses`, and M10's F3 (`losses` at least 2 while O-P4 is
 * active) reads it like a second fall. A dead horse restored from a checkpoint sends
 * nothing again; the checkpoint's own `losses` already holds it.
 *
 * The horse comes from the scene's `horse.mission` command when the scene registers one
 * (the player test scene does: the horse seats its player and draws a placeholder),
 * otherwise from a headless horse made here. Calls that arrive before the chunk has
 * loaded are queued and replayed in order.
 */
import type { Engine } from '../../core/engine';
import { log } from '../../core/log';
import type { MissionEvent, RoleChange } from '../../missions/runtime-api';
import {
  START_STAGE,
  type HorseOrder,
  type MapDef,
  type MissionDef,
  type RoleDef,
  type Transform,
  type ZoneDef,
} from '../../missions/schema';
import { missionUsesHorse } from '../../missions/validate';
import type { HorseSave } from '../horse/horse-system';
import type { HorseSpot, MissionHorse } from '../horse/mission-horse';

/** Scene command that returns `Promise<MissionHorse>` (the scene's ridden horse). */
export const HORSE_MISSION_COMMAND = 'horse.mission';

/** True when the mission rides (a role with `mount` or any `horse` action; ADR 0018). */
export { missionUsesHorse };

/** Where a marker or zone id stands on the ground (any stage: ids share one namespace). */
export function placeOf(def: MissionDef, id: string): { x: number; z: number } | null {
  const maps: MapDef[] = [def.map, ...(def.stages ?? []).map((s) => s.map)];
  const zoneAt = (zone: ZoneDef): { x: number; z: number } => {
    if (zone.shape !== 'polygon') return { x: zone.center.x, z: zone.center.z };
    let x = 0;
    let z = 0;
    for (const p of zone.points) {
      x += p.x;
      z += p.z;
    }
    const n = Math.max(1, zone.points.length);
    return { x: x / n, z: z / n };
  };
  for (const mp of maps) {
    const marker = mp.markers.find((k) => k.id === id);
    if (marker) {
      if (typeof marker.at !== 'string') return { x: marker.at.x, z: marker.at.z };
      const zone = mp.zones.find((z) => z.id === marker.at);
      return zone ? zoneAt(zone) : null;
    }
    const zone = mp.zones.find((z) => z.id === id);
    if (zone) return zoneAt(zone);
  }
  return null;
}

/** The zones of a stage (`START_STAGE` = the mission's first map). */
function stageZones(def: MissionDef, stage: string): readonly ZoneDef[] {
  if (stage === START_STAGE) return def.map.zones;
  return def.stages?.find((s) => s.id === stage)?.map.zones ?? [];
}

/** Headless horses, one per engine, so a reload does not attach a second. */
const headless = new WeakMap<Engine, Promise<MissionHorse>>();

function horseFor(engine: Engine): Promise<MissionHorse> {
  if (engine.hasCommand(HORSE_MISSION_COMMAND))
    return Promise.resolve(engine.command(HORSE_MISSION_COMMAND) as Promise<MissionHorse>);
  let p = headless.get(engine);
  if (!p) {
    p = import('../horse/mission-horse').then((m) => m.attachMissionHorse(engine));
    headless.set(engine, p);
  }
  return p;
}

/** A segment spawn as a horse spot (heading degrees to radians); y is the ground's. */
function spotOf(t: Transform | undefined): HorseSpot | undefined {
  if (!t) return undefined;
  return { x: t.position.x, z: t.position.z, heading: ((t.headingDeg ?? 0) * Math.PI) / 180 };
}

export class MissionHorseLink {
  /** Resolves when the horse is attached (calls run at once from then on). */
  readonly ready: Promise<void>;
  private horse: MissionHorse | null = null;
  private pending: Array<(horse: MissionHorse) => void> = [];
  /** The loaded stage's zones (footing is read from them). */
  private footing: readonly ZoneDef[];
  private offs: Array<() => void> = [];
  private disposed = false;

  constructor(
    engine: Engine,
    private readonly push: (event: MissionEvent) => void,
    private readonly def: MissionDef,
    stage: string = START_STAGE,
  ) {
    this.footing = stageZones(def, stage);
    this.ready = horseFor(engine).then(
      (horse) => {
        if (this.disposed) return;
        this.horse = horse;
        horse.setFooting(this.footing);
        this.offs.push(
          horse.system.onMounted((mounted) => this.push({ type: 'playerMounted', mounted })),
          horse.system.onFall((_cause, ridden) => {
            if (ridden) this.push({ type: 'friendlyLoss' });
          }),
          // E-10b: the player's horse died (ridden or not: it is the player's horse).
          horse.system.onDown(() => this.push({ type: 'friendlyLoss' })),
        );
        for (const run of this.pending.splice(0)) run(horse);
      },
      (error: unknown) => log.warn('horse unavailable for the mission', error),
    );
  }

  get loaded(): boolean {
    return this.horse !== null;
  }

  /** The player is in the saddle now (false before the chunk loaded). */
  get mounted(): boolean {
    return this.horse?.system.mounted ?? false;
  }

  /** A role started: mount its horse (at the segment spawn if any) or step down. */
  role(role: RoleDef, spawn?: Transform): void {
    const mount = role.mount;
    const spot = spotOf(spawn);
    this.when((h) => {
      if (mount) h.mountRole(mount, spot);
      else
        h.footRole(
          spawn
            ? { x: spawn.position.x, z: spawn.position.z, headingDeg: spawn.headingDeg ?? 0 }
            : undefined,
        );
    });
  }

  /** Mission start with a mounted main role: its horse waits riderless beside the player. */
  start(role: RoleDef): void {
    const mount = role.mount;
    if (mount) this.when((h) => h.standBy(mount));
  }

  /** A script `horse` action (ADR 0018); `at` is resolved to a place on the map here. */
  order(order: HorseOrder): void {
    let place: { x: number; z: number } | undefined;
    if (order.dismount !== true && order.at !== undefined) {
      const p = placeOf(this.def, order.at);
      if (p) place = p;
      else log.warn(`horse: unknown place ${order.at}, the horse waits beside the player`);
    }
    this.when((h) => h.order(order, place));
  }

  /** A stage is loaded: its `footing` zones become the horse's bad ground. */
  enterStage(stage: string): void {
    this.footing = stageZones(this.def, stage);
    if (!this.disposed) this.horse?.setFooting(this.footing);
  }

  /** Role change from `switchRole` (the world has moved the player by now). */
  switchRole(change: RoleChange): void {
    this.role(change.role, change.spawn);
  }

  /** The horse for `WorldSnapshot.systems.horse`; null on foot or before the chunk loaded. */
  capture(): HorseSave | null {
    return this.horse?.system.capture() ?? null;
  }

  /** Puts the horse back as captured (null = on foot, no horse). */
  restore(save: HorseSave | null): void {
    // A restore replaces orders still queued from before it. Footing follows the stage
    // (the runtime reloads the checkpoint's stage when it differs).
    this.pending.length = 0;
    this.when((h) => {
      h.system.restore(save);
      // The runtime has just put back the checkpoint's facts; tell it what the world holds.
      this.push({ type: 'playerMounted', mounted: h.system.mounted });
    });
  }

  /** The mission is gone: the rider steps down and the horse is taken away. */
  dispose(): void {
    this.disposed = true;
    this.pending.length = 0;
    for (const off of this.offs.splice(0)) off();
    this.horse?.setFooting([]);
    this.horse?.system.remove();
  }

  private when(run: (horse: MissionHorse) => void): void {
    if (this.disposed) return;
    if (this.horse) run(this.horse);
    else this.pending.push(run);
  }
}
