/**
 * The music as data: tunes (note lists), cue definitions and a pure planner that turns a cue
 * into timed events. Nothing here touches Web Audio, so cue timing is tested in node and is
 * the same every run.
 *
 * Tunes: "Yankee Doodle" and "The British Grenadiers" are public domain (sources in
 * CREDITS.md); the rest are short original phrases in the manner of the period (fife tunes and
 * the plain four-part hymn style of the 1770s New England singing schools).
 */
import type { CueId } from './types';

/** `[midi, beats]`; midi 0 is a rest. */
export type Note = readonly [midi: number, beats: number];

export interface Tune {
  readonly id: string;
  readonly title: string;
  readonly original: boolean;
  readonly notes: readonly Note[];
}

const n = (midi: number, beats: number): Note => [midi, beats];

export const TUNES: Readonly<Record<string, Tune>> = {
  // First strain as printed in Aird, vol. 1, no. 102 (Glasgow, [1782]); D, 2/4, eight bars
  // (quarter note = 1 beat).
  'yankee-doodle': {
    id: 'yankee-doodle',
    title: 'Yankee Doodle',
    original: false,
    notes: [
      ...[74, 74, 76, 78].map((m) => n(m, 0.5)), // bar 1
      ...[74, 74, 76, 73].map((m) => n(m, 0.5)), // bar 2
      ...[74, 74, 76, 78].map((m) => n(m, 0.5)), // bar 3
      n(74, 1), // bar 4
      n(73, 1),
      ...[74, 74, 76, 78].map((m) => n(m, 0.5)), // bar 5
      ...[74, 74, 76, 73].map((m) => n(m, 0.5)), // bar 6
      ...[69, 69, 71, 73].map((m) => n(m, 0.5)), // bar 7
      n(74, 1), // bar 8
      n(74, 1),
    ],
  },
  // The opening line of the verse, in G, 4/4, four bars (3 beats in the last).
  'british-grenadiers': {
    id: 'british-grenadiers',
    title: 'The British Grenadiers',
    original: false,
    notes: [
      n(67, 1),
      n(62, 1),
      n(67, 1),
      n(69, 1),
      n(71, 2),
      n(69, 1),
      n(71, 0.5),
      n(72, 0.5),
      n(74, 1),
      n(67, 1),
      n(71, 0.5),
      n(69, 0.5),
      n(67, 0.5),
      n(66, 0.5),
      n(67, 3),
      n(0, 1),
    ],
  },
  // A drummer's assembly, then a fife call on the D major triad. Original, 4/4, four bars.
  'muster-call': {
    id: 'muster-call',
    title: 'Muster call',
    original: true,
    notes: [
      ...[74, 78, 81, 78, 74, 78].map((m) => n(m, 1)),
      n(81, 2),
      ...[81, 83, 85, 83].map((m) => n(m, 1)),
      n(81, 1),
      n(78, 1),
      n(74, 2),
    ],
  },
  // Slow fife air over the harbour, D minor, 4/4, eight bars. Original.
  'harbour-air': {
    id: 'harbour-air',
    title: 'Harbour air',
    original: true,
    notes: [
      n(76, 2),
      n(74, 2),
      n(77, 3),
      n(76, 1),
      n(74, 2),
      n(72, 1),
      n(70, 1),
      n(69, 4),
      n(74, 2),
      n(77, 2),
      n(79, 3),
      n(77, 1),
      n(76, 2),
      n(74, 1),
      n(72, 1),
      n(74, 4),
    ],
  },
  // Top line of a plain chorale, A minor, 4/4, four bars. Original.
  'choice-line': {
    id: 'choice-line',
    title: 'Choice line',
    original: true,
    notes: [n(76, 2), n(72, 2), n(72, 2), n(69, 2), n(74, 2), n(77, 2), n(76, 4)],
  },
  // D major, 4/4, six bars (the first bar rests). Original.
  'good-line': {
    id: 'good-line',
    title: 'Good line',
    original: true,
    notes: [
      n(0, 4),
      n(79, 2),
      n(83, 2),
      n(81, 2),
      n(85, 2),
      n(86, 3),
      n(81, 1),
      n(83, 2),
      n(79, 2),
      n(78, 2),
      n(74, 2),
    ],
  },
  // D minor, 4/4, five bars (the first bar rests). Original.
  'grim-line': {
    id: 'grim-line',
    title: 'Grim line',
    original: true,
    notes: [n(0, 4), n(77, 3), n(76, 1), n(74, 2), n(72, 2), n(69, 4), n(74, 4)],
  },
  // G major, 4/4, five bars. Original.
  'note-line': {
    id: 'note-line',
    title: 'History note line',
    original: true,
    notes: [
      n(71, 2),
      n(74, 2),
      n(76, 2),
      n(74, 2),
      n(76, 2),
      n(72, 2),
      n(74, 2),
      n(78, 2),
      n(79, 4),
    ],
  },
};

// --- cue definitions --------------------------------------------------------------------------

export type DrumPattern = 'cadence-2' | 'cadence-4' | 'muster' | 'toll' | 'heartbeat';

export interface LeadDef {
  tune: string;
  voice: 'fife' | 'strings';
  /** First bar the lead plays in (earlier bars are silent). */
  startBar?: number;
  gain: number;
  /** Repeat the tune until the cue ends (default true). */
  loop?: boolean;
}

export interface DrumDef {
  pattern: DrumPattern;
  gain: number;
  startBar?: number;
}

export interface PadDef {
  /** Chord voicings (midi notes), one per `barsPerChord` bars, cycling. */
  chords: ReadonlyArray<readonly number[]>;
  barsPerChord: number;
  gain: number;
}

export interface CueDef {
  readonly id: CueId;
  readonly bpm: number;
  readonly beatsPerBar: number;
  /** Total bars played; the cue ends by itself after them. */
  readonly bars: number;
  /** The last seconds fade to silence (baked into the rendered audio). */
  readonly fadeOutSec: number;
  /** Cue level on the music bus, 0..1. */
  readonly gain: number;
  readonly lead?: LeadDef;
  readonly drums?: DrumDef;
  readonly pad?: PadDef;
}

const DM = [50, 57, 62, 65];
const BB = [46, 58, 62, 65];
const GM = [43, 55, 58, 62];
const A_MAJ = [45, 57, 61, 64];
const F_MAJ = [41, 53, 57, 60];

export const CUES: Readonly<Record<CueId, CueDef>> = {
  title: {
    id: 'title',
    bpm: 52,
    beatsPerBar: 4,
    bars: 16,
    fadeOutSec: 7,
    gain: 0.8,
    lead: { tune: 'harbour-air', voice: 'fife', startBar: 1, gain: 0.5 },
    drums: { pattern: 'heartbeat', gain: 0.6, startBar: 2 },
    pad: { chords: [DM, BB, GM, A_MAJ, DM, BB, F_MAJ, DM], barsPerChord: 1, gain: 0.55 },
  },
  // Quick time, 2/4, the verse twice.
  march: {
    id: 'march',
    bpm: 116,
    beatsPerBar: 2,
    bars: 16,
    fadeOutSec: 3.5,
    gain: 0.85,
    lead: { tune: 'yankee-doodle', voice: 'fife', startBar: 0, gain: 0.55 },
    drums: { pattern: 'cadence-2', gain: 0.7 },
  },
  'march-regulars': {
    id: 'march-regulars',
    bpm: 108,
    beatsPerBar: 4,
    bars: 8,
    fadeOutSec: 3.5,
    gain: 0.85,
    lead: { tune: 'british-grenadiers', voice: 'fife', startBar: 0, gain: 0.55 },
    drums: { pattern: 'cadence-4', gain: 0.7 },
  },
  // A roll, three accents, then the call over a light cadence.
  muster: {
    id: 'muster',
    bpm: 104,
    beatsPerBar: 4,
    bars: 12,
    fadeOutSec: 3.5,
    gain: 0.85,
    lead: { tune: 'muster-call', voice: 'fife', startBar: 3, gain: 0.55 },
    drums: { pattern: 'muster', gain: 0.75 },
  },
  // No opening roll: for a mission whose own drum sound effect plays first.
  'muster-call': {
    id: 'muster-call',
    bpm: 104,
    beatsPerBar: 4,
    bars: 8,
    fadeOutSec: 3.5,
    gain: 0.8,
    lead: { tune: 'muster-call', voice: 'fife', startBar: 0, gain: 0.55 },
    drums: { pattern: 'cadence-4', gain: 0.55 },
  },
  choice: {
    id: 'choice',
    bpm: 52,
    beatsPerBar: 4,
    bars: 4,
    fadeOutSec: 3.5,
    gain: 0.7,
    lead: { tune: 'choice-line', voice: 'strings', gain: 0.4, loop: false },
    pad: {
      chords: [
        [45, 57, 60, 64],
        [41, 57, 60, 65],
        [50, 57, 62, 65],
        [40, 56, 59, 64],
      ],
      barsPerChord: 1,
      gain: 0.5,
    },
  },
  'outcome-good': {
    id: 'outcome-good',
    bpm: 60,
    beatsPerBar: 4,
    bars: 6,
    fadeOutSec: 4,
    gain: 0.75,
    lead: { tune: 'good-line', voice: 'fife', gain: 0.4, loop: false },
    pad: {
      chords: [
        [50, 57, 62, 66],
        [43, 55, 59, 62],
        [45, 57, 61, 64],
        [50, 57, 62, 66],
        [43, 55, 59, 62],
        [50, 57, 62, 66],
      ],
      barsPerChord: 1,
      gain: 0.55,
    },
  },
  'outcome-grim': {
    id: 'outcome-grim',
    bpm: 46,
    beatsPerBar: 4,
    bars: 5,
    fadeOutSec: 5,
    gain: 0.75,
    lead: { tune: 'grim-line', voice: 'fife', gain: 0.4, loop: false },
    drums: { pattern: 'toll', gain: 0.65 },
    pad: {
      chords: [[38, 50, 57, 62], [34, 46, 58, 62], GM, [45, 57, 61, 64], [38, 50, 57, 62]],
      barsPerChord: 1,
      gain: 0.5,
    },
  },
  'history-note': {
    id: 'history-note',
    bpm: 54,
    beatsPerBar: 4,
    bars: 5,
    fadeOutSec: 4,
    gain: 0.65,
    lead: { tune: 'note-line', voice: 'strings', gain: 0.4, loop: false },
    pad: {
      chords: [
        [43, 55, 59, 62],
        [40, 55, 59, 64],
        [48, 55, 60, 64],
        [50, 57, 62, 66],
        [43, 55, 59, 62],
      ],
      barsPerChord: 1,
      gain: 0.5,
    },
  },
};

export const getCue = (id: string): CueDef | undefined => (CUES as Record<string, CueDef>)[id];

// --- planning ---------------------------------------------------------------------------------

export type CueEvent =
  | {
      layer: 'lead';
      /** Seconds from the cue's start. */
      time: number;
      dur: number;
      midi: number;
      voice: 'fife' | 'strings';
      level: number;
    }
  | {
      layer: 'drums';
      time: number;
      kind: 'snare' | 'bass' | 'roll';
      level: number;
      flam: boolean;
      muffled: boolean;
      /** Length of a roll. */
      dur: number;
    }
  | {
      layer: 'pad';
      time: number;
      dur: number;
      notes: readonly number[];
      level: number;
    };

export interface Chunk {
  readonly index: number;
  /** First bar and bar count. */
  readonly bar0: number;
  readonly bars: number;
  /** Seconds from the cue start. */
  readonly relStart: number;
  readonly relEnd: number;
  /** Audio-clock seconds. */
  readonly start: number;
  readonly end: number;
  /** Events starting inside this chunk (times relative to the cue start). */
  readonly events: readonly CueEvent[];
}

export interface CuePlan {
  readonly cue: CueId;
  /** Audio-clock time of bar 0 and of the end of the last bar. */
  readonly start: number;
  readonly end: number;
  readonly barSec: number;
  readonly bars: number;
  readonly chunks: readonly Chunk[];
}

export const beatSeconds = (def: CueDef): number => 60 / def.bpm;
export const barSeconds = (def: CueDef): number => def.beatsPerBar * beatSeconds(def);
export const cueSeconds = (def: CueDef): number => def.bars * barSeconds(def);

/** Chunks are rendered and scheduled about this long. */
const CHUNK_TARGET_SEC = 2;

function leadEvents(def: CueDef, lead: LeadDef, out: CueEvent[]): void {
  const tune = TUNES[lead.tune];
  if (!tune) return;
  const beat = beatSeconds(def);
  const limit = def.bars * def.beatsPerBar;
  const loop = lead.loop ?? true;
  let at = (lead.startBar ?? 0) * def.beatsPerBar;
  const length = tune.notes.reduce((s, [, b]) => s + b, 0);
  if (length <= 0) return;
  do {
    for (const [midi, beats] of tune.notes) {
      if (at >= limit - 1e-9) return;
      if (midi > 0) {
        out.push({
          layer: 'lead',
          time: at * beat,
          dur: Math.min(beats, limit - at) * beat,
          midi,
          voice: lead.voice,
          level: lead.gain,
        });
      }
      at += beats;
    }
  } while (loop && at < limit - 1e-9);
}

function drumEvents(def: CueDef, drums: DrumDef, out: CueEvent[]): void {
  const beat = beatSeconds(def);
  const bpb = def.beatsPerBar;
  const g = drums.gain;
  const muffled = drums.pattern === 'toll' || drums.pattern === 'heartbeat';
  const snare = (t: number, level: number, flam = false): void => {
    out.push({ layer: 'drums', time: t, kind: 'snare', level: level * g, flam, muffled, dur: 0 });
  };
  const bass = (t: number, level: number): void => {
    out.push({
      layer: 'drums',
      time: t,
      kind: 'bass',
      level: level * g,
      flam: false,
      muffled,
      dur: 0,
    });
  };
  const roll = (t: number, dur: number, level: number): void => {
    out.push({
      layer: 'drums',
      time: t,
      kind: 'roll',
      level: level * g,
      flam: false,
      muffled,
      dur,
    });
  };
  const last = def.bars - 1;
  for (let bar = drums.startBar ?? 0; bar < def.bars; bar++) {
    const t0 = bar * bpb * beat;
    const at = (b: number): number => t0 + b * beat;
    switch (drums.pattern) {
      case 'cadence-2': {
        snare(at(0), 1, true);
        bass(at(0), 0.9);
        if (bar % 8 === 7 || bar === last) {
          roll(at(1), beat, 0.9);
        } else {
          snare(at(0.5), 0.5);
          snare(at(0.75), 0.4);
          snare(at(1), 0.8);
          snare(at(1.5), 0.5);
          snare(at(1.75), 0.4);
        }
        bass(at(1), 0.5);
        break;
      }
      case 'cadence-4': {
        snare(at(0), 1, true);
        bass(at(0), 0.85);
        if (bar % 4 === 3) {
          roll(at(2), 2 * beat, 0.9);
        } else {
          snare(at(1), 0.5);
          snare(at(1.5), 0.4);
          snare(at(2), 0.8);
          snare(at(3), 0.5);
          snare(at(3.5), 0.4);
        }
        bass(at(2), 0.6);
        break;
      }
      case 'muster': {
        const rel = bar - (drums.startBar ?? 0);
        if (rel < 2) roll(t0, bpb * beat, 0.9);
        else if (rel === 2) {
          for (const b of [0, 1, 2]) snare(at(b), 1.05, true);
          bass(at(0), 0.9);
          bass(at(2), 0.8);
        } else {
          snare(at(0), 0.8, true);
          bass(at(0), 0.7);
          snare(at(1), 0.4);
          snare(at(1.5), 0.35);
          snare(at(2), 0.6);
          bass(at(2), 0.5);
          snare(at(3), 0.4);
          snare(at(3.5), 0.35);
        }
        break;
      }
      case 'toll': {
        bass(at(0), 1);
        snare(at(2), 0.7, true);
        break;
      }
      case 'heartbeat': {
        if (bar % 2 === 0) {
          bass(at(0), 0.6);
          bass(at(0.7), 0.4);
        }
        break;
      }
    }
  }
}

function padEvents(def: CueDef, pad: PadDef, out: CueEvent[]): void {
  const barSec = barSeconds(def);
  const step = Math.max(1, pad.barsPerChord);
  for (let bar = 0, i = 0; bar < def.bars; bar += step, i++) {
    const chord = pad.chords[i % pad.chords.length];
    if (!chord) continue;
    const bars = Math.min(step, def.bars - bar);
    out.push({
      layer: 'pad',
      time: bar * barSec,
      dur: bars * barSec,
      notes: chord,
      level: pad.gain,
    });
  }
}

/** Every event of a cue, earliest first (times in seconds from the cue's start). */
export function buildEvents(def: CueDef): CueEvent[] {
  const out: CueEvent[] = [];
  if (def.lead) leadEvents(def, def.lead, out);
  if (def.drums) drumEvents(def, def.drums, out);
  if (def.pad) padEvents(def, def.pad, out);
  const rank = { lead: 0, drums: 1, pad: 2 } as const;
  return out.sort((a, b) => a.time - b.time || rank[a.layer] - rank[b.layer]);
}

/** Bars per chunk for a cue (a chunk is about two seconds, at least one bar). */
export function barsPerChunk(def: CueDef): number {
  return Math.max(1, Math.round(CHUNK_TARGET_SEC / barSeconds(def)));
}

/**
 * The cue laid out from an audio-clock start time: chunk boundaries and the events inside
 * each chunk. Same input, same plan.
 */
export function planCue(def: CueDef, start: number): CuePlan {
  const barSec = barSeconds(def);
  const per = barsPerChunk(def);
  const events = buildEvents(def);
  const chunks: Chunk[] = [];
  for (let bar0 = 0, index = 0; bar0 < def.bars; bar0 += per, index++) {
    const bars = Math.min(per, def.bars - bar0);
    const relStart = bar0 * barSec;
    const relEnd = (bar0 + bars) * barSec;
    chunks.push({
      index,
      bar0,
      bars,
      relStart,
      relEnd,
      start: start + relStart,
      end: start + relEnd,
      events: events.filter((e) => e.time >= relStart - 1e-9 && e.time < relEnd - 1e-9),
    });
  }
  return { cue: def.id, start, end: start + def.bars * barSec, barSec, bars: def.bars, chunks };
}

/** Audio-clock times of every note and hit in a plan (for tests and the probe). */
export function eventTimes(plan: CuePlan): number[] {
  return plan.chunks.flatMap((c) => c.events.map((e) => plan.start + e.time));
}
