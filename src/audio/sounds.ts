/**
 * Placeholder sound library: every id a mission can name (`SLICE_SOUNDS`) and every musket
 * event gets a recipe here, synthesised from noise and simple tones when first needed. No
 * sample files ship. Recipes are pure (`render(sampleRate)` returns mono samples) so they
 * run in node tests. Better material replaces a recipe later without changing its id.
 */
import {
  bandpass,
  echo,
  envelope,
  fadeEdges,
  finish,
  highpass,
  lowpass,
  makeRng,
  midiHz,
  mixInto,
  noise,
  saw,
  scale,
  seedOf,
  tone,
  type Rng,
} from './dsp';

export type BusName = 'music' | 'sfx' | 'ambient';

export interface SoundRecipe {
  readonly id: string;
  readonly bus: BusName;
  /** Playback level before the bus gain (0..1). */
  readonly gain: number;
  /** Distance (m) at which a positional play is at full level; louder events use more. */
  readonly refDistance: number;
  /** Length of the rendered buffer in seconds. */
  readonly seconds: number;
  render(sampleRate: number): Float32Array;
}

type Build = (sr: number, rng: Rng) => Float32Array;

const buf = (seconds: number, sr: number): Float32Array =>
  new Float32Array(Math.floor(seconds * sr));

// --- building blocks -------------------------------------------------------------------------

/** One musket or pistol report: crack, body, low thump and a short tail. */
function shot(sr: number, rng: Rng, length = 1.3, bright = 1, boom = 1): Float32Array {
  const out = buf(length, sr);
  const n = out.length;
  const crack = highpass(noise(n, rng), 1600, sr);
  envelope(crack, 0, 0.012, sr);
  mixInto(out, crack, 0, 0.9 * bright, sr);
  const body = lowpass(lowpass(noise(n, rng), 900, sr), 900, sr);
  envelope(body, 0, 0.1, sr);
  mixInto(out, body, 0, 1.6 * boom, sr);
  const thump = tone(0.4, sr, (t) => 42 + 70 * Math.exp(-t / 0.05));
  envelope(thump, 0, 0.14, sr);
  mixInto(out, thump, 0, 0.9 * boom, sr);
  const tail = lowpass(noise(n, rng), 450, sr);
  envelope(tail, 0.03, 0.45, sr);
  mixInto(out, tail, 0, 0.5, sr);
  return out;
}

/** A field gun or alarm gun: deeper and longer than a musket. */
function cannon(sr: number, rng: Rng, length = 3): Float32Array {
  const out = buf(length, sr);
  const n = out.length;
  const thump = tone(1, sr, (t) => 30 + 60 * Math.exp(-t / 0.08), [1, 0.3]);
  envelope(thump, 0, 0.3, sr);
  mixInto(out, thump, 0, 1.4, sr);
  const body = lowpass(lowpass(noise(n, rng), 380, sr), 380, sr);
  envelope(body, 0.004, 0.32, sr);
  mixInto(out, body, 0, 2.2, sr);
  const crack = highpass(noise(n, rng), 900, sr);
  envelope(crack, 0, 0.02, sr);
  mixInto(out, crack, 0, 0.5, sr);
  const tail = lowpass(noise(n, rng), 220, sr);
  envelope(tail, 0.05, 1.1, sr);
  mixInto(out, tail, 0, 0.9, sr);
  return echo(out, 0.27, 0.38, sr, 3);
}

/** Many shots spread over `spread` seconds; distant ones are dull and echo. */
function volley(
  sr: number,
  rng: Rng,
  count: number,
  spread: number,
  opts: { length?: number; dull?: number; ragged?: number } = {},
): Float32Array {
  const length = opts.length ?? spread + 1.4;
  const out = buf(length, sr);
  const ragged = opts.ragged ?? 1.3;
  // A few distinct reports, reused at random so a volley stays cheap to build.
  const pool = Array.from({ length: Math.min(4, count) }, () => {
    const s = shot(sr, rng, 1.1, 0.7 + rng() * 0.5, 0.7 + rng() * 0.5);
    if (opts.dull) {
      lowpass(s, opts.dull, sr);
      scale(s, 1.6);
    }
    return s;
  });
  for (let i = 0; i < count; i++) {
    const s = pool[Math.floor(rng() * pool.length)]!;
    mixInto(out, s, spread * Math.pow(rng(), ragged), 0.5 + rng() * 0.5, sr);
  }
  if (opts.dull) echo(out, 0.21, 0.3, sr, 3);
  return out;
}

/** A church bell struck at `strokes` seconds; inharmonic partials with their own decays. */
function bell(
  sr: number,
  rng: Rng,
  f0: number,
  strokes: readonly number[],
  length: number,
  dull = 0,
): Float32Array {
  const out = buf(length, sr);
  const ratios = [0.5, 1, 1.183, 1.506, 2, 2.514, 2.662, 3.011, 4.166];
  const amps = [0.6, 1, 0.65, 0.5, 0.45, 0.3, 0.25, 0.15, 0.1];
  // One stroke, rendered once and laid down at each strike time.
  const stroke = buf(length, sr);
  ratios.forEach((r, k) => {
    const tau = 2.4 / (0.6 + r);
    const p = tone(Math.min(length, tau * 6), sr, () => f0 * r);
    envelope(p, 0.004, tau, sr);
    mixInto(stroke, p, 0, amps[k]! * 0.35, sr);
  });
  const strike = highpass(noise(Math.floor(0.03 * sr), rng), 1500, sr);
  envelope(strike, 0, 0.006, sr);
  mixInto(stroke, strike, 0, 0.4, sr);
  for (const at of strokes) mixInto(out, stroke, at, 0.9 + rng() * 0.2, sr);
  if (dull) {
    lowpass(out, dull, sr);
    echo(out, 0.35, 0.25, sr, 3);
  }
  return out;
}

/** A snare/side drum hit. */
function drumHit(sr: number, rng: Rng, level = 1): Float32Array {
  const b = buf(0.35, sr);
  const skin = tone(0.3, sr, (t) => 120 + 70 * Math.exp(-t / 0.03));
  envelope(skin, 0, 0.07, sr);
  mixInto(b, skin, 0, 0.9 * level, sr);
  const slap = lowpass(noise(b.length, rng), 3200, sr);
  envelope(slap, 0, 0.025, sr);
  mixInto(b, slap, 0, 0.8 * level, sr);
  const rattle = highpass(noise(b.length, rng), 2200, sr);
  envelope(rattle, 0.005, 0.08, sr);
  mixInto(b, rattle, 0, 0.45 * level, sr);
  return b;
}

/** Hoof strikes in a canter pattern; `hollow` adds planks ringing under them. */
function hooves(sr: number, rng: Rng, seconds: number, hollow: boolean): Float32Array {
  const out = buf(seconds, sr);
  const stride = 0.44;
  const offsets = [0, 0.13, 0.24];
  const levels = [1, 0.7, 0.9];
  for (let s = 0; s * stride < seconds - 0.3; s++) {
    for (let k = 0; k < offsets.length; k++) {
      const at = s * stride + offsets[k]! + (rng() - 0.5) * 0.012;
      const hit = bandpass(noise(Math.floor(0.12 * sr), rng), hollow ? 400 : 700, 2600, sr);
      envelope(hit, 0, 0.028, sr);
      const lvl = levels[k]! * (0.85 + rng() * 0.3);
      mixInto(out, hit, at, 1.1 * lvl, sr);
      const thud = tone(0.1, sr, (t) => 70 + 40 * Math.exp(-t / 0.02));
      envelope(thud, 0, 0.04, sr);
      mixInto(out, thud, at, 0.9 * lvl, sr);
      if (hollow) {
        const ring = tone(0.25, sr, () => 215 + rng() * 6, [1, 0.4]);
        envelope(ring, 0, 0.07, sr);
        mixInto(out, ring, at, 0.7 * lvl, sr);
      }
    }
  }
  fadeEdges(out, 0.4, 0.6, sr);
  return out;
}

/** Distant crowd cheering: noise in the voice band over a few detuned buzzing voices. */
function cheers(
  sr: number,
  rng: Rng,
  swells: readonly number[],
  swellLength: number,
  length: number,
  voices: number,
  dull: number,
): Float32Array {
  const out = buf(length, sr);
  const variants: Float32Array[] = [];
  swells.forEach((at, n) => {
    if (variants.length > 1) {
      mixInto(out, variants[n % 2]!, at, 0.85 + rng() * 0.3, sr);
      return;
    }
    const seg = buf(swellLength, sr);
    const hiss = bandpass(noise(seg.length, rng), 450, 2400, sr);
    mixInto(seg, hiss, 0, 1.2, sr);
    for (let v = 0; v < voices; v++) {
      const f0 = 130 + rng() * 110;
      const wob = 4 + rng() * 3;
      const ph = rng() * 6;
      const s = saw(
        swellLength,
        sr,
        (t) => f0 * (1 + 0.025 * Math.sin(wob * t + ph) + 0.05 * t),
        5,
      );
      mixInto(seg, s, 0, 0.18, sr);
    }
    lowpass(seg, dull, sr);
    for (let i = 0; i < seg.length; i++) {
      const t = i / sr;
      const rise = Math.min(1, t / 0.18);
      const fall = Math.min(1, (swellLength - t) / (swellLength * 0.45));
      seg[i] = seg[i]! * rise * Math.max(0, fall);
    }
    variants.push(seg);
    mixInto(out, seg, at, 1, sr);
  });
  return out;
}

/** A short hit with a click and a thud; the base of knocks and rammer thuds. */
function knock(sr: number, rng: Rng, low: number, hollow = false): Float32Array {
  const b = buf(0.22, sr);
  const click = lowpass(noise(b.length, rng), 1400, sr);
  envelope(click, 0, 0.02, sr);
  mixInto(b, click, 0, 1, sr);
  const body = tone(0.2, sr, (t) => low * (1 + 0.4 * Math.exp(-t / 0.015)), [1, 0.4]);
  envelope(body, 0, hollow ? 0.07 : 0.045, sr);
  mixInto(b, body, 0, 1.1, sr);
  return b;
}

/** A metal click: the lock, the pan cover, a flint. */
function click(sr: number, rng: Rng, freq: number, level = 1): Float32Array {
  const b = buf(0.16, sr);
  const ping = tone(0.14, sr, () => freq, [1, 0.5, 0.2]);
  envelope(ping, 0, 0.012, sr);
  mixInto(b, ping, 0, 0.6 * level, sr);
  const tick = highpass(noise(b.length, rng), 2500, sr);
  envelope(tick, 0, 0.006, sr);
  mixInto(b, tick, 0, 0.9 * level, sr);
  const thunk = tone(0.1, sr, () => 520, [1]);
  envelope(thunk, 0, 0.015, sr);
  mixInto(b, thunk, 0, 0.5 * level, sr);
  return b;
}

/** Granular noise with a band, for pouring powder, tearing paper and brooks. */
function grains(
  sr: number,
  rng: Rng,
  seconds: number,
  lo: number,
  hi: number,
  density: number,
): Float32Array {
  const out = bandpass(noise(Math.floor(seconds * sr), rng), lo, hi, sr);
  const mod = lowpass(noise(out.length, rng), density, sr);
  let peak = 1e-6;
  for (let i = 0; i < mod.length; i++) peak = Math.max(peak, Math.abs(mod[i]!));
  for (let i = 0; i < out.length; i++) {
    const m = 0.5 + 0.5 * (mod[i]! / peak);
    out[i] = out[i]! * m * m;
  }
  return out;
}

/** Steady rain: a broad hiss, a slow swell and fine drops on top. */
function rainBed(sr: number, rng: Rng, seconds: number): Float32Array {
  const out = grains(sr, rng, seconds, 1200, 7500, 40);
  scale(out, 0.35);
  const hiss = lowpass(noise(out.length, rng), 3200, sr);
  for (let i = 0; i < out.length; i++) {
    out[i] = out[i]! + hiss[i]! * (0.12 + 0.04 * Math.sin((2 * Math.PI * 0.2 * i) / sr));
  }
  fadeEdges(out, 0.9, 0.9, sr);
  return out;
}

/** A fife phrase: (midi, beats) pairs, flute-like with breath, optionally cut off. */
function fife(
  sr: number,
  rng: Rng,
  notes: ReadonlyArray<readonly [number, number]>,
  beat: number,
  cutAt?: number,
): Float32Array {
  const total = notes.reduce((s, [, b]) => s + b * beat, 0) + 0.3;
  const out = buf(total, sr);
  let at = 0;
  for (const [m, beats] of notes) {
    const dur = beats * beat;
    const f = midiHz(m);
    const t = tone(
      dur,
      sr,
      (x) => f * (1 + 0.004 * Math.sin(2 * Math.PI * 5.2 * x)),
      [1, 0.25, 0.1],
    );
    const breath = bandpass(noise(t.length, rng), f * 1.5, f * 3, sr);
    mixInto(t, breath, 0, 0.18, sr);
    for (let i = 0; i < t.length; i++) {
      const x = i / sr;
      t[i] = t[i]! * Math.min(1, x / 0.02) * Math.min(1, (dur - x) / 0.05 + 0.15);
    }
    mixInto(out, t, at, 0.7, sr);
    at += dur;
  }
  if (cutAt !== undefined) {
    const n = Math.min(out.length, Math.floor(cutAt * sr));
    const fade = Math.floor(0.03 * sr);
    for (let i = 0; i < out.length; i++) {
      if (i >= n) out[i] = 0;
      else if (i > n - fade) out[i] = out[i]! * ((n - i) / fade);
    }
  }
  return out;
}

const splash = (sr: number, rng: Rng, level = 1): Float32Array => {
  const b = bandpass(noise(Math.floor(0.7 * sr), rng), 450, 4200, sr);
  envelope(b, 0.02, 0.14, sr);
  return scale(b, level);
};

/** A fire: a low roar under random crackles and the odd pop. */
function fireBed(sr: number, rng: Rng, seconds: number, pops: number, level: number): Float32Array {
  const out = lowpass(lowpass(noise(Math.floor(seconds * sr), rng), 700, sr), 700, sr);
  scale(out, 0.18 * level);
  for (let i = 0; i < out.length; i++) {
    out[i] = out[i]! * (0.7 + 0.3 * Math.sin((2 * Math.PI * 0.6 * i) / sr + 1.3));
  }
  for (let k = 0; k < pops; k++) {
    const len = 0.01 + rng() * 0.03;
    const tick = highpass(noise(Math.floor(len * sr) + 8, rng), 1800 + rng() * 2500, sr);
    envelope(tick, 0, len * 0.4, sr);
    mixInto(out, tick, rng() * (seconds - 0.1), (0.25 + rng() * 0.75) * level, sr);
    if (rng() < 0.15) {
      const pop = tone(0.08, sr, (t) => 260 - 1200 * t);
      envelope(pop, 0, 0.02, sr);
      mixInto(out, pop, rng() * (seconds - 0.2), 0.3 * level, sr);
    }
  }
  fadeEdges(out, 0.6, 0.6, sr);
  return out;
}

/** Many people talking at once, no words: a voice-band bed with slow swells and low voices. */
function murmurBed(
  sr: number,
  rng: Rng,
  seconds: number,
  hi: number,
  voices: number,
  level: number,
): Float32Array {
  const out = grains(sr, rng, seconds, 220, hi, 5);
  lowpass(out, hi * 0.9, sr);
  scale(out, 0.9 * level);
  for (let k = 0; k < voices; k++) {
    const f0 = 100 + rng() * 130;
    const len = 1 + rng() * 1.5;
    const v = saw(len, sr, (t) => f0 * (1 + 0.03 * Math.sin(5 * t + k) + 0.04 * t), 6);
    lowpass(v, 1300, sr);
    envelope(v, len * 0.4, len * 0.3, sr);
    mixInto(out, v, rng() * (seconds - len), 0.07 * level, sr);
  }
  fadeEdges(out, 0.9, 0.9, sr);
  return out;
}

/** A gull's call: a rising, falling glide with a rough edge. */
function gull(sr: number, rng: Rng, base: number): Float32Array {
  const len = 0.55 + rng() * 0.25;
  const v = saw(len, sr, (t) => base * (1 + 0.5 * Math.sin((Math.PI * t) / len) - 0.2 * t), 8);
  const rough = noise(v.length, rng);
  mixInto(v, rough, 0, 0.25, sr);
  bandpass(v, 900, 4200, sr);
  envelope(v, 0.05, len * 0.35, sr);
  return v;
}

/** Wind: a band of noise that swells and falls, with a thin whistle riding it. */
function wind(
  sr: number,
  rng: Rng,
  seconds: number,
  lo: number,
  hi: number,
  gust: number,
): Float32Array {
  const out = bandpass(noise(Math.floor(seconds * sr), rng), lo, hi, sr);
  for (let i = 0; i < out.length; i++) {
    const t = i / sr;
    out[i] = out[i]! * (0.3 + 0.7 * Math.sin(2 * Math.PI * gust * t + 0.5) ** 2);
  }
  return out;
}

/** A run of drum strokes: `rate` strokes a second, with a stress on every `accent`th. */
function drumRun(
  sr: number,
  rng: Rng,
  seconds: number,
  rate: number,
  accent: number,
  level = 1,
): Float32Array {
  const out = buf(seconds, sr);
  const step = 1 / rate;
  for (let i = 0, at = 0.05; at < seconds - 0.3; i++, at += step) {
    const hit = drumHit(sr, rng, (i % accent === 0 ? 1 : 0.62) * level);
    mixInto(out, hit, at + (rng() - 0.5) * 0.008, 1, sr);
  }
  fadeEdges(out, 0.05, 0.3, sr);
  return out;
}

/** A shot laid down `count` times over `spread` seconds: a ragged volley, a skirmish, a fusillade. */
function salvo(
  sr: number,
  rng: Rng,
  count: number,
  spread: number,
  length: number,
  dull = 0,
  boom = 1,
): Float32Array {
  const out = buf(length, sr);
  for (let i = 0; i < count; i++) {
    const s = shot(sr, rng, 1.1, 0.6 + rng() * 0.6, (0.6 + rng() * 0.5) * boom);
    if (dull) lowpass(s, dull, sr);
    mixInto(out, s, rng() * spread, 0.4 + rng() * 0.6, sr);
  }
  return out;
}

/** Many men shouting together: the cheers recipe with several rolling swells. */
function shout(sr: number, rng: Rng, length: number, voices: number, dull = 2400): Float32Array {
  const swells = [0, length * 0.22, length * 0.45];
  return cheers(sr, rng, swells, length * 0.4, length, voices, dull);
}

/** Single drops, softly, for woods and roofs. */
function drips(
  sr: number,
  rng: Rng,
  seconds: number,
  drops: number,
  lo: number,
  hi: number,
): Float32Array {
  const out = buf(seconds, sr);
  for (let k = 0; k < drops; k++) {
    const f = lo + rng() * (hi - lo);
    const d = tone(0.1, sr, (t) => f * (1 - 3 * t));
    envelope(d, 0, 0.014, sr);
    mixInto(out, d, rng() * (seconds - 0.15), 0.2 + rng() * 0.3, sr);
  }
  return out;
}

// --- recipes ---------------------------------------------------------------------------------

type Spec = { bus: BusName; gain: number; refDistance: number; seconds: number; build: Build };

const BARK_PITCH = [270, 240, 205];

const SPECS: Record<string, Spec> = {
  // M10 The Midnight Ride
  'snd-oars-water': {
    bus: 'ambient',
    gain: 0.7,
    refDistance: 8,
    seconds: 7,
    build: (sr, rng) => {
      const out = lowpass(noise(Math.floor(7 * sr), rng), 520, sr);
      for (let i = 0; i < out.length; i++) {
        out[i] = out[i]! * (0.12 + 0.1 * Math.sin((2 * Math.PI * 0.45 * i) / sr));
      }
      for (let s = 0; s < 4; s++) {
        const at = 0.3 + s * 1.7;
        const swish = bandpass(noise(Math.floor(0.7 * sr), rng), 350, 1900, sr);
        for (let i = 0; i < swish.length; i++) {
          const x = i / swish.length;
          swish[i] = swish[i]! * Math.sin(Math.PI * x) ** 2;
        }
        mixInto(out, swish, at + 0.2, 0.9, sr);
        const creak = tone(0.35, sr, (t) => 150 + 70 * t + 6 * Math.sin(40 * t), [1, 0.5, 0.3]);
        envelope(creak, 0.04, 0.2, sr);
        mixInto(out, creak, at, 0.12, sr);
        mixInto(out, splash(sr, rng, 0.5), at + 0.7, 0.6, sr);
      }
      fadeEdges(out, 0.3, 0.5, sr);
      return out;
    },
  },
  'snd-hooves-road': {
    bus: 'sfx',
    gain: 0.85,
    refDistance: 14,
    seconds: 4.2,
    build: (sr, rng) => hooves(sr, rng, 4.2, false),
  },
  'snd-hooves-causeway': {
    bus: 'sfx',
    gain: 0.85,
    refDistance: 14,
    seconds: 4.2,
    build: (sr, rng) => hooves(sr, rng, 4.2, true),
  },
  'snd-dog-bark': {
    bus: 'sfx',
    gain: 0.7,
    refDistance: 10,
    seconds: 1.4,
    build: (sr, rng) => {
      const out = buf(1.4, sr);
      BARK_PITCH.forEach((p, i) => {
        const dur = 0.24;
        const voice = saw(dur, sr, (t) => p * (1 - 0.35 * (t / dur)), 14);
        const breath = noise(voice.length, rng);
        mixInto(voice, breath, 0, 0.35, sr);
        bandpass(voice, 500, 1700, sr);
        envelope(voice, 0.01, 0.09, sr);
        mixInto(out, voice, i * 0.34 + rng() * 0.03, 1.4 - i * 0.2, sr);
      });
      return out;
    },
  },
  'snd-door-knock': {
    bus: 'sfx',
    gain: 0.8,
    refDistance: 6,
    seconds: 1.1,
    build: (sr, rng) => {
      const out = buf(1.1, sr);
      [0, 0.26, 0.5].forEach((at, i) => mixInto(out, knock(sr, rng, 130 + i * 6), at, 1, sr));
      return out;
    },
  },
  'snd-lantern-clink': {
    bus: 'sfx',
    gain: 0.6,
    refDistance: 5,
    seconds: 1.2,
    build: (sr, rng) => {
      const out = buf(1.2, sr);
      const hits: Array<[number, number]> = [
        [0, 1],
        [0.13, 0.5],
        [0.33, 0.3],
      ];
      for (const [at, lvl] of hits) {
        [1850, 2760, 4100, 5320].forEach((f, k) => {
          const p = tone(0.9, sr, () => f * (1 + rng() * 0.004));
          envelope(p, 0, 0.3 / (k + 1) + 0.04, sr);
          mixInto(out, p, at, 0.3 * lvl, sr);
        });
        const rattle = highpass(noise(Math.floor(0.05 * sr), rng), 3000, sr);
        envelope(rattle, 0, 0.02, sr);
        mixInto(out, rattle, at, 0.4 * lvl, sr);
      }
      return out;
    },
  },
  'snd-bell-distant': {
    bus: 'sfx',
    gain: 0.55,
    refDistance: 60,
    seconds: 9,
    build: (sr, rng) => bell(sr, rng, 330, [0, 2, 4, 6], 9, 1400),
  },
  'snd-alarm-gun': {
    bus: 'sfx',
    gain: 0.9,
    refDistance: 80,
    seconds: 3.4,
    build: (sr, rng) => lowpass(cannon(sr, rng, 3.4), 2200, sr),
  },
  // M11 The Green
  'snd-drum-muster': {
    bus: 'sfx',
    gain: 0.85,
    refDistance: 30,
    seconds: 3.4,
    build: (sr, rng) => {
      const out = buf(3.4, sr);
      let at = 0;
      let gap = 0.14;
      let i = 0;
      while (at < 2.6) {
        mixInto(out, drumHit(sr, rng, i % 2 === 0 ? 0.85 : 0.6), at, 1, sr);
        at += gap;
        gap = Math.max(0.065, gap * 0.985);
        i++;
      }
      mixInto(out, drumHit(sr, rng, 1.2), 2.75, 1, sr);
      mixInto(out, drumHit(sr, rng, 1.25), 3.0, 1, sr);
      return out;
    },
  },
  'snd-shot-unseen': {
    bus: 'sfx',
    gain: 0.8,
    refDistance: 40,
    seconds: 2.4,
    build: (sr, rng) => echo(lowpass(shot(sr, rng, 2.4, 0.6, 1), 1400, sr), 0.2, 0.3, sr, 3),
  },
  'snd-volley-regulars': {
    bus: 'sfx',
    gain: 0.9,
    refDistance: 40,
    seconds: 2,
    build: (sr, rng) => volley(sr, rng, 14, 0.35, { length: 2 }),
  },
  'snd-drum-cease-fire': {
    bus: 'sfx',
    gain: 0.85,
    refDistance: 30,
    seconds: 3.2,
    build: (sr, rng) => {
      const out = buf(3.2, sr);
      [0, 0.34, 0.68, 1.02].forEach((at) => mixInto(out, drumHit(sr, rng, 1), at, 1, sr));
      for (let i = 0; i < 9; i++) mixInto(out, drumHit(sr, rng, 0.7), 1.5 + i * 0.075, 1, sr);
      mixInto(out, drumHit(sr, rng, 1.2), 2.3, 1, sr);
      return out;
    },
  },
  'snd-huzza-regulars': {
    bus: 'sfx',
    gain: 0.75,
    refDistance: 40,
    seconds: 3.6,
    build: (sr, rng) => cheers(sr, rng, [0, 1, 2], 1.5, 3.6, 10, 2600),
  },
  'snd-shot-distant': {
    bus: 'sfx',
    gain: 0.6,
    refDistance: 60,
    seconds: 3,
    build: (sr, rng) => echo(lowpass(shot(sr, rng, 3, 0.4, 1.2), 900, sr), 0.28, 0.35, sr, 4),
  },
  // M12 The Bridge and the Road Back
  'snd-bell-concord': {
    bus: 'sfx',
    gain: 0.65,
    refDistance: 50,
    seconds: 10,
    build: (sr, rng) => bell(sr, rng, 392, [0, 1.6, 3.2, 4.8, 6.4], 10, 2400),
  },
  'snd-fife-cockade': {
    bus: 'music',
    gain: 0.6,
    refDistance: 20,
    seconds: 6.7,
    build: (sr, rng) =>
      fife(
        sr,
        rng,
        [
          [74, 1],
          [74, 1],
          [76, 1],
          [78, 1],
          [74, 1],
          [78, 1],
          [76, 1],
          [69, 1],
          [74, 1],
          [74, 1],
          [76, 1],
          [78, 1],
          [74, 2],
          [73, 2],
        ],
        0.4,
      ),
  },
  'snd-three-shots-splash': {
    bus: 'sfx',
    gain: 0.8,
    refDistance: 30,
    seconds: 3,
    build: (sr, rng) => {
      const out = buf(3, sr);
      [0.1, 0.75, 1.3].forEach((at, i) => {
        mixInto(out, shot(sr, rng, 1.0, 0.8, 0.8), at, 0.9 - i * 0.05, sr);
        mixInto(out, splash(sr, rng, 0.6), at + 0.28, 0.7, sr);
      });
      return out;
    },
  },
  'snd-volley-bridge-british': {
    bus: 'sfx',
    gain: 0.9,
    refDistance: 40,
    seconds: 2.4,
    build: (sr, rng) => volley(sr, rng, 10, 0.22, { length: 2.4 }),
  },
  'snd-volley-bridge-militia': {
    bus: 'sfx',
    gain: 0.9,
    refDistance: 40,
    seconds: 3.2,
    build: (sr, rng) => volley(sr, rng, 14, 1.0, { length: 3.2, ragged: 1 }),
  },
  'snd-fife-cut': {
    bus: 'music',
    gain: 0.6,
    refDistance: 20,
    seconds: 2.46,
    build: (sr, rng) =>
      fife(
        sr,
        rng,
        [
          [74, 1],
          [74, 1],
          [76, 1],
          [78, 2],
          [74, 1],
        ],
        0.36,
        1.62,
      ),
  },
  'snd-volley-meriam-militia': {
    bus: 'sfx',
    gain: 0.8,
    refDistance: 50,
    seconds: 4,
    build: (sr, rng) => volley(sr, rng, 8, 1.4, { length: 4, ragged: 1, dull: 1600 }),
  },
  'snd-guns-percy': {
    bus: 'sfx',
    gain: 0.95,
    refDistance: 80,
    seconds: 6,
    build: (sr, rng) => {
      const out = buf(6, sr);
      mixInto(out, cannon(sr, rng, 3.2), 0.2, 1, sr);
      mixInto(out, cannon(sr, rng, 3.2), 2.4, 0.9, sr);
      return lowpass(out, 2600, sr);
    },
  },
  'snd-huzza-flank': {
    bus: 'sfx',
    gain: 0.65,
    refDistance: 50,
    seconds: 3,
    build: (sr, rng) => cheers(sr, rng, [0, 1.15], 1.7, 3, 7, 1800),
  },
  'snd-brook': {
    bus: 'ambient',
    gain: 0.5,
    refDistance: 6,
    seconds: 9,
    build: (sr, rng) => {
      const out = grains(sr, rng, 9, 700, 3600, 14);
      scale(out, 0.6);
      for (let i = 0; i < 70; i++) {
        const f = 500 + rng() * 700;
        const bubble = tone(0.07, sr, (t) => f * (1 + 2.4 * t));
        envelope(bubble, 0, 0.02, sr);
        mixInto(out, bubble, rng() * 8.8, 0.12 + rng() * 0.12, sr);
      }
      fadeEdges(out, 0.8, 0.8, sr);
      return out;
    },
  },

  // E-20 weather: the rain bed. Mission audio re-lays it end to end while the weather is rain
  // or storm (the ends fade, so the seam stays under the hiss).
  'snd-rain-loop': {
    bus: 'ambient',
    gain: 0.45,
    refDistance: 100,
    seconds: 8,
    build: (sr, rng) => rainBed(sr, rng, 8),
  },
  'snd-rain-river': {
    bus: 'ambient',
    gain: 0.45,
    refDistance: 100,
    seconds: 8,
    build: (sr, rng) => rainBed(sr, rng, 8),
  },

  // Musket events (src/gameplay/weapons/player-musket.ts)
  'wpn-musket-report': {
    bus: 'sfx',
    gain: 1,
    refDistance: 20,
    seconds: 2,
    build: (sr, rng) => echo(shot(sr, rng, 2), 0.24, 0.22, sr, 3),
  },
  'wpn-pan-flash': {
    bus: 'sfx',
    gain: 0.6,
    refDistance: 6,
    seconds: 0.4,
    build: (sr, rng) => {
      const b = highpass(noise(Math.floor(0.4 * sr), rng), 2200, sr);
      return envelope(b, 0.005, 0.09, sr);
    },
  },
  'wpn-misfire-fizz': {
    bus: 'sfx',
    gain: 0.65,
    refDistance: 6,
    seconds: 1,
    build: (sr, rng) => {
      const b = grains(sr, rng, 1, 1800, 7000, 220);
      return envelope(b, 0.01, 0.5, sr);
    },
  },
  'wpn-misfire-dull': {
    bus: 'sfx',
    gain: 0.7,
    refDistance: 6,
    seconds: 0.45,
    build: (sr, rng) => {
      const out = buf(0.45, sr);
      mixInto(out, click(sr, rng, 1500, 0.9), 0, 1, sr);
      mixInto(out, click(sr, rng, 900, 0.6), 0.17, 1, sr);
      return out;
    },
  },
  'wpn-lock-click': {
    bus: 'sfx',
    gain: 0.75,
    refDistance: 6,
    seconds: 0.16,
    build: (sr, rng) => click(sr, rng, 2300),
  },
  'wpn-half-cock': {
    bus: 'sfx',
    gain: 0.7,
    refDistance: 6,
    seconds: 0.45,
    build: (sr, rng) => {
      const out = buf(0.45, sr);
      mixInto(out, click(sr, rng, 1700), 0, 1, sr);
      mixInto(out, click(sr, rng, 1500, 0.8), 0.13, 1, sr);
      return out;
    },
  },
  'wpn-tear': {
    bus: 'sfx',
    gain: 0.6,
    refDistance: 5,
    seconds: 0.5,
    build: (sr, rng) => {
      const b = grains(sr, rng, 0.5, 1800, 7500, 300);
      return envelope(b, 0.01, 0.25, sr);
    },
  },
  'wpn-pour': {
    bus: 'sfx',
    gain: 0.55,
    refDistance: 5,
    seconds: 0.5,
    build: (sr, rng) => {
      const b = grains(sr, rng, 0.5, 2500, 9000, 120);
      fadeEdges(b, 0.05, 0.2, sr);
      return b;
    },
  },
  'wpn-pour-long': {
    bus: 'sfx',
    gain: 0.55,
    refDistance: 5,
    seconds: 1,
    build: (sr, rng) => {
      const b = grains(sr, rng, 1, 1500, 6500, 100);
      fadeEdges(b, 0.1, 0.35, sr);
      return b;
    },
  },
  'wpn-snap': {
    bus: 'sfx',
    gain: 0.75,
    refDistance: 6,
    seconds: 0.16,
    build: (sr, rng) => {
      const out = click(sr, rng, 2700, 1);
      const ring = tone(0.25, sr, () => 1900);
      envelope(ring, 0, 0.04, sr);
      mixInto(out, ring, 0.01, 0.25, sr);
      return out;
    },
  },
  'wpn-thud': {
    bus: 'sfx',
    gain: 0.75,
    refDistance: 6,
    seconds: 0.22,
    build: (sr, rng) => knock(sr, rng, 85),
  },
  'wpn-scrape': {
    bus: 'sfx',
    gain: 0.55,
    refDistance: 5,
    seconds: 0.6,
    build: (sr, rng) => {
      const b = bandpass(noise(Math.floor(0.6 * sr), rng), 1400, 4600, sr);
      const ring = tone(0.6, sr, (t) => 880 + 300 * t);
      mixInto(b, ring, 0, 0.12, sr);
      for (let i = 0; i < b.length; i++) b[i] = b[i]! * Math.sin((Math.PI * i) / b.length);
      return b;
    },
  },
  'wpn-ram': {
    bus: 'sfx',
    gain: 0.8,
    refDistance: 6,
    seconds: 0.8,
    build: (sr, rng) => {
      const out = buf(0.8, sr);
      mixInto(out, knock(sr, rng, 210, true), 0, 1, sr);
      mixInto(out, knock(sr, rng, 190, true), 0.3, 1, sr);
      return out;
    },
  },
  'wpn-pick': {
    bus: 'sfx',
    gain: 0.45,
    refDistance: 4,
    seconds: 0.5,
    build: (sr, rng) => {
      const out = buf(0.5, sr);
      [0, 0.12, 0.24].forEach((at) => {
        const s = highpass(noise(Math.floor(0.05 * sr), rng), 4000, sr);
        envelope(s, 0, 0.015, sr);
        mixInto(out, s, at, 1, sr);
      });
      return out;
    },
  },
  'wpn-flint': {
    bus: 'sfx',
    gain: 0.6,
    refDistance: 5,
    seconds: 0.4,
    build: (sr, rng) => {
      const out = buf(0.4, sr);
      mixInto(out, click(sr, rng, 3100, 0.8), 0, 1, sr);
      mixInto(out, click(sr, rng, 2400, 0.6), 0.16, 1, sr);
      return out;
    },
  },
  'wpn-ready': {
    bus: 'sfx',
    gain: 0.8,
    refDistance: 6,
    seconds: 0.5,
    build: (sr, rng) => {
      const out = buf(0.5, sr);
      mixInto(out, click(sr, rng, 1900, 1), 0, 1, sr);
      mixInto(out, click(sr, rng, 2500, 1), 0.11, 1, sr);
      const spring = tone(0.3, sr, () => 1250);
      envelope(spring, 0, 0.06, sr);
      mixInto(out, spring, 0.12, 0.2, sr);
      return out;
    },
  },
  'wpn-impact-ground': {
    bus: 'sfx',
    gain: 0.7,
    refDistance: 8,
    seconds: 0.6,
    build: (sr, rng) => {
      const out = buf(0.6, sr);
      const thump = tone(0.3, sr, (t) => 60 + 30 * Math.exp(-t / 0.02));
      envelope(thump, 0, 0.07, sr);
      mixInto(out, thump, 0, 1, sr);
      const dirt = lowpass(noise(out.length, rng), 800, sr);
      envelope(dirt, 0, 0.05, sr);
      mixInto(out, dirt, 0, 1.2, sr);
      const spray = highpass(noise(out.length, rng), 1500, sr);
      envelope(spray, 0.02, 0.1, sr);
      mixInto(out, spray, 0.02, 0.25, sr);
      return out;
    },
  },
  'wpn-impact-body': {
    bus: 'sfx',
    gain: 0.7,
    refDistance: 8,
    seconds: 0.5,
    build: (sr, rng) => {
      const out = buf(0.5, sr);
      const thump = tone(0.3, sr, (t) => 90 + 25 * Math.exp(-t / 0.02));
      envelope(thump, 0, 0.06, sr);
      mixInto(out, thump, 0, 1.1, sr);
      const wet = lowpass(lowpass(noise(out.length, rng), 500, sr), 500, sr);
      envelope(wet, 0, 0.08, sr);
      mixInto(out, wet, 0, 1.6, sr);
      return out;
    },
  },
  // AU-BUTT (E-19): the butt stroke. The swing is the piece drawn back and brought round, a
  // rising rush of air and leather that peaks as the wind-up ends (0.3 s); the blow is wood
  // on a body, a dull knock with a short crack and a wet low thump.
  'wpn-butt-swing': {
    bus: 'sfx',
    gain: 0.6,
    refDistance: 6,
    seconds: 0.36,
    build: (sr, rng) => {
      const n = Math.floor(0.36 * sr);
      const air = bandpass(noise(n, rng), 450, 3200, sr);
      for (let i = 0; i < n; i++) {
        const p = i / n;
        // Swells to a peak at about three quarters of the way, then falls away fast.
        const hump = p < 0.75 ? Math.pow(p / 0.75, 2) : Math.pow(1 - (p - 0.75) / 0.25, 1.5);
        air[i] = air[i]! * hump;
      }
      const out = buf(0.36, sr);
      mixInto(out, air, 0, 1.4, sr);
      const leather = lowpass(noise(n, rng), 300, sr);
      envelope(leather, 0.02, 0.09, sr);
      mixInto(out, leather, 0, 0.9, sr);
      fadeEdges(out, 0.01, 0.04, sr);
      return out;
    },
  },
  'wpn-butt-blow': {
    bus: 'sfx',
    gain: 0.85,
    refDistance: 8,
    seconds: 0.5,
    build: (sr, rng) => {
      const out = buf(0.5, sr);
      mixInto(out, knock(sr, rng, 120), 0, 1, sr);
      const thump = tone(0.3, sr, (t) => 70 + 40 * Math.exp(-t / 0.025));
      envelope(thump, 0, 0.08, sr);
      mixInto(out, thump, 0, 1.2, sr);
      const crack = bandpass(noise(out.length, rng), 1200, 5000, sr);
      envelope(crack, 0, 0.008, sr);
      mixInto(out, crack, 0, 0.7, sr);
      const wet = lowpass(lowpass(noise(out.length, rng), 600, sr), 600, sr);
      envelope(wet, 0.004, 0.1, sr);
      mixInto(out, wet, 0, 1.2, sr);
      return out;
    },
  },
  // E-24: the bayonet. Fixing is the socket slid over the muzzle (a rising steel scrape and a
  // short ring) ending in the catch locking home; removing is the same scrape, shorter, with
  // the catch released first.
  'wpn-bayonet-fix': {
    bus: 'sfx',
    gain: 0.6,
    refDistance: 6,
    seconds: 1.1,
    build: (sr, rng) => {
      const out = buf(1.1, sr);
      const n = Math.floor(0.55 * sr);
      const scrape = bandpass(noise(n, rng), 1800, 6500, sr);
      for (let i = 0; i < n; i++)
        scrape[i] = scrape[i]! * Math.pow(i / n, 0.8) * (1 - (i / n) * 0.3);
      mixInto(out, scrape, 0.12, 0.8, sr);
      const ring = tone(0.5, sr, () => 2650, [1, 0.45, 0.2]);
      envelope(ring, 0.01, 0.35, sr);
      mixInto(out, ring, 0.6, 0.18, sr);
      mixInto(out, click(sr, rng, 1500, 1), 0.66, 1, sr);
      mixInto(out, knock(sr, rng, 160, true), 0.7, 0.5, sr);
      fadeEdges(out, 0.01, 0.06, sr);
      return out;
    },
  },
  'wpn-bayonet-remove': {
    bus: 'sfx',
    gain: 0.55,
    refDistance: 6,
    seconds: 0.8,
    build: (sr, rng) => {
      const out = buf(0.8, sr);
      mixInto(out, click(sr, rng, 1400, 0.9), 0, 1, sr);
      const n = Math.floor(0.4 * sr);
      const scrape = bandpass(noise(n, rng), 1800, 6000, sr);
      for (let i = 0; i < n; i++)
        scrape[i] = scrape[i]! * Math.pow(1 - i / n, 0.7) * Math.min(1, i / (0.05 * sr));
      mixInto(out, scrape, 0.1, 0.8, sr);
      mixInto(out, knock(sr, rng, 200, true), 0.55, 0.4, sr);
      fadeEdges(out, 0.01, 0.05, sr);
      return out;
    },
  },
  // E-25 weather: a strike's thunder, laid a beat after the flash by the weather hook
  // (`weather.lightning`). Near is a hard crack that rolls off; far is only the low roll.
  'snd-thunder-near': {
    bus: 'ambient',
    gain: 0.9,
    refDistance: 400,
    seconds: 4.5,
    build: (sr, rng) => {
      const out = buf(4.5, sr);
      const n = out.length;
      const crack = highpass(noise(n, rng), 1200, sr);
      envelope(crack, 0, 0.05, sr);
      mixInto(out, crack, 0, 0.8, sr);
      const body = lowpass(lowpass(noise(n, rng), 500, sr), 500, sr);
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        body[i] = body[i]! * (0.5 + 0.5 * Math.sin(2 * Math.PI * 1.7 * t + 1)) ** 1.5;
      }
      envelope(body, 0.02, 1.3, sr);
      mixInto(out, body, 0, 2.4, sr);
      const low = tone(3, sr, (t) => 38 + 30 * Math.exp(-t / 0.4), [1, 0.3]);
      envelope(low, 0.03, 1.1, sr);
      mixInto(out, low, 0.02, 1.1, sr);
      fadeEdges(out, 0.005, 0.4, sr);
      return out;
    },
  },
  'snd-thunder-far': {
    bus: 'ambient',
    gain: 0.7,
    refDistance: 800,
    seconds: 6,
    build: (sr, rng) => {
      const out = buf(6, sr);
      const n = out.length;
      const roll = lowpass(lowpass(lowpass(noise(n, rng), 260, sr), 260, sr), 260, sr);
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        roll[i] = roll[i]! * (0.55 + 0.45 * Math.sin(2 * Math.PI * 0.9 * t)) ** 2;
      }
      envelope(roll, 0.5, 2.2, sr);
      mixInto(out, roll, 0, 5, sr);
      const low = tone(4, sr, () => 34, [1, 0.4]);
      envelope(low, 0.6, 1.6, sr);
      mixInto(out, low, 0.1, 0.5, sr);
      fadeEdges(out, 0.2, 0.8, sr);
      return out;
    },
  },
  // Act III, M7 to M9 (Boston, 1765 to 1773). Crowd, wheel, bells, ships and tea: all
  // synthesised, replaceable later without changing an id.
  'snd-crowd-murmur': {
    bus: 'ambient',
    gain: 0.5,
    refDistance: 30,
    seconds: 8,
    build: (sr, rng) => {
      const out = grains(sr, rng, 8, 220, 1900, 5);
      lowpass(out, 1700, sr);
      scale(out, 0.9);
      // A few low voices that swell and fade, never a word.
      for (let k = 0; k < 7; k++) {
        const f0 = 105 + rng() * 120;
        const len = 1.2 + rng() * 1.4;
        const v = saw(len, sr, (t) => f0 * (1 + 0.03 * Math.sin(5 * t + k) + 0.04 * t), 6);
        lowpass(v, 1300, sr);
        envelope(v, len * 0.4, len * 0.3, sr);
        mixInto(out, v, rng() * (8 - len), 0.07, sr);
      }
      fadeEdges(out, 0.9, 0.9, sr);
      return out;
    },
  },
  'snd-crowd-roar': {
    bus: 'sfx',
    gain: 0.8,
    refDistance: 60,
    seconds: 5,
    build: (sr, rng) => {
      const out = cheers(sr, rng, [0, 0.9, 1.9], 2.6, 5, 16, 2800);
      echo(out, 0.17, 0.25, sr, 2);
      fadeEdges(out, 0.1, 1, sr);
      return out;
    },
  },
  'snd-spinning-wheel': {
    bus: 'ambient',
    gain: 0.4,
    refDistance: 10,
    seconds: 6,
    build: (sr, rng) => {
      // The drive wheel turns about twice a second; the spindle whirs over it.
      const out = bandpass(noise(Math.floor(6 * sr), rng), 700, 2600, sr);
      for (let i = 0; i < out.length; i++) {
        const t = i / sr;
        out[i] = out[i]! * (0.18 + 0.1 * Math.sin(2 * Math.PI * 2.1 * t) ** 2);
      }
      const hum = tone(6, sr, (t) => 88 + 6 * Math.sin(2 * Math.PI * 0.35 * t), [1, 0.5]);
      for (let i = 0; i < hum.length; i++) {
        hum[i] = hum[i]! * (0.5 + 0.5 * Math.sin((2 * Math.PI * 2.1 * i) / sr));
      }
      mixInto(out, hum, 0, 0.06, sr);
      // A treadle creak once a turn, a little off the beat.
      for (let k = 0; k < 6; k++) {
        const creak = tone(0.18, sr, (t) => 210 + 90 * t + 8 * Math.sin(60 * t), [1, 0.4]);
        envelope(creak, 0.02, 0.07, sr);
        mixInto(out, creak, 0.3 + k * 0.95 + rng() * 0.05, 0.05, sr);
      }
      fadeEdges(out, 0.4, 0.6, sr);
      return out;
    },
  },
  'snd-snowball-thud': {
    bus: 'sfx',
    gain: 0.7,
    refDistance: 12,
    seconds: 1,
    build: (sr, rng) => {
      const out = buf(1, sr);
      for (const [at, lvl] of [
        [0, 1],
        [0.34, 0.6],
      ] as const) {
        const soft = lowpass(noise(Math.floor(0.2 * sr), rng), 1500, sr);
        envelope(soft, 0, 0.04, sr);
        mixInto(out, soft, at, 0.9 * lvl, sr);
        const body = tone(0.2, sr, (t) => 80 + 60 * Math.exp(-t / 0.03), [1, 0.3]);
        envelope(body, 0, 0.06, sr);
        mixInto(out, body, at, 0.8 * lvl, sr);
        const burst = highpass(noise(Math.floor(0.06 * sr), rng), 3500, sr);
        envelope(burst, 0, 0.012, sr);
        mixInto(out, burst, at, 0.25 * lvl, sr);
      }
      return out;
    },
  },
  'snd-bells-alarm': {
    bus: 'sfx',
    gain: 0.7,
    refDistance: 120,
    seconds: 10,
    build: (sr, rng) => {
      // The fire bells: two bells struck fast and out of step.
      const a: number[] = [];
      const b: number[] = [];
      for (let t = 0.1; t < 8.6; t += 0.62 + rng() * 0.14) a.push(t);
      for (let t = 0.45; t < 8.8; t += 0.78 + rng() * 0.18) b.push(t);
      const out = bell(sr, rng, 312, a, 10, 2000);
      mixInto(out, bell(sr, rng, 438, b, 10, 2000), 0, 0.8, sr);
      fadeEdges(out, 0.05, 1.2, sr);
      return out;
    },
  },
  'snd-shots-ragged': {
    bus: 'sfx',
    gain: 1,
    refDistance: 80,
    seconds: 3.2,
    build: (sr, rng) => {
      // Seven or eight reports, not together, then a few late ones.
      const out = volley(sr, rng, 8, 1.05, { length: 3.2, ragged: 1.0 });
      mixInto(out, shot(sr, rng, 1.2, 0.8, 0.9), 1.45, 0.55, sr);
      mixInto(out, shot(sr, rng, 1.2, 0.7, 0.8), 1.9, 0.4, sr);
      return echo(out, 0.2, 0.25, sr, 3);
    },
  },
  'snd-courtroom-murmur': {
    bus: 'ambient',
    gain: 0.35,
    refDistance: 20,
    seconds: 8,
    build: (sr, rng) => {
      const out = grains(sr, rng, 8, 260, 1300, 4);
      lowpass(out, 1100, sr);
      scale(out, 0.55);
      // A bench scraped, a floorboard.
      for (const at of [1.7, 4.9, 6.6]) {
        const board = tone(0.3, sr, (t) => 160 - 50 * t + 5 * Math.sin(70 * t), [1, 0.4]);
        envelope(board, 0.03, 0.1, sr);
        mixInto(out, board, at, 0.07, sr);
      }
      echo(out, 0.12, 0.3, sr, 3);
      fadeEdges(out, 0.9, 0.9, sr);
      return out;
    },
  },
  'snd-rain-street': {
    bus: 'ambient',
    gain: 0.45,
    refDistance: 100,
    seconds: 8,
    build: (sr, rng) => {
      const out = rainBed(sr, rng, 8);
      // Gutters and eaves: single drops on wood and stone.
      for (let k = 0; k < 18; k++) {
        const f = 600 + rng() * 900;
        const drip = tone(0.12, sr, (t) => f * (1 - (0.35 * t) / 0.12));
        envelope(drip, 0, 0.018, sr);
        mixInto(out, drip, 0.4 + rng() * 7, 0.05 + rng() * 0.05, sr);
      }
      return out;
    },
  },
  'snd-ship-creak': {
    bus: 'ambient',
    gain: 0.6,
    refDistance: 25,
    seconds: 8,
    build: (sr, rng) => {
      // Water against the hull, and timber groaning as the ship works at her lines.
      const out = lowpass(noise(Math.floor(8 * sr), rng), 380, sr);
      for (let i = 0; i < out.length; i++) {
        out[i] = out[i]! * (0.1 + 0.09 * Math.sin((2 * Math.PI * 0.28 * i) / sr));
      }
      for (const at of [0.6, 3.1, 5.4]) {
        const len = 1.1 + rng() * 0.6;
        const base = 70 + rng() * 40;
        const groan = tone(
          len,
          sr,
          (t) => base * (1 + (0.5 * t) / len) + 5 * Math.sin(37 * t),
          [1, 0.6, 0.35],
        );
        envelope(groan, len * 0.3, len * 0.28, sr);
        mixInto(out, groan, at, 0.2, sr);
        mixInto(out, splash(sr, rng, 0.25), at + len * 0.6, 0.5, sr);
      }
      fadeEdges(out, 0.8, 0.8, sr);
      return out;
    },
  },
  'snd-chest-break': {
    bus: 'sfx',
    gain: 0.9,
    refDistance: 15,
    seconds: 1.7,
    build: (sr, rng) => {
      const out = buf(1.7, sr);
      // The first blow, the lid splitting, then the boards falling in.
      mixInto(out, knock(sr, rng, 95, true), 0, 1.2, sr);
      const crack = highpass(noise(Math.floor(0.25 * sr), rng), 1100, sr);
      envelope(crack, 0, 0.05, sr);
      mixInto(out, crack, 0.12, 1.1, sr);
      const split = tone(0.3, sr, (t) => 520 - 300 * t, [1, 0.6]);
      envelope(split, 0, 0.07, sr);
      mixInto(out, split, 0.12, 0.25, sr);
      const splinters = grains(sr, rng, 0.9, 900, 4500, 120);
      envelope(splinters, 0.02, 0.25, sr);
      mixInto(out, splinters, 0.3, 0.6, sr);
      mixInto(out, knock(sr, rng, 140), 0.7, 0.5, sr);
      mixInto(out, knock(sr, rng, 118), 0.95, 0.35, sr);
      return out;
    },
  },
  // One stride through shallow water (the wading system, src/gameplay/player/wading.ts).
  'snd-wade-step': {
    bus: 'sfx',
    gain: 0.45,
    refDistance: 6,
    seconds: 0.6,
    build: (sr, rng) => {
      const out = buf(0.6, sr);
      mixInto(out, splash(sr, rng, 0.35), 0, 0.8, sr);
      const drip = grains(sr, rng, 0.3, 700, 2600, 14);
      envelope(drip, 0.02, 0.2, sr);
      mixInto(out, drip, 0.12, 0.4, sr);
      return out;
    },
  },
  'snd-tea-splash': {
    bus: 'sfx',
    gain: 0.7,
    refDistance: 15,
    seconds: 1.8,
    build: (sr, rng) => {
      const out = buf(1.8, sr);
      mixInto(out, splash(sr, rng, 1), 0, 1, sr);
      mixInto(out, splash(sr, rng, 0.6), 0.22, 0.8, sr);
      mixInto(out, splash(sr, rng, 0.35), 0.5, 0.7, sr);
      const wash = grains(sr, rng, 1.3, 500, 3200, 60);
      envelope(wash, 0.1, 0.5, sr);
      mixInto(out, wash, 0.25, 0.45, sr);
      return out;
    },
  },
  'snd-lock-break': {
    bus: 'sfx',
    gain: 0.8,
    refDistance: 10,
    seconds: 1,
    build: (sr, rng) => {
      const out = buf(1, sr);
      mixInto(out, click(sr, rng, 2300, 1.3), 0, 1, sr);
      const snap = highpass(noise(Math.floor(0.08 * sr), rng), 2000, sr);
      envelope(snap, 0, 0.015, sr);
      mixInto(out, snap, 0.02, 1, sr);
      // The hasp rings once on the boards.
      [1700, 2650, 3900].forEach((f, k) => {
        const p = tone(0.7, sr, () => f * (1 + rng() * 0.004));
        envelope(p, 0, 0.2 / (k + 1) + 0.03, sr);
        mixInto(out, p, 0.06, 0.2, sr);
      });
      mixInto(out, knock(sr, rng, 150), 0.32, 0.4, sr);
      return out;
    },
  },
  // M7 The Distributor
  'snd-timber-fall': {
    bus: 'sfx',
    gain: 0.9,
    refDistance: 40,
    seconds: 3.6,
    build: (sr, rng) => {
      const out = buf(3.6, sr);
      // The beam groans as it gives, then comes down and breaks over the ground.
      const groan = tone(0.9, sr, (t) => 90 + 80 * t + 7 * Math.sin(45 * t), [1, 0.6, 0.4]);
      envelope(groan, 0.15, 0.4, sr);
      mixInto(out, groan, 0, 0.3, sr);
      const crash = lowpass(noise(Math.floor(2.4 * sr), rng), 700, sr);
      envelope(crash, 0, 0.5, sr);
      mixInto(out, crash, 1, 2.2, sr);
      const boom = tone(1.2, sr, (t) => 38 + 40 * Math.exp(-t / 0.08), [1, 0.4]);
      envelope(boom, 0, 0.3, sr);
      mixInto(out, boom, 1, 1.2, sr);
      for (const [at, f] of [
        [1.5, 110],
        [1.85, 150],
        [2.3, 125],
        [2.8, 170],
      ] as const)
        mixInto(out, knock(sr, rng, f, true), at, 0.5, sr);
      const splinters = grains(sr, rng, 1.4, 800, 4200, 100);
      envelope(splinters, 0.02, 0.5, sr);
      mixInto(out, splinters, 1.05, 0.7, sr);
      return out;
    },
  },
  'snd-glass-break': {
    bus: 'sfx',
    gain: 0.7,
    refDistance: 20,
    seconds: 1.9,
    build: (sr, rng) => {
      const out = buf(1.9, sr);
      const burst = highpass(noise(Math.floor(0.3 * sr), rng), 2800, sr);
      envelope(burst, 0, 0.05, sr);
      mixInto(out, burst, 0, 1.2, sr);
      // Shards on stone, one after another.
      for (let k = 0; k < 26; k++) {
        const f = 2200 + rng() * 5200;
        const p = tone(0.25, sr, () => f * (1 + rng() * 0.002));
        envelope(p, 0, 0.03 + rng() * 0.05, sr);
        mixInto(out, p, 0.05 + Math.pow(rng(), 1.6) * 1.5, 0.12 + rng() * 0.22, sr);
      }
      return out;
    },
  },
  'snd-fire-crackle': {
    bus: 'ambient',
    gain: 0.45,
    refDistance: 15,
    seconds: 8,
    build: (sr, rng) => fireBed(sr, rng, 8, 70, 1),
  },

  // M1 The Walk
  'snd-ford-water': {
    bus: 'ambient',
    gain: 0.5,
    refDistance: 10,
    seconds: 9,
    build: (sr, rng) => {
      // A wide shallow river over gravel: a steady wash with small chuckles.
      const out = grains(sr, rng, 9, 400, 2800, 10);
      scale(out, 0.55);
      const hush = lowpass(noise(out.length, rng), 500, sr);
      mixInto(out, hush, 0, 0.1, sr);
      for (let i = 0; i < 40; i++) {
        const f = 350 + rng() * 500;
        const bubble = tone(0.09, sr, (t) => f * (1 + 2 * t));
        envelope(bubble, 0, 0.025, sr);
        mixInto(out, bubble, rng() * 8.8, 0.08 + rng() * 0.1, sr);
      }
      fadeEdges(out, 0.8, 0.8, sr);
      return out;
    },
  },
  'snd-horses-ford': {
    bus: 'sfx',
    gain: 0.8,
    refDistance: 14,
    seconds: 5,
    build: (sr, rng) => {
      // Hooves in shallow water: dull strikes, each with a splash after it.
      const out = hooves(sr, rng, 5, true);
      lowpass(out, 2400, sr);
      for (let s = 0; s * 0.44 < 4.6; s++) {
        mixInto(out, splash(sr, rng, 0.5), s * 0.44 + 0.07, 0.7, sr);
        mixInto(out, splash(sr, rng, 0.3), s * 0.44 + 0.27, 0.5, sr);
      }
      fadeEdges(out, 0.3, 0.7, sr);
      return out;
    },
  },
  'snd-woods-day': {
    bus: 'ambient',
    gain: 0.4,
    refDistance: 40,
    seconds: 12,
    build: (sr, rng) => {
      const out = wind(sr, rng, 12, 250, 1400, 0.11);
      scale(out, 0.35);
      // Small birds: short, bright chirps in twos and threes.
      for (let k = 0; k < 9; k++) {
        const base = 2800 + rng() * 2200;
        const at = 0.5 + rng() * 10.5;
        for (let n = 0; n < 2 + Math.floor(rng() * 2); n++) {
          const chirp = tone(0.09, sr, (t) => base * (1 + 0.5 * Math.sin(40 * t) + 1.5 * t));
          envelope(chirp, 0.005, 0.03, sr);
          mixInto(out, chirp, at + n * 0.16, 0.1, sr);
        }
      }
      fadeEdges(out, 1, 1, sr);
      return out;
    },
  },
  'snd-woods-evening': {
    bus: 'ambient',
    gain: 0.35,
    refDistance: 40,
    seconds: 12,
    build: (sr, rng) => {
      const out = wind(sr, rng, 12, 200, 900, 0.07);
      scale(out, 0.3);
      // Crickets: a soft pulsed tone that drifts in pitch, and a single distant bird.
      const cricket = tone(12, sr, (t) => 4300 + 80 * Math.sin(0.4 * t));
      for (let i = 0; i < cricket.length; i++) {
        const t = i / sr;
        const pulse = Math.max(0, Math.sin(2 * Math.PI * 13 * t)) ** 3;
        cricket[i] = cricket[i]! * pulse * (0.5 + 0.5 * Math.sin(2 * Math.PI * 0.8 * t));
      }
      mixInto(out, cricket, 0, 0.05, sr);
      const call = tone(0.4, sr, (t) => 1500 - 700 * t, [1, 0.3]);
      envelope(call, 0.03, 0.12, sr);
      mixInto(out, call, 6.2, 0.07, sr);
      fadeEdges(out, 1, 1, sr);
      return out;
    },
  },
  'snd-rain-light': {
    bus: 'ambient',
    gain: 0.35,
    refDistance: 100,
    seconds: 8,
    build: (sr, rng) => {
      const out = rainBed(sr, rng, 8);
      scale(out, 0.55);
      for (let k = 0; k < 24; k++) {
        const f = 700 + rng() * 800;
        const drip = tone(0.1, sr, (t) => f * (1 - 3 * t));
        envelope(drip, 0, 0.015, sr);
        mixInto(out, drip, 0.3 + rng() * 7.4, 0.05 + rng() * 0.05, sr);
      }
      return out;
    },
  },

  // M2 Eight Weeks Below Deck
  'snd-ship-timbers': {
    bus: 'ambient',
    gain: 0.55,
    refDistance: 20,
    seconds: 10,
    build: (sr, rng) => {
      // The whole frame working in a swell: slow, low, long groans over a hull wash.
      const out = lowpass(noise(Math.floor(10 * sr), rng), 300, sr);
      for (let i = 0; i < out.length; i++) {
        out[i] = out[i]! * (0.08 + 0.07 * Math.sin((2 * Math.PI * 0.18 * i) / sr));
      }
      for (const at of [0.4, 2.9, 5.2, 7.6]) {
        const len = 1.6 + rng() * 0.9;
        const base = 55 + rng() * 35;
        const g = tone(
          len,
          sr,
          (t) => base * (1 + 0.6 * (t / len)) + 4 * Math.sin(29 * t),
          [1, 0.7, 0.4],
        );
        envelope(g, len * 0.35, len * 0.3, sr);
        mixInto(out, g, at, 0.22, sr);
      }
      fadeEdges(out, 0.9, 0.9, sr);
      return out;
    },
  },
  'snd-ship-bell': {
    bus: 'sfx',
    gain: 0.6,
    refDistance: 40,
    seconds: 6,
    build: (sr, rng) => bell(sr, rng, 640, [0, 0.55, 1.9, 2.45], 6, 3600),
  },
  'snd-gale-rigging': {
    bus: 'ambient',
    gain: 0.6,
    refDistance: 40,
    seconds: 10,
    build: (sr, rng) => {
      const out = wind(sr, rng, 10, 300, 1800, 0.16);
      scale(out, 0.9);
      const whistle = tone(
        10,
        sr,
        (t) => 620 + 160 * Math.sin(0.9 * t) + 40 * Math.sin(5 * t),
        [1, 0.3],
      );
      for (let i = 0; i < whistle.length; i++) {
        whistle[i] =
          whistle[i]! * (0.35 + 0.65 * Math.sin((2 * Math.PI * 0.16 * i) / sr + 0.5) ** 2);
      }
      mixInto(out, whistle, 0, 0.07, sr);
      for (const at of [1.4, 4.2, 6.8, 8.9]) {
        const slap = highpass(noise(Math.floor(0.25 * sr), rng), 900, sr);
        envelope(slap, 0.01, 0.07, sr);
        mixInto(out, slap, at, 0.5, sr);
      }
      fadeEdges(out, 0.8, 0.8, sr);
      return out;
    },
  },
  'snd-pump-handle': {
    bus: 'sfx',
    gain: 0.5,
    refDistance: 12,
    seconds: 4.2,
    build: (sr, rng) => {
      const out = buf(4.2, sr);
      // A chain pump, one stroke a second: the creak of the brake, the clank, the water.
      for (let k = 0; k < 4; k++) {
        const at = k * 1.0 + 0.05;
        const creak = tone(0.4, sr, (t) => 180 + 120 * t + 6 * Math.sin(55 * t), [1, 0.5]);
        envelope(creak, 0.05, 0.14, sr);
        mixInto(out, creak, at, 0.15, sr);
        mixInto(out, knock(sr, rng, 170, true), at + 0.42, 0.5, sr);
        const gush = bandpass(noise(Math.floor(0.45 * sr), rng), 300, 2200, sr);
        envelope(gush, 0.06, 0.15, sr);
        mixInto(out, gush, at + 0.5, 0.45, sr);
      }
      fadeEdges(out, 0.05, 0.4, sr);
      return out;
    },
  },
  'snd-hatch-battened': {
    bus: 'sfx',
    gain: 0.7,
    refDistance: 15,
    seconds: 2.4,
    build: (sr, rng) => {
      const out = buf(2.4, sr);
      mixInto(out, knock(sr, rng, 85, true), 0, 1.3, sr);
      const slide = lowpass(noise(Math.floor(0.4 * sr), rng), 800, sr);
      envelope(slide, 0.05, 0.12, sr);
      mixInto(out, slide, 0.05, 0.5, sr);
      // Wedges driven home with a maul, then the dark.
      [0.7, 1.05, 1.4, 1.75].forEach((at, i) =>
        mixInto(out, knock(sr, rng, 120 + i * 10), at, 0.7, sr),
      );
      const muffle = lowpass(out, 1500, sr);
      for (let i = 0; i < out.length; i++) out[i] = muffle[i]!;
      return out;
    },
  },
  'snd-chains-hull': {
    bus: 'ambient',
    gain: 0.6,
    refDistance: 15,
    seconds: 6,
    build: (sr, rng) => {
      const out = lowpass(noise(Math.floor(6 * sr), rng), 220, sr);
      scale(out, 0.25);
      // Iron on iron as the ship rolls: clusters of links, a roll apart.
      for (const at of [0.4, 2.7, 4.9]) {
        for (let k = 0; k < 6; k++) {
          const f = 900 + rng() * 1900;
          const link = tone(0.3, sr, () => f * (1 + rng() * 0.004), [1, 0.4]);
          envelope(link, 0, 0.05 + rng() * 0.05, sr);
          mixInto(out, link, at + k * (0.06 + rng() * 0.08), 0.18 + rng() * 0.18, sr);
        }
        mixInto(out, click(sr, rng, 1500, 0.7), at, 0.6, sr);
      }
      fadeEdges(out, 0.4, 0.8, sr);
      return out;
    },
  },
  'snd-gulls-river': {
    bus: 'ambient',
    gain: 0.4,
    refDistance: 40,
    seconds: 9,
    build: (sr, rng) => {
      const out = lowpass(noise(Math.floor(9 * sr), rng), 600, sr);
      scale(out, 0.18);
      for (const [at, base] of [
        [0.5, 1450],
        [1.2, 1700],
        [3.9, 1350],
        [4.5, 1600],
        [4.95, 1500],
        [7, 1800],
      ] as const)
        mixInto(out, gull(sr, rng, base), at, 0.3 + rng() * 0.12, sr);
      fadeEdges(out, 0.8, 0.8, sr);
      return out;
    },
  },
  'snd-buyers-murmur': {
    bus: 'ambient',
    gain: 0.45,
    refDistance: 25,
    seconds: 8,
    build: (sr, rng) => murmurBed(sr, rng, 8, 2000, 8, 1),
  },

  // M3 The Road South
  'snd-wagon-wheels': {
    bus: 'sfx',
    gain: 0.6,
    refDistance: 20,
    seconds: 7,
    build: (sr, rng) => {
      // Iron-tyred wheels on a rutted road: a low rumble, a knock for every spoke, an axle creak.
      const out = lowpass(noise(Math.floor(7 * sr), rng), 450, sr);
      for (let i = 0; i < out.length; i++) {
        out[i] = out[i]! * (0.12 + 0.08 * Math.sin((2 * Math.PI * 2.4 * i) / sr));
      }
      for (let t = 0; t < 6.8; t += 0.42) {
        mixInto(out, knock(sr, rng, 95 + rng() * 25, true), t + rng() * 0.03, 0.22, sr);
      }
      for (const at of [0.9, 3.4, 5.6]) {
        const axle = tone(
          0.7,
          sr,
          (t) => 260 + 40 * Math.sin(3 * t) + 8 * Math.sin(70 * t),
          [1, 0.5],
        );
        envelope(axle, 0.15, 0.25, sr);
        mixInto(out, axle, at, 0.08, sr);
      }
      fadeEdges(out, 0.5, 0.8, sr);
      return out;
    },
  },
  'snd-camp-fire': {
    bus: 'ambient',
    gain: 0.45,
    refDistance: 12,
    seconds: 9,
    build: (sr, rng) => fireBed(sr, rng, 9, 90, 0.85),
  },
  'snd-store-door': {
    bus: 'sfx',
    gain: 0.7,
    refDistance: 10,
    seconds: 1.8,
    build: (sr, rng) => {
      const out = buf(1.8, sr);
      mixInto(out, click(sr, rng, 1100, 0.8), 0, 0.8, sr);
      const creak = tone(0.6, sr, (t) => 340 - 150 * t + 10 * Math.sin(80 * t), [1, 0.6, 0.3]);
      envelope(creak, 0.05, 0.22, sr);
      mixInto(out, creak, 0.08, 0.2, sr);
      // The shop bell on its spring.
      [2350, 3520].forEach((f, k) => {
        const p = tone(1, sr, () => f * (1 + rng() * 0.003));
        envelope(p, 0, 0.3 / (k + 1) + 0.05, sr);
        mixInto(out, p, 0.2, 0.22, sr);
      });
      mixInto(out, knock(sr, rng, 105, true), 0.85, 0.6, sr);
      return out;
    },
  },
  // Act IV, M13 to M15
  'snd-ship-gun': {
    bus: 'sfx',
    gain: 0.95,
    refDistance: 120,
    seconds: 4,
    build: (sr, rng) => lowpass(cannon(sr, rng, 4), 2000, sr),
  },
  'snd-ship-impact': {
    bus: 'sfx',
    gain: 0.85,
    refDistance: 60,
    seconds: 2.4,
    build: (sr, rng) => {
      const out = buf(2.4, sr);
      const boom = tone(1.2, sr, (t) => 48 + 50 * Math.exp(-t / 0.06), [1, 0.4]);
      envelope(boom, 0, 0.3, sr);
      mixInto(out, boom, 0, 1.2, sr);
      const crash = lowpass(noise(Math.floor(1.6 * sr), rng), 900, sr);
      envelope(crash, 0, 0.35, sr);
      mixInto(out, crash, 0.02, 2, sr);
      for (const [at, f] of [
        [0.4, 130],
        [0.7, 160],
        [1.1, 120],
      ] as const)
        mixInto(out, knock(sr, rng, f, true), at, 0.5, sr);
      mixInto(out, grains(sr, rng, 1, 800, 4000, 90), 0.1, 0.4, sr);
      return out;
    },
  },
  'snd-drum-advance': {
    bus: 'sfx',
    gain: 0.8,
    refDistance: 50,
    seconds: 6,
    build: (sr, rng) => drumRun(sr, rng, 6, 4.2, 4),
  },
  'snd-wall-melee': {
    bus: 'sfx',
    gain: 0.8,
    refDistance: 40,
    seconds: 6,
    build: (sr, rng) => {
      // Steel on steel, wood on wood and men grunting, under a rising and falling roar.
      const out = shout(sr, rng, 6, 9, 1900);
      scale(out, 0.7);
      for (let k = 0; k < 34; k++) {
        const f = 1200 + rng() * 2800;
        const ring = tone(0.3, sr, () => f * (1 + rng() * 0.003), [1, 0.4]);
        envelope(ring, 0, 0.03 + rng() * 0.06, sr);
        mixInto(out, ring, rng() * 5.6, 0.1 + rng() * 0.2, sr);
      }
      for (let k = 0; k < 14; k++)
        mixInto(out, knock(sr, rng, 100 + rng() * 80, true), rng() * 5.6, 0.18 + rng() * 0.2, sr);
      return out;
    },
  },
  'snd-fire-town': {
    bus: 'ambient',
    gain: 0.55,
    refDistance: 60,
    seconds: 10,
    build: (sr, rng) => {
      const out = fireBed(sr, rng, 10, 160, 1.5);
      const roar = lowpass(noise(Math.floor(10 * sr), rng), 380, sr);
      for (let i = 0; i < roar.length; i++) {
        roar[i] = roar[i]! * (0.5 + 0.5 * Math.sin((2 * Math.PI * 0.3 * i) / sr));
      }
      mixInto(out, roar, 0, 0.35, sr);
      // Timbers going.
      for (const at of [2.3, 6.4, 8.1]) mixInto(out, knock(sr, rng, 90, true), at, 0.5, sr);
      return out;
    },
  },
  'snd-lap-water': {
    bus: 'ambient',
    gain: 0.45,
    refDistance: 10,
    seconds: 8,
    build: (sr, rng) => {
      // Small waves against a hull at night: soft slaps on a slow swell.
      const out = lowpass(noise(Math.floor(8 * sr), rng), 450, sr);
      for (let i = 0; i < out.length; i++) {
        out[i] = out[i]! * (0.1 + 0.08 * Math.sin((2 * Math.PI * 0.22 * i) / sr));
      }
      for (let k = 0; k < 13; k++) {
        mixInto(out, splash(sr, rng, 0.35 + rng() * 0.3), rng() * 7.4, 0.5, sr);
      }
      fadeEdges(out, 0.8, 0.8, sr);
      return out;
    },
  },
  'snd-voices-stairs': {
    bus: 'sfx',
    gain: 0.5,
    refDistance: 12,
    seconds: 5,
    build: (sr, rng) => {
      // Muffled men on stairs: footfalls on boards under a hushed murmur.
      const out = murmurBed(sr, rng, 5, 1100, 4, 0.7);
      for (let k = 0; k < 10; k++)
        mixInto(out, knock(sr, rng, 90 + rng() * 25, true), 0.2 + k * 0.46, 0.45, sr);
      lowpass(out, 1500, sr);
      return out;
    },
  },
  'snd-shovels-far': {
    bus: 'ambient',
    gain: 0.4,
    refDistance: 80,
    seconds: 8,
    build: (sr, rng) => {
      // Spades biting gravel and tipping it, a long way off.
      const out = buf(8, sr);
      for (let k = 0; k < 11; k++) {
        const at = 0.3 + k * 0.7 + rng() * 0.15;
        const bite = bandpass(noise(Math.floor(0.25 * sr), rng), 700, 3200, sr);
        envelope(bite, 0.02, 0.07, sr);
        mixInto(out, bite, at, 0.8, sr);
        mixInto(out, knock(sr, rng, 150, false), at + 0.28, 0.25, sr);
      }
      lowpass(out, 2200, sr);
      fadeEdges(out, 0.4, 0.6, sr);
      return out;
    },
  },

  // Act V and the winter missions
  'snd-ice-scrape': {
    bus: 'sfx',
    gain: 0.55,
    refDistance: 25,
    seconds: 5,
    build: (sr, rng) => {
      // A boat's side against floes: a dry groan with a gritty scrape and a few hard knocks.
      const out = buf(5, sr);
      for (const [at, len] of [
        [0.2, 1.6],
        [2.6, 1.9],
      ] as const) {
        const grit = bandpass(noise(Math.floor(len * sr), rng), 400, 3000, sr);
        for (let i = 0; i < grit.length; i++) {
          const x = i / grit.length;
          grit[i] = grit[i]! * Math.sin(Math.PI * x) ** 2 * (0.6 + 0.4 * Math.sin(70 * x));
        }
        mixInto(out, grit, at, 0.8, sr);
        const groan = tone(len, sr, (t) => 120 + 40 * t + 6 * Math.sin(33 * t), [1, 0.5]);
        envelope(groan, len * 0.3, len * 0.3, sr);
        mixInto(out, groan, at, 0.22, sr);
      }
      for (const at of [1.9, 4.6]) mixInto(out, knock(sr, rng, 150, true), at, 0.9, sr);
      return out;
    },
  },
  'snd-sleet-wind': {
    bus: 'ambient',
    gain: 0.55,
    refDistance: 60,
    seconds: 10,
    build: (sr, rng) => {
      const out = wind(sr, rng, 10, 250, 1700, 0.13);
      scale(out, 0.7);
      mixInto(out, grains(sr, rng, 10, 3000, 8000, 80), 0, 0.25, sr);
      fadeEdges(out, 0.8, 0.8, sr);
      return out;
    },
  },
  'snd-canister': {
    bus: 'sfx',
    gain: 0.95,
    refDistance: 90,
    seconds: 3.4,
    build: (sr, rng) => {
      // A gun, then the sleet of iron through trees and over the ground.
      const out = buf(3.4, sr);
      mixInto(out, cannon(sr, rng, 3), 0, 1, sr);
      const hail = highpass(noise(Math.floor(1.4 * sr), rng), 2500, sr);
      envelope(hail, 0.01, 0.35, sr);
      mixInto(out, hail, 0.12, 0.6, sr);
      for (let k = 0; k < 22; k++)
        mixInto(
          out,
          click(sr, rng, 1800 + rng() * 2600, 0.5),
          0.15 + Math.pow(rng(), 1.5) * 1.5,
          0.35,
          sr,
        );
      return out;
    },
  },
  'snd-window-break': {
    bus: 'sfx',
    gain: 0.7,
    refDistance: 20,
    seconds: 1.6,
    build: (sr, rng) => {
      const out = buf(1.6, sr);
      mixInto(out, knock(sr, rng, 200, true), 0, 0.6, sr);
      const burst = highpass(noise(Math.floor(0.25 * sr), rng), 2600, sr);
      envelope(burst, 0, 0.045, sr);
      mixInto(out, burst, 0.02, 1.1, sr);
      for (let k = 0; k < 18; k++) {
        const f = 2400 + rng() * 4800;
        const p = tone(0.2, sr, () => f);
        envelope(p, 0, 0.03 + rng() * 0.04, sr);
        mixInto(out, p, 0.08 + Math.pow(rng(), 1.5) * 1.2, 0.1 + rng() * 0.2, sr);
      }
      return out;
    },
  },
  'snd-drum-alarm': {
    bus: 'sfx',
    gain: 0.85,
    refDistance: 70,
    seconds: 4,
    build: (sr, rng) => drumRun(sr, rng, 4, 9, 3, 1.1),
  },
  'snd-drum-ground': {
    bus: 'sfx',
    gain: 0.8,
    refDistance: 70,
    seconds: 4,
    build: (sr, rng) => {
      // Three strokes and a pause, over and again.
      const out = buf(4, sr);
      for (let c = 0; c < 3; c++) {
        const at = 0.1 + c * 1.3;
        for (let k = 0; k < 3; k++)
          mixInto(out, drumHit(sr, rng, k === 2 ? 1.1 : 0.7), at + k * 0.2, 1, sr);
      }
      fadeEdges(out, 0.05, 0.4, sr);
      return out;
    },
  },

  // Act VI, M24 and the harbour
  'snd-crowd-cheer': {
    bus: 'sfx',
    gain: 0.8,
    refDistance: 50,
    seconds: 5,
    build: (sr, rng) => shout(sr, rng, 5, 18, 3000),
  },
  'snd-guns-thirteen': {
    bus: 'sfx',
    gain: 0.95,
    refDistance: 150,
    seconds: 15,
    build: (sr, rng) => {
      // A salute of thirteen, one gun every second, each a little different.
      const out = buf(15, sr);
      for (let k = 0; k < 13; k++)
        mixInto(
          out,
          lowpass(cannon(sr, rng, 2.6), 2200, sr),
          0.2 + k * 1.05,
          0.8 + rng() * 0.25,
          sr,
        );
      return out;
    },
  },
  'snd-hammer-nails': {
    bus: 'sfx',
    gain: 0.55,
    refDistance: 20,
    seconds: 5,
    build: (sr, rng) => {
      const out = buf(5, sr);
      // A carpenter driving nails: three blows to a nail, the last ringing on the iron.
      for (let n = 0; n < 5; n++) {
        const at = 0.1 + n * 0.95;
        for (let k = 0; k < 3; k++) {
          mixInto(out, knock(sr, rng, 170 + k * 25, false), at + k * 0.19, 0.7, sr);
          mixInto(out, click(sr, rng, 2600 + k * 350, 0.7), at + k * 0.19, 0.5, sr);
        }
      }
      fadeEdges(out, 0.05, 0.3, sr);
      return out;
    },
  },
  'snd-ledger-pen': {
    bus: 'sfx',
    gain: 0.35,
    refDistance: 3,
    seconds: 4,
    build: (sr, rng) => {
      // A quill on rag paper: short dry scratches with pauses, a dip in the well.
      const out = buf(4, sr);
      for (const [at, len] of [
        [0.1, 0.5],
        [0.75, 0.35],
        [1.3, 0.6],
        [2.2, 0.4],
        [2.8, 0.7],
      ] as const) {
        const s = highpass(noise(Math.floor(len * sr), rng), 2600, sr);
        for (let i = 0; i < s.length; i++) {
          const x = i / s.length;
          s[i] = s[i]! * Math.sin(Math.PI * x) * (0.5 + 0.5 * Math.sin(55 * x + at));
        }
        mixInto(out, s, at, 0.5, sr);
      }
      mixInto(out, click(sr, rng, 900, 0.5), 2.05, 0.5, sr);
      return out;
    },
  },
  'snd-wind-harbour': {
    bus: 'ambient',
    gain: 0.5,
    refDistance: 80,
    seconds: 10,
    build: (sr, rng) => {
      const out = wind(sr, rng, 10, 220, 1400, 0.09);
      scale(out, 0.6);
      for (const [at, base] of [
        [2.1, 1500],
        [6.8, 1650],
      ] as const)
        mixInto(out, gull(sr, rng, base), at, 0.25, sr);
      mixInto(out, splash(sr, rng, 0.2), 4.4, 0.5, sr);
      mixInto(out, bell(sr, rng, 520, [3.6, 4.2], 10, 3000), 0, 0.12, sr);
      fadeEdges(out, 0.9, 0.9, sr);
      return out;
    },
  },

  // M16 Oriskany
  'snd-thunder': {
    bus: 'sfx',
    gain: 0.9,
    refDistance: 150,
    seconds: 6,
    build: (sr, rng) => {
      const out = buf(6, sr);
      const roll = lowpass(lowpass(noise(Math.floor(5.5 * sr), rng), 160, sr), 160, sr);
      for (let i = 0; i < roll.length; i++) {
        const t = i / sr;
        roll[i] = roll[i]! * (0.5 + 0.5 * Math.sin(2 * Math.PI * 1.1 * t) ** 2);
      }
      envelope(roll, 0.4, 2.2, sr);
      mixInto(out, roll, 0, 6, sr);
      const crack = highpass(noise(Math.floor(0.6 * sr), rng), 700, sr);
      envelope(crack, 0, 0.1, sr);
      mixInto(out, crack, 0, 0.9, sr);
      return out;
    },
  },
  'snd-wagons': {
    bus: 'sfx',
    gain: 0.6,
    refDistance: 50,
    seconds: 8,
    build: (sr, rng) => {
      // A column of wagons: several wheels out of step, harness and iron.
      const out = buf(8, sr);
      for (let w = 0; w < 4; w++) {
        const lane = lowpass(noise(Math.floor(8 * sr), rng), 400, sr);
        const rate = 2 + w * 0.37;
        for (let i = 0; i < lane.length; i++)
          lane[i] = lane[i]! * (0.1 + 0.08 * Math.sin((2 * Math.PI * rate * i) / sr + w));
        mixInto(out, lane, 0, 0.7, sr);
        for (let t = rng() * 0.4; t < 7.6; t += 0.5 + w * 0.05)
          mixInto(out, knock(sr, rng, 90 + rng() * 30, true), t, 0.12, sr);
      }
      for (let k = 0; k < 7; k++)
        mixInto(out, click(sr, rng, 1200 + rng() * 900, 0.4), rng() * 7.5, 0.25, sr);
      fadeEdges(out, 0.8, 0.8, sr);
      return out;
    },
  },
  'snd-creek': {
    bus: 'ambient',
    gain: 0.45,
    refDistance: 8,
    seconds: 9,
    build: (sr, rng) => {
      const out = grains(sr, rng, 9, 600, 3200, 12);
      scale(out, 0.55);
      for (let i = 0; i < 55; i++) {
        const f = 450 + rng() * 650;
        const b = tone(0.08, sr, (t) => f * (1 + 2.2 * t));
        envelope(b, 0, 0.02, sr);
        mixInto(out, b, rng() * 8.8, 0.1 + rng() * 0.12, sr);
      }
      fadeEdges(out, 0.8, 0.8, sr);
      return out;
    },
  },
  'snd-melee-close': {
    bus: 'sfx',
    gain: 0.8,
    refDistance: 30,
    seconds: 5,
    build: (sr, rng) => {
      // Hand to hand: hatchets and gun butts on wood, dull blows, shouts over the top.
      const out = shout(sr, rng, 5, 6, 1700);
      scale(out, 0.6);
      for (let k = 0; k < 20; k++)
        mixInto(
          out,
          knock(sr, rng, 85 + rng() * 90, rng() < 0.5),
          rng() * 4.6,
          0.25 + rng() * 0.35,
          sr,
        );
      for (let k = 0; k < 8; k++) {
        const f = 1500 + rng() * 2000;
        const ring = tone(0.25, sr, () => f, [1, 0.4]);
        envelope(ring, 0, 0.04, sr);
        mixInto(out, ring, rng() * 4.6, 0.12, sr);
      }
      return out;
    },
  },
  'snd-musket-ragged': {
    bus: 'sfx',
    gain: 0.95,
    refDistance: 70,
    seconds: 6,
    build: (sr, rng) => salvo(sr, rng, 26, 5, 6, 3600),
  },
  'snd-wounded-calls': {
    bus: 'ambient',
    gain: 0.35,
    refDistance: 30,
    seconds: 8,
    build: (sr, rng) => {
      // Far voices calling across a wood: a few long glides, nothing near, no words.
      const out = murmurBed(sr, rng, 8, 900, 3, 0.25);
      for (const [at, f0] of [
        [1.2, 230],
        [4.1, 190],
        [6.2, 260],
      ] as const) {
        const call = saw(0.9, sr, (t) => f0 * (1 + 0.18 * Math.sin(Math.PI * t) - 0.2 * t), 8);
        bandpass(call, 280, 1500, sr);
        envelope(call, 0.15, 0.3, sr);
        mixInto(out, call, at, 0.2, sr);
      }
      lowpass(out, 1400, sr);
      return out;
    },
  },

  // M17 Bemis Heights
  'snd-rifle-crack': {
    bus: 'sfx',
    gain: 0.9,
    refDistance: 90,
    seconds: 2.6,
    build: (sr, rng) => {
      // One sharp report with a long echo off the hill: a rifle, not a musket.
      const out = buf(2.6, sr);
      mixInto(out, shot(sr, rng, 1.2, 1.5, 0.5), 0, 1, sr);
      return echo(out, 0.33, 0.35, sr, 3);
    },
  },
  'snd-wheat-rustle': {
    bus: 'ambient',
    gain: 0.4,
    refDistance: 25,
    seconds: 8,
    build: (sr, rng) => {
      const out = wind(sr, rng, 8, 1500, 6500, 0.12);
      scale(out, 0.5);
      mixInto(out, grains(sr, rng, 8, 2500, 7000, 30), 0, 0.3, sr);
      fadeEdges(out, 0.8, 0.8, sr);
      return out;
    },
  },
  'snd-guns-balcarres': {
    bus: 'sfx',
    gain: 0.95,
    refDistance: 150,
    seconds: 9,
    build: (sr, rng) => {
      const out = buf(9, sr);
      for (let k = 0; k < 6; k++)
        mixInto(
          out,
          lowpass(cannon(sr, rng, 3), 2400, sr),
          0.2 + k * 1.35 + rng() * 0.3,
          0.7 + rng() * 0.3,
          sr,
        );
      mixInto(out, salvo(sr, rng, 14, 8, 9, 3000, 0.7), 0, 0.5, sr);
      return out;
    },
  },
  'snd-huzza-assault': {
    bus: 'sfx',
    gain: 0.85,
    refDistance: 80,
    seconds: 5,
    build: (sr, rng) => {
      const out = shout(sr, rng, 5, 22, 2800);
      mixInto(out, salvo(sr, rng, 10, 4, 5, 3200, 0.7), 0.4, 0.4, sr);
      return out;
    },
  },

  // M18 Valley Forge
  'snd-axe-chop': {
    bus: 'sfx',
    gain: 0.7,
    refDistance: 40,
    seconds: 6,
    build: (sr, rng) => {
      const out = buf(6, sr);
      for (let k = 0; k < 7; k++) {
        const at = 0.2 + k * 0.82 + rng() * 0.05;
        mixInto(out, knock(sr, rng, 120 + rng() * 30, true), at, 1, sr);
        const bite = bandpass(noise(Math.floor(0.08 * sr), rng), 1200, 4500, sr);
        envelope(bite, 0, 0.02, sr);
        mixInto(out, bite, at, 0.5, sr);
        // The wood's own answer, a short ring from the log.
        const ring = tone(0.4, sr, () => 250 + rng() * 10, [1, 0.5]);
        envelope(ring, 0, 0.1, sr);
        mixInto(out, ring, at + 0.02, 0.15, sr);
      }
      return echo(out, 0.2, 0.25, sr, 2);
    },
  },
  'snd-cough': {
    bus: 'sfx',
    gain: 0.5,
    refDistance: 12,
    seconds: 4,
    build: (sr, rng) => {
      const out = buf(4, sr);
      // Winter coughs, a few and spaced, wet and low.
      for (const [at, n] of [
        [0.2, 3],
        [2.2, 2],
      ] as const)
        for (let k = 0; k < n; k++) {
          const hack = saw(0.16, sr, (t) => 150 - 60 * t, 10);
          mixInto(hack, noise(hack.length, rng), 0, 0.5, sr);
          bandpass(hack, 250, 2200, sr);
          envelope(hack, 0.005, 0.06, sr);
          mixInto(out, hack, at + k * 0.3, 0.8, sr);
        }
      return lowpass(out, 2500, sr);
    },
  },
  'snd-roof-drip': {
    bus: 'ambient',
    gain: 0.35,
    refDistance: 6,
    seconds: 8,
    build: (sr, rng) => {
      const out = drips(sr, rng, 8, 30, 700, 1600);
      mixInto(out, lowpass(noise(out.length, rng), 500, sr), 0, 0.03, sr);
      return out;
    },
  },
  'snd-creek-ice': {
    bus: 'ambient',
    gain: 0.4,
    refDistance: 8,
    seconds: 9,
    build: (sr, rng) => {
      // A creek under ice: muffled water with the ice ticking and a long crack now and then.
      const out = grains(sr, rng, 9, 300, 1800, 8);
      scale(out, 0.4);
      for (let k = 0; k < 14; k++)
        mixInto(out, click(sr, rng, 2200 + rng() * 2200, 0.4), rng() * 8.6, 0.3, sr);
      for (const at of [2.7, 6.9]) {
        const crack = tone(0.6, sr, (t) => 900 * Math.exp(-3 * t) + 200, [1, 0.5]);
        envelope(crack, 0, 0.12, sr);
        mixInto(out, crack, at, 0.35, sr);
      }
      fadeEdges(out, 0.8, 0.8, sr);
      return out;
    },
  },

  // M19 Monmouth
  'snd-cannon-duel': {
    bus: 'sfx',
    gain: 0.95,
    refDistance: 200,
    seconds: 12,
    build: (sr, rng) => {
      const out = buf(12, sr);
      for (let k = 0; k < 9; k++)
        mixInto(
          out,
          lowpass(cannon(sr, rng, 3), 2300, sr),
          0.2 + k * 1.2 + rng() * 0.4,
          0.55 + rng() * 0.45,
          sr,
        );
      return out;
    },
  },
  'snd-rail-splinter': {
    bus: 'sfx',
    gain: 0.75,
    refDistance: 25,
    seconds: 1.8,
    build: (sr, rng) => {
      const out = buf(1.8, sr);
      mixInto(out, knock(sr, rng, 110, true), 0, 1.1, sr);
      const split = highpass(noise(Math.floor(0.5 * sr), rng), 900, sr);
      envelope(split, 0.01, 0.12, sr);
      mixInto(out, split, 0.02, 0.9, sr);
      for (let k = 0; k < 9; k++)
        mixInto(
          out,
          knock(sr, rng, 150 + rng() * 120, true),
          0.2 + Math.pow(rng(), 1.4) * 1.2,
          0.2,
          sr,
        );
      return out;
    },
  },
  'snd-water-fill': {
    bus: 'sfx',
    gain: 0.55,
    refDistance: 8,
    seconds: 4,
    build: (sr, rng) => {
      // A bucket filling at a well: the rope, the splash, the glug that rises in pitch.
      const out = buf(4, sr);
      const rope = bandpass(noise(Math.floor(0.9 * sr), rng), 800, 3000, sr);
      envelope(rope, 0.1, 0.3, sr);
      mixInto(out, rope, 0, 0.3, sr);
      mixInto(out, splash(sr, rng, 0.8), 0.9, 1, sr);
      for (let k = 0; k < 14; k++) {
        const f = 300 + k * 38;
        const g2 = tone(0.09, sr, (t) => f * (1 + 2 * t));
        envelope(g2, 0, 0.025, sr);
        mixInto(out, g2, 1.3 + k * 0.12, 0.3, sr);
      }
      mixInto(out, grains(sr, rng, 1.9, 700, 3500, 20), 1.2, 0.3, sr);
      return out;
    },
  },
  'snd-water-pour': {
    bus: 'sfx',
    gain: 0.5,
    refDistance: 8,
    seconds: 3,
    build: (sr, rng) => {
      const out = grains(sr, rng, 3, 900, 4200, 25);
      envelope(out, 0.15, 1.2, sr);
      for (let k = 0; k < 18; k++) {
        const f = 600 + rng() * 700;
        const g2 = tone(0.07, sr, (t) => f * (1 + 2 * t));
        envelope(g2, 0, 0.02, sr);
        mixInto(out, g2, 0.1 + rng() * 2.2, 0.12, sr);
      }
      fadeEdges(out, 0.1, 0.4, sr);
      return out;
    },
  },

  // M20 Camden
  'snd-night-pines': {
    bus: 'ambient',
    gain: 0.35,
    refDistance: 50,
    seconds: 12,
    build: (sr, rng) => {
      const out = wind(sr, rng, 12, 180, 800, 0.06);
      scale(out, 0.5);
      // Insects, a nightjar's three notes, and the odd branch.
      const bugs = tone(12, sr, (t) => 3600 + 120 * Math.sin(0.5 * t));
      for (let i = 0; i < bugs.length; i++) {
        const t = i / sr;
        bugs[i] =
          bugs[i]! *
          Math.max(0, Math.sin(2 * Math.PI * 9 * t)) ** 4 *
          (0.6 + 0.4 * Math.sin(0.7 * t));
      }
      mixInto(out, bugs, 0, 0.04, sr);
      for (let n = 0; n < 3; n++) {
        const c = tone(0.25, sr, (t) => 900 + 300 * n - 400 * t, [1, 0.3]);
        envelope(c, 0.02, 0.08, sr);
        mixInto(out, c, 5.2 + n * 0.45, 0.08, sr);
      }
      mixInto(out, knock(sr, rng, 220, true), 9.1, 0.1, sr);
      fadeEdges(out, 1, 1, sr);
      return out;
    },
  },
  'snd-cannon-six': {
    bus: 'sfx',
    gain: 0.95,
    refDistance: 130,
    seconds: 14,
    build: (sr, rng) => {
      const out = buf(14, sr);
      for (let k = 0; k < 6; k++)
        mixInto(
          out,
          lowpass(cannon(sr, rng, 3), 2300, sr),
          0.2 + k * 2.1 + rng() * 0.3,
          0.8 + rng() * 0.2,
          sr,
        );
      return out;
    },
  },
  'snd-groan': {
    bus: 'sfx',
    gain: 0.4,
    refDistance: 10,
    seconds: 2.4,
    build: (sr, rng) => {
      // A single low groan, far off and short: one tired voice.
      const g = saw(1.6, sr, (t) => 120 - 28 * t + 4 * Math.sin(9 * t), 9);
      bandpass(g, 160, 1100, sr);
      mixInto(g, noise(g.length, rng), 0, 0.12, sr);
      lowpass(g, 1100, sr);
      envelope(g, 0.35, 0.5, sr);
      const out = buf(2.4, sr);
      mixInto(out, g, 0.2, 1, sr);
      return out;
    },
  },

  // M21 Kings Mountain
  'snd-yell-climb': {
    bus: 'sfx',
    gain: 0.8,
    refDistance: 70,
    seconds: 5,
    build: (sr, rng) => {
      // A line of men climbing and calling to each other, boots on stone.
      const out = shout(sr, rng, 5, 12, 2600);
      for (let k = 0; k < 18; k++)
        mixInto(out, knock(sr, rng, 110 + rng() * 80, rng() < 0.4), rng() * 4.6, 0.12, sr);
      return out;
    },
  },
  'snd-whistle-silver': {
    bus: 'sfx',
    gain: 0.6,
    refDistance: 120,
    seconds: 4,
    build: (sr, rng) => {
      // A commander's whistle in blasts: a high pea whistle, short and long.
      const out = buf(4, sr);
      for (const [at, len] of [
        [0.2, 0.35],
        [0.7, 0.35],
        [1.5, 1.1],
        [3, 0.5],
      ] as const) {
        const w = tone(len, sr, (t) => 2650 + 120 * Math.sin(55 * t) + 150 * t, [1, 0.2]);
        mixInto(w, bandpass(noise(w.length, rng), 2200, 5200, sr), 0, 0.35, sr);
        envelope(w, 0.02, len * 0.7, sr);
        mixInto(out, w, at, 0.7, sr);
      }
      return out;
    },
  },
  'snd-bayonet-rock': {
    bus: 'sfx',
    gain: 0.7,
    refDistance: 25,
    seconds: 2.6,
    build: (sr, rng) => {
      // Steel on stone: scrapes and bright rings, a boot slipping.
      const out = buf(2.6, sr);
      for (let k = 0; k < 9; k++) {
        const at = 0.1 + k * 0.27 + rng() * 0.05;
        const f = 1700 + rng() * 2400;
        const ring = tone(0.5, sr, () => f * (1 + rng() * 0.002), [1, 0.4, 0.2]);
        envelope(ring, 0, 0.1 + rng() * 0.15, sr);
        mixInto(out, ring, at, 0.35, sr);
        mixInto(out, click(sr, rng, f, 0.8), at, 0.5, sr);
      }
      mixInto(out, bandpass(noise(Math.floor(0.7 * sr), rng), 900, 5000, sr), 0.3, 0.2, sr);
      return out;
    },
  },
  'snd-volley-ragged': {
    bus: 'sfx',
    gain: 0.95,
    refDistance: 70,
    seconds: 4,
    build: (sr, rng) => salvo(sr, rng, 22, 2.6, 4, 3600),
  },
  'snd-woods-drip': {
    bus: 'ambient',
    gain: 0.35,
    refDistance: 30,
    seconds: 10,
    build: (sr, rng) => {
      const out = wind(sr, rng, 10, 200, 900, 0.07);
      scale(out, 0.35);
      mixInto(out, drips(sr, rng, 10, 28, 500, 1500), 0, 0.5, sr);
      fadeEdges(out, 1, 1, sr);
      return out;
    },
  },

  // M22 Cowpens
  'snd-camp-night': {
    bus: 'ambient',
    gain: 0.4,
    refDistance: 40,
    seconds: 12,
    build: (sr, rng) => {
      const out = fireBed(sr, rng, 12, 70, 0.55);
      mixInto(out, murmurBed(sr, rng, 12, 900, 5, 0.55), 0, 0.7, sr);
      const crickets = tone(12, sr, (t) => 4200 + 90 * Math.sin(0.4 * t));
      for (let i = 0; i < crickets.length; i++) {
        const t = i / sr;
        crickets[i] =
          crickets[i]! *
          Math.max(0, Math.sin(2 * Math.PI * 12 * t)) ** 3 *
          (0.5 + 0.5 * Math.sin(0.9 * t));
      }
      mixInto(out, crickets, 0, 0.04, sr);
      mixInto(out, knock(sr, rng, 150, true), 7.7, 0.15, sr);
      fadeEdges(out, 1, 1, sr);
      return out;
    },
  },
  'snd-grasshopper-gun': {
    bus: 'sfx',
    gain: 0.85,
    refDistance: 90,
    seconds: 4,
    build: (sr, rng) => {
      // A light three-pounder: a flat, sharp bang, not the deep boom of a field gun.
      const out = buf(4, sr);
      mixInto(out, highpass(cannon(sr, rng, 2.2), 120, sr), 0, 1, sr);
      mixInto(out, highpass(cannon(sr, rng, 2.2), 120, sr), 1.9, 0.9, sr);
      return lowpass(out, 3200, sr);
    },
  },
  'snd-bagpipes-distant': {
    bus: 'sfx',
    gain: 0.5,
    refDistance: 140,
    seconds: 9,
    build: (sr) => {
      // Highland pipes a long way off: a steady drone under a bright chanter, a few notes in an
      // open pattern (no tune a listener could name).
      const n = 9;
      const out = buf(n, sr);
      for (const f of [55, 110, 110.6]) {
        const d = saw(n, sr, () => f, 14);
        lowpass(d, 900, sr);
        mixInto(out, d, 0, 0.16, sr);
      }
      const notes: ReadonlyArray<readonly [number, number]> = [
        [69, 0.5],
        [71, 0.25],
        [73, 0.75],
        [71, 0.25],
        [69, 0.5],
        [66, 0.25],
        [69, 1],
        [71, 0.5],
        [73, 0.25],
        [74, 0.75],
        [73, 0.25],
        [71, 0.5],
        [69, 1.2],
      ];
      let at = 0.4;
      for (const [m, beats] of notes) {
        const f = midiHz(m);
        const c = saw(beats * 0.9, sr, () => f, 12);
        bandpass(c, 500, 3600, sr);
        envelope(c, 0.01, beats * 0.7, sr);
        mixInto(out, c, at, 0.35, sr);
        at += beats * 0.9;
      }
      lowpass(out, 3000, sr);
      fadeEdges(out, 0.5, 0.8, sr);
      return out;
    },
  },
  'snd-bugle-charge': {
    bus: 'sfx',
    gain: 0.65,
    refDistance: 120,
    seconds: 5,
    build: (sr) => {
      // A cavalry trumpet call on the open notes of the horn.
      const out = buf(5, sr);
      const seq: ReadonlyArray<readonly [number, number]> = [
        [60, 0.25],
        [67, 0.25],
        [72, 0.5],
        [72, 0.25],
        [67, 0.25],
        [72, 0.25],
        [76, 0.25],
        [79, 1],
        [79, 0.2],
        [76, 0.2],
        [79, 1.2],
      ];
      let at = 0.1;
      for (const [m, beats] of seq) {
        const f = midiHz(m);
        const len = beats * 0.7 + 0.1;
        const t = saw(len, sr, (x) => f * (1 + 0.003 * Math.sin(30 * x)), 9);
        bandpass(t, f * 0.7, f * 5, sr);
        envelope(t, 0.015, len * 0.6, sr);
        mixInto(out, t, at, 0.5, sr);
        at += beats * 0.7;
      }
      return echo(out, 0.3, 0.2, sr, 2);
    },
  },

  // M23 Yorktown
  'snd-bombard-distant': {
    bus: 'sfx',
    gain: 0.9,
    refDistance: 250,
    seconds: 16,
    build: (sr, rng) => {
      // Siege guns miles away: low thumps in no order.
      const out = buf(16, sr);
      for (let k = 0; k < 14; k++) {
        const at = 0.2 + k * 1.05 + rng() * 0.6;
        const g2 = lowpass(lowpass(cannon(sr, rng, 3), 320, sr), 320, sr);
        mixInto(out, g2, at, 0.4 + rng() * 0.6, sr);
      }
      return out;
    },
  },
  'snd-shells-signal': {
    bus: 'sfx',
    gain: 0.85,
    refDistance: 200,
    seconds: 6,
    build: (sr, rng) => {
      // Two shells for the signal: a thump, a rising hiss, and the burst high up.
      const out = buf(6, sr);
      for (const at of [0.2, 3.2]) {
        mixInto(out, lowpass(cannon(sr, rng, 1.6), 900, sr), at, 0.9, sr);
        const hiss = tone(1.4, sr, (t) => 900 + 700 * t);
        mixInto(hiss, noise(hiss.length, rng), 0, 0.5, sr);
        bandpass(hiss, 800, 3800, sr);
        envelope(hiss, 0.3, 0.8, sr);
        mixInto(out, hiss, at + 0.15, 0.25, sr);
        mixInto(out, lowpass(shot(sr, rng, 1.6, 0.5, 1.4), 1500, sr), at + 1.7, 0.7, sr);
      }
      return out;
    },
  },
  'snd-grenade-crack': {
    bus: 'sfx',
    gain: 0.9,
    refDistance: 60,
    seconds: 2,
    build: (sr, rng) => {
      const out = buf(2, sr);
      mixInto(out, shot(sr, rng, 1.6, 1.6, 1.2), 0, 1, sr);
      mixInto(out, grains(sr, rng, 1.2, 1500, 6000, 100), 0.05, 0.3, sr);
      return echo(out, 0.18, 0.3, sr, 2);
    },
  },
  'snd-cheer-french': {
    bus: 'sfx',
    gain: 0.8,
    refDistance: 70,
    seconds: 6,
    build: (sr, rng) => {
      // Many voices and a few hats in the air: higher than the English huzza, more broken.
      const out = cheers(sr, rng, [0, 0.8, 1.9, 3.3], 1.7, 6, 14, 3400);
      for (let k = 0; k < 8; k++) mixInto(out, knock(sr, rng, 180, true), rng() * 5, 0.05, sr);
      return out;
    },
  },
  'snd-drum-march-slow': {
    bus: 'sfx',
    gain: 0.75,
    refDistance: 80,
    seconds: 12,
    build: (sr, rng) => {
      // A slow march, one stroke to the pace, heavier each fourth: the muffled drums of defeat.
      const out = buf(12, sr);
      for (let k = 0, at = 0.2; at < 11.5; k++, at += 0.82) {
        const h = drumHit(sr, rng, k % 4 === 0 ? 1 : 0.65);
        lowpass(h, 1800, sr);
        mixInto(out, h, at, 1, sr);
      }
      fadeEdges(out, 0.1, 0.8, sr);
      return out;
    },
  },
  // Act II, M4 to M6
  'snd-rain-forest': {
    bus: 'ambient',
    gain: 0.45,
    refDistance: 100,
    seconds: 10,
    build: (sr, rng) => {
      // Rain through leaves: a softer hiss than open ground, with big drops falling from the canopy.
      const out = rainBed(sr, rng, 10);
      lowpass(out, 5200, sr);
      mixInto(out, drips(sr, rng, 10, 40, 450, 1100), 0, 0.5, sr);
      return out;
    },
  },
  'snd-rain-heavy': {
    bus: 'ambient',
    gain: 0.6,
    refDistance: 100,
    seconds: 8,
    build: (sr, rng) => {
      const out = rainBed(sr, rng, 8);
      scale(out, 1.6);
      mixInto(out, grains(sr, rng, 8, 2000, 9000, 120), 0, 0.5, sr);
      mixInto(out, lowpass(noise(out.length, rng), 600, sr), 0, 0.08, sr);
      return out;
    },
  },
  'snd-swivel-gun': {
    bus: 'sfx',
    gain: 0.85,
    refDistance: 100,
    seconds: 3,
    build: (sr, rng) => highpass(lowpass(cannon(sr, rng, 3), 3000, sr), 100, sr),
  },
  'snd-gun-fire': {
    // One field-gun round (the gun drill): a single report with a short rolling tail, no volley.
    bus: 'sfx',
    gain: 0.9,
    refDistance: 90,
    seconds: 1.8,
    build: (sr, rng) => highpass(lowpass(cannon(sr, rng, 1.8), 2600, sr), 60, sr),
  },
  'snd-drum-french': {
    bus: 'sfx',
    gain: 0.75,
    refDistance: 90,
    seconds: 5,
    build: (sr, rng) => {
      // A drum calling for a parley: a roll that gathers, then a pause, then two measured strokes.
      const out = drumRun(sr, rng, 5, 11, 5, 0.9);
      for (let i = 0; i < out.length; i++) {
        const t = i / sr;
        if (t > 2.6) out[i] = 0;
      }
      mixInto(out, drumHit(sr, rng, 1.1), 3.2, 1, sr);
      mixInto(out, drumHit(sr, rng, 1.1), 3.9, 1, sr);
      return out;
    },
  },
  'snd-volley-small': {
    bus: 'sfx',
    gain: 0.85,
    refDistance: 60,
    seconds: 2.6,
    build: (sr, rng) => volley(sr, rng, 8, 0.4, { length: 2.6 }),
  },
  'snd-musket-wet': {
    bus: 'sfx',
    gain: 0.7,
    refDistance: 30,
    seconds: 3,
    build: (sr, rng) => {
      // Flash in the pan, the dull fizz of damp powder, and now and then a late weak report.
      const out = buf(3, sr);
      for (const [at, late] of [
        [0.1, false],
        [1.2, true],
        [2.2, false],
      ] as const) {
        mixInto(out, click(sr, rng, 1400, 0.9), at, 0.7, sr);
        const fizz = grains(sr, rng, 0.9, 1800, 7000, 220);
        envelope(fizz, 0.01, 0.35, sr);
        mixInto(out, fizz, at + 0.05, 0.6, sr);
        if (late) mixInto(out, lowpass(shot(sr, rng, 1.1, 0.5, 0.5), 1600, sr), at + 0.7, 0.7, sr);
      }
      return out;
    },
  },
  'snd-trench-water': {
    bus: 'ambient',
    gain: 0.4,
    refDistance: 10,
    seconds: 8,
    build: (sr, rng) => {
      // Water standing in a trench: soft laps, drips from the spoil, a boot sucking in mud.
      const out = lowpass(noise(Math.floor(8 * sr), rng), 400, sr);
      scale(out, 0.2);
      mixInto(out, drips(sr, rng, 8, 22, 500, 1300), 0, 0.6, sr);
      for (const at of [1.5, 4.4, 6.9]) {
        const slurp = bandpass(noise(Math.floor(0.5 * sr), rng), 200, 1200, sr);
        for (let i = 0; i < slurp.length; i++)
          slurp[i] = slurp[i]! * Math.sin((Math.PI * i) / slurp.length) ** 2;
        mixInto(out, slurp, at, 0.7, sr);
        mixInto(out, splash(sr, rng, 0.25), at + 0.45, 0.6, sr);
      }
      fadeEdges(out, 0.6, 0.8, sr);
      return out;
    },
  },
  'snd-drums-fifes': {
    bus: 'sfx',
    gain: 0.75,
    refDistance: 70,
    seconds: 8,
    build: (sr, rng) => {
      // Drums under a fife on a plain marching phrase (a made-up one, in G).
      const out = drumRun(sr, rng, 8, 4, 4, 0.8);
      const phrase: ReadonlyArray<readonly [number, number]> = [
        [79, 0.5],
        [79, 0.5],
        [83, 0.5],
        [86, 0.5],
        [88, 1],
        [86, 0.5],
        [83, 0.5],
        [79, 1],
        [81, 0.5],
        [83, 0.5],
        [79, 1],
        [74, 1],
      ];
      mixInto(out, fife(sr, rng, phrase, 0.28), 0.2, 0.7, sr);
      mixInto(out, fife(sr, rng, phrase, 0.28), 3.9, 0.7, sr);
      return out;
    },
  },
  'snd-volley-heavy': {
    bus: 'sfx',
    gain: 1,
    refDistance: 80,
    seconds: 3,
    build: (sr, rng) => volley(sr, rng, 40, 0.5, { length: 3 }),
  },
  'snd-teams-carts': {
    bus: 'sfx',
    gain: 0.6,
    refDistance: 40,
    seconds: 8,
    build: (sr, rng) => {
      // Teams and carts moving up: hooves under wheels, harness and the odd driver's smack.
      const out = hooves(sr, rng, 8, false);
      scale(out, 0.6);
      const wheels = lowpass(noise(Math.floor(8 * sr), rng), 420, sr);
      for (let i = 0; i < wheels.length; i++)
        wheels[i] = wheels[i]! * (0.12 + 0.08 * Math.sin((2 * Math.PI * 2.1 * i) / sr));
      mixInto(out, wheels, 0, 0.8, sr);
      for (let k = 0; k < 10; k++)
        mixInto(out, click(sr, rng, 1100 + rng() * 800, 0.4), rng() * 7.5, 0.25, sr);
      for (const at of [2.4, 5.7]) mixInto(out, knock(sr, rng, 300, false), at, 0.4, sr);
      fadeEdges(out, 0.8, 0.8, sr);
      return out;
    },
  },
  'snd-river-crossing': {
    bus: 'ambient',
    gain: 0.5,
    refDistance: 30,
    seconds: 9,
    build: (sr, rng) => {
      // A force crossing a ford: wading and splashing under the river's wash, a horse blowing.
      const out = grains(sr, rng, 9, 400, 2800, 10);
      scale(out, 0.5);
      for (let k = 0; k < 24; k++)
        mixInto(out, splash(sr, rng, 0.3 + rng() * 0.4), rng() * 8.3, 0.6, sr);
      for (const at of [2.2, 6.1]) {
        const snort = bandpass(noise(Math.floor(0.4 * sr), rng), 300, 1800, sr);
        envelope(snort, 0.03, 0.12, sr);
        mixInto(out, snort, at, 0.5, sr);
      }
      fadeEdges(out, 0.8, 0.8, sr);
      return out;
    },
  },
  'snd-horses-bolt': {
    bus: 'sfx',
    gain: 0.85,
    refDistance: 50,
    seconds: 5,
    build: (sr, rng) => {
      // Many horses at a gallop going away: a faster stride, then thinning.
      const out = hooves(sr, rng, 5, false);
      const more = hooves(sr, rng, 5, true);
      mixInto(out, more, 0.12, 0.6, sr);
      for (let k = 0; k < 4; k++) {
        const neigh = saw(0.8, sr, (t) => 700 + 500 * Math.sin(Math.PI * t) - 200 * t, 8);
        bandpass(neigh, 500, 3000, sr);
        envelope(neigh, 0.1, 0.25, sr);
        mixInto(out, neigh, 0.3 + k * 1.1, 0.2, sr);
      }
      return out;
    },
  },
  'snd-fire-scattered': {
    bus: 'ambient',
    gain: 0.45,
    refDistance: 40,
    seconds: 10,
    build: (sr, rng) => {
      // Many small fires burning down: crackle without the roar, now and then a settling log.
      const out = fireBed(sr, rng, 10, 120, 0.7);
      for (const at of [1.9, 5.2, 8.3]) mixInto(out, knock(sr, rng, 100, true), at, 0.25, sr);
      return out;
    },
  },
  'snd-night-hill': {
    bus: 'ambient',
    gain: 0.35,
    refDistance: 50,
    seconds: 12,
    build: (sr, rng) => {
      const out = wind(sr, rng, 12, 160, 700, 0.05);
      scale(out, 0.4);
      const crickets = tone(12, sr, (t) => 4000 + 100 * Math.sin(0.3 * t));
      for (let i = 0; i < crickets.length; i++) {
        const t = i / sr;
        crickets[i] =
          crickets[i]! *
          Math.max(0, Math.sin(2 * Math.PI * 11 * t)) ** 3 *
          (0.5 + 0.5 * Math.sin(0.6 * t));
      }
      mixInto(out, crickets, 0, 0.05, sr);
      // A dog on a far farm, and an owl.
      BARK_PITCH.forEach((p, i) => {
        const bark = saw(0.2, sr, (t) => p * (1 - 0.3 * (t / 0.2)), 12);
        bandpass(bark, 500, 1700, sr);
        envelope(bark, 0.01, 0.07, sr);
        mixInto(out, bark, 7 + i * 0.4, 0.06, sr);
      });
      for (const at of [3.1, 3.9]) {
        const hoot = tone(0.45, sr, (t) => 420 - 60 * t, [1, 0.2]);
        envelope(hoot, 0.08, 0.15, sr);
        mixInto(out, hoot, at, 0.1, sr);
      }
      fadeEdges(out, 1, 1, sr);
      return out;
    },
  },
};

/** Sounds for the player's musket events (kept here so the id list has one home). */
export const WEAPON_SOUND_IDS = Object.keys(SPECS).filter((id) => id.startsWith('wpn-'));

/** Every id this library can play. */
export const SOUND_IDS: readonly string[] = Object.keys(SPECS);

const cache = new Map<string, SoundRecipe>();

/** The recipe for an id, or undefined for an id the library does not know. */
export function getRecipe(id: string): SoundRecipe | undefined {
  const hit = cache.get(id);
  if (hit) return hit;
  const spec = SPECS[id];
  if (!spec) return undefined;
  const recipe: SoundRecipe = {
    id,
    bus: spec.bus,
    gain: spec.gain,
    refDistance: spec.refDistance,
    seconds: spec.seconds,
    render: (sampleRate) => finish(spec.build(sampleRate, makeRng(seedOf(id))), 0.9),
  };
  cache.set(id, recipe);
  return recipe;
}
