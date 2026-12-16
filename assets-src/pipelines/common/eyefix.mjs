// common/eyefix.mjs (art pass 2026-12-15): the MPFB brown iris map (brown_eye.png) is a saturated red-brown that reads as red eyes
// at head close-ups. Iris pixels (strong red hue, saturated, darker than the sclera) are moved to a natural amber-brown: hue
// toward 24 to 32 degrees, 25 per cent less saturation, a little lighter; the pupil, limbal ring and fibre detail keep their value
// pattern, and the sclera (low saturation) is left alone. Returns a PNG buffer.
export async function recolourBrownIris(sharp, png) {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.from(data);
  const ch = info.channels;
  for (let i = 0; i < out.length; i += ch) {
    const r = out[i] / 255, g = out[i + 1] / 255, b = out[i + 2] / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (mx < 0.04 || d === 0) continue;
    const s = d / mx;
    let h;
    if (mx === r) h = ((g - b) / d) * 60;
    else if (mx === g) h = (2 + (b - r) / d) * 60;
    else h = (4 + (r - g) / d) * 60;
    if (h > 180) h -= 360;
    if (s < 0.5 || mx > 0.8 || h < -25 || h > 30) continue;
    const w = Math.min(1, (s - 0.5) / 0.15); // fade in at the iris edge
    const nh = (26 + h * 0.3 + 360) % 360;
    const ns = s * (1 - 0.25 * w);
    const nv = Math.min(1, mx * (1 + 0.16 * w));
    // hsv -> rgb
    const c = nv * ns, hp = nh / 60, x = c * (1 - Math.abs((hp % 2) - 1)), m = nv - c;
    const [rr, gg, bb] = hp < 1 ? [c, x, 0] : hp < 2 ? [x, c, 0] : [0, c, x];
    out[i] = Math.round((rr + m) * 255);
    out[i + 1] = Math.round((gg + m) * 255);
    out[i + 2] = Math.round((bb + m) * 255);
  }
  return sharp(out, { raw: { width: info.width, height: info.height, channels: ch } }).png().toBuffer();
}
