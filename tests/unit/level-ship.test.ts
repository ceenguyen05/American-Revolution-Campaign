import { describe, expect, it } from 'vitest';
import { parseShipKit, shipColliders, shipPoint } from '../../src/level/ship';
import { BOSTON_M1 } from '../../src/level/layouts/boston-m1';
import { thunderFor } from '../../src/audio/weapon-sounds';

const RAW = {
  assets: {
    ship_hms_somerset: {
      glb: 'ships/somerset/ship_hms_somerset.glb',
      bbox: { min: [-27.8, -3.5, -13.5], max: [42.8, 44.9, 13.5] },
      anchors: {
        lights: [{ id: 'stern_lantern_c', kind: 'stern', p: [-25.6, 10.15, 0], n: [-1, 0, 0] }],
        watch: [{ id: 'quarterdeck_officer', p: [-17, 5.3, 1.2], n: [0, 1, 0] }],
        berths: [{ id: 'hawse', p: [24.854, 4.542, 0.75], n: [1, 0, 0] }],
      },
      colliders: [{ c: [0, 1, 0], h: [22, 4.5, 6.45], rotY: 0 }, { c: [1] }],
      impostor: { glb: 'ships/somerset/ship_hms_somerset.impostor.glb' },
    },
  },
};

describe('ship kit (L-04)', () => {
  it('reads anchors, colliders and the impostor, and skips malformed boxes', () => {
    const kit = parseShipKit(RAW)!;
    expect(kit.glb).toBe('ships/somerset/ship_hms_somerset.glb');
    expect(kit.impostor).toBe('ships/somerset/ship_hms_somerset.impostor.glb');
    expect(kit.lights.map((l) => l.id)).toEqual(['stern_lantern_c']);
    expect(kit.watch).toHaveLength(1);
    expect(kit.berths[0]!.id).toBe('hawse');
    expect(kit.colliders).toHaveLength(1);
  });

  it('returns null for a missing asset', () => {
    expect(parseShipKit(RAW, 'nope')).toBeNull();
    expect(parseShipKit(null)).toBeNull();
  });

  it('turns ship space onto the map like a rotation about +Y', () => {
    // Bow +X at rotY 0; a quarter turn points the bow at -Z (north on the map).
    const p = shipPoint(10, 20, Math.PI / 2, 5, 0);
    expect(p.x).toBeCloseTo(10, 6);
    expect(p.z).toBeCloseTo(15, 6);
    const [box] = shipColliders(parseShipKit(RAW)!, 10, 0.5, 20, 0);
    expect(box).toMatchObject({ x: 10, y: 1.5, z: 20, hx: 22 });
  });

  it('places the Somerset inside the Boston basin, clear of the boat route ends', () => {
    const s = BOSTON_M1.ships![0]!;
    expect(s.y).toBe(BOSTON_M1.water!.level);
    // Between the Boston shore (z about 40) and the Charlestown shore (z about -355).
    expect(s.z).toBeLessThan(0);
    expect(s.z).toBeGreaterThan(-300);
  });
});

describe('thunder (L-04)', () => {
  it('cracks near, rolls far, and stays quieter with distance', () => {
    const near = thunderFor(1, 400);
    const far = thunderFor(1, 6000);
    expect(near.sound).toBe('snd-thunder-near');
    expect(far.sound).toBe('snd-thunder-far');
    expect(near.gain).toBeGreaterThan(far.gain);
    expect(far.gain).toBeGreaterThanOrEqual(0.15);
  });
});
