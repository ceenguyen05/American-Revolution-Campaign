import { describe, expect, it } from 'vitest';
import {
  ATTACH_DEFAULTS,
  FramePacer,
  attachScore,
  type AttachTuning,
} from '../../src/gameplay/npc/attach-queue';

const tuning = (over: Partial<AttachTuning> = {}): AttachTuning => ({
  ...ATTACH_DEFAULTS,
  ...over,
});

describe('attach queue scoring (E-11d)', () => {
  it('ranks by distance, and men behind the player as farther', () => {
    // Heading 0 is north (-z): a man at -z is ahead, one at +z is behind.
    expect(attachScore(0, -10, 0, 2.5)).toBeCloseTo(10, 9);
    expect(attachScore(0, 10, 0, 2.5)).toBeCloseTo(25, 9);
    // East (heading pi/2): +x is ahead.
    expect(attachScore(10, 0, Math.PI / 2, 2.5)).toBeCloseTo(10, 9);
    expect(attachScore(-10, 0, Math.PI / 2, 2.5)).toBeCloseTo(25, 9);
    // Beside the player (dot between -0.3 and 0) is not penalised.
    expect(attachScore(10, 0, 0, 2.5)).toBeCloseTo(10, 9);
    // No heading known: distance alone. A man on the player is first.
    expect(attachScore(3, 4, undefined, 2.5)).toBe(5);
    expect(attachScore(0, 0, 1, 2.5)).toBe(0);
  });

  it('a near man behind can still beat a far man ahead (factor 2.5)', () => {
    const behind = attachScore(0, 6, 0, 2.5); // 15
    const ahead = attachScore(0, -20, 0, 2.5); // 20
    expect(behind).toBeLessThan(ahead);
  });
});

describe('attach frame pacer (E-11d)', () => {
  it('gives the play budget on normal frames and the loading budget while draining', () => {
    const p = new FramePacer(tuning({ budgetMs: 3, drainBudgetMs: 12 }));
    expect(p.begin(0, false)).toEqual({ budgetMs: 3, skip: false, frameMs: 0 });
    expect(p.begin(17, false)).toMatchObject({ budgetMs: 3, skip: false, frameMs: 17 });
    expect(p.begin(34, true)).toMatchObject({ budgetMs: 12, skip: false });
  });

  it('skips up to maxSkipFrames long frames in a row, then lets one through', () => {
    const p = new FramePacer(tuning({ hitchMs: 40, maxSkipFrames: 2 }));
    p.begin(0, false);
    expect(p.begin(100, false).skip).toBe(true);
    expect(p.begin(200, false).skip).toBe(true);
    expect(p.begin(300, false).skip).toBe(false);
    expect(p.skippedTotal).toBe(2);
    // The next long frame starts a new run of skips.
    expect(p.begin(400, false).skip).toBe(true);
    // A short frame resets the run.
    expect(p.begin(417, false).skip).toBe(false);
  });

  it('never skips while draining (the long frames are the loading screen)', () => {
    const p = new FramePacer(tuning({ hitchMs: 40 }));
    p.begin(0, true);
    for (let i = 1; i <= 5; i++) expect(p.begin(i * 500, true).skip).toBe(false);
    expect(p.skippedTotal).toBe(0);
  });
});
