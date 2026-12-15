/**
 * Musket, blade and butt: the player's handling sounds (built from struck-metal modes, grains
 * and friction noise so each step reads on its own) and the reports of other men's pieces.
 * Ids are what the weapon events play (./weapon-sounds, ./world-audio).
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
  tone,
  type Rng,
} from './dsp';
import type { RecipeSpec } from './recipe';

/** Building blocks that live with the rest of the library. */
export interface Blocks {
  shot(sr: number, rng: Rng, length?: number, bright?: number, boom?: number): Float32Array;
  farShot(sr: number, rng: Rng, length: number): Float32Array;
  knock(sr: number, rng: Rng, low: number, hollow?: boolean): Float32Array;
  click(sr: number, rng: Rng, freq: number, level?: number): Float32Array;
}

const buf = (seconds: number, sr: number): Float32Array =>
  new Float32Array(Math.floor(seconds * sr));

/** A small spread so two takes of a part never ring at the same pitch. */
const near = (rng: Rng, hz: number): number => hz * (0.95 + rng() * 0.1);

/** Lock work: a sharp tick, the plate's modes and a dull body underneath. */
function clack(sr: number, rng: Rng, hz: number, ring = 0.018): Float32Array {
  const out = buf(0.14, sr);
  const tick = highpass(noise(out.length, rng), 2800, sr);
  envelope(tick, 0, 0.0025, sr);
  mixInto(out, tick, 0, 0.9, sr);
  const plate = modes(0.14, sr, [
    [near(rng, hz), ring, 0.5],
    [near(rng, hz * 1.62), ring * 0.7, 0.3],
    [near(rng, hz * 2.41), ring * 0.5, 0.2],
    [near(rng, hz * 0.37), 0.01, 0.5],
  ]);
  mixInto(out, plate, 0, 1, sr);
  return out;
}

/** Coat, belt and strap moving as the arms work. */
function rustle(sr: number, rng: Rng, seconds: number, level = 1): Float32Array {
  const b = granules(seconds, sr, rng, 420, 6, (x) => Math.sin(Math.PI * x));
  bandpass(b, 350, 2600, sr);
  for (let i = 0; i < b.length; i++) b[i] = b[i]! * level;
  return b;
}

/** A steel rammer sliding in a barrel: friction that moves in pitch, with a thin ring. */
function slide(sr: number, rng: Rng, seconds: number, from: number, to: number): Float32Array {
  const n = Math.floor(seconds * sr);
  const out = buf(seconds, sr);
  // Friction in two bands that cross-fade: the pitch climbs as the rod leaves the barrel.
  const lowBand = resonate(noise(n, rng), from, 3, sr);
  const highBand = resonate(noise(n, rng), to, 3, sr);
  const catches = 18 + rng() * 8;
  for (let i = 0; i < n; i++) {
    const x = i / n;
    const stick = 0.7 + 0.3 * Math.sin(catches * Math.PI * x * x);
    out[i] = (lowBand[i]! * (1 - x) + highBand[i]! * x) * stick * Math.sin(Math.PI * x) ** 0.6;
  }
  const grit = granules(seconds, sr, rng, 140, 2);
  highpass(grit, 3000, sr);
  mixInto(out, grit, 0, 0.18, sr);
  const ring = modes(seconds, sr, [
    [near(rng, 1870), 0.16, 0.09],
    [near(rng, 3120), 0.11, 0.05],
  ]);
  mixInto(out, ring, seconds * 0.05, 1, sr);
  return out;
}

export function weaponRecipes(k: Blocks): Record<string, RecipeSpec> {
  const sfx = (
    gain: number,
    seconds: number,
    build: RecipeSpec['build'],
    extra: Partial<RecipeSpec> = {},
  ): RecipeSpec => ({
    bus: 'sfx',
    gain,
    refDistance: 5,
    seconds,
    variants: 3,
    jitter: 0.04,
    build,
    ...extra,
  });
  return {
    'wpn-musket-report': sfx(1, 2.4, (sr, rng) => saturate(k.shot(sr, rng, 2.4, 1, 1), 2.2), {
      refDistance: 20,
      variants: 4,
      jitter: 0.04,
      send: 0.35,
    }),
    // Another man's musket nearby, and one across the field (./world-audio picks by distance).
    'wpn-musket-near': sfx(0.85, 1.8, (sr, rng) => saturate(k.shot(sr, rng, 1.8, 0.8, 0.9), 1.8), {
      refDistance: 16,
      variants: 4,
      jitter: 0.07,
      travel: true,
      send: 0.3,
    }),
    'wpn-musket-far': sfx(0.8, 2.4, (sr, rng) => k.farShot(sr, rng, 2.4), {
      refDistance: 60,
      variants: 4,
      jitter: 0.07,
      travel: true,
      send: 0.3,
    }),
    // The priming catching: a spit, then the whoosh and sparkle of loose powder.
    'wpn-pan-flash': sfx(0.6, 0.45, (sr, rng) => {
      const out = buf(0.45, sr);
      const whoosh = highpass(noise(out.length, rng), 1500, sr);
      envelope(whoosh, 0.012, 0.075, sr);
      mixInto(out, whoosh, 0, 1, sr);
      const sparks = highpass(
        granules(0.3, sr, rng, 260, 2, (x) => 1 - x),
        3500,
        sr,
      );
      mixInto(out, sparks, 0.01, 0.9, sr);
      const puff = lowpass(noise(out.length, rng), 500, sr);
      envelope(puff, 0.02, 0.06, sr);
      mixInto(out, puff, 0.01, 0.8, sr);
      return out;
    }),
    'wpn-misfire-fizz': sfx(0.65, 1, (sr, rng) => {
      const out = buf(1, sr);
      const hiss = bandpass(noise(out.length, rng), 2200, 7000, sr);
      envelope(hiss, 0.03, 0.35, sr);
      mixInto(out, hiss, 0, 0.6, sr);
      const spit = highpass(
        granules(1, sr, rng, 90, 3, (x) => (1 - x) ** 2),
        2500,
        sr,
      );
      mixInto(out, spit, 0, 1.4, sr);
      return out;
    }),
    // Flint on the frizzen with no spark: the cock falls flat.
    'wpn-misfire-dull': sfx(0.75, 0.45, (sr, rng) => {
      const out = buf(0.45, sr);
      mixInto(out, clack(sr, rng, 1100, 0.01), 0, 1, sr);
      mixInto(out, k.knock(sr, rng, 170, true), 0.004, 0.5, sr);
      mixInto(out, clack(sr, rng, 800, 0.008), 0.16, 0.45, sr);
      return out;
    }),
    'wpn-lock-click': sfx(0.75, 0.16, (sr, rng) => clack(sr, rng, 2300)),
    'wpn-half-cock': sfx(0.7, 0.5, (sr, rng) => {
      const out = buf(0.5, sr);
      mixInto(out, rustle(sr, rng, 0.3, 0.25), 0, 1, sr);
      mixInto(out, clack(sr, rng, 1650), 0.02, 0.7, sr);
      mixInto(out, clack(sr, rng, 1250, 0.026), 0.14 + rng() * 0.02, 1, sr);
      return out;
    }),
    // Biting the paper off the cartridge: a ripping run of fine crackles, rising.
    'wpn-tear': sfx(0.6, 0.55, (sr, rng) => {
      const out = buf(0.55, sr);
      const rip = granules(0.28, sr, rng, 900, 2.5, (x) => 0.3 + 0.7 * x);
      bandpass(rip, 1400, 7500, sr);
      mixInto(out, rip, 0.03, 1, sr);
      const paper = highpass(granules(0.5, sr, rng, 90, 5), 2000, sr);
      mixInto(out, paper, 0.02, 0.35, sr);
      mixInto(out, rustle(sr, rng, 0.5, 0.2), 0, 1, sr);
      fadeEdges(out, 0.005, 0.1, sr);
      return out;
    }),
    'wpn-pour': sfx(0.55, 0.5, (sr, rng) => {
      const out = highpass(
        granules(0.5, sr, rng, 1100, 1.6, (x) => Math.sin(Math.PI * x)),
        2600,
        sr,
      );
      fadeEdges(out, 0.02, 0.1, sr);
      return out;
    }),
    // Powder, ball and wad down the barrel: a long trickle with the tube answering.
    'wpn-pour-long': sfx(0.55, 1, (sr, rng) => {
      const out = buf(1, sr);
      const grains = granules(0.75, sr, rng, 1000, 2, (x) => 1 - 0.6 * x);
      highpass(grains, 1800, sr);
      mixInto(out, grains, 0, 1, sr);
      const tube = resonate(granules(0.75, sr, rng, 500, 2), near(rng, 720), 9, sr);
      mixInto(out, tube, 0, 0.9, sr);
      mixInto(out, k.knock(sr, rng, near(rng, 260), true), 0.74, 0.4, sr);
      fadeEdges(out, 0.04, 0.05, sr);
      return out;
    }),
    'wpn-snap': sfx(0.75, 0.3, (sr, rng) => {
      const out = buf(0.3, sr);
      mixInto(out, clack(sr, rng, 2700, 0.02), 0, 1, sr);
      mixInto(out, modes(0.25, sr, [[near(rng, 1920), 0.05, 0.2]]), 0.004, 1, sr);
      mixInto(out, k.knock(sr, rng, 240, false), 0, 0.3, sr);
      return out;
    }),
    // Butt down by the foot to load, the barrel and swivels jarring.
    'wpn-thud': sfx(0.75, 0.45, (sr, rng) => {
      const out = buf(0.45, sr);
      mixInto(out, rustle(sr, rng, 0.25, 0.3), 0, 1, sr);
      mixInto(out, k.knock(sr, rng, near(rng, 85), true), 0.08, 1, sr);
      mixInto(out, clack(sr, rng, 950, 0.012), 0.095, 0.25, sr);
      return out;
    }),
    'wpn-scrape': sfx(0.8, 0.75, (sr, rng) => {
      const out = buf(0.75, sr);
      mixInto(out, slide(sr, rng, 0.6, near(rng, 1500), near(rng, 3400)), 0, 1, sr);
      mixInto(out, clack(sr, rng, 2100, 0.03), 0.58, 0.35, sr);
      mixInto(out, rustle(sr, rng, 0.7, 0.2), 0, 1, sr);
      return out;
    }),
    // Two hard strokes on the charge, the barrel ringing under each.
    'wpn-ram': sfx(0.8, 0.85, (sr, rng) => {
      const out = buf(0.85, sr);
      for (const [at, level] of [
        [0, 1],
        [0.32 + rng() * 0.03, 0.85],
      ] as const) {
        mixInto(out, slide(sr, rng, 0.14, 2400, 1300), at, 0.35, sr);
        mixInto(out, k.knock(sr, rng, near(rng, 200), true), at + 0.11, level, sr);
        const barrel = modes(0.4, sr, [
          [near(rng, 640), 0.07, 0.3],
          [near(rng, 1730), 0.05, 0.18],
          [near(rng, 3300), 0.03, 0.1],
        ]);
        mixInto(out, barrel, at + 0.11, level, sr);
      }
      return out;
    }),
    'wpn-pick': sfx(0.45, 0.5, (sr, rng) => {
      const out = buf(0.5, sr);
      for (const at of [0, 0.13, 0.25]) {
        const scratch = granules(0.06, sr, rng, 500, 1.5);
        highpass(scratch, 4000, sr);
        mixInto(out, scratch, at + rng() * 0.02, 1, sr);
        mixInto(out, modes(0.08, sr, [[near(rng, 5200), 0.012, 0.25]]), at, 1, sr);
      }
      return out;
    }),
    'wpn-flint': sfx(0.6, 0.45, (sr, rng) => {
      const out = buf(0.45, sr);
      mixInto(out, clack(sr, rng, 3200, 0.01), 0, 0.8, sr);
      mixInto(out, clack(sr, rng, 2500, 0.012), 0.15 + rng() * 0.03, 0.65, sr);
      mixInto(out, clack(sr, rng, 1800, 0.02), 0.31, 0.5, sr);
      return out;
    }),
    // Cast up to the ready and full cock: the heavy second click of the lock.
    'wpn-ready': sfx(0.8, 0.6, (sr, rng) => {
      const out = buf(0.6, sr);
      mixInto(out, rustle(sr, rng, 0.3, 0.3), 0, 1, sr);
      mixInto(out, clack(sr, rng, 1900), 0.05, 0.75, sr);
      mixInto(out, clack(sr, rng, 1350, 0.03), 0.17, 1.1, sr);
      mixInto(out, modes(0.3, sr, [[near(rng, 1240), 0.06, 0.15]]), 0.18, 1, sr);
      mixInto(out, k.knock(sr, rng, 150, true), 0.17, 0.35, sr);
      return out;
    }),
    // A reload broken off: powder scattering and the piece knocking against the belt.
    'wpn-spill': sfx(0.55, 0.7, (sr, rng) => {
      const out = highpass(
        granules(0.7, sr, rng, 500, 1.6, (x) => (1 - x) ** 1.5),
        2400,
        sr,
      );
      mixInto(out, k.knock(sr, rng, near(rng, 180), true), 0.02, 0.7, sr);
      mixInto(out, clack(sr, rng, 1500), 0.11, 0.35, sr);
      return out;
    }),
    // A hand in an empty cartridge box: the leather flap and the bare wood block.
    'wpn-empty-box': sfx(0.55, 0.6, (sr, rng) => {
      const out = buf(0.6, sr);
      mixInto(out, rustle(sr, rng, 0.35, 0.6), 0, 1, sr);
      mixInto(out, k.knock(sr, rng, near(rng, 210), true), 0.22, 0.5, sr);
      mixInto(out, k.knock(sr, rng, near(rng, 250), true), 0.36, 0.3, sr);
      return out;
    }),
    // The bayonet stopped short against something: a dull tap of steel.
    'wpn-blocked': sfx(0.5, 0.3, (sr, rng) => {
      const out = buf(0.3, sr);
      mixInto(out, k.knock(sr, rng, near(rng, 230), true), 0, 0.7, sr);
      mixInto(out, clack(sr, rng, 1700, 0.012), 0.003, 0.4, sr);
      return out;
    }),
    // A ball striking earth: a slap, a low thud and the grit it throws.
    'wpn-impact-ground': sfx(
      0.9,
      0.7,
      (sr, rng) => {
        const out = buf(0.7, sr);
        const slap = bandpass(noise(out.length, rng), 500, 4000, sr);
        envelope(slap, 0, 0.012, sr);
        mixInto(out, slap, 0, 1.3, sr);
        const thump = tone(0.3, sr, (t) => 62 + 40 * Math.exp(-t / 0.02));
        envelope(thump, 0, 0.055, sr);
        mixInto(out, thump, 0, 0.9, sr);
        const dirt = lowpass(noise(out.length, rng), 800, sr);
        envelope(dirt, 0, 0.04, sr);
        mixInto(out, dirt, 0, 1.2, sr);
        const spray = granules(0.55, sr, rng, 420, 3, (x) => (1 - x) ** 2);
        highpass(spray, 900, sr);
        mixInto(out, spray, 0.03, 0.55, sr);
        return out;
      },
      { refDistance: 8, variants: 4, jitter: 0.08, send: 0.1 },
    ),
    'wpn-impact-body': sfx(
      0.7,
      0.5,
      (sr, rng) => {
        const out = buf(0.5, sr);
        const thump = tone(0.3, sr, (t) => 85 + 35 * Math.exp(-t / 0.02));
        envelope(thump, 0, 0.05, sr);
        mixInto(out, thump, 0, 1.1, sr);
        const dull = lowpass(lowpass(noise(out.length, rng), 520, sr), 600, sr);
        envelope(dull, 0, 0.07, sr);
        mixInto(out, dull, 0, 2, sr);
        const cloth = bandpass(noise(out.length, rng), 900, 3000, sr);
        envelope(cloth, 0, 0.014, sr);
        mixInto(out, cloth, 0, 0.5, sr);
        return out;
      },
      { refDistance: 8, jitter: 0.07 },
    ),
    // The player is hit: a heavy blow heard from inside, then a short dulled ring. No voice.
    'wpn-player-hit': sfx(
      0.8,
      0.9,
      (sr, rng) => {
        const out = buf(0.9, sr);
        const thump = tone(0.35, sr, (t) => 55 + 60 * Math.exp(-t / 0.03), [1, 0.4]);
        envelope(thump, 0.002, 0.09, sr);
        mixInto(out, thump, 0, 1.3, sr);
        const dull = lowpass(lowpass(noise(out.length, rng), 380, sr), 420, sr);
        envelope(dull, 0, 0.09, sr);
        mixInto(out, dull, 0, 2.4, sr);
        const ring = modes(0.9, sr, [
          [near(rng, 2900), 0.25, 0.035],
          [near(rng, 3050), 0.2, 0.025],
        ]);
        mixInto(out, ring, 0.03, 1, sr);
        return out;
      },
      { jitter: 0.05 },
    ),
    // The butt stroke: the piece drawn back and brought round, a rush of air and leather that
    // peaks as the wind-up ends (0.3 s); the blow is wood on a body.
    'wpn-butt-swing': sfx(0.6, 0.36, (sr, rng) => {
      const n = Math.floor(0.36 * sr);
      const air = bandpass(noise(n, rng), 450, 3200, sr);
      for (let i = 0; i < n; i++) {
        const p = i / n;
        const hump = p < 0.75 ? Math.pow(p / 0.75, 2) : Math.pow(1 - (p - 0.75) / 0.25, 1.5);
        air[i] = air[i]! * hump;
      }
      const out = buf(0.36, sr);
      mixInto(out, air, 0, 1.4, sr);
      const leather = lowpass(noise(n, rng), 300, sr);
      envelope(leather, 0.02, 0.09, sr);
      mixInto(out, leather, 0, 0.9, sr);
      mixInto(out, rustle(sr, rng, 0.3, 0.35), 0, 1, sr);
      fadeEdges(out, 0.01, 0.04, sr);
      return out;
    }),
    'wpn-butt-blow': sfx(
      0.85,
      0.5,
      (sr, rng) => {
        const out = buf(0.5, sr);
        mixInto(out, k.knock(sr, rng, near(rng, 120)), 0, 1, sr);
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
      { refDistance: 8 },
    ),
    // A sabre cut through air: thinner and higher than the butt.
    'wpn-sabre-swing': sfx(0.55, 0.32, (sr, rng) => {
      const n = Math.floor(0.32 * sr);
      const air = resonate(noise(n, rng), near(rng, 2600), 2.2, sr);
      for (let i = 0; i < n; i++) air[i] = air[i]! * Math.sin((Math.PI * i) / n) ** 3;
      mixInto(air, modes(0.3, sr, [[near(rng, 4300), 0.08, 0.03]]), 0.14, 1, sr);
      return air;
    }),
    // The socket slid over the muzzle, ending in the catch locking home.
    'wpn-bayonet-fix': sfx(
      0.6,
      1.1,
      (sr, rng) => {
        const out = buf(1.1, sr);
        const n = Math.floor(0.55 * sr);
        const scrape = bandpass(noise(n, rng), 1800, 6500, sr);
        for (let i = 0; i < n; i++)
          scrape[i] = scrape[i]! * Math.pow(i / n, 0.8) * (1 - (i / n) * 0.3);
        mixInto(out, scrape, 0.12, 0.8, sr);
        const ring = modes(0.5, sr, [
          [near(rng, 2650), 0.2, 0.14],
          [near(rng, 5300), 0.12, 0.06],
          [near(rng, 7950), 0.08, 0.03],
        ]);
        mixInto(out, ring, 0.6, 1, sr);
        mixInto(out, k.click(sr, rng, 1500, 1), 0.66, 1, sr);
        mixInto(out, k.knock(sr, rng, 160, true), 0.7, 0.5, sr);
        fadeEdges(out, 0.01, 0.06, sr);
        return out;
      },
      { variants: 2, jitter: 0.03 },
    ),
    // The catch released first, then the same scrape, shorter.
    'wpn-bayonet-remove': sfx(
      0.55,
      0.8,
      (sr, rng) => {
        const out = buf(0.8, sr);
        mixInto(out, k.click(sr, rng, 1400, 0.9), 0, 1, sr);
        const n = Math.floor(0.4 * sr);
        const scrape = bandpass(noise(n, rng), 1800, 6000, sr);
        for (let i = 0; i < n; i++)
          scrape[i] = scrape[i]! * Math.pow(1 - i / n, 0.7) * Math.min(1, i / (0.05 * sr));
        mixInto(out, scrape, 0.1, 0.8, sr);
        mixInto(out, k.knock(sr, rng, 200, true), 0.55, 0.4, sr);
        fadeEdges(out, 0.01, 0.05, sr);
        return out;
      },
      { variants: 2, jitter: 0.03 },
    ),
  };
}
