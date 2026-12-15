/**
 * The place the guns are heard in: a short stereo impulse response built from noise, for one
 * shared convolver. Open country answers late and thinly, woods scatter, streets slap back,
 * a ship's hold is short and close. No recorded rooms.
 */
import { lowpass, makeRng } from './dsp';

export type Space = 'open' | 'woods' | 'town' | 'interior';

interface Shape {
  seconds: number;
  /** Decay time constant of the diffuse tail. */
  tau: number;
  /** Seconds before the diffuse tail swells in. */
  onset: number;
  cutoff: number;
  /** Discrete slaps: how many, over which span, how loud against the tail. */
  taps: number;
  from: number;
  to: number;
  tap: number;
  /** Return level of the convolver. */
  level: number;
}

export const SPACES: Readonly<Record<Space, Shape>> = {
  open: {
    seconds: 1.4,
    tau: 0.4,
    onset: 0.09,
    cutoff: 2200,
    taps: 5,
    from: 0.12,
    to: 0.7,
    tap: 9,
    level: 0.75,
  },
  woods: {
    seconds: 1.5,
    tau: 0.42,
    onset: 0.04,
    cutoff: 2600,
    taps: 22,
    from: 0.02,
    to: 0.4,
    tap: 4,
    level: 1,
  },
  town: {
    seconds: 1.2,
    tau: 0.3,
    onset: 0.02,
    cutoff: 3600,
    taps: 9,
    from: 0.025,
    to: 0.24,
    tap: 10,
    level: 1.1,
  },
  interior: {
    seconds: 0.55,
    tau: 0.11,
    onset: 0.004,
    cutoff: 2800,
    taps: 12,
    from: 0.004,
    to: 0.06,
    tap: 5,
    level: 1.3,
  },
};

/** Which space a mission is heard in. */
export function spaceFor(missionId: string): Space {
  if (missionId.includes('below-deck')) return 'interior';
  // The Boston streets.
  if (missionId.startsWith('a3-')) return 'town';
  return /road|meadows|monongahela|oriskany|kings-mountain|walk|edge-hill|camden/.test(missionId)
    ? 'woods'
    : 'open';
}

/** Left and right impulse responses of a space. */
export function impulse(space: Space, sr: number): [Float32Array, Float32Array] {
  const s = SPACES[space];
  const side = (seed: number): Float32Array => {
    const rng = makeRng(seed);
    const out = new Float32Array(Math.floor(s.seconds * sr));
    for (let i = 0; i < out.length; i++) {
      const t = i / sr;
      const swell = Math.min(1, t / s.onset);
      out[i] = (rng() * 2 - 1) * swell * Math.exp(-t / s.tau);
    }
    for (let k = 0; k < s.taps; k++) {
      const at = s.from + (s.to - s.from) * ((k + rng()) / s.taps);
      const level = s.tap * (1 - (0.7 * k) / s.taps) * (rng() < 0.5 ? -1 : 1);
      // A slap is a few milliseconds of the report, not a single click.
      const start = Math.floor(at * sr);
      const len = Math.floor(0.004 * sr);
      for (let i = 0; i < len && start + i < out.length; i++) {
        out[start + i] = out[start + i]! + (rng() * 2 - 1) * level * (1 - i / len);
      }
    }
    return lowpass(out, s.cutoff, sr);
  };
  return [side(1771), side(1775)];
}
