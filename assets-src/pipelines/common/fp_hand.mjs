// common/fp_hand.mjs (art pass 2026-12-15, audit 1b follow-up): hand detail for the first-person arms.
// The hero body's hands are smooth sausage fingers. Per finger vertex (bind pose, dominant weight on LeftHandIndex1..3 etc.), measured along
// the finger from its three joints: a knuckle bump over the base joint, fine skin creases at the two inner joints (palmar groove, dorsal
// wrinkle), and a thin nail plate on the dorsal side of the last segment, built as a separate primitive (flat nail colour, 0.4 mm above the
// skin) so it reads against the skin map without a new texture. Displacements are 0.5 to 1.4 mm; normals are rebuilt welded by position.
// The relaxed and gripping poses of the fingers come from the drill clips (curl per finger in 31_drill_anim.py); this adds the form.

import { bindSpace, toStored } from './fp_space.mjs';

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const FINGERS = ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb'];

/**
 * @param {object} doc gltf-transform document
 * @param {object} prim the skin (body) primitive
 * @param {object[]} jointNodes skin joints in JOINTS_0 order
 * @param {{nailColour?: number[]}} [opt]
 * @returns {{moved:number, nailTris:number}}
 */
export function handDetail(doc, prim, jointNodes, skin, opt = {}) {
  const posAcc = prim.getAttribute('POSITION');
  const norAcc = prim.getAttribute('NORMAL');
  const jAcc = prim.getAttribute('JOINTS_0');
  const wAcc = prim.getAttribute('WEIGHTS_0');
  const idxAcc = prim.getIndices();
  if (!posAcc || !norAcc || !jAcc || !wAcc || !idxAcc) return { moved: 0, nailTris: 0 };
  const byName = new Map(jointNodes.map((j, i) => [j.getName(), i]));
  const jpos = (nm) => jointNodes[byName.get(nm)]?.getWorldTranslation();

  // finger frames per side
  const frames = {}; // jointIndex -> frame
  for (const side of ['Left', 'Right']) {
    const outward = [side === 'Left' ? 1 : -1, 0, 0];
    for (const f of FINGERS) {
      const J = [1, 2, 3].map((i) => jpos(`${side}Hand${f}${i}`));
      if (J.some((p) => !p)) continue;
      const a = norm(sub(J[2], J[0]));
      const hint = f === 'Thumb' ? norm([outward[0] * 0.6, 0.8, 0.1]) : outward;
      const d = norm(sub(hint, a.map((x) => x * dot(hint, a))));
      const s = norm(cross(a, d));
      const t = J.map((p) => dot(sub(p, J[0]), a));
      const tipT = t[2] + (t[2] - t[1]) * 0.95;
      const fr = { side, f, J, a, d, s, t, tipT };
      for (let i = 1; i <= 3; i++) frames[byName.get(`${side}Hand${f}${i}`)] = fr;
    }
  }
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
  const JA = jAcc.getArray();
  const WA = wAcc.getArray();
  const wMax = wAcc.getNormalized() ? (WA instanceof Uint8Array ? 255 : WA instanceof Uint16Array ? 65535 : 1) : 1;
  const fOf = new Array(n).fill(null);
  for (let v = 0; v < n; v++) {
    let best = 0, bw = -1;
    for (let k = 0; k < 4; k++) if (WA[v * 4 + k] / wMax > bw) { bw = WA[v * 4 + k] / wMax; best = k; }
    const fr = frames[JA[v * 4 + best]];
    if (fr && bw > 0.45) fOf[v] = fr;
  }
  // welded vertex normals of the source surface (a displacement along them keeps UV-seam duplicates together)
  const I = idxAcc.getArray();
  const key = (X, v) => `${Math.round(X[v * 3] * 2e5)},${Math.round(X[v * 3 + 1] * 2e5)},${Math.round(X[v * 3 + 2] * 2e5)}`;
  const weld = (X) => {
    const acc = new Map();
    for (let t = 0; t + 2 < I.length; t += 3) {
      const [a, b, c] = [I[t], I[t + 1], I[t + 2]];
      const fn = cross(
        [X[b * 3] - X[a * 3], X[b * 3 + 1] - X[a * 3 + 1], X[b * 3 + 2] - X[a * 3 + 2]],
        [X[c * 3] - X[a * 3], X[c * 3 + 1] - X[a * 3 + 1], X[c * 3 + 2] - X[a * 3 + 2]],
      );
      for (const v of [a, b, c]) {
        const k = key(X, v);
        const e = acc.get(k) ?? [0, 0, 0];
        e[0] += fn[0]; e[1] += fn[1]; e[2] += fn[2];
        acc.set(k, e);
      }
    }
    return acc;
  };
  const w0 = weld(P);
  const nrm = (v) => {
    const e = w0.get(key(P, v));
    const own = [N[v * 3], N[v * 3 + 1], N[v * 3 + 2]];
    if (!e) return own;
    const u = norm(e);
    return dot(u, own) < 0 ? [-u[0], -u[1], -u[2]] : u;
  };
  const D = new Float64Array(P);
  const Draw = Float64Array.from(Praw);
  const nailOK = new Uint8Array(n);
  let moved = 0;
  for (let v = 0; v < n; v++) {
    const fr = fOf[v];
    if (!fr) continue;
    const p = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
    const nv = nrm(v);
    const t = dot(sub(p, fr.J[0]), fr.a);
    const lat = dot(sub(p, fr.J[0]), fr.s);
    const nd = dot(nv, fr.d);
    const dors = smooth(0.15, 0.7, nd);
    const palm = smooth(0.1, 0.6, -nd);
    const g = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
    let h = 0;
    h += 0.0013 * g(t, fr.t[0] - 0.003, 0.008) * dors; // knuckle
    for (const j of [1, 2]) {
      h -= 0.0008 * g(t, fr.t[j], 0.0028) * palm; // palmar crease
      h += 0.0005 * g(t, fr.t[j], 0.004) * dors * (j === 1 ? 1 : 0.7); // dorsal wrinkle over the joint
      h -= 0.0004 * g(t, fr.t[j], 0.0025) * (1 - palm) * (1 - dors); // faint crease at the sides
    }
    h += 0.0007 * smooth(fr.t[2] - 0.004, fr.t[2] + 0.004, t) * (1 - smooth(fr.tipT - 0.005, fr.tipT + 0.001, t)) * palm; // fingertip pad
    if (h !== 0) {
      D[v * 3] += nv[0] * h; D[v * 3 + 1] += nv[1] * h; D[v * 3 + 2] += nv[2] * h;
      for (let c = 0; c < 3; c++) Draw[v * 3 + c] += nv[c] * bs.rawDelta(h);
      moved++;
    }
    // nail candidates: the dorsal face of the last segment, narrower than the finger
    const nailT0 = fr.t[2] + 0.30 * (fr.tipT - fr.t[2]);
    const nailT1 = fr.tipT - 0.02 * (fr.tipT - fr.t[2]);
    const half = fr.f === 'Thumb' ? 0.0062 : 0.0048;
    if (t > nailT0 && t < nailT1 && nd > 0.45 && Math.abs(lat) < half) nailOK[v] = 1;
  }
  // rebuild normals of the displaced surface
  const w1 = weld(D);
  const NN = Float64Array.from(Nraw); // stored representation
  const NNu = new Float64Array(N); // unit
  for (let v = 0; v < n; v++) {
    if (!fOf[v]) continue;
    const e = w1.get(key(D, v));
    if (!e) continue;
    const u = norm(e);
    const own = [N[v * 3], N[v * 3 + 1], N[v * 3 + 2]];
    const sg = dot(u, own) < 0 ? -1 : 1;
    NNu[v * 3] = sg * u[0]; NNu[v * 3 + 1] = sg * u[1]; NNu[v * 3 + 2] = sg * u[2];
    NN[v * 3] = NNu[v * 3] * bs.normalScale; NN[v * 3 + 1] = NNu[v * 3 + 1] * bs.normalScale; NN[v * 3 + 2] = NNu[v * 3 + 2] * bs.normalScale;
  }
  // the nail plates: triangles whose three vertices are nail candidates, copied 0.4 mm out
  const tris = [];
  for (let t = 0; t + 2 < I.length; t += 3) if (nailOK[I[t]] && nailOK[I[t + 1]] && nailOK[I[t + 2]]) tris.push(I[t], I[t + 1], I[t + 2]);
  posAcc.setArray(toStored(Praw.constructor, Draw));
  norAcc.setArray(toStored(Nraw.constructor, NN));
  if (tris.length === 0) return { moved, nailTris: 0 };
  const remap = new Map();
  const src = [];
  for (const v of tris) if (!remap.has(v)) { remap.set(v, src.length); src.push(v); }
  const buffer = posAcc.getBuffer();
  const mk = (attrName, comps) => {
    const acc = prim.getAttribute(attrName);
    if (!acc) return null;
    const A = acc.getArray();
    const out = new (A.constructor)(src.length * comps);
    for (let i = 0; i < src.length; i++) for (let c = 0; c < comps; c++) out[i * comps + c] = A[src[i] * comps + c];
    return { acc, out };
  };
  const mesh = prim.listParents().find((p) => p.propertyType === 'Mesh');
  const np = doc.createPrimitive().setMode(4);
  for (const [name, comps] of [['POSITION', 3], ['NORMAL', 3], ['TEXCOORD_0', 2], ['JOINTS_0', 4], ['WEIGHTS_0', 4]]) {
    const r = mk(name, comps);
    if (!r) continue;
    if (name === 'POSITION') for (let i = 0; i < src.length; i++) for (let c = 0; c < 3; c++) r.out[i * 3 + c] = Math.max(-32768, Math.min(32767, Math.round(Draw[src[i] * 3 + c] + NNu[src[i] * 3 + c] * bs.rawDelta(0.0004))));
    const a = doc.createAccessor().setType(r.acc.getType()).setArray(r.out).setNormalized(r.acc.getNormalized()).setBuffer(buffer);
    np.setAttribute(name, a);
  }
  const idx = new Uint32Array(tris.map((v) => remap.get(v)));
  np.setIndices(doc.createAccessor().setType('SCALAR').setArray(idx).setBuffer(buffer));
  const mat = doc.createMaterial('fp_nail')
    .setBaseColorFactor(opt.nailColour ?? [0.74, 0.46, 0.42, 1])
    .setRoughnessFactor(0.32)
    .setMetallicFactor(0);
  np.setMaterial(mat);
  if (mesh) mesh.addPrimitive(np);
  return { moved, nailTris: tris.length / 3 };
}
