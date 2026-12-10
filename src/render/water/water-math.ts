/**
 * Water surface math (E-12c), three-free. The shader (water.ts) builds its normals from the
 * same wave table, so a boat or a wading player can ask the CPU for the surface height and
 * get what the eye sees.
 *
 * The surface is a sum of a few directional sine waves ("Gerstner-lite": no horizontal
 * displacement, normals from the analytic slope). Four waves are enough at 1 to 3 m
 * wavelength to read as river or harbour chop without a texture fetch.
 */

export interface Wave {
  /** Unit direction of travel on the XZ plane. */
  readonly dx: number;
  readonly dz: number;
  /** Wavelength, metres. */
  readonly length: number;
  /** Height amplitude, metres (before the water's own scale). */
  readonly amp: number;
  /** Phase speed, m/s. */
  readonly speed: number;
}

const unit = (deg: number): [number, number] => [
  Math.cos((deg * Math.PI) / 180),
  Math.sin((deg * Math.PI) / 180),
];

/** The wave table. Directions fan out over about 70 degrees so crests cross and break up. */
export const WAVES: readonly Wave[] = [
  { length: 5.3, amp: 0.035, speed: 1.1, deg: 10 },
  { length: 2.9, amp: 0.022, speed: 0.9, deg: 55 },
  { length: 1.7, amp: 0.012, speed: 0.7, deg: -35 },
  { length: 0.9, amp: 0.006, speed: 0.55, deg: 80 },
].map(({ deg, ...w }) => {
  const [dx, dz] = unit(deg);
  return { dx, dz, ...w };
});

/** Surface offset from the water level at (x, z), time t seconds, with a height `scale`. */
export function waveHeight(x: number, z: number, t: number, scale = 1): number {
  let h = 0;
  for (const w of WAVES) {
    const k = (2 * Math.PI) / w.length;
    h += w.amp * Math.sin(k * (w.dx * x + w.dz * z) - k * w.speed * t);
  }
  return h * scale;
}

/** Surface slope (dh/dx, dh/dz) at (x, z), time t seconds. */
export function waveSlope(
  x: number,
  z: number,
  t: number,
  scale = 1,
): { dhdx: number; dhdz: number } {
  let sx = 0;
  let sz = 0;
  for (const w of WAVES) {
    const k = (2 * Math.PI) / w.length;
    const c = w.amp * k * Math.cos(k * (w.dx * x + w.dz * z) - k * w.speed * t);
    sx += c * w.dx;
    sz += c * w.dz;
  }
  return { dhdx: sx * scale, dhdz: sz * scale };
}

/** Schlick Fresnel: reflectance at view angle cosine `cosTheta`, `f0` at normal incidence. */
export function fresnelSchlick(cosTheta: number, f0 = 0.02): number {
  const c = Math.min(1, Math.max(0, 1 - cosTheta));
  return f0 + (1 - f0) * c * c * c * c * c;
}

/** Share of light that survives `depth` metres of water with absorption `k` (Beer-Lambert). */
export function transmittance(depth: number, k: number): number {
  return Math.exp(-Math.max(0, depth) * k);
}

/** Alpha at the shore: 0 where the water is dry, 1 from `edge` metres deep. */
export function shoreAlpha(depth: number, edge = 0.18): number {
  const t = Math.min(1, Math.max(0, depth / edge));
  return t * t * (3 - 2 * t);
}

/** Foam band: 1 on the waterline fading to 0 at `width` metres deep (before the noise). */
export function foamBand(depth: number, width = 0.3): number {
  return 1 - shoreAlpha(depth, width);
}

/** Normals fade to flat by this distance (metres): far chop only aliases and shimmers. */
export const NORMAL_FADE_START = 40;
export const NORMAL_FADE_END = 220;

/** Weight of the wave normal at camera distance `d` (1 near, 0 far). */
export function normalWeight(d: number): number {
  const t = Math.min(
    1,
    Math.max(0, (d - NORMAL_FADE_START) / (NORMAL_FADE_END - NORMAL_FADE_START)),
  );
  return 1 - t * t * (3 - 2 * t);
}
