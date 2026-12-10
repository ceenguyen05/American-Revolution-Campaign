/**
 * Sun position from date, latitude and local solar time. Mission data gives the start hour
 * as local *solar* time (EnvironmentDef.startHour), so the hour angle is simply
 * 15 degrees per hour from solar noon and no time zone or equation of time is involved.
 * Declination uses the NOAA fractional-year series (accurate to a few hundredths of a
 * degree; refraction is ignored, so sunrise reads about half a degree late).
 *
 * Map coordinates (ADR 0003 §7): +x east, +y up, -z north.
 */
import type { DateDef, EnvironmentDef, PlaceDef } from '../missions/schema';

const DEG = Math.PI / 180;

/** Used when a mission's place has no latitude: Boston, the slice's home ground. */
export const DEFAULT_LATITUDE = 42.36;

export interface SunPosition {
  /** Degrees above the horizon (negative = below). */
  readonly elevationDeg: number;
  /** Degrees clockwise from north. */
  readonly azimuthDeg: number;
  readonly declinationDeg: number;
  /** Unit vector pointing at the sun, in map coordinates. */
  readonly direction: { readonly x: number; readonly y: number; readonly z: number };
}

/** Day of year (1-based) and year length for an ISO date (proleptic Gregorian). */
export function dayOfYear(isoDate: string): { day: number; daysInYear: number } {
  const m = /^(-?\d{1,4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!m) throw new RangeError(`not an ISO date: ${isoDate}`);
  const y = Number(m[1]);
  const month = Number(m[2]);
  const d = Number(m[3]);
  const start = new Date(0);
  start.setUTCFullYear(y, 0, 1);
  start.setUTCHours(0, 0, 0, 0);
  const at = new Date(0);
  at.setUTCFullYear(y, month - 1, d);
  at.setUTCHours(0, 0, 0, 0);
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  return {
    day: Math.round((at.getTime() - start.getTime()) / 86_400_000) + 1,
    daysInYear: leap ? 366 : 365,
  };
}

/** Solar declination in degrees (NOAA). */
export function solarDeclinationDeg(isoDate: string, solarHour: number): number {
  const { day, daysInYear } = dayOfYear(isoDate);
  const g = ((2 * Math.PI) / daysInYear) * (day - 1 + (solarHour - 12) / 24);
  const decl =
    0.006918 -
    0.399912 * Math.cos(g) +
    0.070257 * Math.sin(g) -
    0.006758 * Math.cos(2 * g) +
    0.000907 * Math.sin(2 * g) -
    0.002697 * Math.cos(3 * g) +
    0.00148 * Math.sin(3 * g);
  return decl / DEG;
}

export function sunPosition(isoDate: string, latitudeDeg: number, solarHour: number): SunPosition {
  const declinationDeg = solarDeclinationDeg(isoDate, solarHour);
  const phi = latitudeDeg * DEG;
  const delta = declinationDeg * DEG;
  const h = (solarHour - 12) * 15 * DEG; // hour angle, negative in the morning

  const cosZenith = Math.sin(phi) * Math.sin(delta) + Math.cos(phi) * Math.cos(delta) * Math.cos(h);
  const elevation = Math.PI / 2 - Math.acos(Math.min(1, Math.max(-1, cosZenith)));
  // Azimuth measured from south toward west, then turned to "clockwise from north".
  const fromSouth = Math.atan2(
    Math.sin(h),
    Math.cos(h) * Math.sin(phi) - Math.tan(delta) * Math.cos(phi),
  );
  let azimuth = fromSouth + Math.PI;
  if (azimuth >= 2 * Math.PI) azimuth -= 2 * Math.PI;

  const cosEl = Math.cos(elevation);
  return {
    elevationDeg: elevation / DEG,
    azimuthDeg: azimuth / DEG,
    declinationDeg,
    direction: {
      x: Math.sin(azimuth) * cosEl,
      y: Math.sin(elevation),
      z: -Math.cos(azimuth) * cosEl,
    },
  };
}

/** The sun for a mission's start: date.start, place.lat and environment.startHour. */
export function sunForMission(
  date: Pick<DateDef, 'start'>,
  place: Pick<PlaceDef, 'lat'>,
  environment: Pick<EnvironmentDef, 'startHour'>,
): SunPosition {
  return sunPosition(date.start, place.lat ?? DEFAULT_LATITUDE, environment.startHour);
}
