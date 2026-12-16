// common/lodreduce.mjs (ART-33): fewer draw calls on the far levels of the building kits.
//   LOD1: three materials at most: the wall host (the wall material with the most vertices; every other wall-ish
//         material is folded into it and recoloured with a per-vertex COLOR_0 multiplier), the window and the door.
//   LOD2: one material, `env_lodflat` (white, untextured), the colour of every part in COLOR_0.
// LOD0 is not touched. COLOR_0 is linear and multiplies the host texture, so a folded material lands on about its own mean
// colour (the host's mean is the divisor; a brighter target than the host clamps at the host colour). Means of the natural
// textures come from specs/env/lod_colours.json (hand-set sRGB estimates, G); painted (neutral) materials use their paint.
// BT-L40-01: the colour a folded material is written with is the LOD0 average of that material as it was just built (its
// base-colour factor times the mean of its texture), not a table estimate. When a folded material is brighter than the host
// texture allows (a snow or limewashed roof on a dark stone wall: COLOR_0 cannot go above 1), the LOD1 host is a flat white
// material and every surface carries its own LOD0 average in COLOR_0, so roofs and chimneys keep their LOD0 colour.
// Called by 74_env2_optimize.mjs after the materials are set and before the budget count.
import { hexToLinear } from './env_glb.mjs';

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const isWindow = (n) => /^env_window/.test(n);
const isDoor = (n) => /door/.test(n);
const isLamp = (n) => /^env_flat_(glow|lamp)/.test(n);

export function lodReduce(doc, root, ctx) {
  const { lib, flat, colours } = ctx;
  const report = {};
  const meanLinear = (matName) => {
    const m = /^env_([a-z_0-9]+?)(?:__([a-z_0-9]+))?$/.exec(matName);
    const [, tex, paint] = m ?? [];
    if (tex && flat[tex]) return flat[tex].base.slice(0, 3);
    const L = tex ? lib.materials[tex] : null;
    const hex = paint ? lib.paints[paint] : L?.defaultTint ? lib.paints[L.defaultTint] : null;
    if (hex) return hexToLinear(hex);
    if (tex && colours[tex]) return hexToLinear(colours[tex]);
    return [0.18, 0.18, 0.18];
  };
  // the mean colour of a material's texture alone (no factor): a natural texture's mean from the table, a neutral one grey
  const textureMean = (matName) => {
    const m = /^env_([a-z_0-9]+?)(?:__([a-z_0-9]+))?$/.exec(matName);
    const tex = m?.[1];
    const L = tex ? lib.materials[tex] : null;
    if (L && L.mode === 'neutral') return [L.meanAlbedoLinear, L.meanAlbedoLinear, L.meanAlbedoLinear];
    if (tex && colours[tex]) return hexToLinear(colours[tex]);
    return [0.18, 0.18, 0.18];
  };
  // the LOD0 average colour of a built material: factor x texture mean (a material without a base texture is its factor)
  const lod0Mean = (mat) => {
    const f = mat.getBaseColorFactor();
    const tm = mat.getBaseColorTexture() ? textureMean(mat.getName()) : [1, 1, 1];
    return [f[0] * tm[0], f[1] * tm[1], f[2] * tm[2]];
  };
  const nodeOf = (lod) => root.listNodes().find((n) => n.getMesh() && new RegExp(`_LOD${lod}$`).test(n.getName()));
  const flatMat = (() => { let m = null; return () => (m ??= doc.createMaterial('env_lodflat').setBaseColorFactor([1, 1, 1, 1]).setMetallicFactor(0).setRoughnessFactor(1).setDoubleSided(false).setAlphaMode('OPAQUE')); })();

  const merge = (mesh, groups) => {
    // groups: Map<Material, [{prim, color: [r,g,b] | null}]> -> one primitive per material
    for (const p of mesh.listPrimitives()) mesh.removePrimitive(p);
    for (const [mat, items] of groups) {
      const useUv = items.every((it) => it.uv) && mat.getBaseColorTexture();
      const useColor = items.some((it) => it.color);
      let nv = 0, ni = 0;
      for (const it of items) { nv += it.pos.getCount(); ni += it.idx.getCount(); }
      const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = useUv ? new Float32Array(nv * 2) : null, C = useColor ? new Float32Array(nv * 3) : null;
      const I = new Uint32Array(ni);
      let vo = 0, io = 0;
      const tmp = [0, 0, 0];
      for (const it of items) {
        const c = it.pos.getCount();
        for (let i = 0; i < c; i++) {
          it.pos.getElement(i, tmp); P.set(tmp, (vo + i) * 3);
          if (it.nor) { it.nor.getElement(i, tmp); N.set(tmp, (vo + i) * 3); }
          if (U) { const t2 = [0, 0]; it.uv.getElement(i, t2); U.set(t2, (vo + i) * 2); }
          if (C) C.set(it.color ?? [1, 1, 1], (vo + i) * 3);
        }
        const ic = it.idx.getCount();
        for (let i = 0; i < ic; i++) I[io + i] = it.idx.getScalar(i) + vo;
        vo += c; io += ic;
      }
      const prim = doc.createPrimitive().setMaterial(mat)
        .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(P))
        .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(N))
        .setIndices(doc.createAccessor().setType('SCALAR').setArray(I));
      if (U) prim.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(U));
      if (C) prim.setAttribute('COLOR_0', doc.createAccessor().setType('VEC3').setArray(C));
      mesh.addPrimitive(prim);
    }
  };
  const read = (prim) => ({ prim, pos: prim.getAttribute('POSITION'), nor: prim.getAttribute('NORMAL'), uv: prim.getAttribute('TEXCOORD_0'), idx: prim.getIndices(), color: null });

  const n1 = nodeOf(1), n2 = nodeOf(2);
  const before = [nodeOf(0), n1, n2].map((n) => n?.getMesh().listPrimitives().length ?? 0);
  if (n1) {
    const mesh = n1.getMesh();
    const prims = mesh.listPrimitives().map((p) => ({ ...read(p), mat: p.getMaterial() }));
    // the host: the wall-ish material with the most vertices
    const wallish = prims.filter((x) => !isWindow(x.mat.getName()) && !isDoor(x.mat.getName()) && !isLamp(x.mat.getName()));
    const count = new Map();
    const tmpN = [0, 0, 0];
    for (const x of wallish) {
      // the walls: the material with the largest area of vertical faces (|normal.y| < 0.5, Y up), not the roof or the chimneys
      let area = 0;
      const A = [0, 0, 0], B = [0, 0, 0], C = [0, 0, 0];
      for (let i = 0; i + 2 < x.idx.getCount(); i += 3) {
        x.pos.getElement(x.idx.getScalar(i), A); x.pos.getElement(x.idx.getScalar(i + 1), B); x.pos.getElement(x.idx.getScalar(i + 2), C);
        const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const len = Math.hypot(nx, ny, nz);
        if (len > 0 && Math.abs(ny) / len < 0.5) area += len / 2;
      }
      count.set(x.mat, (count.get(x.mat) ?? 0) + area);
    }
    const host = [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    if (host) {
      // ART-35: the host's own factor moves into COLOR_0 (its material factor becomes white), so a folded material brighter than the
      // painted host (a snow roof on a dark wall, a brick chimney on a red-ochre saltbox) is not clamped to the host's colour.
      const hf = host.getBaseColorFactor().slice(0, 3);
      const hl = textureMean(host.getName());
      const doorMat = prims.find((x) => isDoor(x.mat.getName()))?.mat ?? null;
      // does any folded surface need more than the host texture's mean (COLOR_0 cannot go above 1)?
      const tooBright = prims.some((x) => {
        const nm = x.mat.getName();
        if (x.mat === host || isWindow(nm) || isLamp(nm) || isDoor(nm)) return false;
        const tl = lod0Mean(x.mat);
        return tl.some((c, i) => c > hl[i] * 1.08 + 0.01);
      });
      report.flatHost = tooBright;
      const groups = new Map();
      for (const x of prims) {
        const nm = x.mat.getName();
        let target = x.mat;
        if (!isWindow(nm) && !isLamp(nm)) {
          if (isDoor(nm)) target = doorMat;
          else if (x.mat !== host) { const tl = lod0Mean(x.mat); x.color = tooBright ? tl.map(clamp01) : tl.map((c, i) => clamp01(c / hl[i])); target = host; }
          else x.color = tooBright ? lod0Mean(host).map(clamp01) : hf;
        }
        if (!groups.has(target)) groups.set(target, []);
        groups.get(target).push(x);
      }
      // LOD0 shares the host material: LOD1 gets its own white-factor copy (named *_lod1, not counted against the cap)
      const host1 = host.clone().setName(`${host.getName()}_lod1`).setBaseColorFactor([1, 1, 1, 1]);
      if (tooBright) host1.setBaseColorTexture(null).setNormalTexture(null).setOcclusionTexture(null).setMetallicRoughnessTexture(null).setMetallicFactor(0).setRoughnessFactor(1);
      for (const items of groups.values()) for (const it of items) if (it.mat === host) it.mat = host1;
      const g1 = new Map();
      for (const [m, items] of groups) { const k = m === host ? host1 : m; g1.set(k, [...(g1.get(k) ?? []), ...items]); }
      merge(mesh, g1);
    }
  }
  if (n2) {
    const mesh = n2.getMesh();
    const prims = mesh.listPrimitives().map((p) => ({ ...read(p), mat: p.getMaterial() }));
    const items = prims.map((x) => ({ ...x, uv: null, color: meanLinear(x.mat.getName()) }));
    merge(mesh, new Map([[flatMat(), items]]));
  }
  const after = [nodeOf(0), nodeOf(1), nodeOf(2)].map((n) => n?.getMesh().listPrimitives().length ?? 0);
  report.draws = { before, after };
  return report;
}
