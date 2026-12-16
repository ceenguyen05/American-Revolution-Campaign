// common/fp_sleeve.mjs (art pass 2026-12-15, audit 1b): sleeve relief for the first-person arms.
// The cut sleeves were smooth tubes with a flat tint. Per sleeve vertex (bind pose), measured from the hem along the forearm: a turned cuff
// (a raised band 3.5 cm wide with a seam groove at its inner edge and a hem lip) and cloth folds (a ruck above the cuff and a wider set at the
// elbow) of 1.5 to 2.5 mm, then smooth normals rebuilt (welded by position so UV seams stay closed). Geometry only: no extra triangles and no
// extra texture, so the tier sizes do not move. Called by 77_fp_optimize.mjs on every garment primitive after the cut.

import { bindSpace, toStored } from './fp_space.mjs';

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** @returns {number} vertices moved */
export function sleeveDetail(prim, jointNodes, skin) {
  const posAcc = prim.getAttribute('POSITION');
  const norAcc = prim.getAttribute('NORMAL');
  const idxAcc = prim.getIndices();
  if (!posAcc || !norAcc || !idxAcc) return 0;
  const sides = {};
  for (const jn of jointNodes) {
    const m = /^(Left|Right)(ForeArm|Hand)$/.exec(jn.getName());
    if (m) (sides[m[1]] ??= {})[m[2]] = jn.getWorldTranslation();
  }
  const arms = Object.values(sides).filter((a) => a.ForeArm && a.Hand);
  if (arms.length === 0) return 0;
  const n = posAcc.getCount();
  const bs = bindSpace(posAcc, norAcc, skin);
  const Praw = posAcc.getArray();
  const Nraw = norAcc.getArray();
  const P = new Float64Array(n * 3); // metres
  const N = new Float64Array(n * 3); // unit
  for (let v = 0; v < n; v++) {
    const r = bs.real(Praw, v);
    P[v * 3] = r[0]; P[v * 3 + 1] = r[1]; P[v * 3 + 2] = r[2];
    const l = Math.hypot(Nraw[v * 3], Nraw[v * 3 + 1], Nraw[v * 3 + 2]) || 1;
    N[v * 3] = Nraw[v * 3] / l; N[v * 3 + 1] = Nraw[v * 3 + 1] / l; N[v * 3 + 2] = Nraw[v * 3 + 2] / l;
  }
  const D = new Float64Array(P);
  const Draw = Float64Array.from(Praw);
  const info = arms.map((a) => {
    const e = a.ForeArm, w = a.Hand;
    const ax = [w[0] - e[0], w[1] - e[1], w[2] - e[2]];
    const len = Math.hypot(...ax);
    const u = ax.map((x) => x / len);
    const ref = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const e1 = cross(u, ref);
    const l1 = Math.hypot(...e1);
    const x1 = e1.map((x) => x / l1);
    return { e, u, len, x1, y1: cross(u, x1), tEnd: -1e9 };
  });
  const assign = new Int8Array(n).fill(-1);
  const T = new Float32Array(n);
  for (let v = 0; v < n; v++) {
    let best = -1, bd = 0.14;
    for (let k = 0; k < info.length; k++) {
      const a = info[k];
      const d = [P[v * 3] - a.e[0], P[v * 3 + 1] - a.e[1], P[v * 3 + 2] - a.e[2]];
      const t = dot(d, a.u);
      const r = Math.hypot(d[0] - t * a.u[0], d[1] - t * a.u[1], d[2] - t * a.u[2]);
      if (t > -0.25 * a.len && t < 1.6 * a.len && r < bd) { bd = r; best = k; T[v] = t; }
    }
    assign[v] = best;
    if (best >= 0 && T[v] > info[best].tEnd) info[best].tEnd = T[v];
  }
  let moved = 0;
  for (let v = 0; v < n; v++) {
    const k = assign[v];
    if (k < 0) continue;
    const a = info[k];
    const sHem = a.tEnd - T[v]; // metres from the hem, along the forearm
    const sElb = T[v]; // metres from the elbow
    const d = [P[v * 3] - a.e[0], P[v * 3 + 1] - a.e[1], P[v * 3 + 2] - a.e[2]];
    const ang = Math.atan2(dot(d, a.y1), dot(d, a.x1));
    let h = 0;
    if (sHem < 0.05) {
      h += 0.0018 * smooth(-0.004, 0.006, sHem) * (1 - smooth(0.03, 0.038, sHem)); // the turned cuff
      h -= 0.0013 * Math.exp(-(((sHem - 0.039) / 0.0045) ** 2)); // the seam groove at its inner edge
      h += 0.0007 * Math.exp(-((sHem / 0.004) ** 2)); // hem lip
    }
    const ruck = smooth(0.045, 0.07, sHem) * (1 - smooth(0.13, 0.19, sHem));
    h += 0.0015 * ruck * Math.sin(2 * Math.PI * (sHem / 0.032 + 0.28 * Math.sin(3 * ang + 1.0)));
    const elbow = 1 - smooth(0.04, 0.17, sElb);
    h += 0.0025 * elbow * Math.sin(2 * Math.PI * (sElb / 0.06 + 0.22 * Math.sin(2 * ang + 0.5)));
    if (h === 0) continue;
    D[v * 3] += N[v * 3] * h;
    D[v * 3 + 1] += N[v * 3 + 1] * h;
    D[v * 3 + 2] += N[v * 3 + 2] * h;
    for (let c = 0; c < 3; c++) Draw[v * 3 + c] += N[v * 3 + c] * bs.rawDelta(h);
    moved++;
  }
  if (moved === 0) return 0;
  // normals rebuilt from the displaced surface, welded by position
  const I = idxAcc.getArray();
  const key = (v) => `${Math.round(D[v * 3] * 2e5)},${Math.round(D[v * 3 + 1] * 2e5)},${Math.round(D[v * 3 + 2] * 2e5)}`;
  const acc = new Map();
  for (let t = 0; t + 2 < I.length; t += 3) {
    const a0 = I[t], b0 = I[t + 1], c0 = I[t + 2];
    const fnrm = cross(
      [D[b0 * 3] - D[a0 * 3], D[b0 * 3 + 1] - D[a0 * 3 + 1], D[b0 * 3 + 2] - D[a0 * 3 + 2]],
      [D[c0 * 3] - D[a0 * 3], D[c0 * 3 + 1] - D[a0 * 3 + 1], D[c0 * 3 + 2] - D[a0 * 3 + 2]],
    );
    for (const v of [a0, b0, c0]) {
      const kk = key(v);
      const e = acc.get(kk) ?? [0, 0, 0];
      e[0] += fnrm[0]; e[1] += fnrm[1]; e[2] += fnrm[2];
      acc.set(kk, e);
    }
  }
  const NN = Float64Array.from(Nraw);
  for (let v = 0; v < n; v++) {
    if (assign[v] < 0) continue;
    const e = acc.get(key(v));
    if (!e) continue;
    const l = Math.hypot(...e);
    if (l < 1e-12) continue;
    const sgn = dot(e, [N[v * 3], N[v * 3 + 1], N[v * 3 + 2]]) < 0 ? -1 : 1; // keep the original facing
    NN[v * 3] = (sgn * e[0] * bs.normalScale) / l;
    NN[v * 3 + 1] = (sgn * e[1] * bs.normalScale) / l;
    NN[v * 3 + 2] = (sgn * e[2] * bs.normalScale) / l;
  }
  posAcc.setArray(toStored(Praw.constructor, Draw));
  norAcc.setArray(toStored(Nraw.constructor, NN));
  return moved;
}
