/**
 * `?scene=test` with a player: the renderer test scene (terrain + props) plus physics, a
 * first-person player and a small obstacle course 6 m south of the spawn for step, mantle,
 * crouch and slope checks. Props get colliders, so the buildings and figures block.
 *
 * Click the game to lock the mouse; WASD/arrows move, Shift runs, Space jumps (or mantles
 * at a ledge), C crouches. `&cam=x,y,z,yaw,pitch` keeps the camera fixed (render checks)
 * while the player still simulates. In `?test=1` the hook's `input()` drives the player.
 *
 * E-08a: the player's own animated hero body loads after the first frame (`&body=0` turns
 * it off); `&animnpcs=40` adds that many animated hero copies walking near the spawn
 * (slice crowd perf check). Both load from packs (E-13) at the preset's texture tier; the
 * dev and preview servers serve the pipeline output as the `dev` pack (vite.config.ts).
 *
 * E-10: `&horse=1` adds the horse test course (its own lazy chunk) and seats the player;
 * `&horse=2` leaves the horse riderless next to the course start (E mounts within reach).
 *
 * E-11a: a mission with actors or groups gets its NPCs from the `npc.mission` command (the
 * NPC chunk loads only then): they see this player, stand on this ground, are blocked by
 * its buildings and the musket's smoke, and are drawn as placeholder bodies.
 * E-11b: their balls fly against the same buildings and terrain, their shots puff into the
 * musket's smoke, and the player's balls strike them.
 *
 * E-08b: `&pair=assist` walks a hero beside the player in the M11 assisted walk (the player's
 * body is the helper; the pace is capped while paired), `&pair=carry` puts one 1.7 m ahead in
 * the M12 body carry (placeholder grip, a stand-in load between them), and `&rider=1` seats a
 * hero on a placeholder horse walking a circle 12 m north of the spawn.
 *
 * E-09: with animated characters the speech pass (its own lazy chunk) gives every hero face
 * silent speech; the player body speaks as `player`, crowd copies as `crowd-<i>`, and
 * `&talker=1` stands a hero 2.5 m north of the spawn, facing it, as `talker`.
 */
import { BoxGeometry, CapsuleGeometry, Mesh, MeshStandardNodeMaterial } from 'three/webgpu';
import { attachPacks } from '../../core/assets/attach';
import { tierForSize } from '../../core/assets/pack-format';
import { effectivePreset, type GraphicsChoice } from '../../core/capabilities/graphics';
import type { Engine } from '../../core/engine';
import { log } from '../../core/log';
import type { Heightmap } from '../../core/terrain/heightmap';
import { Group, interactionGroups } from '../../physics/groups';
import { rigForCharacter, rigForSex, type RigSpec } from './rigs';
import { loadRapier, type Rapier } from '../../physics/rapier';
import { createTerrainCollider, type TerrainCollider } from '../../physics/terrain-collider';
import { PhysicsWorld, type BoxSpec } from '../../physics/world';
import {
  AnimatedCharacter,
  AnimSystem,
  characterAssetsAvailable,
  FP_HIDDEN_LAYER,
  loadCharacterAsset,
  loadPoseSet,
  PAIR_KINDS,
  PairController,
  pairSpec,
  seatCharacter,
  seatRider,
  type CharacterAsset,
  type GroundQuery,
  type PairKind,
} from '../../render/anim';
import { attachTerrain } from '../../render/terrain/attach';
import { Terrain } from '../../render/terrain/terrain';
import { startTestScene, testSceneHeightmap, type TestScene } from '../../render/test-scene';
import { PlayerMusketVisuals } from '../weapons/musket-view';
import { smokeLookFor } from '../weapons/smoke-look';
import { PlayerMusket } from '../weapons/player-musket';
import type { MissionBoat } from '../boat/mission-boat';
import type { MissionHorse } from '../horse/mission-horse';
import { WalkSurfaces } from './walk-surfaces';
import type { SabreStriker } from '../horse/sabre';
import type { MissionDef } from '../../missions/schema';
import type { DressContext } from '../npc/dress-attach';
import type { SmokeField } from '../weapons/smoke';
import { InputDevice } from './input';
import { Player } from './player';
import { createTerrainSwap } from './terrain-swap';
import { PlayerBody } from './player-body';
import { attachPlayerDress } from './player-dress';

/** One obstacle of the test course. Heights are above the ground at the item's centre. */
export interface CourseItem {
  name: string;
  kind: 'block' | 'ceiling' | 'ramp';
  /** Centre x and the near (north) edge z. */
  x: number;
  z: number;
  /** Width along x, depth along z, m. */
  width: number;
  depth: number;
  /** Block: top height. Ceiling: clearance under the slab. Ramp: unused. */
  height: number;
  /** Ramp slope, degrees (rises southwards). */
  slopeDeg?: number;
  color: number;
}

/** Course 6 m south of the spawn, east to west. Walk south (heading 180) into it. */
export const TEST_COURSE: readonly CourseItem[] = [
  {
    name: 'step-0.3',
    kind: 'block',
    x: -9,
    z: 6,
    width: 2,
    depth: 2,
    height: 0.3,
    color: 0x9a8a70,
  },
  {
    name: 'block-0.5',
    kind: 'block',
    x: -6,
    z: 6,
    width: 2,
    depth: 1.5,
    height: 0.5,
    color: 0x8a7a60,
  },
  {
    name: 'block-1.0',
    kind: 'block',
    x: -3,
    z: 6,
    width: 2,
    depth: 1.5,
    height: 1.0,
    color: 0x7a6a50,
  },
  { name: 'wall-1.6', kind: 'block', x: 0, z: 6, width: 2, depth: 1, height: 1.6, color: 0x6a5a48 },
  {
    name: 'ceiling-1.2',
    kind: 'ceiling',
    x: 3,
    z: 6,
    width: 2,
    depth: 3,
    height: 1.2,
    color: 0x5a4a3a,
  },
  {
    name: 'ramp-30',
    kind: 'ramp',
    x: 6,
    z: 6,
    width: 2,
    depth: 6,
    height: 0,
    slopeDeg: 30,
    color: 0x8f8f80,
  },
  {
    name: 'ramp-55',
    kind: 'ramp',
    x: 9,
    z: 6,
    width: 2,
    depth: 4,
    height: 0,
    slopeDeg: 55,
    color: 0x707068,
  },
];

const BURY = 0.6;
const SLAB = 0.3;
const RAMP_THICK = 0.4;

/** Physics boxes for one course item (ground sampled at its centre). */
export function courseBoxes(
  item: CourseItem,
  groundAt: (x: number, z: number) => number,
): BoxSpec[] {
  const cz = item.z + item.depth / 2;
  const g = groundAt(item.x, cz);
  const hx = item.width / 2;
  if (item.kind === 'block') {
    const hy = (item.height + BURY) / 2;
    return [{ x: item.x, y: g + item.height - hy, z: cz, hx, hy, hz: item.depth / 2 }];
  }
  if (item.kind === 'ceiling') {
    const postW = 0.2;
    const top = g + item.height;
    const postHy = (item.height + BURY) / 2;
    return [
      { x: item.x, y: top + SLAB / 2, z: cz, hx: hx + postW, hy: SLAB / 2, hz: item.depth / 2 },
      {
        x: item.x - hx - postW / 2,
        y: top - postHy,
        z: cz,
        hx: postW / 2,
        hy: postHy,
        hz: item.depth / 2,
      },
      {
        x: item.x + hx + postW / 2,
        y: top - postHy,
        z: cz,
        hx: postW / 2,
        hy: postHy,
        hz: item.depth / 2,
      },
    ];
  }
  // Ramp rising southwards (+z) from its near edge: top surface passes through (z, ground).
  const a = ((item.slopeDeg ?? 30) * Math.PI) / 180;
  const gz = groundAt(item.x, item.z);
  const half = item.depth / 2;
  return [
    {
      x: item.x,
      y: gz + half * Math.sin(a) - (RAMP_THICK / 2) * Math.cos(a),
      z: item.z + half * Math.cos(a) + (RAMP_THICK / 2) * Math.sin(a),
      hx,
      hy: RAMP_THICK / 2,
      hz: half,
      rotX: -a,
    },
  ];
}

export interface PlayerTestScene extends TestScene {
  physics: PhysicsWorld;
  player: Player;
  musket: PlayerMusket;
  /** Resolves when the animated body (and any crowd) is in the scene, or null if off/failed. */
  anim: Promise<AnimSystem | null>;
  /**
   * E-26: replaces the ground (terrain mesh and LOD pass, Rapier heightfield, `groundAt` readers,
   * `scene.map`, `scene.terrain`) with this heightmap; resolves once the new shaders are ready.
   * Swaps queue. The level's staged assembly (src/level/staged.ts) picks it up by itself.
   */
  swapTerrain: (map: Heightmap) => Promise<void>;
  /** Quays and ship decks above the terrain (the level registers them); NPC feet follow them. */
  walk: WalkSurfaces;
}

/** L-01: a mission level's own ground; the generic test content stays off. */
export interface PlayerSceneLevel {
  map: Heightmap;
  /** The player's body for this mission (the level reads `SaveData.sexPick`); default male. */
  sex?: 'male' | 'female';
}

export async function startPlayerTestScene(
  engine: Engine,
  host: HTMLElement,
  choice: GraphicsChoice,
  level?: PlayerSceneLevel,
): Promise<PlayerTestScene> {
  const rapierReady = loadRapier();
  const params = new URLSearchParams(location.search);
  const cam = (params.get('cam') ?? '').split(',').map(Number);
  const fixedCamera = cam.length === 5 && cam.every(Number.isFinite);
  let map = level?.map ?? testSceneHeightmap();
  const walk = new WalkSurfaces();
  let physics: PhysicsWorld | null = null;
  let player: Player | null = null;
  let musket: PlayerMusket | null = null;
  let fpVisuals: PlayerMusketVisuals | null = null;
  let rapierMod: Rapier | null = null;
  let terrainCollider: TerrainCollider | null = null;
  // E-11c: the animation system and its base character, for dressing the mission's NPCs. It
  // resolves when the animated body is up (null when the scene runs without bodies).
  let resolveDress!: (ctx: DressContext | null) => void;
  const dressGate = new Promise<DressContext | null>((r) => (resolveDress = r));

  const scene = await startTestScene(engine, host, choice, {
    map,
    ...(level ? { props: false } : {}),
    externalCamera: !fixedCamera,
    setup: async (s) => {
      const rapier = await rapierReady;
      rapierMod = rapier;
      physics = new PhysicsWorld(rapier);
      terrainCollider = createTerrainCollider(rapier, physics.world, map);
      for (const b of s.boxes) physics.addBox({ ...b });
      const figureHandles = s.figures.map(
        (f) => physics!.addCapsule(f.x, f.y, f.z, f.halfHeight, f.radius).handle,
      );
      if (!level) addCourse(s, physics, map);
      physics.attach(engine);

      const input = new InputDevice({
        keys: window,
        mouse: document,
        lockElement: () => host.querySelector('canvas'),
        doc: document,
        pointerFree: () => engine.controls.view().pointer,
      });
      // Quays and decks the level registers lift the NPCs' floor above the heightmap.
      const groundAt = (x: number, z: number): number => walk.height(x, z, map.sampleSurface(x, z));
      player = new Player(engine, physics, {
        spawn: { x: 0, y: groundAt(0, 0) + 0.05, z: 0 },
        heading: 0,
        input,
        groundAt,
      });
      player.attach();
      // E-07: the player's musket; the figure proxies are its targets.
      const itemParam = params.get('musket');
      musket = new PlayerMusket(engine, physics, player, itemParam ? { item: itemParam } : {});
      figureHandles.forEach((h, i) => musket!.targets.set(h, `figure-${i}`));
      musket.attach();
      if (!fixedCamera) {
        const visuals = new PlayerMusketVisuals(s.render.camera, s.render.scene, musket.smoke, {
          barrel: musket.item.barrel,
          // The flash light costs every lit pixel a point-light term; Low keeps the sprite only.
          light: effectivePreset(choice).id !== 'low' && params.get('flashlight') !== '0',
          // E-12a: the preset's smoke look; Low draws it into the half-resolution layer.
          smokeLook: smokeLookFor(effectivePreset(choice).id),
          particles: s.render.particles,
          particleDepth: s.render.particleDepth,
        });
        musket.visuals = visuals;
        fpVisuals = visuals;
        const m = musket;
        s.render.addStats('musket', () => ({
          smokePuffs: m.smoke.puffs.length,
          smokeBlobs: visuals.smokeBlobs(),
          ballStrikes: visuals.strikes(),
          ballsInFlight: m.projectiles.active,
        }));
      }
      // E-14: `&boat=1` adds the boat test corridor (its own lazy chunk) and seats the player.
      let missionBoat: Promise<MissionBoat> | null = null;
      if (params.get('boat')) {
        const [boatMod, link] = await Promise.all([
          import('../boat/test-corridor'),
          import('../boat/mission-boat'),
        ]);
        const sys = boatMod.attachBoatTest(engine, s, player, params);
        missionBoat = Promise.resolve(link.missionBoatFor(engine, sys, groundAt));
      }
      // E-14b: the scene's boat for mission `boat` actions, made on first request (the boat
      // chunk loads only for a mission that uses it). Steps after physics and the player.
      const seated = player;
      // 'boat.mission' = BOAT_MISSION_COMMAND in ../mission/boat-link (a string here, so
      // this chunk does not pull in the mission code).
      engine.addCommand(
        'boat.mission',
        () =>
          (missionBoat ??= import('../boat/mission-boat').then((m) =>
            m.attachMissionBoat(engine, {
              player: seated,
              scene: s.render.scene,
              groundAt,
              kit: { render: s.render, tier: tierForSize(effectivePreset(choice).textureTier) },
            }),
          )),
      );
      // E-10: `&horse=1|2` adds the horse test course (its own lazy chunk).
      let missionHorse: Promise<MissionHorse> | null = null;
      const rider = player;
      const phys = physics;
      // E-33: the mounted player's sabre cuts through the musket's melee layers (NPC bodies).
      const sabreStriker: SabreStriker = (x, y, z, h, reach, weapon) =>
        musket!.strikeMelee(x, y, z, h, reach, weapon);
      if (params.get('horse')) {
        const mod = await import('../horse/test-course');
        missionHorse = Promise.resolve(
          mod.attachHorseTest(engine, s, rider, phys, rapier, params, sabreStriker).mission,
        );
      }
      // E-10: the scene's horse for missions with a mounted role, made on first request
      // (the horse chunk loads only for such a mission). Steps after physics and the player.
      // 'horse.mission' = HORSE_MISSION_COMMAND in ../mission/horse-link.
      engine.addCommand(
        'horse.mission',
        () =>
          (missionHorse ??= Promise.all([
            import('../horse/mission-horse'),
            import('../horse/horse-ground'),
          ]).then(([m, g]) =>
            m.attachMissionHorse(engine, {
              player: rider,
              scene: s.render.scene,
              ground: g.physicsGround(rapier, phys, groundAt),
              striker: sabreStriker,
              camera: s.render.camera,
              cameraHeld: () => s.render.cameras.active,
            }),
          )),
      );
      // E-11a: the mission's NPCs, made per mission on request (the NPC chunk loads only for a
      // mission with actors or groups). Step after physics and the player.
      // 'npc.mission' = NPC_MISSION_COMMAND in ../mission/npc-link.
      const sightLine = sightLineFor(rapier, phys, rider.controller.collider, musket.smoke);
      const npcShadows = effectivePreset(choice).id !== 'low';
      const npcSmoke = musket.smoke;
      const npcMusket = musket;
      const ballCast = ballCastFor(rapier, phys, rider.controller.collider);
      engine.addCommand('npc.mission', (def, stage) =>
        import('../npc/mission-npc').then((m) =>
          m.attachMissionNpcs(engine, def as MissionDef, {
            player: rider,
            scene: s.render.scene,
            groundAt,
            sightLine,
            ...(typeof stage === 'string' ? { stage } : {}),
            shadows: npcShadows,
            smoke: npcSmoke,
            ballCast,
            musket: npcMusket,
            dress: dressGate,
            gun: {
              presetId: effectivePreset(choice).id,
              viewer: () => s.render.camera.position,
              player: () => rider.pose,
              kick: (pitch, roll) => rider.rig.kick(pitch, roll),
              smoke: npcSmoke,
            },
          }),
        ),
      );
      if (!fixedCamera) {
        const camera = s.render.camera;
        const p = player;
        engine.addFrameSystem('player-render-camera', () => {
          const pose = p.pose;
          camera.position.set(pose.x, pose.y, pose.z);
          camera.rotation.set(pose.pitch, -pose.heading, pose.roll, 'YXZ');
          if (camera.fov !== pose.fov) {
            camera.fov = pose.fov;
            camera.updateProjectionMatrix();
          }
        });
      }
    },
  });
  const npcs = Math.max(0, Math.min(200, Math.floor(Number(params.get('animnpcs')) || 0)));
  // Character assets come from packs; a build without them (the thin mission build) runs
  // the scene without bodies and never requests them.
  attachPacks(engine, params);
  // E-23: the ART-09 arms, gun and drill clips replace the placeholder musket once loaded
  // (own lazy chunk; after the renderer starts; no packs or `?fp=0` keep the placeholder).
  if (fpVisuals && params.get('fp') !== '0') {
    const visuals = fpVisuals;
    const fpMusket = musket!;
    void import('../weapons/fp/fp-attach')
      .then((fp) =>
        fp.attachFirstPerson(engine, scene.render, fpMusket, visuals, {
          preset: effectivePreset(choice),
          outfit: params.get('outfit'),
          ownDepth: params.get('fpdepth') !== '0',
          headBob: () => player?.settings.headBob ?? true,
        }),
      )
      .catch((error: unknown) => log.warn('first-person arms failed', error));
  }
  // E-30: `?sex=female` gives the player the woman's rig (hero_f with its own set loco_base_f).
  const playerRig = rigForSex(
    level?.sex === 'female' || params.get('sex') === 'female' ? 'female' : 'male',
  );
  const served = characterAssetsAvailable(playerRig.id, playerRig.set);
  if (!served) log.info('animated characters off: no character pack in this build');
  const anim =
    served && (params.get('body') !== '0' || npcs > 0 || params.get('talker') === '1')
      ? attachAnimation(engine, scene, choice, player!, physics!, rapierMod!, {
          body: params.get('body') !== '0',
          firstPerson: !fixedCamera,
          npcs,
          talker: params.get('talker') === '1',
          pair: (PAIR_KINDS as readonly string[]).includes(params.get('pair') ?? '')
            ? (params.get('pair') as PairKind)
            : null,
          rider: params.get('rider') === '1',
          dress: resolveDress,
          rig: playerRig,
        }).catch((error: unknown) => {
          // Assets missing or broken: the scene runs without bodies.
          log.warn('animated characters unavailable', error);
          return null;
        })
      : Promise.resolve(null);
  // No animation system (no packs, bodies off, load failed): the NPCs stay capsules.
  void anim.then((a) => {
    if (!a) resolveDress(null);
  });
  // UI-04: the HUD (compass, rounds and lock state, prompts; H hides it). A lazy chunk;
  // `?hud=0` leaves it out. Attaching twice on one engine returns the first.
  const hudPlayer = player!;
  const hudMusket = musket!;
  void import('../../ui/hud')
    .then((m) => m.attachHud(engine, host, { player: hudPlayer, musket: hudMusket }))
    .catch((error: unknown) => log.warn('HUD unavailable', error));
  // E-26: the ground swap for staged missions. The scene object keeps its identity, so the level
  // and every system holding it see the new `map` and `terrain` after a swap.
  const swapRapier = rapierMod!;
  const swapPhysics = physics!;
  const swapPreset = effectivePreset(choice);
  const swapTerrain = createTerrainSwap({
    scene,
    engine,
    makeTerrain: (m) =>
      new Terrain(m, swapPreset, { fovY: (scene.render.camera.fov * Math.PI) / 180 }),
    attach: (t) => attachTerrain(engine, scene.render, t),
    makeCollider: (m) => createTerrainCollider(swapRapier, swapPhysics.world, m),
    removeCollider: (c) => swapPhysics.world.removeRigidBody(c.body),
    initialCollider: terrainCollider!,
    setMap: (m) => (map = m),
  });
  return Object.assign(scene, {
    physics: swapPhysics,
    player: player!,
    musket: musket!,
    anim,
    swapTerrain,
    walk,
  });
}

/**
 * NPC line of sight (E-11a): a ray from the NPC's eye to the player's chest against
 * buildings, props and terrain (0 when blocked), then the share the musket smoke lets through.
 */
function sightLineFor(
  rapier: Rapier,
  physics: PhysicsWorld,
  exclude: unknown,
  smoke: SmokeField,
): (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => number {
  const groups = interactionGroups(Group.PLAYER, Group.STATIC | Group.TERRAIN);
  const ray = new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 });
  const a = { x: 0, y: 0, z: 0 };
  const b = { x: 0, y: 0, z: 0 };
  return (ax, ay, az, bx, by, bz) => {
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.5) return 1;
    ray.origin = { x: ax, y: ay, z: az };
    ray.dir = { x: dx / len, y: dy / len, z: dz / len };
    const hit = physics.world.castRay(
      ray,
      len - 0.4,
      true,
      rapier.QueryFilterFlags.EXCLUDE_SENSORS,
      groups,
      exclude as Parameters<typeof physics.world.castRay>[5],
    );
    if (hit) return 0;
    a.x = ax;
    a.y = ay;
    a.z = az;
    b.x = bx;
    b.y = by;
    b.z = bz;
    return smoke.lineVisibility(a, b);
  };
}

/**
 * NPC balls (E-11b): the nearest building, prop or terrain hit along a ball's chord. NPC
 * bodies and the player are tested by the NPC code itself.
 */
function ballCastFor(
  rapier: Rapier,
  physics: PhysicsWorld,
  exclude: unknown,
): (
  o: { x: number; y: number; z: number },
  d: { x: number; y: number; z: number },
  max: number,
) => { distance: number; handle: number } | null {
  const groups = interactionGroups(Group.PLAYER, Group.STATIC | Group.TERRAIN);
  const ray = new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
  return (o, d, max) => {
    ray.origin = { x: o.x, y: o.y, z: o.z };
    ray.dir = { x: d.x, y: d.y, z: d.z };
    const hit = physics.world.castRay(
      ray,
      max,
      true,
      rapier.QueryFilterFlags.EXCLUDE_SENSORS,
      groups,
      exclude as Parameters<typeof physics.world.castRay>[5],
    );
    return hit ? { distance: hit.timeOfImpact, handle: hit.collider.handle } : null;
  };
}

/** Ground under a point: a short physics ray (course blocks, props), else the heightmap. */
function groundQuery(
  rapier: Rapier,
  physics: PhysicsWorld,
  mapOf: () => Heightmap,
  exclude: unknown,
): GroundQuery {
  const groups = interactionGroups(Group.PLAYER, Group.STATIC | Group.TERRAIN);
  const ray = new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
  return (x, z, yHint) => {
    ray.origin = { x, y: yHint + 0.6, z };
    const hit = physics.world.castRay(
      ray,
      1.2,
      true,
      rapier.QueryFilterFlags.EXCLUDE_SENSORS,
      groups,
      exclude as Parameters<typeof physics.world.castRay>[5],
    );
    return hit ? yHint + 0.6 - hit.timeOfImpact : mapOf().sampleSurface(x, z);
  };
}

async function attachAnimation(
  engine: Engine,
  s: TestScene,
  choice: GraphicsChoice,
  player: Player,
  physics: PhysicsWorld,
  rapier: Rapier,
  opts: {
    body: boolean;
    firstPerson: boolean;
    npcs: number;
    talker: boolean;
    pair: PairKind | null;
    rider: boolean;
    /** E-11c: hands the NPC system what it needs to dress pool members. */
    dress: (ctx: DressContext) => void;
    /** E-30: the player's rig and its clip set (hero_m with loco_base, or hero_f with loco_base_f). */
    rig: RigSpec;
  },
): Promise<AnimSystem> {
  const renderer = s.render.gpu;
  if (!renderer) throw new Error('renderer not started');
  const asset = await loadCharacterAsset(renderer, {
    id: opts.rig.id,
    set: opts.rig.set,
    tier: tierForSize(effectivePreset(choice).textureTier),
    preset: effectivePreset(choice).id,
  });
  if (asset.skin) {
    const { attachSkinPanel } = await import('../../render/materials/skin-runtime');
    attachSkinPanel(engine, asset.skin);
  }
  const anim = new AnimSystem(engine, s.render.camera, effectivePreset(choice));
  const ground = groundQuery(rapier, physics, () => s.map, player.controller.collider);
  const faces: Array<[string, AnimatedCharacter]> = [];
  if (opts.body) {
    const body = new PlayerBody(engine, player, asset, { ground });
    if (!opts.firstPerson) body.character.setFirstPerson(false);
    s.render.scene.add(body.character.root);
    body.attach(anim);
    faces.push(['player', body.character]);
    // The body is the bare base character: it wears the role's outfit once a mission names one.
    attachPlayerDress(engine, {
      character: body.character,
      rigId: opts.rig.id,
      renderer,
      tier: tierForSize(effectivePreset(choice).textureTier),
      preset: effectivePreset(choice),
      compile: () => s.render.compile(),
    });
    // E-08b: the partner registers after the body (it is placed from the body's pose).
    if (opts.pair) {
      const partner = addPairWalk(engine, s, anim, asset, body, player, opts.pair);
      if (partner) faces.push([`pair-${opts.pair}`, partner]);
    }
  }
  // Head parts are hidden from the main camera; the sun's shadow camera still draws them.
  s.render.sky.sun.shadow.camera.layers.enable(FP_HIDDEN_LAYER);
  addCrowd(engine, s, anim, asset, opts.npcs).forEach((ch, i) => faces.push([`crowd-${i}`, ch]));
  if (opts.talker) faces.push(['talker', addTalker(s, anim, asset)]);
  if (opts.rider) faces.push(['rider', await addRider(engine, s, anim, asset)]);
  anim.attach(s.render);
  // E-09: silent speech runs after the animation pass (registered after it).
  const { attachSpeech } = await import('../speech');
  const speech = attachSpeech(engine, anim, s.render, effectivePreset(choice));
  for (const [id, ch] of faces) speech.bind(id, ch);
  s.render.addStats('anim', () => {
    const v = anim.view();
    return {
      characters: v.characters,
      updated: v.updatedLastFrame,
      ms: v.avgMs,
      mainDraws: v.mainDraws,
    };
  });
  // Warm every LOD's shaders now; a LOD's first appearance would otherwise compile
  // mid-game (a long stall on WebGL2).
  const warm = new AnimatedCharacter(asset, { footIk: false });
  warm.showAllLods();
  // Under the ground while the compile runs (frames keep drawing meanwhile).
  warm.root.position.copy(s.render.camera.position).y -= 100;
  s.render.scene.add(warm.root);
  await s.render.compile();
  warm.dispose();
  const preset = effectivePreset(choice);
  opts.dress({
    engine,
    scene: s.render.scene,
    renderer,
    anim,
    base: asset,
    // Pools built on the other rig (the woman's cuts) load it on first use, with its own set.
    loadBase: async (character) => {
      const rig = rigForCharacter(character);
      if (!rig || !characterAssetsAvailable(rig.id, rig.set)) return null;
      return loadCharacterAsset(renderer, {
        id: rig.id,
        set: rig.set,
        tier: tierForSize(preset.textureTier),
        preset: preset.id,
      });
    },
    preset,
    tier: tierForSize(preset.textureTier),
    compile: () => s.render.compile(),
  });
  return anim;
}

/**
 * Debug crowd: hero copies on a grid 6-30 m north of the spawn, each walking a circle at
 * its own speed (idle to run, some crouched), so every blend and LOD band is on screen.
 */
function addCrowd(
  engine: Engine,
  s: TestScene,
  anim: AnimSystem,
  asset: CharacterAsset,
  n: number,
): AnimatedCharacter[] {
  const out: AnimatedCharacter[] = [];
  const rng = engine.rng.fork('anim-crowd');
  const ground = (x: number, z: number): number => s.map.sampleSurface(x, z);
  for (let i = 0; i < n; i++) {
    const cx = ((i % 8) - 3.5) * 3;
    const cz = -6 - Math.floor(i / 8) * 5;
    const radius = rng.range(0.8, 2);
    const speed = [0, 0.6, 1.2, 2, 3, 4.4, 1.1, 0.9][i % 8]!;
    const crouch = i % 8 >= 6;
    let angle = rng.range(0, Math.PI * 2);
    const ch = new AnimatedCharacter(asset, {
      ground: (x, z) => ground(x, z),
      lod: 2,
      heading: rng.range(0, Math.PI * 2),
    });
    s.render.scene.add(ch.root);
    out.push(ch);
    const place = { x: cx, y: 0, z: cz };
    anim.add(ch, (c, dt) => {
      angle += (speed / radius) * dt;
      const vx = -Math.sin(angle) * speed;
      const vz = Math.cos(angle) * speed;
      place.x = cx + Math.cos(angle) * radius;
      place.z = cz + Math.sin(angle) * radius;
      place.y = ground(place.x, place.z);
      const p = c.params;
      p.speed = speed;
      p.vx = vx;
      p.vz = vz;
      p.stance = crouch ? 'crouch' : 'stand';
      p.heading = speed > 0 ? Math.atan2(vx, -vz) : p.heading + dt * 0.4;
      p.grounded = true;
      return place;
    });
  }
  return out;
}

/**
 * E-08b: a hero paired with the player's body: the assisted walk (the body is the helper)
 * or the body carry (the body at the shoulders, the partner at the feet, a stand-in load
 * between). The player's pace is capped at the pair's speed; `anim.pair off` lets go.
 */
function addPairWalk(
  engine: Engine,
  s: TestScene,
  anim: AnimSystem,
  asset: CharacterAsset,
  body: PlayerBody,
  player: Player,
  kind: PairKind,
): AnimatedCharacter | null {
  const spec = pairSpec(kind, asset.set.manifest);
  if (!spec) {
    log.warn(`pair ${kind}: the animation set has no walk to stand in`);
    return null;
  }
  const anchor = kind === 'assist' ? 'helper' : 'shoulders';
  const pair = new PairController(spec, anchor);
  pair.bind(anchor, body.character);
  const ground = (x: number, z: number): number => s.map.sampleSurface(x, z);
  const partner = new AnimatedCharacter(asset, { ground: (x, z) => ground(x, z) });
  partner.snap(player.heading, 'stand');
  s.render.scene.add(partner.root);
  pair.bind(pair.partnerRole, partner);
  const place = { x: 0, y: 0, z: 0 };
  const removers = [
    anim.add(partner, (c) => {
      pair.partnerPlace(place);
      place.y = ground(place.x, place.z);
      const bp = body.character.params;
      const p = c.params;
      p.speed = bp.speed;
      p.vx = bp.vx;
      p.vz = bp.vz;
      p.stance = 'stand';
      p.heading = pair.heading;
      p.grounded = true;
      return place;
    }),
    anim.addPair(pair),
  ];
  if (pair.load) {
    // Stand-in load: a capsule lying along the pair's line until bodies are carried.
    const g = new CapsuleGeometry(0.18, 1.2, 3, 8);
    g.rotateX(Math.PI / 2);
    const m = new Mesh(g, new MeshStandardNodeMaterial({ color: 0x4a3a2a, roughness: 0.9 }));
    m.castShadow = true;
    pair.load.add(m);
    s.render.scene.add(pair.load);
  }
  const ctl = player.controller;
  ctl.speedLimit = pair.speedCap;
  engine.addCommand('anim.pair', (op) => {
    if (op === 'off') {
      pair.release();
      for (const r of removers.splice(0)) r();
      partner.dispose();
      ctl.speedLimit = Number.POSITIVE_INFINITY;
    }
    return removers.length > 0 ? pair.view() : null;
  });
  return partner;
}

/**
 * E-08b: a hero seated on a placeholder horse that walks a 6 m circle 12 m north of the
 * spawn (ADR 0012 S-19: the rider rides the saddle socket and holds the seated pose).
 */
async function addRider(
  engine: Engine,
  s: TestScene,
  anim: AnimSystem,
  asset: CharacterAsset,
): Promise<AnimatedCharacter> {
  const [{ HorseVisual }, profiles, sim] = await Promise.all([
    import('../horse/horse-view'),
    import('../horse/horse-profiles'),
    import('../horse/horse-sim'),
  ]);
  const profile = profiles.horseProfile(profiles.DEFAULT_HORSE_PROFILE);
  const horse = new HorseVisual(profile);
  s.render.scene.add(horse.root);
  const ground = (x: number, z: number): number => s.map.sampleSurface(x, z);
  const st = sim.newHorseState(profile, 0, -12, 0, ground(0, -12));
  const pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
  const cx = 0;
  const cz = -12;
  const radius = 6;
  const rider = { speed: 1.5, angle: 0 };
  const ch = new AnimatedCharacter(asset, { footIk: false });
  // ART-10b riding clips when the packs hold them; the procedural hold otherwise.
  const poseSet = s.render.gpu ? await loadPoseSet(s.render.gpu) : null;
  const ride = poseSet ? seatRider(ch, horse.seat, poseSet).ride : null;
  if (!ride) seatCharacter(ch, horse.seat);
  const at = { x: 0, y: 0, z: 0 };
  anim.add(ch, (c, dt) => {
    rider.angle += (rider.speed / radius) * dt;
    pose.x = cx + Math.cos(rider.angle) * radius;
    pose.z = cz + Math.sin(rider.angle) * radius;
    pose.y = ground(pose.x, pose.z);
    // Tangent of the circle, clockwise from north.
    pose.yaw = Math.atan2(-Math.sin(rider.angle), -Math.cos(rider.angle));
    st.speed = rider.speed;
    st.phase += sim.strideRate(profile, rider.speed) * dt;
    horse.update(pose, st);
    if (ride) {
      const gait = sim.gaitAtSpeed(profile, rider.speed);
      ride.drive(
        c,
        sim.strideRate(profile, rider.speed),
        gait === 'gallop',
        gait === 'halt',
        -rider.speed / radius,
      );
    }
    const p = c.params;
    p.speed = 0;
    p.vx = 0;
    p.vz = 0;
    p.stance = 'stand';
    p.grounded = false;
    horse.seat.updateWorldMatrix(true, false);
    at.x = horse.seat.matrixWorld.elements[12]!;
    at.y = horse.seat.matrixWorld.elements[13]!;
    at.z = horse.seat.matrixWorld.elements[14]!;
    return at;
  });
  engine.addCommand('anim.rider', (key, value) => {
    if (key === 'speed' && typeof value === 'number') rider.speed = value;
    return {
      speed: rider.speed,
      seated: ch.seat !== null,
      clip: ride?.current ?? 'procedural',
      horse: { x: pose.x, z: pose.z, yawDeg: (pose.yaw * 180) / Math.PI },
    };
  });
  return ch;
}

/** E-09: a hero standing idle 2.5 m north of the spawn, facing it (south). */
function addTalker(s: TestScene, anim: AnimSystem, asset: CharacterAsset): AnimatedCharacter {
  const ground = (x: number, z: number): number => s.map.sampleSurface(x, z);
  const place = { x: 0, y: ground(0, -2.5), z: -2.5 };
  const ch = new AnimatedCharacter(asset, { ground: (x, z) => ground(x, z), heading: Math.PI });
  s.render.scene.add(ch.root);
  anim.add(ch, (c) => {
    const p = c.params;
    p.speed = 0;
    p.vx = 0;
    p.vz = 0;
    p.stance = 'stand';
    p.heading = Math.PI;
    p.grounded = true;
    return place;
  });
  return ch;
}

function addCourse(scene: TestScene, physics: PhysicsWorld, map: Heightmap): void {
  const groundAt = (x: number, z: number): number => map.sampleSurface(x, z);
  for (const item of TEST_COURSE) {
    const mat = new MeshStandardNodeMaterial({ color: item.color, roughness: 0.85 });
    for (const b of courseBoxes(item, groundAt)) {
      physics.addBox(b);
      const m = new Mesh(new BoxGeometry(b.hx * 2, b.hy * 2, b.hz * 2), mat);
      m.position.set(b.x, b.y, b.z);
      m.rotation.set(b.rotX ?? 0, b.rotY ?? 0, 0, 'YXZ');
      m.castShadow = true;
      m.receiveShadow = true;
      m.name = `course-${item.name}`;
      scene.render.scene.add(m);
    }
  }
}
