/**
 * Grass layout math (E-12c), three-free so it can be tested and mirrored in the shader.
 *
 * The grass is one instanced draw of `count` blades. Blade `i` owns a fixed lattice node;
 * every frame the shader slides that node by whole multiples of the window size so it lands
 * in the square window centred on the camera. Nothing is uploaded per frame but the camera
 * position, and a blade keeps the same look (jitter, yaw, height, tint) because those come
 * from a hash of the *world cell* it sits in, not from its instance index.
 *
 * The shader (grass.ts) and these functions follow the same formulas; `pcgHash` is the
 * same PCG hash three's TSL `hash()` uses, bit for bit.
 */

export interface GrassLayout {
  /** Blades per lattice row. */
  readonly cols: number;
  /** Blade nodes in the lattice (cols squared, at least the requested count). */
  readonly count: number;
  /** Lattice spacing, metres. */
  readonly cell: number;
  /** Window side, metres (cols * cell = twice the radius). */
  readonly size: number;
  /** Radius the grass is drawn to, metres. */
  readonly radius: number;
}

/** Lattice for about `count` blades inside a window of half-width `radius`. */
export function grassLayout(count: number, radius: number): GrassLayout {
  const cols = Math.max(1, Math.ceil(Math.sqrt(Math.max(1, count))));
  const size = 2 * Math.max(0.5, radius);
  return { cols, count: cols * cols, cell: size / cols, size, radius: size / 2 };
}

/**
 * Where lattice coordinate `lattice` (any real) lands in the window `[centre - size / 2,
 * centre + size / 2)`: the lattice node shifted by whole windows.
 */
export function wrapToWindow(lattice: number, centre: number, size: number): number {
  const lo = centre - size / 2;
  return lattice + size * Math.ceil((lo - lattice) / size);
}

/** PCG hash of a uint, in [0, 1): the same function as three's TSL `hash()`. */
export function pcgHash(seed: number): number {
  const state = (Math.imul(seed >>> 0, 747796405) + 2891336453) >>> 0;
  const word = Math.imul((state >>> ((state >>> 28) + 4)) ^ state, 277803737) >>> 0;
  const result = ((word >>> 22) ^ word) >>> 0;
  return result / 4294967296;
}

/** Seed of a world cell: both indices offset into the positive 16-bit range. */
export function cellSeed(cellX: number, cellZ: number): number {
  return (((cellX + 32768) & 0xffff) * 65536 + ((cellZ + 32768) & 0xffff)) >>> 0;
}

/** XOR salts that turn one cell seed into independent hashes (the shader uses the same). */
export const HASH_SALTS = [0x9e3779b9, 0x85ebca6b, 0xc2b2ae35, 0x27d4eb2f] as const;

export interface Blade {
  /** World position of the blade root (XZ). */
  readonly x: number;
  readonly z: number;
  /** World cell it sits in (what the hashes are taken from). */
  readonly cellX: number;
  readonly cellZ: number;
  /** Hashes in [0, 1): jitter X, jitter Z, thinning, yaw, then height and tint. */
  readonly h1: number;
  readonly h2: number;
  readonly h3: number;
  readonly h4: number;
  readonly h5: number;
}

/** Blade `index` for a camera at (camX, camZ): the CPU twin of the vertex shader's placement. */
export function bladeAt(layout: GrassLayout, index: number, camX: number, camZ: number): Blade {
  const ix = index % layout.cols;
  const iz = Math.floor(index / layout.cols);
  const lx = (ix + 0.5) * layout.cell;
  const lz = (iz + 0.5) * layout.cell;
  const wx = wrapToWindow(lx, camX, layout.size);
  const wz = wrapToWindow(lz, camZ, layout.size);
  const cellX = Math.floor(wx / layout.cell);
  const cellZ = Math.floor(wz / layout.cell);
  const seed = cellSeed(cellX, cellZ);
  const h1 = pcgHash(seed);
  const h2 = pcgHash((seed ^ HASH_SALTS[0]) >>> 0);
  const h3 = pcgHash((seed ^ HASH_SALTS[1]) >>> 0);
  const h4 = pcgHash((seed ^ HASH_SALTS[2]) >>> 0);
  const h5 = pcgHash((seed ^ HASH_SALTS[3]) >>> 0);
  return {
    x: wx + (h1 - 0.5) * layout.cell,
    z: wz + (h2 - 0.5) * layout.cell,
    cellX,
    cellZ,
    h1,
    h2,
    h3,
    h4,
    h5,
  };
}

/**
 * Share of blades kept at distance `d` for a density setting 0..1: full to half the radius,
 * then thinning to nothing at the radius (a blade is kept when its hash is below this).
 */
export function keepFraction(d: number, radius: number, density: number): number {
  const a = 0.5 * radius;
  const t = Math.min(1, Math.max(0, (d - a) / (radius - a)));
  const smooth = t * t * (3 - 2 * t);
  return Math.max(0, Math.min(1, density)) * (1 - smooth);
}

/**
 * Cosine of the half-angle outside which a blade cannot be on screen: the horizontal half
 * field of view plus a margin, for a vertical `fovDeg` and `aspect`. Blades farther than
 * `CULL_NEAR` metres whose direction from the camera is outside it collapse in the shader.
 */
export function viewCullCos(fovDeg: number, aspect: number, marginDeg = 14): number {
  const halfV = (fovDeg * Math.PI) / 360;
  const halfH = Math.atan(Math.tan(halfV) * aspect);
  const half = Math.min(Math.PI, halfH + (marginDeg * Math.PI) / 180);
  return Math.cos(half);
}

/** Inside this distance (metres) blades are never view-culled (the camera can turn quickly). */
export const CULL_NEAR = 4;

/** Triangles and vertices of one blade with `segments` bands (the tip is a single vertex). */
export function bladeCounts(segments: number): { vertices: number; triangles: number } {
  const s = Math.max(1, Math.floor(segments));
  return { vertices: 2 * s + 1, triangles: 2 * (s - 1) + 1 };
}

/** Wind sway of a blade at world (x, z), time t seconds: a vector (metres at the tip). */
export function windSway(
  x: number,
  z: number,
  t: number,
  strength: number,
): { x: number; z: number } {
  const gust = 0.6 + 0.4 * Math.sin(t * 0.37 + x * 0.021 - z * 0.017);
  return {
    x: Math.sin(t * 1.7 + x * 0.35 + z * 0.21) * strength * gust,
    z: Math.sin(t * 1.3 + z * 0.4 - x * 0.17) * strength * gust * 0.6,
  };
}
