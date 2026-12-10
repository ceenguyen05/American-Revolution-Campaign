/**
 * Mouth shapes for a caption line, built from its text alone (no audio, no randomness):
 * letters become viseme classes through a few English spelling rules, vowel groups are
 * syllable nuclei (longer and more open than consonants, the first syllable of a longer
 * word a little stronger), punctuation closes the mouth for a beat, and the whole pattern
 * is fitted inside the caption's duration with an ease in and out. The same line always
 * gives the same track, and at every instant the viseme weights sum to at most 1.
 */
import type { Delivery } from '../../missions/schema';
import { VISEME_CLASSES, type FaceLayout, type VisemeClass } from './face-contract';

/** One phone of the pattern: a viseme class (or silence) over a span of time units. */
export interface Phone {
  /** Index into VISEME_CLASSES, or -1 for a closed, resting mouth. */
  cls: number;
  units: number;
  /** Peak weight 0-1 before the delivery gain. */
  amp: number;
}

/** A line's compiled pattern, in milliseconds from the start of the caption. */
export interface VisemeTrack {
  readonly durationMs: number;
  /** Segment start times (ms); segment i runs from starts[i] to starts[i + 1]. */
  readonly starts: Float32Array;
  /** Viseme class per segment (-1 silence). */
  readonly cls: Int8Array;
  /** Peak weight per segment, delivery gain applied, at most 1. */
  readonly amp: Float32Array;
  /** When the last phone ends (ms); the mouth rests from here on. */
  readonly speechEndMs: number;
  readonly phones: number;
}

export const VISEME_TUNING = {
  /** Mouth starts moving this long after the caption appears (ms). */
  leadInMs: 60,
  /** Envelope ease in at the start and ease out before the caption ends (ms). */
  easeInMs: 110,
  easeOutMs: 160,
  /** Time-unit length limits (ms). A vowel is 2 units, most consonants 1. */
  maxUnitMs: 85,
  minUnitMs: 38,
  /** Share of a segment spent blending in from the previous shape (coarticulation). */
  blend: 0.45,
  /** Peak scale by delivery (mouth size). */
  delivery: { normal: 0.82, whisper: 0.55, shout: 1 } as Record<Delivery, number>,
  /** Pause units after punctuation: short (, ; :) and long (. ! ?). */
  shortPause: 2.5,
  longPause: 4,
};

const C = (c: VisemeClass): number => VISEME_CLASSES.indexOf(c);
const SIL = -1;
const PP = C('PP');
const FF = C('FF');
const TH = C('TH');
const DD = C('DD');
const KK = C('kk');
const CH = C('CH');
const SS = C('SS');
const NN = C('nn');
const RR = C('RR');
const AA = C('aa');
const EE = C('E');
const II = C('I');
const OO = C('O');
const UU = C('U');

const VOWELS = 'aeiouy';
const isVowel = (ch: string | undefined): boolean => ch !== undefined && VOWELS.includes(ch);
const isLetter = (ch: string): boolean => ch >= 'a' && ch <= 'z';

/** Consonant amplitudes: closures and lip shapes need to read fully, the rest less. */
function consonantAmp(cls: number): number {
  if (cls === PP) return 1;
  if (cls === FF) return 0.85;
  if (cls === CH || cls === UU) return 0.75;
  return 0.6;
}

interface Nucleus {
  classes: number[];
  len: number;
}

/** Vowel group at `i` of `w` (lowercase letters). */
function nucleus(w: string, i: number): Nucleus {
  const two = w.slice(i, i + 2);
  const three = w.slice(i, i + 3);
  if (three === 'igh') return { classes: [AA, II], len: 3 };
  switch (two) {
    case 'ee':
    case 'ea':
    case 'ie':
    case 'ey':
      return { classes: [II], len: 2 };
    case 'ai':
    case 'ay':
    case 'ei':
      return { classes: [EE, II], len: 2 };
    case 'au':
    case 'aw':
      return { classes: [OO], len: 2 };
    case 'oo':
    case 'ew':
    case 'ue':
      return { classes: [UU], len: 2 };
    case 'ou':
    case 'ow':
      return { classes: [AA, UU], len: 2 };
    case 'oi':
    case 'oy':
      return { classes: [OO, II], len: 2 };
    case 'oa':
      return { classes: [OO], len: 2 };
  }
  const ch = w[i]!;
  if (ch === 'a') return { classes: [AA], len: 1 };
  if (ch === 'e') return { classes: [EE], len: 1 };
  if (ch === 'i' || ch === 'y') return { classes: [II], len: 1 };
  if (ch === 'o') return { classes: [OO], len: 1 };
  // u: open (as in "but", "up") before a closed syllable, rounded otherwise ("true").
  const n1 = w[i + 1];
  const n2 = w[i + 2];
  const closed = n1 !== undefined && !isVowel(n1) && (n2 === undefined || !isVowel(n2));
  return { classes: [closed ? AA : UU], len: 1 };
}

/** Consonant at `i` of `w`: class (or SIL for a letter with no shape of its own) and length. */
function consonant(w: string, i: number): { cls: number; len: number } {
  const two = w.slice(i, i + 2);
  switch (two) {
    case 'th':
      return { cls: TH, len: 2 };
    case 'sh':
    case 'ch':
      return { cls: CH, len: 2 };
    case 'ph':
      return { cls: FF, len: 2 };
    case 'wh':
      return { cls: UU, len: 2 };
    case 'ng':
    case 'ck':
      return { cls: KK, len: 2 };
    case 'gh':
      return { cls: SIL, len: 2 };
    case 'ti':
      if (w.slice(i + 2, i + 4) === 'on') return { cls: CH, len: 2 };
      break;
  }
  const ch = w[i]!;
  const next = w[i + 1];
  switch (ch) {
    case 'p':
    case 'b':
    case 'm':
      return { cls: PP, len: 1 };
    case 'f':
    case 'v':
      return { cls: FF, len: 1 };
    case 't':
    case 'd':
      return { cls: DD, len: 1 };
    case 'k':
    case 'q':
    case 'g':
      return { cls: KK, len: 1 };
    case 'c':
      return { cls: next === 'e' || next === 'i' || next === 'y' ? SS : KK, len: 1 };
    case 'x':
      return { cls: KK, len: 1 };
    case 'j':
      return { cls: CH, len: 1 };
    case 's':
    case 'z':
      return { cls: SS, len: 1 };
    case 'n':
    case 'l':
      return { cls: NN, len: 1 };
    case 'r':
      return { cls: RR, len: 1 };
    case 'w':
      return { cls: UU, len: 1 };
    case 'y':
      return { cls: II, len: 1 };
    default:
      // h and anything else: no shape of its own; the neighbours carry the mouth.
      return { cls: SIL, len: 1 };
  }
}

/** Phones of one word (lowercase letters only). */
export function wordPhones(w: string): Phone[] {
  const out: Phone[] = [];
  // A silent final e ("hope", "time") after a consonant in a longer word.
  let end = w.length;
  if (end > 3 && w[end - 1] === 'e' && !isVowel(w[end - 2]) && w[end - 2] !== 'l') end--;
  const word = w.slice(0, end);
  let syllable = 0;
  let nuclei = 0;
  for (let j = 0; j < word.length;) {
    if (isVowel(word[j]) && !(word[j] === 'y' && j === 0)) {
      nuclei++;
      j += nucleus(word, j).len;
    } else j += consonant(word, j).len;
  }
  for (let i = 0; i < word.length;) {
    const ch = word[i]!;
    if (isVowel(ch) && !(ch === 'y' && i === 0)) {
      const n = nucleus(word, i);
      // First syllable of a longer word carries the stress; one-syllable words sit between.
      const stress = nuclei <= 1 ? 0.92 : syllable === 0 ? 1 : 0.8;
      const per = 2 / n.classes.length;
      for (const cls of n.classes) out.push({ cls, units: Math.max(1, per + 0.3), amp: stress });
      syllable++;
      i += n.len;
    } else {
      const c = consonant(word, i);
      if (c.cls === SIL) {
        // Breath through an h: keep a short, slack gap.
        out.push({ cls: SIL, units: 0.5, amp: 0 });
      } else {
        const units = c.cls === PP ? 0.9 : c.cls === DD || c.cls === KK ? 0.8 : 1;
        out.push({ cls: c.cls, units, amp: consonantAmp(c.cls) });
      }
      i += c.len;
    }
  }
  return out;
}

/** Phones of a whole line: words, short gaps between words, closures at punctuation. */
export function linePhones(text: string): Phone[] {
  const out: Phone[] = [];
  const t = text.toLowerCase();
  let word = '';
  const flushWord = (): void => {
    if (word.length === 0) return;
    const p = wordPhones(word);
    if (out.length > 0 && p.length > 0 && out[out.length - 1]!.cls !== SIL) {
      // Words run together in speech; a small dip, not a closure.
      out.push({ cls: SIL, units: 0.35, amp: 0 });
    }
    out.push(...p);
    word = '';
  };
  const pause = (units: number): void => {
    flushWord();
    const last = out[out.length - 1];
    if (!last) return;
    if (last.cls === SIL) last.units = Math.max(last.units, units);
    else out.push({ cls: SIL, units, amp: 0 });
  };
  for (let i = 0; i < t.length; i++) {
    const ch = t[i]!;
    if (isLetter(ch)) word += ch;
    else if (ch === "'" || ch === '’')
      continue; // contractions stay one word
    else if (ch >= '0' && ch <= '9') {
      // Digits: a syllable-sized open shape each.
      flushWord();
      out.push({ cls: EE, units: 2, amp: 0.85 }, { cls: NN, units: 1, amp: 0.6 });
    } else if (ch === ',' || ch === ';' || ch === ':' || ch === '—' || ch === '–')
      pause(VISEME_TUNING.shortPause);
    else if (ch === '.' || ch === '!' || ch === '?') pause(VISEME_TUNING.longPause);
    else if (ch === '-' && (t[i - 1] === ' ' || t[i + 1] === ' ' || t[i + 1] === '-'))
      pause(VISEME_TUNING.shortPause);
    else flushWord();
  }
  flushWord();
  // A trailing closure is the rest pose anyway.
  while (out.length > 0 && out[out.length - 1]!.cls === SIL) out.pop();
  return out;
}

/** Compiles a line into a track that fills (at most) `durationMs`. Pure. */
export function compileTrack(
  text: string,
  durationMs: number,
  delivery: Delivery = 'normal',
): VisemeTrack {
  const T = VISEME_TUNING;
  const phones = linePhones(text);
  const gain = T.delivery[delivery] ?? T.delivery.normal;
  const units = phones.reduce((s, p) => s + p.units, 0);
  const available = Math.max(0, durationMs - T.leadInMs - T.easeOutMs);
  // Natural pace, never slower than maxUnitMs; long lines in short captions speed up.
  const unitMs = units > 0 ? Math.min(T.maxUnitMs, available / units) : 0;
  const n = phones.length;
  const starts = new Float32Array(n + 1);
  const cls = new Int8Array(n);
  const amp = new Float32Array(n);
  let t = T.leadInMs;
  for (let i = 0; i < n; i++) {
    const p = phones[i]!;
    starts[i] = t;
    cls[i] = p.cls;
    amp[i] = p.cls < 0 ? 0 : Math.min(1, p.amp * gain);
    t += p.units * unitMs;
  }
  starts[n] = t;
  return { durationMs, starts, cls, amp, speechEndMs: t, phones: n };
}

const smooth = (x: number): number => {
  const c = x <= 0 ? 0 : x >= 1 ? 1 : x;
  return c * c * (3 - 2 * c);
};

/** Envelope at `tMs`: 0 at the start and at the end of the caption, 1 in between. */
export function envelope(track: VisemeTrack, tMs: number): number {
  const T = VISEME_TUNING;
  if (tMs <= 0 || tMs >= track.durationMs) return 0;
  const a = smooth(tMs / T.easeInMs);
  const b = smooth((track.durationMs - tMs) / T.easeOutMs);
  return a * b;
}

/** Segment index containing `tMs` (binary search), or -1 outside the speech. */
export function segmentAt(track: VisemeTrack, tMs: number): number {
  const s = track.starts;
  const n = track.phones;
  if (n === 0 || tMs < s[0]! || tMs >= s[n]!) return -1;
  let lo = 0;
  let hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (s[mid]! <= tMs) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/**
 * Viseme weights at `tMs` into `out` (contract slots, length layout.count). Only viseme
 * slots are written (zeroed first). Returns their sum, which is at most 1.
 */
export function sampleVisemes(
  track: VisemeTrack,
  tMs: number,
  layout: FaceLayout,
  out: Float32Array,
): number {
  for (const s of layout.visemeSlots) out[s] = 0;
  const env = envelope(track, tMs);
  if (env <= 0) return 0;
  const i = segmentAt(track, tMs);
  // Past the last phone: blend the last shape out over one blend window.
  const n = track.phones;
  let curCls = SIL;
  let curAmp = 0;
  let prevCls = SIL;
  let prevAmp = 0;
  let u: number;
  if (i >= 0) {
    curCls = track.cls[i]!;
    curAmp = track.amp[i]!;
    if (i > 0) {
      prevCls = track.cls[i - 1]!;
      prevAmp = track.amp[i - 1]!;
    }
    const len = track.starts[i + 1]! - track.starts[i]!;
    const win = Math.max(1, len * VISEME_TUNING.blend);
    u = smooth((tMs - track.starts[i]!) / win);
  } else if (n > 0 && tMs >= track.speechEndMs) {
    prevCls = track.cls[n - 1]!;
    prevAmp = track.amp[n - 1]!;
    const lastLen = track.starts[n]! - track.starts[n - 1]!;
    u = smooth((tMs - track.speechEndMs) / Math.max(1, lastLen * VISEME_TUNING.blend));
  } else return 0;
  let sum = 0;
  const put = (cls: number, w: number): void => {
    if (cls < 0 || w <= 0) return;
    const slot = layout.classSlot[cls]!;
    if (slot < 0) return;
    out[slot] = out[slot]! + w;
    sum += w;
  };
  put(prevCls, prevAmp * (1 - u) * env);
  put(curCls, curAmp * u * env);
  // (1 - u) * a + u * b <= max(a, b) <= 1; the guard only absorbs float error.
  if (sum > 1) {
    for (const s of layout.visemeSlots) out[s] = out[s]! / sum;
    sum = 1;
  }
  return sum;
}
