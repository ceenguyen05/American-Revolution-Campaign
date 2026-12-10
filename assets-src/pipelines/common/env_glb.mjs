// GLB packing for the environment kit: glTF JSON + its single data buffer, image URIs stay external
// (same contract as 70_optimize / 72_optimize_outfit; copied here so ART-07's files stay untouched).
function pad4(buf, byte) {
  const rem = buf.length % 4;
  return rem ? Buffer.concat([buf, Buffer.alloc(4 - rem, byte)]) : buf;
}

export function packGlb(json, resources) {
  const withData = json.buffers.map((b, i) => ({ b, i })).filter(({ b }) => b.uri);
  if (withData.length !== 1) throw new Error(`expected 1 data buffer, found ${withData.length}`);
  const dataIdx = withData[0].i;
  if (dataIdx !== 0) {
    const order = [dataIdx, ...json.buffers.map((_, i) => i).filter((i) => i !== dataIdx)];
    const remap = new Map(order.map((o, n) => [o, n]));
    json.buffers = order.map((i) => json.buffers[i]);
    for (const bv of json.bufferViews ?? []) {
      bv.buffer = remap.get(bv.buffer);
      const ext = bv.extensions?.EXT_meshopt_compression;
      if (ext) ext.buffer = remap.get(ext.buffer);
    }
  }
  const bin = Buffer.from(resources[json.buffers[0].uri]);
  delete json.buffers[0].uri;
  const jsonBuf = pad4(Buffer.from(JSON.stringify(json), 'utf8'), 0x20);
  const binBuf = pad4(bin, 0);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + jsonBuf.length + 8 + binBuf.length, 8);
  const jh = Buffer.alloc(8);
  jh.writeUInt32LE(jsonBuf.length, 0);
  jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8);
  bh.writeUInt32LE(binBuf.length, 0);
  bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, jh, jsonBuf, bh, binBuf]);
}

const srgbToLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export function hexToLinear(hex) {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => srgbToLin(parseInt(h.slice(i, i + 2), 16) / 255));
}
