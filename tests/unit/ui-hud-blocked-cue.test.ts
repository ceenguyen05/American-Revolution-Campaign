import { afterEach, describe, expect, it } from 'vitest';
import {
  BLOCKED_CUE_GAP_MS,
  BLOCKED_CUE_MS,
  blockedCue,
  CueLimiter,
  type BlockedReason,
} from '../../src/ui/hud/ammo-model';
import { getHudCaptions, registerHud, setHudCaptions } from '../../src/ui/hud/api';
import type { HudCaptions, HudHandle } from '../../src/ui/hud/hud';
import type { LockBlock } from '../../src/gameplay/weapons/player-musket';

// UI-11: the quiet cue for a trigger pull or load press that a mission weapon lock dropped.

describe('blocked-fire cue text', () => {
  it('says why in plain words, one line each', () => {
    expect(blockedCue('fire-lock')).toBe('Hold your fire.');
    expect(blockedCue('reload-lock')).toBe('Not now.');
  });

  it('covers every reason the engine can send', () => {
    // Drift guard: the engine's LockBlock must stay assignable to the UI's reason type.
    const reasons: LockBlock[] = ['fire-lock', 'reload-lock'];
    for (const r of reasons) {
      const reason: BlockedReason = r;
      expect(blockedCue(reason).length).toBeGreaterThan(0);
    }
  });

  it('has no jargon, emoji or tool names', () => {
    for (const r of ['fire-lock', 'reload-lock'] as const) {
      const t = blockedCue(r);
      expect(t).toMatch(/^[A-Za-z .,']+$/);
      expect(t.toLowerCase()).not.toMatch(/lock|blocked|error|ai\b|claude|opengame/);
    }
  });

  it('stays up for less time than the gap, so cues never stack', () => {
    expect(BLOCKED_CUE_MS).toBeLessThan(BLOCKED_CUE_GAP_MS);
  });
});

describe('CueLimiter', () => {
  it('lets the first cue through, then one per 2 s of real time', () => {
    const l = new CueLimiter();
    expect(l.take()).toBe(true);
    expect(l.take()).toBe(false);
    l.tick(1999);
    expect(l.take()).toBe(false);
    l.tick(1);
    expect(l.take()).toBe(true);
    expect(l.take()).toBe(false);
  });

  it('a held trigger (a pull every frame) yields one cue per window', () => {
    const l = new CueLimiter();
    let shown = 0;
    for (let i = 0; i < 60 * 6; i++) {
      l.tick(1000 / 60);
      if (l.take()) shown++;
    }
    // 6 s of pulls: the first at once, then at about 2 s and 4 s.
    expect(shown).toBe(3);
  });

  it('ignores bad or zero time and never banks more than one gap', () => {
    const l = new CueLimiter();
    expect(l.take()).toBe(true);
    l.tick(0);
    l.tick(-50);
    l.tick(Number.NaN);
    expect(l.take()).toBe(false);
    l.tick(60_000);
    expect(l.take()).toBe(true);
    expect(l.take()).toBe(false);
  });
});

describe('HUD caption preferences (Settings size and speed)', () => {
  afterEach(() => {
    registerHud(null);
    setHudCaptions({ scale: 1, speed: 1 });
  });

  function fakeHud(log: HudCaptions[]): HudHandle {
    return { setCaptions: (p: HudCaptions) => log.push(p) } as unknown as HudHandle;
  }

  it('is remembered before the HUD exists and reaches one that is up', () => {
    const log: HudCaptions[] = [];
    setHudCaptions({ scale: 1.3, speed: 0.7 });
    expect(getHudCaptions()).toEqual({ scale: 1.3, speed: 0.7 });
    registerHud(fakeHud(log));
    expect(log).toEqual([]);
    setHudCaptions({ scale: 1, speed: 1 });
    expect(log).toEqual([{ scale: 1, speed: 1 }]);
    setHudCaptions({ scale: 0.85, speed: 1.4 });
    expect(log.at(-1)).toEqual({ scale: 0.85, speed: 1.4 });
  });

  it('returns a copy', () => {
    const c = getHudCaptions();
    c.scale = 9;
    expect(getHudCaptions().scale).toBe(1);
  });
});
