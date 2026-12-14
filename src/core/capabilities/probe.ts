/**
 * Browser capability probe (ADR 0005 §3 steps 0-1). Cheap: one WebGPU adapter request (no
 * device) and one throwaway WebGL2 context that is released straight away. Every access
 * is guarded, so it also runs in Node (unit tests) and returns "nothing available".
 */
import type { CapabilityReport, WebGl2Caps, WebGpuCaps } from './report';
import { parseBrowser } from './report';

const ADAPTER_TIMEOUT_MS = 2000;
/** Features the engine reads (ADR 0005 §Context). */
const WEBGPU_FEATURES = [
  'core-features-and-limits',
  'texture-compression-bc',
  'texture-compression-astc',
  'rg11b10ufloat-renderable',
  'timestamp-query',
  'shader-f16',
  'float32-filterable',
];

/** Tiny module whose one function uses SIMD opcodes (i8x16.splat, i8x16.popcnt). */
const SIMD_PROBE = new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15,
  253, 98, 11,
]);

interface AdapterInfoLike {
  vendor?: string;
  architecture?: string;
  device?: string;
  description?: string;
  isFallbackAdapter?: boolean;
}

interface AdapterLike {
  info?: AdapterInfoLike;
  isFallbackAdapter?: boolean;
  features?: { has(name: string): boolean };
  limits?: { maxTextureDimension2D?: number };
}

interface GpuLike {
  requestAdapter(options?: { powerPreference?: string }): Promise<AdapterLike | null>;
}

/** What the platform check reads. */
export interface PlatformHints {
  userAgentData?: { platform?: string };
  platform?: string;
  userAgent?: string;
}

/**
 * Chrome on Windows logs a warning on every `requestAdapter({ powerPreference })` (the option is
 * ignored there), so the hint is left out on Windows and kept everywhere else.
 */
export function powerPreferenceFor(
  nav: PlatformHints | undefined,
): { powerPreference: 'high-performance' } | Record<string, never> {
  const platform = nav?.userAgentData?.platform ?? nav?.platform ?? nav?.userAgent ?? '';
  return /win/i.test(platform) && !/darwin/i.test(platform)
    ? {}
    : { powerPreference: 'high-performance' };
}

interface NavigatorLike {
  gpu?: GpuLike;
  hardwareConcurrency?: number;
  deviceMemory?: number;
  userAgent?: string;
}

const UNMASKED_VENDOR_WEBGL = 0x9245;
const UNMASKED_RENDERER_WEBGL = 0x9246;

export function wasmSimdSupported(): boolean {
  try {
    return typeof WebAssembly === 'object' && WebAssembly.validate(SIMD_PROBE);
  } catch {
    return false;
  }
}

function withTimeout<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    p.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      () => {
        clearTimeout(timer);
        resolve(fallback);
      },
    );
  });
}

export async function probeWebGpu(nav: NavigatorLike | undefined): Promise<WebGpuCaps | null> {
  const gpu = nav?.gpu;
  if (!gpu || typeof gpu.requestAdapter !== 'function') return null;
  const adapter = await withTimeout(
    gpu.requestAdapter(powerPreferenceFor(nav)),
    ADAPTER_TIMEOUT_MS,
    null,
  );
  if (!adapter) return null;
  const info = adapter.info ?? {};
  return {
    vendor: info.vendor ?? '',
    architecture: info.architecture ?? '',
    device: info.device ?? '',
    description: info.description ?? '',
    isFallbackAdapter: info.isFallbackAdapter === true || adapter.isFallbackAdapter === true,
    maxTextureDimension2D: adapter.limits?.maxTextureDimension2D ?? 0,
    features: WEBGPU_FEATURES.filter((f) => adapter.features?.has(f) === true),
  };
}

export function probeWebGl2(doc: Document | undefined): WebGl2Caps | null {
  if (!doc || typeof doc.createElement !== 'function') return null;
  let gl: WebGL2RenderingContext | null = null;
  try {
    const canvas = doc.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    gl = canvas.getContext('webgl2', { antialias: false, depth: false, stencil: false });
    if (!gl) return null;
    let renderer = String(gl.getParameter(gl.RENDERER) ?? '');
    let vendor = String(gl.getParameter(gl.VENDOR) ?? '');
    // Chrome and Safari mask RENDERER ("WebKit WebGL"); Firefox returns a sanitised real name
    // and warns if the debug extension is used, so ask for it only when the name is masked.
    let unmasked = !/^(webkit webgl|mozilla)?$/i.test(renderer.trim());
    if (!unmasked) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) {
        renderer = String(gl.getParameter(UNMASKED_RENDERER_WEBGL) ?? renderer);
        vendor = String(gl.getParameter(UNMASKED_VENDOR_WEBGL) ?? vendor);
        unmasked = true;
      }
    }
    return {
      renderer,
      vendor,
      unmasked,
      maxTextureSize: Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 0,
      floatRenderTargets: gl.getExtension('EXT_color_buffer_float') !== null,
    };
  } catch {
    return null;
  } finally {
    // Free the context now; browsers cap live WebGL contexts.
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  }
}

function matches(win: Window | undefined, query: string): boolean {
  try {
    return win?.matchMedia?.(query).matches === true;
  } catch {
    return false;
  }
}

/** Runs the whole probe. Safe to call anywhere; missing APIs read as unavailable. */
export async function probeCapabilities(): Promise<CapabilityReport> {
  const t0 = typeof performance === 'object' ? performance.now() : 0;
  const g = globalThis as {
    navigator?: NavigatorLike;
    document?: Document;
    window?: Window;
    screen?: Screen;
    devicePixelRatio?: number;
    indexedDB?: unknown;
  };
  const nav = g.navigator;
  const [webgpu, webgl2] = await Promise.all([
    probeWebGpu(nav).catch(() => null),
    Promise.resolve(probeWebGl2(g.document)),
  ]);
  const cores = nav?.hardwareConcurrency;
  const mem = nav?.deviceMemory;
  const scr = g.screen;
  const doc = g.document;
  return {
    webgpu,
    webgl2,
    wasmSimd: wasmSimdSupported(),
    cpuCores: typeof cores === 'number' && cores > 0 ? cores : null,
    deviceMemoryGB: typeof mem === 'number' && mem > 0 ? mem : null,
    screen: {
      width: scr?.width ?? 0,
      height: scr?.height ?? 0,
      dpr: g.devicePixelRatio ?? 1,
    },
    browser: parseBrowser(nav?.userAgent ?? ''),
    pointerLock: doc !== undefined && 'pointerLockElement' in doc,
    coarsePointerOnly:
      matches(g.window, '(pointer: coarse)') && !matches(g.window, '(any-pointer: fine)'),
    indexedDB: g.indexedDB !== undefined,
    probeMs: Math.round(((typeof performance === 'object' ? performance.now() : 0) - t0) * 10) / 10,
  };
}
