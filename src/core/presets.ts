/**
 * Quality presets (ADR 0005 §4, amended by ADR 0007: no 4K tier, Ultra uses 2K textures).
 * E-02 picks the preset on first launch; the player can override it in Settings. Mission
 * NPC counts never change with the preset, only render detail does.
 */

export type PresetId = 'low' | 'medium' | 'high' | 'ultra';
export const PRESET_IDS: readonly PresetId[] = ['low', 'medium', 'high', 'ultra'];

export type TextureTier = 512 | 1024 | 2048;
export type AntiAliasing = 'fxaa' | 'smaa' | 'traa' | 'taau';

export interface PostFlags {
  /** Ground-truth ambient occlusion at half resolution. */
  gtao: boolean;
  bloom: boolean;
  /** Depth of field in cutscenes and the choice freeze. */
  dof: boolean;
  godrays: boolean;
  ssr: boolean;
  ssgi: boolean;
  volumetricFog: boolean;
}

export interface QualityPreset {
  readonly id: PresetId;
  readonly label: string;
  /** Ultra needs WebGPU; the others run on either backend. */
  readonly requiresWebGPU: boolean;
  /** Output height the preset is tuned for (the window can be larger; it upscales). */
  readonly outputHeight: number;
  /** Starting internal resolution as a fraction of the output. */
  readonly resolutionScale: number;
  readonly dynamicResolution: {
    readonly min: number;
    readonly max: number;
    readonly targetMs: number;
  };
  readonly antiAliasing: AntiAliasing;
  /** HalfFloat render targets (all presets; avoids banding in AgX skies and fog). */
  readonly hdrTargets: boolean;
  readonly shadows: {
    readonly mapSize: number;
    readonly cascades: number;
    readonly distance: number;
    readonly npcCastDistance: number;
  };
  readonly budgets: { readonly drawCalls: number; readonly triangles: number };
  readonly grass: { readonly count: number; readonly radius: number };
  readonly trees: { readonly meshDistance: number; readonly impostorDistance: number | 'map' };
  /** Far plane and fog end, metres. */
  readonly viewDistance: number;
  readonly terrainErrorPx: number;
  readonly textureTier: TextureTier;
  readonly anisotropy: number;
  readonly textureMemoryMB: number;
  readonly post: Readonly<PostFlags>;
  readonly particles: number;
  readonly dynamicLights: number;
  readonly npcs: { readonly fullRig: number; readonly midLod: number; readonly crowd: number };
  readonly ragdolls: number;
  /** Frame cap: a number, or 'vsync'. */
  readonly frameCap: number | 'vsync';
}

const NO_POST: PostFlags = {
  gtao: false,
  bloom: false,
  dof: false,
  godrays: false,
  ssr: false,
  ssgi: false,
  volumetricFog: false,
};

export const PRESETS: Readonly<Record<PresetId, QualityPreset>> = {
  low: {
    id: 'low',
    label: 'Low',
    requiresWebGPU: false,
    outputHeight: 720,
    resolutionScale: 0.75,
    dynamicResolution: { min: 0.55, max: 1, targetMs: 16.7 },
    antiAliasing: 'fxaa',
    hdrTargets: true,
    shadows: { mapSize: 1024, cascades: 1, distance: 50, npcCastDistance: 18 },
    budgets: { drawCalls: 400, triangles: 800_000 },
    grass: { count: 25_000, radius: 30 },
    trees: { meshDistance: 60, impostorDistance: 400 },
    viewDistance: 600,
    terrainErrorPx: 4,
    textureTier: 512,
    anisotropy: 2,
    textureMemoryMB: 512,
    post: NO_POST,
    particles: 1500,
    dynamicLights: 4,
    npcs: { fullRig: 24, midLod: 60, crowd: 60 },
    ragdolls: 4,
    frameCap: 60,
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    requiresWebGPU: false,
    outputHeight: 1080,
    resolutionScale: 0.75,
    dynamicResolution: { min: 0.55, max: 1, targetMs: 16.7 },
    antiAliasing: 'traa',
    hdrTargets: true,
    shadows: { mapSize: 2048, cascades: 2, distance: 120, npcCastDistance: 40 },
    budgets: { drawCalls: 800, triangles: 2_000_000 },
    grass: { count: 60_000, radius: 50 },
    trees: { meshDistance: 100, impostorDistance: 800 },
    viewDistance: 1000,
    terrainErrorPx: 2.5,
    textureTier: 1024,
    anisotropy: 4,
    textureMemoryMB: 1024,
    post: { ...NO_POST, gtao: true, bloom: true, dof: true },
    particles: 4000,
    dynamicLights: 16,
    npcs: { fullRig: 48, midLod: 120, crowd: 120 },
    ragdolls: 8,
    frameCap: 'vsync',
  },
  high: {
    id: 'high',
    label: 'High',
    requiresWebGPU: false,
    outputHeight: 1080,
    // TAAU (pipeline.ts): the scene renders at this fraction of the output and is reconstructed to full size.
    resolutionScale: 0.75,
    dynamicResolution: { min: 0.5, max: 1, targetMs: 16.7 },
    antiAliasing: 'taau',
    hdrTargets: true,
    shadows: { mapSize: 2048, cascades: 3, distance: 250, npcCastDistance: 60 },
    budgets: { drawCalls: 1500, triangles: 4_000_000 },
    grass: { count: 150_000, radius: 80 },
    trees: { meshDistance: 150, impostorDistance: 'map' },
    viewDistance: 1500,
    terrainErrorPx: 1.5,
    textureTier: 2048,
    anisotropy: 8,
    textureMemoryMB: 2048,
    post: { ...NO_POST, gtao: true, bloom: true, dof: true, godrays: true },
    particles: 10_000,
    dynamicLights: 64,
    npcs: { fullRig: 96, midLod: 200, crowd: 200 },
    ragdolls: 16,
    frameCap: 'vsync',
  },
  ultra: {
    id: 'ultra',
    label: 'Ultra',
    requiresWebGPU: true,
    outputHeight: 1440,
    resolutionScale: 1,
    dynamicResolution: { min: 0.75, max: 1, targetMs: 16.7 },
    antiAliasing: 'taau',
    hdrTargets: true,
    shadows: { mapSize: 4096, cascades: 4, distance: 400, npcCastDistance: 80 },
    budgets: { drawCalls: 2500, triangles: 8_000_000 },
    grass: { count: 300_000, radius: 120 },
    trees: { meshDistance: 250, impostorDistance: 'map' },
    viewDistance: 2000,
    terrainErrorPx: 1,
    // ADR 0007: no 4K tier; Ultra adds tiling detail normal maps instead.
    textureTier: 2048,
    anisotropy: 16,
    textureMemoryMB: 3072,
    post: {
      gtao: true,
      bloom: true,
      dof: true,
      godrays: true,
      ssr: true,
      ssgi: true,
      volumetricFog: true,
    },
    particles: 20_000,
    dynamicLights: 128,
    npcs: { fullRig: 150, midLod: 300, crowd: 300 },
    ragdolls: 24,
    frameCap: 'vsync',
  },
};

export function isPresetId(value: string): value is PresetId {
  return (PRESET_IDS as readonly string[]).includes(value);
}
