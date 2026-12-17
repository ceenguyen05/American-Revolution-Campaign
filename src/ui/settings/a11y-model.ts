/**
 * Display and accessibility preferences, DOM free (L-45): how opaque the caption backing is,
 * the colour-safe palette, and reduced motion. The settings screen writes them; `a11y-apply.ts`
 * turns them into attributes on the page root, and `a11y.css` keys off those attributes.
 */
import type { PlayerSettings } from './settings-model';

export type CaptionBackdrop = 'light' | 'normal' | 'solid';
export const CAPTION_BACKDROPS: readonly CaptionBackdrop[] = ['light', 'normal', 'solid'];

/** Opacity of the dark panel behind a caption line (the written look is `normal`). */
export const CAPTION_BACKDROP_ALPHA: Readonly<Record<CaptionBackdrop, number>> = {
  light: 0.5,
  normal: 0.8,
  solid: 0.96,
};

/**
 * Colour-safe palette: the few places the interface leans on a red-to-green or red-to-gold step.
 * Text and shape always say the same thing (the rounds label, the choice tag, the cue word), so
 * this only moves the colour onto a blue and orange axis that red-green colour blindness keeps.
 * `a11y.css` carries the same hex values; the unit test keeps the two in step.
 */
export const COLOR_SAFE = {
  /** Musket ready, and a calm meter. */
  good: '#8fd0f0',
  /** A warning: a misfire, a severe meter. */
  warn: '#ffb347',
  /** The "Ruthless" choice tag and card edge. */
  dark: '#f2a1d0',
} as const;

/** The page the Settings colours sit on (the dark HUD and card panels). */
export const PANEL_BACKGROUND = '#140e08';

/** Attributes set on the page root, name to value. */
export interface DisplayAttributes {
  'data-arc-caption-bg': CaptionBackdrop;
  'data-arc-color-safe': 'true' | 'false';
  'data-arc-speaker-colors': 'true' | 'false';
  'data-arc-reduce-motion': 'true' | 'false';
}

/** Reduced motion is on when the player asked in Settings or the system asks for it. */
export function effectiveReduceMotion(
  s: Pick<PlayerSettings, 'reduceMotion'>,
  systemPrefers: boolean,
): boolean {
  return s.reduceMotion || systemPrefers;
}

export function displayAttributes(
  s: Pick<PlayerSettings, 'captionBackdrop' | 'colorSafe' | 'speakerColors' | 'reduceMotion'>,
  systemPrefersReducedMotion: boolean,
): DisplayAttributes {
  return {
    'data-arc-caption-bg': s.captionBackdrop,
    'data-arc-color-safe': s.colorSafe ? 'true' : 'false',
    'data-arc-speaker-colors': s.speakerColors ? 'true' : 'false',
    'data-arc-reduce-motion': effectiveReduceMotion(s, systemPrefersReducedMotion)
      ? 'true'
      : 'false',
  };
}

/** WCAG relative luminance of `#rrggbb`. */
export function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
}

/** WCAG contrast ratio of two `#rrggbb` colours, 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
