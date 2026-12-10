import { describe, expect, it } from 'vitest';
import { M11 } from '../../src/missions/data';
import { makeResolver, poseAt, resolveShots, totalSeconds } from '../../src/level/cutscene-camera';

const flat = (): number => 10;

describe('cutscene camera', () => {
  const resolve = makeResolver(M11, flat);
  const intro = M11.cutscenes.find((c) => c.id === 'c-intro')!;
  const shots = resolveShots(intro, resolve);

  it('resolves every shot of the M11 intro and keeps its authored length', () => {
    expect(shots.length).toBe(intro.shots.length);
    expect(totalSeconds(shots)).toBe(intro.shots.reduce((s, x) => s + x.seconds, 0));
  });

  it('reads a vector y as metres above the ground and a marker as its centre', () => {
    expect(shots[0]!.from).toEqual({ x: 200, y: 40, z: 80 });
    // Shot 2 looks at the m-tavern marker, which sits at the z-tavern-yard zone (145, -62).
    expect(shots[1]!.look.x).toBe(145);
    expect(shots[1]!.look.z).toBe(-62);
  });

  it('moves along a shot with an eased path and ends the list with null', () => {
    const first = shots[0]!;
    const start = poseAt(shots, 0)!;
    expect([start.x, start.y, start.z]).toEqual([first.from.x, first.from.y, first.from.z]);
    const mid = poseAt(shots, first.seconds / 2)!;
    expect(mid.x).toBeCloseTo((first.from.x + first.to.x) / 2, 5);
    // Shot 2 is a fixed shot: the same place all through it.
    const a = poseAt(shots, first.seconds + 1)!;
    const b = poseAt(shots, first.seconds + 5)!;
    expect([a.x, a.z]).toEqual([b.x, b.z]);
    expect(poseAt(shots, totalSeconds(shots) + 0.01)).toBeNull();
  });

  it('skips a shot whose marker does not resolve', () => {
    const odd = resolveShots(
      { ...intro, shots: [{ from: 'm-nowhere', lookAt: 'm-tavern', seconds: 3 }] },
      resolve,
    );
    expect(odd).toEqual([]);
  });
});
