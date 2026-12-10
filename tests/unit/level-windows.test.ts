import { describe, expect, it } from 'vitest';
import { Group, Mesh, MeshStandardMaterial, BoxGeometry } from 'three/webgpu';
import {
  WINDOW_DAY_INTENSITY,
  WINDOW_GLOW,
  WINDOW_NIGHT_INTENSITY,
  lightWindows,
  windowIntensity,
} from '../../src/level/windows';

describe('window glow', () => {
  it('is at night strength until five, eases down to the day value by 05:40', () => {
    expect(windowIntensity(4.5)).toBe(WINDOW_NIGHT_INTENSITY);
    expect(windowIntensity(5)).toBe(WINDOW_NIGHT_INTENSITY);
    expect(windowIntensity(5.67)).toBe(WINDOW_DAY_INTENSITY);
    expect(windowIntensity(12)).toBe(WINDOW_DAY_INTENSITY);
    const mid = windowIntensity(5.33);
    expect(mid).toBeLessThan(WINDOW_NIGHT_INTENSITY);
    expect(mid).toBeGreaterThan(WINDOW_DAY_INTENSITY);
    expect(windowIntensity(20)).toBe(WINDOW_NIGHT_INTENSITY);
    expect(windowIntensity(28.5)).toBe(WINDOW_NIGHT_INTENSITY);
  });

  it('clones env_window for the lit building and leaves the shared one alone', () => {
    const shared = new MeshStandardMaterial({ name: 'env_window' });
    const wall = new MeshStandardMaterial({ name: 'env_boards' });
    const make = (): Group => {
      const g = new Group();
      g.add(new Mesh(new BoxGeometry(1, 1, 1), shared));
      g.add(new Mesh(new BoxGeometry(1, 1, 1), wall));
      g.add(new Mesh(new BoxGeometry(1, 1, 1), shared));
      return g;
    };
    const lit = make();
    const plain = make();
    const copies = lightWindows(lit, 2);
    expect(copies.length).toBe(1);
    const [a, b, c] = lit.children as Mesh[];
    expect(a!.material).toBe(c!.material); // one copy per building
    expect(a!.material).not.toBe(shared);
    expect(b!.material).toBe(wall);
    const m = a!.material as MeshStandardMaterial;
    expect([m.emissive.r, m.emissive.g, m.emissive.b]).toEqual([...WINDOW_GLOW]);
    expect(m.emissiveIntensity).toBe(2);
    // The shared material and the other building keep their own look.
    expect(shared.emissiveIntensity).toBe(1);
    expect(shared.emissive.r + shared.emissive.g + shared.emissive.b).toBe(0);
    expect((plain.children[0] as Mesh).material).toBe(shared);
  });
});
