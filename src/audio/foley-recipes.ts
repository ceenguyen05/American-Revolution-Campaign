/**
 * The small sounds of moving about: feet on each kind of ground, horse, boat, gun crew, the
 * menus, and the single calls that are sprinkled over the ambient beds. All short, mono and
 * cheap to build; ./world-audio and ./ambience decide when they play.
 */
import {
  bandpass,
  envelope,
  fadeEdges,
  granules,
  highpass,
  lowpass,
  mixInto,
  modes,
  noise,
  resonate,
  saturate,
  saw,
  tone,
  type Rng,
} from './dsp';
import type { BusName, RecipeSpec } from './recipe';

const buf = (seconds: number, sr: number): Float32Array =>
  new Float32Array(Math.floor(seconds * sr));

const near = (rng: Rng, hz: number): number => hz * (0.92 + rng() * 0.16);

/** A low dull impact: a falling sine and a puff of low noise. */
function thud(sr: number, rng: Rng, hz: number, tau: number, grit = 400): Float32Array {
  const out = buf(Math.max(0.12, tau * 7), sr);
  const body = tone(out.length / sr, sr, (t) => hz * (1 + 0.8 * Math.exp(-t / 0.012)));
  envelope(body, 0.002, tau, sr);
  mixInto(out, body, 0, 0.8, sr);
  const puff = lowpass(noise(out.length, rng), grit, sr);
  envelope(puff, 0.001, tau * 0.8, sr);
  mixInto(out, puff, 0, 1.4, sr);
  return out;
}

/** Grains with a hump-shaped level, filtered: crunch, grit, rustle. */
function crunch(
  sr: number,
  rng: Rng,
  seconds: number,
  rate: number,
  lo: number,
  hi: number,
): Float32Array {
  const g = granules(seconds, sr, rng, rate, 3, (x) => Math.sin(Math.PI * Math.min(1, x * 1.15)));
  return bandpass(g, lo, hi, sr);
}

/** Stick-slip creak: a train of tiny kicks through a resonator (leather, wood, iron). */
function creak(
  sr: number,
  rng: Rng,
  seconds: number,
  rate: number,
  hz: number,
  q: number,
): Float32Array {
  const out = buf(seconds, sr);
  let at = 0;
  while (at < out.length) {
    const x = at / out.length;
    out[Math.floor(at)] = Math.sin(Math.PI * x) * (0.6 + rng() * 0.4);
    at += (sr / (rate * (0.7 + 0.6 * x))) * (0.85 + rng() * 0.3);
  }
  return resonate(out, hz, q, sr);
}

/** A splash with a sharp entry and falling drops. */
function water(sr: number, rng: Rng, seconds: number, level: number): Float32Array {
  const out = buf(seconds, sr);
  const wash = bandpass(noise(out.length, rng), 500, 3800, sr);
  envelope(wash, 0.025, seconds * 0.2, sr);
  mixInto(out, wash, 0, level, sr);
  for (let k = 0; k < 9; k++) {
    const f = 700 + rng() * 1500;
    const drop = tone(0.05, sr, (t) => f * (1 + 6 * t));
    envelope(drop, 0.002, 0.012, sr);
    mixInto(out, drop, 0.08 + rng() * seconds * 0.65, level * 0.16 * rng(), sr);
  }
  return out;
}

// --- footsteps -------------------------------------------------------------------------------

/** Heel, then the sole rolling on: every surface is built from these two contacts. */
function step(sr: number, rng: Rng, contact: (level: number) => Float32Array): Float32Array {
  const out = buf(0.34, sr);
  mixInto(out, contact(1), 0, 1, sr);
  mixInto(out, contact(0.55), 0.055 + rng() * 0.035, 0.6, sr);
  fadeEdges(out, 0, 0.05, sr);
  return out;
}

const STEPS: Record<string, (sr: number, rng: Rng) => Float32Array> = {
  'snd-step-dirt': (sr, rng) =>
    step(sr, rng, (level) => {
      const out = buf(0.2, sr);
      mixInto(out, thud(sr, rng, near(rng, 70), 0.022, 500), 0, level, sr);
      mixInto(out, crunch(sr, rng, 0.1, 500, 900, 4500), 0.004, 0.8 * level, sr);
      return out;
    }),
  'snd-step-grass': (sr, rng) =>
    step(sr, rng, (level) => {
      const out = buf(0.22, sr);
      mixInto(out, thud(sr, rng, near(rng, 62), 0.02, 350), 0, 0.6 * level, sr);
      mixInto(out, crunch(sr, rng, 0.17, 700, 1800, 7000), 0, 0.9 * level, sr);
      return out;
    }),
  'snd-step-snow': (sr, rng) =>
    step(sr, rng, (level) => {
      const out = buf(0.22, sr);
      mixInto(out, thud(sr, rng, near(rng, 58), 0.02, 300), 0, 0.4 * level, sr);
      mixInto(out, crunch(sr, rng, 0.17, 2600, 700, 3200), 0, 1.3 * level, sr);
      mixInto(out, creak(sr, rng, 0.12, near(rng, 190), near(rng, 1100), 5), 0.03, level, sr);
      return out;
    }),
  'snd-step-wood': (sr, rng) =>
    step(sr, rng, (level) => {
      const out = buf(0.24, sr);
      const tick = lowpass(noise(Math.floor(0.03 * sr), rng), 2400, sr);
      envelope(tick, 0, 0.005, sr);
      mixInto(out, tick, 0, level, sr);
      const board = modes(0.24, sr, [
        [near(rng, 105), 0.05, 0.6],
        [near(rng, 225), 0.035, 0.5],
        [near(rng, 410), 0.02, 0.3],
        [near(rng, 870), 0.01, 0.15],
      ]);
      mixInto(out, board, 0, level, sr);
      return out;
    }),
  'snd-step-mud': (sr, rng) =>
    step(sr, rng, (level) => {
      const out = buf(0.22, sr);
      mixInto(out, thud(sr, rng, near(rng, 60), 0.025, 300), 0, 0.8 * level, sr);
      const n = Math.floor(0.14 * sr);
      const squelch = resonate(noise(n, rng), near(rng, 750), 2.5, sr);
      for (let i = 0; i < n; i++) squelch[i] = squelch[i]! * Math.sin((Math.PI * i) / n) ** 2;
      mixInto(out, squelch, 0.02, 1.2 * level, sr);
      mixInto(out, crunch(sr, rng, 0.12, 120, 400, 2200), 0.05, 0.6 * level, sr);
      return out;
    }),
  'snd-step-stone': (sr, rng) =>
    step(sr, rng, (level) => {
      const out = buf(0.18, sr);
      const tick = highpass(noise(Math.floor(0.02 * sr), rng), 1800, sr);
      envelope(tick, 0, 0.003, sr);
      mixInto(out, tick, 0, 0.9 * level, sr);
      const flag = modes(0.1, sr, [
        [near(rng, 1150), 0.008, 0.35],
        [near(rng, 2450), 0.006, 0.2],
      ]);
      mixInto(out, flag, 0, level, sr);
      mixInto(out, thud(sr, rng, near(rng, 80), 0.014, 600), 0, 0.5 * level, sr);
      mixInto(out, crunch(sr, rng, 0.08, 250, 2000, 6000), 0.005, 0.4 * level, sr);
      return out;
    }),
};

// --- horse -----------------------------------------------------------------------------------

/** One hoof: the iron's clack and the weight behind it. */
function hoof(sr: number, rng: Rng, ring: number, low: number): Float32Array {
  const out = buf(0.3, sr);
  const clack = bandpass(noise(Math.floor(0.08 * sr), rng), 700, 2800, sr);
  envelope(clack, 0, 0.012, sr);
  mixInto(out, clack, 0, 1.2, sr);
  mixInto(out, thud(sr, rng, near(rng, low), 0.038, 450), 0, 1, sr);
  const iron = modes(0.12, sr, [
    [near(rng, 980), 0.012, ring],
    [near(rng, 1840), 0.008, ring * 0.6],
  ]);
  mixInto(out, iron, 0, 1, sr);
  return out;
}

/** A horse's voice: a buzzy glide with a shaking vibrato through the muzzle's formants. */
function whinny(sr: number, rng: Rng, seconds: number): Float32Array {
  const shake = 9 + rng() * 3;
  const top = near(rng, 880);
  const v = saw(seconds, sr, (t) => {
    const x = t / seconds;
    const glide = x < 0.18 ? 0.55 + 2.5 * x : 1 - 0.55 * (x - 0.18);
    return top * glide * (1 + 0.09 * x * Math.sin(2 * Math.PI * shake * t));
  });
  mixInto(v, noise(v.length, rng), 0, 0.3, sr);
  const throat = resonate(Float32Array.from(v), 900, 2, sr);
  const nose = resonate(v, 2200, 3, sr);
  mixInto(throat, nose, 0, 0.7, sr);
  for (let i = 0; i < throat.length; i++) {
    const x = i / throat.length;
    throat[i] =
      throat[i]! *
      Math.min(1, x / 0.08) *
      (1 - x) ** 0.7 *
      (0.8 + 0.2 * Math.sin((2 * Math.PI * shake * i) / sr));
  }
  return throat;
}

/** Breath blown through loose nostrils: noise that flutters. */
function breath(sr: number, rng: Rng, seconds: number, flutter: number): Float32Array {
  const b = bandpass(noise(Math.floor(seconds * sr), rng), 180, 1500, sr);
  for (let i = 0; i < b.length; i++) {
    const x = i / b.length;
    const shake = 0.55 + 0.45 * Math.sin((2 * Math.PI * flutter * i) / sr);
    b[i] = b[i]! * Math.min(1, x / 0.08) * (1 - x) ** 1.4 * shake;
  }
  return b;
}

/** Buckles, bit and stirrup irons. */
function tack(sr: number, rng: Rng, seconds: number, hits: number): Float32Array {
  const out = buf(seconds, sr);
  for (let k = 0; k < hits; k++) {
    const ting = modes(0.12, sr, [
      [near(rng, 3300), 0.025, 0.2],
      [near(rng, 4900), 0.015, 0.12],
    ]);
    mixInto(out, ting, rng() * (seconds - 0.12), 0.4 + rng() * 0.6, sr);
  }
  return out;
}

// --- birds -----------------------------------------------------------------------------------

/** One bird's short phrase: a few quick whistled notes, each swept and trilled. */
function birdSong(sr: number, rng: Rng): Float32Array {
  const out = buf(1.5, sr);
  const base = 2400 + rng() * 1800;
  const trill = 25 + rng() * 35;
  let at = 0.02;
  const notes = 3 + Math.floor(rng() * 4);
  for (let n = 0; n < notes && at < 1.3; n++) {
    const len = 0.05 + rng() * 0.11;
    const from = base * (0.8 + rng() * 0.5);
    const sweep = (rng() - 0.45) * 1600;
    const note = tone(len, sr, (t) =>
      Math.min(sr * 0.45, from + (sweep * t) / len + 260 * Math.sin(2 * Math.PI * trill * t)),
    );
    for (let i = 0; i < note.length; i++)
      note[i] = note[i]! * Math.sin((Math.PI * i) / note.length) ** 1.5;
    mixInto(out, note, at, 0.6 + rng() * 0.4, sr);
    at += len + 0.03 + rng() * 0.1;
  }
  return out;
}

function caws(sr: number, rng: Rng): Float32Array {
  const out = buf(1.6, sr);
  const base = near(rng, 520);
  const count = 2 + Math.floor(rng() * 2);
  for (let n = 0; n < count; n++) {
    const len = 0.24 + rng() * 0.08;
    const call = saw(len, sr, (t) => base * (1.05 - 0.25 * (t / len)), 12);
    mixInto(call, noise(call.length, rng), 0, 0.7, sr);
    bandpass(call, 700, 2600, sr);
    envelope(call, 0.03, len * 0.5, sr);
    mixInto(out, call, 0.02 + n * 0.45, 1 - n * 0.15, sr);
  }
  return out;
}

export function foleySpec(
  bus: BusName,
  gain: number,
  seconds: number,
  build: RecipeSpec['build'],
  extra: Partial<RecipeSpec> = {},
): RecipeSpec {
  return { bus, gain, refDistance: 5, seconds, variants: 3, jitter: 0.06, build, ...extra };
}

const stepSpecs: Record<string, RecipeSpec> = Object.fromEntries(
  Object.entries(STEPS).map(([id, build]) => [
    id,
    // Stone is all tick and little body, so it is played higher.
    foleySpec('sfx', id === 'snd-step-stone' ? 0.6 : 0.32, 0.34, build, {
      variants: 5,
      jitter: 0.08,
    }),
  ]),
);

export const FOLEY_RECIPES: Record<string, RecipeSpec> = {
  ...stepSpecs,
  // --- the body ---------------------------------------------------------------------------
  'snd-jump-rustle': foleySpec('sfx', 0.3, 0.35, (sr, rng) => {
    const out = buf(0.35, sr);
    mixInto(out, crunch(sr, rng, 0.3, 900, 300, 2600), 0, 1, sr);
    mixInto(out, thud(sr, rng, 75, 0.02, 500), 0, 0.5, sr);
    return out;
  }),
  'snd-land-thud': foleySpec('sfx', 0.55, 0.55, (sr, rng) => {
    const out = buf(0.55, sr);
    mixInto(out, thud(sr, rng, near(rng, 55), 0.06, 500), 0, 1.2, sr);
    mixInto(out, thud(sr, rng, near(rng, 70), 0.03, 700), 0.045, 0.7, sr);
    mixInto(out, crunch(sr, rng, 0.35, 700, 500, 3500), 0.02, 0.6, sr);
    mixInto(out, tack(sr, rng, 0.2, 3), 0.03, 0.4, sr);
    return out;
  }),
  'snd-mantle-scuff': foleySpec('sfx', 0.4, 0.8, (sr, rng) => {
    const out = buf(0.8, sr);
    mixInto(out, crunch(sr, rng, 0.35, 900, 500, 3000), 0, 1, sr);
    mixInto(out, thud(sr, rng, near(rng, 90), 0.03), 0.28, 0.6, sr);
    mixInto(out, crunch(sr, rng, 0.35, 600, 300, 2200), 0.38, 0.8, sr);
    mixInto(out, thud(sr, rng, near(rng, 65), 0.04), 0.66, 0.8, sr);
    return out;
  }),
  // Cartridge box, canteen and strap knocking at a run.
  'snd-gear-rattle': foleySpec('sfx', 0.16, 0.3, (sr, rng) => {
    const out = buf(0.3, sr);
    mixInto(out, tack(sr, rng, 0.2, 3), 0, 0.6, sr);
    mixInto(out, crunch(sr, rng, 0.2, 400, 300, 1800), 0, 0.8, sr);
    mixInto(out, thud(sr, rng, near(rng, 190), 0.012, 900), 0.02, 0.4, sr);
    return out;
  }),
  'snd-body-fall': foleySpec(
    'sfx',
    0.55,
    1,
    (sr, rng) => {
      const out = buf(1, sr);
      mixInto(out, thud(sr, rng, near(rng, 58), 0.07, 450), 0.02, 1.2, sr);
      mixInto(out, crunch(sr, rng, 0.45, 700, 300, 3000), 0.04, 0.7, sr);
      mixInto(out, thud(sr, rng, near(rng, 85), 0.035, 600), 0.21, 0.6, sr);
      mixInto(out, tack(sr, rng, 0.3, 3), 0.22, 0.5, sr);
      return out;
    },
    { refDistance: 6 },
  ),

  // --- horse ------------------------------------------------------------------------------
  'snd-hoof-dirt': foleySpec('sfx', 0.5, 0.3, (sr, rng) => {
    const out = hoof(sr, rng, 0.05, 72);
    mixInto(out, crunch(sr, rng, 0.14, 500, 800, 3500), 0.012, 0.6, sr);
    return out;
  }),
  'snd-hoof-stone': foleySpec('sfx', 0.5, 0.3, (sr, rng) => {
    const out = hoof(sr, rng, 0.45, 90);
    return out;
  }),
  'snd-hoof-snow': foleySpec('sfx', 0.45, 0.3, (sr, rng) => {
    const out = lowpass(hoof(sr, rng, 0.02, 60), 1400, sr);
    mixInto(out, crunch(sr, rng, 0.2, 2000, 600, 2800), 0.006, 1.2, sr);
    return out;
  }),
  'snd-hoof-wood': foleySpec('sfx', 0.5, 0.35, (sr, rng) => {
    const out = buf(0.35, sr);
    mixInto(out, hoof(sr, rng, 0.08, 85), 0, 1, sr);
    const plank = modes(0.3, sr, [
      [near(rng, 130), 0.07, 0.5],
      [near(rng, 215), 0.05, 0.5],
      [near(rng, 480), 0.025, 0.25],
    ]);
    mixInto(out, plank, 0, 1, sr);
    return out;
  }),
  'snd-saddle-creak': foleySpec('sfx', 0.35, 0.7, (sr, rng) => {
    const out = buf(0.7, sr);
    mixInto(out, creak(sr, rng, 0.4, near(rng, 70), near(rng, 520), 6), 0, 3, sr);
    mixInto(out, creak(sr, rng, 0.25, near(rng, 110), near(rng, 800), 7), 0.33, 2, sr);
    mixInto(out, tack(sr, rng, 0.6, 4), 0.05, 0.4, sr);
    mixInto(out, crunch(sr, rng, 0.45, 500, 300, 1800), 0, 0.5, sr);
    return out;
  }),
  'snd-horse-snort': foleySpec(
    'sfx',
    0.5,
    0.8,
    (sr, rng) => {
      const out = buf(0.8, sr);
      mixInto(out, breath(sr, rng, 0.55, near(rng, 24)), 0, 1.4, sr);
      mixInto(out, tack(sr, rng, 0.5, 3), 0.2, 0.3, sr);
      return out;
    },
    { refDistance: 6 },
  ),
  // A blown horse: two heaving breaths.
  'snd-horse-blow': foleySpec(
    'sfx',
    0.45,
    1.8,
    (sr, rng) => {
      const out = buf(1.8, sr);
      mixInto(out, breath(sr, rng, 0.7, 7), 0, 1, sr);
      mixInto(out, breath(sr, rng, 0.75, near(rng, 20)), 0.85, 1.2, sr);
      return out;
    },
    { variants: 2 },
  ),
  'snd-horse-neigh': foleySpec(
    'sfx',
    0.55,
    1.4,
    (sr, rng) => {
      const out = buf(1.4, sr);
      mixInto(out, whinny(sr, rng, 1.1 + rng() * 0.2), 0, 1, sr);
      mixInto(out, breath(sr, rng, 0.25, 22), 1.05, 0.25, sr);
      return out;
    },
    { refDistance: 14, travel: true, send: 0.25 },
  ),
  'snd-horse-fall': foleySpec(
    'sfx',
    0.8,
    1.6,
    (sr, rng) => {
      const out = buf(1.6, sr);
      mixInto(out, thud(sr, rng, 42, 0.14, 350), 0.05, 1.4, sr);
      mixInto(out, thud(sr, rng, 55, 0.09, 500), 0.38, 0.9, sr);
      mixInto(out, crunch(sr, rng, 0.9, 900, 300, 3000), 0.1, 0.7, sr);
      mixInto(out, tack(sr, rng, 0.8, 9), 0.08, 0.8, sr);
      return saturate(out, 1.6);
    },
    { refDistance: 10, variants: 2, send: 0.15 },
  ),
  // A stumble or refusal: quick uneven hooves scrabbling.
  'snd-horse-scuffle': foleySpec(
    'sfx',
    0.6,
    0.9,
    (sr, rng) => {
      const out = buf(0.9, sr);
      for (const at of [0, 0.09, 0.15, 0.31, 0.5])
        mixInto(out, hoof(sr, rng, 0.08, 70), at + rng() * 0.03, 0.5 + rng() * 0.5, sr);
      mixInto(out, crunch(sr, rng, 0.45, 900, 600, 3500), 0.08, 0.6, sr);
      mixInto(out, tack(sr, rng, 0.6, 5), 0.05, 0.5, sr);
      return out;
    },
    { refDistance: 8, variants: 2 },
  ),

  // --- boat -------------------------------------------------------------------------------
  'snd-oar-stroke': foleySpec(
    'sfx',
    0.55,
    1.1,
    (sr, rng) => {
      const out = buf(1.1, sr);
      mixInto(out, creak(sr, rng, 0.22, near(rng, 90), near(rng, 430), 7), 0, 2, sr);
      mixInto(out, thud(sr, rng, near(rng, 140), 0.02, 700), 0.02, 0.35, sr);
      mixInto(out, water(sr, rng, 0.55, 1), 0.12, 0.9, sr);
      const swirl = bandpass(noise(Math.floor(0.45 * sr), rng), 250, 1100, sr);
      for (let i = 0; i < swirl.length; i++)
        swirl[i] = swirl[i]! * Math.sin((Math.PI * i) / swirl.length) ** 2;
      mixInto(out, swirl, 0.3, 0.9, sr);
      mixInto(out, water(sr, rng, 0.35, 0.5), 0.72, 0.6, sr);
      fadeEdges(out, 0.005, 0.1, sr);
      return out;
    },
    { refDistance: 8, variants: 4 },
  ),
  // Rags round the thole pins: only the water, and soft.
  'snd-oar-muffled': foleySpec(
    'sfx',
    0.3,
    1.1,
    (sr, rng) => {
      const out = buf(1.1, sr);
      mixInto(out, water(sr, rng, 0.6, 0.6), 0.12, 0.8, sr);
      const swirl = bandpass(noise(Math.floor(0.55 * sr), rng), 200, 900, sr);
      for (let i = 0; i < swirl.length; i++)
        swirl[i] = swirl[i]! * Math.sin((Math.PI * i) / swirl.length) ** 2;
      mixInto(out, swirl, 0.28, 0.9, sr);
      lowpass(out, 1600, sr);
      fadeEdges(out, 0.02, 0.15, sr);
      return out;
    },
    { refDistance: 6, variants: 4 },
  ),
  'snd-boat-bump': foleySpec(
    'sfx',
    0.55,
    0.9,
    (sr, rng) => {
      const out = buf(0.9, sr);
      const hull = modes(0.7, sr, [
        [near(rng, 88), 0.13, 0.6],
        [near(rng, 171), 0.09, 0.45],
        [near(rng, 320), 0.04, 0.3],
      ]);
      mixInto(out, hull, 0, 1, sr);
      mixInto(out, thud(sr, rng, 75, 0.03, 900), 0, 0.8, sr);
      mixInto(out, water(sr, rng, 0.6, 0.5), 0.1, 0.7, sr);
      return out;
    },
    { refDistance: 8, variants: 2 },
  ),
  'snd-boat-scrape': foleySpec(
    'sfx',
    0.55,
    1.6,
    (sr, rng) => {
      const out = buf(1.6, sr);
      mixInto(out, crunch(sr, rng, 1.3, 800, 300, 2600), 0, 1, sr);
      mixInto(out, creak(sr, rng, 1, near(rng, 60), near(rng, 240), 5), 0.1, 2.5, sr);
      mixInto(out, thud(sr, rng, 70, 0.08, 400), 1.15, 0.9, sr);
      return out;
    },
    { refDistance: 8, variants: 2 },
  ),
  'snd-boat-swamp': foleySpec(
    'sfx',
    0.75,
    2.6,
    (sr, rng) => {
      const out = buf(2.6, sr);
      for (const [at, level] of [
        [0, 0.8],
        [0.35, 1],
        [0.9, 0.7],
      ] as const)
        mixInto(out, water(sr, rng, 1.4, level), at, 1, sr);
      const rush = lowpass(noise(out.length, rng), 700, sr);
      envelope(rush, 0.4, 0.8, sr);
      mixInto(out, rush, 0, 0.9, sr);
      fadeEdges(out, 0.01, 0.4, sr);
      return out;
    },
    { refDistance: 10, variants: 1 },
  ),

  // --- the gun crew's work ----------------------------------------------------------------
  // The wet sponge driven down the bore, hissing on the embers, and drawn out with a pop.
  'snd-gun-sponge': foleySpec(
    'sfx',
    0.55,
    1.8,
    (sr, rng) => {
      const out = buf(1.8, sr);
      for (const [at, hz] of [
        [0, 330],
        [0.8, 420],
      ] as const) {
        const n = Math.floor(0.55 * sr);
        const shove = resonate(noise(n, rng), near(rng, hz), 4, sr);
        for (let i = 0; i < n; i++) shove[i] = shove[i]! * Math.sin((Math.PI * i) / n) ** 1.5;
        mixInto(out, shove, at, 1.5, sr);
      }
      const hiss = highpass(noise(Math.floor(0.6 * sr), rng), 2600, sr);
      envelope(hiss, 0.05, 0.16, sr);
      mixInto(out, hiss, 0.15, 0.25, sr);
      mixInto(out, thud(sr, rng, 190, 0.03, 900), 1.42, 0.8, sr);
      return out;
    },
    { refDistance: 8, variants: 2 },
  ),
  // Cartridge and ball into the muzzle, then the rammer's heavy strokes on the charge.
  'snd-gun-load': foleySpec(
    'sfx',
    0.65,
    2.2,
    (sr, rng) => {
      const out = buf(2.2, sr);
      const bore = (hz: number): Float32Array =>
        modes(0.6, sr, [
          [near(rng, hz), 0.14, 0.45],
          [near(rng, hz * 2.3), 0.08, 0.25],
          [near(rng, hz * 4.4), 0.05, 0.12],
        ]);
      mixInto(out, thud(sr, rng, 120, 0.04, 800), 0.02, 0.6, sr);
      mixInto(out, bore(210), 0.02, 0.5, sr);
      mixInto(out, crunch(sr, rng, 0.45, 500, 300, 1800), 0.35, 0.7, sr);
      for (const at of [1.1, 1.6]) {
        mixInto(out, thud(sr, rng, near(rng, 85), 0.05, 700), at, 1, sr);
        mixInto(out, bore(170), at, 0.9, sr);
      }
      return out;
    },
    { refDistance: 8, variants: 2 },
  ),
  // The vent pick through the bag and the priming powder poured.
  'snd-gun-prime': foleySpec(
    'sfx',
    0.5,
    1.1,
    (sr, rng) => {
      const out = buf(1.1, sr);
      mixInto(out, modes(0.2, sr, [[near(rng, 3600), 0.03, 0.3]]), 0.02, 1, sr);
      mixInto(out, crunch(sr, rng, 0.08, 600, 2500, 7000), 0, 0.8, sr);
      mixInto(out, highpass(crunch(sr, rng, 0.6, 1200, 1500, 8000), 2800, sr), 0.38, 1, sr);
      return out;
    },
    { refDistance: 5, variants: 2 },
  ),
  // The slow match brought up: a spit and a sizzle before the gun speaks.
  'snd-gun-match': foleySpec(
    'sfx',
    0.45,
    0.9,
    (sr, rng) => {
      const out = highpass(
        granules(0.9, sr, rng, 320, 2.5, (x) => 0.3 + x * x),
        2600,
        sr,
      );
      const hiss = highpass(noise(out.length, rng), 3800, sr);
      envelope(hiss, 0.5, 0.6, sr);
      mixInto(out, hiss, 0, 0.3, sr);
      fadeEdges(out, 0.05, 0.08, sr);
      return out;
    },
    { refDistance: 5, variants: 2 },
  ),
  // Handspikes and wheels: the piece run forward to its mark.
  'snd-gun-runup': foleySpec(
    'sfx',
    0.6,
    2.4,
    (sr, rng) => {
      const out = lowpass(noise(Math.floor(2.4 * sr), rng), 320, sr);
      for (let i = 0; i < out.length; i++) {
        const x = i / out.length;
        out[i] =
          out[i]! * Math.sin(Math.PI * x) * (0.7 + 0.3 * Math.sin((2 * Math.PI * 4 * i) / sr));
      }
      mixInto(out, crunch(sr, rng, 2.1, 350, 300, 2200), 0.1, 0.5, sr);
      mixInto(out, creak(sr, rng, 0.6, near(rng, 75), near(rng, 300), 6), 0.3, 2.5, sr);
      mixInto(out, creak(sr, rng, 0.5, near(rng, 90), near(rng, 380), 6), 1.3, 2, sr);
      mixInto(out, thud(sr, rng, 75, 0.07, 500), 2.05, 0.8, sr);
      return out;
    },
    { refDistance: 10, variants: 2 },
  ),

  // The tin of musket balls slid into the bore: a dull tin clank, loose shot rattling, two rams.
  'snd-gun-canister-load': foleySpec(
    'sfx',
    0.65,
    2,
    (sr, rng) => {
      const out = buf(2, sr);
      mixInto(
        out,
        modes(0.5, sr, [
          [near(rng, 820), 0.05, 0.5],
          [near(rng, 1630), 0.03, 0.3],
          [near(rng, 2710), 0.018, 0.18],
        ]),
        0.02,
        0.9,
        sr,
      );
      const shot = highpass(
        granules(0.5, sr, rng, 260, 2.5, (x) => Math.exp(-3 * x)),
        1400,
        sr,
      );
      mixInto(out, shot, 0.05, 0.6, sr);
      mixInto(out, crunch(sr, rng, 0.35, 420, 300, 1700), 0.4, 0.5, sr);
      for (const at of [1.0, 1.5]) {
        mixInto(out, thud(sr, rng, near(rng, 95), 0.05, 650), at, 1, sr);
        mixInto(out, modes(0.35, sr, [[near(rng, 180), 0.1, 0.4]]), at, 0.8, sr);
      }
      return out;
    },
    { refDistance: 8, variants: 2 },
  ),
  // The ringing after a near gun: two thin high tones that swell, wobble and thin away, under
  // the felt of a dulled world. Played where the player stands, never positional.
  'snd-ear-ring': foleySpec(
    'sfx',
    0.14,
    4.5,
    (sr, rng) => {
      const out = buf(4.5, sr);
      const a = near(rng, 3150);
      const b = near(rng, 4280);
      const ring = tone(4.5, sr, (t) => a * (1 + 0.003 * Math.sin(6 * t)));
      const ring2 = tone(4.5, sr, (t) => b * (1 - 0.002 * Math.sin(4 * t)));
      for (let i = 0; i < out.length; i++) {
        const t = i / sr;
        const swell = Math.min(1, t / 0.12) * Math.exp(-t / 1.6);
        out[i] = (ring[i]! * 0.7 + ring2[i]! * 0.45) * swell * (0.85 + 0.15 * Math.sin(2 * t));
      }
      const wool = lowpass(noise(out.length, rng), 260, sr);
      envelope(wool, 0.02, 0.9, sr);
      mixInto(out, wool, 0, 0.5, sr);
      fadeEdges(out, 0.01, 0.5, sr);
      return out;
    },
    { refDistance: 1000, variants: 1, jitter: 0 },
  ),

  // --- menus and notices: small wood and paper, nothing that beeps ------------------------
  'snd-ui-click': foleySpec(
    'sfx',
    0.22,
    0.09,
    (sr, rng) => {
      const out = modes(0.09, sr, [
        [near(rng, 1180), 0.009, 0.6],
        [near(rng, 2350), 0.005, 0.3],
      ]);
      const tick = highpass(noise(Math.floor(0.006 * sr), rng), 3000, sr);
      mixInto(out, tick, 0, 0.25, sr);
      return out;
    },
    { jitter: 0.03 },
  ),
  // A card laid on the table: a paper slide and a soft knock.
  'snd-ui-choice': foleySpec('sfx', 0.3, 0.5, (sr, rng) => {
    const out = buf(0.5, sr);
    mixInto(out, crunch(sr, rng, 0.2, 700, 1200, 6000), 0, 0.5, sr);
    const wood = modes(0.3, sr, [
      [near(rng, 290), 0.06, 0.5],
      [near(rng, 690), 0.03, 0.25],
    ]);
    mixInto(out, wood, 0.17, 1, sr);
    return out;
  }),
  'snd-ui-confirm': foleySpec('sfx', 0.3, 0.3, (sr, rng) => {
    const out = buf(0.3, sr);
    for (const [at, hz] of [
      [0, 520],
      [0.09, 660],
    ] as const) {
      const wood = modes(0.2, sr, [
        [near(rng, hz), 0.03, 0.5],
        [near(rng, hz * 2.7), 0.012, 0.2],
      ]);
      mixInto(out, wood, at, 1, sr);
    }
    return out;
  }),
  // A quill marking the order off.
  'snd-ui-objective': foleySpec('sfx', 0.3, 0.6, (sr, rng) => {
    const out = buf(0.6, sr);
    for (const [at, len] of [
      [0, 0.16],
      [0.2, 0.3],
    ] as const) {
      const s = highpass(crunch(sr, rng, len, 1500, 2000, 8000), 2400, sr);
      mixInto(out, s, at, 0.8, sr);
    }
    mixInto(out, modes(0.1, sr, [[near(rng, 900), 0.015, 0.3]]), 0.5, 1, sr);
    return out;
  }),

  // --- single calls over the beds ---------------------------------------------------------
  'snd-bird-song': foleySpec('ambient', 0.22, 1.5, birdSong, {
    refDistance: 14,
    variants: 6,
    send: 0.3,
  }),
  'snd-bird-crow': foleySpec('ambient', 0.3, 1.6, caws, {
    refDistance: 20,
    travel: true,
    send: 0.35,
  }),
  'snd-owl-hoot': foleySpec(
    'ambient',
    0.3,
    1.8,
    (sr, rng) => {
      const out = buf(1.8, sr);
      const hz = near(rng, 390);
      for (const [at, len] of [
        [0.02, 0.22],
        [0.38, 0.16],
        [0.62, 0.7],
      ] as const) {
        const hoot = tone(len, sr, (t) => hz * (1 - (0.12 * t) / len), [1, 0.18, 0.05]);
        mixInto(hoot, bandpass(noise(hoot.length, rng), 250, 900, sr), 0, 0.12, sr);
        for (let i = 0; i < hoot.length; i++)
          hoot[i] = hoot[i]! * Math.sin((Math.PI * i) / hoot.length) ** 0.8;
        mixInto(out, hoot, at, 0.7, sr);
      }
      return out;
    },
    { refDistance: 18, send: 0.4, variants: 2 },
  ),
  'snd-cricket-chirp': foleySpec(
    'ambient',
    0.14,
    1,
    (sr, rng) => {
      const out = buf(1, sr);
      const hz = near(rng, 4400);
      for (let n = 0; n < 5; n++) {
        const pulse = tone(0.07, sr, () => hz);
        for (let i = 0; i < pulse.length; i++) {
          const x = i / pulse.length;
          pulse[i] = pulse[i]! * Math.sin(Math.PI * x) * Math.abs(Math.sin(3 * Math.PI * x));
        }
        mixInto(out, pulse, 0.02 + n * (0.16 + rng() * 0.02), 0.7, sr);
      }
      return out;
    },
    { refDistance: 8 },
  ),
  'snd-wind-gust': foleySpec(
    'ambient',
    0.4,
    4.5,
    (sr, rng) => {
      const n = Math.floor(4.5 * sr);
      const low = bandpass(noise(n, rng), 140, 650, sr);
      const high = bandpass(noise(n, rng), 600, 2000, sr);
      const out = buf(4.5, sr);
      const peak = 0.35 + rng() * 0.25;
      for (let i = 0; i < n; i++) {
        const x = i / n;
        const up = Math.sin((Math.PI / 2) * Math.min(1, x / peak));
        const down = x > peak ? Math.cos((Math.PI / 2) * ((x - peak) / (1 - peak))) : 1;
        const g = (up * down) ** 2;
        out[i] = low[i]! * g + high[i]! * g * g * 0.6;
      }
      return out;
    },
    { jitter: 0.1 },
  ),
  // Ship's timber working, for below deck.
  'snd-timber-tick': foleySpec(
    'ambient',
    0.3,
    0.9,
    (sr, rng) => {
      const out = buf(0.9, sr);
      mixInto(out, creak(sr, rng, 0.6, near(rng, 45), near(rng, 260), 8), 0, 3, sr);
      mixInto(out, thud(sr, rng, near(rng, 120), 0.02, 600), 0.62, 0.4, sr);
      return out;
    },
    { refDistance: 6, variants: 4, send: 0.3 },
  ),
  'snd-dog-far': foleySpec(
    'ambient',
    0.2,
    1.6,
    (sr, rng) => {
      const out = buf(1.6, sr);
      const pitch = near(rng, 250);
      const barks = 2 + Math.floor(rng() * 3);
      for (let n = 0; n < barks; n++) {
        const bark = saw(0.2, sr, (t) => pitch * (1 - 1.5 * t), 12);
        mixInto(bark, noise(bark.length, rng), 0, 0.3, sr);
        bandpass(bark, 350, 1300, sr);
        envelope(bark, 0.012, 0.06, sr);
        mixInto(out, bark, 0.02 + n * (0.3 + rng() * 0.08), 1, sr);
      }
      return out;
    },
    { refDistance: 20, travel: true, send: 0.5 },
  ),
};
