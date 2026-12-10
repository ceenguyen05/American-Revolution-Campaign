import { describe, expect, it } from 'vitest';
import { CUES, planCue } from '../../src/audio/music/score';
import { fifeNote, renderChunk, renderRate, stringNote } from '../../src/audio/music/synth';
import { makeRng } from '../../src/audio/dsp';

const SR = 8000;

function peak(b: Float32Array): number {
  let m = 0;
  for (let i = 0; i < b.length; i++) m = Math.max(m, Math.abs(b[i]!));
  return m;
}

/** Zero-crossing pitch estimate. */
function pitchOf(b: Float32Array, sr: number): number {
  let crossings = 0;
  for (let i = 1; i < b.length; i++) if (b[i - 1]! <= 0 && b[i]! > 0) crossings++;
  return crossings / (b.length / sr);
}

describe('music synth', () => {
  it('renders at a reduced rate', () => {
    expect(renderRate(48000)).toBe(24000);
    expect(renderRate(44100)).toBe(24000);
    expect(renderRate(16000)).toBe(16000);
    expect(renderRate(4000)).toBe(8000);
  });

  it('plays a fife note at the right pitch and a bit shorter than written', () => {
    const note = fifeNote(24000, makeRng(1), 74, 0.5); // D5
    // 93% of the written length plus a 60 ms release.
    expect(note.length / 24000).toBeLessThan(0.56);
    expect(note.length / 24000).toBeGreaterThan(0.45);
    expect(pitchOf(note.subarray(2400, 9600), 24000)).toBeGreaterThan(0.9 * 587);
    expect(pitchOf(note.subarray(2400, 9600), 24000)).toBeLessThan(1.15 * 587);
    expect(peak(note)).toBeGreaterThan(0.3);
  });

  it('plays a string note with a slow attack', () => {
    const note = stringNote(12000, 57, 2, 0.6, 1);
    expect(note.length / 12000).toBeCloseTo(3, 1);
    expect(peak(note.subarray(0, 600))).toBeLessThan(0.1);
    expect(peak(note.subarray(12000, 18000))).toBeGreaterThan(0.3);
  });

  it('renders every chunk of every cue: finite, bounded, deterministic', () => {
    for (const def of Object.values(CUES)) {
      const plan = planCue(def, 0);
      for (const chunk of plan.chunks) {
        const a = renderChunk(def, chunk, SR);
        const b = chunk.index % 3 === 0 ? renderChunk(def, chunk, SR) : a;
        expect(a.length).toBe(b.length);
        for (let k = 0; k < a.length; k++) {
          expect(a[k]!.layer).toBe(b[k]!.layer);
          const x = a[k]!.samples;
          const y = b[k]!.samples;
          expect(x.length).toBe(y.length);
          let same = true;
          let bad = 0;
          for (let i = 0; i < x.length; i++) {
            if (x[i] !== y[i]) same = false;
            if (!Number.isFinite(x[i]!) || Math.abs(x[i]!) > 1) bad++;
          }
          expect(same, `${def.id} chunk ${chunk.index} repeats`).toBe(true);
          expect(bad, `${def.id} chunk ${chunk.index} in range`).toBe(0);
        }
      }
    }
  }, 60_000);

  it('ends in silence: the last chunk fades to nothing at the cue end', () => {
    for (const def of Object.values(CUES)) {
      const plan = planCue(def, 0);
      const last = plan.chunks.at(-1)!;
      for (const layer of renderChunk(def, last, SR)) {
        const endIndex = Math.floor((plan.end - last.start) * SR);
        const tail = layer.samples.subarray(Math.min(layer.samples.length, endIndex));
        expect(peak(tail), `${def.id} ${layer.layer} past the end`).toBeLessThan(1e-9);
        // And it is much quieter in the closing second than at its loudest.
        const closing = layer.samples.subarray(Math.max(0, endIndex - SR * 0.3), endIndex);
        expect(peak(closing)).toBeLessThan(0.35);
      }
    }
  }, 60_000);

  it('puts sound on the layers each cue defines', () => {
    const layersOf = (id: keyof typeof CUES): string[] => {
      const def = CUES[id];
      const set = new Set<string>();
      for (const ch of planCue(def, 0).chunks) {
        for (const l of renderChunk(def, ch, SR)) set.add(l.layer);
      }
      return [...set].sort();
    };
    expect(layersOf('march')).toEqual(['drums', 'lead']);
    expect(layersOf('choice')).toEqual(['lead', 'pad']);
    expect(layersOf('outcome-grim')).toEqual(['drums', 'lead', 'pad']);
  }, 60_000);
});
