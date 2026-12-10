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
