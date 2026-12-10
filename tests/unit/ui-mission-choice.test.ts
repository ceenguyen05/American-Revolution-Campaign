import { describe, expect, it } from 'vitest';
import type { ChoiceNodeDef } from '../../src/missions/schema';
import {
  ChoiceController,
  choiceIndexForKey,
  choiceToneTag,
  URGENT_FRACTION,
} from '../../src/ui/mission/choice-model';

function node(n = 3): ChoiceNodeDef {
  const tones = ['heroic', 'neutral', 'dark', 'neutral'] as const;
  return {
    id: 'ch-test',
    prompt: 'A patrol blocks the road.',
    options: Array.from({ length: n }, (_, i) => ({
      id: `o${i + 1}`,
      label: `Option ${i + 1}`,
      tone: tones[i] as 'heroic' | 'neutral' | 'dark',
      gradeWeight: 0,
      summary: 's',
      do: [],
    })),
    hesitate: { summary: 'h', gradeWeight: -0.5, do: [] },
  };
}

describe('ChoiceController', () => {
  it('counts down in real time and hesitates (null) at zero', () => {
    const got: Array<string | null> = [];
    const c = new ChoiceController(node(), 10, (r) => got.push(r));
    expect(c.secondsLeft).toBe(10);
    expect(c.fraction).toBe(1);
    c.tick(2500);
    expect(c.secondsLeft).toBe(8);
    expect(c.fraction).toBeCloseTo(0.75);
    c.tick(7499);
    expect(got).toEqual([]);
    expect(c.urgent).toBe(true);
    c.tick(1);
    expect(got).toEqual([null]);
    expect(c.resolved).toBe(true);
    expect(c.secondsLeft).toBe(0);
  });

  it('turns urgent at the threshold', () => {
    const c = new ChoiceController(node(), 8, () => undefined);
    c.tick(8000 * (1 - URGENT_FRACTION) - 1);
    expect(c.urgent).toBe(false);
    c.tick(1);
    expect(c.urgent).toBe(true);
  });

  it('has no timer when timerSeconds is null or not positive', () => {
    for (const t of [null, 0, -3, Number.NaN]) {
      const got: Array<string | null> = [];
      const c = new ChoiceController(node(), t, (r) => got.push(r));
      expect(c.totalMs).toBeNull();
      expect(c.secondsLeft).toBeNull();
      expect(c.fraction).toBeNull();
      c.tick(1_000_000);
      expect(got).toEqual([]);
      expect(c.resolved).toBe(false);
    }
  });

  it('resolves once: a pick ends the timer and later input is ignored', () => {
    const got: Array<string | null> = [];
    const c = new ChoiceController(node(), 5, (r) => got.push(r));
    expect(c.pickIndex(1)).toBe(true);
    expect(c.pickIndex(0)).toBe(false);
    expect(c.pickId('o3')).toBe(false);
    c.tick(60_000);
    expect(got).toEqual(['o2']);
  });

  it('picks by id, null hesitates, unknown ids are refused', () => {
    const got: Array<string | null> = [];
    const c = new ChoiceController(node(), null, (r) => got.push(r));
    expect(c.pickId('nope')).toBe(false);
    expect(c.resolved).toBe(false);
    expect(c.pickId(null)).toBe(true);
    expect(got).toEqual([null]);
  });

  it('close dismisses without a result', () => {
    const got: Array<string | null> = [];
    const c = new ChoiceController(node(), 1, (r) => got.push(r));
    c.close();
    c.tick(5000);
    expect(c.pickIndex(0)).toBe(false);
    expect(got).toEqual([]);
  });

  it('only the first four options have keys', () => {
    const c = new ChoiceController(node(4), null, () => undefined);
    expect(c.pickIndex(4)).toBe(false);
    expect(c.pickIndex(3)).toBe(true);
  });

  it('keeps the node text and option fields for the card', () => {
    const n = node(2);
    n.speaker = 'revere';
    (n.options[0] as { detail?: string }).detail = 'It costs time.';
    const c = new ChoiceController(n, null, () => undefined);
    expect(c.prompt).toBe('A patrol blocks the road.');
    expect(c.speaker).toBe('revere');
    expect(c.options[0]).toMatchObject({ index: 0, id: 'o1', detail: 'It costs time.' });
    expect(c.options[1]?.detail).toBeUndefined();
  });
});

describe('choiceIndexForKey', () => {
  it('maps digit row, keypad and plain keys within the option count', () => {
    expect(choiceIndexForKey({ code: 'Digit1' }, 3)).toBe(0);
    expect(choiceIndexForKey({ code: 'Numpad3' }, 3)).toBe(2);
    expect(choiceIndexForKey({ key: '2' }, 3)).toBe(1);
    expect(choiceIndexForKey({ code: 'Digit4' }, 3)).toBeNull();
    expect(choiceIndexForKey({ code: 'Digit5' }, 9)).toBeNull();
    expect(choiceIndexForKey({ code: 'Digit0' }, 4)).toBeNull();
    expect(choiceIndexForKey({ code: 'KeyW', key: 'w' }, 4)).toBeNull();
    expect(choiceIndexForKey({}, 4)).toBeNull();
  });

  it('tags tones with plain words', () => {
    expect(choiceToneTag('heroic')).toBe('Bold');
    expect(choiceToneTag('neutral')).toBe('Measured');
    expect(choiceToneTag('dark')).toBe('Ruthless');
  });
});
