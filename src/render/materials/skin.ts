/**
 * Skin material for MPFB characters (three/webgpu + TSL; runs on the WebGPU and WebGL2 backends).
 *
 * Adds to the glTF skin material:
 * - a tiling detail normal (pores, skin lines) blended over the baked normal map at `uvRepeat`
 *   tiles per UV unit, scaled by mask R (weaker on lips and lid rims, low inside the mouth);
 * - on the closed-lid area (mask B) a finer detail sample, because a blink stretches the lid UVs, and a
 *   tangent frame from screen-space derivatives, because morphs do not turn the stored tangents;
 * - optionally a second, rotated detail octave (High, Ultra);
 * - a subsurface tint: wrap lighting whose extra light past the terminator is tinted red, wider on
 *   thin skin (mask G: ears, nose wings, lids); optionally a back-light transmission term on thin
 *   skin (Medium and up). No screen-space scattering.
 *
 * Inputs come from the art pipeline: the shared textures `tex/<tier>/skin_detail_normal.ktx2` and
 * `tex/<tier>/skin_mask.ktx2`, and the parameter file `skin-shader.json` (uvRepeat, presets, shared).
 * Eyes, brows, lashes, teeth and tongue keep their own materials.
 *
 * This module is pure material code (no loading). `skin-runtime.ts` loads the textures from packs
 * for the preset tier and applies the material to characters (E-15). The art pipeline's preview
 * tool (`assets-src/pipelines/runtime/skin-material.ts`) holds the same logic.
 *
 * Usage:
 *   prepareSkinTextures({ detailNormal, mask }, preset.anisotropy);
 *   applySkinMaterial(gltf.scene, { detailNormal, mask }, params, presetId);
 * Switching presets: call applySkinMaterial again (it rebuilds from the original glTF material).
 * `removeSkinMaterial` puts the glTF materials back (debug "skin off").
 */
import {
  MeshStandardNodeMaterial,
  NoColorSpace,
  PhysicalLightingModel,
  RepeatWrapping,
  ClampToEdgeWrapping,
  Vector2,
  Vector3,
  type Material,
  type MeshStandardMaterial,
  type Object3D,
  type Texture,
} from 'three/webgpu';
import {
  PI,
  bitangentView,
  diffuseContribution,
  materialColor,
  materialRoughness,
  float,
  mat2,
  mat3,
  mix,
  normalView,
  positionView,
  positionViewDirection,
  tangentView,
  texture,
  uniform,
  uv,
  vec3,
  vec4,
} from 'three/tsl';
import type { LightingModelDirectInput } from 'three/src/nodes/core/LightingModel.js';
import type NodeBuilder from 'three/src/nodes/core/NodeBuilder.js';
import type Node from 'three/src/nodes/core/Node.js';
import type { TierId } from '../../core/assets/pack-format';

/** Per-preset settings (skin-shader.json `presets.<id>`). */
export interface SkinPresetSettings {
  /** Tier folder of the shared textures: '512' | '1k' | '2k'. */
  tex: string;
  /** Detail normal strength (multiplies mask R). */
  detailStrength: number;
  /** Albedo darkening and roughness increase in pores and furrows (detail alpha), times mask R. */
  cavityAlbedo: number;
  cavityRoughness: number;
  /** Strength of a second, finer and rotated detail sample; 0 = off (no extra texture fetch). */
  detailOctave2: number;
  /** Finer detail sample and derivative tangent frame on the closed-lid area (mask B). */
  lidDetail: boolean;
  /** Repeat multiplier (U, V) of the closed-lid sample; V is the axis a blink stretches. */
  lidScale: [number, number];
  /** Wrap amount on ordinary skin and on thin skin (0 = Lambert). */
  wrap: number;
  wrapThin: number;
  /** Tint of the wrapped light (linear RGB) and its strength. */
  scatterColor: [number, number, number];
  scatterStrength: number;
  /** Back-light transmission on thin skin; 0 = off (not compiled). */
  transmission: number;
}

/** Constants shared by every preset (skin-shader.json `shared`). */
export interface SkinSharedSettings {
  octave2Scale: number;
  octave2RotDeg: number;
  transmissionDistortion: number;
  transmissionPower: number;
  transmissionColor: [number, number, number];
}

/** The parts of skin-shader.json this module reads. */
export interface SkinShaderParams {
  uvRepeat: number;
  presets: Record<string, SkinPresetSettings>;
  shared: SkinSharedSettings;
}

export interface SkinTextures {
  detailNormal: Texture;
  mask: Texture;
}

/** What the skin material draws: the lit skin, or the mask channels as colour (debug). */
export type SkinView = 'lit' | 'mask';

export interface SkinBuildOptions {
  view?: SkinView;
  /** Bumped when the parameters change in place (tuning), so cached builds are not reused. */
  revision?: number;
}

// Kept free of runtime imports outside three, so the art pipeline's preview tool can load
// this file on its own (it transpiles single files; a type import is erased).
function isTierId(value: unknown): value is TierId {
  return value === '512' || value === '1k' || value === '2k';
}

/** Skin materials are the glTF materials whose name ends in `_skin` (ART-02 naming). */
export function isSkinMaterialName(name: string): boolean {
  return /_skin$/.test(name);
}

/** Texture tier folder of a preset (`presets.<id>.tex`), checked; null for an unknown preset. */
export function skinTierOf(params: SkinShaderParams, presetId: string): TierId | null {
  const tex = params.presets[presetId]?.tex;
  return tex !== undefined && isTierId(tex) ? tex : null;
}

/** Shape check of a loaded skin-shader.json: problems, empty when usable. */
export function checkSkinParams(value: unknown): string[] {
  const p = value as Partial<SkinShaderParams> | null;
  const problems: string[] = [];
  if (!p || typeof p !== 'object') return ['not an object'];
  if (typeof p.uvRepeat !== 'number' || !(p.uvRepeat > 0)) problems.push('uvRepeat');
  if (!p.presets || typeof p.presets !== 'object') problems.push('presets');
  else
    for (const [id, s] of Object.entries(p.presets)) {
      if (!isTierId(s?.tex)) problems.push(`presets.${id}.tex`);
      if (!Array.isArray(s?.lidScale) || s.lidScale.length !== 2)
        problems.push(`presets.${id}.lidScale`);
      if (!Array.isArray(s?.scatterColor) || s.scatterColor.length !== 3)
        problems.push(`presets.${id}.scatterColor`);
    }
  if (!p.shared || !Array.isArray(p.shared.transmissionColor)) problems.push('shared');
  return problems;
}

/** Uniform and texture nodes the lighting model reads. */
export interface SkinLightNodes {
  thin: Node<'float'>;
  wrap: Node<'float'>;
  wrapThin: Node<'float'>;
  scatter: Node<'vec3'>;
  transmission: number;
  transStrength: Node<'float'>;
  transColor: Node<'vec3'>;
  transDistortion: Node<'float'>;
  transPower: Node<'float'>;
}

export class SkinLightingModel extends PhysicalLightingModel {
  private readonly skin: SkinLightNodes;

  constructor(skin: SkinLightNodes) {
    super();
    this.skin = skin;
  }

  override direct(input: LightingModelDirectInput, builder: NodeBuilder): void {
    super.direct(input, builder);
    const lightDirection = input.lightDirection as Node<'vec3'>;
    const lightColor = input.lightColor as Node<'vec3'>;
    const directDiffuse = input.reflectedLight.directDiffuse as Node<'vec3'>;
    const s = this.skin;
    const albedo = diffuseContribution.mul(lightColor).div(PI);
    // Wrap lighting: (N.L + w) / (1 + w). Only the light it adds beyond Lambert is used, tinted, so
    // the lit side keeps its PBR response and the terminator softens toward red.
    const nl = normalView.dot(lightDirection);
    const w = mix(s.wrap, s.wrapThin, s.thin);
    const wrapped = nl.add(w).div(w.add(1.0)).clamp();
    const extra = wrapped.sub(nl.clamp()).max(0.0);
    directDiffuse.addAssign(albedo.mul(s.scatter).mul(extra));
    if (s.transmission > 0) {
      // Back light through thin skin (ears, nose wings), Barre-Brisebois and Bouchard 2011.
      const h = lightDirection.add(normalView.mul(s.transDistortion)).normalize();
      const t = positionViewDirection
        .dot(h.negate())
        .clamp()
        .pow(s.transPower)
        .mul(s.thin)
        .mul(s.transStrength);
      directDiffuse.addAssign(albedo.mul(s.transColor).mul(t));
    }
  }
}

/**
 * The skin node material. `skinLight` selects the skin lighting model; `clone()` keeps it
 * (NodeMaterial.copy copies every own field), so the first-person body copy stays skin.
 */
export class SkinNodeMaterial extends MeshStandardNodeMaterial {
  skinLight: SkinLightNodes | null = null;

  override setupLightingModel(): PhysicalLightingModel {
    if (!this.skinLight) return super.setupLightingModel();
    return new SkinLightingModel(this.skinLight);
  }
}

function rotation(deg: number): Node<'mat2'> {
  const r = (deg * Math.PI) / 180;
  return mat2(Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r));
}

/**
 * Tangent frame from screen-space derivatives of the deformed position and the UVs (Schueler,
 * "Normal Mapping Without Precomputed Tangents"). Morph targets move positions and normals but not
 * the tangent attribute, so where a morph turns the surface a lot (the lid a blink pulls over the
 * eye turns about 90 degrees) the stored tangent ends up near the normal and the normal map vanishes.
 */
function derivativeFrame(coord: Node<'vec2'>): [Node<'vec3'>, Node<'vec3'>] {
  const q0 = positionView.dFdx();
  const q1 = positionView.dFdy();
  const st0 = coord.dFdx();
  const st1 = coord.dFdy();
  const q1perp = q1.cross(normalView);
  const q0perp = normalView.cross(q0);
  const t = q1perp.mul(st0.x).add(q0perp.mul(st1.x));
  const b = q1perp.mul(st0.y).add(q0perp.mul(st1.y));
  const inv = t.dot(t).max(b.dot(b)).max(1e-20).inverseSqrt();
  return [t.mul(inv), b.mul(inv)];
}

/** Detail textures must tile, the mask must not; both hold linear data. */
export function prepareSkinTextures(tex: SkinTextures, anisotropy = 4): void {
  tex.detailNormal.wrapS = tex.detailNormal.wrapT = RepeatWrapping;
  tex.detailNormal.anisotropy = anisotropy;
  tex.mask.wrapS = tex.mask.wrapT = ClampToEdgeWrapping;
  for (const t of [tex.detailNormal, tex.mask]) {
    t.colorSpace = NoColorSpace;
    t.needsUpdate = true;
  }
}

/** Builds the skin node material from the glTF skin material for one preset. */
export function createSkinMaterial(
  source: MeshStandardMaterial,
  tex: SkinTextures,
  params: SkinShaderParams,
  presetId: string,
  options: SkinBuildOptions = {},
): SkinNodeMaterial {
  const p = params.presets[presetId];
  if (!p) throw new Error(`skin shader: no preset "${presetId}"`);
  const view = options.view ?? 'lit';
  const sh = params.shared;
  const m = new SkinNodeMaterial();
  m.name = source.name;
  m.color.copy(source.color);
  m.map = source.map;
  m.roughness = source.roughness;
  m.roughnessMap = source.roughnessMap;
  m.metalness = source.metalness;
  m.metalnessMap = source.metalnessMap;
  m.aoMap = source.aoMap;
  m.aoMapIntensity = source.aoMapIntensity;
  m.envMapIntensity = source.envMapIntensity;
  m.side = source.side;
  m.transparent = source.transparent;
  m.alphaTest = source.alphaTest;

  const vUv = uv();
  const mask = texture(tex.mask, vUv);
  m.userData.skinShader = { preset: presetId, uvRepeat: params.uvRepeat, view };
  if (view === 'mask') {
    // Debug: R detail strength, G thinness, B closed-lid weight, unlit.
    m.colorNode = vec4(0.0, 0.0, 0.0, 1.0);
    m.roughnessNode = float(1.0);
    m.metalnessNode = float(0.0);
    m.envMapIntensity = 0;
    m.emissiveNode = mask.rgb;
    return m;
  }
  const repeat = uniform(params.uvRepeat);

  // Detail sample(s): RGB normal, A cavity.
  const sampleDetail = (coord: Node<'vec2'>): Node<'vec4'> => texture(tex.detailNormal, coord);
  let s1: Node<'vec4'> = sampleDetail(vUv.mul(repeat));
  if (p.lidDetail) {
    const lid = uniform(new Vector2(p.lidScale[0], p.lidScale[1]));
    s1 = mix(s1, sampleDetail(vUv.mul(lid).mul(repeat)), mask.b);
  }
  let detail: Node<'vec2'> = s1.xy.mul(2.0).sub(1.0);
  let cavity: Node<'float'> = s1.w;
  if (p.detailOctave2 > 0) {
    const rot = rotation(sh.octave2RotDeg);
    const inv = rotation(-sh.octave2RotDeg);
    const s2 = sampleDetail(rot.mul(vUv).mul(repeat.mul(sh.octave2Scale)));
    const o2 = uniform(p.detailOctave2);
    detail = detail.add(inv.mul(s2.xy.mul(2.0).sub(1.0)).mul(o2));
    cavity = cavity.mul(mix(float(1.0), s2.w, o2.mul(0.5)));
  }
  // Pores and furrows: slightly darker and rougher (reads under frontal light, where the normal
  // detail alone barely changes the diffuse shading).
  const hollow = cavity.oneMinus().mul(mask.r);
  m.colorNode = vec4(materialColor.rgb.mul(hollow.mul(uniform(p.cavityAlbedo)).oneMinus()), 1.0);
  m.roughnessNode = materialRoughness
    .mul(hollow.mul(uniform(p.cavityRoughness)).add(1.0))
    .clamp(0.0, 1.0);

  // Tangent-space normal: baked map with the glTF normalScale (its sign also carries GLTFLoader's
  // Y flip for meshes without tangents, so the detail follows the same convention) plus the detail.
  const strength = mask.r.mul(uniform(p.detailStrength));
  let tangentNormal: Node<'vec3'>;
  if (source.normalMap) {
    const ns = source.normalScale;
    const scale = uniform(new Vector2(ns.x, ns.y));
    const sign = uniform(new Vector2(Math.sign(ns.x) || 1, Math.sign(ns.y) || 1));
    const base = texture(source.normalMap, vUv).xyz.mul(2.0).sub(1.0);
    tangentNormal = vec3(
      base.xy.mul(scale).add(detail.mul(sign).mul(strength)),
      base.z,
    ).normalize();
  } else {
    tangentNormal = vec3(detail.mul(strength), 1.0).normalize();
  }
  // Tangent frame: the mesh tangents, turned toward the derivative frame on the lid area (mask B).
  let tangent: Node<'vec3'> = tangentView;
  // @types/three 0.187 types bitangentView as a plain MathNode; it is a vec3.
  let bitangent = bitangentView as unknown as Node<'vec3'>;
  if (p.lidDetail) {
    const [td, bd] = derivativeFrame(vUv);
    tangent = mix(tangent, td, mask.b).normalize();
    bitangent = mix(bitangent, bd, mask.b).normalize();
  }
  m.normalNode = mat3(tangent, bitangent, normalView).mul(tangentNormal).normalize();

  const sc = p.scatterColor;
  const tc = sh.transmissionColor;
  m.skinLight = {
    thin: mask.g,
    wrap: uniform(p.wrap),
    wrapThin: uniform(p.wrapThin),
    scatter: uniform(new Vector3(sc[0], sc[1], sc[2]).multiplyScalar(p.scatterStrength)),
    transmission: p.transmission,
    transStrength: uniform(p.transmission),
    transColor: uniform(new Vector3(tc[0], tc[1], tc[2])),
    transDistortion: float(sh.transmissionDistortion),
    transPower: float(sh.transmissionPower),
  };
  return m;
}

const ORIGINAL = Symbol('skinOriginal');
type WithOriginal = Material & { [ORIGINAL]?: MeshStandardMaterial };
/** One built material per original glTF material, for the last preset and view it was built for. */
const BUILT = new WeakMap<MeshStandardMaterial, { key: string; material: SkinNodeMaterial }>();

/** The glTF material a skin material was built from (the material itself when it is not one). */
export function originalMaterial(material: Material): Material {
  return (material as WithOriginal)[ORIGINAL] ?? material;
}

/** True for a material `applySkinMaterial` built. */
export function isAppliedSkin(material: Material): boolean {
  return (material as WithOriginal)[ORIGINAL] !== undefined;
}

/**
 * Replaces every skin material (name ending in `_skin`) under `root` with the skin node material for
 * `presetId`. Meshes sharing one material share one replacement, and a material already built for this
 * preset is reused (no shader recompile when swapping back). Changing the preset disposes the old
 * replacement. Pass the same textures and params for a given preset. Returns the number of meshes changed.
 */
export function applySkinMaterial(
  root: Object3D,
  tex: SkinTextures,
  params: SkinShaderParams,
  presetId: string,
  options: SkinBuildOptions = {},
): number {
  const key = `${presetId}:${options.view ?? 'lit'}:${options.revision ?? 0}`;
  let count = 0;
  root.traverse((o) => {
    const mesh = o as Object3D & { isMesh?: boolean; material?: Material | Material[] };
    if (!mesh.isMesh || !mesh.material || Array.isArray(mesh.material)) return;
    const current = mesh.material as WithOriginal;
    const original = current[ORIGINAL] ?? (current as MeshStandardMaterial);
    if (!isSkinMaterialName(original.name) || !original.isMeshStandardMaterial) return;
    let entry = BUILT.get(original);
    if (!entry || entry.key !== key) {
      entry?.material.dispose();
      const material = createSkinMaterial(original, tex, params, presetId, options);
      (material as WithOriginal)[ORIGINAL] = original;
      entry = { key, material };
      BUILT.set(original, entry);
    }
    mesh.material = entry.material;
    count++;
  });
  return count;
}

/**
 * Puts the glTF material back on every mesh under `root` that wears a built skin material. The built
 * material stays cached (turning the skin on again does not recompile). Returns the meshes changed.
 */
export function removeSkinMaterial(root: Object3D): number {
  let count = 0;
  root.traverse((o) => {
    const mesh = o as Object3D & { isMesh?: boolean; material?: Material | Material[] };
    if (!mesh.isMesh || !mesh.material || Array.isArray(mesh.material)) return;
    const original = (mesh.material as WithOriginal)[ORIGINAL];
    if (!original) return;
    mesh.material = original;
    count++;
  });
  return count;
}

/** Disposes the cached skin material built from a glTF material (unloading a character). */
export function forgetSkinMaterial(original: Material): void {
  const entry = BUILT.get(original as MeshStandardMaterial);
  if (!entry) return;
  entry.material.dispose();
  BUILT.delete(original as MeshStandardMaterial);
}
