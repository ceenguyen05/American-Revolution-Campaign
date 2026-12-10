import { describe, expect, it } from 'vitest';
import {
  glowAt,
  pitchForHorizon,
  shipOffsetX,
  shipPose,
  TITLE_SHIP,
} from '../../src/level/title-ship';

describe('title ship', () => {
  it('rides a small swell that stays within a metre and a degree or two', () => {
    for (let t = 0; t < 200; t += 0.7) {
      const p = shipPose(t);
      expect(Math.abs(p.y)).toBeLessThan(0.35);
      expect(Math.abs(p.roll)).toBeLessThan(0.02);
      expect(Math.abs(p.pitch)).toBeLessThan(0.01);
      expect(Math.abs(p.yaw)).toBeLessThan(0.04);
    }
  });

  it('holds still for a calm sea', () => {
    expect(shipPose(12.3, true)).toEqual({ y: 0, roll: 0, pitch: 0, yaw: 0 });
  });

  it('flickers the lanterns around 1 without going dark', () => {
    for (let i = 0; i < 6; i++) {
      for (let t = 0; t < 30; t += 0.3) {
        const g = glowAt(i, t);
        expect(g).toBeGreaterThan(0.8);
        expect(g).toBeLessThan(1.2);
      }
    }
  });

  it('puts the horizon at 0.58 down the screen by looking slightly up', () => {
    const pitch = pitchForHorizon(TITLE_SHIP.horizon, TITLE_SHIP.fov);
    expect(pitch).toBeGreaterThan(0);
    expect(pitch).toBeLessThan(0.1);
    expect(pitchForHorizon(0.5, TITLE_SHIP.fov)).toBeCloseTo(0, 6);
  });

  it('keeps the ship right of centre, further out on a wider view', () => {
    expect(shipOffsetX(0.5, 16 / 9)).toBeCloseTo(0, 6);
    const a = shipOffsetX(TITLE_SHIP.screenX, 16 / 9);
    expect(a).toBeGreaterThan(0);
    expect(shipOffsetX(TITLE_SHIP.screenX, 21 / 9)).toBeGreaterThan(a);
  });
});
