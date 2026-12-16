/**
 * Puts a terrain into a RenderSystem: adds the mesh, runs LOD selection before every
 * frame, reports stats under `state().sections.render.terrain` and in the Renderer panel,
 * and registers the Terrain debug panel. Returns a detach function.
 */
import type { Engine } from '../../core/engine';
import type { RenderSystem } from '../render-system';
import type { Terrain } from './terrain';

export function attachTerrain(engine: Engine, render: RenderSystem, terrain: Terrain): () => void {
  render.scene.add(terrain.mesh);
  const disposers = [
    render.addPreRender('terrain', (camera) =>
      terrain.update(camera, render.sky.shadowFootprint()),
    ),
    render.addStats('terrain', () => {
      const s = terrain.stats();
      return {
        nodes: s.nodes,
        draws: s.draws,
        triangles: s.triangles,
        perLevel: s.perLevel,
        gridQuads: s.gridQuads,
        pixelError: s.pixelError,
        selectMs: s.selectMs,
        shadowTriangles: terrain.shadowTriangles,
      };
    }),
    engine.debug.register('Terrain', (ui) => {
      const q = terrain.quadtree;
      ui.text('map', () => {
        const m = terrain.map;
        return `${m.width}x${m.depth} @ ${m.spacing} m, ${m.minHeight.toFixed(1)}..${m.maxHeight.toFixed(1)} m`;
      });
      ui.text('grid', () => `${q.gridQuads + 1}^2 verts, ${q.maxLevel + 1} levels`);
      ui.number('nodes', () => terrain.stats().nodes);
      ui.text('per level', () => terrain.stats().perLevel.join(' '));
      ui.number('triangles', () => terrain.stats().triangles);
      ui.number('select ms', () => terrain.stats().selectMs);
      ui.text('ranges m', () =>
        [...q.ranges]
          .slice(0, q.maxLevel)
          .map((r) => r.toFixed(0))
          .join(' '),
      );
      ui.text('level error m', () => [...q.levelError].map((e) => e.toFixed(2)).join(' '));
      ui.number(
        'pixel error',
        () => terrain.pixelError,
        (v) => terrain.setPixelError(v),
        { min: 0.5, max: 16, step: 0.5 },
      );
      ui.toggle(
        'level colours',
        () => terrain.levelColors,
        (v) => (terrain.levelColors = v),
      );
      ui.toggle(
        'wireframe',
        () => terrain.mesh.material.wireframe,
        (v) => {
          terrain.mesh.material.wireframe = v;
          terrain.mesh.material.needsUpdate = true;
        },
      );
      ui.toggle(
        'freeze selection',
        () => terrain.frozen,
        (v) => (terrain.frozen = v),
      );
      ui.toggle(
        'cast shadows',
        () => terrain.mesh.castShadow,
        (v) => (terrain.mesh.castShadow = v),
      );
    }),
  ];
  return () => {
    for (const d of disposers) d();
    render.scene.remove(terrain.mesh);
  };
}
