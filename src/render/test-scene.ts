/**
 * `?scene=test`: a renderer test scene with content close to a Low-preset budget
 * (1 km² CDLOD terrain from the seeded procedural heightmap, 240 props, 40 figure
 * proxies, 1500 instanced trees). The camera turns
 * with sim time, so in test mode it only moves when the test steps the sim.
 * Optional: `&hour=5.5` (local solar time) to check dawn light; `&cam=x,y,z,yaw,pitch`
 * (metres above the ground, degrees) for a fixed viewpoint; `&props=0` hides the props
 * and trees; `&lod=1` tints terrain by LOD level; `&fog=0` clears the height fog;
 * `&grass=1` adds the scrolling grass (`&grass=0.5` thins it to that share) and `&water=1` a
 * water plane at -4.5 m (`&water=<metres>` sets the level), both from the E-12c systems.
 * `&env=1` (or `&env=boston`) adds the ART-12 environment (E-22): mood sky, colour grade,
 * kit trees with LOD and impostors, a few landmarks; see render/env/scene.ts for its own
 * switches (`&hour=`, `&mood=`, `&trees=`, `&impostor=`).
 * `&gputime=1` turns on GPU timestamp queries (`state().render.gpuMs`); `&asynccompile=0`
 * makes render-path shader compiles block again (comparison only, E-12b).
 *
 * The player route (src/gameplay/player/test-scene.ts) passes its own map, drives the
 * camera itself and adds colliders for the props reported in `TestScene.boxes/figures`.
 */
import {
  BoxGeometry,
  CapsuleGeometry,
  ConeGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardNodeMaterial,
} from 'three/webgpu';
import { effectivePreset, type GraphicsChoice } from '../core/capabilities/graphics';
import type { Engine } from '../core/engine';
import { FIXED_DT } from '../core/loop';
import { heightmapFromR16, quantizeR16, type Heightmap } from '../core/terrain/heightmap';
import { createTestHeightmap } from '../core/terrain/procedural';
import { RenderSystem } from './render-system';
import { attachTerrain } from './terrain/attach';
import { Terrain } from './terrain/terrain';
import { Grass, attachGrass } from './vegetation/grass';
import { Water, attachWater } from './water/water';

/** A placed box prop (centre, half extents, rotation about +y). */
export interface PropBox {
  x: number;
  y: number;
  z: number;
  hx: number;
  hy: number;
  hz: number;
  rotY: number;
}

/** A placed figure proxy: upright capsule, centre position. */
export interface PropFigure {
  x: number;
  y: number;
  z: number;
  radius: number;
  halfHeight: number;
}

export interface TestSceneOptions {
  /** Terrain to show; defaults to the seeded procedural test map (16-bit round trip). */
  map?: Heightmap;
  /** Place the random boxes, figures and cone trees (default: unless `&props=0`). A level (L-01) turns them off. */
  props?: boolean;
  /** Something else (the player) drives the camera: no turning camera, no `&cam=`. */
  externalCamera?: boolean;
  /** Runs after the content is placed, before shaders compile and rendering starts. */
  setup?: (scene: TestScene) => void | Promise<void>;
}

export interface TestScene {
  render: RenderSystem;
  /** The terrain, for a caller that moves the camera after the pre-render pass (cutscenes). */
  terrain: Terrain;
  /** Takes the terrain out of the render system (mesh, pre-render LOD pass, stats, panel). */
  detachTerrain: () => void;
  map: Heightmap;
  boxes: PropBox[];
  figures: PropFigure[];
}

/** The procedural test map after a 16-bit round trip (what a shipped heightmap gives). */
export function testSceneHeightmap(): Heightmap {
  const { meta, samples } = quantizeR16(createTestHeightmap());
  return heightmapFromR16(meta, samples);
}

export async function startTestScene(
  engine: Engine,
  host: HTMLElement,
  choice: GraphicsChoice,
  options: TestSceneOptions = {},
): Promise<TestScene> {
  const preset = effectivePreset(choice);
  host.querySelector('.boot')?.remove();
  const render = new RenderSystem(engine, {
    host,
    preset,
    backend: choice.backend,
    showPerf: engine.flags.perf || engine.flags.debug,
    fixedScale: engine.flags.test,
    trackTimestamp: new URLSearchParams(location.search).get('gputime') === '1',
    asyncCompile: new URLSearchParams(location.search).get('asynccompile') !== '0',
  });
  const params = new URLSearchParams(location.search);
  const hour = Number(params.get('hour'));
  render.setSun({
    date: '1775-04-19',
    latitude: 42.45,
    hour: hour >= 0 && hour <= 24 && hour !== 0 ? hour : 7.5,
  });
  const map = options.map ?? testSceneHeightmap();
  const terrain = new Terrain(map, preset, { fovY: (render.camera.fov * Math.PI) / 180 });
  terrain.levelColors = params.get('lod') === '1';
  if (params.get('fog') === '0') render.sky.setFog({ density: 0 });
  const detachTerrain = attachTerrain(engine, render, terrain);
  const grassParam = params.get('grass');
  const waterParam = params.get('water');
  let grass: Grass | null = null;
  if (grassParam !== null && grassParam !== '0') {
    grass = new Grass(map, terrain.heightTexture, preset);
    const share = Number(grassParam);
    if (share > 0 && share < 1) grass.density = share;
    attachGrass(engine, render, grass);
  }
  if (waterParam !== null && waterParam !== '0') {
    const asLevel = Number(waterParam);
    const level = waterParam === '1' ? -4.5 : Number.isFinite(asLevel) ? asLevel : -4.5;
    const water = new Water(map, terrain.heightTexture, { level });
    attachWater(engine, render, water, (l) => {
      if (grass) grass.waterLevel = l;
    });
  }
  const placed: Pick<TestScene, 'boxes' | 'figures'> =
    (options.props ?? params.get('props') !== '0')
      ? populate(render, engine, map)
      : { boxes: [], figures: [] };
  const scene: TestScene = { render, terrain, detachTerrain, map, ...placed };

  const cam = (params.get('cam') ?? '').split(',').map(Number);
  if (options.externalCamera) {
    render.camera.position.set(0, map.sampleSurface(0, 0) + 1.6, 0);
  } else if (cam.length === 5 && cam.every(Number.isFinite)) {
    const [x, y, z, yaw, pitch] = cam as [number, number, number, number, number];
    render.camera.position.set(x, map.sampleSurface(x, z) + y, z);
    render.camera.rotation.set((pitch * Math.PI) / 180, (yaw * Math.PI) / 180, 0, 'YXZ');
  } else {
    render.camera.position.set(0, map.sampleSurface(0, 0) + 1.7, 0);
    engine.addFrameSystem('test-scene-camera', () => {
      const t = engine.loop.totalSteps * FIXED_DT;
      render.camera.rotation.set(0, Math.sin(t * 0.3) * 0.6, 0);
    });
  }

  await options.setup?.(scene);
  await render.start();
  const envParam = params.get('env');
  if (envParam !== null && envParam !== '0') {
    // Lazy chunk: the environment is not part of the shell.
    const { populateEnvironment } = await import('./env/scene');
    await populateEnvironment(engine, render, map, { preset, params });
  }
  return scene;
}

function populate(
  render: RenderSystem,
  engine: Engine,
  map: Heightmap,
): Pick<TestScene, 'boxes' | 'figures'> {
  const boxes: PropBox[] = [];
  const figures: PropFigure[] = [];
  const rng = engine.rng.fork('test-scene');
  const scene = render.scene;
  const ground = (x: number, z: number): number => map.sampleSurface(x, z);

  const box = new BoxGeometry(2, 2.5, 2);
  const mats = [0x8a6f4d, 0x6d5a45, 0xb7a58a, 0x4f4a44].map(
    (c) => new MeshStandardNodeMaterial({ color: c, roughness: 0.8 }),
  );
  for (let i = 0; i < 240; i++) {
    const m = new Mesh(box, mats[i % mats.length]);
    const x = rng.range(-80, 80);
    const z = -rng.range(5, 165);
    m.position.set(x, ground(x, z) + 1.1, z);
    m.rotation.y = rng.range(0, Math.PI);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    boxes.push({ x, y: m.position.y, z, hx: 1, hy: 1.25, hz: 1, rotY: m.rotation.y });
  }

  const figure = new CapsuleGeometry(0.3, 1.2, 8, 24);
  const coats = [0xa0302a, 0x3a4a6a, 0x6a5a3a].map(
    (c) => new MeshStandardNodeMaterial({ color: c, roughness: 0.7 }),
  );
  for (let i = 0; i < 40; i++) {
    const m = new Mesh(figure, coats[i % coats.length]);
    const x = rng.range(-20, 20);
    const z = -rng.range(4, 44);
    m.position.set(x, ground(x, z) + 0.9, z);
    m.castShadow = true;
    scene.add(m);
    figures.push({ x, y: m.position.y, z, radius: 0.3, halfHeight: 0.6 });
  }

  const trees = new InstancedMesh(
    new ConeGeometry(2, 8, 12, 1),
    new MeshStandardNodeMaterial({ color: 0x2f4a2a, roughness: 0.9 }),
    1500,
  );
  const mtx = new Matrix4();
  for (let i = 0; i < trees.count; i++) {
    const x = rng.range(-200, 200);
    const z = -rng.range(20, 420);
    mtx.makeTranslation(x, ground(x, z) + 3.8, z);
    trees.setMatrixAt(i, mtx);
  }
  trees.castShadow = true;
  scene.add(trees);
  return { boxes, figures };
}
