/**
 * Runtime heightmap (ADR 0005 §5). The engine owns this format; the terrain pipeline in
 * `assets-src/pipelines/terrain/` writes it.
 *
 * On disk: `<name>.r16` holds raw little-endian Uint16 samples, row-major (rows run along
 * +Z, columns along +X), delta-encoded along the whole stream and gzipped; `<name>.json`
 * holds `HeightmapMeta`. In memory: Float32 metres, same layout. Sample (i, j) sits at
 * world (originX + i * spacing, originZ + j * spacing).
 *
 * Three-free and Rapier-free, so render and physics both build on it.
 */

export const HEIGHTMAP_FORMAT = 'r16-delta-gzip';
export const HEIGHTMAP_VERSION = 1;

export interface HeightmapMeta {
  readonly format: typeof HEIGHTMAP_FORMAT;
  readonly version: number;
  /** Samples along X (columns). */
  readonly width: number;
  /** Samples along Z (rows). */
  readonly depth: number;
  /** Metres between neighbouring samples. */
  readonly spacing: number;
  /** Metres per R16 unit: height = heightOffset + value * heightScale. */
  readonly heightScale: number;
  /** Height of R16 value 0, metres. */
  readonly heightOffset: number;
  /** World X of sample (0, 0), metres. */
  readonly originX: number;
  /** World Z of sample (0, 0), metres. */
  readonly originZ: number;
}

export interface HeightmapGrid {
  readonly width: number;
  readonly depth: number;
  readonly spacing: number;
  readonly originX: number;
  readonly originZ: number;
}

export class Heightmap implements HeightmapGrid {
  readonly width: number;
  readonly depth: number;
  readonly spacing: number;
  readonly originX: number;
  readonly originZ: number;
  /** Row-major metres: `heights[j * width + i]`. */
  readonly heights: Float32Array;
  readonly minHeight: number;
  readonly maxHeight: number;

  constructor(grid: HeightmapGrid, heights: Float32Array) {
    if (grid.width < 2 || grid.depth < 2) throw new RangeError('heightmap needs at least 2x2');
    if (heights.length !== grid.width * grid.depth) {
      throw new RangeError(
        `heightmap has ${heights.length} samples, expected ${grid.width}x${grid.depth}`,
      );
    }
    if (!(grid.spacing > 0)) throw new RangeError('heightmap spacing must be positive');
    this.width = grid.width;
    this.depth = grid.depth;
    this.spacing = grid.spacing;
    this.originX = grid.originX;
    this.originZ = grid.originZ;
    this.heights = heights;
    let lo = Infinity;
    let hi = -Infinity;
    for (let k = 0; k < heights.length; k++) {
      const h = heights[k]!;
      if (h < lo) lo = h;
      if (h > hi) hi = h;
    }
    this.minHeight = lo;
    this.maxHeight = hi;
  }

  /** Extent along X, metres. */
  get sizeX(): number {
    return (this.width - 1) * this.spacing;
  }

  /** Extent along Z, metres. */
  get sizeZ(): number {
    return (this.depth - 1) * this.spacing;
  }

  /** Sample at integer grid coordinates, clamped to the edges. */
  at(i: number, j: number): number {
    const ci = i < 0 ? 0 : i >= this.width ? this.width - 1 : i;
    const cj = j < 0 ? 0 : j >= this.depth ? this.depth - 1 : j;
    return this.heights[cj * this.width + ci]!;
  }

  /** Bilinear height at world (x, z), clamped to the map. */
  sample(x: number, z: number): number {
    const gx = this.clampX((x - this.originX) / this.spacing);
    const gz = this.clampZ((z - this.originZ) / this.spacing);
    const i = Math.min(Math.floor(gx), this.width - 2);
    const j = Math.min(Math.floor(gz), this.depth - 2);
    const fx = gx - i;
    const fz = gz - j;
    const w = this.width;
    const h = this.heights;
    const k = j * w + i;
    const h00 = h[k]!;
    const h10 = h[k + 1]!;
    const h01 = h[k + w]!;
    const h11 = h[k + w + 1]!;
    return (h00 * (1 - fx) + h10 * fx) * (1 - fz) + (h01 * (1 - fx) + h11 * fx) * fz;
  }

  /**
   * Height on the triangulated surface the terrain mesh and the physics heightfield both
   * use: each cell splits along its (i+1, j)-(i, j+1) diagonal, as Rapier's heightfield
   * does (measured: matches its ray hits to 0.02 mm). Use this where feet or props must
   * sit exactly on the collision surface.
   */
  sampleSurface(x: number, z: number): number {
    const gx = this.clampX((x - this.originX) / this.spacing);
    const gz = this.clampZ((z - this.originZ) / this.spacing);
    const i = Math.min(Math.floor(gx), this.width - 2);
    const j = Math.min(Math.floor(gz), this.depth - 2);
    const fx = gx - i;
    const fz = gz - j;
    const w = this.width;
    const h = this.heights;
    const k = j * w + i;
    const h10 = h[k + 1]!;
    const h01 = h[k + w]!;
    // Triangle (h00, h10, h01) when fx + fz <= 1, else (h11, h01, h10).
    if (fx + fz <= 1) {
      const h00 = h[k]!;
      return h00 + (h10 - h00) * fx + (h01 - h00) * fz;
    }
    const h11 = h[k + w + 1]!;
    return h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz);
  }

  /** Unit surface normal at world (x, z) from central differences: [nx, ny, nz]. */
  normal(x: number, z: number, out: number[] = [0, 1, 0]): number[] {
    const s = this.spacing;
    const dx = this.sample(x + s, z) - this.sample(x - s, z);
    const dz = this.sample(x, z + s) - this.sample(x, z - s);
    const nx = -dx;
    const ny = 2 * s;
    const nz = -dz;
    const len = Math.hypot(nx, ny, nz);
    out[0] = nx / len;
    out[1] = ny / len;
    out[2] = nz / len;
    return out;
  }

  /** True when world (x, z) lies on the map. */
  contains(x: number, z: number): boolean {
    return (
      x >= this.originX &&
      z >= this.originZ &&
      x <= this.originX + this.sizeX &&
      z <= this.originZ + this.sizeZ
    );
  }

  private clampX(g: number): number {
    return g < 0 ? 0 : g > this.width - 1 ? this.width - 1 : g;
  }

  private clampZ(g: number): number {
    return g < 0 ? 0 : g > this.depth - 1 ? this.depth - 1 : g;
  }
}

// --- R16 encoding ------------------------------------------------------------------

export interface R16Encoded {
  readonly meta: HeightmapMeta;
  /** Quantised samples, before delta encoding. */
  readonly samples: Uint16Array;
}

/** Quantises a heightmap to 16 bits over its own height range. */
export function quantizeR16(map: Heightmap): R16Encoded {
  const range = map.maxHeight - map.minHeight;
  const heightScale = range > 0 ? range / 65535 : 1 / 65535;
  const samples = new Uint16Array(map.heights.length);
  for (let k = 0; k < samples.length; k++) {
    samples[k] = Math.round((map.heights[k]! - map.minHeight) / heightScale);
  }
  return {
    meta: {
      format: HEIGHTMAP_FORMAT,
      version: HEIGHTMAP_VERSION,
      width: map.width,
      depth: map.depth,
      spacing: map.spacing,
      heightScale,
      heightOffset: map.minHeight,
      originX: map.originX,
      originZ: map.originZ,
    },
    samples,
  };
}

/** Builds the in-memory heightmap from decoded R16 samples. */
export function heightmapFromR16(meta: HeightmapMeta, samples: Uint16Array): Heightmap {
  validateMeta(meta);
  const heights = new Float32Array(samples.length);
  for (let k = 0; k < samples.length; k++) {
    heights[k] = meta.heightOffset + samples[k]! * meta.heightScale;
  }
  return new Heightmap(meta, heights);
}

/** In place: v[k] -= v[k - 1] (mod 2^16). Smooth terrain becomes mostly small numbers. */
export function deltaEncode(samples: Uint16Array): Uint16Array {
  for (let k = samples.length - 1; k > 0; k--)
    samples[k] = (samples[k]! - samples[k - 1]!) & 0xffff;
  return samples;
}

/** In place: inverse of `deltaEncode`. */
export function deltaDecode(samples: Uint16Array): Uint16Array {
  for (let k = 1; k < samples.length; k++) samples[k] = (samples[k]! + samples[k - 1]!) & 0xffff;
  return samples;
}

/** Little-endian bytes of the delta-encoded samples (copy; the input is untouched). */
export function r16Bytes(samples: Uint16Array): Uint8Array {
  const delta = deltaEncode(new Uint16Array(samples));
  const bytes = new Uint8Array(delta.length * 2);
  const view = new DataView(bytes.buffer);
  for (let k = 0; k < delta.length; k++) view.setUint16(k * 2, delta[k]!, true);
  return bytes;
}

/** Inverse of `r16Bytes`. */
export function samplesFromR16Bytes(bytes: Uint8Array, count: number): Uint16Array {
  if (bytes.byteLength !== count * 2) {
    throw new RangeError(`r16 payload is ${bytes.byteLength} bytes, expected ${count * 2}`);
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = new Uint16Array(count);
  for (let k = 0; k < count; k++) out[k] = view.getUint16(k * 2, true);
  return deltaDecode(out);
}

async function pipeThrough(bytes: Uint8Array, stream: GenericTransformStream): Promise<Uint8Array> {
  const body = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(body).arrayBuffer());
}

export function gzip(bytes: Uint8Array): Promise<Uint8Array> {
  return pipeThrough(bytes, new CompressionStream('gzip'));
}

export function gunzip(bytes: Uint8Array): Promise<Uint8Array> {
  return pipeThrough(bytes, new DecompressionStream('gzip'));
}

/** The `.r16` file body for a heightmap: quantised, delta-encoded, gzipped. */
export async function encodeHeightmapFile(
  map: Heightmap,
): Promise<{ meta: HeightmapMeta; r16: Uint8Array }> {
  const { meta, samples } = quantizeR16(map);
  return { meta, r16: await gzip(r16Bytes(samples)) };
}

/** Decodes a `.r16` file body (gzipped, delta-encoded) with its metadata. */
export async function decodeHeightmapFile(
  meta: HeightmapMeta,
  r16: Uint8Array,
): Promise<Heightmap> {
  validateMeta(meta);
  const raw = await gunzip(r16);
  return heightmapFromR16(meta, samplesFromR16Bytes(raw, meta.width * meta.depth));
}

/** Loads `<base>.json` + `<base>.r16`. */
export async function loadHeightmap(
  base: string,
  fetcher: typeof fetch = fetch,
): Promise<Heightmap> {
  const [metaRes, dataRes] = await Promise.all([fetcher(`${base}.json`), fetcher(`${base}.r16`)]);
  if (!metaRes.ok) throw new Error(`heightmap metadata ${base}.json: HTTP ${metaRes.status}`);
  if (!dataRes.ok) throw new Error(`heightmap data ${base}.r16: HTTP ${dataRes.status}`);
  const meta = (await metaRes.json()) as HeightmapMeta;
  return decodeHeightmapFile(meta, new Uint8Array(await dataRes.arrayBuffer()));
}

export function validateMeta(meta: HeightmapMeta): void {
  if (meta.format !== HEIGHTMAP_FORMAT) throw new Error(`unknown heightmap format ${meta.format}`);
  if (meta.version !== HEIGHTMAP_VERSION) {
    throw new Error(`heightmap version ${meta.version}, engine reads ${HEIGHTMAP_VERSION}`);
  }
  const ints = Number.isInteger(meta.width) && Number.isInteger(meta.depth);
  if (!ints || meta.width < 2 || meta.depth < 2) throw new Error('heightmap size is invalid');
  if (!(meta.spacing > 0) || !(meta.heightScale > 0)) {
    throw new Error('heightmap spacing and height scale must be positive');
  }
  for (const v of [meta.heightOffset, meta.originX, meta.originZ]) {
    if (!Number.isFinite(v)) throw new Error('heightmap offsets must be finite');
  }
}

// --- baked maps ---------------------------------------------------------------------

/**
 * RG8 normal map, one texel per sample: R = nx, G = nz, each mapped from [-1, 1] to
 * [0, 255]; ny = sqrt(1 - nx^2 - nz^2) is always positive on a heightfield.
 */
export function bakeNormalsRG8(map: Heightmap): Uint8Array {
  const { width: w, depth: d, spacing: s } = map;
  const out = new Uint8Array(w * d * 2);
  for (let j = 0; j < d; j++) {
    for (let i = 0; i < w; i++) {
      const dx = map.at(i + 1, j) - map.at(i - 1, j);
      const dz = map.at(i, j + 1) - map.at(i, j - 1);
      // Edges use one-sided differences over a single spacing.
      const sx = (i === 0 || i === w - 1 ? 1 : 2) * s;
      const sz = (j === 0 || j === d - 1 ? 1 : 2) * s;
      const nx = -dx / sx;
      const nz = -dz / sz;
      const inv = 1 / Math.hypot(nx, 1, nz);
      const k = (j * w + i) * 2;
      out[k] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      out[k + 1] = Math.round((nz * inv * 0.5 + 0.5) * 255);
    }
  }
  return out;
}
