/**
 * NPCs for missions (E-11a). Lazy: the mission host imports this file only for a mission
 * with actors or groups, so the NPC code stays out of the main chunk.
 *
 * `attachMissionNpcs` makes one NpcSystem for the mission and attaches it after the
 * systems already in the step (physics and the player), so it reads the player of the same
 * step. A scene that owns the player registers the `npc.mission` command (returning a
 * promise of an NpcSystem for a mission definition and stage), so NPCs see the real player,
 * stand on the real ground and are drawn; without it the host makes a headless system
 * (unit tests) that sees no player.
 */
import type { Scene } from 'three/webgpu';
import type { Engine } from '../../core/engine';
import type { MissionDef } from '../../missions/schema';
import { log } from '../../core/log';
import { NpcSystem, type NpcPlayer, type NpcSystemOptions } from './npc-system';
import { NpcView } from './npc-view';
import type { DressContext } from './dress-attach';
import type { DressedCrowd } from './npc-dressed';
import type { NpcWorldOptions } from './npc-world';
import type { GunDrillOptions } from '../gun/gun-system';

export interface MissionNpcOptions {
  player?: NpcPlayer | null;
  /** Scene for the placeholder bodies; none = no visuals. */
  scene?: Scene | null;
  groundAt?: (x: number, z: number) => number;
  sightLine?: NpcWorldOptions['sightLine'];
  /** Stage the world has loaded. */
  stage?: string;
  /** Bodies cast shadows (off on Low). */
  shadows?: boolean;
  /** E-11b: the smoke NPC shots puff into (the player's musket smoke). */
  smoke?: NpcWorldOptions['smoke'];
  /** E-11b: walls, buildings and terrain for NPC balls. */
  ballCast?: NpcWorldOptions['ballCast'];
  /** E-11b: the player's musket, so its balls strike NPC bodies. */
  musket?: NpcSystemOptions['musket'];
  /**
   * E-11c: what it takes to draw pool members instead of capsules (a scene with an animation
   * system and its base character). Without it, or without pool manifests in the packs, every
   * NPC stays a capsule.
   */
  dress?: DressContext | Promise<DressContext | null> | null;
  /** E-19: what a gun drill needs from the scene; without it the crews stand and no gun fires. */
  gun?: GunDrillOptions | null;
}

/** Makes and attaches the mission's NPC system. */
export function attachMissionNpcs(
  engine: Engine,
  def: MissionDef,
  options: MissionNpcOptions = {},
): NpcSystem {
  const world: NpcWorldOptions = {
    onUnsupported: (name) =>
      log.info(`npc: behavior "${name}" is not in this build yet; those NPCs stand idle`),
  };
  if (options.groundAt) world.groundAt = options.groundAt;
  if (options.sightLine) world.sightLine = options.sightLine;
  if (options.stage) world.stage = options.stage;
  if (options.smoke) world.smoke = options.smoke;
  if (options.ballCast) world.ballCast = options.ballCast;
  const view = options.scene
    ? new NpcView(options.scene, { shadows: options.shadows ?? false })
    : null;
  const system = new NpcSystem(def, {
    ...world,
    player: options.player ?? null,
    view,
    musket: options.musket ?? null,
  });
  system.attach(engine);
  // E-19: the drill's own chunk, only for a mission that puts a crew to it.
  const gun = options.gun;
  if (gun && JSON.stringify(def).includes('"gun-drill"'))
    void import('../gun/gun-system')
      .then((m) => system.adopt(m.attachGunDrill(engine, system.world, gun)))
      .catch((error: unknown) => log.warn('gun drill unavailable', error));
  if (view && options.dress) {
    // Dress the men as soon as the scene's animation system is ready (it may load after the NPCs).
    // `ready` is what `system.whenReady()` (a loading screen) waits on: the dressed crowd's queue
    // and its shader warm-up (E-11d; the capsules' shaders build in the crowd's first batch).
    let crowd: DressedCrowd | null = null;
    const ready = Promise.resolve(options.dress)
      .then(async (ctx) => {
        if (!ctx) return;
        crowd = await import('./dress-attach').then((m) => m.attachDressed(view, def, ctx));
      })
      .catch((error: unknown) => log.warn('dressed NPCs unavailable', error));
    system.setReadiness(async (opts) => {
      const t0 = performance.now();
      const timeoutMs = opts.timeoutMs ?? 20_000;
      let timer: ReturnType<typeof setTimeout> | null = null;
      const gaveUp = new Promise<'timeout'>((res) => {
        timer = setTimeout(() => res('timeout'), timeoutMs);
      });
      const first = await Promise.race([ready, gaveUp]);
      const left = Math.max(1, timeoutMs - (performance.now() - t0));
      const c = crowd as DressedCrowd | null;
      const out =
        first === 'timeout'
          ? { dressed: c?.count ?? 0, waiting: c?.queued ?? 0, timedOut: true }
          : c
            ? await c.whenReady({ timeoutMs: left })
            : { dressed: 0, waiting: 0, timedOut: false };
      if (timer !== null) clearTimeout(timer);
      return out;
    });
  }
  return system;
}
