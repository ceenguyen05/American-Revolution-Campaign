/**
 * Player settings, DOM free (UI-02b). The values the Settings screen edits, their defaults,
 * the sanitising of stored data and the tables that turn a choice into a number for its
 * consumer. Graphics is not in here: the graphics service keeps the preset in its own store.
 */
import { CAPTION_BACKDROPS, type CaptionBackdrop } from './a11y-model';
import {
  DEFAULT_ELEMENTS,
  ELEMENT_KEYS,
  mergeElements,
  type HudElements,
} from '../hud/visibility-model';

export type ChoiceTimerMode = 'on' | 'off' | 'longer';
export type CaptionSize = 'small' | 'medium' | 'large' | 'xlarge';
export type CaptionSpeedMode = 'slow' | 'normal' | 'fast';
export type CrouchMode = 'hold' | 'toggle';
/** How much the view bobs while walking (L-52). Reduce motion always means none. */
export type HeadBobLevel = 'off' | 'low' | 'full';
export type BusKey = 'master' | 'music' | 'effects' | 'ambient';

export interface PlayerSettings {
  version: 1;
  /** Choice cards: the default timer, no timer, or double the time. */
  choiceTimer: ChoiceTimerMode;
  captionSize: CaptionSize;
  /** How opaque the panel behind a caption line is (L-45). */
  captionBackdrop: CaptionBackdrop;
  /** Moves the red and green accents onto a blue and orange axis (L-45). */
  colorSafe: boolean;
  /** Gives each caption speaker's name its own colour in place of the mood colour (L-51). */
  speakerColors: boolean;
  /** Turns off head bob and UI motion, on top of the system setting (L-45). */
  reduceMotion: boolean;
  /** In-play dialogue only; cutscene captions keep their fixed timing (ADR 0012 S-56). */
  captionSpeed: CaptionSpeedMode;
  /** Blood and Gore (BRIEF: default on). */
  bloodGore: boolean;
  /** Master bus level over everything, 0 to 1. */
  master: number;
  /** Music bus level, 0 to 1. */
  music: number;
  /** Sound effects bus level, 0 to 1. */
  effects: number;
  /** Ambience bus level (wind, water, crowds), 0 to 1. */
  ambient: number;
  /** Buses switched off whatever their slider says (L-52). */
  muted: Record<BusKey, boolean>;
  /** Head bob strength (L-52). */
  headBob: HeadBobLevel;
  /** Shows a bracketed line for sounds that matter, such as "[Cannon, distant]" (L-52). */
  soundCues: boolean;
  /** Mouse look speed as a multiple of the built-in rate (L-51). */
  lookSensitivity: number;
  /** Mouse forward looks down (L-51). */
  invertY: boolean;
  /** Vertical field of view in degrees (L-51). */
  fov: number;
  crouch: CrouchMode;
  hud: HudElements;
  /**
   * Key bindings the player changed (Settings > Controls): action id to input codes. An empty
   * record means the defaults. Only its shape is checked here; `sanitizeKeybinds` in
   * src/gameplay/player/keybinds.ts (applied by src/app) drops unknown actions and fills gaps.
   */
  keybinds: Record<string, string[]>;
  /** The first-launch content notice has been shown (UI-06); it can still be reopened. */
  contentNoticeSeen: boolean;
}

export const DEFAULT_SETTINGS: Readonly<PlayerSettings> = {
  version: 1,
  choiceTimer: 'on',
  captionSize: 'medium',
  captionBackdrop: 'normal',
  colorSafe: false,
  speakerColors: false,
  reduceMotion: false,
  captionSpeed: 'normal',
  bloodGore: true,
  muted: { master: false, music: false, effects: false, ambient: false },
  headBob: 'full',
  soundCues: false,
  master: 1,
  music: 0.8,
  effects: 0.9,
  ambient: 0.9,
  lookSensitivity: 1,
  invertY: false,
  fov: 70,
  crouch: 'hold',
  hud: { ...DEFAULT_ELEMENTS },
  keybinds: {},
  contentNoticeSeen: false,
};

export const CHOICE_TIMER_MODES: readonly ChoiceTimerMode[] = ['on', 'off', 'longer'];
export const CAPTION_SIZES: readonly CaptionSize[] = ['small', 'medium', 'large', 'xlarge'];
export const CAPTION_SPEEDS: readonly CaptionSpeedMode[] = ['slow', 'normal', 'fast'];
export const CROUCH_MODES: readonly CrouchMode[] = ['hold', 'toggle'];
export const HEAD_BOB_LEVELS: readonly HeadBobLevel[] = ['off', 'low', 'full'];
export const BUS_KEYS: readonly BusKey[] = ['master', 'music', 'effects', 'ambient'];

/** The share of the written head bob each level keeps (the camera rig's `bobScale`). */
export const HEAD_BOB_SCALE: Readonly<Record<HeadBobLevel, number>> = {
  off: 0,
  low: 0.4,
  full: 1,
};

/** Caption size multiplier for `MissionUiHandle.setCaptionScale`. */
export const CAPTION_SCALE: Readonly<Record<CaptionSize, number>> = {
  small: 0.85,
  medium: 1,
  large: 1.3,
  xlarge: 1.6,
};

/** Caption speed multiplier for `MissionUiHandle.setCaptionSpeed` (below 1 = longer on screen). */
export const CAPTION_SPEED: Readonly<Record<CaptionSpeedMode, number>> = {
  slow: 0.7,
  normal: 1,
  fast: 1.4,
};

export const LOOK_SENSITIVITY_RANGE = { min: 0.25, max: 2.5 } as const;
/** The camera's own limits (src/gameplay/player/camera-rig.ts clamps to the same). */
export const FOV_RANGE = { min: 50, max: 100 } as const;

/** "Longer" doubles the time on the card. */
export const LONGER_TIMER_FACTOR = 2;

/** The timer a card gets: the mission's own seconds, none, or the longer one. */
export function choiceTimerSeconds(mode: ChoiceTimerMode, base: number | null): number | null {
  if (base === null || mode === 'off') return null;
  return mode === 'longer' ? base * LONGER_TIMER_FACTOR : base;
}

const pick = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;

const within = (v: unknown, min: number, max: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

const level = (v: unknown, fallback: number): number => within(v, 0, 1, fallback);

const MAX_BIND_ACTIONS = 32;
const MAX_BIND_SLOTS = 4;
const MAX_CODE_LENGTH = 32;

/** Keeps a plain `{ action: [code, ...] }` record: short strings only, capped sizes. */
export function sanitizeKeybindRecord(raw: unknown): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out;
  for (const [action, codes] of Object.entries(raw as Record<string, unknown>)) {
    if (Object.keys(out).length >= MAX_BIND_ACTIONS) break;
    if (action.length === 0 || action.length > MAX_CODE_LENGTH || !Array.isArray(codes)) continue;
    out[action] = codes
      .filter(
        (c): c is string => typeof c === 'string' && c.length > 0 && c.length <= MAX_CODE_LENGTH,
      )
      .slice(0, MAX_BIND_SLOTS);
  }
  return out;
}

function sanitizeMuted(raw: unknown): Record<BusKey, boolean> {
  const r = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  return {
    master: r['master'] === true,
    music: r['music'] === true,
    effects: r['effects'] === true,
    ambient: r['ambient'] === true,
  };
}

/** Accepts anything (old or hand-edited storage) and returns valid settings. */
export function sanitizeSettings(raw: unknown): PlayerSettings {
  const d = DEFAULT_SETTINGS;
  if (typeof raw !== 'object' || raw === null)
    return { ...d, hud: { ...d.hud }, keybinds: {}, muted: { ...d.muted } };
  const r = raw as Record<string, unknown>;
  const hudIn = typeof r['hud'] === 'object' && r['hud'] !== null ? r['hud'] : {};
  const patch: Partial<HudElements> = {};
  for (const k of ELEMENT_KEYS) {
    const v = (hudIn as Record<string, unknown>)[k];
    if (typeof v === 'boolean') patch[k] = v;
  }
  return {
    version: 1,
    choiceTimer: pick(r['choiceTimer'], CHOICE_TIMER_MODES, d.choiceTimer),
    captionSize: pick(r['captionSize'], CAPTION_SIZES, d.captionSize),
    captionBackdrop: pick(r['captionBackdrop'], CAPTION_BACKDROPS, d.captionBackdrop),
    colorSafe: typeof r['colorSafe'] === 'boolean' ? r['colorSafe'] : d.colorSafe,
    speakerColors: typeof r['speakerColors'] === 'boolean' ? r['speakerColors'] : d.speakerColors,
    reduceMotion: typeof r['reduceMotion'] === 'boolean' ? r['reduceMotion'] : d.reduceMotion,
    captionSpeed: pick(r['captionSpeed'], CAPTION_SPEEDS, d.captionSpeed),
    bloodGore: typeof r['bloodGore'] === 'boolean' ? r['bloodGore'] : d.bloodGore,
    muted: sanitizeMuted(r['muted']),
    headBob: pick(r['headBob'], HEAD_BOB_LEVELS, d.headBob),
    soundCues: typeof r['soundCues'] === 'boolean' ? r['soundCues'] : d.soundCues,
    master: level(r['master'], d.master),
    music: level(r['music'], d.music),
    effects: level(r['effects'], d.effects),
    // Before L-51 one slider drove effects and ambience: an old save keeps its level for both.
    ambient: level(r['ambient'], level(r['effects'], d.ambient)),
    lookSensitivity: within(
      r['lookSensitivity'],
      LOOK_SENSITIVITY_RANGE.min,
      LOOK_SENSITIVITY_RANGE.max,
      d.lookSensitivity,
    ),
    invertY: typeof r['invertY'] === 'boolean' ? r['invertY'] : d.invertY,
    fov: Math.round(within(r['fov'], FOV_RANGE.min, FOV_RANGE.max, d.fov)),
    crouch: pick(r['crouch'], CROUCH_MODES, d.crouch),
    hud: mergeElements({ ...DEFAULT_ELEMENTS }, patch),
    keybinds: sanitizeKeybindRecord(r['keybinds']),
    contentNoticeSeen:
      typeof r['contentNoticeSeen'] === 'boolean' ? r['contentNoticeSeen'] : d.contentNoticeSeen,
  };
}

export type SettingsPatch = Partial<Omit<PlayerSettings, 'version' | 'hud' | 'muted'>> & {
  hud?: Partial<HudElements>;
  muted?: Partial<Record<BusKey, boolean>>;
};

/** Merges a patch into the settings, validating every field. */
export function mergeSettings(base: PlayerSettings, patch: SettingsPatch): PlayerSettings {
  const { hud, muted, ...rest } = patch;
  return sanitizeSettings({
    ...base,
    ...rest,
    hud: mergeElements(base.hud, hud ?? {}),
    muted: { ...base.muted, ...muted },
  });
}

export function sameSettings(a: PlayerSettings, b: PlayerSettings): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Percent label for a slider value. */
export const percentLabel = (v: number): string => `${Math.round(v * 100)}%`;
