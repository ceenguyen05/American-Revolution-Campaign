/**
 * E-22: the mood sky data (parse, star catalogue, clock interpolation) and the environment
 * rig (hour, transitions, release to the analytic sky). Pure code, fake targets, fake clock.
 */
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { mini } from './fixtures/mini-skies';
import {
  EnvironmentRig,
  type EnvTargets,
  type EnvironmentState,
} from '../../src/render/env/environment';
import {
  azElToDir,
  decodeStars,
  foldHour,
  hexToRgb,
  hourDelta,
  lerpAngleDeg,
  lookAt,
  lookOfMood,
  parseSkies,
  type Look,
} from '../../src/render/env/sky-data';

describe('parseSkies', () => {
  it('reads moods, keyframes, moon cells and the display scale', () => {
    const s = parseSkies(mini());
    expect([...s.moods.keys()]).toEqual(['night', 'dawn', 'noon']);
    expect(s.keyframes.map((k) => k.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(s.moonCells.get('waning_gibbous_86')).toEqual({ cell: 1, cols: 2 });
    expect(s.moonScale).toBe(2.4);
    expect(s.moods.get('noon')!.background.horizon[0]).toBeCloseTo(0xc0 / 255);
  });

  it('names the bad field', () => {
    const bad = mini();
    (bad.moods.noon.grade as { gamma: unknown }).gamma = 'x';
    expect(() => parseSkies(bad)).toThrow(/moods\.noon\.grade\.gamma/);
    const unknown = mini();
    unknown.keyframes[0]!.mood = 'nope';
    expect(() => parseSkies(unknown)).toThrow(/unknown mood nope/);
    expect(() => parseSkies({ moods: {}, keyframes: [] })).toThrow();
    expect(() => hexToRgb('red')).toThrow();
  });
});

describe('the keyframe clock', () => {
  const skies = parseSkies(mini());

  it('folds mission hours (0 to 24) onto the clock and refuses hours outside it', () => {
    expect(foldHour(skies, 22)).toBe(22);
    expect(foldHour(skies, 4.5)).toBe(28.5);
    expect(foldHour(skies, 9)).toBe(33);
    expect(foldHour(skies, 24 + 9)).toBe(33);
    // clock covers 22..36 (+1 either side): 14:00 is 38, past the held hour
    expect(foldHour(skies, 14)).toBeNull();
    expect(foldHour(skies, 21.5)).toBe(21.5); // held half an hour before the first keyframe
    expect(foldHour(skies, 12.5)).toBe(36.5); // held half an hour after the last
  });

  it('is exact on a keyframe and linear between two moods', () => {
    const at = lookAt(skies, 29)!;
    expect(at.mood).toBe('dawn');
    expect(at.blend).toBe(0);
    expect(at.azimuthDeg).toBeCloseTo(72);
    // halfway between dawn (29) and noon (36): colours and intensities average
    const mid = lookAt(skies, 32.5)!;
    expect(mid.blend).toBeCloseTo(0.5);
    expect(mid.lightIntensity).toBeCloseTo(2);
    expect(mid.exposureEV).toBeCloseTo(0.25);
    expect(mid.grade.gain[0]).toBeCloseTo(1.05);
    expect(mid.horizon[0]).toBeCloseTo((0xc0 / 255 + 0xc0 / 255) / 2);
  });

  it('moves the body between keyframes of one mood', () => {
    const l = lookAt(skies, 24)!;
    expect(l.body).toBe('moon');
    expect(l.moodB).toBe('night');
    expect(l.blend).toBe(0);
    expect(l.azimuthDeg).toBeCloseTo(130);
    expect(l.elevationDeg).toBeCloseTo(14);
    expect(l.moonCell).toBe(0);
    expect(l.stars).toBe(1);
  });

  it('dips the light while the moon hands over to the sun, and swaps the body once', () => {
    const before = lookAt(skies, 26.1)!;
    const mid = lookAt(skies, 27.5)!;
    const after = lookAt(skies, 28.9)!;
    expect(before.body).toBe('moon');
    expect(after.body).toBe('sun');
    expect(mid.bodyStrength).toBeLessThan(0.45);
    expect(before.bodyStrength).toBeGreaterThan(0.9);
    expect(after.bodyStrength).toBeGreaterThan(0.9);
    expect(after.moonCell).toBe(-1);
  });

  it('takes the moon phase cell from the keyframe', () => {
    expect(lookAt(skies, 26)!.moonCell).toBe(0);
    const pinned = lookOfMood(skies, 'night')!;
    expect(pinned.moonCell).toBe(0);
    expect(lookOfMood(skies, 'missing')).toBeNull();
  });

  it('keeps every number finite across the whole clock', () => {
    for (let h = 21; h <= 37.2; h += 0.05) {
      const l = lookAt(skies, h);
      if (!l) continue;
      for (const v of [
        l.lightIntensity,
        l.exposureEV,
        l.fogDensity,
        l.stars,
        l.azimuthDeg,
        l.elevationDeg,
      ])
        expect(Number.isFinite(v)).toBe(true);
    }
  });
});

describe('angles and directions', () => {
  it('blends bearings the short way and in 0..360', () => {
    expect(lerpAngleDeg(350, 10, 0.5)).toBeCloseTo(0);
    expect(lerpAngleDeg(10, 350, 0.25)).toBeCloseTo(5);
    expect(lerpAngleDeg(90, 180, 0.5)).toBeCloseTo(135);
  });

  it('puts north at -z and east at +x (ADR 0003)', () => {
    const n = azElToDir(0, 0);
    const e = azElToDir(90, 0);
    const up = azElToDir(0, 90);
    expect(n[2]).toBeCloseTo(-1);
    expect(e[0]).toBeCloseTo(1);
    expect(up[1]).toBeCloseTo(1);
  });

  it('takes the shorter way round the 24-hour day', () => {
    expect(hourDelta(23.9, 0.2)).toBeCloseTo(0.3);
    expect(hourDelta(2, 23)).toBeCloseTo(-3);
    expect(hourDelta(10, 10)).toBeCloseTo(0);
  });
});

describe('the star catalogue', () => {
  function record(az: number, el: number, mag: number, tint: number): number[] {
    const b = new Uint8Array(6);
    const dv = new DataView(b.buffer);
    dv.setUint16(0, Math.round((az / 360) * 65535), true);
    dv.setInt16(2, Math.round((el / 90) * 32767), true);
    b[4] = mag;
    b[5] = tint;
    return [...b];
  }

  it('decodes azimuth, elevation, size and tint', () => {
    const bytes = Uint8Array.from([
      ...record(0, 0, 255, 0), // due north on the horizon, brightest, warm
      ...record(90, 45, 0, 2), // east, 45 up, faintest, blue-white
      ...record(180, 90, 128, 1), // zenith
    ]);
    const records = btoa(String.fromCharCode(...bytes));
    const cat = decodeStars({ count: 3, pixelSizePx: [1.2, 2.6], records });
    expect(cat.count).toBe(3);
    expect(cat.dirs[2]).toBeCloseTo(-1, 3); // north is -z
    expect(cat.dirs[3]).toBeGreaterThan(0.7); // east
    expect(cat.dirs[4]).toBeCloseTo(Math.SQRT1_2, 2);
    expect(cat.dirs[7]).toBeCloseTo(1, 3);
    expect(cat.sizes[0]).toBeCloseTo(2.6);
    expect(cat.sizes[1]).toBeCloseTo(1.2);
    expect(cat.colors[0]).toBeGreaterThan(cat.colors[2]!); // warm: red over blue
    expect(cat.colors[5]).toBeGreaterThan(cat.colors[3]!); // blue-white: blue over red
    for (let i = 0; i < cat.count; i++) {
      const len = Math.hypot(cat.dirs[i * 3]!, cat.dirs[i * 3 + 1]!, cat.dirs[i * 3 + 2]!);
      expect(len).toBeCloseTo(1, 4);
    }
  });

  it('ignores a truncated record list', () => {
    const records = btoa(String.fromCharCode(...record(10, 10, 100, 1), 1, 2));
    expect(decodeStars({ count: 5, pixelSizePx: [1.2, 2.6], records }).count).toBe(1);
  });
});

const SPEC = new URL('../../assets-src/pipelines/specs/env/skies.json', import.meta.url);

describe.skipIf(!existsSync(SPEC))('the real skies spec', () => {
  const skies = parseSkies(JSON.parse(readFileSync(SPEC, 'utf8')));

  it('has the nine slice moods and a keyframe clock from 22 to 43', () => {
    expect(skies.moods.size).toBe(9);
    expect(skies.keyframes.length).toBeGreaterThanOrEqual(20);
    expect(skies.keyframes[0]!.hour).toBe(22);
    expect(foldHour(skies, 4.5)).toBe(28.5);
    expect(lookAt(skies, 9)!.mood).toBe('morning');
    expect(lookAt(skies, 22)!.body).toBe('moon');
  });

  it('never jumps across the clock: the light and sky change smoothly', () => {
    let prev: Look | null = null;
    for (let h = 22; h <= 42.9; h += 0.01) {
      const l = lookAt(skies, h)!;
      expect(l).not.toBeNull();
      if (prev) {
        expect(Math.abs(l.exposureEV - prev.exposureEV)).toBeLessThan(0.1);
        expect(Math.abs(l.horizon[0] - prev.horizon[0])).toBeLessThan(0.05);
        if (l.body === prev.body) {
          expect(Math.abs(l.elevationDeg - prev.elevationDeg)).toBeLessThan(0.5);
          expect(Math.abs(l.lightIntensity - prev.lightIntensity)).toBeLessThan(0.2);
        }
      }
      prev = l;
    }
  });

  it('covers only the slice: the afternoon of 1783 is outside', () => {
    expect(lookAt(skies, 9.5 + 24 * 0)).not.toBeNull(); // 09:30 is the M12 start (33.5)
    expect(lookAt(skies, 20)).toBeNull(); // 20:00 is two hours before the first keyframe
  });
});

class FakeTargets implements EnvTargets {
  applied: Look[] = [];
  released = 0;
  apply(look: Look): void {
    this.applied.push(look);
  }
  release(): void {
    this.released++;
  }
}

describe('EnvironmentRig', () => {
  const skies = parseSkies(mini());

  it('applies the start hour on the first update and then only when something moves', () => {
    const t = new FakeTargets();
    const rig = new EnvironmentRig(skies, t, 22);
    rig.update(0);
    rig.update(1);
    rig.update(2);
    expect(t.applied).toHaveLength(1);
    expect(rig.state().mode).toBe('mood');
    expect(rig.state().mood).toBe('night');
    rig.refresh();
    rig.update(3);
    expect(t.applied).toHaveLength(2);
  });

  it('walks to a new hour over the transition and lands exactly', () => {
    const t = new FakeTargets();
    const rig = new EnvironmentRig(skies, t, 29);
    rig.update(0);
    rig.setEnvironment({ hour: 33, transitionSeconds: 8 }, 10);
    rig.update(10);
    expect(rig.hour).toBeCloseTo(29);
    expect((rig.state() as EnvironmentState).transition?.toHour).toBeCloseTo(33);
    rig.update(14);
    expect(rig.hour).toBeCloseTo(31);
    expect(t.applied.at(-1)!.hour).toBeCloseTo(31);
    rig.update(18);
    expect(rig.hour).toBeCloseTo(33);
    expect(rig.state().transition).toBeNull();
    const n = t.applied.length;
    rig.update(19);
    expect(t.applied).toHaveLength(n);
  });

  it('jumps at transition 0 and wraps a mission hour onto the clock', () => {
    const t = new FakeTargets();
    const rig = new EnvironmentRig(skies, t, 22);
    rig.update(0);
    rig.setEnvironment({ hour: 9, transitionSeconds: 0 }, 1);
    rig.update(1);
    expect(rig.state().clockHour).toBeCloseTo(33);
    expect(rig.state().mood).toBe('noon'); // 33 is past the half way point of dawn (29) to noon (36)
  });

  it('releases to the analytic sky outside the clock and applies again when it returns', () => {
    const t = new FakeTargets();
    const rig = new EnvironmentRig(skies, t, 22);
    rig.update(0);
    rig.setHour(14);
    rig.update(1);
    expect(rig.state().mode).toBe('analytic');
    expect(t.released).toBe(1);
    rig.update(2);
    rig.refresh();
    rig.update(3);
    expect(t.released).toBe(1); // released once, not every update
    rig.setHour(30);
    rig.update(4);
    expect(rig.state().mode).toBe('mood');
    expect(t.applied.at(-1)!.hour).toBeCloseTo(30);
  });

  it('pins a mood by name and lets go', () => {
    const t = new FakeTargets();
    const rig = new EnvironmentRig(skies, t, 22);
    expect(rig.pin('nope')).toBe(false);
    expect(rig.pin('noon')).toBe(true);
    rig.update(0);
    expect(t.applied.at(-1)!.mood).toBe('noon');
    expect(rig.state().pinned).toBe('noon');
    rig.setHour(22);
    rig.update(1);
    expect(rig.state().pinned).toBeNull();
    expect(t.applied.at(-1)!.mood).toBe('night');
  });
});
