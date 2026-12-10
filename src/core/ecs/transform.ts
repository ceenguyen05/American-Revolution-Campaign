/**
 * Transform and its previous-step copy. The sim writes Transform each fixed step; the
 * renderer draws the blend of PrevTransform and Transform at the loop's `alpha`, so motion
 * stays smooth at any frame rate and during the choice freeze.
 */
import { defineComponent, entitiesWith, type EngineWorld, type Eid } from './world';

const TRANSFORM_SCHEMA = {
  x: 'f32',
  y: 'f32',
  z: 'f32',
  qx: 'f32',
  qy: 'f32',
  qz: 'f32',
  qw: 'f32',
} as const;

export const Transform = defineComponent('Transform', TRANSFORM_SCHEMA);
export const PrevTransform = defineComponent('PrevTransform', TRANSFORM_SCHEMA);

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}
export interface QuatLike {
  x: number;
  y: number;
  z: number;
  w: number;
}

/** Sets both current and previous transform, so a newly placed entity doesn't streak. */
export function placeAt(
  eid: Eid,
  x: number,
  y: number,
  z: number,
  q: QuatLike = { x: 0, y: 0, z: 0, w: 1 },
): void {
  for (const t of [Transform, PrevTransform]) {
    t.x[eid] = x;
    t.y[eid] = y;
    t.z[eid] = z;
    t.qx[eid] = q.x;
    t.qy[eid] = q.y;
    t.qz[eid] = q.z;
    t.qw[eid] = q.w;
  }
}

/** First system of every fixed step: remember where things were. */
export function storePreviousTransforms(world: EngineWorld): void {
  const eids = entitiesWith(world, [Transform, PrevTransform]);
  for (let i = 0; i < eids.length; i++) {
    const e = eids[i] as Eid;
    PrevTransform.x[e] = Transform.x[e] ?? 0;
    PrevTransform.y[e] = Transform.y[e] ?? 0;
    PrevTransform.z[e] = Transform.z[e] ?? 0;
    PrevTransform.qx[e] = Transform.qx[e] ?? 0;
    PrevTransform.qy[e] = Transform.qy[e] ?? 0;
    PrevTransform.qz[e] = Transform.qz[e] ?? 0;
    PrevTransform.qw[e] = Transform.qw[e] ?? 1;
  }
}

export function interpolatePosition(eid: Eid, alpha: number, out: Vec3Like): Vec3Like {
  const p = PrevTransform;
  const c = Transform;
  out.x = lerp(p.x[eid] ?? 0, c.x[eid] ?? 0, alpha);
  out.y = lerp(p.y[eid] ?? 0, c.y[eid] ?? 0, alpha);
  out.z = lerp(p.z[eid] ?? 0, c.z[eid] ?? 0, alpha);
  return out;
}

/** Normalised lerp along the shorter arc; close enough to slerp for one 1/60 s step. */
export function interpolateRotation(eid: Eid, alpha: number, out: QuatLike): QuatLike {
  const p = PrevTransform;
  const c = Transform;
  let cx = c.qx[eid] ?? 0;
  let cy = c.qy[eid] ?? 0;
  let cz = c.qz[eid] ?? 0;
  let cw = c.qw[eid] ?? 1;
  const px = p.qx[eid] ?? 0;
  const py = p.qy[eid] ?? 0;
  const pz = p.qz[eid] ?? 0;
  const pw = p.qw[eid] ?? 1;
  if (px * cx + py * cy + pz * cz + pw * cw < 0) {
    cx = -cx;
    cy = -cy;
    cz = -cz;
    cw = -cw;
  }
  const x = lerp(px, cx, alpha);
  const y = lerp(py, cy, alpha);
  const z = lerp(pz, cz, alpha);
  const w = lerp(pw, cw, alpha);
  const len = Math.hypot(x, y, z, w) || 1;
  out.x = x / len;
  out.y = y / len;
  out.z = z / len;
  out.w = w / len;
  return out;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
