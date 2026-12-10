/**
 * What the capability probe found (ADR 0005 §3 steps 0 and 1). Plain JSON, so it can be
 * stored, shown in the debug panel and built by hand in unit tests.
 */

export interface WebGpuCaps {
  vendor: string;
  architecture: string;
  device: string;
  description: string;
  isFallbackAdapter: boolean;
  maxTextureDimension2D: number;
  /** Only the features the engine cares about (see probe.ts). */
  features: string[];
}

export interface WebGl2Caps {
  /** Unmasked renderer where the browser allows it, else the plain RENDERER string. */
  renderer: string;
  vendor: string;
  /** True when the string came from WEBGL_debug_renderer_info (or the browser unmasks by default). */
  unmasked: boolean;
  maxTextureSize: number;
  /** EXT_color_buffer_float: needed for HalfFloat render targets on WebGL2. */
  floatRenderTargets: boolean;
}

export type BrowserName = 'chrome' | 'edge' | 'opera' | 'firefox' | 'safari' | 'other';

export interface CapabilityReport {
  /** null: no WebGPU adapter (API missing, blocked or failed). */
  webgpu: WebGpuCaps | null;
  /** null: no WebGL2 context. */
  webgl2: WebGl2Caps | null;
  wasmSimd: boolean;
  /** navigator.hardwareConcurrency (logical cores). */
  cpuCores: number | null;
  /** navigator.deviceMemory in GB (Chromium only, capped at 8 by the browser). */
  deviceMemoryGB: number | null;
  screen: { width: number; height: number; dpr: number };
  browser: { name: BrowserName; major: number | null };
  pointerLock: boolean;
  /** Touch-only device (no fine pointer at all). */
  coarsePointerOnly: boolean;
  indexedDB: boolean;
  /** Probe time in ms (informational). */
  probeMs: number;
}

export type RequirementId =
  | 'no-gpu-api'
  | 'software-renderer'
  | 'no-wasm-simd'
  | 'no-float-targets'
  | 'desktop-only'
  | 'no-indexeddb';

export interface RequirementIssue {
  id: RequirementId;
  /** `fatal`: show the unsupported screen. `warn`: show a notice and continue. */
  severity: 'fatal' | 'warn';
  /** Player-facing sentence for the notice screen. */
  message: string;
}

const MESSAGES: Record<RequirementId, string> = {
  'no-gpu-api':
    "This browser or graphics driver can't run the game. Use a current Chrome, Edge, Firefox or Safari and update your graphics driver.",
  'software-renderer':
    'Hardware acceleration looks switched off, so the game would run very slowly. Turn it on in your browser settings, then restart the browser.',
  'no-wasm-simd':
    'This browser is too old to run the game physics. Chrome or Edge 91, Firefox 89 or Safari 16.4 and later work.',
  'no-float-targets':
    'Your graphics driver lacks a feature used for lighting. The game will run on Low with simpler colour output.',
  'desktop-only': 'The game needs a desktop browser with a mouse and keyboard.',
  'no-indexeddb':
    "Saving isn't available in this window (private browsing?). Progress will last only until you close it.",
};

/** Step 0: hard requirements, with reasons the UI can show. */
export function checkRequirements(r: CapabilityReport): RequirementIssue[] {
  const issues: RequirementIssue[] = [];
  const add = (id: RequirementId, severity: RequirementIssue['severity']): void => {
    issues.push({ id, severity, message: MESSAGES[id] });
  };
  if (!r.webgpu && !r.webgl2) add('no-gpu-api', 'fatal');
  if (!r.wasmSimd) add('no-wasm-simd', 'fatal');
  if (isSoftware(r)) add('software-renderer', 'warn');
  if (r.webgl2 && !r.webgl2.floatRenderTargets && !r.webgpu) add('no-float-targets', 'warn');
  if (!r.pointerLock || r.coarsePointerOnly) add('desktop-only', 'warn');
  if (!r.indexedDB) add('no-indexeddb', 'warn');
  return issues;
}

const SOFTWARE = /swiftshader|llvmpipe|softpipe|lavapipe|basic render driver|software/i;

/** True when every available backend is a CPU rasteriser. */
export function isSoftware(r: CapabilityReport): boolean {
  const glSoft = r.webgl2 ? SOFTWARE.test(r.webgl2.renderer) : true;
  const gpuSoft = r.webgpu ? r.webgpu.isFallbackAdapter : true;
  return glSoft && gpuSoft && (r.webgl2 !== null || r.webgpu !== null);
}

/** Browser and major version from a user-agent string (order matters: Edge and Opera say Chrome too). */
export function parseBrowser(ua: string): CapabilityReport['browser'] {
  const rows: Array<[BrowserName, RegExp]> = [
    ['edge', /Edg(?:e|A|iOS)?\/(\d+)/],
    ['opera', /OPR\/(\d+)/],
    ['firefox', /Firefox\/(\d+)/],
    ['chrome', /(?:Headless)?Chrome\/(\d+)/],
    ['safari', /Version\/(\d+)[^ ]* .*Safari\//],
  ];
  for (const [name, re] of rows) {
    const m = re.exec(ua);
    if (m?.[1]) return { name, major: Number(m[1]) };
  }
  return { name: 'other', major: null };
}
