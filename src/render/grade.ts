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
import { Fn, If, clamp, dot, float, min, mix, pow, uniform, vec3, vec4 } from 'three/tsl';
import { Vector3, type Node } from 'three/webgpu';
import { IDENTITY_GRADE, isIdentityGrade, type GradeParams } from './grade-params';

/** Uniforms the grade node reads; `set` writes a `GradeParams` (or the identity) into them. */
export interface GradeUniforms {
  readonly on: { value: number; greaterThan(v: number): Node<'bool'> };
  set(g: GradeParams | null): void;
  /** The graded colour of a display-referred rgb node (vec3 in, vec3 out). */
  apply(rgb: Node<'vec3'>): Node<'vec3'>;
}

export function makeGradeUniforms(): GradeUniforms {
  const on = uniform(0);
  const gain = uniform(new Vector3(1, 1, 1));
  const lift = uniform(new Vector3(0, 0, 0));
  const tint = uniform(new Vector3(1, 1, 1));
  const shadow = uniform(new Vector3(0, 0, 0));
  const invGamma = uniform(1);
  const sat = uniform(1);
  const floorU = uniform(0);

  const apply = (rgb: Node<'vec3'>): Node<'vec3'> => {
    const c1 = clamp(
      rgb
        .mul(gain)
        .mul(tint)
        .add(lift.mul(float(1).sub(rgb))),
      0,
      1,
    );
    const c2 = pow(c1, vec3(invGamma));
    const l = dot(c2, vec3(0.2126, 0.7152, 0.0722));
    const c3 = mix(vec3(l), c2, sat);
    const sh = float(1).sub(min(float(1), l.mul(3)));
    const c4 = c3.add(shadow.mul(0.03).mul(sh));
    return clamp(c4.mul(float(1).sub(floorU)).add(floorU), 0, 1);
  };

  return {
    on,
    apply,
    set(g) {
      const params = g ?? IDENTITY_GRADE;
      on.value = isIdentityGrade(g) ? 0 : 1;
      gain.value.set(...params.gain);
      lift.value.set(...params.lift);
      tint.value.set(...params.tint);
      shadow.value.set(...params.shadowTint);
      invGamma.value = 1 / Math.max(0.05, params.gamma);
      sat.value = params.saturation;
      floorU.value = params.blackLift * 0.15;
    },
  };
}

/**
 * Wraps a display-referred colour node (vec4) in the grade, behind the `on` uniform branch.
 * Used by the post pipeline between tone mapping and the condition pass.
 */
export function gradePass(ldr: Node<'vec4'>, u: GradeUniforms): Node<'vec4'> {
  return Fn(() => {
    const c = ldr.toVar();
    If(u.on.greaterThan(0.5), () => {
      c.assign(vec4(u.apply(c.rgb), c.a));
    });
    return c;
  })() as Node<'vec4'>;
}
