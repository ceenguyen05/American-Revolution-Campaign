import { describe, expect, it } from 'vitest';
import { captionFor, directionOf, SOUND_CAPTIONS } from '../../src/audio/sound-captions';
import { SOUND_IDS } from '../../src/audio/sounds';

const ear = { x: 0, y: 0, z: 0, heading: 0, pitch: 0 };

describe('directionOf', () => {
  it('names the side from the way the player faces (heading 0 = north, -z)', () => {
    expect(directionOf(ear, { x: 0, y: 0, z: -50 })).toBe('ahead');
    expect(directionOf(ear, { x: 50, y: 0, z: 0 })).toBe('right');
    expect(directionOf(ear, { x: -50, y: 0, z: 0 })).toBe('left');
    expect(directionOf(ear, { x: 0, y: 0, z: 50 })).toBe('behind');
  });
  it('turns with the player', () => {
    const east = { ...ear, heading: Math.PI / 2 };
    expect(directionOf(east, { x: 50, y: 0, z: 0 })).toBe('ahead');
    expect(directionOf(east, { x: 0, y: 0, z: -50 })).toBe('left');
  });
  it('says nothing for a sound on top of the player', () => {
    expect(directionOf(ear, { x: 0.2, y: 0, z: 0.2 })).toBeUndefined();
  });
});

describe('captionFor', () => {
  it('only names sounds that exist', () => {
    for (const id of Object.keys(SOUND_CAPTIONS)) expect(SOUND_IDS, id).toContain(id);
  });
  it('captions events, not beds', () => {
    expect(captionFor('snd-volley-regulars')).toBe('Volley');
    expect(captionFor('snd-woods-day')).toBeUndefined();
  });
  it('keeps labels short and plain', () => {
    for (const [id, label] of Object.entries(SOUND_CAPTIONS)) {
      expect(label.length, id).toBeLessThanOrEqual(32);
      expect(label, id).not.toMatch(/[[\]!]/);
    }
  });
});
