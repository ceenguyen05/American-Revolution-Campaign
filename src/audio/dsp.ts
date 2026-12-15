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
  // Both curves are stepped by multiplication: this runs on every sample of every layer.
  const rise = attack > 0 ? Math.exp(-1 / (attack * 0.4 * sr)) : 0;
  const fall = Math.exp(-1 / (tau * sr));
  let early = attack > 0 ? 1 : 0;
  let level = 1;
  for (let i = 0; i < b.length; i++) {
    b[i] = b[i]! * (1 - early) * level;
    early *= rise;
    level *= fall;
  }
  return b;
}

/**
 * Fade the first and last `seconds` with a quarter-sine, in place (keeps clicks out of long
 * sounds). Equal power: two beds laid end to end with the fades overlapping hold their level.
 */
export function fadeEdges(b: Float32Array, fadeIn: number, fadeOut: number, sr: number): void {
  const nin = Math.min(b.length, Math.floor(fadeIn * sr));
  const nout = Math.min(b.length, Math.floor(fadeOut * sr));
  for (let i = 0; i < nin; i++) b[i] = b[i]! * Math.sin((Math.PI / 2) * (i / nin));
  for (let i = 0; i < nout; i++)
    b[b.length - 1 - i] = b[b.length - 1 - i]! * Math.sin((Math.PI / 2) * (i / nout));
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
    // Harmonics by the sine recurrence: one sine and one cosine a sample, not one each.
    const twice = 2 * Math.cos(phase);
    let below = 0;
    let at = Math.sin(phase);
    let v = at;
    for (let h = 2; h <= maxH; h++) {
      const next = twice * at - below;
      below = at;
      at = next;
      v += next / h;
    }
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

/**
 * Resonant band-pass (RBJ biquad, unity gain at the centre), in place. A high `q` rings like a
 * struck body; the centre is held under Nyquist so low test rates stay stable.
 */
export function resonate(b: Float32Array, freq: number, q: number, sr: number): Float32Array {
  const w = (2 * Math.PI * Math.min(freq, sr * 0.45)) / sr;
  const alpha = Math.sin(w) / (2 * q);
  const a0 = 1 + alpha;
  const b0 = alpha / a0;
  const a1 = (-2 * Math.cos(w)) / a0;
  const a2 = (1 - alpha) / a0;
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < b.length; i++) {
    const x = b[i]!;
    const y = b0 * (x - x2) - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    b[i] = y;
  }
  return b;
}

/**
 * Struck metal, wood or glass: damped sine modes, `[hz, seconds of decay, level]`. Modes above
 * Nyquist are dropped. Cheaper and truer than filtered noise for a lock, a barrel or a board.
 */
export function modes(
  seconds: number,
  sr: number,
  list: ReadonlyArray<readonly [number, number, number]>,
): Float32Array {
  const out = new Float32Array(Math.floor(seconds * sr));
  for (const [hz, tau, level] of list) {
    if (hz >= sr * 0.48) continue;
    // A rotating phasor: no Math.sin per sample.
    const w = (2 * Math.PI * hz) / sr;
    const d = Math.exp(-1 / (tau * sr));
    const c = d * Math.cos(w);
    const s = d * Math.sin(w);
    let re = level;
    let im = 0;
    const n = Math.min(out.length, Math.ceil(tau * 8 * sr));
    for (let i = 0; i < n; i++) {
      out[i] = out[i]! + im;
      const next = re * c - im * s;
      im = re * s + im * c;
      re = next;
    }
  }
  return out;
}

/**
 * Many tiny grains: `rate` a second, each a few milliseconds of decaying noise at a random
 * level. Powder, grit, gravel, snow and dry leaves. `shape` scales the level over the run
 * (0..1 in, 0..1 out).
 */
export function granules(
  seconds: number,
  sr: number,
  rng: Rng,
  rate: number,
  grainMs: number,
  shape?: (x: number) => number,
): Float32Array {
  const out = new Float32Array(Math.floor(seconds * sr));
  const count = Math.floor(rate * seconds);
  const len = Math.max(2, Math.floor((grainMs / 1000) * sr));
  for (let k = 0; k < count; k++) {
    const x = rng();
    const level = (0.2 + 0.8 * rng() * rng()) * (shape ? shape(x) : 1);
    const at = Math.floor(x * Math.max(0, out.length - len));
    for (let i = 0; i < len && at + i < out.length; i++) {
      out[at + i] = out[at + i]! + (rng() * 2 - 1) * level * (1 - i / len) ** 2;
    }
  }
  return out;
}

/** Soft saturation after peak-normalising: more `drive` gives a denser, louder sound. */
export function saturate(b: Float32Array, drive: number): Float32Array {
  let max = 0;
  for (let i = 0; i < b.length; i++) max = Math.max(max, Math.abs(b[i]!));
  if (max < 1e-6) return b;
  for (let i = 0; i < b.length; i++) b[i] = Math.tanh((b[i]! / max) * drive);
  return b;
}

/** Midi note number to Hz. */
export const midiHz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);
