/**
 * Weather (E-25): the state that mission data sets (`environment.weather`, `setEnvironment
 * { weather, transitionSeconds }`) and the look it gives the sky, light, fog and grade.
 *
 * Nothing here draws. A weather is a handful of numbers (`WeatherLook`); `applyWeather` turns the
 * mood look the clock produced (sky-data.ts) into the look the targets receive, so overcast, fog,
 * rain, storm and snow ride on the same path as the hour: no new draw calls, no shader change, the
 * cost is a few multiplies when the look is applied (the rig re-applies only while something
 * moves). Greys are built from the mood's own luminance, so a night under cloud is still a night
 * and a noon under cloud is not.
 *
 * Time is sim seconds (`loop.totalSteps / 60`), like the hour transitions, so a weather change
 * follows the choice freeze and test stepping. Lightning is deterministic: strikes are placed by a
 * seeded generator on the same clock.
 *
 * No three.js in here, so it is tested with plain numbers.
 */
import type { Look, Rgb } from './sky-data';

export type WeatherId = 'clear' | 'overcast' | 'fog' | 'rain' | 'storm' | 'snow';

export const WEATHER_IDS: readonly WeatherId[] = [
  'clear',
  'overcast',
  'fog',
  'rain',
  'storm',
  'snow',
];

export function isWeatherId(v: unknown): v is WeatherId {
  return typeof v === 'string' && (WEATHER_IDS as readonly string[]).includes(v);
}

/** The numbers one weather is made of. Every field blends linearly between two weathers. */
export interface WeatherLook {
  /** 0..1 cloud cover: dims the sun and moon glow, hides the stars. */
  cover: number;
  /** Direct light multiplier (overcast light is mostly diffuse). */
  sunMul: number;
  /** Hemisphere and fill multiplier (skylight spreads, so it holds up while the sun goes). */
  hemiMul: number;
  /** Fog density and height multipliers. */
  fogMul: number;
  fogHeightMul: number;
  /** 0..1 how far the fog colour moves toward the weather grey. */
  fogGrey: number;
  /** 0..1 how far the sky gradient moves toward the weather grey. */
  skyGrey: number;
  /** Grey brightness against the mood's own luminance. */
  brightness: number;
  /** 0..1 grade saturation taken out. */
  desat: number;
  /** Exposure offset, stops. */
  exposureEV: number;
  /** 0..1 amounts for the screen layer (weather-layer.ts). */
  rain: number;
  snow: number;
  /** 0..1 strike rate scale; 0 has none. */
  lightning: number;
}

export const WEATHER_LOOKS: Readonly<Record<WeatherId, Readonly<WeatherLook>>> = {
  clear: {
    cover: 0,
    sunMul: 1,
    hemiMul: 1,
    fogMul: 1,
    fogHeightMul: 1,
    fogGrey: 0,
    skyGrey: 0,
    brightness: 1,
    desat: 0,
    exposureEV: 0,
    rain: 0,
    snow: 0,
    lightning: 0,
  },
  overcast: {
    cover: 0.85,
    sunMul: 0.3,
    hemiMul: 1.9,
    fogMul: 1.5,
    fogHeightMul: 1.3,
    fogGrey: 0.5,
    skyGrey: 0.8,
    brightness: 0.95,
    desat: 0.2,
    exposureEV: 0,
    rain: 0,
    snow: 0,
    lightning: 0,
  },
  fog: {
    cover: 0.55,
    sunMul: 0.55,
    hemiMul: 1.7,
    fogMul: 5,
    fogHeightMul: 2,
    fogGrey: 0.85,
    skyGrey: 0.6,
    brightness: 1.05,
    desat: 0.2,
    exposureEV: 0,
    rain: 0,
    snow: 0,
    lightning: 0,
  },
  rain: {
    cover: 0.95,
    sunMul: 0.18,
    hemiMul: 1.7,
    fogMul: 2.4,
    fogHeightMul: 1.6,
    fogGrey: 0.65,
    skyGrey: 0.9,
    brightness: 0.8,
    desat: 0.3,
    exposureEV: -0.25,
    rain: 0.7,
    snow: 0,
    lightning: 0,
  },
  storm: {
    cover: 1,
    sunMul: 0.08,
    hemiMul: 1.3,
    fogMul: 3,
    fogHeightMul: 1.8,
    fogGrey: 0.75,
    skyGrey: 0.95,
    brightness: 0.55,
    desat: 0.35,
    exposureEV: -0.5,
    rain: 1,
    snow: 0,
    lightning: 1,
  },
  snow: {
    cover: 0.8,
    sunMul: 0.35,
    hemiMul: 2,
    fogMul: 2.8,
    fogHeightMul: 1.8,
    fogGrey: 0.75,
    skyGrey: 0.85,
    brightness: 1.15,
    desat: 0.3,
    exposureEV: 0.15,
    rain: 0,
    snow: 1,
    lightning: 0,
  },
};

const KEYS = Object.keys(WEATHER_LOOKS.clear) as Array<keyof WeatherLook>;

/** Linear blend of two weather looks (`t` 0 gives `a`). */
export function blendWeather(a: WeatherLook, b: WeatherLook, t: number): WeatherLook {
  const out = { ...a };
  for (const k of KEYS) out[k] = a[k] + (b[k] - a[k]) * t;
  return out;
}

/** True when the look changes nothing (clear air). */
export function isNeutral(w: WeatherLook): boolean {
  const c = WEATHER_LOOKS.clear;
  for (const k of KEYS) if (Math.abs(w[k] - c[k]) > 1e-4) return false;
  return true;
}

// --- applying a weather to a mood look -------------------------------------------------

const lum = (c: Rgb): number => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const mix3 = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
/** A cool grey of luminance `l` (weather greys lean a little blue, as the skies do). */
const grey = (l: number): Rgb => [l * 0.94, l * 0.97, l];
const FLASH_SKY: Rgb = [0.78, 0.84, 1];

/** Lightning flash on the hemisphere and fill, added on top of the mood (units of the mood's). */
const FLASH_HEMI = 1.2;
const FLASH_ENV = 0.8;

/**
 * The mood look under a weather. `flash` (0..1) is a lightning pulse. Returns `look` itself when
 * nothing changes, so a clear sky costs nothing.
 */
export function applyWeather(look: Look, w: WeatherLook, flash = 0): Look {
  if (isNeutral(w) && flash <= 0.001) return look;
  const bright = w.brightness;
  const fogGreyTarget = grey(lum(look.fogColor) * bright);
  const horizonTarget = grey(lum(look.horizon) * bright);
  const zenithTarget = grey((lum(look.zenith) + lum(look.horizon)) * 0.5 * bright);
  let fogColor = mix3(look.fogColor, fogGreyTarget, w.fogGrey);
  let horizon = mix3(look.horizon, horizonTarget, w.skyGrey);
  let zenith = mix3(look.zenith, zenithTarget, w.skyGrey);
  let hemi = look.hemiIntensity * w.hemiMul;
  let env = look.envIntensity * w.hemiMul;
  if (flash > 0.001) {
    fogColor = mix3(fogColor, FLASH_SKY, flash * 0.35);
    horizon = mix3(horizon, FLASH_SKY, flash * 0.75);
    zenith = mix3(zenith, FLASH_SKY, flash * 0.6);
    hemi += FLASH_HEMI * flash;
    env += FLASH_ENV * flash;
  }
  return {
    ...look,
    fogColor,
    horizon,
    zenith,
    fogDensity: look.fogDensity * w.fogMul,
    fogHeight: look.fogHeight * w.fogHeightMul,
    lightIntensity: look.lightIntensity * w.sunMul,
    hemiIntensity: hemi,
    envIntensity: env,
    stars: look.stars * (1 - 0.97 * w.cover),
    bodyStrength: look.bodyStrength * (1 - 0.85 * w.cover),
    exposureEV: look.exposureEV + w.exposureEV,
    grade: { ...look.grade, saturation: look.grade.saturation * (1 - w.desat) },
  };
}

// --- lightning --------------------------------------------------------------------------

/** Speed of sound, m/s, for the thunder delay the audio side can use. */
export const SOUND_SPEED = 343;

export interface Strike {
  /** Sim seconds the strike starts. */
  at: number;
  /** 0.4..1 brightness of the main flash. */
  strength: number;
  /** Metres to the strike (thunder arrives `distance / SOUND_SPEED` later). */
  distance: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pulse shape of one strike: a main flash with a dimmer restrike a moment later (seconds). */
const MAIN_S = 0.14;
const RESTRIKE_AT = 0.2;
const RESTRIKE_S = 0.1;
/** Mean seconds between strikes at lightning 1; the gap is random in 0.5x to 1.5x. */
export const MEAN_GAP_S = 11;

/** The flash (0..1) of a strike `t` seconds after it started. */
export function strikeFlash(t: number, strength: number): number {
  if (t < 0) return 0;
  if (t < MAIN_S) return strength * Math.sin((t / MAIN_S) * Math.PI);
  const r = t - RESTRIKE_AT;
  if (r >= 0 && r < RESTRIKE_S) return strength * 0.6 * Math.sin((r / RESTRIKE_S) * Math.PI);
  return 0;
}

// --- the rig ---------------------------------------------------------------------------

export interface WeatherState {
  weather: WeatherId;
  /** The weather being moved to while a transition runs, else null. */
  to: WeatherId | null;
  /** 0..1 progress of the transition, 1 when none. */
  blend: number;
  look: WeatherLook;
  flash: number;
  strikes: number;
  lightning: 'auto' | 'off';
  /** Mean CPU ms a frame spent in `update` (the Low cost number). */
  updateMs: number;
}

export interface WeatherRigOptions {
  seed?: number;
  /** Called when a strike starts (thunder cue for audio). */
  onStrike?: (s: Strike) => void;
}

export class WeatherRig {
  private from: WeatherId;
  private toId: WeatherId | null = null;
  private start = 0;
  private seconds = 0;
  private cur: WeatherLook;
  private flashNow = 0;
  private strikeCount = 0;
  private nextAt = Number.NaN;
  private active: Strike | null = null;
  private rand: () => number;
  private lastNow = 0;
  private dirty = true;
  private lightningOff = false;
  private msSum = 0;
  private msN = 0;

  constructor(
    initial: WeatherId = 'clear',
    private readonly options: WeatherRigOptions = {},
  ) {
    this.from = initial;
    this.cur = { ...WEATHER_LOOKS[initial] };
    this.rand = mulberry32(options.seed ?? 0x5eed);
  }

  /** The weather now, or the one being moved to. */
  get weather(): WeatherId {
    return this.toId ?? this.from;
  }

  get look(): WeatherLook {
    return this.cur;
  }

  get flash(): number {
    return this.flashNow;
  }

  get lightningEnabled(): boolean {
    return !this.lightningOff;
  }

  set lightningEnabled(on: boolean) {
    this.lightningOff = !on;
    if (!on) {
      this.active = null;
      if (this.flashNow !== 0) {
        this.flashNow = 0;
        this.dirty = true;
      }
    }
  }

  /** Moves to `id` over `seconds` (0 jumps). Starts from wherever a transition in progress is. */
  setWeather(id: WeatherId, now = this.lastNow, seconds = 0): void {
    if (seconds <= 0) {
      this.from = id;
      this.toId = null;
      this.cur = { ...WEATHER_LOOKS[id] };
    } else {
      // Continue from the current mix: freeze it as a custom start.
      this.fromLook = { ...this.cur };
      this.toId = id;
      this.start = now;
      this.seconds = seconds;
    }
    this.nextAt = Number.NaN;
    this.dirty = true;
  }

  private fromLook: WeatherLook | null = null;

  /** Fires a strike now (debug panel, tests, scripted storms). */
  strike(now = this.lastNow, strength = 1, distance = 1200): void {
    const s: Strike = { at: now, strength: Math.min(1, Math.max(0.2, strength)), distance };
    this.active = s;
    this.strikeCount++;
    this.options.onStrike?.(s);
  }

  /**
   * Per frame, `now` in sim seconds. Returns true when the look or the flash changed (the caller
   * re-applies the mood look then); false and almost free when nothing moves.
   */
  update(now: number): boolean {
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    this.lastNow = now;
    let changed = this.dirty;
    this.dirty = false;
    if (this.toId) {
      const u = Math.min(1, Math.max(0, (now - this.start) / this.seconds));
      const base = this.fromLook ?? WEATHER_LOOKS[this.from];
      this.cur = blendWeather(base, WEATHER_LOOKS[this.toId], u);
      if (u >= 1) {
        this.from = this.toId;
        this.toId = null;
        this.fromLook = null;
        this.cur = { ...WEATHER_LOOKS[this.from] };
      }
      changed = true;
    }
    changed = this.stepLightning(now) || changed;
    if (typeof performance !== 'undefined') {
      this.msSum += performance.now() - t0;
      this.msN++;
      if (this.msN > 600) {
        this.msSum /= 2;
        this.msN = Math.floor(this.msN / 2);
      }
    }
    return changed;
  }

  private stepLightning(now: number): boolean {
    let flash = 0;
    if (this.active) {
      flash = strikeFlash(now - this.active.at, this.active.strength);
      if (now - this.active.at > RESTRIKE_AT + RESTRIKE_S) this.active = null;
    } else if (!this.lightningOff && this.cur.lightning > 0.01) {
      if (Number.isNaN(this.nextAt)) this.nextAt = now + this.gap();
      if (now >= this.nextAt) {
        this.strike(now, 0.5 + this.rand() * 0.5, 400 + this.rand() * 3600);
        this.nextAt = now + this.gap();
      }
    }
    if (flash < 1e-4) flash = 0;
    if (flash === this.flashNow) return false;
    this.flashNow = flash;
    return true;
  }

  private gap(): number {
    return (MEAN_GAP_S * (0.5 + this.rand())) / Math.max(0.2, this.cur.lightning);
  }

  state(): WeatherState {
    return {
      weather: this.from,
      to: this.toId,
      blend: this.toId
        ? Math.round(Math.min(1, (this.lastNow - this.start) / this.seconds) * 1000) / 1000
        : 1,
      look: this.cur,
      flash: Math.round(this.flashNow * 1000) / 1000,
      strikes: this.strikeCount,
      lightning: this.lightningOff ? 'off' : 'auto',
      updateMs: this.msN > 0 ? Math.round((this.msSum / this.msN) * 10000) / 10000 : 0,
    };
  }
}
