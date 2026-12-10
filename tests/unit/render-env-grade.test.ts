/**
 * E-22: the runtime colour grade is the maths of assets-src/pipelines/common/grade.mjs (which
 * bakes the shipped LUT strips). This holds the TypeScript port to the pipeline's own function
 * and checks the uniform wrapper.
 */
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { IDENTITY_GRADE, gradeColor, isIdentityGrade } from '../../src/render/grade-params';
import { makeGradeUniforms } from '../../src/render/grade';
import type { GradeParams } from '../../src/render/grade-params';

const NIGHT: GradeParams = {
  gain: [0.94, 0.97, 1.08],
  lift: [0.004, 0.006, 0.016],
  gamma: 1,
  saturation: 0.74,
  tint: [0.97, 0.98, 1.04],
  shadowTint: [-0.25, 0.1, 0.9],
  blackLift: 0.12,
};
const GOLDEN: GradeParams = {
  gain: [1.06, 0.99, 0.9],
  lift: [0.004, 0.004, 0.008],
  gamma: 1.1,
  saturation: 0.92,
  tint: [1.06, 1, 0.9],
  shadowTint: [-0.1, 0.2, 0.8],
  blackLift: 0.07,
};

const REFERENCE = resolve(import.meta.dirname, '../../assets-src/pipelines/common/grade.mjs');

describe('gradeColor', () => {
  it('is the identity for the identity grade', () => {
    for (const c of [
      [0, 0, 0],
      [1, 1, 1],
      [0.2, 0.5, 0.8],
    ] as const) {
      const out = gradeColor(IDENTITY_GRADE, c);
      for (let i = 0; i < 3; i++) expect(out[i]).toBeCloseTo(c[i]!, 6);
    }
    expect(isIdentityGrade(IDENTITY_GRADE)).toBe(true);
    expect(isIdentityGrade(null)).toBe(true);
    expect(isIdentityGrade(NIGHT)).toBe(false);
  });

  it('stays inside 0..1 and lifts black by blackLift * 0.15', () => {
    const black = gradeColor({ ...IDENTITY_GRADE, blackLift: 0.2 }, [0, 0, 0]);
    expect(black[0]).toBeCloseTo(0.03);
    for (const g of [NIGHT, GOLDEN]) {
      for (const c of [
        [0, 0, 0],
        [1, 1, 1],
        [1, 0, 0],
        [0.3, 0.9, 0.1],
      ] as const) {
        for (const v of gradeColor(g, c)) {
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it.skipIf(!existsSync(REFERENCE))(
    'matches the pipeline reference (grade.mjs) on a colour cube',
    async () => {
      const ref = (await import(/* @vite-ignore */ pathToFileURL(REFERENCE).href)) as {
        gradePixel(g: GradeParams, rgb: number[]): number[];
      };
      let worst = 0;
      for (const g of [NIGHT, GOLDEN]) {
        for (let r = 0; r <= 1; r += 0.125) {
          for (let gg = 0; gg <= 1; gg += 0.125) {
            for (let b = 0; b <= 1; b += 0.25) {
              const want = ref.gradePixel(g, [r, gg, b]);
              const got = gradeColor(g, [r, gg, b]);
              for (let i = 0; i < 3; i++) worst = Math.max(worst, Math.abs(want[i]! - got[i]!));
            }
          }
        }
      }
      expect(worst).toBeLessThan(1e-9);
    },
  );
});

describe('grade uniforms', () => {
  it('switch on for a real grade and off for none or the identity', () => {
    const u = makeGradeUniforms();
    expect(u.on.value).toBe(0);
    u.set(NIGHT);
    expect(u.on.value).toBe(1);
    u.set(null);
    expect(u.on.value).toBe(0);
    u.set(IDENTITY_GRADE);
    expect(u.on.value).toBe(0);
  });
});
