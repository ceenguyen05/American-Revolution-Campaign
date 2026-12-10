/**
 * E-26: the ground swap. Fakes stand in for three and Rapier: the swap builds the new ground first,
 * takes the old one down in one synchronous step, keeps the debug settings, and queues swaps.
 */
import { describe, expect, it, vi } from 'vitest';
import type { Heightmap } from '../../src/core/terrain/heightmap';
import { createTerrainSwap, type SwapTerrain } from '../../src/gameplay/player/terrain-swap';

const map = (n: number): Heightmap => ({ width: n, depth: n }) as unknown as Heightmap;

function fakeTerrain(tag: string, error = 2): SwapTerrain & { tag: string } {
  return {
    tag,
    levelColors: false,
    pixelError: error,
    setPixelError(px: number) {
      (this as { pixelError: number }).pixelError = px;
    },
    dispose: vi.fn(),
  };
}

function setup() {
  const log: string[] = [];
  const m0 = map(8);
  const old = fakeTerrain('old', 4);
  old.levelColors = true;
  const scene = {
    map: m0,
    terrain: old,
    detachTerrain: () => log.push('detach-old'),
    render: { compile: () => (log.push('compile'), Promise.resolve()) },
  };
  let reader: Heightmap = m0;
  const engine = { addStateSection: vi.fn(), addCommand: vi.fn() };
  const swap = createTerrainSwap({
    scene,
    engine: engine as never,
    makeTerrain: (m) => (log.push(`make-terrain-${m.width}`), fakeTerrain('new', 2)),
    attach: () => (log.push('attach-new'), () => log.push('detach-new')),
    makeCollider: (m) => (log.push(`make-collider-${m.width}`), `collider-${m.width}`),
    removeCollider: (c) => log.push(`remove-${c}`),
    initialCollider: 'collider-8',
    setMap: (m) => (reader = m),
  });
  return { swap, scene, old, log, reader: () => reader, engine };
}

describe('createTerrainSwap', () => {
  it('builds the new ground, then swaps terrain, collider and readers, then waits for shaders', async () => {
    const { swap, scene, old, log, reader } = setup();
    const next = map(16);
    await swap(next);
    expect(log).toEqual([
      'make-terrain-16',
      'make-collider-16',
      'detach-old',
      'remove-collider-8',
      'attach-new',
      'compile',
    ]);
    expect(old.dispose).toHaveBeenCalledOnce();
    expect(scene.map).toBe(next);
    expect(reader()).toBe(next);
    expect((scene.terrain as unknown as { tag: string }).tag).toBe('new');
    expect(swap.stats()).toMatchObject({ swaps: 1, map: '16x16' });
  });

  it('keeps the pixel error and the level-colour switch of the old terrain', async () => {
    const { swap, scene } = setup();
    await swap(map(16));
    expect(scene.terrain.pixelError).toBe(4);
    expect(scene.terrain.levelColors).toBe(true);
  });

  it('the next swap takes down the terrain and collider of the previous one', async () => {
    const { swap, log } = setup();
    await swap(map(16));
    log.length = 0;
    await swap(map(32));
    expect(log).toContain('detach-new');
    expect(log).toContain('remove-collider-16');
  });

  it('swapping to the map already standing does nothing', async () => {
    const { swap, scene, log } = setup();
    await swap(scene.map);
    expect(log).toEqual([]);
  });

  it('a failure while building leaves the old ground standing', async () => {
    const { scene, old, engine } = setup();
    const swap = createTerrainSwap({
      scene,
      engine: engine as never,
      makeTerrain: () => {
        throw new Error('no gpu');
      },
      attach: () => () => undefined,
      makeCollider: () => 'c',
      removeCollider: () => undefined,
      initialCollider: 'c0',
      setMap: () => undefined,
    });
    await expect(swap(map(16))).rejects.toThrow('no gpu');
    expect(scene.terrain).toBe(old);
    expect(old.dispose).not.toHaveBeenCalled();
    // The queue survives the failure.
    await expect(swap(map(16))).rejects.toThrow('no gpu');
  });

  it('queued swaps run in order', async () => {
    const { swap, scene } = setup();
    const a = swap(map(16));
    const b = swap(map(32));
    await Promise.all([a, b]);
    expect(scene.map.width).toBe(32);
    expect(swap.stats().swaps).toBe(2);
  });

  it('registers its debug state and command', () => {
    const { engine } = setup();
    expect(engine.addStateSection).toHaveBeenCalledWith('terrain-swap', expect.any(Function));
    expect(engine.addCommand).toHaveBeenCalledWith('terrain.swap.stats', expect.any(Function));
  });
});
