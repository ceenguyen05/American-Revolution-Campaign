import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LATITUDE,
  dayOfYear,
  solarDeclinationDeg,
  sunForMission,
  sunPosition,
} from '../../src/render/sun';

const LEXINGTON = 42.45;

describe('dayOfYear', () => {
  it('counts days, including 18th-century dates and leap years', () => {
    expect(dayOfYear('1775-01-01')).toEqual({ day: 1, daysInYear: 365 });
    expect(dayOfYear('1775-04-19').day).toBe(109);
    expect(dayOfYear('1776-12-31')).toEqual({ day: 366, daysInYear: 366 });
    expect(dayOfYear('1700-03-01').day).toBe(60); // 1700 is not a Gregorian leap year
    expect(() => dayOfYear('April 19')).toThrow(RangeError);
  });
});

describe('solar declination', () => {
  it('is near 0 at the equinoxes and +-23.4 at the solstices', () => {
    expect(Math.abs(solarDeclinationDeg('1775-03-20', 12))).toBeLessThan(0.8);
    expect(solarDeclinationDeg('1775-06-21', 12)).toBeCloseTo(23.44, 0);
    expect(solarDeclinationDeg('1775-12-21', 12)).toBeCloseTo(-23.44, 0);
  });
});

describe('sunPosition', () => {
  it('noon elevation is 90 - latitude + declination, due south', () => {
    const eq = sunPosition('1775-03-20', LEXINGTON, 12);
    expect(eq.elevationDeg).toBeCloseTo(90 - LEXINGTON + eq.declinationDeg, 6);
    expect(Math.abs(eq.elevationDeg - (90 - LEXINGTON))).toBeLessThan(0.8);
    expect(eq.azimuthDeg).toBeCloseTo(180, 6);
    expect(sunPosition('1775-06-21', LEXINGTON, 12).elevationDeg).toBeCloseTo(71, 0);
    expect(sunPosition('1775-12-21', LEXINGTON, 12).elevationDeg).toBeCloseTo(24.1, 0);
  });

  it('rises in the east at 6:00 and sets in the west at 18:00 on the equinox', () => {
    const rise = sunPosition('1775-03-20', LEXINGTON, 6);
    expect(Math.abs(rise.elevationDeg)).toBeLessThan(1);
    expect(rise.azimuthDeg).toBeCloseTo(90, 0);
    const set = sunPosition('1775-03-20', LEXINGTON, 18);
    expect(set.azimuthDeg).toBeCloseTo(270, 0);
  });

  it('is symmetric about solar noon', () => {
    const am = sunPosition('1775-04-19', LEXINGTON, 9);
    const pm = sunPosition('1775-04-19', LEXINGTON, 15);
    // Not exact: in April the declination climbs ~0.4 degrees a day, ~0.1 between 9:00 and 15:00.
    expect(Math.abs(am.elevationDeg - pm.elevationDeg)).toBeLessThan(0.15);
    expect(am.azimuthDeg + pm.azimuthDeg).toBeCloseTo(360, 0);
  });

  it('puts the dawn sun low in the east-northeast on April 19, 1775 at Lexington', () => {
    // Sunrise there is about 5:20 local solar time; at 5:00 it is still below the horizon.
    expect(sunPosition('1775-04-19', LEXINGTON, 5).elevationDeg).toBeLessThan(-1);
    const dawn = sunPosition('1775-04-19', LEXINGTON, 5.5);
    expect(dawn.elevationDeg).toBeGreaterThan(0.5);
    expect(dawn.elevationDeg).toBeLessThan(3.5);
    expect(dawn.azimuthDeg).toBeGreaterThan(70);
    expect(dawn.azimuthDeg).toBeLessThan(82);
  });

  it('returns a unit direction in map coordinates (+x east, -z north, +y up)', () => {
    const s = sunPosition('1775-04-19', LEXINGTON, 7);
    const { x, y, z } = s.direction;
    expect(Math.hypot(x, y, z)).toBeCloseTo(1, 9);
    expect(y).toBeCloseTo(Math.sin((s.elevationDeg * Math.PI) / 180), 9);
    expect(x).toBeGreaterThan(0); // morning sun is in the east
    const noon = sunPosition('1775-04-19', LEXINGTON, 12).direction;
    expect(noon.z).toBeGreaterThan(0); // noon sun is to the south (+z)
    expect(Math.abs(noon.x)).toBeLessThan(1e-9);
  });

  it('reads mission data, defaulting the latitude', () => {
    const s = sunForMission({ start: '1775-04-19' }, { lat: undefined }, { startHour: 12 });
    expect(s.elevationDeg).toBeCloseTo(90 - DEFAULT_LATITUDE + s.declinationDeg, 6);
  });
});
