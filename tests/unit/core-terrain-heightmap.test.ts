import { describe, expect, it } from 'vitest';
import {
  HEIGHTMAP_FORMAT,
  Heightmap,
  bakeNormalsRG8,
  decodeHeightmapFile,
  deltaDecode,
  deltaEncode,
  encodeHeightmapFile,
  heightmapFromR16,
  loadHeightmap,
  quantizeR16,
  type HeightmapMeta,
} from '../../src/core/terrain/heightmap';
import { createTestHeightmap } from '../../src/core/terrain/procedural';

/** 3 x 2 map: heights 0..5 row-major, rows along Z. */
function tiny(): Heightmap {
  return new Heightmap(
    { width: 3, depth: 2, spacing: 2, originX: 10, originZ: -4 },
    Float32Array.from([0, 1, 2, 3, 4, 5]),
  );
}

describe('heightmap sampling', () => {
  it('lays samples out row-major with rows along Z', () => {
    const m = tiny();
    expect(m.sizeX).toBe(4);
    expect(m.sizeZ).toBe(2);
    expect(m.at(2, 0)).toBe(2);
    expect(m.at(0, 1)).toBe(3);
    expect(m.sample(10 + 4, -4)).toBe(2); // sample (2, 0)
    expect(m.sample(10, -4 + 2)).toBe(3); // sample (0, 1)
  });

  it('interpolates bilinearly and clamps outside the map', () => {
    const m = tiny();
    expect(m.sample(11, -3)).toBeCloseTo((0 + 1 + 3 + 4) / 4);
    expect(m.sample(-100, -100)).toBe(0);
    expect(m.sample(100, 100)).toBe(5);
    expect(m.contains(12, -3)).toBe(true);
    expect(m.contains(15, -3)).toBe(false);
  });

  it('matches bilinear on the samples and on the split diagonal', () => {
    const m = createTestHeightmap({ samples: 65, spacing: 2 });
    for (const [x, z] of [
      [0, 0],
      [-40, 22],
      [1, 1], // on the (i+1, j)-(i, j+1) diagonal of a cell
    ] as const) {
      expect(m.sampleSurface(x, z)).toBeCloseTo(
        x === 1 ? (m.sample(0, 2) + m.sample(2, 0)) / 2 : m.sample(x, z),
        5,
      );
    }
  });

  it('rejects mismatched sizes', () => {
    expect(
      () =>
        new Heightmap(
          { width: 3, depth: 3, spacing: 1, originX: 0, originZ: 0 },
          new Float32Array(8),
        ),
    ).toThrow(RangeError);
  });
});

describe('R16 runtime format', () => {
  it('delta-encodes losslessly with 16-bit wrap-around', () => {
    const v = Uint16Array.from([0, 65535, 3, 3, 40000, 1]);
    const copy = Uint16Array.from(v);
    expect([...deltaDecode(deltaEncode(v))]).toEqual([...copy]);
  });

  it('quantises within half a step', () => {
    const map = createTestHeightmap({ samples: 129, spacing: 8 });
    const { meta, samples } = quantizeR16(map);
    expect(meta.format).toBe(HEIGHTMAP_FORMAT);
    expect(meta.heightOffset).toBe(map.minHeight);
    const back = heightmapFromR16(meta, samples);
    let worst = 0;
    for (let k = 0; k < map.heights.length; k++) {
      worst = Math.max(worst, Math.abs(back.heights[k]! - map.heights[k]!));
    }
    expect(worst).toBeLessThanOrEqual(meta.heightScale / 2 + 1e-5);
    expect(meta.heightScale).toBeLessThan(0.001); // under 1 mm for ~33 m of relief
  });

  it('round-trips through gzip and the loader', async () => {
    const map = createTestHeightmap({ samples: 257, spacing: 4 });
    const { meta, r16 } = await encodeHeightmapFile(map);
    expect(r16.byteLength).toBeLessThan(257 * 257 * 2 * 0.85); // delta + gzip pays off
    const files: Record<string, Response> = {
      'maps/test.json': new Response(JSON.stringify(meta)),
      'maps/test.r16': new Response(r16 as BlobPart),
    };
    const fetcher = (async (url: string) =>
      files[url] ?? new Response(null, { status: 404 })) as typeof fetch;
    const loaded = await loadHeightmap('maps/test', fetcher);
    expect(loaded.width).toBe(257);
    expect(loaded.sample(13.7, -88.2)).toBeCloseTo(map.sample(13.7, -88.2), 3);
    await expect(loadHeightmap('maps/missing', fetcher)).rejects.toThrow(/HTTP 404/);
  });

  it('validates metadata', async () => {
    const map = tiny();
    const { meta, r16 } = await encodeHeightmapFile(map);
    const bad = (patch: Partial<Record<keyof HeightmapMeta, unknown>>): Promise<Heightmap> =>
      decodeHeightmapFile({ ...meta, ...patch } as HeightmapMeta, r16);
    await expect(bad({ format: 'png' })).rejects.toThrow(/format/);
    await expect(bad({ version: 9 })).rejects.toThrow(/version/);
    await expect(bad({ spacing: 0 })).rejects.toThrow(/positive/);
    await expect(bad({ width: 4 })).rejects.toThrow(/bytes/);
  });
});

describe('baked maps and the test heightmap', () => {
  it('bakes RG8 normals: flat is (128, 128), slopes lean downhill', () => {
    const flat = new Heightmap(
      { width: 4, depth: 4, spacing: 1, originX: 0, originZ: 0 },
      new Float32Array(16),
    );
    expect([...bakeNormalsRG8(flat).slice(0, 2)]).toEqual([128, 128]);
    // Rising toward +X: the normal tips toward -X (R below 128), G stays level.
    const ramp = new Heightmap(
      { width: 4, depth: 4, spacing: 1, originX: 0, originZ: 0 },
      Float32Array.from({ length: 16 }, (_, k) => k % 4),
    );
    const n = bakeNormalsRG8(ramp);
    const k = (1 * 4 + 1) * 2;
    expect(n[k]!).toBeLessThan(128);
    expect(n[k + 1]).toBe(128);
    // 45 degrees: nx = -0.707 -> round((1 - 0.707) / 2 * 255) = 37.
    expect(n[k]).toBe(37);
  });

  it('builds the same 1 km² map from the same seed, and a different one otherwise', () => {
    const a = createTestHeightmap({ samples: 129, spacing: 8 });
    const b = createTestHeightmap({ samples: 129, spacing: 8 });
    const c = createTestHeightmap({ samples: 129, spacing: 8, seed: 'other' });
    expect(a.sizeX).toBe(1024);
    expect(a.originX).toBe(-512);
    expect([...a.heights]).toEqual([...b.heights]);
    expect([...a.heights]).not.toEqual([...c.heights]);
    expect(a.maxHeight - a.minHeight).toBeGreaterThan(15); // real hills
    expect(a.maxHeight - a.minHeight).toBeLessThan(60);
  });

  it('cuts a stream valley below the surrounding hills', () => {
    const m = createTestHeightmap();
    // The valley runs along X around z = -90; its floor sits well below the ground
    // 150 m to either side.
    let floor = 0;
    let banks = 0;
    for (let x = -400; x <= 400; x += 50) {
      let lo = Infinity;
      for (let z = -160; z <= -20; z += 1) lo = Math.min(lo, m.sample(x, z));
      floor += lo;
      banks += (m.sample(x, -260) + m.sample(x, 60)) / 2;
    }
    expect(banks / 17 - floor / 17).toBeGreaterThan(3);
  });
});
