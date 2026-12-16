/**
 * Level assembly (L-01): puts a mission's map on the scene. A lazy chunk the mission boot loads
 * behind the loading screen, after the scene (terrain, physics, player) is up and before the
 * mission's crowd is made and the mission starts.
 *
 *   mood sky, grade and the kit trees, buildings, walls and fences from `attachEnvironment` and
 *   the layout; physics boxes for footprints, wall runs and trunks; placeholder props; roads, yards
 *   and grass on the ground; the player at the map's spawn; the interact prompt; the cutscene
 *   camera; the hour of `setEnvironment`; lit windows. `observers` plugs the mission host's world calls into all
 *   of it (see MissionObservers).
 *
 * Debug: panel "Level"; `__game.command('level')` and `state().sections.level` in test mode.
 */
import { Mesh, Group, type Object3D } from 'three/webgpu';
import { setCompassSource, type CompassTarget } from '../ui/hud/compass-targets';
import { getPackLoader } from '../core/assets/pack-loader';
import { tierForSize } from '../core/assets/pack-format';
import type { QualityPreset } from '../core/presets';
import type { Engine } from '../core/engine';
import { log } from '../core/log';
import { Rng } from '../core/rng';
import type { PlayerTestScene } from '../gameplay/player/test-scene';
import type { MissionObservers } from '../gameplay/mission/mission-host';
import type { MapDef, MissionDef } from '../missions/schema';
import { disposeGraph } from '../render/dispose-graph';
import { Water, attachWater } from '../render/water/water';
import { Grass, attachGrass } from '../render/vegetation/grass';
import { bakeGroundMask, type Footprint } from './ground-mask';
import { groundKindAt, occludedBy } from './hearing';
import type { CameraClaim } from '../render/camera-director';
import type { Collider } from '@dimforge/rapier3d-simd-compat';
import { attachEnvironment, type EnvironmentHandle } from '../render/env/attach';
import { KitModels, lodParts, type KitAsset } from '../render/env/kits';
import type { TreePlacement } from '../render/env/tree-field';
import {
  blockBoxes,
  blockGroups,
  layRun,
  scatterTrees,
  waterBodyBounds,
  type Circle,
  type KeepClear,
  type LevelBed,
  type LevelLayout,
  type Point,
  type PropPlacement,
  type RunPiece,
  type Run,
} from './layout';
import {
  INTERACT_REACH,
  MOUNTED_INTERACT_REACH,
  interactTargets,
  pickTarget,
  type InteractTarget,
} from './interact';
import { makeProp } from './props';
import type { LevelGun } from '../gameplay/gun/gun-system';
import { buildRunInstances, type RunPart } from './run-instances';
import {
  makeResolver,
  poseAt,
  resolveShots,
  totalSeconds,
  type ResolvedShot,
} from './cutscene-camera';
import { lightWindows, windowIntensity } from './windows';
import { loadShipKit, placeShip, shipKitFile, type ShipHandle } from './ship';
import { createShelterReporter, isSheltered, type ShelterBox, type ShelterTarget } from './shelter';
import type { InteractPrompt } from '../ui/prompt/interact-prompt';
import { isWalkable } from '../gameplay/player/walk-surfaces';
import { SmokeView } from '../gameplay/weapons/musket-view';
import { patchSmokeLook, smokeLookFor } from '../gameplay/weapons/smoke-look';
import { attachWading, type WadeState } from '../gameplay/player/wading';
import { AmbientSmoke } from './ambient-smoke';
import { WaterSet, type WaterSetSave } from './water-set';
import { buildPackhorseView, PackColliders, PackString, type PackSave } from './packhorses';

const DEG = Math.PI / 180;
/** Building and wall bases sit this far under the pad so the foundation hides the seam. */
const SINK = 0.2;
/** The art field gun (set-11-props); the gun drill works every one a layout places. */
const GUN_KIT_ID = 'pr_gun_6pdr';
/** Trunk colliders are added only this close to the spawn, metres (the far ones are scenery). */
const TRUNK_RANGE = 260;
/** The mood sky covers the slice's two days; other seasons keep the analytic sky. */
const MOOD_SKY_DATE = /^1775-04-/;

/** What a checkpoint keeps of the level (command `level.capture`). */
export interface LevelSave {
  water: WaterSetSave | null;
  packs: Array<PackSave | null>;
}

export interface LevelStats {
  /** The wading model while the level has water (debug panel). */
  wading: WadeState | null;
  /** Packhorses standing in strings. */
  packhorses: number;
  /** Ambient smoke plumes laid by the layout. */
  smokeEmitters: number;
  terrain: string;
  sky: 'mood' | 'analytic';
  landmarks: number;
  litBuildings: number;
  litWindowMaterials: number;
  trees: number;
  trunks: number;
  wallPieces: number;
  fencePieces: number;
  instancedDraws: number;
  props: number;
  colliders: number;
  roadStrips: number;
  /** Water surface height, or null for a dry map. */
  water: number | null;
  /** E-30: levels of the layout's local water bodies. */
  extraWater: number[];
  interactTargets: string[];
  missingKitIds: string[];
  assembleMs: number;
  /** Where the time went: sky and kit tables, buildings and trees and runs loaded, shader compile. */
  phaseMs: { env: number; place: number; compile: number };
}

export interface LevelHandle {
  readonly layout: LevelLayout;
  readonly env: EnvironmentHandle;
  readonly observers: MissionObservers;
  /** The ambient beds of the level standing now (the staged level swaps this with its stage). */
  readonly beds: readonly LevelBed[];
  /**
   * Test aid (`__mission.previewCutscene`): puts the cutscene camera on a named cutscene frozen at
   * `seconds`, without running the script. False when the mission has no such cutscene.
   */
  previewCutscene(id: string, seconds: number): boolean;
  /** Hands the camera back from a preview. */
  endCutscenePreview(): void;
  /** The player's saved body pick for this mission (Campaign save), for `mission.load`'s `sexPick`. */
  readonly sexPick?: 'male' | 'female' | null;
  /** What the layer is offering to use now (a marker or person), or null. */
  readonly offered: InteractTarget | null;
  stats(): LevelStats;
  dispose(): void;
}

export interface AssembleOptions {
  engine: Engine;
  scene: PlayerTestScene;
  mission: MissionDef;
  /**
   * The map to dress: its spawn, zones and paths. Default `mission.map`; a later stage passes
   * its own (the staged level, staged.ts).
   */
  map?: MapDef;
  /** The hour the sky starts at (default the mission's; a later stage carries its own). */
  hour?: number;
  /** The effective quality preset (a value import of the graphics gate here would join two chunks). */
  preset: QualityPreset;
  layout: LevelLayout;
  /** Where the interact prompt goes. */
  root: HTMLElement;
  /** The prompt factory (a lazy import in the caller keeps ui out of this chunk's graph). */
  createPrompt?: (root: HTMLElement) => InteractPrompt;
}

/** The kit's footprint of one asset: box centre and half extents in model space. */
function footprint(a: KitAsset): {
  cx: number;
  cy: number;
  cz: number;
  hx: number;
  hy: number;
  hz: number;
} {
  const { min, max } = a.bbox;
  return {
    cx: (min[0] + max[0]) / 2,
    cy: (min[1] + max[1]) / 2,
    cz: (min[2] + max[2]) / 2,
    hx: (max[0] - min[0]) / 2,
    hy: (max[1] - min[1]) / 2,
    hz: (max[2] - min[2]) / 2,
  };
}

/** Grass in a level (above Low): denser and nearer than the preset's open-field figures. */
const LEVEL_GRASS = {
  count: 14_000,
  radius: 32,
  tuft: 3,
  segments: 2,
  bladeHeight: 0.3,
  bladeWidth: 0.032,
} as const;

/** Pretty label of an interact key for the prompt ("KeyE" -> "E"). */
export function keyLabel(code: string | undefined): string {
  if (!code) return 'E';
  return code.replace(/^Key/, '').replace(/^Digit/, '');
}

/** With the heading and a model-space point, the map point of a model rotated by rotY at (x, z). */
function toMap(x: number, z: number, rotY: number, lx: number, lz: number): Point {
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  // three.js rotation about +Y by r: x' = x cos r + z sin r, z' = -x sin r + z cos r.
  return { x: x + lx * c + lz * s, z: z - lx * s + lz * c };
}

/** `CampaignSave.sexPick[missionId]`, or null (no save, no pick, or an unreadable store). */
export async function readSexPick(missionId: string): Promise<'male' | 'female' | null> {
  try {
    const { createDefaultSaveStore } = await import('../core/save');
    const save = await createDefaultSaveStore().loadCampaign();
    return save?.sexPick[missionId] ?? null;
  } catch {
    return null;
  }
}

/** Load-phase timeline for profiling (`performance.getEntriesByName('arc:...')`). */
const mark = (name: string): void => {
  try {
    performance.mark(`arc:${name}`);
  } catch {
    // No User Timing here.
  }
};

export async function assembleLevel(o: AssembleOptions): Promise<LevelHandle> {
  const t0 = performance.now();
  const { engine, scene, mission, layout } = o;
  const mapDef = o.map ?? mission.map;
  const startHour = o.hour ?? mission.environment.startHour;
  const render = scene.render;
  const preset = o.preset;
  const ground = (x: number, z: number): number => scene.map.sampleSurface(x, z);
  const disposers: Array<() => void> = [];
  const group = new Group();
  group.name = 'level';
  render.scene.add(group);
  // The level's own parts (props, runs, boxes) go up under this group; taking it down frees their
  // geometries too, so a stage swap does not strand them on the GPU.
  disposers.push(() => disposeGraph(group));
  // E-34: boats float on the level's own water, not on a flat stand-in plane.
  if (layout.water) {
    const surface = layout.water.level;
    disposers.push(engine.addCommand('level.water', () => mainWater?.level ?? surface));
  }
  const stats: LevelStats = {
    terrain: layout.terrain,
    sky: 'analytic',
    landmarks: 0,
    litBuildings: 0,
    litWindowMaterials: 0,
    trees: 0,
    trunks: 0,
    wallPieces: 0,
    fencePieces: 0,
    instancedDraws: 0,
    smokeEmitters: 0,
    wading: null,
    packhorses: 0,
    props: 0,
    colliders: 0,
    roadStrips: 0,
    water: null,
    extraWater: [],
    interactTargets: [],
    missingKitIds: [],
    assembleMs: 0,
    phaseMs: { env: 0, place: 0, compile: 0 },
  };

  // --- the player stands at the map's spawn -----------------------------------------------
  const spawn = mapDef.spawn;
  scene.player.teleport(spawn.position.x, spawn.position.z);
  scene.player.heading = (spawn.headingDeg ?? 0) * DEG;
  scene.player.pitch = 0;

  // --- environment: sky, grade, kits ------------------------------------------------------
  const env = await attachEnvironment(engine, render, {
    preset,
    hour: startHour,
    sky: MOOD_SKY_DATE.test(mission.date.start),
    season: mission.environment.season,
  });
  disposers.push(() => env.dispose());
  stats.sky = env.sky;
  stats.phaseMs.env = Math.round(performance.now() - t0);
  mark('level-env');
  const kits = env.kits;
  const models = new KitModels(render.gpu, getPackLoader(), tierForSize(preset.textureTier));
  disposers.push(() => models.dispose());
  const kit = (id: string): KitAsset | null => {
    const a = kits?.get(id) ?? null;
    if (!a && !stats.missingKitIds.includes(id)) stats.missingKitIds.push(id);
    return a;
  };

  const colliders: Collider[] = [];
  const addBox = (
    x: number,
    y: number,
    z: number,
    hx: number,
    hy: number,
    hz: number,
    rotY = 0,
    groups?: number,
  ): void => {
    colliders.push(scene.physics.addBox({ x, y, z, hx, hy, hz, rotY, groups }));
    stats.colliders++;
  };
  disposers.push(() => {
    for (const c of colliders.splice(0)) scene.physics.removeCollider(c);
  });

  // --- keep-clear set for trees --------------------------------------------------------------
  const circles: Circle[] = [...layout.clear];
  const lines: Array<{ points: readonly Point[]; half: number }> = [];
  for (const z of mapDef.zones) {
    if (z.shape === 'circle') circles.push({ x: z.center.x, z: z.center.z, r: z.radius });
  }
  for (const p of mapDef.paths)
    lines.push({ points: p.points.map((q) => ({ x: q.x, z: q.z })), half: 6 });
  circles.push({ x: spawn.position.x, z: spawn.position.z, r: 10 });
  for (const l of layout.landmarks) {
    const a = kits?.get(l.id);
    const r = a ? Math.hypot(footprint(a).hx, footprint(a).hz) + 4 : 12;
    circles.push({ x: l.x, z: l.z, r });
  }
  for (const r of [...layout.walls, ...layout.fences]) lines.push({ points: r.points, half: 3 });
  // Streets given as points keep trees off too (streets given as map paths are in `lines` already).
  for (const r of layout.roads)
    if (r.points) lines.push({ points: r.points, half: r.width / 2 + 3 });
  const clear: KeepClear = { circles, polygons: [...layout.greens], lines };

  // --- landmarks ---------------------------------------------------------------------------------
  /** E-19: the field guns placed, for the gun drill (gameplay/gun/gun-system.ts). */
  const guns: LevelGun[] = [];
  disposers.push(engine.addCommand('level.guns', () => guns));
  const lit: Array<{ materials: ReturnType<typeof lightWindows> }> = [];
  /** Roofed boxes (building footprints): a cutscene camera inside one is out of the rain. */
  const shelters: ShelterBox[] = [];
  const landmarkJobs = layout.landmarks.map(async (l) => {
    const asset = kit(l.id);
    if (!asset) return;
    const rot = l.rotY ?? 0;
    const bankEnds = l.bank
      ? [-1, 1].map((k) => toMap(l.x, l.z, rot, k * asset.bbox.max[0], 0))
      : [];
    const y =
      l.y ??
      (l.bank
        ? Math.max(...bankEnds.map((e) => ground(e.x, e.z)))
        : // A gun stands on its wheels: it is not bedded into the ground like a footing.
          ground(l.x, l.z) - (l.id === GUN_KIT_ID ? 0 : SINK));
    const obj = await env.addBuilding(l.id, l.x, y, l.z, l.rotY ?? 0);
    if (!obj) return;
    stats.landmarks++;
    if (l.id === GUN_KIT_ID)
      guns.push({ id: `gun:${l.x},${l.z}`, x: l.x, y, z: l.z, rotY: rot, object: obj });
    if (l.lit) {
      const mats = lightWindows(obj, windowIntensity(startHour));
      lit.push({ materials: mats });
      stats.litBuildings++;
      stats.litWindowMaterials += mats.length;
    }
    if (l.walk) {
      // A deck or pier: the kit's own collider slabs, so the water under it stays open.
      for (const b of l.walk) {
        const c = toMap(l.x, l.z, l.rotY ?? 0, b.c[0], b.c[2]);
        addBox(c.x, y + b.c[1], c.z, b.h[0], b.h[1], b.h[2], l.rotY ?? 0);
        // The men's floor follows the deck too (a quay or pier slab above the terrain).
        if (scene.walk && isWalkable({ hx: b.h[0], hz: b.h[2] }))
          disposers.push(
            scene.walk.add({
              x: c.x,
              z: c.z,
              hx: b.h[0],
              hz: b.h[2],
              rotY: l.rotY ?? 0,
              top: y + b.c[1] + b.h[1],
            }),
          );
      }
    } else if (l.collide !== false) {
      const f = footprint(asset);
      const c = toMap(l.x, l.z, l.rotY ?? 0, f.cx, f.cz);
      // The kit box includes the roof and foundation; a player cannot stand on it either way.
      addBox(c.x, y + f.cy, c.z, f.hx, f.hy, f.hz, l.rotY ?? 0);
      shelters.push({
        x: c.x,
        y: y + f.cy,
        z: c.z,
        hx: f.hx,
        hy: f.hy,
        hz: f.hz,
        rotY: l.rotY ?? 0,
      });
    }
  });

  // --- ships at anchor (the HMS Somerset in the ferry way) -------------------------------------------
  const ships: ShipHandle[] = [];
  const shipJobs = (layout.ships ?? []).map(async (pl) => {
    const kit = await loadShipKit(getPackLoader(), pl.id, shipKitFile(pl.id));
    if (!kit) return;
    const ship = await placeShip({
      kit,
      models,
      parent: group,
      placement: pl,
      hour: startHour,
      castShadow: render.sky.sun.castShadow,
    });
    if (!ship) return;
    ships.push(ship);
    // Not walkable surfaces for the men: a hull box is a solid, its top is not a deck.
    for (const b of ship.colliders) addBox(b.x, b.y, b.z, b.hx, b.hy, b.hz, b.rotY);
  });
  disposers.push(() => {
    for (const s of ships.splice(0)) s.dispose();
  });

  // --- E-34: other boats on their routes (a lazy chunk, only for layouts that list them) --------
  const npcBoatJobs: Array<Promise<void>> = [];
  if (layout.npcBoats?.length && layout.water) {
    const waterY = layout.water.level;
    const defs = layout.npcBoats;
    npcBoatJobs.push(
      import('../gameplay/boat/npc-boats').then((m) => {
        const handle = m.attachNpcBoats(engine, {
          parent: group,
          defs,
          waterY,
          preset: preset.id,
          kit: { render, tier: tierForSize(preset.textureTier) },
          ground,
          viewer: () => render.camera.position,
        });
        disposers.push(handle.dispose);
      }),
    );
  }

  // --- trees ---------------------------------------------------------------------------------
  const placements: TreePlacement[] = [];
  const treeRoot = new Rng(`level/${layout.terrain}`);
  for (const s of layout.trees) {
    const rng = treeRoot.fork(s.seed);
    for (const t of scatterTrees(s, clear, () => rng.next())) {
      if (!kits?.get(t.id)) {
        if (!stats.missingKitIds.includes(t.id)) stats.missingKitIds.push(t.id);
        continue;
      }
      placements.push({
        id: t.id,
        x: t.x,
        y: ground(t.x, t.z) - 0.1,
        z: t.z,
        rotY: t.rotY,
        scale: t.scale,
      });
      if (t.trunk > 0 && Math.hypot(t.x - spawn.position.x, t.z - spawn.position.z) < TRUNK_RANGE) {
        const gy = ground(t.x, t.z);
        addBox(t.x, gy + 1.5, t.z, t.trunk, 1.7, t.trunk);
        stats.trunks++;
      }
    }
  }
  const treeJob = env.addTrees(placements).then((n) => {
    stats.trees = n;
  });

  // --- wall and fence runs (instanced) ---------------------------------------------------------
  const runJobs: Array<Promise<void>> = [];
  const layRuns = (runs: readonly Run[], kind: 'wall' | 'fence'): Promise<void> =>
    (async () => {
      const lengthOf = (id: string): number => {
        const a = kit(id);
        return a ? a.bbox.max[0] : 0;
      };
      const pieces: RunPiece[] = runs.flatMap((r) => layRun(r, lengthOf));
      const byId = new Map<string, RunPiece[]>();
      for (const p of pieces) {
        const list = byId.get(p.id) ?? [];
        list.push(p);
        byId.set(p.id, list);
      }
      for (const [id, list] of byId) {
        const asset = kit(id);
        if (!asset) continue;
        const source = await models.scene(asset.glb);
        // L-33: pieces in map cells, each a LOD over the kit's own levels (the frustum culls cells,
        // far cells draw the coarse geometry), instead of one always-LOD0 mesh for the whole run.
        let levels: ReadonlyArray<readonly RunPart[] | undefined> = lodParts(source);
        if (levels.every((l) => !l || l.length === 0)) {
          const all: RunPart[] = [];
          source.updateMatrixWorld(true);
          source.traverse((n) => {
            const mesh = n as Mesh;
            if (mesh.isMesh) all.push({ mesh, base: mesh.matrixWorld.clone() });
          });
          levels = [all];
        }
        const built = buildRunInstances(`${kind}-${id}`, levels, list, ground);
        group.add(built.object);
        stats.instancedDraws += built.meshes;
        const f = footprint(asset);
        for (const p of list) {
          const half = p.length / 2;
          const mid = toMap(p.x, p.z, p.rotY, half, 0);
          const h = Math.min(kind === 'fence' ? 1.2 : 0.9, f.hy * 2);
          const gy = ground(mid.x, mid.z);
          addBox(mid.x, gy + h / 2 - 0.05, mid.z, half, h / 2, Math.max(0.3, f.hz), p.rotY);
        }
        if (kind === 'wall') stats.wallPieces += list.length;
        else stats.fencePieces += list.length;
      }
    })();
  runJobs.push(layRuns(layout.walls, 'wall'), layRuns(layout.fences, 'fence'));

  // --- level-side blocks: invisible tall colliders (swamp edges, the line in front of the guns) ---
  for (const b of layout.blocks ?? []) {
    for (const k of blockBoxes(b)) {
      const gy = ground(k.x, k.z);
      addBox(k.x, gy + k.height / 2 - 1, k.z, k.hx, k.height / 2, k.hz, k.rotY, blockGroups(b));
    }
  }

  // --- absolute colliders: quays, decks, gangways, rails ---------------------------------------
  for (const b of layout.boxes ?? []) {
    addBox(b.x, (b.y0 + b.y1) / 2, b.z, b.hx, (b.y1 - b.y0) / 2, b.hz, b.rotY ?? 0);
    if (isWalkable(b) && scene.walk)
      disposers.push(
        scene.walk.add({ x: b.x, z: b.z, hx: b.hx, hz: b.hz, rotY: b.rotY ?? 0, top: b.y1 }),
      );
  }

  // --- ambient smoke: plumes from cooking fires and chimneys, a field of their own ---------------------
  if ((layout.smokes?.length ?? 0) > 0) {
    const smoke = new AmbientSmoke(
      layout.smokes!,
      ground,
      new Rng('ambient-smoke'),
      preset.id === 'low' ? 14 : 28,
    );
    const look = smokeLookFor(preset.id);
    patchSmokeLook(look, { blobs: preset.id === 'low' ? 1 : 2, alpha: 0.9, size: 0.8 });
    const view = new SmokeView(
      { scene: render.scene, particles: render.particles, particleDepth: render.particleDepth },
      smoke.field,
      look,
      render.camera,
    );
    stats.smokeEmitters = layout.smokes!.length;
    disposers.push(
      engine.addFrameSystem('level-smoke', (_alpha, time) => {
        if (!engine.time.isPaused) smoke.step(Math.min(0.1, time.realDt));
        view.update();
      }),
      () => view.dispose(),
    );
  }

  // --- props, marker visibility ---------------------------------------------------------------------
  const propsByMarker = new Map<string, Object3D[]>();
  for (const p of layout.props as readonly PropPlacement[]) {
    const obj = makeProp(p.kind, p.len, p.wid, p.gap, p.hgt);
    obj.position.set(p.x, (p.abs ? 0 : ground(p.x, p.z)) + (p.y ?? 0), p.z);
    obj.rotation.y = p.rotY ?? 0;
    if (p.marker) {
      obj.visible = false;
      const list = propsByMarker.get(p.marker) ?? [];
      list.push(obj);
      propsByMarker.set(p.marker, list);
    }
    group.add(obj);
    stats.props++;
  }

  // --- roads: painted into the ground below (ground-mask.ts) -------------------------------------
  const roads = layout.roads.flatMap((r) => {
    const pts = r.points ?? mapDef.paths.find((p) => p.id === r.path)?.points;
    return pts && pts.length >= 2 ? [{ points: pts as readonly Point[], width: r.width }] : [];
  });

  // --- winter ground: dead grass and snow from the layout (the summer look when omitted) ---
  scene.terrain.setWinter(layout.ground?.dormant ?? 0, layout.ground?.snow ?? 0);

  // --- the ground's own detail: roads and yards painted into it, and grass above Low ---------
  {
    const terrain = scene.terrain;
    const floors: Footprint[] = (layout.boxes ?? []).map((b) => ({
      x: b.x,
      z: b.z,
      hx: b.hx,
      hz: b.hz,
      rotY: b.rotY ?? 0,
    }));
    const buildings: Footprint[] = [];
    for (const l of layout.landmarks) {
      const a = kits?.get(l.id);
      // Walls, stacks and other small kit pieces get no yard; decks keep grass off only.
      if (!a) continue;
      const f = footprint(a);
      const c = toMap(l.x, l.z, l.rotY ?? 0, f.cx, f.cz);
      const box = { x: c.x, z: c.z, hx: f.hx, hz: f.hz, rotY: l.rotY ?? 0 };
      (l.walk || l.collide === false || Math.min(f.hx, f.hz) < 1.2 ? floors : buildings).push(box);
    }
    const mask = bakeGroundMask(scene.map, {
      roads,
      greens: layout.greens,
      buildings,
      floors,
      lines: [...layout.walls, ...layout.fences].map((r) => r.points),
      water: [...(layout.basins ?? []), ...(layout.waterBodies ?? []).flatMap((w) => w.basins)].map(
        (b) => b.polygon,
      ),
    });
    terrain.ground.setMask(mask);
    // The ears: what is underfoot, and whether a house stands between a sound and the player.
    disposers.push(
      engine.addCommand('level.surfaceAt', (x: unknown, z: unknown) =>
        groundKindAt(mask, floors, Number(x), Number(z)),
      ),
      engine.addCommand('level.occluded', (x: unknown, y: unknown, z: unknown) => {
        const pose = engine.hasCommand('player.pose')
          ? (engine.command('player.pose') as { x: number; y: number; z: number } | null)
          : null;
        return (
          pose !== null &&
          occludedBy(
            shelters,
            { x: pose.x, y: pose.y + 1.6, z: pose.z },
            {
              x: Number(x),
              y: Number(y),
              z: Number(z),
            },
          )
        );
      }),
    );
    terrain.ground.waterLevel.value = layout.water?.level ?? -1e6;
    const m = scene.map;
    render.sky.setMapBounds({
      minX: m.originX,
      maxX: m.originX + m.sizeX,
      minZ: m.originZ,
      maxZ: m.originZ + m.sizeZ,
    });
    disposers.push(() => {
      render.sky.setMapBounds(null);
      terrain.ground.setMask(null);
      terrain.ground.waterLevel.value = -1e6;
      terrain.setWinter(0, 0);
    });
    stats.roadStrips = roads.length;
    if (preset.id !== 'low') {
      const grass = new Grass(scene.map, terrain.heightTexture, preset, {
        ground: terrain.ground,
        ...LEVEL_GRASS,
      });
      grass.waterLevel = layout.water?.level ?? null;
      const detach = attachGrass(engine, render, grass);
      disposers.push(() => {
        detach();
        grass.dispose();
      });
    }
  }

  // The level's main water plane, once made; `setWater` moves it (a trench filling).
  let mainWater: Water | null = null;
  // The movable water: the main plane and the local bodies, as `setWater` sees them.
  const waterSet = new WaterSet();
  const bodyWaters: Water[] = [];
  // --- water: the harbour, the river. Depth-based over the whole map, so it shows where the
  // layout's basins (terrain.ts) hold the ground below the surface.
  if (layout.water) {
    const water = new Water(scene.map, scene.terrain.heightTexture, {
      level: layout.water.level,
      ripples: preset.id !== 'low',
    });
    mainWater = water;
    waterSet.add(water, { main: true });
    const detach = attachWater(engine, render, water);
    disposers.push(() => {
      detach();
      water.mesh.geometry.dispose();
      water.mesh.material.dispose();
    });
    stats.water = layout.water.level;
  }
  const bodyBounds: Array<{
    water: Water;
    bounds: NonNullable<ReturnType<typeof waterBodyBounds>>;
  }> = [];
  // E-30: local bodies (a creek in its ravine) at their own levels, each plane limited to its basins.
  for (const body of layout.waterBodies ?? []) {
    const bounds = waterBodyBounds(body, scene.map);
    if (!bounds) continue;
    const water = new Water(scene.map, scene.terrain.heightTexture, {
      level: body.level,
      bounds,
      ripples: preset.id !== 'low',
    });
    const detach = attachWater(engine, render, water);
    disposers.push(() => {
      detach();
      water.mesh.geometry.dispose();
      water.mesh.material.dispose();
    });
    stats.extraWater.push(body.level);
    waterSet.add(water, body.id !== undefined ? { id: body.id } : {});
    bodyWaters.push(water);
    bodyBounds.push({ water, bounds });
  }

  disposers.push(
    engine.addStepSystem('level-water-ramp', (_w, dt) => waterSet.step(dt)),
    // Checkpoints: the water surface (and a ramp under way) and the bolter of each string.
    engine.addCommand('level.capture', (): LevelSave => ({
      water: waterSet.size > 0 ? waterSet.capture() : null,
      packs: packStrings.map((p) => p.capture()),
    })),
    engine.addCommand('level.restore', (save) => {
      const v = save as LevelSave | null;
      if (!v) return;
      if (v.water && waterSet.size > 0) waterSet.restore(v.water);
      packStrings.forEach((p, i) => {
        p.restore(v.packs[i]);
        packViews[i]?.update();
        packBoxes[i]?.sync();
      });
    }),
    engine.addCommand('level.setWater', (level, seconds, body) => {
      observers.setWater?.(
        Number(level),
        Number(seconds ?? 0),
        typeof body === 'string' ? body : undefined,
      );
      return waterSet.levels();
    }),
  );

  // --- wading: water over the ankle slows the walk and wets the feet -------------------------------
  {
    const bodies = bodyBounds;
    const waterAt = (x: number, z: number): number | null => {
      let best: number | null = mainWater
        ? mainWater.level
        : layout.water
          ? layout.water.level
          : null;
      for (const b of bodies) {
        const r = b.bounds;
        if (x < r.minX || x > r.maxX || z < r.minZ || z > r.maxZ) continue;
        if (best === null || b.water.level > best) best = b.water.level;
      }
      return best;
    };
    if (layout.water || bodies.length > 0) {
      const wading = attachWading(engine, { player: scene.player, waterAt });
      disposers.push(wading.off);
      stats.wading = wading.state;
    }
  }

  // --- interaction -----------------------------------------------------------------------------------
  const shownMarkers = new Set<string>();
  const promptFor = (marker: string): string | undefined =>
    layout.props.find((p) => p.marker === marker)?.prompt;
  const targets = interactTargets(mission, promptFor);
  stats.interactTargets = targets.map((t) => t.id);
  let prompt: InteractPrompt | null = null;
  let offered: InteractTarget | null = null;
  const where = (t: InteractTarget): { x: number; z: number } | null => {
    if (t.kind === 'marker') return shownMarkers.has(t.id) ? t : null;
    if (!engine.hasCommand('npc.where')) return null;
    // A position only (no agent view per target per frame); a dead or absent man is null.
    return engine.command('npc.where', t.id) as { x: number; z: number } | null;
  };
  // A riderless horse in reach also gets a prompt (E mounts it), so the player is told.
  const hasHorse = JSON.stringify(mission).includes('"mount"');
  // From the saddle the rider speaks over the horse's length: a door or a man within 7 m counts.
  const seated = (): boolean =>
    engine.hasCommand('horse.seated') && engine.command('horse.seated') === true;
  const reachNow = (): number => (seated() ? MOUNTED_INTERACT_REACH : INTERACT_REACH);
  if (targets.length > 0 || hasHorse) {
    prompt = o.createPrompt ? o.createPrompt(o.root) : null;
    if (prompt) disposers.push(() => prompt?.dispose());
    disposers.push(
      engine.addFrameSystem('level-interact', () => {
        const p = scene.player.pose;
        offered = engine.controls.view().interact
          ? null
          : pickTarget(
              targets,
              { x: p.x, z: p.z, heading: scene.player.heading },
              where,
              reachNow(),
            );
        const key = keyLabel(scene.player.input?.keybinds['interact']?.[0]);
        if (offered && prompt) prompt.show(key, offered.prompt);
        else if (
          prompt &&
          !engine.controls.view().interact &&
          engine.hasCommand('horse.canMount') &&
          engine.command('horse.canMount') === true
        )
          prompt.show(key, 'Mount the horse');
        else prompt?.hide();
      }),
      engine.bus.on('player.interact', (e) => {
        const t = pickTarget(targets, { x: e.x, z: e.z, heading: e.heading }, where, reachNow());
        if (!t) return;
        // The key spoke to someone from the saddle: it does not also step the rider down.
        if (seated()) engine.command('horse.claimInteract');
        engine.bus.emit('mission.event', { type: 'interact', target: t.id });
      }),
    );
  }

  // --- cutscene camera ---------------------------------------------------------------------------------
  const resolve = makeResolver(mission, ground);
  // --- loaded packhorses: a string of flour horses, one of which can bolt (M6) ----------------------
  const packStrings: PackString[] = [];
  const packViews: Array<{ update(): void }> = [];
  const packBoxes: PackColliders[] = [];
  for (const def of layout.packhorses ?? []) {
    const ps = new PackString(def);
    if (def.bolter) {
      const at = resolve(def.bolter.marker, false);
      if (at) ps.runTo = { x: at.x, z: at.z };
    }
    const view = buildPackhorseView(ps, ground);
    const boxes = new PackColliders(ps, ground, {
      add: (b) => scene.physics.addBox({ ...b, groups: undefined }),
      remove: (h) => scene.physics.removeCollider(h as Collider),
    });
    packBoxes.push(boxes);
    group.add(view.mesh);
    packStrings.push(ps);
    packViews.push(view);
    stats.packhorses += ps.horses.length;
    disposers.push(
      engine.addFrameSystem('level-packhorses', (_alpha, time) => {
        if (engine.time.isPaused) return;
        if (ps.step(Math.min(0.1, time.realDt))) view.update();
        boxes.sync();
      }),
      () => boxes.dispose(),
      () => view.dispose(),
    );
  }
  // The compass pips: every marker the mission has switched on, unless it opts out.
  {
    const known = new Map<string, CompassTarget>();
    // Only this map's markers: a stage's shown markers carry over (the staged level re-shows them),
    // and Hosmer's and the smoke over Concord pointed into thin air on M12's second map.
    for (const m of mapDef.markers) {
      if (m.compass === false) continue;
      const p = resolve(m.id, false);
      if (p) known.set(m.id, { id: m.id, label: m.label, x: p.x, z: p.z });
    }
    const shownList: CompassTarget[] = [];
    setCompassSource(() => {
      shownList.length = 0;
      for (const id of shownMarkers) {
        const t = known.get(id);
        if (t) shownList.push(t);
      }
      return shownList;
    });
    disposers.push(() => setCompassSource(null));
  }
  const cutscenes = new Map<string, ResolvedShot[]>();
  for (const c of mission.cutscenes) cutscenes.set(c.id, resolveShots(c, resolve));
  let active: { id: string; shots: ResolvedShot[]; t: number; frozen?: boolean } | null = null;
  let claim: CameraClaim | null = null;
  const cover = createShelterReporter(env as ShelterTarget);
  /**
   * The player's own body (headless in first person) hangs on the player, not in the shot. The
   * camera director moves the first-person arms and whatever this returns out of the shot by
   * layer, so the drivers that set `visible` on their own schedule do not undo it.
   */
  const playerBodies = (): Object3D[] => {
    const f = scene.player.controller.state.feet;
    const found: Object3D[] = [];
    for (const child of render.scene.children) {
      if (!child.name.startsWith('character-')) continue;
      if (Math.hypot(child.position.x - f.x, child.position.z - f.z) < 0.6) found.push(child);
    }
    return found;
  };
  const endCutscene = (): void => {
    active = null;
    claim?.release();
    claim = null;
  };
  disposers.push(
    engine.addStepSystem('level-cutscene-time', (_w, dt) => {
      if (active && !active.frozen && !engine.time.isPaused) active.t += dt;
      if (shelters.length > 0) {
        const pose = active ? poseAt(active.shots, active.t) : null;
        cover.update(pose ? isSheltered(pose, shelters) : false);
      }
    }),
    () => endCutscene(),
  );

  // --- the hour --------------------------------------------------------------------------------------------
  let glowHour = startHour;
  const applyGlow = (): void => {
    const k = windowIntensity(glowHour);
    for (const l of lit) for (const m of l.materials) m.emissiveIntensity = k;
    for (const sh of ships) sh.setHour(glowHour);
  };

  const observers: MissionObservers = {
    setWater(level, seconds, body) {
      waterSet.set(level, seconds, body);
    },
    setEnvironment(change) {
      if (change.weather) env.setWeather(change.weather, change.transitionSeconds);
      if (change.hour !== undefined) {
        env.setEnvironment({ hour: change.hour, transitionSeconds: change.transitionSeconds });
        // The glow follows the hour at the end of the transition; the sky eases meanwhile.
        glowHour = change.hour;
        applyGlow();
      }
    },
    showMarker(id) {
      shownMarkers.add(id);
      for (const ps of packStrings) ps.markerChanged(id, true);
      for (const o of propsByMarker.get(id) ?? []) o.visible = true;
    },
    hideMarker(id) {
      shownMarkers.delete(id);
      for (const ps of packStrings) ps.markerChanged(id, false);
      for (const o of propsByMarker.get(id) ?? []) o.visible = false;
    },
    cutscene(id, started) {
      if (!started) {
        if (active?.id === id) endCutscene();
        return;
      }
      const shots = cutscenes.get(id) ?? [];
      if (shots.length === 0 || totalSeconds(shots) <= 0) return;
      active = { id, shots, t: 0 };
      // The director applies the shot before the terrain LOD pass, the sky dome follow and the
      // pre-render hooks, and hides the arms and the player's body while it holds the camera.
      claim?.release();
      const mine = active;
      claim = render.cameras.claim(() => (active === mine ? poseAt(mine.shots, mine.t) : null), {
        name: `cutscene-${id}`,
        blendOut: 0.3,
        hide: playerBodies,
      });
    },
  };

  // --- wait for everything, then one compile so the reveal does not stall -------------------------
  await Promise.all([...landmarkJobs, ...shipJobs, ...npcBoatJobs, treeJob, ...runJobs]);
  stats.phaseMs.place = Math.round(performance.now() - t0) - stats.phaseMs.env;
  applyGlow();
  mark('level-placed');
  const tCompile = performance.now();
  await Promise.race([render.compile(), new Promise<void>((r) => setTimeout(r, 10_000))]).catch(
    (error: unknown) => log.warn('level compile failed', error),
  );
  stats.phaseMs.compile = Math.round(performance.now() - tCompile);
  mark('level-compiled');
  stats.assembleMs = Math.round(performance.now() - t0);
  if (stats.missingKitIds.length > 0)
    log.warn(`level: kit ids not found: ${stats.missingKitIds.join(', ')}`);

  // --- L-06: the player's body and arms (E-27) ------------------------------------------------
  // The host resolves the look (`sex: 'choice'` roles take the saved pick) and announces it on
  // `mission.look`. The first-person arms follow `arms` through the `fp` command; the body
  // is the one rig, so a female pick without its own arms or body wears the outfit's arms.
  let look: { sex: string; outfit: string; arms: string; role: string } | null = null;
  disposers.push(
    engine.bus.on('mission.look', (l) => {
      look = { sex: l.sex, outfit: l.outfit, arms: l.arms, role: l.role };
      if (!engine.hasCommand('fp')) return;
      try {
        engine.command('fp', 'outfit', l.arms);
      } catch {
        // No arms for this look: the outfit's own arms (or the placeholder) stay on.
      }
    }),
  );
  /** The pick saved for this mission (Campaign save), or null: the host then defaults to male. */
  const savedPick = await readSexPick(mission.id);

  const view = (): Record<string, unknown> => ({
    ...stats,
    look,
    offered: offered?.id ?? null,
    prompt: prompt?.shown() ?? null,
    markersShown: [...shownMarkers],
    cutscene: active ? { id: active.id, t: Math.round(active.t * 100) / 100 } : null,
    hour: glowHour,
    cover: { covered: cover.covered, hooked: cover.hooked, boxes: shelters.length },
    ships: ships.map((sh) => ({ id: sh.kit.id, ...sh.stats() })),
  });
  disposers.push(
    engine.addStateSection('level', view),
    engine.addCommand('level', (op, a, b) => {
      switch (op) {
        case undefined:
        case 'state':
          break;
        case 'markers':
          return {
            shown: [...shownMarkers],
            props: [...propsByMarker].map(([k, v]) => [k, v.map((x) => x.visible)]),
          };
        case 'bodies':
          // Debug: what the camera director is holding out of the shot.
          return {
            camera: render.cameras.state(),
            feet: [scene.player.controller.state.feet.x, scene.player.controller.state.feet.z],
          };
        case 'look':
          // Debug: face a compass heading in degrees (0 north, 90 east) and a pitch in degrees.
          scene.player.heading = Number(a ?? 0) * DEG;
          scene.player.pitch = Number(b ?? 0) * DEG;
          break;
        case 'glow':
          // Debug: set the lit windows' emissive intensity now (the hour sets it again on its next change).
          for (const l of lit) for (const m of l.materials) m.emissiveIntensity = Number(a);
          break;
        case 'show':
          observers.showMarker?.(String(a));
          break;
        case 'hide':
          observers.hideMarker?.(String(a));
          break;
        default:
          throw new Error(`level: unknown op ${String(op)}`);
      }
      return view();
    }),
    engine.debug.register('Level', (ui) => {
      ui.text('terrain', () => layout.terrain);
      ui.text(
        'placed',
        () =>
          `${stats.landmarks} buildings, ${stats.trees} trees, ${stats.wallPieces + stats.fencePieces} wall and fence pieces`,
      );
      ui.text('colliders', () => `${stats.colliders} (${stats.trunks} trunks)`);
      ui.text(
        'lit windows',
        () => `${stats.litBuildings} buildings, ${stats.litWindowMaterials} materials`,
      );
      ui.text('ships', () => (ships.length > 0 ? ships.map((s) => s.kit.id).join(', ') : '-'));
      ui.text('smoke plumes', () => String(stats.smokeEmitters));
      ui.text('wading depth / wet', () =>
        stats.wading ? `${stats.wading.depth.toFixed(2)} m / ${stats.wading.wet.toFixed(2)}` : '-',
      );
      ui.text('packhorses', () =>
        packStrings.length === 0
          ? '-'
          : packStrings
              .map((p) => `${p.horses.length}${p.bolter ? ` bolter ${p.bolter.state}` : ''}`)
              .join(', '),
      );
      ui.text('offered', () => offered?.id ?? '-');
      ui.text('cutscene', () => active?.id ?? '-');
    }),
  );

  log.info(`level ${layout.terrain} assembled in ${stats.assembleMs} ms`);
  return {
    layout,
    env,
    observers,
    beds: layout.beds ?? [],
    previewCutscene(id, seconds) {
      const shots = cutscenes.get(id);
      if (!shots || shots.length === 0 || totalSeconds(shots) <= 0) return false;
      observers.cutscene?.(id, true);
      if (active) {
        active.t = Math.max(0, Math.min(seconds, totalSeconds(shots) - 0.01));
        active.frozen = true;
      }
      return active !== null;
    },
    endCutscenePreview() {
      endCutscene();
    },
    sexPick: savedPick,
    get offered() {
      return offered;
    },
    stats: () => ({ ...stats }),
    dispose() {
      for (const d of disposers.splice(0).reverse()) d();
    },
  };
}
