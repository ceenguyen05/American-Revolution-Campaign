import type { Material, Object3D, Texture } from 'three/webgpu';

/**
 * Anisotropic filtering for every texture the pack loaders return (glTF materials and standalone
 * KTX2 files). 1 is the three default and what Low keeps; Medium and up set the preset's level
 * through `setTextureAnisotropy` (render-system) so props, cloth and walls stay sharp at a grazing
 * angle. Set before the first load; a later change only reaches textures loaded after it.
 */
let textureAnisotropy = 1;

export function setTextureAnisotropy(level: number): void {
  textureAnisotropy = Math.max(1, Math.floor(level));
}

export function currentTextureAnisotropy(): number {
  return textureAnisotropy;
}

/** Sets the filtering level on the textures of every material under `root`. Idempotent. */
export function applyTextureAnisotropy(root: Object3D): void {
  if (textureAnisotropy <= 1 || typeof root?.traverse !== 'function') return;
  const seen = new Set<Texture>();
  root.traverse((o) => {
    const material = (o as { material?: Material | Material[] }).material;
    if (!material) return;
    for (const m of Array.isArray(material) ? material : [material]) {
      for (const value of Object.values(m)) {
        const t = value as Texture | null;
        if (t && (t as { isTexture?: boolean }).isTexture === true && !seen.has(t)) {
          seen.add(t);
          t.anisotropy = textureAnisotropy;
        }
      }
    }
  });
}
