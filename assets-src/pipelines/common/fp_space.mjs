// common/fp_space.mjs: the outfit glbs are quantised (72 writes normalised int16 positions and int8 normals; gltf-transform hands them back as
// float arrays holding the raw integers). The quantisation matrix (uniform scale and offset) sits in the inverse bind matrices:
// W_joint * IBM_joint = Q for every joint. These helpers give the meshes back in metres (the space of the joint world positions) and put
// displacements and normals back in the stored representation. Used by fp_sleeve.mjs and fp_hand.mjs.

const mul = (a, b) => {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
};

/** @returns {{real:(P:ArrayLike<number>, v:number)=>number[], rawDelta:(m:number)=>number, normalScale:number}} */
export function bindSpace(posAcc, norAcc, skin) {
  const joints = skin.listJoints();
  const ibm = skin.getInverseBindMatrices().getArray();
  const Q = mul(joints[0].getWorldMatrix(), Array.from(ibm.slice(0, 16)));
  const s = Q[0];
  const o = [Q[12], Q[13], Q[14]];
  const k = posAcc.getNormalized() ? 1 / (posAcc.getArray() instanceof Uint16Array ? 65535 : 32767) : 1;
  const N = norAcc.getArray();
  let mx = 0;
  for (let i = 0; i < Math.min(N.length, 300); i++) mx = Math.max(mx, Math.abs(N[i]));
  return {
    real: (P, v) => [P[v * 3] * k * s + o[0], P[v * 3 + 1] * k * s + o[1], P[v * 3 + 2] * k * s + o[2]],
    rawDelta: (m) => m / (k * s),
    normalScale: mx > 1.5 ? 127 : 1,
    k,
    s,
  };
}

/** Float values back into the stored typed array type (rounded and clamped for integer types). */
export function toStored(Ctor, values) {
  const out = new Ctor(values.length);
  const info = { Int8Array: [-128, 127], Uint8Array: [0, 255], Int16Array: [-32768, 32767], Uint16Array: [0, 65535] }[Ctor.name];
  for (let i = 0; i < values.length; i++) out[i] = info ? Math.max(info[0], Math.min(info[1], Math.round(values[i]))) : values[i];
  return out;
}
