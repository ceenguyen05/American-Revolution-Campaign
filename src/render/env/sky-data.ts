/**
 * Sky mood data (ART-12 `shared/sky/skies.json`): parsing, the star catalogue and the clock
 * interpolation. Pure maths, no three.js, so it is testable in node and ships in the lazy
 * environment chunk only.
 *
 * Time. A mood is a lighting state (sun or moon, hemisphere, fog, horizon and zenith colours,
 * exposure, grade). The keyframes place moods on one running clock: hour 22 is 22:00 on
 * 18 April, hour 29.1 is 05:06 on 19 April (mission data wraps at 24, so any hour is first
 * folded onto the clock). `lookAt(hour)` blends the two keyframes around the hour; an hour
 * the keyframes do not cover (more than `HOLD_HOURS` outside them) returns null and the
 * caller keeps the analytic sun and sky.
 *
 * Map coordinates (ADR 0003 §7): +x east, +y up, -z north; azimuth is degrees clockwise from
 * north, as in `sun.ts`.
 */

import { IDENTITY_GRADE, type GradeParams, type Rgb } from '../grade-params';

export { IDENTITY_GRADE, type GradeParams, type Rgb };

/** Hours the nearest keyframe is held beyond the first and last one before the mood sky ends. */
export const HOLD_HOURS = 1;

export interface MoodData {
  readonly name: string;
  readonly title: string;
  readonly body: 'sun' | 'moon';
  readonly light: { color: Rgb; intensity: number; azimuthDeg: number; elevationDeg: number };
  readonly hemisphere: { sky: Rgb; ground: Rgb; intensity: number };
  readonly envIntensity: number;
  readonly fog: { color: Rgb; near: number; far: number; density: number; height: number };
  readonly background: { zenith: Rgb; horizon: Rgb; stars: number };
  readonly exposureEV: number;
  readonly grade: GradeParams;
}

export interface KeyframeData {
  readonly id: string;
  readonly hour: number;
  readonly mood: string;
  readonly azimuthDeg: number;
  readonly elevationDeg: number;
  readonly moonPhase: string | null;
}

export interface StarfieldData {
  readonly count: number;
  readonly pixelSizePx: readonly [number, number];
  /** Base64, 6-byte records: azimuth u16, elevation i16, magnitude u8, tint u8. */
  readonly records: string;
}

export interface SkiesData {
  readonly moods: ReadonlyMap<string, MoodData>;
  readonly keyframes: readonly KeyframeData[];
  readonly starfield: StarfieldData | null;
  /** Atlas cell of each moon phase. */
  readonly moonCells: ReadonlyMap<string, { cell: number; cols: number }>;
  /** `textures.moon.recommendedDisplayScale` (the real disc is a pin-prick at 90 degrees FOV). */
  readonly moonScale: number;
  readonly moonAngularDiameterDeg: number;
}

// --- parsing ---------------------------------------------------------------------

type Json = Record<string, unknown>;

function obj(v: unknown, where: string): Json {
  if (typeof v !== 'object' || v === null || Array.isArray(v))
    throw new Error(`${where}: expected an object`);
  return v as Json;
}

function num(v: unknown, where: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`${where}: expected a number`);
  return v;
}

function triple(v: unknown, where: string): Rgb {
  if (!Array.isArray(v) || v.length !== 3) throw new Error(`${where}: expected [r, g, b]`);
  return [num(v[0], where), num(v[1], where), num(v[2], where)];
}

/** `#rrggbb` to sRGB 0..1. */
export function hexToRgb(hex: string): Rgb {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`not a #rrggbb colour: ${String(hex)}`);
  const n = parseInt(m[1]!, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function colour(v: unknown, where: string): Rgb {
  if (typeof v !== 'string') throw new Error(`${where}: expected #rrggbb`);
  return hexToRgb(v);
}

function parseGrade(v: unknown, where: string): GradeParams {
  const g = obj(v, where);
  return {
    gain: triple(g.gain, `${where}.gain`),
    lift: triple(g.lift, `${where}.lift`),
    gamma: num(g.gamma, `${where}.gamma`),
    saturation: num(g.saturation, `${where}.saturation`),
    tint: triple(g.tint, `${where}.tint`),
    shadowTint: triple(g.shadowTint, `${where}.shadowTint`),
    blackLift: num(g.blackLift, `${where}.blackLift`),
  };
}

function parseMood(name: string, raw: unknown): MoodData {
  const m = obj(raw, `moods.${name}`);
  const light = obj(m.light, `moods.${name}.light`);
  const hemi = obj(m.hemisphere, `moods.${name}.hemisphere`);
  const fog = obj(m.fog, `moods.${name}.fog`);
  const bg = obj(m.background, `moods.${name}.background`);
  if (m.body !== 'sun' && m.body !== 'moon') throw new Error(`moods.${name}.body: sun or moon`);
  return {
    name,
    title: typeof m.title === 'string' ? m.title : name,
    body: m.body,
    light: {
      color: colour(light.color, `moods.${name}.light.color`),
      intensity: num(light.intensity, `moods.${name}.light.intensity`),
      azimuthDeg: num(light.azimuthDeg, `moods.${name}.light.azimuthDeg`),
      elevationDeg: num(light.elevationDeg, `moods.${name}.light.elevationDeg`),
    },
    hemisphere: {
      sky: colour(hemi.sky, `moods.${name}.hemisphere.sky`),
      ground: colour(hemi.ground, `moods.${name}.hemisphere.ground`),
      intensity: num(hemi.intensity, `moods.${name}.hemisphere.intensity`),
    },
    envIntensity: num(m.envIntensity, `moods.${name}.envIntensity`),
    fog: {
      color: colour(fog.color, `moods.${name}.fog.color`),
      near: num(fog.near, `moods.${name}.fog.near`),
      far: num(fog.far, `moods.${name}.fog.far`),
      density: num(fog.density, `moods.${name}.fog.density`),
      height: num(fog.height, `moods.${name}.fog.height`),
    },
    background: {
      zenith: colour(bg.zenith, `moods.${name}.background.zenith`),
      horizon: colour(bg.horizon, `moods.${name}.background.horizon`),
      stars: num(bg.stars, `moods.${name}.background.stars`),
    },
    exposureEV: num(m.exposureEV, `moods.${name}.exposureEV`),
    grade: parseGrade(m.grade, `moods.${name}.grade`),
  };
}

/** Parses and checks a `skies.json` document. Throws with the path of the first bad field. */
export function parseSkies(raw: unknown): SkiesData {
  const root = obj(raw, 'skies');
  const moods = new Map<string, MoodData>();
  for (const [name, value] of Object.entries(obj(root.moods, 'moods'))) {
    moods.set(name, parseMood(name, value));
  }
  if (moods.size === 0) throw new Error('moods: none');
  if (!Array.isArray(root.keyframes) || root.keyframes.length === 0)
    throw new Error('keyframes: expected a list');
  const keyframes = root.keyframes.map((k, i): KeyframeData => {
    const kf = obj(k, `keyframes[${i}]`);
    const mood = String(kf.mood);
    if (!moods.has(mood)) throw new Error(`keyframes[${i}]: unknown mood ${mood}`);
    return {
      id: String(kf.id ?? `k${i}`),
      hour: num(kf.hour, `keyframes[${i}].hour`),
      mood,
      azimuthDeg: num(kf.azimuthDeg, `keyframes[${i}].azimuthDeg`),
      elevationDeg: num(kf.elevationDeg, `keyframes[${i}].elevationDeg`),
      moonPhase: typeof kf.moonPhase === 'string' ? kf.moonPhase : null,
    };
  });
  keyframes.sort((a, b) => a.hour - b.hour);

  let starfield: StarfieldData | null = null;
  if (root.starfield) {
    const s = obj(root.starfield, 'starfield');
    const px = Array.isArray(s.pixelSizePx) ? s.pixelSizePx : [1.2, 2.6];
    if (typeof s.records === 'string' && s.records.length > 0) {
      starfield = {
        count: num(s.count, 'starfield.count'),
        pixelSizePx: [num(px[0], 'starfield.pixelSizePx'), num(px[1], 'starfield.pixelSizePx')],
        records: s.records,
      };
    }
  }

  const moonCells = new Map<string, { cell: number; cols: number }>();
  if (Array.isArray(root.moonCells)) {
    for (const c of root.moonCells) {
      const cell = obj(c, 'moonCells[]');
      moonCells.set(String(cell.phase), {
        cell: num(cell.cell, 'moonCells.cell'),
        cols: num(cell.cols, 'moonCells.cols'),
      });
    }
  }
  const textures = root.textures ? obj(root.textures, 'textures') : {};
  const moon = textures.moon ? obj(textures.moon, 'textures.moon') : {};
  return {
    moods,
    keyframes,
    starfield,
    moonCells,
    moonScale:
      typeof moon.recommendedDisplayScale === 'number' ? moon.recommendedDisplayScale : 2.4,
    moonAngularDiameterDeg:
      typeof moon.angularDiameterDeg === 'number' ? moon.angularDiameterDeg : 0.52,
  };
}

// --- the star catalogue ------------------------------------------------------------

export interface StarCatalogue {
  readonly count: number;
  /** Unit vectors in map coordinates, xyz per star. */
  readonly dirs: Float32Array;
  /** Quad size in render pixels, 1.2 to 2.6 by magnitude. */
  readonly sizes: Float32Array;
  /** Linear-ish additive colour (tint times a brightness from the magnitude), rgb per star. */
  readonly colors: Float32Array;
}

const STAR_TINTS: readonly Rgb[] = [
  [1, 0.82, 0.62], // 0 warm
  [1, 0.97, 0.92], // 1 white
  [0.78, 0.86, 1], // 2 blue-white
];

function base64Bytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function decodeStars(field: StarfieldData): StarCatalogue {
  const bytes = base64Bytes(field.records);
  const count = Math.min(field.count, Math.floor(bytes.length / 6));
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const dirs = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const colors = new Float32Array(count * 3);
  const [minPx, maxPx] = field.pixelSizePx;
  for (let i = 0; i < count; i++) {
    const az = (view.getUint16(i * 6, true) / 65535) * Math.PI * 2;
    const el = (view.getInt16(i * 6 + 2, true) / 32767) * (Math.PI / 2);
    const mag = bytes[i * 6 + 4]! / 255;
    const tint = STAR_TINTS[Math.min(bytes[i * 6 + 5]!, 2)]!;
    const ce = Math.cos(el);
    dirs[i * 3] = Math.sin(az) * ce;
    dirs[i * 3 + 1] = Math.sin(el);
    dirs[i * 3 + 2] = -Math.cos(az) * ce;
    sizes[i] = minPx + (maxPx - minPx) * mag;
    const k = 0.25 + 0.75 * Math.sqrt(mag);
    colors[i * 3] = tint[0] * k;
    colors[i * 3 + 1] = tint[1] * k;
    colors[i * 3 + 2] = tint[2] * k;
  }
  return { count, dirs, sizes, colors };
}

// --- directions ----------------------------------------------------------------------

const DEG = Math.PI / 180;

export function azElToDir(azimuthDeg: number, elevationDeg: number): [number, number, number] {
  const a = azimuthDeg * DEG;
  const e = elevationDeg * DEG;
  return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)];
}

/** Shortest-way blend of two bearings in degrees, result in 0..360. */
export function lerpAngleDeg(a: number, b: number, t: number): number {
  const d = ((((b - a) % 360) + 540) % 360) - 180;
  return (((a + d * t) % 360) + 360) % 360;
}

// --- the clock ---------------------------------------------------------------------

/** One blended lighting state; everything the sky, lights, fog, exposure and grade need. */
export interface Look {
  /** Hour on the keyframe clock (22 to 46). */
  readonly hour: number;
  /** The nearer mood at this hour, and the one it is blending toward. */
  readonly mood: string;
  readonly moodB: string;
  /** 0 at the first keyframe's mood, 1 at the second. */
  readonly blend: number;
  /** The keyframe before the hour. */
  readonly keyframe: string;
  readonly body: 'sun' | 'moon';
  /** 1, dipping toward 0.35 while the sun hands over to the moon (or back). */
  readonly bodyStrength: number;
  readonly azimuthDeg: number;
  readonly elevationDeg: number;
  /** Atlas cell of the moon phase, or -1 for a sun body. */
  readonly moonCell: number;
  readonly moonCols: number;
  readonly lightColor: Rgb;
  readonly lightIntensity: number;
  readonly hemiSky: Rgb;
  readonly hemiGround: Rgb;
  readonly hemiIntensity: number;
  readonly envIntensity: number;
  readonly fogColor: Rgb;
  readonly fogDensity: number;
  readonly fogHeight: number;
  readonly fogNear: number;
  readonly fogFar: number;
  readonly zenith: Rgb;
  readonly horizon: Rgb;
  /** 0..1 star visibility (the mood value). */
  readonly stars: number;
  readonly exposureEV: number;
  readonly grade: GradeParams;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerp3(a: Rgb, b: Rgb, t: number): Rgb {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

export function lerpGrade(a: GradeParams, b: GradeParams, t: number): GradeParams {
  return {
    gain: lerp3(a.gain, b.gain, t),
    lift: lerp3(a.lift, b.lift, t),
    gamma: lerp(a.gamma, b.gamma, t),
    saturation: lerp(a.saturation, b.saturation, t),
    tint: lerp3(a.tint, b.tint, t),
    shadowTint: lerp3(a.shadowTint, b.shadowTint, t),
    blackLift: lerp(a.blackLift, b.blackLift, t),
  };
}

/**
 * Folds any hour onto the keyframe clock: the first keyframe's hour up to 24 hours after it
 * (mission data wraps at 24; 4.5 is 28.5 when the clock starts at 22). Returns null when the
 * hour is further than `HOLD_HOURS` outside the span of the keyframes on either side.
 */
export function foldHour(skies: SkiesData, hour: number): number | null {
  const first = skies.keyframes[0]!.hour;
  const last = skies.keyframes[skies.keyframes.length - 1]!.hour;
  const wrapped = first + ((((hour - first) % 24) + 24) % 24);
  for (const h of [wrapped, wrapped - 24]) {
    if (h >= first - HOLD_HOURS && h <= last + HOLD_HOURS) return h;
  }
  return null;
}

/** The blended look at an hour, or null where the keyframes do not cover it. */
export function lookAt(skies: SkiesData, hour: number): Look | null {
  const h = foldHour(skies, hour);
  if (h === null) return null;
  const kfs = skies.keyframes;
  let i = 0;
  while (i < kfs.length - 1 && kfs[i + 1]!.hour <= h) i++;
  const a = kfs[i]!;
  const b = kfs[Math.min(i + 1, kfs.length - 1)]!;
  const t =
    a === b || b.hour === a.hour ? 0 : Math.min(1, Math.max(0, (h - a.hour) / (b.hour - a.hour)));
  return blendKeyframes(skies, a, b, t, h);
}

/** A look at a keyframe pair and weight; `lookAt` and the debug panel share it. */
export function blendKeyframes(
  skies: SkiesData,
  a: KeyframeData,
  b: KeyframeData,
  t: number,
  hour: number,
): Look {
  const ma = skies.moods.get(a.mood)!;
  const mb = skies.moods.get(b.mood)!;
  const same = ma === mb;
  const w = same ? 0 : t;
  const switching = ma.body !== mb.body;
  const body = switching ? (t < 0.5 ? ma.body : mb.body) : ma.body;
  const near = switching ? (t < 0.5 ? a : b) : a;
  const bodyStrength = switching ? 0.35 + 0.65 * Math.abs(2 * t - 1) : 1;
  const phase =
    body === 'moon' ? (near.moonPhase ?? (switching ? b.moonPhase : a.moonPhase)) : null;
  const cell = phase ? skies.moonCells.get(phase) : undefined;
  const azimuthDeg = switching ? near.azimuthDeg : lerpAngleDeg(a.azimuthDeg, b.azimuthDeg, t);
  const elevationDeg = switching ? near.elevationDeg : lerp(a.elevationDeg, b.elevationDeg, t);
  return {
    hour,
    mood: t < 0.5 ? a.mood : b.mood,
    moodB: b.mood,
    blend: w,
    keyframe: a.id,
    body,
    bodyStrength,
    azimuthDeg,
    elevationDeg,
    moonCell: body === 'moon' ? (cell?.cell ?? 0) : -1,
    moonCols: cell?.cols ?? 2,
    lightColor: lerp3(ma.light.color, mb.light.color, w),
    lightIntensity: lerp(ma.light.intensity, mb.light.intensity, w) * bodyStrength,
    hemiSky: lerp3(ma.hemisphere.sky, mb.hemisphere.sky, w),
    hemiGround: lerp3(ma.hemisphere.ground, mb.hemisphere.ground, w),
    hemiIntensity: lerp(ma.hemisphere.intensity, mb.hemisphere.intensity, w),
    envIntensity: lerp(ma.envIntensity, mb.envIntensity, w),
    fogColor: lerp3(ma.fog.color, mb.fog.color, w),
    fogDensity: lerp(ma.fog.density, mb.fog.density, w),
    fogHeight: lerp(ma.fog.height, mb.fog.height, w),
    fogNear: lerp(ma.fog.near, mb.fog.near, w),
    fogFar: lerp(ma.fog.far, mb.fog.far, w),
    zenith: lerp3(ma.background.zenith, mb.background.zenith, w),
    horizon: lerp3(ma.background.horizon, mb.background.horizon, w),
    stars: lerp(ma.background.stars, mb.background.stars, w),
    exposureEV: lerp(ma.exposureEV, mb.exposureEV, w),
    grade: lerpGrade(ma.grade, mb.grade, w),
  };
}

/** A mood on its own, at its own light angles (the `&mood=` test switch and the debug panel). */
export function lookOfMood(skies: SkiesData, name: string): Look | null {
  const kf = skies.keyframes.find((k) => k.mood === name);
  if (!kf) return null;
  return blendKeyframes(skies, kf, kf, 0, kf.hour);
}

/** Signed shortest distance from hour `a` to hour `b` on a 24-hour clock, in -12..12. */
export function hourDelta(a: number, b: number): number {
  return ((((b - a) % 24) + 36) % 24) - 12;
}
