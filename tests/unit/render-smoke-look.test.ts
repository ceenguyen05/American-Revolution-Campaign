import { describe, expect, it } from 'vitest';
import { DepthTexture, Scene, type TextureNode } from 'three/webgpu';
import { texture } from 'three/tsl';
import { PRESET_IDS } from '../../src/core/presets';
import { createRng } from '../../src/core/rng';
import { PARTICLE_SCALE } from '../../src/render/render-system';
import { SmokeView } from '../../src/gameplay/weapons/musket-view';
import { SmokeField } from '../../src/gameplay/weapons/smoke';
import {
  SMOKE_LOOKS,
  blobShapes,
  patchSmokeLook,
  smokeLookFor,
} from '../../src/gameplay/weapons/smoke-look';

/** E-12a: per-preset smoke look and the half-resolution particle layer. */

function field(puffs: number, at = 10): SmokeField {
  const f = new SmokeField(createRng('e12a'));
  for (let i = 0; i < puffs; i++) {
    f.spawn('muzzle', { x: i * 2, y: 1.5, z: -at }, { x: 0, y: 0, z: -1 });
  }
  f.step(2);
  return f;
}

function layer(): { scene: Scene; particles: Scene; particleDepth: TextureNode } {
  // As render-system.ts makes it: a placeholder until the pipeline points it at its depth.
  const particleDepth: TextureNode = texture(new DepthTexture(1, 1));
  return { scene: new Scene(), particles: new Scene(), particleDepth };
}

describe('smoke look presets', () => {
  it('Low draws one blob a puff into the particle layer and cuts the faint rim', () => {
    const low = SMOKE_LOOKS.low;
    expect(low.blobs).toBe(1);
    expect(low.lowRes).toBe(true);
    expect(low.alphaCut).toBeGreaterThan(0);
    expect(low.alphaCut).toBeLessThanOrEqual(0.03);
    expect(low.visible).toBe(true);
  });

  it('Medium, High and Ultra keep the three-blob look in the scene pass', () => {
    for (const id of ['medium', 'high', 'ultra'] as const) {
      const l = SMOKE_LOOKS[id];
      expect(l.blobs).toBe(3);
      expect(l.lowRes).toBe(false);
      expect(l.size).toBe(1);
      expect(l.alpha).toBe(1);
      expect(l.alphaCut).toBeLessThanOrEqual(0.01);
      expect(l.maxDistance).toBeGreaterThanOrEqual(SMOKE_LOOKS.low.maxDistance);
    }
  });

  it('only Low gets a reduced-resolution particle layer, at half resolution', () => {
    expect(PARTICLE_SCALE.low).toBe(0.5);
    for (const id of PRESET_IDS) {
      if (id !== 'low') expect(PARTICLE_SCALE[id]).toBe(1);
      expect(SMOKE_LOOKS[id].lowRes).toBe(PARTICLE_SCALE[id] < 1);
    }
  });

  it('smokeLookFor gives an editable copy', () => {
    const a = smokeLookFor('low');
    a.blobs = 3;
    expect(SMOKE_LOOKS.low.blobs).toBe(1);
    expect(smokeLookFor('low')).toEqual(SMOKE_LOOKS.low);
  });

  it('patches clamp to their ranges and ignore junk', () => {
    const l = smokeLookFor('low');
    patchSmokeLook(l, { blobs: 9, size: 0, alpha: -1, alphaCut: 2, maxDistance: 0 });
    expect(l).toMatchObject({ blobs: 3, size: 0.25, alpha: 0, alphaCut: 0.5, maxDistance: 1 });
    patchSmokeLook(l, { blobs: Number.NaN, visible: false, lowRes: false });
    expect(l.blobs).toBe(3);
    expect(l.visible).toBe(false);
    expect(l.lowRes).toBe(false);
  });

  it('one and two blobs cover the footprint of the three-blob cluster', () => {
    const extent = (blobs: number): number =>
      Math.max(...blobShapes(blobs).map((b) => b.spread + b.width / 2));
    const cluster = extent(3);
    expect(extent(1)).toBeGreaterThanOrEqual(cluster * 0.98);
    expect(extent(2)).toBeGreaterThanOrEqual(cluster * 0.98);
    // Fewer layers, each thicker: the centre of one blob is at least as thick as the
    // cluster's centre blob.
    expect(blobShapes(1)[0]!.alpha).toBeGreaterThanOrEqual(blobShapes(3)[0]!.alpha);
    // And less area to fill: the fill-rate saving on Low.
    const area = (blobs: number): number =>
      blobShapes(blobs).reduce((n, b) => n + b.width * b.width, 0);
    expect(area(1)).toBeLessThan(area(3) * 0.7);
  });
});

describe('SmokeView with a look', () => {
  it('Low: one sprite per puff in the particle layer', () => {
    const t = layer();
    const f = field(10);
    const v = new SmokeView(t, f, smokeLookFor('low'), { position: { x: 0, y: 1.6, z: 0 } });
    expect(v.update()).toBe(10);
    expect(v.lowRes).toBe(true);
    expect(v.sprite.parent).toBe(t.particles);
  });

  it('High: three sprites per puff in the scene pass, even when a layer exists', () => {
    const t = layer();
    const v = new SmokeView(t, field(10), smokeLookFor('high'));
    expect(v.update()).toBe(30);
    expect(v.lowRes).toBe(false);
    expect(v.sprite.parent).toBe(t.scene);
  });

  it('no particle layer: Low smoke stays in the scene pass', () => {
    const scene = new Scene();
    const v = new SmokeView({ scene }, field(4), smokeLookFor('low'));
    expect(v.update()).toBe(4);
    expect(v.lowRes).toBe(false);
    expect(v.sprite.parent).toBe(scene);
  });

  it('live edits move the sprite, change the count, hide it and cull by distance', () => {
    const t = layer();
    const f = field(6, 10);
    const cam = { position: { x: 0, y: 1.6, z: 0 } };
    const v = new SmokeView(t, f, smokeLookFor('low'), cam);
    v.update();
    patchSmokeLook(v.look, { lowRes: false, blobs: 2 });
    expect(v.update()).toBe(12);
    expect(v.sprite.parent).toBe(t.scene);
    patchSmokeLook(v.look, { visible: false });
    expect(v.update()).toBe(0);
    expect(v.sprite.visible).toBe(false);
    patchSmokeLook(v.look, { visible: true, blobs: 1, maxDistance: 1 });
    expect(v.update()).toBe(0);
  });

  it('blob opacity never exceeds 1 and follows the field', () => {
    const f = field(3);
    const v = new SmokeView(layer(), f, { ...smokeLookFor('low'), alpha: 3 });
    expect(v.update()).toBe(3);
    const alphas = (v as unknown as { attrs: { alphas: { array: Float32Array } } }).attrs.alphas
      .array;
    for (let i = 0; i < 3; i++) {
      expect(alphas[i]).toBeLessThanOrEqual(1);
      expect(alphas[i]).toBeCloseTo(Math.min(1, f.opacity(f.puffs[i]!) * 0.9 * 3), 5);
    }
  });

  it('the look never changes the field: sight lines are the same on every preset', () => {
    const a = field(12, 8);
    const b = field(12, 8);
    const from = { x: 5, y: 1.6, z: 0 };
    const to = { x: 5, y: 1.6, z: -30 };
    const before = a.lineVisibility(from, to);
    expect(before).toBeLessThan(1);
    new SmokeView(layer(), a, smokeLookFor('low')).update();
    new SmokeView(layer(), b, smokeLookFor('ultra')).update();
    expect(a.lineVisibility(from, to)).toBe(before);
    expect(b.lineVisibility(from, to)).toBe(before);
    expect(a.puffs.length).toBe(b.puffs.length);
  });
});
