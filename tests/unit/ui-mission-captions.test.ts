import { describe, expect, it } from 'vitest';
import { captionDurationMs } from '../../src/missions/captions';
import type { CaptionLine } from '../../src/missions/schema';
import {
  CaptionDirector,
  captionNotes,
  MAX_ACTIVE_DIALOGUES,
  prettifyId,
  speakerLabel,
} from '../../src/ui/mission/caption-model';

const line = (text: string, extra: Partial<CaptionLine> = {}): CaptionLine => ({
  speaker: 'friend',
  text,
  ...extra,
});
const fixed = (ms: number, extra: Partial<CaptionLine> = {}): CaptionLine =>
  line('x', { durationMs: ms, ...extra });

describe('CaptionDirector timing', () => {
  it('shows each line for captionDurationMs and resolves after the last', () => {
    const a = line('The signal is lit. Ride now.');
    const b = line('I am going.');
    const d = new CaptionDirector();
    let done = 0;
    d.start([a, b], () => done++);
    expect(d.snapshot()[0]?.index).toBe(0);
    d.tick(captionDurationMs(a) - 1);
    expect(d.snapshot()[0]?.index).toBe(0);
    d.tick(1);
    expect(d.snapshot()[0]?.index).toBe(1);
    expect(done).toBe(0);
    d.tick(captionDurationMs(b) - 1);
    expect(done).toBe(0);
    d.tick(1);
    expect(done).toBe(1);
    expect(d.busy).toBe(false);
    expect(d.snapshot()).toEqual([]);
  });

  it('honours an authored durationMs and the speed multiplier', () => {
    const d = new CaptionDirector();
    d.speed = 0.5;
    let done = false;
    d.start([line('Short.')], () => (done = true));
    d.tick(captionDurationMs(line('Short.')) * 2 - 1);
    expect(done).toBe(false);
    d.tick(1);
    expect(done).toBe(true);

    const e = new CaptionDirector();
    let fixedDone = false;
    e.start([fixed(2500)], () => (fixedDone = true));
    e.tick(2499);
    expect(fixedDone).toBe(false);
    e.tick(1);
    expect(fixedDone).toBe(true);
  });

  it('a long frame skips through several lines and resolves once', () => {
    const d = new CaptionDirector();
    let done = 0;
    d.start([fixed(100), fixed(100), fixed(100)], () => done++);
    d.tick(10_000);
    expect(done).toBe(1);
  });

  it('an empty dialogue resolves at once', () => {
    const d = new CaptionDirector();
    let done = false;
    d.start([], () => (done = true));
    expect(done).toBe(true);
    expect(d.busy).toBe(false);
  });

  it('ignores zero and negative steps', () => {
    const d = new CaptionDirector();
    d.start([fixed(100)], () => undefined);
    d.tick(0);
    d.tick(-50);
    expect(d.snapshot()[0]?.progress).toBe(0);
  });
});

describe('CaptionDirector stacking (ADR 0012 S-51)', () => {
  it('shows two dialogues at once, older first', () => {
    const d = new CaptionDirector();
    const first = d.start([fixed(5000)], () => undefined);
    const second = d.start([fixed(5000)], () => undefined);
    const snap = d.snapshot();
    expect(snap.map((s) => s.id)).toEqual([first, second]);
    expect(snap.length).toBe(MAX_ACTIVE_DIALOGUES);
  });

  it('each dialogue resolves when its own last line ends, and the older may end first', () => {
    const d = new CaptionDirector();
    const order: string[] = [];
    d.start([fixed(3000)], () => order.push('hold'));
    d.tick(1000);
    d.start([fixed(1000), fixed(1000)], () => order.push('shot'));
    d.tick(2000); // hold ends at 3000, shot is at 2000 of 2000 line time? it has had 2000
    expect(order).toEqual(['hold', 'shot']);
  });

  it('a third dialogue waits for a slot and starts from its first line', () => {
    const d = new CaptionDirector();
    const done: number[] = [];
    d.start([fixed(1000)], () => done.push(1));
    d.start([fixed(3000)], () => done.push(2));
    const third = d.start([fixed(1000)], () => done.push(3));
    expect(d.snapshot().some((s) => s.id === third)).toBe(false);
    d.tick(1000);
    expect(done).toEqual([1]);
    const snap = d.snapshot();
    expect(snap.some((s) => s.id === third && s.index === 0 && s.progress === 0)).toBe(true);
    // The two on screen: the older (2) above, the promoted one (3) below.
    expect(snap.map((s) => s.id)[1]).toBe(third);
    d.tick(1000);
    expect(done).toEqual([1, 3]);
    d.tick(1000);
    expect(done).toEqual([1, 3, 2]);
  });

  it('clear finishes every dialogue so no promise hangs', () => {
    const d = new CaptionDirector();
    let n = 0;
    d.start([fixed(9000)], () => n++);
    d.start([fixed(9000)], () => n++);
    d.start([fixed(9000)], () => n++);
    d.clear();
    expect(n).toBe(3);
    expect(d.busy).toBe(false);
  });
});

describe('caption labels', () => {
  it('lists delivery then tone, nothing for plain speech', () => {
    expect(captionNotes(line('Hi.'))).toEqual([]);
    expect(captionNotes(line('Hi.', { tone: 'neutral', delivery: 'normal' }))).toEqual([]);
    expect(captionNotes(line('Hi.', { delivery: 'whisper', tone: 'determined' }))).toEqual([
      'whispering',
      'firmly',
    ]);
    expect(captionNotes(line('Hi.', { delivery: 'shout' }))).toEqual(['shouting']);
    expect(captionNotes(line('Hi.', { tone: 'pain' }))).toEqual(['in pain']);
  });

  it('names speakers', () => {
    expect(speakerLabel('narrator')).toBe('');
    expect(speakerLabel('player')).toBe('You');
    expect(speakerLabel('player', { player: 'Rider' })).toBe('Rider');
    expect(speakerLabel('revere', { names: { revere: 'Paul Revere' } })).toBe('Paul Revere');
    expect(speakerLabel('rower-2')).toBe('Rower 2');
    expect(prettifyId('old_north-church')).toBe('Old North Church');
  });
});
