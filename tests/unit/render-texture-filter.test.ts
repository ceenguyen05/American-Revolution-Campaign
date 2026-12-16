import { afterEach, describe, expect, it } from 'vitest';
import { Mesh, MeshStandardMaterial, Object3D, Texture, BoxGeometry } from 'three';
import {
  applyTextureAnisotropy,
  currentTextureAnisotropy,
  setTextureAnisotropy,
} from '../../src/render/texture-filter';

function prop(): { root: Object3D; map: Texture; normal: Texture } {
  const map = new Texture();
  const normal = new Texture();
  const root = new Object3D();
  // Two meshes share the colour map; the normal map is on one only.
  root.add(new Mesh(new BoxGeometry(), new MeshStandardMaterial({ map, normalMap: normal })));
  root.add(new Mesh(new BoxGeometry(), new MeshStandardMaterial({ map })));
  return { root, map, normal };
}

describe('anisotropic filtering of pack textures', () => {
  afterEach(() => setTextureAnisotropy(1));

  it('leaves textures alone at the Low level (1)', () => {
    const { root, map } = prop();
    expect(currentTextureAnisotropy()).toBe(1);
    applyTextureAnisotropy(root);
    expect(map.anisotropy).toBe(1);
  });

  it('sets every texture of every material to the preset level', () => {
    setTextureAnisotropy(8);
    const { root, map, normal } = prop();
    applyTextureAnisotropy(root);
    expect(map.anisotropy).toBe(8);
    expect(normal.anisotropy).toBe(8);
  });

  it('never goes below 1 and rounds down', () => {
    setTextureAnisotropy(0);
    expect(currentTextureAnisotropy()).toBe(1);
    setTextureAnisotropy(4.9);
    expect(currentTextureAnisotropy()).toBe(4);
  });

  it('survives a stand-in with no scene graph', () => {
    setTextureAnisotropy(4);
    expect(() => applyTextureAnisotropy({} as Object3D)).not.toThrow();
  });
});
