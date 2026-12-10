/**
 * Small pure DSP helpers for the placeholder sounds. Everything works on plain Float32Arrays
 * and takes the sample rate, so it runs (and is tested) in node with no Web Audio at all.
 * Randomness comes from a seeded generator, so a sound renders the same every time.
 */

/** Mulberry32: tiny seeded generator, returns [0, 1). */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A stable seed from a sound id. */
export function seedOf(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export type Rng = () => number;

/** White noise in [-1, 1]. */
export function noise(n: number, rng: Rng): Float32Array {
  const b = new Float32Array(n);
  for (let i = 0; i < n; i++) b[i] = rng() * 2 - 1;
  return b;
}

/** One-pole low-pass, in place. Call twice for a steeper slope. */
export function lowpass(b: Float32Array, cutoff: number, sr: number): Float32Array {
  const a = 1 - Math.exp((-2 * Math.PI * cutoff) / sr);
  let y = 0;
  for (let i = 0; i < b.length; i++) {
    y += a * (b[i]! - y);
    b[i] = y;
  }
  return b;
}

/** One-pole high-pass, in place. */
export function highpass(b: Float32Array, cutoff: number, sr: number): Float32Array {
  const a = 1 - Math.exp((-2 * Math.PI * cutoff) / sr);
  let lp = 0;
  for (let i = 0; i < b.length; i++) {
    const x = b[i]!;
    lp += a * (x - lp);
    b[i] = x - lp;
  }
  return b;
}

/** Rough band-pass (high-pass then low-pass, twice on the low side), in place. */
export function bandpass(b: Float32Array, lo: number, hi: number, sr: number): Float32Array {
  highpass(b, lo, sr);
  lowpass(b, hi, sr);
  return lowpass(b, hi, sr);
}

/**
 * Multiplies by an attack/decay envelope, in place: rises over `attack` seconds, then falls
 * exponentially with time constant `tau`.
 */
export function envelope(b: Float32Array, attack: number, tau: number, sr: number): Float32Array {
  for (let i = 0; i < b.length; i++) {
    const t = i / sr;
    const up = attack > 0 ? 1 - Math.exp(-t / (attack * 0.4)) : 1;
    b[i] = b[i]! * up * Math.exp(-t / tau);
  }
  return b;
}

/** Fade the first and last `seconds` linearly, in place (keeps clicks out of long sounds). */
export function fadeEdges(b: Float32Array, fadeIn: number, fadeOut: number, sr: number): void {
  const nin = Math.min(b.length, Math.floor(fadeIn * sr));
  const nout = Math.min(b.length, Math.floor(fadeOut * sr));
  for (let i = 0; i < nin; i++) b[i] = b[i]! * (i / nin);
  for (let i = 0; i < nout; i++) b[b.length - 1 - i] = b[b.length - 1 - i]! * (i / nout);
}

/** Scales the buffer, in place. */
export function scale(b: Float32Array, g: number): Float32Array {
  for (let i = 0; i < b.length; i++) b[i] = b[i]! * g;
  return b;
}

/** Adds `src * gain` into `dst` starting at `startSec`. Anything past the end is dropped. */
export function mixInto(
  dst: Float32Array,
  src: Float32Array,
  startSec: number,
  gain: number,
  sr: number,
): void {
  const off = Math.floor(startSec * sr);
  const n = Math.min(src.length, dst.length - off);
  for (let i = 0; i < n; i++) {
    if (off + i >= 0) dst[off + i] = dst[off + i]! + src[i]! * gain;
  }
}

/** A sine-based tone whose frequency may change over time, with an optional 2nd and 3rd partial. */
export function tone(
  seconds: number,
  sr: number,
  freq: (t: number) => number,
  partials: readonly number[] = [1],
): Float32Array {
  const n = Math.floor(seconds * sr);
  const b = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    phase += (2 * Math.PI * freq(t)) / sr;
    let v = 0;
    for (let k = 0; k < partials.length; k++) v += partials[k]! * Math.sin(phase * (k + 1));
    b[i] = v;
  }
  return b;
}

/** A band-limited-ish saw: sum of the first harmonics. Cheap and good enough for a bark or a crowd. */
export function saw(
  seconds: number,
  sr: number,
  freq: (t: number) => number,
  harmonics = 10,
): Float32Array {
  const n = Math.floor(seconds * sr);
  const b = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const f = freq(t);
    phase += (2 * Math.PI * f) / sr;
    const maxH = Math.max(1, Math.min(harmonics, Math.floor(sr / 2 / Math.max(f, 1))));
    let v = 0;
    for (let h = 1; h <= maxH; h++) v += Math.sin(phase * h) / h;
    b[i] = v * 0.6;
  }
  return b;
}

/** Feedback echo: adds `delay`-second repeats that each fall by `feedback`, in place. */
export function echo(
  b: Float32Array,
  delay: number,
  feedback: number,
  sr: number,
  repeats = 4,
): Float32Array {
  const d = Math.floor(delay * sr);
  const src = Float32Array.from(b);
  let g = feedback;
  for (let r = 1; r <= repeats; r++) {
    const off = d * r;
    for (let i = 0; i + off < b.length; i++) b[i + off] = b[i + off]! + src[i]! * g;
    g *= feedback;
  }
  return b;
}

/** Brings the peak to `peak` and softly limits stray overs. */
export function finish(b: Float32Array, peak = 0.9): Float32Array {
  let max = 0;
  for (let i = 0; i < b.length; i++) {
    const a = Math.abs(b[i]!);
    if (a > max) max = a;
  }
  const g = max > 1e-6 ? peak / max : 0;
  for (let i = 0; i < b.length; i++) {
    const v = b[i]! * g;
    b[i] = Math.tanh(v * 1.1) / Math.tanh(1.1);
  }
  return b;
}

/** Midi note number to Hz. */
export const midiHz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);
