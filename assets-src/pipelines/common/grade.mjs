// ART-12 colour-grade maths, shared by 76_env_sky.mjs (LUT strips) and documented in specs/env/skies.json.
// Works on display-referred sRGB values (0..1), the grade pass sits after tone mapping and the sRGB transform.
//   c = clamp(c * gain * tint + lift * (1 - c))        per channel
//   c = c ^ (1 / gamma)
//   c = luma + (c - luma) * saturation                  (luma 0.2126 / 0.7152 / 0.0722 on the encoded values)
//   c = c + shadowTint * 0.03 * (1 - min(1, 3 * luma))  (cool or warm shadows, shadowTint in -1..1 per channel)
//   floor = blackLift * 0.15; c = floor + c * (1 - floor)
const clamp01 = (v) => Math.min(1, Math.max(0, v));

export function gradePixel(g, rgb) {
  let c = rgb.map((v, i) => clamp01(v * g.gain[i] * g.tint[i] + g.lift[i] * (1 - v)));
  c = c.map((v) => Math.pow(v, 1 / g.gamma));
  const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  c = c.map((v) => l + (v - l) * g.saturation);
  const sh = 1 - Math.min(1, l * 3);
  c = c.map((v, i) => v + g.shadowTint[i] * 0.03 * sh);
  const floor = g.blackLift * 0.15;
  return c.map((v) => clamp01(floor + v * (1 - floor)));
}

/** LUT strip pixels: width size*size, height size, x = blue * size + red, y = green, RGBA8. */
export function lutStrip(g, size = 32) {
  const w = size * size;
  const buf = Buffer.alloc(w * size * 4);
  for (let b = 0; b < size; b++) for (let gg = 0; gg < size; gg++) for (let r = 0; r < size; r++) {
    const o = gradePixel(g, [r / (size - 1), gg / (size - 1), b / (size - 1)]);
    const p = (gg * w + b * size + r) * 4;
    buf[p] = Math.round(o[0] * 255); buf[p + 1] = Math.round(o[1] * 255); buf[p + 2] = Math.round(o[2] * 255); buf[p + 3] = 255;
  }
  return buf;
}
