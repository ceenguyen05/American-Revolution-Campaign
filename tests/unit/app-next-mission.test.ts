import { describe, expect, it } from 'vitest';
import { nextReleased } from '../../src/app/next-mission';

const m = (id: string, order: number, sex = 'male') => ({ id, order, role: { sex } });

describe('nextReleased', () => {
  const all = [m('m12', 12), m('m10', 10), m('m11', 11)];
  it('picks the nearest later mission with data', () => {
    expect(nextReleased(all, { order: 10 }, {})).toMatchObject({ id: 'm11', needsPick: false });
    expect(nextReleased(all, { order: 11 }, {})).toMatchObject({ id: 'm12' });
  });
  it('is null after the last released mission', () => {
    expect(nextReleased(all, { order: 12 }, {})).toBeNull();
  });
  it('flags a role pick that is still due', () => {
    const c = [m('a', 1), m('b', 2, 'choice')];
    expect(nextReleased(c, { order: 1 }, {})).toEqual({ id: 'b', needsPick: true });
    expect(nextReleased(c, { order: 1 }, { b: 'f' })).toEqual({ id: 'b', needsPick: false });
  });
});
