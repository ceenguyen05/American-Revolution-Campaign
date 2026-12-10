import { describe, expect, it } from 'vitest';
import { CueScheduler } from '../../src/audio/cues';
import { createPositionLookup, zoneCenter } from '../../src/audio/spatial';
import { sampleMission } from './fixtures/sample-mission';
import { stagedMission } from './fixtures/staged-mission';

const STEP = 1 / 60;

function run(s: CueScheduler, seconds: number): void {
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n; i++) s.advance(STEP);
}

describe('CueScheduler', () => {
  it('fires each cue at its time from the cutscene start, in order', () => {
    const fired: Array<[string, number]> = [];
    const s = new CueScheduler((cue, _cut, elapsed) => fired.push([cue.sound, elapsed]));
    s.start('c-intro', [
      { at: 6, sound: 'snd-bell-distant' },
      { at: 2, sound: 'snd-dog-bark' },
    ]);
    run(s, 1.9);
    expect(fired).toEqual([]);
    run(s, 0.2);
    expect(fired.map((f) => f[0])).toEqual(['snd-dog-bark']);
    run(s, 4);
    expect(fired.map((f) => f[0])).toEqual(['snd-dog-bark', 'snd-bell-distant']);
    // Fixed seconds: within one step of the written time.
    expect(Math.abs(fired[1]![1] - 6)).toBeLessThanOrEqual(STEP + 1e-6);
    expect(s.pendingCount).toBe(0);
  });

  it('plays a cue at 0 at once', () => {
    const fired: string[] = [];
    const s = new CueScheduler((c) => fired.push(c.sound));
    s.start('c', [{ at: 0, sound: 'snd-alarm-gun' }]);
    expect(fired).toEqual(['snd-alarm-gun']);
  });

  it('does not care what dt it is stepped with (not scaled by caption speed)', () => {
    const times: number[] = [];
    const coarse = new CueScheduler((_c, _s, e) => times.push(e));
    coarse.start('c', [{ at: 3, sound: 'x' }]);
    for (let i = 0; i < 30; i++) coarse.advance(0.1);
    expect(times).toHaveLength(1);
    expect(Math.abs(times[0]! - 3)).toBeLessThan(0.11);
  });

  it('cancels pending cues when the cutscene ends early', () => {
    const fired: string[] = [];
    const s = new CueScheduler((c) => fired.push(c.sound));
    s.start('c-intro', [
      { at: 1, sound: 'a' },
      { at: 5, sound: 'b' },
      { at: 8, sound: 'c' },
    ]);
    run(s, 2);
    expect(s.cancel('c-intro')).toBe(2);
    run(s, 10);
    expect(fired).toEqual(['a']);
    expect(s.pendingCount).toBe(0);
  });

  it('only cancels the named cutscene', () => {
    const fired: string[] = [];
    const s = new CueScheduler((c) => fired.push(c.sound));
    s.start('one', [{ at: 2, sound: 'a' }]);
    s.start('two', [{ at: 2, sound: 'b' }]);
    s.cancel('one');
    run(s, 3);
    expect(fired).toEqual(['b']);
  });

  it('cancelAll drops everything (mission disposed)', () => {
    const fired: string[] = [];
    const s = new CueScheduler((c) => fired.push(c.sound));
    s.start('one', [{ at: 2, sound: 'a' }]);
    s.start('two', [{ at: 3, sound: 'b' }]);
    expect(s.cancelAll()).toBe(2);
    run(s, 5);
    expect(fired).toEqual([]);
  });

  it('can skip the step that starts a cutscene to line up with a host hold', () => {
    const times: number[] = [];
    const s = new CueScheduler((_c, _s, e) => times.push(e), { skipFirstAdvance: true });
    s.start('c', [{ at: 1, sound: 'a' }]);
    for (let i = 0; i < 60; i++) s.advance(STEP);
    expect(times).toEqual([]);
    s.advance(STEP);
    expect(times).toHaveLength(1);
  });

  it('ignores cutscenes without cues', () => {
    const s = new CueScheduler(() => {});
    s.start('c', undefined);
    s.start('c', []);
    expect(s.pendingCount).toBe(0);
  });
});

describe('position lookup', () => {
  it('resolves zone centres, marker zones and fixed marker positions', () => {
    const def = sampleMission();
    def.map.markers.push({ id: 'm-fixed', label: 'Fixed', at: { x: 1, y: 2, z: 3 } });
    const look = createPositionLookup(def);
    expect(look.resolve('z-road')).toEqual({ x: 100, y: 0, z: -300 });
    expect(look.resolve('m-road')).toEqual({ x: 100, y: 0, z: -300 });
    expect(look.resolve('m-fixed')).toEqual({ x: 1, y: 2, z: 3 });
    expect(look.resolve('nope')).toBeNull();
  });

  it('takes the polygon centre as the mean of its points', () => {
    const c = zoneCenter({
      id: 'z',
      shape: 'polygon',
      points: [
        { x: 0, z: 0 },
        { x: 10, z: 0 },
        { x: 10, z: 10 },
        { x: 0, z: 10 },
      ],
    });
    expect(c).toEqual({ x: 5, y: 0, z: 5 });
  });

  it('looks in the current stage first, then the first stage', () => {
    const def = stagedMission();
    const stage = def.stages![0]!;
    const first = def.map.zones[0]!;
    const look = createPositionLookup(def, () => stage.id);
    expect(look.resolve(first.id, 'start')).not.toBeNull();
    const stageZone = stage.map.zones[0];
    if (stageZone) expect(look.resolve(stageZone.id)).not.toBeNull();
    expect(look.resolve(first.id)).not.toBeNull();
  });
});
