/**
 * Terrain in the shadow pass: only the nodes that reach the sun's shadow box are drawn (Low, one
 * cascade). The culling must be exact: nothing that could leave a mark in the map is dropped.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { PerspectiveCamera } from 'three/webgpu';
import { PRESETS } from '../../src/core/presets';
import { createTestHeightmap } from '../../src/core/terrain/procedural';
import type { Heightmap } from '../../src/core/terrain/heightmap';
import type { ShadowFootprint } from '../../src/render/sky';
import { Terrain } from '../../src/render/terrain/terrain';

let map: Heightmap;
beforeAll(() => {
  map = createTestHeightmap();
});

function footprint(cx: number, cz: number, half: number): ShadowFootprint {
  const l = { x: 0.5, y: 0.55, z: 0.3 };
  const n = Math.hypot(l.x, l.y, l.z);
  const toLight = { x: l.x / n, y: l.y / n, z: l.z / n };
  const rl = Math.hypot(toLight.z, toLight.x);
  const r = { x: toLight.z / rl, z: -toLight.x / rl };
  // up = toLight x right, right = (rx, 0, rz)
  const u = {
    x: toLight.y * r.z,
    y: toLight.z * r.x - toLight.x * r.z,
    z: -toLight.y * r.x,
  };
  return {
    rx: r.x,
    rz: r.z,
    ux: u.x,
    uy: u.y,
    uz: u.z,
    cr: cx * r.x + cz * r.z,
    cu: cx * u.x + cz * u.z,
    half,
  };
}

function camera(): PerspectiveCamera {
  const c = new PerspectiveCamera(70, 16 / 9, 0.1, PRESETS.low.viewDistance);
  c.position.set(0, map.sample(0, 0) + 1.7, 0);
  c.lookAt(0, c.position.y, -50);
  c.updateMatrixWorld(true);
  return c;
}

/** What three does around the terrain's draw in the shadow pass. */
const beforeShadow = (t: Terrain): void => {
  const none = {} as never;
  t.mesh.onBeforeShadow(none, none, none, none, none, none, none);
};
const afterShadow = (t: Terrain): void => {
  const none = {} as never;
  t.mesh.onAfterShadow(none, none, none, none, none, none, none);
};

const sorted = (nodes: Float32Array, n: number): string[] =>
  Array.from(
    { length: n },
    (_, i) => `${nodes[i * 4]},${nodes[i * 4 + 1]},${nodes[i * 4 + 2]}`,
  ).sort();

describe('terrain shadow culling', () => {
  it('draws fewer nodes in the shadow pass and restores the count after it', () => {
    const t = new Terrain(map, PRESETS.low);
    t.update(camera(), footprint(0, 0, 62));
    const total = t.mesh.geometry.instanceCount;
    expect(total).toBeGreaterThan(10);
    beforeShadow(t);
    const inShadow = t.mesh.geometry.instanceCount;
    expect(inShadow).toBeGreaterThan(0);
    expect(inShadow).toBeLessThan(total);
    expect(t.shadowTriangles).toBeGreaterThan(0);
    afterShadow(t);
    expect(t.mesh.geometry.instanceCount).toBe(total);
    t.dispose();
  });

  it('keeps the same set of nodes as the selection without a footprint', () => {
    const a = new Terrain(map, PRESETS.low);
    const b = new Terrain(map, PRESETS.low);
    const cam = camera();
    a.update(cam);
    b.update(cam, footprint(0, 0, 62));
    const n = a.mesh.geometry.instanceCount;
    expect(b.mesh.geometry.instanceCount).toBe(n);
    const na = a.mesh.geometry.getAttribute('aNode').array as Float32Array;
    const nb = b.mesh.geometry.getAttribute('aNode').array as Float32Array;
    expect(sorted(nb, n)).toEqual(sorted(na, n));
    a.dispose();
    b.dispose();
  });

  it('never drops a node whose ground lies inside the shadow square', () => {
    const t = new Terrain(map, PRESETS.low);
    const fp = footprint(10, -30, 62);
    t.update(camera(), fp);
    const total = t.mesh.geometry.instanceCount;
    beforeShadow(t);
    const kept = t.mesh.geometry.instanceCount;
    afterShadow(t);
    const nodes = t.mesh.geometry.getAttribute('aNode').array as Float32Array;
    for (let i = kept; i < total; i++) {
      const x0 = nodes[i * 4]!;
      const z0 = nodes[i * 4 + 1]!;
      const size = nodes[i * 4 + 2]!;
      for (let a = 0; a <= 8; a++) {
        for (let b = 0; b <= 8; b++) {
          const x = x0 + (size * a) / 8;
          const z = z0 + (size * b) / 8;
          const y = map.sample(x, z);
          const r = fp.rx * x + fp.rz * z;
          const u = fp.ux * x + fp.uy * y + fp.uz * z;
          const inside = Math.abs(r - fp.cr) <= fp.half && Math.abs(u - fp.cu) <= fp.half;
          expect(inside).toBe(false);
        }
      }
    }
    t.dispose();
  });

  it('does nothing without a footprint, with cascades, or when told not to', () => {
    const none = new Terrain(map, PRESETS.low);
    none.update(camera());
    const total = none.mesh.geometry.instanceCount;
    beforeShadow(none);
    expect(none.mesh.geometry.instanceCount).toBe(total);
    const high = new Terrain(map, PRESETS.high);
    high.update(camera(), footprint(0, 0, 62));
    const highAll = high.mesh.geometry.instanceCount;
    beforeShadow(high);
    expect(high.mesh.geometry.instanceCount).toBe(highAll);
    const off = new Terrain(map, PRESETS.low, { shadowCull: false });
    off.update(camera(), footprint(0, 0, 62));
    const all = off.mesh.geometry.instanceCount;
    beforeShadow(off);
    expect(off.mesh.geometry.instanceCount).toBe(all);
    for (const t of [none, high, off]) t.dispose();
  });
});
