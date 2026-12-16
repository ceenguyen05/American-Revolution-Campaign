/**
 * The horse for missions (E-10, E-10a). Lazy: the mission host imports this file only when
 * the mission rides (`role.mount` on the main role or a segment, or any `horse` action,
 * ADR 0018), so the horse code stays out of every other mission and out of the main chunk.
 *
 * - `attachMissionHorse` makes the one HorseSystem of a scene (saddle seat, placeholder
 *   horse) and attaches it after the systems already in the step (physics and the player),
 *   so the horse reads the seated input of the same step.
 * - `MissionHorse.mountRole` puts the player on a horse of the role's mount id (at the
 *   segment spawn, or where the player stands); `footRole` steps the rider down and takes
 *   the horse away; `standBy` leaves a main role's horse riderless beside the player.
 *
 * A scene that owns the player registers the `horse.mission` command (returning a promise
 * of a `MissionHorse`), so the host gets the ridden horse; without it the host makes a
 * horse with no player or visuals (headless tests).
 */
import type { PerspectiveCamera, Scene } from 'three/webgpu';
import type { Engine } from '../../core/engine';
import type { HorseOrder, ZoneDef } from '../../missions/schema';
import type { Player } from '../player/player';
import { footingPatches } from './horse-ground';
import { releaseHorseCoats } from './horse-kit';
import type { HorsePose, HorseGround } from './horse-sim';
import { HorseSystem } from './horse-system';
import type { SabreStriker } from './sabre';
import { HorseVisual, lerpHorsePose, type HorseViewFlags } from './horse-view';
import { SabreViewModel } from './sabre-view';

export interface MissionHorseOptions {
  /** The rider; none in headless tests. */
  player?: Player | null;
  /** Scene for the placeholder horse; none = no visuals. */
  scene?: Scene | null;
  /** Ground query (the scene's physics ground); default `groundAt` or flat. */
  ground?: HorseGround;
  groundAt?: (x: number, z: number) => number;
  /** E-33: where the rider's sabre cuts land (the scene's `PlayerMusket.strikeMelee`). */
  striker?: SabreStriker;
  /** E-34: the player's camera, for the first-person sabre; and whether a cutscene holds it. */
  camera?: PerspectiveCamera;
  cameraHeld?: () => boolean;
}

/** Where a role's horse stands: map metres and a heading in radians. */
export interface HorseSpot {
  x: number;
  z: number;
  heading: number;
}

/** The horse a mission host drives (`horse.mission` command result). */
export interface MissionHorse {
  readonly system: HorseSystem;
  /** Seats the player on a `mount` horse at `at` (default: where the player is, facing their way). */
  mountRole(mount: string, at?: HorseSpot): void;
  /**
   * The role has no horse: the rider steps down and the horse is taken away. A rider who was in
   * the saddle is put at `at` (the segment spawn) afterwards: stepping down alone would leave
   * them wherever the horse had got to.
   */
  footRole(at?: { x: number; z: number; headingDeg: number }): void;
  /**
   * A main role that has a mount starts on foot beside its horse: a riderless `mount`
   * horse stands `STAND_BY_OFFSET` m to the player's right, facing the same way (E mounts).
   */
  standBy(mount: string): void;
  /**
   * A script `horse` action (ADR 0018). `place` is where `order.at` stands (the link
   * resolves the marker or zone). One horse per scene: placing a new one takes the old one
   * away. A dismount is forced (the horse is pulled up and stays where it is).
   */
  order(order: HorseOrder, place?: { x: number; z: number }): void;
  /** Lays the stage's zones that have `footing` as bad ground (ADR 0018); [] clears them. */
  setFooting(zones: readonly ZoneDef[]): void;
}

/** Where a main role's horse waits, m to the right of the player. */
export const STAND_BY_OFFSET = 3;

/** Wraps a horse system that already exists (the `?horse=` test course's) for missions. */
export function missionHorseFor(system: HorseSystem, player: Player | null): MissionHorse {
  const mh: MissionHorse = {
    system,
    mountRole(mount, at) {
      const f = player?.controller.state.feet;
      const spot = at ?? { x: f?.x ?? 0, z: f?.z ?? 0, heading: player?.heading ?? 0 };
      // Keep the same horse when the role keeps the same mount and it is already ridden.
      if (system.mounted && system.profileName === mount && !at) return;
      system.place({
        profile: mount,
        x: spot.x,
        z: spot.z,
        heading: spot.heading,
        seatPlayer: true,
      });
    },
    footRole(at) {
      const wasSeated = system.mounted;
      system.remove();
      if (at && wasSeated && player) {
        player.teleport(at.x, at.z);
        player.heading =
          ((((at.headingDeg * Math.PI) / 180) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      }
    },
    standBy(mount) {
      const f = player?.controller.state.feet ?? { x: 0, z: 0 };
      const h = player?.heading ?? 0;
      system.place({
        profile: mount,
        x: f.x + Math.cos(h) * STAND_BY_OFFSET,
        z: f.z + Math.sin(h) * STAND_BY_OFFSET,
        heading: h,
      });
    },
    order(order, place) {
      if (order.dismount === true) {
        system.dismount(true);
        return;
      }
      const mount = order.mount;
      if (order.ride === true) mh.mountRole(mount);
      else if (place)
        system.place({ profile: mount, x: place.x, z: place.z, heading: player?.heading ?? 0 });
      else mh.standBy(mount);
    },
    setFooting(zones) {
      system.footing = footingPatches(zones);
    },
  };
  return mh;
}

/**
 * Draws a system's horse in `scene` (the art horse, or the placeholder figure until its glb
 * is in; interpolated between steps). `viewer` is the camera's or player's position, for the
 * art horse's LOD.
 */
export function attachHorseView(
  engine: Engine,
  system: HorseSystem,
  scene: Scene,
  viewer?: () => { x: number; y: number; z: number } | null,
  sabreView?: { camera: PerspectiveCamera; held?: () => boolean },
): () => void {
  let visual: HorseVisual | null = null;
  // E-34: the rider's sabre in first person, drawn while mounted on a live horse.
  const sabre = sabreView ? new SabreViewModel(sabreView.camera, scene) : null;
  const lerped: HorsePose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
  const flags: HorseViewFlags = { zones: false, blood: false };
  const swap = (sys: HorseSystem): void => {
    visual?.dispose();
    visual = null;
    const prof = sys.profile;
    if (prof) {
      visual = new HorseVisual(prof);
      scene.add(visual.root);
    } else releaseHorseCoats();
  };
  const off = system.onChange(swap);
  swap(system);
  const offFrame = engine.addFrameSystem('horse-view', (_alpha, time) => {
    const a = engine.flags.test ? 1 : Math.min(1, Math.max(0, engine.loop.alpha));
    const sim = system.sim;
    if (sabre) {
      const stroke = system.sabre.stroke;
      const total = stroke.tuning.windup + stroke.tuning.recover;
      sabre.update(
        system.mounted && sim !== null && !sim.dead && !sabreView?.held?.(),
        stroke.progress,
        stroke.tuning.windup / Math.max(1e-6, total),
        time.realDt,
        sim?.state.speed ?? 0,
      );
    }
    if (visual && sim) {
      flags.zones = system.showZones;
      flags.blood = system.blood;
      visual.update(lerpHorsePose(system.prevPose, system.pose, a, lerped), sim.state, flags);
      const at = viewer?.();
      if (at)
        visual.setViewerDistance(Math.hypot(at.x - lerped.x, at.y - lerped.y, at.z - lerped.z));
    }
  });
  return () => {
    off();
    offFrame();
    visual?.dispose();
    visual = null;
    sabre?.dispose();
    releaseHorseCoats();
  };
}

/** Creates and attaches the scene's mission horse. */
export function attachMissionHorse(
  engine: Engine,
  options: MissionHorseOptions = {},
): MissionHorse {
  const player = options.player ?? null;
  const system = new HorseSystem(engine, {
    player,
    ...(options.ground ? { ground: options.ground } : {}),
    ...(options.groundAt ? { groundAt: options.groundAt } : {}),
    ...(options.striker ? { striker: options.striker } : {}),
  });
  system.attach();
  if (options.scene)
    attachHorseView(
      engine,
      system,
      options.scene,
      player ? () => player.pose : undefined,
      options.camera
        ? { camera: options.camera, ...(options.cameraHeld ? { held: options.cameraHeld } : {}) }
        : undefined,
    );
  return missionHorseFor(system, player);
}
