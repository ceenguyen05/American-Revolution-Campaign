/**
 * Post pipeline per preset (ADR 0005 §2, §4).
 *
 *   scene pass -> [condition blur] -> [GTAO] -> [particles] -> [bloom] -> [TRAA | TAAU]
 *              -> AgX + sRGB -> [mood grade] -> condition grade (desaturation, vignette)
 *              -> [FXAA | SMAA]
 *              -> screen
 *
 * Low runs only the unbracketed steps plus the particle layer and FXAA. The particle layer
 * (E-12a) is a second, smaller pass over its own scene (smoke): it clears to (0, 0, 0, 0)
 * (render-system.ts pins the clear colour), its materials blend premultiplied colour into
 * rgb and coverage into alpha, so the composite is `scene * (1 - a) + rgb`. Particle materials sample the scene pass depth through
 * `ParticleLayer.depth` (occlusion and soft edges). The condition pass is one merged step
 * for everything that tints the whole screen: health blur and desaturation (later tasks)
 * and the choice freeze (driven from the time channels).
 */
import {
  RenderPipeline,
  type Camera,
  type DepthTexture,
  type Node,
  type PassNode,
  type Scene,
  type TextureNode,
  type WebGPURenderer,
} from 'three/webgpu';
import {
  Fn,
  If,
  convertToTexture,
  colorToDirection,
  directionToColor,
  luminance,
  mix,
  mrt,
  normalView,
  output,
  pass,
  renderOutput,
  sample,
  screenSize,
  smoothstep,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
  velocity,
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { sharpen } from 'three/addons/tsl/display/SharpenNode.js';
import { smaa } from 'three/addons/tsl/display/SMAANode.js';
import { taau } from 'three/addons/tsl/display/TAAUNode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import type { QualityPreset } from '../core/presets';
import type { GradeParams } from './grade-params';
import { gradePass, makeGradeUniforms } from './grade';

export interface ConditionState {
  /** 0..1 grey-out (health, choice freeze). */
  desaturation: number;
  /** 0..1 dark edges. */
  vignette: number;
  /** 0..1 blur (health). */
  blur: number;
}

export interface PostPipeline {
  readonly pipeline: RenderPipeline;
  readonly scenePass: PassNode;
  /** The reduced-resolution particle pass, or null (no layer). */
  readonly particlePass: PassNode | null;
  /** Post steps actually built, e.g. ['agx', 'condition', 'fxaa']. */
  readonly features: readonly string[];
  setCondition(state: Partial<ConditionState>): void;
  /** True when the scene pass renders below the output size and TAAU resolves it (High, Ultra). */
  readonly upscaling: boolean;
  /** Scene resolution as a fraction of the output; only does anything while `upscaling`. */
  setRenderScale(scale: number): void;
  /** The mood colour grade (E-22), or null for none. A uniform write; no rebuild. */
  setGrade(grade: GradeParams | null): void;
  readonly condition: Readonly<ConditionState>;
  render(): void;
  dispose(): void;
}

/** A reduced-resolution particle layer (render-system.ts owns the scene and the node). */
export interface ParticleLayer {
  scene: Scene;
  /** Resolution as a fraction of the scene pass. */
  scale: number;
  /** Texture node the particle materials sample; pointed at the scene pass depth here. */
  depth: TextureNode;
}

export interface PipelineOverrides {
  /** Turn individual steps off from the debug panel. */
  fxaa?: boolean;
  condition?: boolean;
  /** The sharpen pass after temporal AA (Medium and up). */
  sharpen?: boolean;
  /** Temporal upscaling for presets that ask for it (High, Ultra); false falls back to TRAA at full scale. */
  taau?: boolean;
  /** Starting scene resolution as a fraction of the output (TAAU only). */
  renderScale?: number;
}

/** Linear scene value above which light blooms. */
const BLOOM_KNEE = 2;
/**
 * Most energy one pixel feeds the bloom: a sun disc is thousands, and a few hot pixels must not
 * light the screen. Was 4: facing a morning sun (M9's wharf) its blur laid a blue veil over the
 * backlit houses, so their brick read as flat silhouettes. Night windows look the same at 1.
 */
const BLOOM_CAP = 1;
/** The bloom input window and strength, live for `render diag bloom`. */
export const bloomTune = {
  knee: uniform(BLOOM_KNEE),
  cap: uniform(BLOOM_CAP),
  strength: null as { value: number } | null,
};

/** Sharpen strength by temporal mode: 0 is the strongest, 2 none (SharpenNode). TRAA is softer than the TAAU path will be. */
const SHARPEN_AMOUNT = { traa: 0.5, taau: 0.7 } as const;

export function buildPipeline(
  renderer: WebGPURenderer,
  scene: Scene,
  camera: Camera,
  preset: QualityPreset,
  overrides: PipelineOverrides = {},
  particles: ParticleLayer | null = null,
): PostPipeline {
  const features: string[] = [];
  const uDesat = uniform(0);
  const uVignette = uniform(0);
  const uBlur = uniform(0);
  const state: ConditionState = { desaturation: 0, vignette: 0, blur: 0 };

  const needsAo = preset.post.gtao;
  const temporal = preset.antiAliasing === 'traa' || preset.antiAliasing === 'taau';

  const upscaling = preset.antiAliasing === 'taau' && overrides.taau !== false;
  const scenePass = pass(scene, camera);
  if (upscaling) scenePass.setResolutionScale(clampScale(overrides.renderScale ?? 1));
  let beauty: { setResolutionScale(s: number): unknown } | null = null;
  if (needsAo || temporal) {
    scenePass.setMRT(mrt({ output, normal: directionToColor(normalView), velocity }));
  }
  const sceneColor = scenePass.getTextureNode('output');

  // Condition blur reads the scene texture directly; the branch is skipped when blur is 0.
  const blurred = Fn(() => {
    const c = sceneColor.sample(uv()).toVar();
    If(uBlur.greaterThan(0.001), () => {
      const o = vec2(uBlur.mul(2.5)).div(screenSize);
      const avg = sceneColor
        .sample(uv().add(vec2(o.x, o.y)))
        .add(sceneColor.sample(uv().add(vec2(o.x.negate(), o.y))))
        .add(sceneColor.sample(uv().add(vec2(o.x, o.y.negate()))))
        .add(sceneColor.sample(uv().add(vec2(o.x.negate(), o.y.negate()))))
        .mul(0.25);
      c.assign(mix(c, avg, uBlur.min(1)));
    });
    return c;
  })();

  let hdr: Node<'vec4'> = blurred;

  if (needsAo) {
    const depth = scenePass.getTextureNode('depth');
    const normalTex = scenePass.getTextureNode('normal');
    const normal = sample((u) => colorToDirection(normalTex.sample(u)));
    const aoPass = ao(depth, normal, camera);
    aoPass.resolutionScale = 0.5;
    hdr = vec4(hdr.rgb.mul(aoPass.getTextureNode().r), hdr.a);
    features.push('gtao');
  }

  let particlePass: PassNode | null = null;
  if (particles) {
    particles.depth.value = scenePass.getTexture('depth') as DepthTexture;
    particlePass = pass(particles.scene, camera, { depthBuffer: false });
    particlePass.setResolutionScale(particles.scale);
    const layer = particlePass.getTextureNode();
    hdr = vec4(hdr.rgb.mul(layer.a.oneMinus()).add(layer.rgb), hdr.a);
    features.push('particles');
  }

  if (preset.post.bloom) {
    // Only the energy above the knee blooms (the sun disc, flashes, lanterns). The old high-pass let a whole
    // pixel through once it crossed 2.0, so a bright sky or a hazy sun lit a wide veil over every ground
    // pixel: it washed the colour to grey and by a different amount at each render size (Medium against High).
    const glow = vec4(hdr.rgb.sub(bloomTune.knee).clamp(0, bloomTune.cap), 0);
    const bloomNode = bloom(glow, 0.12, 0.3, 0);
    bloomTune.strength = (bloomNode as unknown as { strength: { value: number } }).strength;
    hdr = hdr.add(bloomNode);
    features.push('bloom');
  }

  if (upscaling) {
    // The chain above renders into a texture at the scene pass size (not the output size), and the
    // resolve rebuilds the output-size picture from that jittered low-resolution input.
    const input = convertToTexture(hdr);
    input.setResolutionScale(clampScale(overrides.renderScale ?? 1));
    beauty = input;
    hdr = taau(
      input,
      scenePass.getTextureNode('depth'),
      scenePass.getTextureNode('velocity'),
      camera,
    );
    features.push('taau');
  } else if (temporal) {
    hdr = traa(
      hdr,
      scenePass.getTextureNode('depth'),
      scenePass.getTextureNode('velocity'),
      camera,
    );
    features.push('traa');
  }

  const display = renderOutput(hdr); // tone mapping (AgX, set on the renderer) + sRGB
  features.push('agx');
  // The mood grade (ART-12) works on display-referred colour; a uniform switches it off, so
  // missions without moods pay one compare a pixel.
  const gradeU = makeGradeUniforms();
  const ldr = gradePass(display, gradeU);
  features.push('grade');

  let graded: Node = ldr;
  if (overrides.condition !== false) {
    graded = Fn(() => {
      const c = ldr.toVar();
      const grey = mix(c.rgb, vec3(luminance(c.rgb)), uDesat);
      const d = uv().sub(0.5).length();
      const edge = mix(1, smoothstep(0.9, 0.3, d), uVignette);
      return vec4(grey.mul(edge), c.a);
    })();
    features.push('condition');
  }

  let final: Node = graded;
  if (preset.antiAliasing === 'fxaa' && overrides.fxaa !== false) {
    final = fxaa(graded);
    features.push('fxaa');
  } else if (preset.antiAliasing === 'smaa') {
    final = smaa(graded);
    features.push('smaa');
  }
  // Temporal AA softens the picture (history blend, a Catmull-Rom resolve) and an internal scale
  // below 1 stretches it. One contrast-adaptive sharpen pass after the grade gives the edges back.
  // Low (FXAA) never runs it: it is a full-screen pass the baseline cannot spare.
  if (temporal && overrides.sharpen !== false) {
    final = sharpen(final as Node<'vec4'>, SHARPEN_AMOUNT[upscaling ? 'taau' : 'traa']);
    features.push('sharpen');
  }

  const pipeline = new RenderPipeline(renderer);
  pipeline.outputColorTransform = false; // renderOutput above already did it
  pipeline.outputNode = final;

  return {
    pipeline,
    scenePass,
    particlePass,
    features,
    condition: state,
    upscaling,
    setRenderScale(scale) {
      if (!upscaling) return;
      const k = clampScale(scale);
      scenePass.setResolutionScale(k);
      beauty?.setResolutionScale(k);
    },
    setGrade(g) {
      gradeU.set(g);
    },
    setCondition(next) {
      if (next.desaturation !== undefined) state.desaturation = clamp01(next.desaturation);
      if (next.vignette !== undefined) state.vignette = clamp01(next.vignette);
      if (next.blur !== undefined) state.blur = clamp01(next.blur);
      uDesat.value = state.desaturation;
      uVignette.value = state.vignette;
      uBlur.value = state.blur;
    },
    render() {
      pipeline.render();
    },
    dispose() {
      pipeline.dispose();
    },
  };
}

function clampScale(v: number): number {
  return v < 0.25 ? 0.25 : v > 1 ? 1 : v;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
