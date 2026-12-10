import { describe, expect, it, vi } from 'vitest';
import { AudioBackend, forwardOf } from '../../src/audio/backend';
import { FakeAudioContext, runningContext } from './fixtures/fake-audio';

function make(
  ctx: FakeAudioContext | null,
  extra: Partial<ConstructorParameters<typeof AudioBackend>[0]> = {},
): AudioBackend {
  return new AudioBackend({ createContext: () => ctx, ...extra });
}

describe('AudioBackend context and buses', () => {
  it('creates nothing until unlocked, then resumes the context once', () => {
    const ctx = new FakeAudioContext();
    const b = make(ctx);
    expect(b.state).toBe('idle');
    expect(ctx.gains).toHaveLength(0);
    expect(b.unlock()).toBe(true);
    expect(b.state).toBe('running');
    expect(ctx.resumes).toBe(1);
    b.unlock();
    expect(ctx.resumes).toBe(1);
    // master + music + sfx + ambient
    expect(ctx.gains).toHaveLength(4);
  });

  it('unlocks on the first gesture and stops listening afterwards', () => {
    const ctx = new FakeAudioContext();
    const b = make(ctx);
    const target = new EventTarget();
    b.unlockOnGesture(target);
    target.dispatchEvent(new Event('pointerdown'));
    expect(b.state).toBe('running');
    target.dispatchEvent(new Event('keydown'));
    expect(ctx.resumes).toBe(1);
  });

  it('reports unavailable when the browser has no Web Audio', () => {
    const b = make(null);
    expect(b.unlock()).toBe(false);
    expect(b.state).toBe('unavailable');
    expect(b.play('snd-door-knock')).toBe(false);
  });

  it('sets bus levels and mutes, clamped to 0..1', () => {
    const ctx = runningContext();
    const b = make(ctx);
    b.unlock();
    const [master, music, sfx] = ctx.gains;
    b.setBusGain('sfx', 0.4);
    expect(sfx!.gain.value).toBeCloseTo(0.4);
    b.setBusGain('music', 7);
    expect(music!.gain.value).toBe(1);
    b.setMuted('master', true);
    expect(master!.gain.value).toBe(0);
    b.setMuted('master', false);
    expect(master!.gain.value).toBe(1);
    expect(b.getBusGain('sfx')).toBeCloseTo(0.4);
  });

  it('applies levels set before the first gesture', () => {
    const ctx = new FakeAudioContext();
    const b = make(ctx);
    b.setBusGain('ambient', 0.25);
    b.setMuted('music', true);
    b.unlock();
    expect(ctx.gains[3]!.gain.value).toBeCloseTo(0.25);
    expect(ctx.gains[1]!.gain.value).toBe(0);
  });
});

describe('AudioBackend playing', () => {
  it('records but does not play before the context runs', () => {
    const b = make(new FakeAudioContext());
    expect(b.play('snd-bell-distant')).toBe(false);
    expect(b.requests()[0]).toMatchObject({ sound: 'snd-bell-distant', result: 'blocked' });
  });

  it('plays a plain sound on its bus without a panner', () => {
    const ctx = runningContext();
    const b = make(ctx);
    b.unlock();
    expect(b.play('snd-door-knock')).toBe(true);
    expect(ctx.sources).toHaveLength(1);
    expect(ctx.sources[0]!.started).toBe(true);
    expect(ctx.panners).toHaveLength(0);
    expect(b.activeVoices).toBe(1);
    ctx.sources[0]!.end();
    expect(b.activeVoices).toBe(0);
  });

  it('renders each sound once and reuses the buffer', () => {
    const ctx = runningContext();
    const b = make(ctx);
    b.unlock();
    b.play('snd-door-knock');
    b.play('snd-door-knock');
    expect(ctx.buffersMade).toBe(1);
    b.preload(['snd-dog-bark', 'snd-door-knock']);
    expect(ctx.buffersMade).toBe(2);
  });

  it('uses a panner with the inverse distance model when a position is given', () => {
    const ctx = runningContext();
    const b = make(ctx);
    b.unlock();
    b.play('snd-bell-distant', { position: { x: 10, y: 2, z: -30 }, at: 'm-church' });
    const p = ctx.panners[0]!;
    expect(p.distanceModel).toBe('inverse');
    expect(p.panningModel).toBe('HRTF');
    expect([p.positionX.value, p.positionY.value, p.positionZ.value]).toEqual([10, 2, -30]);
    expect(p.refDistance).toBeGreaterThan(1);
    expect(b.requests()[0]).toMatchObject({ positional: true, at: 'm-church' });
  });

  it('turns HRTF off on the Low preset', () => {
    const ctx = runningContext();
    const b = make(ctx, { lowQuality: true });
    b.unlock();
    b.play('snd-bell-distant', { position: { x: 0, y: 0, z: 0 } });
    expect(ctx.panners[0]!.panningModel).toBe('equalpower');
  });

  it('warns once for an unknown id and plays nothing', () => {
    const ctx = runningContext();
    const missing = vi.fn();
    const b = make(ctx, { onMissing: missing });
    b.unlock();
    expect(b.play('snd-not-a-sound')).toBe(false);
    expect(b.play('snd-not-a-sound')).toBe(false);
    expect(missing).toHaveBeenCalledTimes(1);
    expect(ctx.sources).toHaveLength(0);
    expect(b.counts.missing).toBe(2);
  });

  it('skips a muted bus but still records the request', () => {
    const ctx = runningContext();
    const b = make(ctx);
    b.unlock();
    b.setMuted('sfx', true);
    expect(b.play('snd-door-knock')).toBe(false);
    expect(b.requests()[0]!.result).toBe('muted');
    expect(ctx.sources).toHaveLength(0);
  });

  it('keeps the last 10 sounds for the panel', () => {
    const ctx = runningContext();
    const b = make(ctx);
    b.unlock();
    for (let i = 0; i < 14; i++) b.play(i % 2 ? 'snd-door-knock' : 'snd-dog-bark');
    expect(b.recent()).toHaveLength(10);
  });
});

describe('AudioBackend voice pool', () => {
  it('never exceeds the cap and steals the oldest voice first', () => {
    const ctx = runningContext();
    const b = make(ctx, { maxVoices: 3 });
    b.unlock();
    for (const id of ['snd-door-knock', 'snd-dog-bark', 'snd-lantern-clink', 'snd-brook']) {
      b.play(id);
      expect(b.activeVoices).toBeLessThanOrEqual(3);
    }
    expect(b.activeVoices).toBe(3);
    expect(b.counts.stolen).toBe(1);
    expect(b.activeSounds()).toEqual(['snd-dog-bark', 'snd-lantern-clink', 'snd-brook']);
    expect(ctx.sources[0]!.stopped).toBe(true);
    // A stolen voice's late `ended` must not free a slot that belongs to someone else.
    ctx.sources[0]!.onended?.();
    expect(b.activeVoices).toBe(3);
  });

  it('frees a slot when a voice ends on its own', () => {
    const ctx = runningContext();
    const b = make(ctx, { maxVoices: 2 });
    b.unlock();
    b.play('snd-door-knock');
    b.play('snd-dog-bark');
    ctx.sources[0]!.end();
    b.play('snd-brook');
    expect(b.counts.stolen).toBe(0);
    expect(b.activeSounds()).toEqual(['snd-dog-bark', 'snd-brook']);
  });

  it('stopAll and dispose release everything', () => {
    const ctx = runningContext();
    const b = make(ctx);
    b.unlock();
    b.play('snd-door-knock');
    b.play('snd-dog-bark');
    b.stopAll();
    expect(b.activeVoices).toBe(0);
    b.play('snd-door-knock');
    b.dispose();
    expect(ctx.closed).toBe(true);
    expect(b.activeVoices).toBe(0);
  });
});

describe('listener', () => {
  it('points the listener along the camera heading (0 = north = -z, clockwise)', () => {
    const north = forwardOf(0, 0);
    expect([north.x, north.y, north.z].map((v) => Math.round(v * 1000) / 1000)).toEqual([0, 0, -1]);
    const east = forwardOf(Math.PI / 2, 0);
    expect(Math.round(east.x * 1000) / 1000).toBe(1);
    const up = forwardOf(0, Math.PI / 2);
    expect(Math.round(up.y * 1000) / 1000).toBe(1);
  });

  it('writes position and forward to the context and skips unchanged poses', () => {
    const ctx = runningContext();
    const b = make(ctx);
    b.unlock();
    b.setListener({ x: 5, y: 1.7, z: -8, heading: Math.PI / 2, pitch: 0 });
    expect(ctx.listener.positionX.value).toBe(5);
    expect(ctx.listener.positionZ.value).toBe(-8);
    expect(ctx.listener.forwardX.value).toBeCloseTo(1);
    ctx.listener.positionX.value = 99;
    b.setListener({ x: 5, y: 1.7, z: -8, heading: Math.PI / 2, pitch: 0 });
    expect(ctx.listener.positionX.value).toBe(99);
  });
});
