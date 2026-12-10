/**
 * Colour grade (ART-12). Display-referred sRGB in and out, so it sits after tone mapping:
 *
 *   c = clamp(c * gain * tint + lift * (1 - c))       per channel
 *   c = c ^ (1 / gamma)
 *   c = luma + (c - luma) * saturation                (luma 0.2126 / 0.7152 / 0.0722)
 *   c = c + shadowTint * 0.03 * (1 - min(1, 3 * luma))
 *   floor = blackLift * 0.15;  c = floor + c * (1 - floor)
 *
 * This is the maths of `assets-src/pipelines/common/grade.mjs`, which bakes the shipped LUT
 * strips; tests/unit/render-env-grade.test.ts holds the two together. The runtime evaluates the
 * numbers directly (about twenty ALU ops a pixel, no texture, nothing to load or blend between
 * moods) and moods blend by lerping the numbers.
 */
export type Rgb = readonly [number, number, number];

/** The colour grade numbers (specs/env/skies.json; `common/grade.mjs` is the reference maths). */
export interface GradeParams {
  gain: Rgb;
  lift: Rgb;
  gamma: number;
  saturation: number;
  tint: Rgb;
  shadowTint: Rgb;
  blackLift: number;
}

export const IDENTITY_GRADE: GradeParams = {
  gain: [1, 1, 1],
  lift: [0, 0, 0],
  gamma: 1,
  saturation: 1,
  tint: [1, 1, 1],
  shadowTint: [0, 0, 0],
  blackLift: 0,
};

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** CPU reference of the grade for one display-referred colour. */
export function gradeColor(g: GradeParams, rgb: Rgb): [number, number, number] {
  const c = [0, 1, 2].map((i) =>
    clamp01(rgb[i]! * g.gain[i]! * g.tint[i]! + g.lift[i]! * (1 - rgb[i]!)),
  );
  const inv = 1 / g.gamma;
  const p = c.map((v) => Math.pow(v, inv));
  const l = 0.2126 * p[0]! + 0.7152 * p[1]! + 0.0722 * p[2]!;
  const sh = 1 - Math.min(1, l * 3);
  const floor = g.blackLift * 0.15;
  const out = [0, 1, 2].map((i) => {
    const s = l + (p[i]! - l) * g.saturation;
    const t = s + g.shadowTint[i]! * 0.03 * sh;
    return clamp01(floor + t * (1 - floor));
  });
  return [out[0]!, out[1]!, out[2]!];
}

/** True when the grade changes nothing (the pass is skipped by a uniform branch). */
export function isIdentityGrade(g: GradeParams | null): boolean {
  if (!g) return true;
  const same = (a: Rgb, b: Rgb): boolean => a.every((v, i) => Math.abs(v - b[i]!) < 1e-4);
  const id = IDENTITY_GRADE;
  return (
    same(g.gain, id.gain) &&
    same(g.lift, id.lift) &&
    same(g.tint, id.tint) &&
    same(g.shadowTint, id.shadowTint) &&
    Math.abs(g.gamma - 1) < 1e-4 &&
    Math.abs(g.saturation - 1) < 1e-4 &&
    Math.abs(g.blackLift) < 1e-4
  );
}
