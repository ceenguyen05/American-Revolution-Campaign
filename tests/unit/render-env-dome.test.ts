/**
 * E-22: the mood sky objects (dome, stars, haze, moon, sun glow) without a GPU: what is
 * visible for which look, where the body sits and how the group follows the camera.
 */
import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Texture } from 'three/webgpu';
import { mini } from './fixtures/mini-skies';
import { SkyDome } from '../../src/render/env/sky-dome';
import { azElToDir, decodeStars, lookAt, parseSkies } from '../../src/render/env/sky-data';

function stars(n: number) {
  const bytes = new Uint8Array(n * 6);
  const dv = new DataView(bytes.buffer);
  for (let i = 0; i < n; i++) {
    dv.setUint16(i * 6, (i * 977) % 65535, true);
    dv.setInt16(i * 6 + 2, ((i * 313) % 30000) - 2000, true);
    bytes[i * 6 + 4] = (i * 7) % 256;
    bytes[i * 6 + 5] = i % 3;
  }
  return decodeStars({
    count: n,
    pixelSizePx: [1.2, 2.6],
    records: btoa(String.fromCharCode(...bytes)),
  });
}

const skies = parseSkies(mini());

describe('SkyDome', () => {
  it('shows stars and the moon at night, the sun glow by day', () => {
    const dome = new SkyDome({ stars: stars(300), moonScale: 2.4, moonAngularDiameterDeg: 0.52 });
    dome.apply(lookAt(skies, 24)!); // moon, stars 1
    let s = dome.stats();
    expect(s.stars).toBe(300);
    expect(s.starOpacity).toBeGreaterThan(0.9);
    expect(s.moon).toBe(true);
    expect(s.sunGlow).toBe(false);
    dome.apply(lookAt(skies, 36)!); // noon: sun, no stars
    s = dome.stats();
    expect(s.stars).toBe(0);
    expect(s.moon).toBe(false);
    expect(s.sunGlow).toBe(true);
  });

  it('places the body on the sky sphere in the light direction', () => {
    const dome = new SkyDome({ stars: null, moonScale: 2.4, moonAngularDiameterDeg: 0.52 });
    const look = lookAt(skies, 24)!;
    dome.apply(look);
    const d = dome.bodyDirection()!;
    const want = azElToDir(look.azimuthDeg, look.elevationDeg);
    expect(d.x).toBeCloseTo(want[0], 4);
    expect(d.y).toBeCloseTo(want[1], 4);
    expect(d.z).toBeCloseTo(want[2], 4);
  });

  it('sizes the moon sprite for the display scale: 2 x 2.4 x 0.52 degrees', () => {
    const dome = new SkyDome({ stars: null, moonScale: 2.4, moonAngularDiameterDeg: 0.52 });
    dome.apply(lookAt(skies, 24)!);
    const moon = dome.group.children.find((c) => c.visible && c.renderOrder === -80)!;
    // plane edge over its distance on the unit sky sphere: tan(angle / 2) * 2
    const angle = (0.52 * 2.4 * 2 * Math.PI) / 180;
    expect(moon.scale.x / moon.position.length()).toBeCloseTo(2 * Math.tan(angle / 2), 4);
  });

  it('switches layers and keeps them across looks', () => {
    const dome = new SkyDome({ stars: stars(50), moonScale: 2.4, moonAngularDiameterDeg: 0.52 });
    dome.setLayers({ stars: false, moon: false });
    dome.apply(lookAt(skies, 24)!);
    expect(dome.stats().stars).toBe(0);
    expect(dome.stats().moon).toBe(false);
    dome.setLayers({ stars: true });
    expect(dome.stats().stars).toBe(50);
    expect(dome.layers).toEqual({ stars: true, haze: true, moon: false });
  });

  it('takes the haze texture and fades it with the stars', () => {
    const dome = new SkyDome({ stars: null, moonScale: 2.4, moonAngularDiameterDeg: 0.52 });
    dome.setTextures({ milkyway: new Texture(), moon: new Texture() });
    dome.apply(lookAt(skies, 24)!);
    expect(dome.stats().hazeOpacity).toBe(1);
    dome.apply(lookAt(skies, 36)!);
    expect(dome.stats().hazeOpacity).toBe(0);
  });

  it('follows the camera and scales to its far plane', () => {
    const dome = new SkyDome({ stars: null, moonScale: 2.4, moonAngularDiameterDeg: 0.52 });
    const cam = new PerspectiveCamera(70, 16 / 9, 0.1, 600);
    cam.position.set(12, 3, -40);
    dome.follow(cam);
    expect(dome.group.position.toArray()).toEqual([12, 3, -40]);
    expect(dome.stats().radius).toBe(600);
    dome.dispose();
  });
});
