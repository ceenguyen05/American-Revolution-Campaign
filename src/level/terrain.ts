/**
 * Level terrain (L-01). The lidar crops are not in yet, so a mission map stands on the seeded
 * procedural map scaled down to gentle farmland, with the layout's pads levelled (the Green,
 * the muster ground, the footprints). The same 16-bit round trip a shipped heightmap takes.
 * Swapping in the real crop later replaces only this function.
 */
import { Heightmap, heightmapFromR16, quantizeR16 } from '../core/terrain/heightmap';
import { createTestHeightmap } from '../core/terrain/procedural';
import {
  distanceToPolyline,
  insidePolygon,
  type Basin,
  type Knoll,
  type LevelLayout,
  type Pad,
  type Point,
  type WaterBody,
} from './layout';

/** What shapes the ground besides the pads: hills, and water bodies with a floor under land. */
export interface GroundFeatures {
  knolls?: readonly Knoll[];
  basins?: readonly Basin[];
  /** Water surface height; land outside the basins stays above it. */
  waterLevel?: number;
  /** E-30: local water at its own level; carved after the main basins, the land is not lifted. */
  waterBodies?: readonly WaterBody[];
}

/** Height of the shore line itself above the water surface, metres. */
export const SHORE_ABOVE_WATER = 0.55;
/** Land everywhere is kept this far above the water surface (a puddle in a field is not a lake). */
export const LAND_ABOVE_WATER = 0.9;
/** Coarsest cell of the signed-distance grid a basin is shaped from, metres. */
const SDF_CELL = 4;

const smooth = (t: number): number => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

/** Cosine hill: `height` at the centre, 0 at `r`. */
export function knollHeight(k: Knoll, x: number, z: number): number {
  const d = Math.hypot(x - k.x, z - k.z);
  return d >= k.r ? 0 : k.height * (0.5 + 0.5 * Math.cos((Math.PI * d) / k.r));
}

/** Signed distance to a ring: positive inside. */
export function signedDistance(p: Point, ring: readonly Point[]): number {
  const d = distanceToPolyline(p, [...ring, ring[0]!]);
  return insidePolygon(p, ring) ? d : -d;
}

/** Smooth 1 at the pad's edge falling to 0 at the end of its blend. */
export function padWeight(d: number, pad: Pad): number {
  if (d <= pad.r) return 1;
  if (d >= pad.r + pad.blend) return 0;
  return 0.5 + 0.5 * Math.cos((Math.PI * (d - pad.r)) / pad.blend);
}

/**
 * The map's height grid before the 16-bit round trip: `relief` of the procedural heights, then
 * each pad levelled to the (scaled) height at its centre.
 */
export function shapeHeights(
  base: Heightmap,
  relief: number,
  pads: readonly Pad[],
  features: GroundFeatures = {},
): Heightmap {
  const heights = new Float32Array(base.heights.length);
  for (let k = 0; k < heights.length; k++) heights[k] = base.heights[k]! * relief;
  const grid = {
    width: base.width,
    depth: base.depth,
    spacing: base.spacing,
    originX: base.originX,
    originZ: base.originZ,
  };
  for (const knoll of features.knolls ?? []) {
    const i0 = Math.max(0, Math.floor((knoll.x - knoll.r - base.originX) / base.spacing));
    const i1 = Math.min(
      base.width - 1,
      Math.ceil((knoll.x + knoll.r - base.originX) / base.spacing),
    );
    const j0 = Math.max(0, Math.floor((knoll.z - knoll.r - base.originZ) / base.spacing));
    const j1 = Math.min(
      base.depth - 1,
      Math.ceil((knoll.z + knoll.r - base.originZ) / base.spacing),
    );
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const h = knollHeight(
          knoll,
          base.originX + i * base.spacing,
          base.originZ + j * base.spacing,
        );
        heights[j * base.width + i] = heights[j * base.width + i]! + h;
      }
    }
  }
  if (features.waterLevel !== undefined) {
    // Dry land stays clear of the surface: the test map's own valleys would flood otherwise.
    const floor = features.waterLevel + LAND_ABOVE_WATER;
    for (let k = 0; k < heights.length; k++) heights[k] = Math.max(heights[k]!, floor);
  }
  for (const basin of features.basins ?? []) {
    carveBasin(heights, base, basin, features.waterLevel ?? 0);
  }
  for (const body of features.waterBodies ?? [])
    for (const basin of body.basins) carveBasin(heights, base, basin, body.level);
  const shaped = new Heightmap(grid, heights);
  for (const pad of pads) {
    const target = shaped.sample(pad.x, pad.z);
    const reach = pad.r + pad.blend;
    const i0 = Math.max(0, Math.floor((pad.x - reach - base.originX) / base.spacing));
    const i1 = Math.min(base.width - 1, Math.ceil((pad.x + reach - base.originX) / base.spacing));
    const j0 = Math.max(0, Math.floor((pad.z - reach - base.originZ) / base.spacing));
    const j1 = Math.min(base.depth - 1, Math.ceil((pad.z + reach - base.originZ) / base.spacing));
    for (let j = j0; j <= j1; j++) {
      const z = base.originZ + j * base.spacing;
      for (let i = i0; i <= i1; i++) {
        const x = base.originX + i * base.spacing;
        const w = padWeight(Math.hypot(x - pad.x, z - pad.z), pad);
        if (w <= 0) continue;
        const k = j * base.width + i;
        heights[k] = heights[k]! + (target - heights[k]!) * w;
      }
    }
  }
  return new Heightmap(grid, heights);
}

/**
 * Carves one basin. The signed distance to its ring is measured on a grid of 1 to 4 m cells and
 * read back bilinearly, so a long river ring costs thousands of samples, not millions.
 */
function carveBasin(
  heights: Float32Array,
  base: Heightmap,
  basin: Basin,
  waterLevel: number,
): void {
  // Narrow water (a brook) needs a finer grid than a harbour: a quarter of the shelf, 1 to 4 m.
  const cell = Math.max(1, Math.min(SDF_CELL, basin.shelf / 4));
  const reach = Math.max(basin.shelf, basin.bank);
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of basin.polygon) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z);
    maxZ = Math.max(maxZ, p.z);
  }
  const gx0 = Math.max(base.originX, minX - reach);
  const gz0 = Math.max(base.originZ, minZ - reach);
  const gx1 = Math.min(base.originX + base.sizeX, maxX + reach);
  const gz1 = Math.min(base.originZ + base.sizeZ, maxZ + reach);
  if (gx1 <= gx0 || gz1 <= gz0) return;
  const nx = Math.ceil((gx1 - gx0) / cell) + 2;
  const nz = Math.ceil((gz1 - gz0) / cell) + 2;
  const sdf = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      sdf[j * nx + i] = signedDistance({ x: gx0 + i * cell, z: gz0 + j * cell }, basin.polygon);
    }
  }
  const shore = waterLevel + SHORE_ABOVE_WATER;
  const bed = waterLevel - basin.depth;
  const i0 = Math.max(0, Math.floor((gx0 - base.originX) / base.spacing));
  const i1 = Math.min(base.width - 1, Math.ceil((gx1 - base.originX) / base.spacing));
  const j0 = Math.max(0, Math.floor((gz0 - base.originZ) / base.spacing));
  const j1 = Math.min(base.depth - 1, Math.ceil((gz1 - base.originZ) / base.spacing));
  for (let j = j0; j <= j1; j++) {
    const z = base.originZ + j * base.spacing;
    const fz = Math.min(nz - 2, Math.max(0, (z - gz0) / cell));
    const cz = Math.floor(fz);
    const tz = fz - cz;
    for (let i = i0; i <= i1; i++) {
      const x = base.originX + i * base.spacing;
      const fx = Math.min(nx - 2, Math.max(0, (x - gx0) / cell));
      const cx = Math.floor(fx);
      const tx = fx - cx;
      const a = sdf[cz * nx + cx]!;
      const b = sdf[cz * nx + cx + 1]!;
      const c = sdf[(cz + 1) * nx + cx]!;
      const e = sdf[(cz + 1) * nx + cx + 1]!;
      const d = (a + (b - a) * tx) * (1 - tz) + (c + (e - c) * tx) * tz;
      const k = j * base.width + i;
      if (d > 0) {
        heights[k] = shore + (bed - shore) * smooth(d / basin.shelf);
      } else if (d > -basin.bank) {
        heights[k] = shore + (Math.max(heights[k]!, shore) - shore) * smooth(-d / basin.bank);
      }
    }
  }
}

/** The layout's own pads plus a levelled pad under every placed building. */
export function allPads(layout: LevelLayout): Pad[] {
  const pads: Pad[] = [...layout.pads];
  for (const l of layout.landmarks) {
    if (l.collide === false && l.pad === undefined) continue;
    pads.push({ x: l.x, z: l.z, r: l.pad ?? 8, blend: 7 });
  }
  return pads;
}

/** The level's heightmap for a layout and the map's playable size (east-west, north-south). */
export function levelHeightmap(layout: LevelLayout, size: readonly [number, number]): Heightmap {
  const extent = Math.ceil(Math.max(size[0], size[1])) + 8;
  const base = createTestHeightmap({ seed: layout.seed, samples: extent + 1 });
  const shaped = shapeHeights(base, layout.relief, allPads(layout), {
    ...(layout.knolls ? { knolls: layout.knolls } : {}),
    ...(layout.basins ? { basins: layout.basins } : {}),
    ...(layout.water ? { waterLevel: layout.water.level } : {}),
    ...(layout.waterBodies ? { waterBodies: layout.waterBodies } : {}),
  });
  const { meta, samples } = quantizeR16(shaped);
  return heightmapFromR16(meta, samples);
}
