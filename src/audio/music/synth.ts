/**
 * Music synth: pure functions that render a chunk of a cue into Float32Arrays (one per layer).
 * Fife and strings read single-cycle wavetables (cheap, no per-sample sine); the side drum
 * and bass drum are short noise-and-tone sprites laid down at event times. Chunks are
 * rendered one step ahead of the audio clock at a reduced sample rate (the pad lower still,
 * it is low-passed anyway), so a chunk costs a few milliseconds even on an integrated GPU
 * laptop's CPU.
 */
import {
  bandpass,
  highpass,
  lowpass,
  makeRng,
  midiHz,
  mixInto,
  noise,
  seedOf,
  type Rng,
} from '../dsp';
import type { Chunk, CueDef, CueEvent } from './score';

/** Music renders at most this fast; Web Audio resamples to the context rate. */
export const MUSIC_MAX_SAMPLE_RATE = 24000;
/** The pad is low-passed near 2.4 kHz, so it renders at a third of the other layers' rate. */
export const PAD_SAMPLE_RATE = 8000;

export const renderRate = (contextRate: number): number =>
  Math.max(8000, Math.min(contextRate, MUSIC_MAX_SAMPLE_RATE));

export type LayerName = 'lead' | 'drums' | 'pad';

export interface RenderedLayer {
  layer: LayerName;
  samples: Float32Array;
  /** Sample rate of `samples` (the pad is lower than the rest). */
  rate: number;
}

// --- wavetables -------------------------------------------------------------------------------

const TABLE_SIZE = 2048;
const tables = new Map<string, Float32Array>();

/** A single cycle with the first `harmonics` partials (fewer for high notes, so nothing aliases). */
function table(name: 'fife' | 'strings', harmonics: number): Float32Array {
  const full =
    name === 'fife' ? [1, 0.42, 0.18, 0.08] : [1, 0.55, 0.36, 0.26, 0.19, 0.13, 0.09, 0.06];
  const count = Math.max(1, Math.min(full.length, harmonics));
  const key = `${name}:${count}`;
  const hit = tables.get(key);
  if (hit) return hit;
  const t = new Float32Array(TABLE_SIZE);
  let peak = 0;
  for (let i = 0; i < TABLE_SIZE; i++) {
    let v = 0;
    for (let h = 0; h < count; h++)
      v += full[h]! * Math.sin((2 * Math.PI * (h + 1) * i) / TABLE_SIZE);
    t[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  for (let i = 0; i < TABLE_SIZE; i++) t[i] = t[i]! / peak;
  tables.set(key, t);
  return t;
}

const harmonicsFor = (f0: number, sr: number): number => Math.floor((0.45 * sr) / f0);

/** Frequency is re-read every this many samples (vibrato moves slowly). */
const BLOCK = 32;

/** A tone read from a wavetable; `freq(t)` may glide. */
function wave(
  tab: Float32Array,
  seconds: number,
  sr: number,
  freq: (t: number) => number,
): Float32Array {
  const len = Math.max(0, Math.floor(seconds * sr));
  const out = new Float32Array(len);
  const mask = TABLE_SIZE - 1;
  let phase = 0;
  let step = 0;
  for (let i = 0; i < len; i++) {
    if (i % BLOCK === 0) step = (freq(i / sr) / sr) * TABLE_SIZE;
    phase += step;
    if (phase >= TABLE_SIZE) phase -= TABLE_SIZE;
    const i0 = phase | 0;
    const a = tab[i0 & mask]!;
    out[i] = a + (tab[(i0 + 1) & mask]! - a) * (phase - i0);
  }
  return out;
}

// --- instruments ------------------------------------------------------------------------------

/** One fife note: bright tone, vibrato that grows in, a puff of breath at the onset. */
export function fifeNote(
  sr: number,
  rng: Rng,
  midi: number,
  dur: number,
  breath?: Float32Array,
): Float32Array {
  const hold = Math.max(0.06, dur * 0.93);
  const release = 0.06;
  const f0 = midiHz(midi);
  const tone = wave(
    table('fife', harmonicsFor(f0, sr)),
    hold + release,
    sr,
    (t) => f0 * (1 + 0.0045 * Math.min(1, t / 0.25) * Math.sin(2 * Math.PI * 5.4 * t)),
  );
  const hiss = breath ?? breathNoise(sr, rng);
  const offset = Math.floor(rng() * Math.max(1, hiss.length - tone.length));
  const decay = Math.exp(-1 / (0.06 * sr));
  let onset = 0.28;
  for (let i = 0; i < tone.length; i++) {
    const t = i / sr;
    const attack = t < 0.018 ? t / 0.018 : 1;
    const tail = t > hold ? Math.max(0, 1 - (t - hold) / release) : 1;
    tone[i] = (tone[i]! + hiss[(offset + i) % hiss.length]! * (0.1 + onset)) * attack * tail;
    onset *= decay;
  }
  return tone;
}

/** A second of breath hiss, filtered once and shared by the notes of a chunk. */
export function breathNoise(sr: number, rng: Rng): Float32Array {
  return bandpass(noise(sr, rng), 700, 4200, sr);
}

/** A sustained string or organ-like note: two voices a few cents apart, slow attack and release. */
export function stringNote(
  sr: number,
  midi: number,
  dur: number,
  attack: number,
  release: number,
): Float32Array {
  const f0 = midiHz(midi);
  const len = Math.floor((dur + release) * sr);
  const tab = table('strings', harmonicsFor(f0, sr));
  const mask = TABLE_SIZE - 1;
  const out = new Float32Array(len);
  // Two voices a few cents apart read the same table in one pass.
  const stepA = ((f0 * 1.0018) / sr) * TABLE_SIZE;
  const stepB = ((f0 * 0.9982) / sr) * TABLE_SIZE;
  let pa = 0;
  let pb = TABLE_SIZE / 3;
  for (let i = 0; i < len; i++) {
    pa += stepA;
    if (pa >= TABLE_SIZE) pa -= TABLE_SIZE;
    pb += stepB;
    if (pb >= TABLE_SIZE) pb -= TABLE_SIZE;
    const ia = pa | 0;
    const ib = pb | 0;
    const va = tab[ia & mask]! + (tab[(ia + 1) & mask]! - tab[ia & mask]!) * (pa - ia);
    const vb = tab[ib & mask]! + (tab[(ib + 1) & mask]! - tab[ib & mask]!) * (pb - ib);
    const t = i / sr;
    const up = t < attack ? t / attack : 1;
    const rise = up * up * (3 - 2 * up);
    const tail = t > dur ? Math.max(0, 1 - (t - dur) / release) : 1;
    out[i] = (va + vb) * 0.5 * rise * tail;
  }
  return out;
}

const sprites = new Map<string, Float32Array>();

/** A side-drum stroke: skin tone plus snare wires. */
function snareSprite(sr: number, muffled: boolean): Float32Array {
  const key = `snare:${sr}:${muffled}`;
  const hit = sprites.get(key);
  if (hit) return hit;
  const rng = makeRng(seedOf(key));
  const len = Math.floor(0.3 * sr);
  const out = new Float32Array(len);
  const f = muffled ? 130 : 190;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const skin = Math.sin(2 * Math.PI * (f + 60 * Math.exp(-t / 0.03)) * t) * Math.exp(-t / 0.05);
    out[i] = skin * (muffled ? 1.1 : 0.8);
  }
  const wires = noise(len, rng);
  if (muffled) lowpass(wires, 1100, sr);
  else highpass(wires, 1800, sr);
  const tau = muffled ? 0.05 : 0.075;
  for (let i = 0; i < len; i++) {
    out[i] = out[i]! + wires[i]! * Math.exp(-i / sr / tau) * (muffled ? 0.7 : 0.9);
  }
  sprites.set(key, out);
  return out;
}

/** A bass drum stroke. */
function bassSprite(sr: number, muffled: boolean): Float32Array {
  const key = `bass:${sr}:${muffled}`;
  const hit = sprites.get(key);
  if (hit) return hit;
  const rng = makeRng(seedOf(key));
  const len = Math.floor(0.7 * sr);
  const out = new Float32Array(len);
  const tau = muffled ? 0.13 : 0.2;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    out[i] = Math.sin(2 * Math.PI * (44 + 30 * Math.exp(-t / 0.05)) * t) * Math.exp(-t / tau) * 1.3;
  }
  const click = lowpass(noise(Math.floor(0.05 * sr), rng), muffled ? 400 : 900, sr);
  for (let i = 0; i < click.length; i++) {
    out[i] = out[i]! + click[i]! * Math.exp(-i / sr / 0.01) * 0.6;
  }
  sprites.set(key, out);
  return out;
}

/** A closed roll over `dur` seconds, getting louder. */
function rollSprite(sr: number, dur: number, muffled: boolean, rng: Rng): Float32Array {
  const stroke = snareSprite(sr, muffled);
  const out = new Float32Array(Math.floor((dur + 0.3) * sr));
  const gap = 0.05;
  const count = Math.max(2, Math.floor(dur / gap));
  for (let k = 0; k < count; k++) {
    const t = k * gap + (rng() - 0.5) * 0.004;
    const swell = 0.45 + 0.55 * (k / (count - 1));
    mixInto(out, stroke, Math.max(0, t), swell * (k % 2 === 0 ? 0.85 : 0.65), sr);
  }
  return out;
}

// --- chunk rendering --------------------------------------------------------------------------

const TAIL: Record<LayerName, number> = { lead: 0.9, drums: 0.7, pad: 1.4 };

type LeadEvent = Extract<CueEvent, { layer: 'lead' }>;
type DrumEvent = Extract<CueEvent, { layer: 'drums' }>;
type PadEvent = Extract<CueEvent, { layer: 'pad' }>;

/** Buffer length (seconds) that holds the chunk and every note that starts in it. */
function span(
  list: ReadonlyArray<{ time: number; dur: number }>,
  chunk: Chunk,
  tail: number,
): number {
  let end = chunk.relEnd - chunk.relStart;
  for (const e of list) end = Math.max(end, e.time - chunk.relStart + e.dur);
  return end + tail;
}

function renderLead(chunk: Chunk, sr: number, rng: Rng): Float32Array | null {
  const list = chunk.events.filter((e): e is LeadEvent => e.layer === 'lead');
  if (list.length === 0) return null;
  const out = new Float32Array(Math.ceil(span(list, chunk, TAIL.lead) * sr));
  const breath = list.some((e) => e.voice === 'fife') ? breathNoise(sr, rng) : undefined;
  for (const e of list) {
    const note =
      e.voice === 'fife'
        ? fifeNote(sr, rng, e.midi, e.dur, breath)
        : stringNote(sr, e.midi, e.dur, 0.35, 0.8);
    mixInto(out, note, e.time - chunk.relStart, e.level, sr);
  }
  return out;
}

function renderDrums(chunk: Chunk, sr: number, rng: Rng): Float32Array | null {
  const list = chunk.events.filter((e): e is DrumEvent => e.layer === 'drums');
  if (list.length === 0) return null;
  const out = new Float32Array(Math.ceil(span(list, chunk, TAIL.drums) * sr));
  for (const e of list) {
    const at = e.time - chunk.relStart;
    if (e.kind === 'bass') mixInto(out, bassSprite(sr, e.muffled), at, e.level, sr);
    else if (e.kind === 'roll')
      mixInto(out, rollSprite(sr, e.dur, e.muffled, rng), at, e.level, sr);
    else {
      const stroke = snareSprite(sr, e.muffled);
      if (e.flam) mixInto(out, stroke, at - 0.035, e.level * 0.45, sr);
      mixInto(out, stroke, at, e.level, sr);
    }
  }
  return out;
}

function renderPad(chunk: Chunk, sr: number): Float32Array | null {
  const list = chunk.events.filter((e): e is PadEvent => e.layer === 'pad');
  if (list.length === 0) return null;
  const out = new Float32Array(Math.ceil(span(list, chunk, TAIL.pad) * sr));
  for (const e of list) {
    const level = e.level / Math.sqrt(Math.max(1, e.notes.length));
    for (const midi of e.notes) {
      const note = stringNote(sr, midi, Math.max(0.4, e.dur - 0.2), 0.6, 1.1);
      mixInto(out, note, e.time - chunk.relStart, level, sr);
    }
  }
  // Warm it, and add a slow tremolo locked to the cue clock so chunks join without a seam.
  lowpass(out, 2400, sr);
  lowpass(out, 2400, sr);
  const w = (2 * Math.PI * 4.8) / sr;
  const w0 = 2 * Math.PI * 4.8 * chunk.relStart;
  for (let i = 0; i < out.length; i++) out[i] = out[i]! * (1 + 0.05 * Math.sin(w0 + w * i));
  return out;
}

/**
 * Renders one chunk. Layer buffers start at the chunk's start time; notes that run past the
 * chunk end make the buffer longer. The cue's final seconds fade out here, so a cue ends in
 * silence with no timer involved. Deterministic: seeded by the cue and chunk.
 */
export function renderChunk(def: CueDef, chunk: Chunk, sr: number): RenderedLayer[] {
  const rng = makeRng(seedOf(`${def.id}#${chunk.index}`));
  const cueEnd = def.bars * (60 / def.bpm) * def.beatsPerBar;
  const layers: RenderedLayer[] = [];
  const lead = renderLead(chunk, sr, rng);
  if (lead) layers.push({ layer: 'lead', samples: lead, rate: sr });
  const drums = renderDrums(chunk, sr, rng);
  if (drums) layers.push({ layer: 'drums', samples: drums, rate: sr });
  const padRate = Math.min(sr, PAD_SAMPLE_RATE);
  const pad = renderPad(chunk, padRate);
  if (pad) layers.push({ layer: 'pad', samples: pad, rate: padRate });
  for (const l of layers) shape(l.samples, chunk.relStart, cueEnd, def.fadeOutSec, l.rate);
  return layers;
}

/** Soft-clips and applies the cue's closing fade; samples past the cue end go silent. */
function shape(
  b: Float32Array,
  relStart: number,
  cueEnd: number,
  fadeOut: number,
  sr: number,
): void {
  for (let i = 0; i < b.length; i++) {
    const remaining = cueEnd - (relStart + i / sr);
    let g = 1;
    if (remaining <= 0) g = 0;
    else if (remaining < fadeOut) g = remaining / fadeOut;
    b[i] = Math.tanh(b[i]! * 1.2) * g * g;
  }
}
