/**
 * The mission host's side of the boat (E-14b, ADR 0015). Made only for missions whose data
 * has a `boat` action; it loads the boat chunk lazily, runs script orders on the boat, feeds
 * `boatState` events to the runtime and carries the boat in checkpoints.
 *
 * The boat comes from the scene's `boat.mission` command when the scene registers one (the
 * player test scene does: the boat seats its player and draws a hull), otherwise from a
 * headless boat made here. Orders and restores that arrive before the chunk has loaded are
 * queued and replayed in order.
 */
import type { Engine } from '../../core/engine';
import { log } from '../../core/log';
import type { MissionEvent } from '../../missions/runtime-api';
import type { BoatOrder } from '../../missions/schema';
import type { BoatMissionState, BoatSave } from '../boat/boat-system';
import type { MissionBoat } from '../boat/mission-boat';
import type { BoatSystem } from '../boat/boat-system';
import type { MissionNpcLink } from './npc-link';

/** Scene command that returns `Promise<MissionBoat>` (the scene's seated boat). */
export const BOAT_MISSION_COMMAND = 'boat.mission';

/** Headless boats, one per engine, so a reload does not attach a second. */
const headless = new WeakMap<Engine, Promise<MissionBoat>>();

function boatFor(engine: Engine): Promise<MissionBoat> {
  if (engine.hasCommand(BOAT_MISSION_COMMAND))
    return Promise.resolve(engine.command(BOAT_MISSION_COMMAND) as Promise<MissionBoat>);
  let p = headless.get(engine);
  if (!p) {
    p = import('../boat/mission-boat').then((m) => m.attachMissionBoat(engine));
    headless.set(engine, p);
  }
  return p;
}

export class MissionBoatLink {
  /** Resolves when the boat is attached (orders run at once from then on). */
  readonly ready: Promise<void>;
  private boat: MissionBoat | null = null;
  private pending: Array<(boat: MissionBoat) => void> = [];
  private off: (() => void) | null = null;
  private offRiders: (() => void) | null = null;
  private disposed = false;

  constructor(
    engine: Engine,
    private readonly push: (event: MissionEvent) => void,
    /** E-20: the mission's NPCs (crew and passengers ride the boat); null until the host has them. */
    private readonly npc: () => MissionNpcLink | null = () => null,
  ) {
    this.ready = boatFor(engine).then(
      (boat) => {
        if (this.disposed) return;
        this.boat = boat;
        this.off = boat.system.onMissionState((s) => this.push(stateEvent(s)));
        // E-20: riders follow the boat; the load follows the passengers seated.
        boat.system.loadSource = () => this.npc()?.riders().passengers ?? 0;
        this.offRiders = boat.system.onChange((sys) => this.syncRiders(sys));
        for (const run of this.pending.splice(0)) run(boat);
      },
      (error: unknown) => log.warn('boat unavailable for the mission', error),
    );
  }

  get loaded(): boolean {
    return this.boat !== null;
  }

  /** A script `boat` order. */
  order(order: BoatOrder): void {
    this.when((b) => b.order(order));
  }

  /** The boat for `WorldSnapshot.systems.boat`; null ashore or before the chunk loaded. */
  capture(): BoatSave | null {
    return this.boat?.system.capture() ?? null;
  }

  /** Puts the boat back as captured (null = ashore). */
  restore(save: BoatSave | null): void {
    // A restore replaces anything still queued from before it.
    this.pending.length = 0;
    this.when((b) => {
      b.system.restore(save);
      // The runtime has just put back the checkpoint's boat facts; tell it what the world
      // really holds now, even when nothing changed from the boat's point of view.
      this.report(b);
    });
  }

  /** The mission is gone: the boat is put away (the player stands where it was). */
  dispose(): void {
    this.disposed = true;
    this.pending.length = 0;
    this.off?.();
    this.off = null;
    this.offRiders?.();
    this.offRiders = null;
    if (this.boat) this.boat.system.loadSource = null;
    this.boat?.system.leave();
  }

  private report(b: MissionBoat): void {
    this.push(stateEvent(b.system.missionState()));
  }

  /** E-20: board the crew and passengers the boat carries, or put them ashore. */
  private syncRiders(sys: BoatSystem): void {
    const npc = this.npc();
    if (!npc) return;
    if (sys.sim && sys.riders) npc.board(sys.riders, sys.platform);
    else npc.alight(sys.shore);
  }

  private when(run: (boat: MissionBoat) => void): void {
    if (this.disposed) return;
    if (this.boat) run(this.boat);
    else this.pending.push(run);
  }
}

/** The `boatState` event for a boat state; the E-20 fields are left out when 0 or false. */
function stateEvent(s: BoatMissionState): MissionEvent {
  return {
    type: 'boatState',
    low: s.low,
    gear: s.gear,
    aboard: s.aboard,
    ...(s.load > 0 ? { load: s.load } : {}),
    ...(s.swamped ? { swamped: true } : {}),
    ...(s.lantern ? { lantern: true } : {}),
  };
}
