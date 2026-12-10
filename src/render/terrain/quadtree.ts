/**
 * CDLOD quadtree (Strugar 2009; ADR 0005 §5). Pure TypeScript, no three.js, so it is
 * unit-tested in Node.
 *
 * Every selected node is drawn with the same grid mesh of `gridQuads` x `gridQuads` cells.
 * Level 0 (finest) puts one grid vertex on every heightmap sample; each level up doubles
 * the node size and the vertex spacing. A node at level L is drawn between distances
 * `ranges[L - 1]` and `ranges[L]`; across the last third of that band its vertices morph
 * toward the level L + 1 grid, so the switch to the parent never pops.
 *
 * LOD ranges come from the preset's pixel-error target: level L + 1 is allowed once its
 * worst height error, projected to the screen, falls under the target. A floor of
 * `MIN_RANGE_FACTOR` node sizes keeps neighbours within one level of each other and
 * finishes every morph before a level boundary.
 */
import type { Heightmap } from '../../core/terrain/heightmap';

/** Floor for ranges[L], in level-L node sizes (crack-free needs > ~1.5 x the diagonal ratio). */
export const MIN_RANGE_FACTOR = 3;
/** Ceiling for ranges[L] relative to the floor, so rough maps can't explode the node count. */
export const MAX_RANGE_FACTOR = 4;
/** Morph runs over the last third of each level's distance band. */
export const MORPH_START_RATIO = 0.66;
/** Selection never returns more nodes than this (the instance buffer size). */
export const MAX_NODES = 1024;
/** "Unlimited" range for the root level; finite so it survives Float32 and shader maths. */
const ROOT_RANGE = 1e9;

export interface LodSettings {
  /** Allowed screen-space height error, pixels (preset `terrainErrorPx`). */
  pixelError: number;
  /** Screen height the error is measured against, pixels (preset `outputHeight`). */
  screenHeight: number;
  /** Vertical field of view, radians. */
  fovY: number;
}

/** Six frustum planes as (nx, ny, nz, d); a point p is inside when n·p + d >= 0. */
export type FrustumPlanes = Float32Array;

export interface Selection {
  count: number;
  /** Per node: x, z (min corner), size, level. */
  readonly nodes: Float32Array;
  /** Per node: morph start, morph end (metres from the camera). */
  readonly morph: Float32Array;
  /** Nodes per level (index = level). */
  readonly perLevel: number[];
}

export function createSelection(maxNodes = MAX_NODES): Selection {
  return {
    count: 0,
    nodes: new Float32Array(maxNodes * 4),
    morph: new Float32Array(maxNodes * 2),
    perLevel: [],
  };
}

export class TerrainQuadtree {
  readonly gridQuads: number;
  /** Size of a level-0 node, metres. */
  readonly leafSize: number;
  /** Coarsest level (the root). */
  readonly maxLevel: number;
  readonly rootSize: number;
  /** Worst height error of each level's grid against the full heightmap, metres. */
  readonly levelError: Float32Array;
  /** Visibility range per level, metres. */
  readonly ranges: Float32Array;
  readonly morphStart: Float32Array;
  readonly morphEnd: Float32Array;

  private readonly minY: Float32Array[] = [];
  private readonly maxY: Float32Array[] = [];
  private readonly nodesPerSide: number[] = [];
  private readonly cam = new Float64Array(3);
  private planes: FrustumPlanes | null = null;
  private out: Selection = createSelection(0);

  constructor(
    private readonly map: Heightmap,
    gridQuads: number,
  ) {
    if (!Number.isInteger(Math.log2(gridQuads))) throw new RangeError('gridQuads must be 2^n');
    this.gridQuads = gridQuads;
    this.leafSize = gridQuads * map.spacing;
    const extent = Math.max(map.sizeX, map.sizeZ);
    this.maxLevel = Math.max(0, Math.ceil(Math.log2(extent / this.leafSize - 1e-9)));
    this.rootSize = this.leafSize * 2 ** this.maxLevel;
    this.buildBounds();
    this.levelError = this.measureLevelErrors();
    const n = this.maxLevel + 1;
    this.ranges = new Float32Array(n);
    this.morphStart = new Float32Array(n);
    this.morphEnd = new Float32Array(n);
  }

  /** Sets LOD ranges and morph bands from a screen-space error target. */
  setLod(settings: LodSettings): void {
    const k = settings.screenHeight / (2 * Math.tan(settings.fovY / 2));
    let prev = 0;
    for (let level = 0; level <= this.maxLevel; level++) {
      let range: number;
      if (level === this.maxLevel) {
        range = ROOT_RANGE; // the root covers everything the frustum allows
      } else {
        const floor = MIN_RANGE_FACTOR * this.leafSize * 2 ** level;
        const needed = (this.levelError[level + 1]! * k) / settings.pixelError;
        range = Math.min(Math.max(needed, floor, 2 * prev), MAX_RANGE_FACTOR * floor);
      }
      this.ranges[level] = range;
      this.morphEnd[level] = range;
      this.morphStart[level] =
        level === this.maxLevel ? range : prev + (range - prev) * MORPH_START_RATIO;
      prev = range;
    }
  }

  /**
   * Selects the nodes to draw for a camera at (x, y, z). `planes` culls against the view
   * frustum; null selects everything in range (tests, shadow-only views).
   */
  select(x: number, y: number, z: number, planes: FrustumPlanes | null, out: Selection): Selection {
    this.cam[0] = x;
    this.cam[1] = y;
    this.cam[2] = z;
    this.planes = planes;
    this.out = out;
    out.count = 0;
    out.perLevel.length = this.maxLevel + 1;
    out.perLevel.fill(0);
    this.selectNode(this.maxLevel, 0, 0);
    return out;
  }

  /** Axis-aligned bounds of a node: [minX, minY, minZ, maxX, maxY, maxZ]. */
  nodeBounds(level: number, ix: number, iz: number, out = new Float64Array(6)): Float64Array {
    const size = this.leafSize * 2 ** level;
    const idx = iz * this.nodesPerSide[level]! + ix;
    out[0] = this.map.originX + ix * size;
    out[1] = this.minY[level]![idx]!;
    out[2] = this.map.originZ + iz * size;
    out[3] = out[0] + size;
    out[4] = this.maxY[level]![idx]!;
    out[5] = out[2] + size;
    return out;
  }

  // --- selection -------------------------------------------------------------------

  private readonly box = new Float64Array(6);

  /** Returns false when the node is beyond its level's range (the parent draws the area). */
  private selectNode(level: number, ix: number, iz: number): boolean {
    const b = this.nodeBounds(level, ix, iz, this.box);
    if (!this.inRange(b, this.ranges[level]!)) return false;
    if (this.planes && !this.inFrustum(b)) return true; // handled: culled
    if (level === 0 || !this.inRange(b, this.ranges[level - 1]!)) {
      this.add(level, ix, iz, level);
      return true;
    }
    const child = level - 1;
    const side = this.nodesPerSide[child]!;
    for (let c = 0; c < 4; c++) {
      const cx = ix * 2 + (c & 1);
      const cz = iz * 2 + (c >> 1);
      if (cx >= side || cz >= side || !this.exists(child, cx, cz)) continue;
      if (!this.selectNode(child, cx, cz)) {
        // The child is past its own range: draw its area at this level's detail. A
        // child-sized grid whose every vertex lies beyond the child's morph end collapses
        // fully onto this level's grid, so it matches its neighbours exactly.
        const cb = this.nodeBounds(child, cx, cz, this.box);
        if (!this.planes || this.inFrustum(cb)) this.add(child, cx, cz, level);
      }
    }
    return true;
  }

  private add(gridLevel: number, ix: number, iz: number, detailLevel: number): void {
    const out = this.out;
    if (out.count * 4 >= out.nodes.length) return;
    const size = this.leafSize * 2 ** gridLevel;
    const n = out.count * 4;
    out.nodes[n] = this.map.originX + ix * size;
    out.nodes[n + 1] = this.map.originZ + iz * size;
    out.nodes[n + 2] = size;
    out.nodes[n + 3] = gridLevel;
    out.morph[out.count * 2] = this.morphStart[gridLevel]!;
    out.morph[out.count * 2 + 1] = this.morphEnd[gridLevel]!;
    out.perLevel[detailLevel] = (out.perLevel[detailLevel] ?? 0) + 1;
    out.count++;
  }

  /** Sphere (camera, radius) against the box. */
  private inRange(b: Float64Array, radius: number): boolean {
    const c = this.cam;
    const dx = Math.max(b[0]! - c[0]!, 0, c[0]! - b[3]!);
    const dy = Math.max(b[1]! - c[1]!, 0, c[1]! - b[4]!);
    const dz = Math.max(b[2]! - c[2]!, 0, c[2]! - b[5]!);
    return dx * dx + dy * dy + dz * dz <= radius * radius;
  }

  private inFrustum(b: Float64Array): boolean {
    const p = this.planes!;
    for (let i = 0; i < 24; i += 4) {
      const nx = p[i]!;
      const ny = p[i + 1]!;
      const nz = p[i + 2]!;
      // The box corner furthest along the plane normal.
      const x = nx >= 0 ? b[3]! : b[0]!;
      const y = ny >= 0 ? b[4]! : b[1]!;
      const z = nz >= 0 ? b[5]! : b[2]!;
      if (nx * x + ny * y + nz * z + p[i + 3]! < 0) return false;
    }
    return true;
  }

  /** False for nodes wholly outside a map whose size isn't a power of two of the leaf. */
  private exists(level: number, ix: number, iz: number): boolean {
    const size = this.leafSize * 2 ** level;
    return ix * size < this.map.sizeX && iz * size < this.map.sizeZ;
  }

  // --- precomputation --------------------------------------------------------------

  /** Min/max height per node, every level (leaves scan samples; parents merge children). */
  private buildBounds(): void {
    const map = this.map;
    const q = this.gridQuads;
    for (let level = 0; level <= this.maxLevel; level++) {
      const side = 2 ** (this.maxLevel - level);
      this.nodesPerSide[level] = side;
      this.minY[level] = new Float32Array(side * side);
      this.maxY[level] = new Float32Array(side * side);
    }
    const side0 = this.nodesPerSide[0]!;
    for (let iz = 0; iz < side0; iz++) {
      for (let ix = 0; ix < side0; ix++) {
        let lo = Infinity;
        let hi = -Infinity;
        // Samples outside the map clamp to the edge, as the shader does.
        for (let j = iz * q; j <= iz * q + q; j++) {
          for (let i = ix * q; i <= ix * q + q; i++) {
            const h = map.at(i, j);
            if (h < lo) lo = h;
            if (h > hi) hi = h;
          }
        }
        this.minY[0]![iz * side0 + ix] = lo;
        this.maxY[0]![iz * side0 + ix] = hi;
      }
    }
    for (let level = 1; level <= this.maxLevel; level++) {
      const side = this.nodesPerSide[level]!;
      const cs = this.nodesPerSide[level - 1]!;
      const cmin = this.minY[level - 1]!;
      const cmax = this.maxY[level - 1]!;
      for (let iz = 0; iz < side; iz++) {
        for (let ix = 0; ix < side; ix++) {
          const k = iz * 2 * cs + ix * 2;
          this.minY[level]![iz * side + ix] = Math.min(
            cmin[k]!,
            cmin[k + 1]!,
            cmin[k + cs]!,
            cmin[k + cs + 1]!,
          );
          this.maxY[level]![iz * side + ix] = Math.max(
            cmax[k]!,
            cmax[k + 1]!,
            cmax[k + cs]!,
            cmax[k + cs + 1]!,
          );
        }
      }
    }
  }

  /**
   * Worst vertical error of each level: the largest gap between a sample and the bilinear
   * surface through the level's (2^L-spaced) vertices, checked at every half-step sample
   * (cell centres and edge midpoints, where the gap peaks). Level 0 is exact.
   */
  private measureLevelErrors(): Float32Array {
    const map = this.map;
    const out = new Float32Array(this.maxLevel + 1);
    const w = map.width;
    const d = map.depth;
    const h = map.heights;
    for (let level = 1; level <= this.maxLevel; level++) {
      const step = 2 ** level;
      const half = step / 2;
      let worst = 0;
      for (let j0 = 0; j0 < d - 1; j0 += step) {
        const j1 = Math.min(j0 + step, d - 1);
        for (let i0 = 0; i0 < w - 1; i0 += step) {
          const i1 = Math.min(i0 + step, w - 1);
          const h00 = h[j0 * w + i0]!;
          const h10 = h[j0 * w + i1]!;
          const h01 = h[j1 * w + i0]!;
          const h11 = h[j1 * w + i1]!;
          for (let j = j0; j <= j1; j += half) {
            const fz = (j - j0) / (j1 - j0);
            for (let i = i0; i <= i1; i += half) {
              const fx = (i - i0) / (i1 - i0);
              const approx =
                (h00 * (1 - fx) + h10 * fx) * (1 - fz) + (h01 * (1 - fx) + h11 * fx) * fz;
              const e = Math.abs(h[j * w + i]! - approx);
              if (e > worst) worst = e;
            }
          }
        }
      }
      out[level] = Math.max(worst, out[level - 1]!);
    }
    return out;
  }
}

/**
 * Frustum planes for a camera at `pos` looking along unit `forward` with unit `up`
 * (perpendicular to forward). Same plane convention as the selection.
 */
export function frustumPlanes(
  pos: readonly [number, number, number],
  forward: readonly [number, number, number],
  up: readonly [number, number, number],
  fovY: number,
  aspect: number,
  near: number,
  far: number,
  out: FrustumPlanes = new Float32Array(24),
): FrustumPlanes {
  const [fx, fy, fz] = forward;
  const [ux, uy, uz] = up;
  // right = forward x up
  const rx = fy * uz - fz * uy;
  const ry = fz * ux - fx * uz;
  const rz = fx * uy - fy * ux;
  const tv = Math.tan(fovY / 2);
  const th = tv * aspect;
  const set = (
    i: number,
    nx: number,
    ny: number,
    nz: number,
    px: number,
    py: number,
    pz: number,
  ): void => {
    const len = Math.hypot(nx, ny, nz);
    nx /= len;
    ny /= len;
    nz /= len;
    out[i * 4] = nx;
    out[i * 4 + 1] = ny;
    out[i * 4 + 2] = nz;
    out[i * 4 + 3] = -(nx * px + ny * py + nz * pz);
  };
  const [px, py, pz] = pos;
  set(0, fx, fy, fz, px + fx * near, py + fy * near, pz + fz * near); // near
  set(1, -fx, -fy, -fz, px + fx * far, py + fy * far, pz + fz * far); // far
  // Side planes pass through the eye; normals point inward.
  set(2, fx * th + rx, fy * th + ry, fz * th + rz, px, py, pz); // left
  set(3, fx * th - rx, fy * th - ry, fz * th - rz, px, py, pz); // right
  set(4, fx * tv - ux, fy * tv - uy, fz * tv - uz, px, py, pz); // top
  set(5, fx * tv + ux, fy * tv + uy, fz * tv + uz, px, py, pz); // bottom
  return out;
}
