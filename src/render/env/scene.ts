/**
 * Test-scene content for the environment (`?scene=test&env=...`, E-22): the mood sky and grade,
 * a scatter of kit trees and a few landmarks, so the LOD bands, the impostors, the moods and
 * the post grade can be looked at and measured on the Low preset.
 *
 *   &env=1 | lex     Lexington green set (env + env2 kits)
 *   &env=boston      North End set (env-boston kit)
 *   &hour=5.1        hour on the mission clock (wraps onto the keyframe clock: 29.1)
 *   &mood=golden     pin a mood instead of the clock
 *   &trees=240       tree count (default 160); `&trees=0` for sky and grade only
 *   &sky=0           keep the analytic sky (kits and trees only)
 *   &weather=rain    clear | overcast | fog | rain | storm | snow (E-25)
 *   &impostor=ring   ring billboards instead of crossed quads (`off` hides the far band)
 *
 * Level assembly (mission scenes) will call `attachEnvironment` itself; this is the test route.
 */
import type { Engine } from '../../core/engine';
import type { QualityPreset } from '../../core/presets';
import type { Heightmap } from '../../core/terrain/heightmap';
import type { RenderSystem } from '../render-system';
import { attachEnvironment, type EnvironmentHandle } from './attach';
import type { ImpostorMode, TreePlacement } from './tree-field';

const LEX_TREES = [
  'tree_oak_a',
  'tree_oak_b',
  'tree_elm_a',
  'tree_elm_b',
  'tree_apple_a',
  'tree_apple_b',
  'tree_pine_a',
  'tree_pine_b',
];

interface Landmark {
  id: string;
  x: number;
  z: number;
  rotY: number;
}

const LEX_LANDMARKS: Landmark[] = [
  { id: 'lm_buckman_tavern', x: -28, z: -52, rotY: 0.2 },
  { id: 'lm_lexington_meetinghouse', x: 26, z: -66, rotY: -0.25 },
  { id: 'lm_hancock_clarke_house', x: -62, z: -118, rotY: 0.4 },
  { id: 'lm_old_manse', x: 58, z: -138, rotY: -0.5 },
  { id: 'lm_farmhouse_ell', x: 4, z: -190, rotY: 0.1 },
  { id: 'bldg_barn', x: -90, z: -200, rotY: 1.2 },
  { id: 'wall_stone_a', x: -12, z: -30, rotY: 0 },
  { id: 'lm_headstones_lex_a', x: 14, z: -34, rotY: 0.3 },
];

const BOSTON_LANDMARKS: Landmark[] = [
  { id: 'lm_old_north_church', x: 0, z: -110, rotY: 0 },
  { id: 'bos_townhouse_brick', x: -24, z: -60, rotY: 0.05 },
  { id: 'bos_townhouse_brick_narrow', x: -12, z: -60, rotY: 0.05 },
  { id: 'lm_revere_house', x: 12, z: -64, rotY: -0.1 },
  { id: 'bos_wood_gambrel', x: 32, z: -70, rotY: -0.2 },
  { id: 'bos_charlestown_house', x: -50, z: -90, rotY: 0.3 },
  { id: 'bos_warehouse', x: 60, z: -120, rotY: 1.4 },
  { id: 'lm_wharf_pier_a', x: -70, z: -40, rotY: 1.57 },
];

export interface EnvironmentSceneOptions {
  preset: QualityPreset;
  params: URLSearchParams;
}

export async function populateEnvironment(
  engine: Engine,
  render: RenderSystem,
  map: Heightmap,
  options: EnvironmentSceneOptions,
): Promise<EnvironmentHandle> {
  const { params, preset } = options;
  const envParam = params.get('env') ?? '1';
  const boston = envParam === 'boston';
  const hourParam = params.get('hour');
  const hour =
    hourParam !== null && Number.isFinite(Number(hourParam))
      ? Number(hourParam)
      : boston
        ? 22.5
        : 33;
  const impostor = (params.get('impostor') ?? 'cross') as ImpostorMode;
  const handle = await attachEnvironment(engine, render, {
    preset,
    hour,
    mood: params.get('mood') ?? undefined,
    sky: params.get('sky') !== '0',
    weather: params.get('weather') ?? undefined,
    impostor: ['cross', 'ring', 'off'].includes(impostor) ? impostor : 'cross',
  });

  const ground = (x: number, z: number): number => map.sampleSurface(x, z);
  const rng = engine.rng.fork('env-scene');
  const count = Math.max(0, Number(params.get('trees') ?? 160) || 0);
  const placements: TreePlacement[] = [];
  const treeIds = boston ? [] : LEX_TREES;
  for (let i = 0; i < count && treeIds.length > 0; i++) {
    const x = rng.range(-230, 230);
    const z = -rng.range(8, 360);
    if (Math.hypot(x, z) < 7) continue;
    placements.push({
      id: treeIds[Math.floor(rng.range(0, treeIds.length))]!,
      x,
      y: ground(x, z) - 0.1,
      z,
      rotY: rng.range(0, Math.PI * 2),
      scale: rng.range(0.85, 1.2),
    });
  }
  const jobs: Array<Promise<unknown>> = [];
  if (placements.length > 0) jobs.push(handle.addTrees(placements));
  if (params.get('landmarks') !== '0') {
    for (const l of boston ? BOSTON_LANDMARKS : LEX_LANDMARKS) {
      jobs.push(handle.addBuilding(l.id, l.x, ground(l.x, l.z) - 0.25, l.z, l.rotY));
    }
  }
  await Promise.all(jobs);
  return handle;
}
