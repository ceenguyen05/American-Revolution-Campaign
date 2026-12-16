/**
 * E-25: the LOD swap counter in the animation system (the number behind the decision on a
 * cross-fade between crowd LODs): a man walking out past the LOD distances swaps once per
 * boundary, one standing still never does, and the per-second peak is tracked.
 */
import { describe, expect, it } from 'vitest';
import { PerspectiveCamera } from 'three/webgpu';
import { PRESETS } from '../../src/core/presets';
import {
  AnimSystem,
  LOD_HYSTERESIS,
  lodSettingsFor,
  pickLod,
} from '../../src/render/anim/anim-system';
import type { AnimatedCharacter } from '../../src/render/anim/character';

function fakeEngine() {
  return { loop: { totalSteps: 0 } } as never;
}

function fakeMan() {
  const ch = {
    lod: -1,
    lodFloor: 0,
    shadowAllowed: true,
    parts: [],
    root: { visible: true, position: { set: () => undefined } },
    footIk: null,
    footIkEnabled: false,
    animTime: 1,
    seat: null,
    setLod(l: number) {
      ch.lod = l;
    },
    poseHeld: false,
    setPoseHeld(h: boolean) {
      ch.poseHeld = h;
    },
    update: () => undefined,
  };
  return ch as unknown as AnimatedCharacter & { lod: number };
}

describe('AnimSystem LOD swaps', () => {
  const camera = new PerspectiveCamera(70, 16 / 9, 0.1, 500);
  camera.position.set(0, 1.7, 0);
  camera.lookAt(0, 1.7, -1);

  it('counts a swap per LOD boundary crossed, not the first assignment, and not a still man', () => {
    const sys = new AnimSystem(fakeEngine(), camera, PRESETS.low);
    const [d1, d2, d3] = lodSettingsFor(PRESETS.low).lodDistances;
    const man = fakeMan();
    let z = -(d1 - 2);
    sys.add(man, () => ({ x: 0, y: 0, z, heading: 0 }) as never);
    sys.update(1 / 60); // first assignment: not a swap
    expect(man.lod).toBe(1);
    expect(sys.lodSwaps).toBe(0);
    sys.update(1 / 60);
    expect(sys.lodSwaps).toBe(0);
    for (const dist of [d1, d2, d3].map((d) => d * (1 + LOD_HYSTERESIS) + 1)) {
      z = -dist;
      sys.update(1 / 60);
    }
    expect(man.lod).toBe(3);
    expect(sys.lodSwaps).toBe(2); // 1 to 2, 2 to 3; past the last distance stays at 3
    expect(sys.swapsPerSecondPeak).toBe(2);
  });

  it('a floor raised by the crowd governor is a swap too', () => {
    const sys = new AnimSystem(fakeEngine(), camera, PRESETS.low);
    const man = fakeMan();
    sys.add(man, () => ({ x: 0, y: 0, z: -3, heading: 0 }) as never);
    sys.update(1 / 60);
    man.lodFloor = 3;
    sys.update(1 / 60);
    expect(sys.lodSwaps).toBe(1);
  });
});

describe('pickLod hysteresis (E-26)', () => {
  const d: [number, number, number] = [6, 22, 40];
  it('matches the raw boundaries when no LOD is held', () => {
    expect([5, 7, 21, 23, 60].map((x) => pickLod(x, -1, d))).toEqual([1, 2, 2, 3, 3]);
  });
  it('goes coarser only after clearing the boundary by the hysteresis, finer at the boundary', () => {
    expect(pickLod(23, 2, d)).toBe(2); // past 22, inside 22 * 1.1
    expect(pickLod(22 * (1 + LOD_HYSTERESIS) + 0.1, 2, d)).toBe(3);
    expect(pickLod(21.9, 3, d)).toBe(2);
    expect(pickLod(6.3, 1, d)).toBe(1);
    expect(pickLod(5.9, 2, d)).toBe(1);
  });
  it('a man pacing across the far boundary swaps at most once, not every frame', () => {
    let lod = 2;
    let swaps = 0;
    for (let i = 0; i < 200; i++) {
      const dist = 22 + Math.sin(i * 0.4) * 1.5;
      const next = pickLod(dist, lod, d);
      if (next !== lod) swaps++;
      lod = next;
    }
    expect(swaps).toBe(0);
  });
  it('the shipped far swap is 16 m on Low, 30 on Medium, 45 on High (Low was 22 until E-12)', () => {
    expect(
      ['low', 'medium', 'high'].map((p) => lodSettingsFor(PRESETS[p as 'low']).lodDistances[1]),
    ).toEqual([16, 30, 45]);
  });
  it('the shipped near swap is 5 m on Low (was 6), so a dense line of men stays under the triangle budget', () => {
    expect(lodSettingsFor(PRESETS.low).lodDistances[0]).toBe(5);
    expect(lodSettingsFor(PRESETS.medium).lodDistances[0]).toBe(8);
  });
  it('the anim command retunes the bands live and rejects nonsense', () => {
    const cmds = new Map<string, (...a: unknown[]) => unknown>();
    const engine = {
      loop: { totalSteps: 0 },
      addStateSection: () => () => undefined,
      addCommand: (n: string, f: (...a: unknown[]) => unknown) => (cmds.set(n, f), () => undefined),
      debug: { register: () => () => undefined },
    } as never;
    const sys = new AnimSystem(engine, new PerspectiveCamera(70, 16 / 9, 0.1, 500), PRESETS.low);
    sys.attach({ addPreRender: () => () => undefined });
    expect(cmds.get('anim')!('lodDistances', [4, 14, 30])).toEqual({ lodDistances: [4, 14, 30] });
    expect(sys.lod.lodDistances).toEqual([4, 14, 30]);
    expect(() => cmds.get('anim')!('lodDistances', [4, 14])).toThrow(RangeError);
  });
});

describe('AnimSystem held poses', () => {
  const camera = new PerspectiveCamera(70, 16 / 9, 0.1, 500);
  camera.position.set(0, 1.7, 0);
  camera.lookAt(0, 1.7, -1);

  it('holds a far man between his turns and releases him before he updates', () => {
    const sys = new AnimSystem(fakeEngine(), camera, PRESETS.low);
    const far = fakeMan();
    const near = fakeMan();
    let updatedWhileHeld = 0;
    far.update = () => {
      if (far.poseHeld) updatedWhileHeld++;
    };
    sys.add(far, () => ({ x: 0, y: 0, z: -60, heading: 0 }) as never);
    sys.add(near, () => ({ x: 0, y: 0, z: -4, heading: 0 }) as never);
    const heldFrames: boolean[] = [];
    for (let i = 0; i < 8; i++) {
      sys.update(1 / 60);
      heldFrames.push(far.poseHeld);
    }
    // Quarter rate: three held frames out of four; the man in front is never held.
    expect(heldFrames.filter(Boolean).length).toBeGreaterThanOrEqual(5);
    expect(near.poseHeld).toBe(false);
    expect(updatedWhileHeld).toBe(0);
  });

  it('keeps everyone live when the debug switch is off', () => {
    const sys = new AnimSystem(fakeEngine(), camera, PRESETS.low);
    sys.debug.holdPoses = false;
    const far = fakeMan();
    sys.add(far, () => ({ x: 0, y: 0, z: -60, heading: 0 }) as never);
    for (let i = 0; i < 8; i++) sys.update(1 / 60);
    expect(far.poseHeld).toBe(false);
  });
});
