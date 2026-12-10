/**
 * Ground swap (E-26). A mission with a second stage on another crop (M10 `s-ride`, M12
 * `st-meriam`) re-dresses the ground between stages. The scene's ground lives in four places:
 * the terrain mesh and its LOD pass, the Rapier heightfield, the heightmap every `groundAt` closure
 * reads, and the water and grass height textures. This swaps the first three in one synchronous
 * step, so no physics step or frame sees half a swap, then waits for the new shaders to be ready.
 * The level (src/level/staged.ts) builds its water and trees after the swap, against the new
 * `scene.map` and `scene.terrain`.
 *
 * Use: `scene.swapTerrain(heightmap)` on the player scene; resolves when the ground is in place.
 * `staged.ts` calls it by itself. Debug: state section `terrain-swap`, command `terrain.swap.stats`.
 */
import type { Engine } from '../../core/engine';
import type { Heightmap } from '../../core/terrain/heightmap';

/** The two terrain pieces a swap replaces, as the scene sees them. */
export interface SwapTerrain {
  levelColors: boolean;
  readonly pixelError: number;
  setPixelError(px: number): void;
  dispose(): void;
}

export interface SwapScene<T extends SwapTerrain> {
  map: Heightmap;
  terrain: T;
  detachTerrain: () => void;
  render: { compile(): Promise<void> };
}

export interface TerrainSwapDeps<T extends SwapTerrain, C> {
  scene: SwapScene<T>;
  engine: Engine;
  /** A terrain for this map, not yet attached. */
  makeTerrain(map: Heightmap): T;
  attach(terrain: T): () => void;
  /** The heightfield collider for this map; `remove` takes the old one out of the world. */
  makeCollider(map: Heightmap): C;
  removeCollider(collider: C): void;
  /** The collider made for the first map. */
  initialCollider: C;
  /** Points the scene's ground readers (`groundAt` closures) at the new map. */
  setMap(map: Heightmap): void;
}

export interface TerrainSwapStats {
  swaps: number;
  lastMs: number;
  lastCompileMs: number;
  map: string;
}

export function createTerrainSwap<T extends SwapTerrain, C>(
  deps: TerrainSwapDeps<T, C>,
): ((map: Heightmap) => Promise<void>) & { stats(): TerrainSwapStats } {
  const { scene, engine } = deps;
  let collider = deps.initialCollider;
  let chain: Promise<void> = Promise.resolve();
  const stats: TerrainSwapStats = {
    swaps: 0,
    lastMs: 0,
    lastCompileMs: 0,
    map: `${scene.map.width}x${scene.map.depth}`,
  };

  const run = async (map: Heightmap): Promise<void> => {
    if (map === scene.map) return;
    const t0 = performance.now();
    const old = scene.terrain;
    // Built before anything is taken down: a failure here leaves the old ground standing.
    const fresh = deps.makeTerrain(map);
    const nextCollider = deps.makeCollider(map);
    fresh.setPixelError(old.pixelError);
    const levelColors = old.levelColors;

    scene.detachTerrain();
    old.dispose();
    deps.removeCollider(collider);
    collider = nextCollider;
    deps.setMap(map);
    scene.map = map;
    scene.terrain = fresh;
    fresh.levelColors = levelColors;
    scene.detachTerrain = deps.attach(fresh);
    stats.lastMs = Math.round((performance.now() - t0) * 100) / 100;

    const c0 = performance.now();
    await scene.render.compile();
    stats.lastCompileMs = Math.round(performance.now() - c0);
    stats.swaps++;
    stats.map = `${map.width}x${map.depth}`;
  };

  const swap = ((map: Heightmap): Promise<void> => {
    // Swaps queue: a second request waits for the first one's compile.
    const next = chain.then(() => run(map));
    chain = next.catch(() => undefined);
    return next;
  }) as ((map: Heightmap) => Promise<void>) & { stats(): TerrainSwapStats };
  swap.stats = () => ({ ...stats });

  engine.addStateSection('terrain-swap', () => ({ ...stats }));
  engine.addCommand('terrain.swap.stats', () => ({ ...stats }));
  return swap;
}
