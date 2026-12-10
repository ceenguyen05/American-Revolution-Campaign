/**
 * E-25: weather without a GPU. The weather looks and how they change a mood look, the rig's
 * transitions and lightning, the analytic sky's response, and the screen layer's switches.
 */
import { describe, expect, it } from 'vitest';
import { Scene } from 'three/webgpu';
import { PRESETS } from '../../src/core/presets';
import { SkyRig } from '../../src/render/sky';
import { sunPosition } from '../../src/render/sun';
import { mini } from './fixtures/mini-skies';
import { lookAt, parseSkies, type Look } from '../../src/render/env/sky-data';
import {
  MEAN_GAP_S,
  WEATHER_IDS,
  WEATHER_LOOKS,
  WeatherRig,
  applyWeather,
  blendWeather,
  isNeutral,
  isWeatherId,
  strikeFlash,
  type Strike,
} from '../../src/render/env/weather';
import { PrecipLayer } from '../../src/render/env/weather-layer';

const skies = parseSkies(mini());
const noon = lookAt(skies, 34)!; // sun, no stars
const night = lookAt(skies, 22)!; // moon, stars 1

const lum = (c: readonly [number, number, number]): number =>
  0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const chroma = (c: readonly [number, number, number]): number => Math.max(...c) - Math.min(...c);

describe('weather table', () => {
  it('knows the six mission weathers and only clear is neutral', () => {
    expect([...WEATHER_IDS].sort()).toEqual(['clear', 'fog', 'overcast', 'rain', 'snow', 'storm']);
    for (const id of WEATHER_IDS) expect(isNeutral(WEATHER_LOOKS[id])).toBe(id === 'clear');
    expect(isWeatherId('rain')).toBe(true);
    expect(isWeatherId('hail')).toBe(false);
    expect(isWeatherId(undefined)).toBe(false);
  });

  it('blends linearly', () => {
    const m = blendWeather(WEATHER_LOOKS.clear, WEATHER_LOOKS.storm, 0.5);
    expect(m.cover).toBeCloseTo(0.5, 9);
    expect(m.fogMul).toBeCloseTo(2, 9);
    expect(blendWeather(WEATHER_LOOKS.clear, WEATHER_LOOKS.storm, 0).sunMul).toBe(1);
    expect(blendWeather(WEATHER_LOOKS.clear, WEATHER_LOOKS.storm, 1).sunMul).toBeCloseTo(0.08, 9);
  });
});

describe('applyWeather on a mood look', () => {
  it('returns the look itself in clear air (costs nothing)', () => {
    expect(applyWeather(noon, WEATHER_LOOKS.clear)).toBe(noon);
    expect(applyWeather(noon, WEATHER_LOOKS.clear, 0)).toBe(noon);
  });

  it('overcast: dimmer sun, denser and greyer fog, flatter sky, less colour, no stars', () => {
    const o = applyWeather(noon, WEATHER_LOOKS.overcast);
    expect(o.lightIntensity).toBeCloseTo(noon.lightIntensity * 0.3, 6);
    expect(o.hemiIntensity).toBeGreaterThan(noon.hemiIntensity);
    expect(o.fogDensity).toBeCloseTo(noon.fogDensity * 1.5, 9);
    expect(o.fogHeight).toBeGreaterThan(noon.fogHeight);
    const midday = lookAt(skies, 36)!; // pure noon mood
    const om = applyWeather(midday, WEATHER_LOOKS.overcast);
    const ratio = (c: readonly [number, number, number]): number => chroma(c) / lum(c);
    expect(ratio(om.horizon)).toBeLessThan(ratio(midday.horizon) * 0.6);
    expect(lum(om.zenith)).toBeGreaterThan(lum(midday.zenith)); // overcast is brighter overhead than a deep blue
    expect(o.grade.saturation).toBeCloseTo(noon.grade.saturation * 0.8, 6);
    expect(o.bodyStrength).toBeLessThan(noon.bodyStrength);
    const n = applyWeather(night, WEATHER_LOOKS.overcast);
    expect(n.stars).toBeLessThan(night.stars * 0.2);
  });

  it('a night under cloud is still darker than a day under cloud', () => {
    const day = applyWeather(noon, WEATHER_LOOKS.rain);
    const dark = applyWeather(night, WEATHER_LOOKS.rain);
    expect(lum(dark.horizon)).toBeLessThan(lum(day.horizon));
    expect(lum(dark.fogColor)).toBeLessThan(lum(day.fogColor) + 1e-9);
  });

  it('fog thickens the most; storm is the darkest and carries an exposure drop', () => {
    const f = applyWeather(noon, WEATHER_LOOKS.fog);
    const r = applyWeather(noon, WEATHER_LOOKS.rain);
    const s = applyWeather(noon, WEATHER_LOOKS.storm);
    expect(f.fogDensity).toBeGreaterThan(r.fogDensity);
    expect(f.fogDensity).toBeGreaterThan(s.fogDensity);
    expect(s.lightIntensity).toBeLessThan(r.lightIntensity);
    expect(s.exposureEV).toBeLessThan(noon.exposureEV);
    expect(lum(s.horizon)).toBeLessThan(lum(r.horizon));
  });

  it('snow lifts brightness and exposure', () => {
    const s = applyWeather(noon, WEATHER_LOOKS.snow);
    expect(s.exposureEV).toBeGreaterThan(noon.exposureEV);
    expect(lum(s.fogColor)).toBeGreaterThan(lum(noon.fogColor) * 0.95);
  });

  it('does not change what it should not (azimuth, hour, body, moon phase)', () => {
    const o: Look = applyWeather(noon, WEATHER_LOOKS.storm);
    expect(o.azimuthDeg).toBe(noon.azimuthDeg);
    expect(o.elevationDeg).toBe(noon.elevationDeg);
    expect(o.body).toBe(noon.body);
    expect(o.moonCell).toBe(noon.moonCell);
    expect(o.hour).toBe(noon.hour);
    // The input is not touched.
    expect(noon.fogDensity).toBeCloseTo(0.001, 9);
  });

  it('a lightning flash lights the hemisphere, fill and sky', () => {
    const base = applyWeather(night, WEATHER_LOOKS.storm);
    const lit = applyWeather(night, WEATHER_LOOKS.storm, 1);
    expect(lit.hemiIntensity).toBeGreaterThan(base.hemiIntensity + 1);
    expect(lit.envIntensity).toBeGreaterThan(base.envIntensity + 0.5);
    expect(lum(lit.horizon)).toBeGreaterThan(lum(base.horizon) * 2);
    // Even in clear air a flash shows (a scripted strike).
    expect(applyWeather(night, WEATHER_LOOKS.clear, 1)).not.toBe(night);
  });
});

describe('WeatherRig', () => {
  it('starts in the weather it is given and is idle (update does nothing) once settled', () => {
    const rig = new WeatherRig('rain');
    expect(rig.weather).toBe('rain');
    expect(rig.look.rain).toBe(WEATHER_LOOKS.rain.rain);
    expect(rig.update(0)).toBe(true); // first frame reports the initial look
    expect(rig.update(0.1)).toBe(false);
    expect(rig.update(5)).toBe(false);
  });

  it('jumps with zero seconds', () => {
    const rig = new WeatherRig();
    rig.update(0);
    rig.setWeather('fog', 1, 0);
    expect(rig.update(1)).toBe(true);
    expect(rig.look.fogMul).toBe(5);
    expect(rig.state().to).toBeNull();
  });

  it('blends over the transition on the sim clock and ends exactly on the target', () => {
    const rig = new WeatherRig('clear');
    rig.update(0);
    rig.setWeather('overcast', 10, 20);
    expect(rig.weather).toBe('overcast');
    rig.update(20); // halfway
    expect(rig.look.cover).toBeCloseTo(0.425, 6);
    expect(rig.state().to).toBe('overcast');
    expect(rig.state().blend).toBeCloseTo(0.5, 3);
    expect(rig.update(31)).toBe(true);
    expect(rig.look).toEqual(WEATHER_LOOKS.overcast);
    expect(rig.state().to).toBeNull();
    expect(rig.update(32)).toBe(false);
  });

  it('a second change mid-transition starts from where the picture is', () => {
    const rig = new WeatherRig('clear');
    rig.update(0);
    rig.setWeather('storm', 0, 10);
    rig.update(5);
    const mid = rig.look.cover;
    expect(mid).toBeCloseTo(0.5, 6);
    rig.setWeather('clear', 5, 10);
    rig.update(5.001);
    expect(rig.look.cover).toBeCloseTo(mid, 2);
    rig.update(15);
    expect(rig.look.cover).toBeCloseTo(0, 6);
  });

  it('keeps its update cost on record (tens of microseconds, well under the 0.5 ms budget)', () => {
    const rig = new WeatherRig('storm');
    rig.lightningEnabled = false;
    for (let i = 0; i < 400; i++) rig.update(i / 60);
    expect(rig.state().updateMs).toBeLessThan(0.05);
  });
});

describe('lightning', () => {
  it('has a main flash and a dimmer restrike, zero outside them', () => {
    expect(strikeFlash(-0.1, 1)).toBe(0);
    expect(strikeFlash(0.07, 1)).toBeCloseTo(1, 6);
    expect(strikeFlash(0.17, 1)).toBe(0);
    expect(strikeFlash(0.25, 1)).toBeCloseTo(0.6, 6);
    expect(strikeFlash(0.4, 1)).toBe(0);
  });

  it('a storm strikes on its own, seeded, with a thunder distance', () => {
    const run = (seed: number): Strike[] => {
      const strikes: Strike[] = [];
      const rig = new WeatherRig('storm', { seed, onStrike: (s) => strikes.push(s) });
      for (let i = 0; i <= 60 * 120; i++) rig.update(i / 60);
      return strikes;
    };
    const a = run(7);
    expect(a.length).toBeGreaterThanOrEqual(5);
    expect(a.length).toBeLessThanOrEqual(30);
    for (let i = 1; i < a.length; i++) {
      const gap = a[i]!.at - a[i - 1]!.at;
      expect(gap).toBeGreaterThan(MEAN_GAP_S * 0.5 - 0.05);
      expect(gap).toBeLessThan(MEAN_GAP_S * 1.5 + 0.05);
    }
    for (const s of a) {
      expect(s.strength).toBeGreaterThanOrEqual(0.5);
      expect(s.distance).toBeGreaterThanOrEqual(400);
    }
    expect(run(7).map((s) => s.at)).toEqual(a.map((s) => s.at));
    expect(run(8).map((s) => s.at)).not.toEqual(a.map((s) => s.at));
  });

  it('rain and clear weather have none; the switch turns it off; a manual strike always fires', () => {
    for (const id of ['rain', 'clear', 'snow'] as const) {
      const strikes: Strike[] = [];
      const rig = new WeatherRig(id, { onStrike: (s) => strikes.push(s) });
      for (let i = 0; i < 60 * 60; i++) rig.update(i / 60);
      expect(strikes).toHaveLength(0);
    }
    const strikes: Strike[] = [];
    const rig = new WeatherRig('storm', { onStrike: (s) => strikes.push(s) });
    rig.lightningEnabled = false;
    for (let i = 0; i < 60 * 60; i++) rig.update(i / 60);
    expect(strikes).toHaveLength(0);
    rig.strike(60, 1, 1000);
    expect(strikes).toHaveLength(1);
  });

  it('the flash rises and falls through update, and reports changes only while it moves', () => {
    const rig = new WeatherRig('clear');
    rig.update(0);
    rig.strike(1, 1);
    let peak = 0;
    let changes = 0;
    for (let t = 1; t < 1.6; t += 1 / 60) {
      if (rig.update(t)) changes++;
      peak = Math.max(peak, rig.flash);
    }
    expect(peak).toBeGreaterThan(0.9);
    expect(changes).toBeGreaterThan(5);
    expect(rig.flash).toBe(0);
    expect(rig.update(2)).toBe(false);
  });

  it('leaving the storm stops the strikes', () => {
    const strikes: Strike[] = [];
    const rig = new WeatherRig('storm', { onStrike: (s) => strikes.push(s) });
    rig.update(0);
    rig.setWeather('clear', 0, 0);
    for (let i = 0; i < 60 * 120; i++) rig.update(i / 60);
    expect(strikes).toHaveLength(0);
  });
});

describe('analytic sky under weather', () => {
  const sun = sunPosition('1775-04-19', 42.4, 12);
  const make = (): SkyRig => {
    const rig = new SkyRig(new Scene(), PRESETS.low);
    rig.setSun(sun);
    return rig;
  };

  it('dims the sun, thickens the fog, clouds the sky, and gives it all back', () => {
    const rig = make();
    const clear = {
      sun: rig.sun.intensity,
      fog: rig.fogDensity.value,
      cov: rig.sky.cloudCoverage.value as number,
      hemi: rig.ambient.intensity,
      colour: rig.fogColor.value.clone(),
    };
    rig.setWeather(WEATHER_LOOKS.rain);
    expect(rig.sun.intensity).toBeCloseTo(clear.sun * 0.18, 6);
    expect(rig.fogDensity.value).toBeCloseTo(clear.fog * 2.4, 9);
    expect(rig.sky.cloudCoverage.value as number).toBeGreaterThan(clear.cov);
    expect(rig.ambient.intensity).toBeCloseTo(clear.hemi * 1.7, 6);
    const c = rig.fogColor.value;
    expect(Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b)).toBeLessThan(
      Math.max(clear.colour.r, clear.colour.g, clear.colour.b) -
        Math.min(clear.colour.r, clear.colour.g, clear.colour.b),
    );
    rig.setWeather(null);
    expect(rig.sun.intensity).toBeCloseTo(clear.sun, 6);
    expect(rig.fogDensity.value).toBeCloseTo(clear.fog, 12);
    expect(rig.sky.cloudCoverage.value).toBeCloseTo(clear.cov, 9);
    expect(rig.fogColor.value.r).toBeCloseTo(clear.colour.r, 6);
  });

  it('a new sun position keeps the weather; setFog is the base the weather multiplies', () => {
    const rig = make();
    rig.setWeather(WEATHER_LOOKS.fog);
    rig.setSun(sunPosition('1775-04-19', 42.4, 14));
    expect(rig.fogDensity.value).toBeCloseTo(0.00025 * 5, 9);
    rig.setFog({ density: 0.0004 });
    expect(rig.fogDensity.value).toBeCloseTo(0.002, 9);
    expect(rig.fogHeight.value).toBeCloseTo(50, 6);
  });

  it('a mood sky ignores it until the sky is handed back', () => {
    const rig = make();
    rig.setLook({
      direction: { x: 0, y: 1, z: 0 },
      elevationDeg: 60,
      lightColor: [1, 1, 1],
      lightIntensity: 2,
      hemiSky: [1, 1, 1],
      hemiGround: [0, 0, 0],
      hemiIntensity: 0.5,
      fillColor: [1, 1, 1],
      fillIntensity: 0.2,
      fogColor: [0.5, 0.5, 0.5],
      fogDensity: 0.003,
      fogHeight: 10,
    });
    rig.setWeather(WEATHER_LOOKS.storm);
    expect(rig.sun.intensity).toBe(2);
    expect(rig.fogDensity.value).toBeCloseTo(0.003, 9);
    rig.setLook(null);
    rig.setSun(sun);
    expect(rig.sun.intensity).toBeCloseTo(3.2 * 0.08, 3);
    expect(rig.fogDensity.value).toBeCloseTo(0.00025 * 3, 9);
  });
});

describe('PrecipLayer', () => {
  it('draws nothing until there is rain or snow, then one quad each', () => {
    const scene = new Scene();
    const layer = new PrecipLayer();
    layer.addTo(scene);
    expect(layer.stats().drawn).toBe(0);
    expect(scene.children.every((c) => !c.visible)).toBe(true);
    layer.set(0.7, 0, [0.4, 0.4, 0.45]);
    expect(layer.stats()).toEqual({ rain: 0.7, snow: 0, drawn: 1 });
    layer.set(0, 1, [0.4, 0.4, 0.45]);
    expect(layer.stats()).toEqual({ rain: 0, snow: 1, drawn: 1 });
    layer.set(1, 1, [0.4, 0.4, 0.45]);
    expect(layer.stats().drawn).toBe(2);
    layer.set(0, 0, [0.4, 0.4, 0.45]);
    expect(layer.stats().drawn).toBe(0);
    layer.update(1, 16 / 9);
    layer.dispose();
    expect(scene.children).toHaveLength(0);
  });

  it('the quads draw last, ignore depth and cover the screen', () => {
    const scene = new Scene();
    const layer = new PrecipLayer();
    layer.addTo(scene);
    for (const mesh of scene.children) {
      expect(mesh.renderOrder).toBeGreaterThanOrEqual(1000);
      expect(mesh.frustumCulled).toBe(false);
    }
    layer.dispose();
  });
});

import { SHELTER_FADE_SECONDS, stepShelter } from '../../src/render/env/shelter-fade';

describe('E-30 shelter fade', () => {
  it('fades precipitation out in about 0.4 s under cover and back in outside', () => {
    expect(SHELTER_FADE_SECONDS).toBeCloseTo(0.4);
    let open = 1;
    for (let i = 0; i < 12; i++) open = stepShelter(open, true, 1 / 30);
    expect(open).toBe(0);
    expect(stepShelter(1, true, 0.2)).toBeCloseTo(0.5);
    expect(stepShelter(0, false, 0.2)).toBeCloseTo(0.5);
    expect(stepShelter(0.9, false, 1)).toBe(1);
    expect(stepShelter(0.5, true, -1)).toBe(0.5);
  });
});
