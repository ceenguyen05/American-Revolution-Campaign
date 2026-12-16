/**
 * Single calls laid over the looping beds, so a place does not repeat itself every few
 * seconds: birds by day, owl and crickets by night, gusts in bad weather, the ship's timber
 * below deck. Pure: it says what to play and where; ./world-audio plays it. The birds and
 * insects fall silent for a while after gunfire.
 */
import { makeRng, type Rng } from './dsp';
import type { Season, Weather } from '../missions/schema';

export interface AmbienceSetting {
  season: Season;
  /** Local solar hour at mission start. */
  hour: number;
  weather: Weather;
  /** Under a roof (below deck): no sky, no birds. */
  interior: boolean;
  /** Streets and yards: a dog, a hammer, a far bell on top of the sky. */
  town?: boolean;
}

/** Missions walked in the Boston streets (the same ones `surfaceFor` paves). */
export const isTownMission = (missionId: string): boolean => missionId.startsWith('a3-');

export interface AmbientCall {
  sound: string;
  /** Radians round the listener, metres out and up. */
  bearing: number;
  distance: number;
  height: number;
}

interface Voice {
  sound: string;
  weight: number;
  near: number;
  far: number;
  height: number;
  /** Stops calling when guns are about. */
  shy: boolean;
}

const voice = (
  sound: string,
  weight: number,
  near: number,
  far: number,
  height: number,
  shy = false,
): Voice => ({ sound, weight, near, far, height, shy });

/** Seconds the shy ones stay quiet after a shot. */
export const HUSH_SECONDS = 25;

export function ambientVoices(s: AmbienceSetting): Voice[] {
  if (s.interior) return [voice('snd-timber-tick', 1, 3, 9, 1)];
  // The dawn chorus starts well before sunrise.
  const night = s.hour < 4.5 || s.hour >= 20;
  const winter = s.season === 'winter' || s.weather === 'snow';
  const wet = s.weather === 'rain' || s.weather === 'storm';
  const list: Voice[] = [
    voice('snd-wind-gust', s.weather === 'storm' ? 8 : winter ? 4 : 1, 8, 18, 3),
  ];
  if (wet) return list;
  if (night) {
    if (!winter && s.season !== 'spring') {
      list.push(voice('snd-cricket-chirp', 6, 6, 20, 0, true));
    }
    list.push(voice('snd-owl-hoot', 1, 30, 70, 8, true), voice('snd-dog-far', 0.5, 90, 200, 0));
    if (s.town)
      list.push(
        voice('snd-dog-bark', 0.5, 60, 140, 0),
        voice('snd-bell-distant', 0.15, 150, 320, 25),
      );
  } else {
    const songs = winter ? 0 : s.season === 'autumn' ? 2 : 6;
    if (songs > 0) list.push(voice('snd-bird-song', songs, 10, 35, 6, true));
    list.push(voice('snd-bird-crow', winter || s.season === 'autumn' ? 2 : 0.6, 35, 90, 12));
    if (s.town) {
      // Work and a dog down the street: far enough that none of it reads as a cue.
      list.push(
        voice('snd-dog-bark', 1, 60, 150, 0),
        voice('snd-hammer-nails', 1, 50, 130, 1),
        voice('snd-bell-distant', 0.2, 150, 320, 25),
      );
    }
  }
  return list;
}

export class Ambience {
  private readonly rng: Rng;
  private wait: number;
  private hushed = 0;
  private voices: Voice[];

  constructor(
    private setting: AmbienceSetting,
    seed = 1783,
  ) {
    this.rng = makeRng(seed);
    this.voices = ambientVoices(setting);
    this.wait = 3 + this.rng() * 4;
  }

  setWeather(weather: Weather): void {
    this.setting = { ...this.setting, weather };
    this.voices = ambientVoices(this.setting);
  }

  /** Guns: the birds stop. */
  hush(): void {
    this.hushed = HUSH_SECONDS;
  }

  /** Advances by `dt` seconds; returns a call when one is due. */
  update(dt: number): AmbientCall | null {
    if (this.hushed > 0) this.hushed -= dt;
    this.wait -= dt;
    if (this.wait > 0) return null;
    this.wait = 2.5 + this.rng() * 6;
    let total = 0;
    for (const v of this.voices) total += v.weight;
    let pick = this.rng() * total;
    for (const v of this.voices) {
      pick -= v.weight;
      if (pick > 0) continue;
      if (v.shy && this.hushed > 0) return null;
      return {
        sound: v.sound,
        bearing: this.rng() * Math.PI * 2,
        distance: v.near + this.rng() * (v.far - v.near),
        height: v.height,
      };
    }
    return null;
  }
}
