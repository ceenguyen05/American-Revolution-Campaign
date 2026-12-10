import { describe, expect, it } from 'vitest';
import {
  CUES,
  TUNES,
  barSeconds,
  barsPerChunk,
  beatSeconds,
  buildEvents,
  cueSeconds,
  eventTimes,
  getCue,
  planCue,
} from '../../src/audio/music/score';
import { CUE_IDS, isCueId } from '../../src/audio/music/types';

describe('music score data', () => {
  it('defines every cue id and nothing else', () => {
    expect(Object.keys(CUES).sort()).toEqual([...CUE_IDS].sort());
    for (const id of CUE_IDS) expect(getCue(id)?.id).toBe(id);
    expect(isCueId('title')).toBe(true);
    expect(isCueId('score')).toBe(false);
  });

  it('has the cues the game needs', () => {
    for (const id of [
      'title',
      'march',
      'muster',
      'choice',
      'outcome-good',
      'outcome-grim',
      'history-note',
    ]) {
      expect(isCueId(id)).toBe(true);
    }
  });

  it('every lead tune exists, uses fife range notes and whole bars', () => {
    for (const cue of Object.values(CUES)) {
      if (!cue.lead) continue;
      const tune = TUNES[cue.lead.tune];
      expect(tune, `${cue.id} tune`).toBeDefined();
      const beats = tune!.notes.reduce((s, [, b]) => s + b, 0);
      expect(beats % cue.beatsPerBar, `${tune!.id} fills whole bars`).toBe(0);
      for (const [midi] of tune!.notes) {
        if (midi > 0) expect(midi).toBeGreaterThanOrEqual(62);
        expect(midi).toBeLessThanOrEqual(90);
      }
    }
  });

  it('no cue is a continuous score: each is finite and under a minute and a half', () => {
    for (const cue of Object.values(CUES)) {
      expect(cue.bars).toBeGreaterThan(0);
      expect(cueSeconds(cue)).toBeLessThan(90);
      expect(cue.fadeOutSec).toBeGreaterThan(0);
      expect(cue.fadeOutSec).toBeLessThan(cueSeconds(cue));
    }
    // Marches loop a set number of bars, then fade.
    expect(CUES.march.bars).toBe(16);
    expect(cueSeconds(CUES.march)).toBeLessThan(20);
  });
});

describe('cue planning', () => {
  it('gives the same note times for the same start, shifted by the start', () => {
    const a = eventTimes(planCue(CUES.march, 10));
    const b = eventTimes(planCue(CUES.march, 10));
    const c = eventTimes(planCue(CUES.march, 12.5));
    expect(a).toEqual(b);
    expect(c.map((t) => +(t - 2.5).toFixed(9))).toEqual(a.map((t) => +t.toFixed(9)));
  });

  it('places the march fife notes on the eighth-note grid from the start', () => {
    const def = CUES.march;
    const beat = beatSeconds(def);
    const lead = buildEvents(def).filter((e) => e.layer === 'lead');
    expect(lead).toHaveLength(56); // 28 notes, twice
    expect(lead[0]).toMatchObject({ time: 0, midi: 74 });
    expect(lead[1]!.time).toBeCloseTo(0.5 * beat, 9);
    expect(lead[2]!.time).toBeCloseTo(1 * beat, 9);
    // The second pass of the tune starts at bar 8.
    expect(lead[28]!.time).toBeCloseTo(8 * barSeconds(def), 9);
    expect(lead[28]!.midi).toBe(74);
    const last = lead.at(-1)!;
    expect(last.time + last.dur).toBeLessThanOrEqual(cueSeconds(def) + 1e-9);
  });

  it('puts the side drum on the beat with a flam on one and a roll to close', () => {
    const def = CUES.march;
    const beat = beatSeconds(def);
    const drums = buildEvents(def).filter((e) => e.layer === 'drums');
    const first = drums.filter((e) => e.time === 0);
    expect(first.map((e) => (e.layer === 'drums' ? e.kind : ''))).toEqual(['snare', 'bass']);
    expect(first[0]).toMatchObject({ flam: true });
    const rolls = drums.filter((e) => e.layer === 'drums' && e.kind === 'roll');
    expect(rolls.map((e) => e.time)).toEqual([
      expect.closeTo(7 * 2 * beat + beat, 9),
      expect.closeTo(15 * 2 * beat + beat, 9),
    ]);
  });

  it('muster opens with a two-bar roll, three accents, then the call enters at bar 3', () => {
    const def = CUES.muster;
    const bar = barSeconds(def);
    const events = buildEvents(def);
    const rolls = events.filter((e) => e.layer === 'drums' && e.kind === 'roll');
    expect(rolls.map((e) => e.time)).toEqual([0, bar]);
    const accents = events.filter(
      (e) => e.layer === 'drums' && e.kind === 'snare' && e.time >= 2 * bar && e.time < 3 * bar,
    );
    expect(accents).toHaveLength(3);
    const lead = events.filter((e) => e.layer === 'lead');
    expect(lead[0]!.time).toBeCloseTo(3 * bar, 9);
  });

  it('splits a cue into chunks that tile it exactly', () => {
    for (const def of Object.values(CUES)) {
      const plan = planCue(def, 3);
      expect(plan.end).toBeCloseTo(3 + cueSeconds(def), 9);
      let bars = 0;
      let prevEnd = 3;
      for (const ch of plan.chunks) {
        expect(ch.start).toBeCloseTo(prevEnd, 9);
        prevEnd = ch.end;
        bars += ch.bars;
        expect(ch.bars).toBeLessThanOrEqual(barsPerChunk(def));
      }
      expect(bars).toBe(def.bars);
      expect(prevEnd).toBeCloseTo(plan.end, 9);
      // Every event lands in exactly one chunk.
      const inChunks = plan.chunks.reduce((n, c) => n + c.events.length, 0);
      expect(inChunks).toBe(buildEvents(def).length);
    }
  });

  it('keeps chunks to about two seconds', () => {
    for (const def of Object.values(CUES)) {
      const plan = planCue(def, 0);
      for (const ch of plan.chunks) expect(ch.relEnd - ch.relStart).toBeLessThan(6);
    }
  });

  it('pad chords change on the bar and cycle', () => {
    const def = CUES.title;
    const pad = buildEvents(def).filter((e) => e.layer === 'pad');
    expect(pad).toHaveLength(def.bars);
    expect(pad[0]!.time).toBe(0);
    expect(pad[1]!.time).toBeCloseTo(barSeconds(def), 9);
    expect(pad[8]).toMatchObject({ notes: (pad[0] as { notes: readonly number[] }).notes });
  });
});
